// Mov.ibes para CapCut — el MODELO del borrador (draft) de CapCut: funciones puras sobre el JSON (sin disco).
// Unidades de CapCut: tiempos en MICROSEGUNDOS; posición en unidades de medio lienzo (-1..1, y positivo = arriba);
// escala multiplicador; rotación en grados; volumen lineal (1 = 100 %); colores de texto 0..1.
// Las herramientas reciben SEGUNDOS y nombres simples; aquí se traduce.
"use strict";
const { us, seg, nuevoId } = require("./comun");
const { CATEGORIAS_MATERIALES } = require("./plantilla");

const RENDER = { video: 0, audio: 0, effect: 10000, filter: 11000, sticker: 14000, text: 15000 };
const TIPOS_PISTA = ["video", "audio", "text", "effect", "filter", "sticker", "adjust"];
const NOMBRE_PISTA = { video: "video", audio: "audio", text: "texto", effect: "efectos", filter: "filtros", sticker: "stickers", adjust: "ajuste" };
const FORMATOS = { "9:16": [9, 16], "16:9": [16, 9], "1:1": [1, 1], "4:5": [4, 5], "3:4": [3, 4], "4:3": [4, 3] };

function lienzo(formato, lado = 1080) {
  const [a, b] = FORMATOS[formato]; const corto = Math.min(a, b);
  const ancho = Math.round((lado * a) / corto / 2) * 2, alto = Math.round((lado * b) / corto / 2) * 2;
  return { ancho, alto, ratio: formato };
}

function asegurar(d) {
  if (!d || typeof d !== "object") throw new Error("El borrador no es válido.");
  if (!d.materials || typeof d.materials !== "object") d.materials = {};
  for (const k of CATEGORIAS_MATERIALES) if (d.materials[k] !== undefined && !Array.isArray(d.materials[k])) throw new Error("materials." + k + " no es una lista");
  if (!Array.isArray(d.tracks)) d.tracks = [];
  return d;
}
const lista = (d, k) => (Array.isArray(d.materials[k]) ? d.materials[k] : (d.materials[k] = []));
function todosLosMateriales(d) { const m = new Map(); for (const [k, v] of Object.entries(d.materials || {})) if (Array.isArray(v)) for (const x of v) if (x && x.id) m.set(x.id, { cat: k, x }); return m; }
const finSeg = (s) => s.target_timerange.start + s.target_timerange.duration;

// ── pistas ──
const pistasDe = (d, tipo) => d.tracks.filter((t) => t.type === tipo);
function crearPista(d, tipo, nombre) {
  const t = { attribute: 0, flag: 0, id: nuevoId(), is_default_name: !nombre, name: nombre || "", segments: [], type: tipo };
  d.tracks.push(t); return t;
}
function libre(t, ini, fin, excepto) {
  return !t.segments.some((s) => s.id !== excepto && ini < finSeg(s) - 1 && fin > s.target_timerange.start + 1);
}
// pista: número desde 1 (1 = la principal/primera de ese tipo) · "nueva" · nombre exacto · nada = la primera con espacio (o una nueva)
function elegirPista(d, tipo, sel, ini, fin, nombreNueva) {
  if (typeof sel === "string" && /^\s*\d+\s*$/.test(sel)) sel = Number(sel);
  const ps = pistasDe(d, tipo);
  if (sel === "nueva") return crearPista(d, tipo, nombreNueva);
  if (typeof sel === "number") {
    if (sel >= 1 && sel <= ps.length) { if (!libre(ps[sel - 1], ini, fin)) throw new Error(`La pista de ${NOMBRE_PISTA[tipo]} ${sel} ya tiene algo entre ${seg(ini)} s y ${seg(fin)} s. Usa otra pista (o pista:"nueva") u otro tiempo.`); return ps[sel - 1]; }
    if (sel === ps.length + 1) return crearPista(d, tipo, nombreNueva);
    throw new Error(`No existe la pista de ${NOMBRE_PISTA[tipo]} ${sel} (hay ${ps.length}). Usa ${ps.length + 1} o "nueva" para crear otra.`);
  }
  if (typeof sel === "string" && sel) {
    const t = ps.find((x) => x.name === sel); if (t) { if (!libre(t, ini, fin)) throw new Error(`La pista «${sel}» ya tiene algo en ese tiempo.`); return t; }
    return crearPista(d, tipo, sel);
  }
  return ps.find((t) => libre(t, ini, fin)) || crearPista(d, tipo, nombreNueva);
}
function buscarSegmento(d, id) {
  for (const t of d.tracks) { const i = (t.segments || []).findIndex((s) => s.id === id); if (i >= 0) return { pista: t, i, s: t.segments[i] }; }
  throw new Error("No encuentro el clip «" + String(id).slice(0, 60) + "». Usa movibes_capcut_leer_proyecto para ver los ids.");
}
const ordenar = (t) => t.segments.sort((a, b) => a.target_timerange.start - b.target_timerange.start);

// ── materiales ──
function materialVideo(m) {
  return { aigc_type: "none", audio_fade: null, cartoon_path: "", category_id: "", category_name: "local", check_flag: 63487,
    crop: { lower_left_x: 0, lower_left_y: 1, lower_right_x: 1, lower_right_y: 1, upper_left_x: 0, upper_left_y: 0, upper_right_x: 1, upper_right_y: 0 },
    crop_ratio: "free", crop_scale: 1, duration: m.duracion_us, extra_type_option: 0, formula_id: "", freeze: null, has_audio: !!m.tiene_audio,
    height: m.alto, id: nuevoId(), intensifies_audio_path: "", intensifies_path: "", is_ai_generate_content: !!m.ia, is_copyright: false,
    is_text_edit_overdub: false, is_unified_beauty_mode: false, local_id: "", local_material_id: m.local_material_id || "", material_id: "",
    material_name: m.nombre, material_url: "", matting: { flag: 0, has_use_quick_brush: false, has_use_quick_eraser: false, interactiveTime: [], path: "", strokes: [] },
    media_path: "", object_locked: null, origin_material_id: "", path: m.ruta, picture_from: "none", picture_set_category_id: "", picture_set_category_name: "",
    request_id: "", reverse_intensifies_path: "", reverse_path: "", smart_motion: null, source: 0, source_platform: 0,
    stable: { matrix_path: "", stable_level: 0, time_range: { duration: 0, start: 0 } }, team_id: "", type: m.tipo === "foto" ? "photo" : "video",
    video_algorithm: { algorithms: [], complement_frame_config: null, deflicker: null, gameplay_configs: [], motion_blur_config: null, noise_reduction: null, path: "", quality_enhance: null, time_range: null },
    width: m.ancho };
}
function materialAudio(m) {
  const id = nuevoId();
  return { app_id: 0, category_id: "", category_name: "local", check_flag: 1, copyright_limit_type: "none", duration: m.duracion_us, effect_id: "", formula_id: "",
    id, intensifies_path: "", is_ai_clone_tone: false, is_text_edit_overdub: false, is_ugc: false, local_material_id: m.local_material_id || "",
    music_id: id.replace(/-/g, "").toLowerCase(), name: m.nombre, path: m.ruta, query: "", request_id: "", resource_id: "", search_id: "", source_from: "",
    source_platform: 0, team_id: "", text_id: "", tone_category_id: "", tone_category_name: "", tone_effect_id: "", tone_effect_name: "", tone_platform: "",
    tone_second_category_id: "", tone_second_category_name: "", tone_speaker: "", tone_type: "", type: "extract_music", video_id: "", wave_points: [] };
}
// agrega el medio al proyecto (si ya está, devuelve el mismo) → { id, cat }
function agregarMedio(d, m) {
  asegurar(d);
  const cat = m.tipo === "audio" ? "audios" : "videos";
  const ya = lista(d, cat).find((x) => x.path === m.ruta);
  if (ya) { if (m.local_material_id && !ya.local_material_id) ya.local_material_id = m.local_material_id; return { id: ya.id, cat, nuevo: false }; }
  const mat = m.tipo === "audio" ? materialAudio(m) : materialVideo(m);
  lista(d, cat).push(mat); return { id: mat.id, cat, nuevo: true };
}
function medio(d, id) {
  const v = lista(d, "videos").find((x) => x.id === id); if (v) return { cat: "videos", x: v, tipo: v.type === "photo" ? "foto" : "video" };
  const a = lista(d, "audios").find((x) => x.id === id); if (a) return { cat: "audios", x: a, tipo: "audio" };
  throw new Error("No encuentro el medio «" + String(id).slice(0, 60) + "» en el proyecto (usa movibes_capcut_importar o el archivo).");
}
const nuevaVelocidad = (d, v) => { const x = { curve_speed: null, id: nuevoId(), mode: 0, speed: v, type: "speed" }; lista(d, "speeds").push(x); return x; };

function segmentoBase(material_id, target, { fuente = null, velocidad = 1, volumen = 1, visual = true, extra = [] } = {}) {
  return { caption_info: null, cartoon: false,
    clip: visual ? { alpha: 1, flip: { horizontal: false, vertical: false }, rotation: 0, scale: { x: 1, y: 1 }, transform: { x: 0, y: 0 } } : null,
    common_keyframes: [], enable_adjust: visual, enable_color_correct_adjust: false, enable_color_curves: true, enable_color_match_adjust: false,
    enable_color_wheels: true, enable_lut: visual, enable_smart_color_adjust: false, extra_material_refs: extra, group_id: "",
    hdr_settings: visual ? { intensity: 1, mode: 1, nits: 1000 } : null, id: nuevoId(), intensifies_audio: false, is_placeholder: false,
    is_tone_modify: false, keyframe_refs: [], last_nonzero_volume: 1, material_id, render_index: 0,
    responsive_layout: { enable: false, horizontal_pos_layout: 0, size_layout: 0, target_follow: "", vertical_pos_layout: 0 },
    reverse: false, source_timerange: fuente, speed: velocidad, target_timerange: target, template_id: "", template_scene: "default",
    track_attribute: 0, track_render_index: 0, uniform_scale: { on: true, value: 1 }, visible: true, volume: volumen };
}
function aplicarTransformacion(s, a) {
  if (!s.clip) { if ([a.escala, a.x, a.y, a.rotacion, a.opacidad, a.voltear].some((v) => v !== undefined)) throw new Error("Los clips de audio no tienen imagen (escala/posición/opacidad)."); return; }
  if (a.escala !== undefined) { s.clip.scale = { x: a.escala, y: a.escala }; s.uniform_scale = { on: true, value: 1 }; }
  if (a.x !== undefined) s.clip.transform.x = a.x;
  if (a.y !== undefined) s.clip.transform.y = a.y;
  if (a.rotacion !== undefined) s.clip.rotation = a.rotacion;
  if (a.opacidad !== undefined) s.clip.alpha = a.opacidad;
  if (a.voltear) s.clip.flip = { horizontal: a.voltear === "horizontal" || a.voltear === "ambos", vertical: a.voltear === "vertical" || a.voltear === "ambos" };
}

// «centro» (0–1) = dónde está la persona a lo ancho del original: llena el lienzo sin barras y la deja en el medio.
// CapCut arranca mostrando el medio completo («contener»); la posición x va en medios lienzos.
function llenar(d, M, centro) {
  const c = d.canvas_config || {}, W = c.width, H = c.height, w = M.x.width, h = M.x.height;
  if (!(W > 0 && H > 0 && w > 0 && h > 0)) return {};
  const lleno = Math.max(W / w, H / h), visto = w * lleno, sobra = (visto - W) / 2;
  const x = Math.max(-sobra, Math.min(sobra, (0.5 - centro) * visto)) / (W / 2);
  return { escala: Math.round(lleno / Math.min(W / w, H / h) * 1e4) / 1e4, x: Math.round(x * 1e4) / 1e4 || 0 };
}

// ── colocar un medio en la línea de tiempo ──
// a: { medio_id, inicio, duracion?, desde?, velocidad?, volumen?, pista?, escala?, x?, y?, rotacion?, opacidad?, fondo?, color_fondo? }
function colocar(d, a) {
  asegurar(d);
  const M = medio(d, a.medio_id), v = a.velocidad || 1;
  const desde = us(a.desde || 0), ini = us(a.inicio || 0);
  let dur;
  if (M.tipo === "foto") dur = us(a.duracion || 3);
  else {
    const resto = M.x.duration - desde;
    if (resto <= 0) throw new Error(`«desde» (${a.desde} s) pasa el final del medio (${seg(M.x.duration)} s).`);
    dur = a.duracion ? us(a.duracion) : Math.floor(resto / v);
    if (Math.round(dur * v) > resto + 1000) throw new Error(`El medio dura ${seg(M.x.duration)} s: desde ${a.desde || 0} s a velocidad ${v} solo alcanzan ${seg(resto / v)} s de línea de tiempo.`);
  }
  if (dur <= 0) throw new Error("La duración debe ser mayor que 0.");
  const tipoPista = M.tipo === "audio" ? "audio" : "video";
  const t = elegirPista(d, tipoPista, a.pista, ini, ini + dur, tipoPista === "audio" ? "" : "");
  const vel = nuevaVelocidad(d, v), extra = [vel.id];
  if (a.fondo && tipoPista === "video") {
    const c = { album_image: "", blur: a.fondo === "desenfoque" ? 0.375 : 0, color: a.fondo === "color" ? "#" + String(a.color_fondo || "#000000").replace("#", "").toLowerCase() + "ff" : "",
      id: nuevoId(), image: "", image_id: "", image_name: "", source_platform: 0, team_id: "", type: a.fondo === "desenfoque" ? "canvas_blur" : "canvas_color" };
    lista(d, "canvases").push(c); extra.push(c.id);
  }
  const s = segmentoBase(M.x.id, { start: ini, duration: dur }, { fuente: { start: M.tipo === "foto" ? 0 : desde, duration: Math.round(dur * (M.tipo === "foto" ? 1 : v)) },
    velocidad: v, volumen: a.volumen !== undefined ? a.volumen : 1, visual: tipoPista === "video", extra });
  aplicarTransformacion(s, tipoPista === "video" && a.centro !== undefined ? { ...a, ...llenar(d, M, a.centro), ...(a.escala !== undefined ? { escala: a.escala } : {}), ...(a.x !== undefined ? { x: a.x } : {}) } : a);
  t.segments.push(s); ordenar(t);
  return { clip_id: s.id, pista: pistasDe(d, tipoPista).indexOf(t) + 1, tipo_pista: tipoPista, inicio: seg(ini), fin: seg(ini + dur), duracion: seg(dur) };
}

// ── editar clips ──
function mover(d, { clip_id, inicio, pista }) {
  const { pista: t, i, s } = buscarSegmento(d, clip_id), dur = s.target_timerange.duration, ini = inicio !== undefined ? us(inicio) : s.target_timerange.start;
  let destino = t;
  if (pista !== undefined) { t.segments.splice(i, 1); try { destino = elegirPista(d, t.type, pista, ini, ini + dur); } catch (e) { t.segments.splice(i, 0, s); throw e; } destino.segments.push(s); }
  else if (!libre(t, ini, ini + dur, s.id)) throw new Error(`Ahí ya hay otro clip (${seg(ini)}–${seg(ini + dur)} s). Elige otro tiempo u otra pista.`);
  s.target_timerange.start = ini; ordenar(destino); if (destino !== t) quitarPistaSiVacia(d, t);
  return { clip_id, inicio: seg(ini), fin: seg(ini + dur), pista: pistasDe(d, destino.type).indexOf(destino) + 1 };
}
function velocidadDe(d, s) { const sp = lista(d, "speeds").find((x) => s.extra_material_refs.includes(x.id)); return sp; }
function recortar(d, { clip_id, desde, duracion }) {
  const { pista: t, s } = buscarSegmento(d, clip_id);
  const v = s.speed || 1, M = (() => { try { return medio(d, s.material_id); } catch { return null; } })();
  if (desde !== undefined) {
    if (!s.source_timerange) throw new Error("Este clip no tiene «desde» (texto/efecto): usa duracion.");
    s.source_timerange.start = us(desde);
  }
  let dur = duracion !== undefined ? us(duracion) : s.target_timerange.duration;
  if (s.source_timerange) {
    if (M && M.tipo !== "foto") {
      const resto = M.x.duration - s.source_timerange.start;
      if (resto <= 0) throw new Error("«desde» pasa el final del medio.");
      if (Math.round(dur * v) > resto + 1000) { if (duracion !== undefined) throw new Error(`Solo quedan ${seg(resto / v)} s del medio desde ese punto.`); dur = Math.floor(resto / v); }
    }
    s.source_timerange.duration = Math.round(dur * (M && M.tipo === "foto" ? 1 : v));
  }
  if (!libre(t, s.target_timerange.start, s.target_timerange.start + dur, s.id)) throw new Error("Así se encima con el clip siguiente: muévelo primero o usa menos duración.");
  s.target_timerange.duration = dur;
  return { clip_id, desde: s.source_timerange ? seg(s.source_timerange.start) : null, inicio: seg(s.target_timerange.start), fin: seg(finSeg(s)), duracion: seg(dur) };
}
/* cámara lenta sin pisar la siguiente toma. modo "mantener" (por defecto): el clip conserva su lugar y su largo en la
   línea y muestra menos tiempo de la toma (lo normal en un montaje al ritmo). modo "empujar": el clip se alarga y corre todo lo que
   viene después en esa pista (sin huecos). modo "estricto": como antes, falla si se encima. */
function velocidad(d, { clip_id, velocidad: v, modo }) {
  const { pista: t, s } = buscarSegmento(d, clip_id);
  if (!s.source_timerange) throw new Error("Solo los clips de video/audio tienen velocidad.");
  const M = medio(d, s.material_id); if (M.tipo === "foto") throw new Error("Una foto no tiene velocidad: cambia su duración con movibes_capcut_recortar.");
  let dur = Math.round(s.source_timerange.duration / v); const antes = s.target_timerange.duration, fin0 = s.target_timerange.start + antes;
  const m = modo || "mantener";
  if (m === "mantener" && dur > antes) { dur = antes; s.source_timerange.duration = Math.round(antes * v); }
  else if (m === "mantener" && dur < antes) {   // acelerar: si la toma no alcanza para llenar su lugar, se alarga el pedazo usado (sin dejar negro)
    const resto = M.x.duration - s.source_timerange.start, hace = Math.round(antes * v);
    if (hace <= resto) { s.source_timerange.duration = hace; dur = antes; }
  }
  if (m === "empujar" && dur !== antes) { const delta = dur - antes; for (const o of t.segments) if (o.id !== s.id && o.target_timerange.start >= fin0 - 1000) o.target_timerange.start += delta; }
  if (!libre(t, s.target_timerange.start, s.target_timerange.start + dur, s.id)) throw new Error(`A ${v}x el clip dura ${seg(dur)} s y se encima con el siguiente: usa modo "mantener" o "empujar".`);
  let sp = velocidadDe(d, s); if (!sp) { sp = nuevaVelocidad(d, v); s.extra_material_refs.push(sp.id); }
  sp.speed = v; sp.mode = 0; sp.curve_speed = null; s.speed = v; s.target_timerange.duration = dur;
  return { clip_id, velocidad: v, modo: m, duracion: seg(dur), fin: seg(finSeg(s)) };
}
function dividir(d, { clip_id, en }) {
  const { pista: t, s } = buscarSegmento(d, clip_id), corte = us(en), ini = s.target_timerange.start, fin = finSeg(s);
  if (corte <= ini + 1000 || corte >= fin - 1000) throw new Error(`El corte debe caer dentro del clip (${seg(ini)}–${seg(fin)} s).`);
  const b = JSON.parse(JSON.stringify(s)); b.id = nuevoId();
  const d1 = corte - ini, d2 = fin - corte, v = s.speed || 1;
  s.target_timerange.duration = d1; b.target_timerange = { start: corte, duration: d2 };
  if (s.source_timerange) { const foto = (() => { try { return medio(d, s.material_id).tipo === "foto"; } catch { return false; } })(); const f = foto ? 1 : v;
    s.source_timerange.duration = Math.round(d1 * f); b.source_timerange = { start: s.source_timerange.start + Math.round(d1 * f), duration: Math.round(d2 * f) }; }
  // materiales propios por clip (velocidad, fondo, fundido): copia nueva para el segundo pedazo; la transición queda en el segundo (va al final)
  const mats = todosLosMateriales(d);
  b.extra_material_refs = b.extra_material_refs.map((id) => { const m = mats.get(id); if (!m || !["speeds", "canvases", "audio_fades", "effects", "video_effects"].includes(m.cat)) return id;
    const c = JSON.parse(JSON.stringify(m.x)); c.id = nuevoId(); lista(d, m.cat).push(c); return c.id; });
  s.extra_material_refs = s.extra_material_refs.filter((id) => !(mats.get(id) && mats.get(id).cat === "transitions"));
  t.segments.push(b); ordenar(t);
  return { antes: { clip_id: s.id, inicio: seg(ini), fin: seg(corte) }, despues: { clip_id: b.id, inicio: seg(corte), fin: seg(fin) } };
}
function quitar(d, { clip_id }) {
  const { pista: t, i, s } = buscarSegmento(d, clip_id);
  t.segments.splice(i, 1);
  limpiarHuerfanos(d); quitarPistaSiVacia(d, t);
  return { quitado: clip_id, era: { inicio: seg(s.target_timerange.start), fin: seg(finSeg(s)) } };
}
// materiales "de clip" (velocidad, fondo, fundido, transición, filtro de clip, texto, efecto) que ya nadie usa → fuera. Los medios importados se quedan.
function limpiarHuerfanos(d) {
  const usados = new Set();
  for (const t of d.tracks) for (const s of t.segments || []) { usados.add(s.material_id); for (const r of s.extra_material_refs || []) usados.add(r); }
  for (const k of ["speeds", "canvases", "audio_fades", "transitions", "texts", "video_effects", "effects", "material_animations"]) if (Array.isArray(d.materials[k])) d.materials[k] = d.materials[k].filter((x) => usados.has(x.id));
}
// solo la pista que esta operación dejó vacía (nunca la principal de video ni pistas vacías que ya tenía el usuario)
function quitarPistaSiVacia(d, t) { if (!t.segments.length && !(t.type === "video" && pistasDe(d, "video")[0] === t)) d.tracks = d.tracks.filter((x) => x !== t); }

function volumen(d, { clip_id, volumen: vol, fundido_entrada, fundido_salida }) {
  const { s } = buscarSegmento(d, clip_id);
  if (!s.source_timerange) throw new Error("Ese clip no tiene sonido.");
  if (vol !== undefined) { s.volume = vol; if (vol > 0) s.last_nonzero_volume = vol; }
  if (fundido_entrada !== undefined || fundido_salida !== undefined) {
    const mats = todosLosMateriales(d);
    let f = s.extra_material_refs.map((id) => mats.get(id)).find((m) => m && m.cat === "audio_fades");
    if (!f) { const x = { fade_in_duration: 0, fade_out_duration: 0, fade_type: 0, id: nuevoId(), type: "audio_fade" }; lista(d, "audio_fades").push(x); s.extra_material_refs.push(x.id); f = { x }; }
    const dur = s.target_timerange.duration;
    if (fundido_entrada !== undefined) f.x.fade_in_duration = Math.min(us(fundido_entrada), dur);
    if (fundido_salida !== undefined) f.x.fade_out_duration = Math.min(us(fundido_salida), dur);
    if (!f.x.fade_in_duration && !f.x.fade_out_duration) { s.extra_material_refs = s.extra_material_refs.filter((r) => r !== f.x.id); limpiarHuerfanos(d); }
  }
  return { clip_id, volumen: s.volume, porcentaje: Math.round(s.volume * 100) };
}
function transformar(d, a) { const { s } = buscarSegmento(d, a.clip_id); aplicarTransformacion(s, a); return { clip_id: a.clip_id, clip: s.clip }; }

// ── texto ──
const hexA01 = (h) => { const x = String(h || "#ffffff").replace("#", ""); return [0, 2, 4].map((i) => Math.round((parseInt(x.slice(i, i + 2), 16) / 255) * 1000) / 1000); };
const ALINEACION = { izquierda: 0, centro: 1, derecha: 2 };
function posicionTexto(d, pos) {
  if (pos === undefined || pos === "centro") return 0;
  const c = d.canvas_config || {}, vertical = (c.height || 1920) > (c.width || 1080), cuadrado = c.height === c.width;
  if (pos === "abajo_seguro") return vertical ? -0.45 : cuadrado ? -0.6 : -0.72;          // por encima de la interfaz de TikTok/Reels/Shorts
  if (pos === "arriba_seguro") return vertical ? 0.55 : cuadrado ? 0.6 : 0.72;
  return 0;
}
function materialTexto(texto, e = {}) {
  const largo = texto.length;                                       // los rangos de estilo van en unidades UTF-16 (= .length de JavaScript)
  const estilo = { fill: { alpha: 1, content: { render_type: "solid", solid: { alpha: 1, color: hexA01(e.color) } } }, range: [0, largo],
    size: e.tamano || 8, bold: !!e.negrita, italic: !!e.cursiva, underline: !!e.subrayado,
    strokes: e.borde_color ? [{ content: { solid: { alpha: 1, color: hexA01(e.borde_color) } }, width: ((e.borde_ancho !== undefined ? e.borde_ancho : 40) / 100) * 0.2 }] : [] };
  let check = 7; if (e.borde_color) check |= 8; if (e.fondo_color) check |= 16; if (e.sombra) check |= 32;
  const m = { add_type: 0, alignment: ALINEACION[e.alineacion || "centro"], background_alpha: e.fondo_color ? (e.fondo_opacidad !== undefined ? e.fondo_opacidad : 0.7) : 1,
    background_color: e.fondo_color ? "#" + e.fondo_color.replace("#", "").toLowerCase() : "", background_height: 0.14, background_horizontal_offset: 0,
    background_round_radius: e.fondo_color ? 0.2 : 0, background_style: e.fondo_color ? 1 : 0, background_vertical_offset: 0, background_width: 0.14,
    bold_width: 0, border_alpha: 1, border_color: e.borde_color ? "#" + e.borde_color.replace("#", "").toLowerCase() : "", border_width: 0.08,
    check_flag: check, combo_info: { text_templates: [] }, content: JSON.stringify({ styles: [estilo], text: texto }), fixed_height: -1, fixed_width: -1,
    font_category_id: "", font_category_name: "", font_id: "", font_name: "", font_path: "", font_resource_id: "", font_size: 15, font_source_platform: 0,
    font_team_id: "", font_title: "none", font_url: "", fonts: [], force_apply_line_max_width: false, global_alpha: 1, group_id: "",
    has_shadow: !!e.sombra, id: nuevoId(), initial_scale: 1, inner_padding: -1, is_rich_text: false, italic_degree: 0, ktv_color: "", language: "",
    layer_weight: 1, letter_spacing: (e.espaciado || 0) * 0.05, line_feed: 1, line_max_width: e.ancho_maximo || 0.82, line_spacing: 0.02 + (e.interlineado || 0) * 0.05,
    multi_language_current: "none", name: "", original_size: [], preset_category: "", preset_category_id: "", preset_has_set_alignment: false, preset_id: "",
    preset_index: 0, preset_name: "", recognize_task_id: "", recognize_type: 0, relevance_segment: [], shadow_alpha: 0.9, shadow_angle: -45,
    shadow_color: e.sombra ? "#000000" : "", shadow_distance: 5, shadow_point: { x: 0.6363961030678928, y: -0.6363961030678928 }, shadow_smoothing: 0.45,
    shape_clip_x: false, shape_clip_y: false, source_from: "", style_name: "", sub_type: 0, subtitle_keywords: null, subtitle_template_original_fontsize: 0,
    text_alpha: 1, text_color: e.color ? "#" + e.color.replace("#", "").toLowerCase() : "#ffffff", text_curve: null, text_preset_resource_id: "", text_size: 30,
    text_to_audio_ids: [], tts_auto_update: false, type: "text", typesetting: 0, underline: !!e.subrayado, underline_offset: 0.22, underline_width: 0.05,
    use_effect_default_color: true, words: { end_time: [], start_time: [], text: [] } };
  return m;
}
// a: { texto, inicio, duracion, estilo?, posicion?, x?, y?, escala?, pista? }
function texto(d, a, nombrePista) {
  asegurar(d);
  const ini = us(a.inicio), dur = us(a.duracion);
  if (dur <= 0) throw new Error("La duración del texto debe ser mayor que 0.");
  const m = materialTexto(a.texto, a.estilo || {}); lista(d, "texts").push(m);
  const t = elegirPista(d, "text", a.pista, ini, ini + dur, nombrePista);
  const s = segmentoBase(m.id, { start: ini, duration: dur }, { visual: true, extra: [] });
  s.hdr_settings = null; s.enable_adjust = false; s.enable_lut = false; s.render_index = RENDER.text;
  s.clip.transform.y = a.y !== undefined ? a.y : posicionTexto(d, a.posicion);
  aplicarTransformacion(s, { x: a.x, escala: a.escala });
  t.segments.push(s); ordenar(t);
  return { clip_id: s.id, pista: pistasDe(d, "text").indexOf(t) + 1, inicio: seg(ini), fin: seg(ini + dur) };
}
function parsearSRT(txt) {
  const t = (h) => { const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(h); if (!m) throw new Error("Tiempo SRT inválido: " + h); return +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, "0").slice(0, 3) / 1000; };
  const out = [];
  for (const b of String(txt).replace(/\r/g, "").split(/\n\s*\n/)) {
    const ls = b.split("\n").map((x) => x.trim()).filter(Boolean); const k = ls.findIndex((l) => l.includes("-->")); if (k < 0) continue;
    const [i, f] = ls[k].split("-->").map((x) => x.trim()); const texto = ls.slice(k + 1).join("\n").replace(/<[^>]+>/g, "").trim();
    if (texto) out.push({ inicio: t(i), fin: t(f), texto });
  }
  return out;
}
function subtitulos(d, { segmentos, estilo, posicion, pista }) {
  if (!segmentos.length) throw new Error("No hay subtítulos para poner.");
  const nombre = typeof pista === "string" && pista !== "nueva" ? pista : "Subtítulos Mov.ibes";
  const ps = pistasDe(d, "text"); let t = ps.find((x) => x.name === nombre);
  const ordenados = [...segmentos].sort((a, b) => a.inicio - b.inicio);
  for (let i = 0; i < ordenados.length; i++) {
    const s = ordenados[i]; if (!(s.fin > s.inicio)) throw new Error(`Subtítulo ${i + 1}: el fin debe ser mayor que el inicio.`);
    if (i && s.inicio < ordenados[i - 1].fin - 0.001) ordenados[i - 1].fin = s.inicio;           // sin encimarse
  }
  if (!t) t = crearPista(d, "text", nombre);
  const ids = [];
  for (const s of ordenados) {
    if (!(s.fin > s.inicio)) continue;
    const r = texto(d, { texto: s.texto, inicio: s.inicio, duracion: Math.round((s.fin - s.inicio) * 1e6) / 1e6, estilo: estilo || { tamano: 7, negrita: true, borde_color: "#000000", borde_ancho: 40 }, posicion: posicion || "abajo_seguro", pista: t.name }, nombre);
    ids.push(r.clip_id);
  }
  return { pista: pistasDe(d, "text").indexOf(t) + 1, nombre_pista: nombre, subtitulos: ids.length, desde: ordenados[0].inicio, hasta: ordenados[ordenados.length - 1].fin };
}

// ── transiciones, efectos, filtros (con materiales del catálogo: plantilla JSON tal cual la escribió CapCut) ──
const instanciar = (item, extra) => { const x = JSON.parse(JSON.stringify(item.plantilla)); x.id = nuevoId(); return Object.assign(x, extra || {}); };
function transicion(d, { clip_id, item, duracion }) {
  const { pista: t, s } = buscarSegmento(d, clip_id);
  if (t.type !== "video") throw new Error("Las transiciones van entre clips de video/foto.");
  const sig = t.segments.find((x) => Math.abs(x.target_timerange.start - finSeg(s)) <= 34000 && x.id !== s.id);
  if (!sig) throw new Error("La transición va en un CORTE: el clip debe tener otro clip pegado justo después en la misma pista.");
  const mats = todosLosMateriales(d);
  s.extra_material_refs = s.extra_material_refs.filter((id) => !(mats.get(id) && mats.get(id).cat === "transitions"));
  const dur = us(duracion !== undefined ? duracion : seg(item.plantilla.duration || 500000));
  const max = Math.min(s.target_timerange.duration, sig.target_timerange.duration);
  const x = instanciar(item, { duration: Math.min(dur, max) }); lista(d, "transitions").push(x); s.extra_material_refs.push(x.id);
  limpiarHuerfanos(d);
  return { clip_id, siguiente: sig.id, transicion: x.name, duracion: seg(x.duration), en: seg(finSeg(s)) };
}
function quitarTransicion(d, { clip_id }) {
  const { s } = buscarSegmento(d, clip_id), mats = todosLosMateriales(d);
  s.extra_material_refs = s.extra_material_refs.filter((id) => !(mats.get(id) && mats.get(id).cat === "transitions")); limpiarHuerfanos(d);
  return { clip_id, transicion: null };
}
function efecto(d, { item, inicio, duracion, clip_id, pista }) {
  if (clip_id) {                                                    // efecto pegado a un clip
    const { s } = buscarSegmento(d, clip_id); const x = instanciar(item, { apply_target_type: 0 }); lista(d, "video_effects").push(x); s.extra_material_refs.push(x.id);
    return { clip_id, efecto: x.name, en: "clip" };
  }
  const ini = us(inicio), dur = us(duracion); if (dur <= 0) throw new Error("La duración debe ser mayor que 0.");
  const x = instanciar(item, { apply_target_type: 2, render_index: RENDER.effect }); lista(d, "video_effects").push(x);
  const t = elegirPista(d, "effect", pista, ini, ini + dur);
  const s = segmentoBase(x.id, { start: ini, duration: dur }, { visual: false }); s.render_index = RENDER.effect; s.track_render_index = 0;
  t.segments.push(s); ordenar(t);
  return { clip_id: s.id, efecto: x.name, inicio: seg(ini), fin: seg(ini + dur) };
}
function filtro(d, { item, intensidad, clip_id, inicio, duracion, pista }) {
  const val = (intensidad !== undefined ? intensidad : 100) / 100;
  if (clip_id) {
    const { s } = buscarSegmento(d, clip_id), mats = todosLosMateriales(d);
    s.extra_material_refs = s.extra_material_refs.filter((id) => !(mats.get(id) && mats.get(id).cat === "effects" && mats.get(id).x.type === "filter"));
    const x = instanciar(item, { value: val, apply_target_type: 0 }); lista(d, "effects").push(x); s.extra_material_refs.push(x.id); limpiarHuerfanos(d);
    return { clip_id, filtro: x.name, intensidad: Math.round(val * 100) };
  }
  const ini = us(inicio), dur = us(duracion); if (dur <= 0) throw new Error("La duración debe ser mayor que 0.");
  const x = instanciar(item, { value: val, apply_target_type: 2 }); lista(d, "effects").push(x);
  const t = elegirPista(d, "filter", pista, ini, ini + dur);
  const s = segmentoBase(x.id, { start: ini, duration: dur }, { visual: false }); s.render_index = RENDER.filter;
  t.segments.push(s); ordenar(t);
  return { clip_id: s.id, filtro: x.name, inicio: seg(ini), fin: seg(ini + dur), intensidad: Math.round(val * 100) };
}

// ── leer (resumen para la IA) y validar ──
function nombreDe(d, s, mats) {
  const m = mats.get(s.material_id); if (!m) return "(sin material)";
  if (m.cat === "texts") { try { return "«" + String(JSON.parse(m.x.content).text).slice(0, 80) + "»"; } catch { return "«texto»"; } }
  return m.x.material_name || m.x.name || m.x.type || m.cat;
}
function leer(d, { max = 400 } = {}) {
  asegurar(d); const mats = todosLosMateriales(d); let n = 0;
  const pistas = d.tracks.map((t) => {
    const k = pistasDe(d, t.type).indexOf(t) + 1;
    return { tipo: NOMBRE_PISTA[t.type] || t.type, n: k, nombre: t.name || undefined, silenciada: !!(t.attribute & 1) || undefined,
      clips: (t.segments || []).filter(() => n++ < max).map((s) => {
        const extras = (s.extra_material_refs || []).map((id) => mats.get(id)).filter(Boolean);
        const tr = extras.find((m) => m.cat === "transitions"), fl = extras.filter((m) => m.cat === "effects"), ef = extras.filter((m) => m.cat === "video_effects"), fd = extras.find((m) => m.cat === "audio_fades");
        return { clip_id: s.id, que: nombreDe(d, s, mats), inicio: seg(s.target_timerange.start), fin: seg(finSeg(s)),
          ...(s.source_timerange ? { desde: seg(s.source_timerange.start) } : {}), ...(s.speed && s.speed !== 1 ? { velocidad: s.speed } : {}),
          ...(s.source_timerange && s.volume !== 1 ? { volumen: s.volume } : {}), ...(tr ? { transicion_al_final: tr.x.name + " " + seg(tr.x.duration) + "s" } : {}),
          ...(fl.length ? { filtros: fl.map((m) => m.x.name) } : {}), ...(ef.length ? { efectos: ef.map((m) => m.x.name) } : {}),
          ...(fd ? { fundidos: { entrada: seg(fd.x.fade_in_duration), salida: seg(fd.x.fade_out_duration) } } : {}),
          ...(s.clip && (s.clip.transform.x || s.clip.transform.y || s.clip.scale.x !== 1 || s.clip.alpha !== 1) ? { imagen: { x: s.clip.transform.x, y: s.clip.transform.y, escala: s.clip.scale.x, opacidad: s.clip.alpha } } : {}) };
      }) };
  });
  const c = d.canvas_config || {};
  return { nombre: d.name || undefined, lienzo: { ancho: c.width, alto: c.height, formato: c.ratio }, fps: d.fps, duracion: seg(duracionTotal(d)),
    version_capcut: (d.last_modified_platform && d.last_modified_platform.app_version) || (d.platform && d.platform.app_version) || undefined,
    pistas, medios: [...lista(d, "videos").map((x) => ({ medio_id: x.id, nombre: x.material_name, tipo: x.type === "photo" ? "foto" : "video", duracion: x.type === "photo" ? undefined : seg(x.duration), ancho: x.width, alto: x.height })),
      ...lista(d, "audios").map((x) => ({ medio_id: x.id, nombre: x.name, tipo: "audio", duracion: seg(x.duration) }))].slice(0, 300),
    ...(n > max ? { nota: `Mostrando ${max} de ${n} clips.` } : {}) };
}
const duracionTotal = (d) => Math.max(0, ...d.tracks.flatMap((t) => (t.segments || []).map(finSeg)));
function validarDraft(d) {
  const errores = [], avisos = [];
  if (!d || typeof d !== "object" || Array.isArray(d)) return { ok: false, errores: ["el borrador no es un objeto"], avisos };
  if (!Array.isArray(d.tracks)) errores.push("falta la lista de pistas (tracks)");
  if (!d.materials || typeof d.materials !== "object") errores.push("faltan los materiales");
  if (errores.length) return { ok: false, errores, avisos };
  const mats = todosLosMateriales(d), ids = new Set();
  for (const t of d.tracks) {
    if (!TIPOS_PISTA.includes(t.type)) avisos.push("pista de tipo desconocido: " + t.type);
    if (!Array.isArray(t.segments)) { errores.push("pista sin lista de clips"); continue; }
    const ss = [...t.segments].sort((a, b) => a.target_timerange.start - b.target_timerange.start);
    for (let i = 0; i < ss.length; i++) {
      const s = ss[i], tr = s.target_timerange;
      if (!s.id || ids.has(s.id)) errores.push("clip con id vacío o repetido"); ids.add(s.id);
      if (!tr || !Number.isInteger(tr.start) || !Number.isInteger(tr.duration) || tr.start < 0 || tr.duration <= 0) { errores.push("clip " + s.id + ": tiempo inválido"); continue; }
      if (i && tr.start < finSeg(ss[i - 1]) - 1) errores.push(`clips encimados en una pista de ${t.type}: ${ss[i - 1].id} y ${s.id}`);
      if (!mats.has(s.material_id)) errores.push("clip " + s.id + ": su material no existe");
      for (const r of s.extra_material_refs || []) if (!mats.has(r)) avisos.push("clip " + s.id + ": referencia a material que no existe (" + r + ")");
      if (s.source_timerange && (!Number.isInteger(s.source_timerange.start) || s.source_timerange.start < 0 || s.source_timerange.duration <= 0)) errores.push("clip " + s.id + ": recorte inválido");
      const m = mats.get(s.material_id);
      if (m && (m.cat === "videos" || m.cat === "audios") && m.x.type !== "photo" && s.source_timerange && s.source_timerange.start + s.source_timerange.duration > m.x.duration + 50000)
        avisos.push("clip " + s.id + ": pide más de lo que dura el medio (quedaría negro o en silencio al final)");
      if (m && m.cat === "videos" && !m.x.local_material_id) avisos.push("medio " + (m.x.material_name || m.x.id) + ": sin registro en draft_meta_info (CapCut 9.3 puede marcarlo como faltante)");
    }
  }
  return { ok: !errores.length, errores: [...new Set(errores)].slice(0, 30), avisos: [...new Set(avisos)].slice(0, 30) };
}

module.exports = { lienzo, FORMATOS, asegurar, agregarMedio, medio, colocar, mover, recortar, velocidad, dividir, quitar, volumen, transformar,
  texto, subtitulos, parsearSRT, transicion, quitarTransicion, efecto, filtro, leer, validarDraft, duracionTotal, todosLosMateriales, pistasDe, buscarSegmento, RENDER };
