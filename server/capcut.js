// Mov.ibes para CapCut — el "disco": dónde está CapCut, su versión, si está abierto, las carpetas de proyectos, si un borrador está
// cifrado, leer y ESCRIBIR borradores de forma segura (solo proyectos de Mov.ibes, CapCut cerrado, respaldo antes de cada cambio,
// escritura atómica, sin pisar cambios ajenos) y crear/duplicar/adoptar proyectos.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { execFile, execFileSync } = require("child_process");
const { dentroDe, nombreSeguro, escribirAtomico, huella, nuevoId, sha256 } = require("./comun");
const { timelineVacio, metaVacio, CATEGORIAS_MATERIALES } = require("./plantilla");
const D = require("./draft");

const HOME = os.homedir(), WIN = (process.env.MOVIBES_PLATAFORMA || process.platform) === "win32", MAC = (process.env.MOVIBES_PLATAFORMA || process.platform) === "darwin";
const LOCAL = process.env.LOCALAPPDATA || path.join(HOME, "AppData", "Local");
const DATOS = process.env.MOVIBES_DATOS || (WIN ? path.join(process.env.APPDATA || HOME, "Movibes", "capcut-plugin") : path.join(HOME, "Library", "Application Support", "Movibes", "capcut-plugin"));
const RAICES_TIMELINE = ["draft_info.json", "draft_content.json", "template-2.tmp"];
const NATIVO = WIN ? "draft_content.json" : "draft_info.json";
const ID_MAC = "com.lemon.lvoverseas";

// ── dónde guarda CapCut los proyectos ──
const _env = (k) => { const v = String(process.env[k] || "").trim(); return v && !/\$\{/.test(v) ? v : ""; };
function carpetasProyectos() {
  const propia = _env("MOVIBES_CAPCUT_PROYECTOS");
  const c = propia ? [{ ruta: propia, origen: "ajustes" }] : [];
  if (!_env("MOVIBES_CAPCUT_SOLO_AJUSTES")) {
    if (MAC) c.push({ ruta: path.join(HOME, "Movies", "CapCut", "User Data", "Projects", "com.lveditor.draft"), origen: "capcut (descarga web)" },
      { ruta: path.join(HOME, "Library", "Containers", ID_MAC, "Data", "Movies", "CapCut", "User Data", "Projects", "com.lveditor.draft"), origen: "capcut (App Store)" });
    else if (WIN) c.push({ ruta: path.join(LOCAL, "CapCut", "User Data", "Projects", "com.lveditor.draft"), origen: "capcut" });
  }
  // CapCut 9.x de la web en Mac apunta su contenedor (App Store) a la misma carpeta: quitar duplicados por ruta real
  const vistos = new Set();
  return c.map((x) => ({ ...x, existe: fs.existsSync(x.ruta) })).filter((x) => { if (!x.existe) return true; let r; try { r = fs.realpathSync(x.ruta); } catch { r = x.ruta; } if (vistos.has(r)) return false; vistos.add(r); return true; });
}
const carpetasJianying = () => (MAC ? [path.join(HOME, "Movies", "JianyingPro", "User Data", "Projects", "com.lveditor.draft")] : WIN ? [path.join(LOCAL, "JianyingPro", "User Data", "Projects", "com.lveditor.draft")] : []).filter((r) => fs.existsSync(r));
const carpetaPrincipal = () => (carpetasProyectos().find((x) => x.existe) || {}).ruta || null;
const enContenedor = (dir) => /[\\/]Library[\\/]Containers[\\/]/.test(dir);
// CapCut en Windows escribe las rutas con «/» (C:/Users/…); en Mac quedan tal cual
const paraDraft = (ruta) => (WIN ? String(ruta).replace(/\\/g, "/") : String(ruta));

// ── ¿instalado? ¿qué versión? ¿abierto? ──
const correr = (cmd, args, ms = 10000) => new Promise((res) => execFile(cmd, args, { timeout: ms, windowsHide: true, maxBuffer: 8 << 20 }, (e, o, er) => res({ e, o: String(o || ""), er: String(er || "") })));
async function instalado() {
  const f = _env("MOVIBES_CAPCUT_APP");                         // pruebas: "no" o ruta a un .app/.exe falso + versión
  if (f) return f === "no" ? { instalado: false } : { instalado: true, ruta: f, version: _env("MOVIBES_CAPCUT_VERSION") || null, fuente: "ajuste" };
  if (MAC) {
    const cands = ["/Applications/CapCut.app", path.join(HOME, "Applications", "CapCut.app")];
    try { const r = await correr("mdfind", [`kMDItemCFBundleIdentifier == '${ID_MAC}'`], 8000); cands.push(...r.o.split("\n").filter((x) => x.endsWith(".app"))); } catch {}
    for (const app of [...new Set(cands)]) {
      if (!fs.existsSync(app)) continue;
      const r = await correr("plutil", ["-extract", "CFBundleShortVersionString", "raw", "-o", "-", path.join(app, "Contents", "Info.plist")]);
      return { instalado: true, ruta: app, version: r.e ? null : r.o.trim() || null, fuente: "app" };
    }
  } else if (WIN) {
    // CapCut para Windows se instala por usuario en %LOCALAPPDATA%\CapCut\Apps\<versión>\CapCut.exe (sin verificar en todas las versiones)
    const base = path.join(LOCAL, "CapCut", "Apps"); let mejor = null;
    try { for (const v of fs.readdirSync(base)) { const exe = path.join(base, v, "CapCut.exe"); if (/^\d+(\.\d+)+$/.test(v) && fs.existsSync(exe) && (!mejor || cmpVersion(v, mejor.version) > 0)) mejor = { instalado: true, ruta: exe, version: v, fuente: "carpeta" }; } } catch {}
    if (mejor) return mejor;
    for (const exe of [path.join(LOCAL, "CapCut", "CapCut.exe"), path.join(process.env.ProgramFiles || "C:\\Program Files", "CapCut", "CapCut.exe")]) if (fs.existsSync(exe)) return { instalado: true, ruta: exe, version: null, fuente: "carpeta" };
  }
  return { instalado: false };
}
async function abierto() {
  const f = _env("MOVIBES_CAPCUT_ABIERTO"); if (f) return /^(1|si|sí|true)$/i.test(f);
  if (MAC) { const r = await correr("ps", ["-axo", "comm="]); return r.o.split("\n").some((l) => /\/CapCut\.app\/Contents\/MacOS\/CapCut$/.test(l.trim()) || l.trim() === "CapCut"); }
  if (WIN) { const r = await correr("tasklist", ["/FO", "CSV", "/NH"]); return /"CapCut\.exe"/i.test(r.o); }
  return false;
}
function cmpVersion(a, b) { const x = String(a || "0").split(/[^\d]+/).map(Number), y = String(b || "0").split(/[^\d]+/).map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; }

// ── ¿legible, cifrado o dañado? (los cifrados de JianYing 6+ no empiezan por «{» y no son JSON) ──
function estadoArchivo(f) {
  let b; try { b = fs.readFileSync(f); } catch { return { estado: "no existe" }; }
  if (!b.length) return { estado: "vacío", bytes: 0 };
  let t = b.toString("utf8"); if (t.charCodeAt(0) === 0xfeff) t = t.slice(1);
  const ini = t.trimStart()[0];
  if (ini === "{" || ini === "[") { try { return { estado: "legible", bytes: b.length, json: JSON.parse(t) }; } catch { return { estado: "dañado", bytes: b.length }; } }
  let raros = 0; const n = Math.min(b.length, 4096); for (let i = 0; i < n; i++) { const c = b[i]; if (c < 9 || (c > 13 && c < 32) || c > 126) raros++; }
  return { estado: raros / n > 0.15 ? "cifrado" : "desconocido", bytes: b.length };
}
const esTimeline = (j) => j && typeof j === "object" && !Array.isArray(j) && Array.isArray(j.tracks) && j.materials && typeof j.materials === "object";

// ── analizar una carpeta de proyecto (solo lectura) ──
function analizar(dir, { ligero = false } = {}) {
  const a = { dir, carpeta: path.basename(dir), archivos: {}, objetivos: [], cifrado: false, dañado: false };
  for (const n of [...RAICES_TIMELINE, "draft_meta_info.json"]) { const e = estadoArchivo(path.join(dir, n)); if (e.estado !== "no existe") a.archivos[n] = e; }
  // CapCut 7.x+ puede tener el documento "vivo" en Timelines/<main_timeline_id>/draft_info.json (la raíz es un espejo)
  const pj = estadoArchivo(path.join(dir, "Timelines", "project.json"));
  if (pj.estado === "legible" && pj.json && pj.json.main_timeline_id) {
    a.timeline_principal = String(pj.json.main_timeline_id).replace(/[\\/]/g, "");
    for (const n of RAICES_TIMELINE) { const rel = path.join("Timelines", a.timeline_principal, n), e = estadoArchivo(path.join(dir, rel)); if (e.estado !== "no existe") a.archivos[rel] = e; }
  } else if (pj.estado === "cifrado") a.cifrado = true;
  for (const [rel, e] of Object.entries(a.archivos)) {
    if (e.estado === "cifrado") a.cifrado = true;
    if (e.estado === "dañado") a.dañado = true;
    if (rel !== "draft_meta_info.json" && e.estado === "legible" && esTimeline(e.json)) a.objetivos.push(rel);
  }
  const anidado = a.objetivos.find((r) => r.startsWith("Timelines"));
  const raiz = a.objetivos.filter((r) => !r.startsWith("Timelines")).sort((x, y) => (fs.statSync(path.join(dir, y)).mtimeMs - fs.statSync(path.join(dir, x)).mtimeMs) || (x === NATIVO ? -1 : 1));
  a.autoritativo = anidado && /draft_info\.json$|draft_content\.json$/.test(anidado) ? anidado : raiz[0] || anidado || null;
  const doc = a.autoritativo ? a.archivos[a.autoritativo].json : null;
  const meta = a.archivos["draft_meta_info.json"];
  a.meta = meta && meta.estado === "legible" ? meta.json : null;
  if (doc) {
    const p = doc.platform || {}, l = doc.last_modified_platform || {};
    a.app = p.app_source || l.app_source || null;
    a.version = [p.app_version, l.app_version].filter(Boolean).sort(cmpVersion).pop() || null;
    a.esquema = doc.version || null;
    a.nombre = (a.meta && a.meta.draft_name) || doc.name || a.carpeta;
    a.duracion = Math.round((doc.duration || D.duracionTotal(doc)) / 1e4) / 100;
    a.lienzo = doc.canvas_config ? { ancho: doc.canvas_config.width, alto: doc.canvas_config.height, formato: doc.canvas_config.ratio } : null;
    // ¿las copias del documento están de acuerdo?
    if (!ligero) { const hs = new Set(a.objetivos.map((r) => { const j = a.archivos[r].json; return JSON.stringify({ t: j.tracks, m: j.materials, d: j.duration }); })); a.copias_desiguales = hs.size > 1; }
  } else a.nombre = (a.meta && a.meta.draft_name) || a.carpeta;
  a.abierto_en_capcut = fs.existsSync(path.join(dir, ".locked"));
  try { a.modificado = new Date(Math.max(...Object.keys(a.archivos).map((r) => fs.statSync(path.join(dir, r)).mtimeMs))).toISOString(); } catch {}
  a.soporte = soporte(a);
  return a;
}
// qué se puede hacer con este borrador
function soporte(a) {
  if (a.cifrado) return { leer: false, escribir: false, motivo: a.app === "cc" ? "Borrador cifrado: esta versión de CapCut no deja leerlo." : "Borrador cifrado (JianYing/CapCut chino 6.0 o más nuevo): no se puede leer ni editar desde fuera." };
  if (!a.autoritativo) return { leer: false, escribir: false, motivo: a.dañado ? "El borrador está dañado (JSON roto)." : "No encuentro el documento de la línea de tiempo en esta carpeta." };
  if (a.app === "lv") return { leer: true, escribir: cmpVersion(a.version, "6.0") < 0, motivo: cmpVersion(a.version, "6.0") < 0 ? "JianYing 5.x: se puede (sin probar)." : "JianYing 6+ re-cifra al guardar: solo lectura." };
  if (a.version && cmpVersion(a.version, "11.0") >= 0)
    return { leer: true, escribir: false, motivo: `CapCut ${a.version}: hay reportes de que las versiones 11+ podrían marcar como "dañados" los borradores escritos por herramientas. Por seguridad solo lectura hasta probarlo.` };
  return { leer: true, escribir: true, motivo: a.version ? `CapCut ${a.version}: borrador en texto plano (editable).` : "Borrador en texto plano (editable)." };
}

// ── listar proyectos ──
function listar({ limite = 100 } = {}) {
  const reg = registro(); const out = [];
  for (const c of carpetasProyectos().filter((x) => x.existe)) {
    let hijos = []; try { hijos = fs.readdirSync(c.ruta, { withFileTypes: true }).filter((x) => x.isDirectory() && !x.name.startsWith(".")); } catch {}
    for (const h of hijos) {
      const dir = path.join(c.ruta, h.name); const a = analizar(dir, { ligero: true });
      if (!Object.keys(a.archivos).length) continue;
      const r = reg[realpath(dir)];
      out.push({ proyecto: h.name, nombre: String(a.nombre).slice(0, 100), modificado: a.modificado, duracion: a.duracion, lienzo: a.lienzo, version_capcut: a.version,
        estado: a.cifrado ? "cifrado" : a.dañado ? "dañado" : a.autoritativo ? "legible" : "sin línea de tiempo", editable_por_movibes: !!r && a.soporte.escribir,
        ...(r ? { de_movibes: r.origen } : {}), ...(a.abierto_en_capcut ? { marcado_abierto: true } : {}), carpeta_proyectos: c.origen });
    }
  }
  out.sort((a, b) => String(b.modificado || "").localeCompare(String(a.modificado || "")));
  return out.slice(0, limite);
}
const realpath = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
// "proyecto" = nombre de la carpeta (como sale en movibes_capcut_proyectos) o ruta dentro de una carpeta de proyectos de CapCut
function resolver(sel) {
  const s = String(sel || "").trim(); if (!s) throw new Error("Falta «proyecto» (el nombre de carpeta que da movibes_capcut_proyectos).");
  const tiendas = carpetasProyectos().filter((x) => x.existe).map((x) => realpath(x.ruta));
  if (!tiendas.length) throw new Error("No encuentro la carpeta de proyectos de CapCut. Abre CapCut una vez (crea un proyecto y ciérralo) o indica la carpeta en los ajustes de la extensión.");
  if (path.isAbsolute(s)) {
    const r = realpath(s); const t = tiendas.find((b) => dentroDe(b, r) && r !== b && path.dirname(r) === b);
    if (!t || !fs.existsSync(r)) throw new Error("Esa ruta no es un proyecto dentro de la carpeta de proyectos de CapCut.");
    return r;
  }
  if (/[\\/]/.test(s) || s === "." || s === "..") throw new Error("«proyecto» es el nombre de la carpeta, sin barras.");
  const hits = tiendas.map((b) => path.join(b, s)).filter((p) => fs.existsSync(p) && fs.statSync(p).isDirectory());
  if (hits.length === 1) return realpath(hits[0]);
  if (hits.length > 1) throw new Error("Hay dos proyectos con ese nombre de carpeta (CapCut web y App Store). Usa la ruta completa.");
  const porNombre = listar({ limite: 1000 }).filter((p) => p.nombre === s);
  if (porNombre.length === 1) return resolver(porNombre[0].proyecto);
  throw new Error("No encuentro el proyecto «" + s.slice(0, 80) + "». Usa movibes_capcut_proyectos para ver los nombres de carpeta.");
}

// ── registro de proyectos de Mov.ibes (los ÚNICOS que se pueden modificar) ──
const archivoRegistro = () => path.join(DATOS, "proyectos.json");
function registro() { try { return JSON.parse(fs.readFileSync(archivoRegistro(), "utf8")); } catch { return {}; } }
function registrar(dir, info) { const r = registro(); r[realpath(dir)] = { ...(r[realpath(dir)] || {}), ...info, t: new Date().toISOString() }; fs.mkdirSync(DATOS, { recursive: true }); escribirAtomico(archivoRegistro(), JSON.stringify(r, null, 1)); }
const deMovibes = (dir) => registro()[realpath(dir)] || null;

// ── cargar ──
function cargar(sel) {
  const dir = resolver(sel), a = analizar(dir);
  if (!a.soporte.leer) throw new Error(a.soporte.motivo);
  const draft = JSON.parse(JSON.stringify(a.archivos[a.autoritativo].json));
  const huellas = {}; for (const r of [...a.objetivos, "draft_meta_info.json"]) huellas[r] = huella(path.join(dir, r));
  return { dir, a, draft, meta: a.meta ? JSON.parse(JSON.stringify(a.meta)) : null, huellas, registro: deMovibes(dir) };
}

// ── respaldos (en la carpeta de datos de Mov.ibes, NO dentro del proyecto de CapCut) ──
const MAX_RESPALDOS = 40;
const dirRespaldos = (dir) => path.join(DATOS, "respaldos", sha256(realpath(dir)).slice(0, 16) + "_" + nombreSeguro(path.basename(dir)).slice(0, 40));
function respaldar(dir, rels, herramienta, { inicial = false } = {}) {
  const t = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").replace(/\..*/, "") + "-" + String(Date.now() % 1000).padStart(3, "0");
  const dest = path.join(dirRespaldos(dir), (inicial ? "0inicial_" : "") + t + "_" + nombreSeguro(herramienta).slice(0, 30));
  fs.mkdirSync(dest, { recursive: true });
  const existian = [], faltaban = [];
  for (const rel of [...new Set(rels)]) {
    const f = path.join(dir, rel);
    if (fs.existsSync(f)) { fs.mkdirSync(path.dirname(path.join(dest, "archivos", rel)), { recursive: true }); fs.copyFileSync(f, path.join(dest, "archivos", rel)); existian.push(rel); }
    else faltaban.push(rel);
  }
  fs.writeFileSync(path.join(dest, "info.json"), JSON.stringify({ herramienta, t: new Date().toISOString(), existian, faltaban }, null, 1));
  // poda: se borran solo respaldos VIEJOS de Mov.ibes (nunca el inicial)
  const todos = listarRespaldos(dir).filter((x) => !x.inicial);
  for (const x of todos.slice(MAX_RESPALDOS)) try { fs.rmSync(x.ruta, { recursive: true, force: true }); } catch {}
  return dest;
}
function listarRespaldos(dir) {
  const b = dirRespaldos(dir); let ns = []; try { ns = fs.readdirSync(b).filter((n) => fs.existsSync(path.join(b, n, "info.json"))); } catch {}
  return ns.sort().reverse().map((n) => { let i = {}; try { i = JSON.parse(fs.readFileSync(path.join(b, n, "info.json"), "utf8")); } catch {} return { id: n, ruta: path.join(b, n), inicial: n.startsWith("0inicial_"), herramienta: i.herramienta, t: i.t, info: i }; })
    .sort((x, y) => String(y.t).localeCompare(String(x.t)));
}

// ── guardar: TODAS las copias del documento (raíz + Timelines/<id>) quedan iguales; meta al día; atómico ──
async function asegurarEscritura(p, { permitirAbierto = false } = {}) {
  if (!p.registro) throw new Error("Este proyecto no lo creó Mov.ibes: para no tocar tus proyectos, primero duplícalo (movibes_capcut_duplicar_proyecto) o, si es un proyecto VACÍO que creaste en CapCut para esto, adóptalo (movibes_capcut_adoptar_proyecto).");
  if (!p.a.soporte.escribir) throw new Error(p.a.soporte.motivo);
  // 01-10 (prueba real): con CapCut ABIERTO se puede escribir si ESE proyecto no está abierto adentro (sin «.locked»):
  // el usuario se queda en la pantalla de inicio de CapCut y al entrar al proyecto lo ve con los cambios (sin cerrar el programa).
  if (!permitirAbierto && (await abierto()) && fs.existsSync(path.join(p.dir, ".locked")))
    throw new Error("Ese proyecto está abierto dentro de CapCut: vuelve a la pantalla de inicio de CapCut (sal del proyecto, sin cerrar el programa) y repite. CapCut guarda solo y pisaría el cambio.");
}
async function guardar(p, draft, herramienta, { meta, nuevosArchivos = [] } = {}) {
  await asegurarEscritura(p);
  const v = D.validarDraft(draft); if (!v.ok) throw new Error("No guardé: el resultado no es un borrador válido (" + v.errores.slice(0, 3).join("; ") + "). El proyecto no cambió.");
  const cambiados = Object.entries(p.huellas).filter(([rel, h]) => huella(path.join(p.dir, rel)) !== h).map(([rel]) => rel);
  if (cambiados.length) {
    const e = new Error("El proyecto cambió en disco desde que lo leí (¿lo guardó CapCut?). No toqué nada: vuelve a leerlo y repite.");
    e.codigo = "cambio_disco"; e.cambiados = cambiados; throw e;
  }
  draft.duration = D.duracionTotal(draft);
  const objetivos = p.a.objetivos.length ? p.a.objetivos : [NATIVO];
  const m = meta !== undefined ? meta : p.meta;
  const rels = [...objetivos, ...(m ? ["draft_meta_info.json"] : []), ...nuevosArchivos];
  const resp = respaldar(p.dir, rels, herramienta);
  if (m) { const ahora = Date.now() * 1000; m.tm_duration = draft.duration; m.tm_draft_modified = ahora; }
  const texto = JSON.stringify(draft);
  for (const rel of objetivos) { fs.mkdirSync(path.dirname(path.join(p.dir, rel)), { recursive: true }); escribirAtomico(path.join(p.dir, rel), texto); }
  if (m) escribirAtomico(path.join(p.dir, "draft_meta_info.json"), JSON.stringify(m));
  for (const rel of Object.keys(p.huellas)) p.huellas[rel] = huella(path.join(p.dir, rel));
  for (const rel of objetivos) p.huellas[rel] = huella(path.join(p.dir, rel));
  return { escritos: objetivos, respaldo: path.basename(resp), avisos: v.avisos };
}
// 01-10 (prueba real con CapCut 9.5 Mac): con CapCut abierto en su pantalla de inicio, CapCut "toca" el proyecto recién creado
// (reescribe draft_meta_info.json, la portada, attachment_*.json…) y el guardado fallaba con «cambió en disco». Si TODO lo que cambió
// son archivos que CapCut regenera solo y el proyecto NO está abierto dentro de CapCut (sin «.locked»), el servidor recarga y reaplica.
const REGENERABLES = /^(draft_meta_info\.json|draft_cover\.jpg|attachment_[^\\/]*\.json|performance_opt_info\.json|template[^\\/]*\.tmp)$/i;
const cambioReintentable = (e, dir) => !!(e && e.codigo === "cambio_disco" && Array.isArray(e.cambiados) && e.cambiados.length
  && e.cambiados.every((rel) => REGENERABLES.test(path.basename(rel))) && !fs.existsSync(path.join(dir, ".locked")));
async function deshacer(sel, pasos = 1) {
  const dir = resolver(sel), reg = deMovibes(dir);
  if (!reg) throw new Error("Solo se deshacen cambios en proyectos de Mov.ibes.");
  if ((await abierto()) && fs.existsSync(path.join(dir, ".locked"))) throw new Error("Ese proyecto está abierto en CapCut: vuelve a la pantalla de inicio de CapCut y repite.");
  const rs = listarRespaldos(dir).filter((x) => !x.inicial);
  if (!rs.length) throw new Error("No hay cambios de Mov.ibes para deshacer en este proyecto.");
  const hechos = [];
  for (const r of rs.slice(0, pasos)) {
    for (const rel of r.info.existian || []) escribirAtomico(path.join(dir, rel), fs.readFileSync(path.join(r.ruta, "archivos", rel)));
    for (const rel of r.info.faltaban || []) { const f = path.join(dir, rel); if (fs.existsSync(f) && dentroDe(dir, f)) fs.unlinkSync(f); }
    fs.rmSync(r.ruta, { recursive: true, force: true }); hechos.push(r.herramienta);
  }
  return { deshecho: hechos, quedan: Math.max(0, rs.length - hechos.length) };
}

// ── medios: copiar al proyecto cuando CapCut podría no tener permiso de leerlos. En Mac CapCut corre en caja de arena (su caché vive en
//    ~/Library/Containers/com.lemon.lvoverseas) y se reporta que pide permiso para Escritorio/Documentos/Descargas: lo que esté fuera de
//    ~/Movies (Películas) se copia dentro del proyecto (movibes_media). En Windows se deja donde está. copiar:true/false manda. ──
function rutaParaCapCut(dir, real, copiar) {
  const protegida = MAC && !dentroDe(path.join(HOME, "Movies"), real);
  const debe = copiar === true || (copiar !== false && (enContenedor(dir) || protegida));
  if (!debe || dentroDe(dir, real)) return { ruta: real, copiado: false };
  const carpeta = path.join(dir, "movibes_media"); fs.mkdirSync(carpeta, { recursive: true });
  const st = fs.statSync(real), base = nombreSeguro(path.parse(real).name), ext = path.extname(real).toLowerCase();
  for (let i = 0; i < 1000; i++) {
    const dest = path.join(carpeta, base + (i ? "_" + i : "") + ext);
    if (!fs.existsSync(dest)) { fs.copyFileSync(real, dest); return { ruta: dest, copiado: true }; }
    if (fs.statSync(dest).size === st.size) return { ruta: dest, copiado: false, reutilizado: true };
  }
  throw new Error("No pude copiar el archivo al proyecto.");
}
// registra el medio en draft_meta_info.json (grupo 0 = medios importados); el id va como local_material_id del material
function registrarEnMeta(meta, m) {
  if (!meta) return "";
  if (!Array.isArray(meta.draft_materials)) meta.draft_materials = [];
  let g = meta.draft_materials.find((x) => x && x.type === 0); if (!g) { g = { type: 0, value: [] }; meta.draft_materials.unshift(g); }
  if (!Array.isArray(g.value)) g.value = [];
  const ya = g.value.find((x) => x && x.file_Path === m.ruta); if (ya) return ya.id;
  const id = nuevoId().toLowerCase();
  g.value.push({ ai_group_type: "", create_time: -1, duration: m.tipo === "foto" ? 5000000 : m.duracion_us, enter_from: 0, extra_info: m.nombre, file_Path: m.ruta,
    height: m.tipo === "audio" ? 0 : m.alto, id, import_time: -1, import_time_ms: -1, item_source: 1, material_color_tag: "", md5: "",
    metetype: m.tipo === "foto" ? "photo" : m.tipo === "audio" ? "music" : "video", roughcut_time_range: { duration: -1, start: -1 }, sub_time_range: { duration: -1, start: -1 },
    type: 0, width: m.tipo === "audio" ? 0 : m.ancho });
  return id;
}

// ── semilla: el proyecto más reciente HECHO POR CAPCUT (no por Mov.ibes con plantilla) del cual copiar las marcas de versión ──
function semilla() {
  const reg = registro();
  const cands = listar({ limite: 1000 }).filter((p) => p.estado === "legible" && !(reg[realpath(path.join(carpetaDe(p.proyecto), p.proyecto))] || {}).sin_semilla);
  for (const p of cands) {
    const a = analizar(path.join(carpetaDe(p.proyecto), p.proyecto));
    if (a.app && a.app !== "cc") continue;
    if (!a.soporte.escribir) continue;
    return { a, draft: a.archivos[a.autoritativo].json, meta: a.meta, proyecto: p.proyecto, version: a.version };
  }
  return null;
}
const carpetaDe = (proy) => carpetasProyectos().filter((x) => x.existe).map((x) => x.ruta).find((b) => fs.existsSync(path.join(b, proy))) || carpetaPrincipal();
function vaciarDesde(semDraft, { nombre, lienzo, fps }) {
  const d = JSON.parse(JSON.stringify(semDraft));
  const base = timelineVacio({ ...lienzo, fps, nombre });
  d.tracks = []; d.duration = 0; d.id = nuevoId(); d.name = nombre; d.fps = fps;
  d.canvas_config = { ...(d.canvas_config || {}), width: lienzo.ancho, height: lienzo.alto, ratio: lienzo.ratio, background: null };
  for (const k of Object.keys(d.materials || {})) if (Array.isArray(d.materials[k])) d.materials[k] = [];
  for (const k of CATEGORIAS_MATERIALES) if (!Array.isArray(d.materials[k])) d.materials[k] = [];
  if (d.keyframes && typeof d.keyframes === "object") for (const k of Object.keys(d.keyframes)) d.keyframes[k] = [];
  for (const k of ["cover", "retouch_cover", "time_marks", "extra_info", "group_container"]) if (k in d) d[k] = null;
  for (const k of ["relationships", "keyframe_graph_list", "lyrics_effects"]) if (k in d) d[k] = [];
  if ("static_cover_image_path" in d) d.static_cover_image_path = "";
  if (d.config && typeof d.config === "object") { for (const k of ["attachment_info", "lyrics_taskinfo", "subtitle_taskinfo", "multi_language_list", "system_font_list"]) if (k in d.config) d.config[k] = []; if ("export_range" in d.config) d.config.export_range = null; }
  for (const k of Object.keys(base)) if (!(k in d)) d[k] = base[k];
  return d;
}
function metaDesde(semMeta, { id, nombre, carpeta, raiz }) {
  const ahora = Date.now() * 1000, base = metaVacio({ id, nombre, carpeta, raiz, ahoraUs: ahora });
  if (!semMeta) return base;
  const m = JSON.parse(JSON.stringify(semMeta));
  for (const [k, v] of Object.entries(base)) {
    if (/^tm_draft_cloud|^draft_cloud|^cloud_|draft_materials_copied_info|draft_segment_extra_info|draft_enterprise_info|draft_deeplink_url|draft_type|draft_new_version|draft_removable/.test(k)) m[k] = v;
  }
  Object.assign(m, { draft_id: id, draft_name: nombre, draft_fold_path: paraDraft(carpeta), draft_root_path: paraDraft(raiz), tm_draft_create: ahora, tm_draft_modified: ahora, tm_duration: 0, tm_draft_removed: 0,
    draft_timeline_materials_size_: 0, draft_is_invisible: false, draft_cover: "draft_cover.jpg",
    draft_materials: Array.isArray(m.draft_materials) ? m.draft_materials.map((g) => ({ ...g, value: [] })) : base.draft_materials });
  return m;
}
const ARCHIVOS_CONFIG = ["draft_agency_config.json", "attachment_pc_common.json", "attachment_editing.json", "performance_opt_info.json"];

async function crearProyecto({ nombre, formato, resolucion, fps }) {
  const raiz = carpetaPrincipal();
  if (!raiz) throw new Error("No encuentro la carpeta de proyectos de CapCut. Abre CapCut una vez (crea y cierra un proyecto) o indica la carpeta en los ajustes.");
  const lz = D.lienzo(formato, resolucion || 1080);
  let carpetaNombre = nombreSeguro(nombre), dir = path.join(raiz, carpetaNombre);
  for (let i = 2; fs.existsSync(dir); i++) { carpetaNombre = nombreSeguro(nombre) + " " + i; dir = path.join(raiz, carpetaNombre); }
  const sem = semilla(), id = nuevoId();
  const draft = sem ? vaciarDesde(sem.draft, { nombre, lienzo: lz, fps }) : timelineVacio({ ...lz, fps, nombre });
  const meta = metaDesde(sem && sem.meta, { id, nombre, carpeta: paraDraft(dir), raiz: paraDraft(raiz) });
  fs.mkdirSync(dir);                                                   // nunca reemplaza: la carpeta es nueva
  const raices = sem ? sem.a.objetivos.filter((r) => !r.startsWith("Timelines")) : [];
  const nombres = raices.length ? raices : [NATIVO];
  const texto = JSON.stringify(draft);
  for (const n of nombres) escribirAtomico(path.join(dir, n), texto);
  escribirAtomico(path.join(dir, "draft_meta_info.json"), JSON.stringify(meta));
  if (sem) for (const n of ARCHIVOS_CONFIG) { const f = path.join(sem.a.dir, n); try { if (fs.existsSync(f) && fs.statSync(f).size < 65536) fs.copyFileSync(f, path.join(dir, n)); } catch {} }
  const s = Math.floor(Date.now() / 1000);
  fs.writeFileSync(path.join(dir, "draft_settings"), `[General]\ncloud_last_modify_platform=${WIN ? "windows" : "mac"}\ndraft_create_time=${s}\ndraft_last_edit_time=${s}\nreal_edit_keys=0\nreal_edit_seconds=0\n`);
  portada(dir, lz);
  registrar(dir, { origen: "creado", semilla: sem ? sem.proyecto : null, sin_semilla: !sem, draft_id: id });
  return { proyecto: carpetaNombre, ruta: dir, lienzo: lz, fps, semilla: sem ? { proyecto: sem.proyecto, version_capcut: sem.version } : null,
    aviso: sem ? undefined : "No había ningún proyecto hecho por CapCut del cual copiar las marcas de versión: usé la plantilla propia (marcas de CapCut 6.5). CapCut 8.7+ puede rechazarlo. Si pasa: crea un proyecto VACÍO en CapCut, ciérralo y usa movibes_capcut_adoptar_proyecto." };
}
function portada(dir, lz) {      // portada negra pequeña (CapCut la reemplaza al abrir); si no hay ffmpeg, se omite
  try {
    const fp = require("./medios").ffprobe(); if (!fp) return;
    const ff = fp.replace(/ffprobe(\.exe)?$/, (m, e) => "ffmpeg" + (e || ""));
    const w = lz.ancho >= lz.alto ? 320 : Math.round((320 * lz.ancho) / lz.alto / 2) * 2, h = lz.ancho >= lz.alto ? Math.round((320 * lz.alto) / lz.ancho / 2) * 2 : 320;
    execFileSync(ff, ["-y", "-v", "error", "-f", "lavfi", "-i", `color=black:s=${w}x${h}`, "-frames:v", "1", path.join(dir, "draft_cover.jpg")], { timeout: 15000, windowsHide: true, stdio: "ignore" });
  } catch {}
}
async function duplicarProyecto(sel, nombre) {
  const origen = resolver(sel), a = analizar(origen);
  if (!a.soporte.escribir) throw new Error(a.soporte.motivo + " (por eso no lo duplico: la copia tampoco se podría editar).");
  if (await abierto()) throw new Error("Cierra CapCut del todo antes de duplicar (si lo tiene abierto podría estar escribiendo ese proyecto).");
  const raiz = path.dirname(origen);
  let carpetaNombre = nombreSeguro(nombre || a.nombre + " (Mov.ibes)"), dir = path.join(raiz, carpetaNombre);
  for (let i = 2; fs.existsSync(dir); i++) { carpetaNombre = nombreSeguro(nombre || a.nombre + " (Mov.ibes)") + " " + i; dir = path.join(raiz, carpetaNombre); }
  fs.cpSync(origen, dir, { recursive: true, errorOnExist: true, force: false, filter: (src) => path.basename(src) !== ".locked" });
  registrar(dir, { origen: "duplicado", desde: path.basename(origen) });
  const p = cargar(dir);
  p.draft.name = nombre || a.nombre + " (Mov.ibes)";
  const meta = p.meta ? Object.assign(p.meta, { draft_id: nuevoId(), draft_name: p.draft.name, draft_fold_path: paraDraft(dir), draft_root_path: paraDraft(raiz) }) : null;
  if (meta) registrar(dir, { draft_id: meta.draft_id });
  const r = await guardar(p, p.draft, "duplicar", { meta });
  return { proyecto: carpetaNombre, ruta: dir, desde: path.basename(origen), original_intacto: true, escritos: r.escritos };
}
async function adoptar(sel) {
  const dir = resolver(sel), a = analizar(dir);
  if (!a.soporte.escribir) throw new Error(a.soporte.motivo);
  if (await abierto()) throw new Error("Cierra CapCut del todo y vuelve a intentar.");
  const rels = [...a.objetivos, ...(a.meta ? ["draft_meta_info.json"] : [])];
  const resp = respaldar(dir, rels, "adoptar", { inicial: true });
  registrar(dir, { origen: "adoptado" });
  const clips = a.autoritativo ? a.archivos[a.autoritativo].json.tracks.reduce((n, t) => n + (t.segments || []).length, 0) : 0;
  return { proyecto: path.basename(dir), version_capcut: a.version, clips_que_ya_tenia: clips, respaldo_inicial: path.basename(resp) };
}

module.exports = { DATOS, NATIVO, carpetasProyectos, carpetasJianying, carpetaPrincipal, instalado, abierto, estadoArchivo, analizar, soporte, listar, resolver,
  registro, registrar, deMovibes, cargar, guardar, asegurarEscritura, respaldar, listarRespaldos, deshacer, rutaParaCapCut, registrarEnMeta, semilla, crearProyecto,
  duplicarProyecto, adoptar, cmpVersion, enContenedor, paraDraft, REGENERABLES, cambioReintentable };
