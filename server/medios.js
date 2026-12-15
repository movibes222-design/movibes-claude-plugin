// Mov.ibes para CapCut — leer un archivo de medios: tipo (video / foto / audio), duración y tamaño.
// ffprobe si está (Mac: Homebrew; Windows: winget/choco/scoop o PATH). Sin ffprobe: las fotos se leen solas (PNG/JPEG/WebP/GIF)
// y para video/audio hay que pasar la duración a mano.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { execFileSync } = require("child_process");

const EXT = {
  video: [".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi", ".mts", ".m2ts", ".3gp"],
  foto: [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".heic", ".tif", ".tiff"],
  audio: [".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".aiff", ".aif", ".opus"],
};
const tipoPorExtension = (f) => { const e = path.extname(f).toLowerCase(); return EXT.video.includes(e) ? "video" : EXT.foto.includes(e) ? "foto" : EXT.audio.includes(e) ? "audio" : null; };

let _ffprobe;
function ffprobe() {
  if (_ffprobe !== undefined) return _ffprobe;
  const cands = [process.env.MOVIBES_FFPROBE, "/opt/homebrew/bin/ffprobe", "/usr/local/bin/ffprobe", "/usr/bin/ffprobe"];
  if ((process.env.MOVIBES_PLATAFORMA || process.platform) === "win32") {
    const L = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    cands.push(path.join(L, "Microsoft", "WinGet", "Links", "ffprobe.exe"), "C:\\ProgramData\\chocolatey\\bin\\ffprobe.exe", path.join(os.homedir(), "scoop", "shims", "ffprobe.exe"));
  }
  for (const c of cands.filter(Boolean)) if (fs.existsSync(c)) return (_ffprobe = c);
  try { execFileSync((process.env.MOVIBES_PLATAFORMA || process.platform) === "win32" ? "ffprobe.exe" : "ffprobe", ["-version"], { stdio: "ignore", timeout: 8000, windowsHide: true }); return (_ffprobe = (process.env.MOVIBES_PLATAFORMA || process.platform) === "win32" ? "ffprobe.exe" : "ffprobe"); } catch {}
  return (_ffprobe = null);
}

// tamaño de imagen leyendo la cabecera (sin programas externos)
function tamanoImagen(archivo) {
  const fd = fs.openSync(archivo, "r"); const b = Buffer.alloc(65536); const n = fs.readSync(fd, b, 0, b.length, 0); fs.closeSync(fd);
  if (n > 24 && b.readUInt32BE(0) === 0x89504e47) return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20) };                       // PNG
  if (n > 10 && b.toString("ascii", 0, 3) === "GIF") return { ancho: b.readUInt16LE(6), alto: b.readUInt16LE(8) };                     // GIF
  if (n > 30 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {                                         // WebP
    const t = b.toString("ascii", 12, 16);
    if (t === "VP8X") return { ancho: 1 + b.readUIntLE(24, 3), alto: 1 + b.readUIntLE(27, 3) };
    if (t === "VP8 ") return { ancho: b.readUInt16LE(26) & 0x3fff, alto: b.readUInt16LE(28) & 0x3fff };
    if (t === "VP8L") { const v = b.readUInt32LE(21); return { ancho: (v & 0x3fff) + 1, alto: ((v >> 14) & 0x3fff) + 1 }; }
  }
  if (n > 4 && b[0] === 0xff && b[1] === 0xd8) {                                                                                         // JPEG
    let i = 2;
    while (i + 9 < n) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], L = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { ancho: b.readUInt16BE(i + 7), alto: b.readUInt16BE(i + 5) };
      i += 2 + L;
    }
  }
  return null;
}

// → { tipo: "video"|"foto"|"audio", duracion_us, ancho, alto, tiene_audio }
function leerMedio(archivo, { duracion } = {}) {
  const porExt = tipoPorExtension(archivo);
  if (!porExt) throw new Error("Tipo de archivo no soportado: " + path.extname(archivo) + " (usa video mp4/mov, foto png/jpg/webp o audio mp3/wav/m4a).");
  const fp = ffprobe();
  if (fp) {
    try {
      const out = execFileSync(fp, ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", archivo], { timeout: 30000, maxBuffer: 8 << 20, windowsHide: true }).toString("utf8");
      const j = JSON.parse(out), st = j.streams || [];
      const v = st.find((s) => s.codec_type === "video" && !(s.disposition && s.disposition.attached_pic)), a = st.find((s) => s.codec_type === "audio");
      const dur = Number((j.format && j.format.duration) || (v && v.duration) || (a && a.duration) || 0);
      if (porExt === "foto" || (v && !a && (!dur || dur < 0.05) && porExt !== "video")) {
        return { tipo: "foto", duracion_us: 10800000000, ancho: (v && v.width) || 0, alto: (v && v.height) || 0, tiene_audio: false };
      }
      if (porExt === "audio" || (!v && a)) {
        if (!a) throw new Error("Ese archivo no tiene audio.");
        return { tipo: "audio", duracion_us: Math.round(dur * 1e6), ancho: 0, alto: 0, tiene_audio: true };
      }
      if (!v) throw new Error("Ese archivo no tiene imagen de video.");
      let w = v.width || 0, h = v.height || 0;
      const rot = Math.abs(Number((v.tags && v.tags.rotate) || ((v.side_data_list || []).find((x) => x.rotation !== undefined) || {}).rotation || 0));
      if (rot === 90 || rot === 270) [w, h] = [h, w];
      return { tipo: "video", duracion_us: Math.round(dur * 1e6), ancho: w, alto: h, tiene_audio: !!a };
    } catch (e) { if (/no tiene/.test(String(e.message))) throw e; /* cae al plan B */ }
  }
  if (porExt === "foto") { const t = tamanoImagen(archivo) || { ancho: 1920, alto: 1080 }; return { tipo: "foto", duracion_us: 10800000000, ancho: t.ancho, alto: t.alto, tiene_audio: false }; }
  if (!duracion) throw new Error("No encuentro ffprobe (viene con ffmpeg) para medir este " + porExt + ". Instala ffmpeg o pasa «duracion» en segundos.");
  return { tipo: porExt, duracion_us: Math.round(duracion * 1e6), ancho: porExt === "video" ? 1920 : 0, alto: porExt === "video" ? 1080 : 0, tiene_audio: true };
}

module.exports = { leerMedio, tipoPorExtension, ffprobe, tamanoImagen, EXT };
