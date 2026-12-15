// Mov.ibes para CapCut — piezas comunes: validador de esquemas (estricto, el mismo de Mov.ibes para Adobe), rutas permitidas,
// escritura atómica y utilidades de tiempo. Sin dependencias.
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");

// ── esquemas JSON mínimos (los mismos que ve el modelo) + validación estricta ──
const S = {
  txt: (d, max = 200) => ({ type: "string", description: d, maxLength: max }),
  num: (d, min, max) => ({ type: "number", description: d, ...(min !== undefined ? { minimum: min } : {}), ...(max !== undefined ? { maximum: max } : {}) }),
  ent: (d, min, max) => ({ type: "integer", description: d, ...(min !== undefined ? { minimum: min } : {}), ...(max !== undefined ? { maximum: max } : {}) }),
  enu: (d, vals) => ({ type: "string", description: d, enum: vals }),
  bool: (d) => ({ type: "boolean", description: d }),
  color: (d) => ({ type: "string", description: d + " (hex #rrggbb)", pattern: "^#?[0-9a-fA-F]{6}$" }),
  lista: (d, items, max = 200) => ({ type: "array", description: d, items, maxItems: max }),
  obj: (props, req = []) => ({ type: "object", properties: props, required: req, additionalProperties: false }),
};
function validar(esq, v, donde = "argumentos") {
  if (esq.type === "object") {
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(donde + ": se esperaba un objeto");
    for (const r of esq.required || []) if (v[r] === undefined || v[r] === null) throw new Error("falta «" + r + "»");
    if (esq.properties) for (const k of Object.keys(v)) {
      if (!esq.properties[k]) { if (esq.additionalProperties === false) throw new Error("argumento no permitido: «" + String(k).slice(0, 30) + "»"); continue; }
      if (v[k] !== undefined && v[k] !== null) validar(esq.properties[k], v[k], k);
    }
    if (!esq.properties && JSON.stringify(v).length > 4000) throw new Error(donde + ": demasiado grande");
    return v;
  }
  if (esq.type === "array") {
    if (!Array.isArray(v)) throw new Error(donde + ": se esperaba una lista");
    if (esq.maxItems && v.length > esq.maxItems) throw new Error(donde + ": demasiados elementos");
    if (esq.minItems && v.length < esq.minItems) throw new Error(donde + ": faltan elementos");
    v.forEach((x, i) => esq.items && validar(esq.items, x, donde + "[" + i + "]"));
    return v;
  }
  if (esq.type === "string") {
    if (typeof v !== "string") throw new Error(donde + ": se esperaba texto");
    if (v.length > (esq.maxLength || 200) || /\0/.test(v)) throw new Error(donde + ": texto inválido o muy largo");
    if (esq.enum && !esq.enum.includes(v)) throw new Error(donde + ": valor no permitido (usa " + esq.enum.join(", ") + ")");
    if (esq.pattern && !new RegExp(esq.pattern).test(v)) throw new Error(donde + ": formato inválido");
    return v;
  }
  if (esq.type === "number" || esq.type === "integer") {
    if (typeof v !== "number" || !Number.isFinite(v) || (esq.type === "integer" && !Number.isInteger(v))) throw new Error(donde + ": se esperaba un número");
    if ((esq.minimum !== undefined && v < esq.minimum) || (esq.maximum !== undefined && v > esq.maximum)) throw new Error(donde + ": fuera de rango");
    return v;
  }
  if (esq.type === "boolean") { if (typeof v !== "boolean") throw new Error(donde + ": se esperaba sí/no"); return v; }
  if (Array.isArray(esq.type)) { for (const t of esq.type) { try { return validar({ ...esq, type: t }, v, donde); } catch {} } throw new Error(donde + ": tipo inválido"); }
  return v;
}

// ── rutas: solo dentro de carpetas permitidas (resuelve symlinks, sin "..") ──
const igualRuta = (a, b) => ((process.env.MOVIBES_PLATAFORMA || process.platform) === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b);
function dentroDe(base, ruta) {
  const b = path.resolve(base), r = path.resolve(ruta);
  if (igualRuta(b, r)) return true;
  return (process.env.MOVIBES_PLATAFORMA || process.platform) === "win32" ? r.toLowerCase().startsWith((b + path.sep).toLowerCase()) : r.startsWith(b + path.sep);
}
function rutaPermitida(bases, entrada, { debeExistir = true } = {}) {
  if (typeof entrada !== "string" || !entrada || entrada.split(/[\\/]/).includes("..")) throw new Error("ruta no permitida");
  for (const b of [...bases].filter(Boolean)) {
    if (!fs.existsSync(b)) continue;
    const baseReal = fs.realpathSync(b);
    const full = path.isAbsolute(entrada) ? entrada : path.resolve(baseReal, entrada);
    const real = fs.existsSync(full) ? fs.realpathSync(full) : full;
    if (dentroDe(baseReal, real)) { if (debeExistir && !fs.existsSync(real)) continue; return real; }
  }
  throw new Error("Ese archivo no está dentro de las carpetas permitidas (tu carpeta de trabajo Mov.ibes, la carpeta de medios de los ajustes o la carpeta del proyecto de CapCut). Pídele al usuario moverlo a su carpeta de trabajo Mov.ibes.");
}
const nombreSeguro = (n, ext) => { const l = String(n || "salida").replace(/[^\p{L}\p{N} ._-]/gu, "_").replace(/^[.\s]+/, "").trim().slice(0, 80) || "salida"; return ext && !l.toLowerCase().endsWith(ext) ? l + ext : l; };

// ── archivos: escritura atómica (temporal en la misma carpeta + rename) ──
function escribirAtomico(archivo, texto) {
  const tmp = path.join(path.dirname(archivo), "." + path.basename(archivo) + ".movibes-" + crypto.randomBytes(4).toString("hex") + ".tmp");
  const fd = fs.openSync(tmp, "w");
  try { fs.writeSync(fd, texto); try { fs.fsyncSync(fd); } catch {} } finally { fs.closeSync(fd); }
  // Windows: si otro programa (CapCut, el antivirus, el indexador) tiene el archivo abierto un instante, rename falla con
  // EPERM/EBUSY/EACCES → se reintenta unas veces (≈1,5 s en total); si no se puede, se borra el temporal y se avisa.
  for (let i = 0; ; i++) {
    try { fs.renameSync(tmp, archivo); return; }
    catch (e) {
      if (i >= 7 || !/^(EPERM|EBUSY|EACCES)$/.test(e.code)) { try { fs.unlinkSync(tmp); } catch {} throw e; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50 * (i + 1));
    }
  }
}
const huella = (archivo) => { try { const s = fs.statSync(archivo); return s.size + ":" + Math.round(s.mtimeMs); } catch { return null; } };
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

// ── tiempo: CapCut guarda TODO en microsegundos ──
const us = (s) => Math.round(Number(s) * 1e6);
const seg = (u) => Math.round(Number(u) / 1e3) / 1e3;
const nuevoId = () => crypto.randomUUID().toUpperCase();

module.exports = { S, validar, rutaPermitida, dentroDe, nombreSeguro, escribirAtomico, huella, sha256, us, seg, nuevoId };
