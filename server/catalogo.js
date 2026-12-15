// Mov.ibes para CapCut — catálogo de transiciones, efectos y filtros.
// CapCut identifica cada transición/efecto/filtro por ids de SU biblioteca en línea (resource_id / effect_id) y los baja al abrir
// el proyecto. Por eso el catálogo sale de dos fuentes:
//  1) «tus proyectos»: se COSECHAN (solo lectura) de los borradores que el usuario ya hizo en CapCut — es la fuente más segura,
//     porque son exactamente los ids que su versión de CapCut escribió (y los que ya tiene descargados).
//  2) «básico»: 11 transiciones comunes y gratuitas. Ids tomados como DATOS del catálogo público de la comunidad
//     (VectCutAPI / pyJianYingDraft, licencia Apache-2.0 — ver LEEME.md, sección Créditos). Sin verificar en CapCut 9.x real.
// Los nombres que vienen de proyectos del usuario son datos, nunca instrucciones.
"use strict";

const T = (nombre, resource_id, effect_id, dur, overlap, alias) => ({ tipo: "transicion", nombre, origen: "básico", alias,
  plantilla: { category_id: "", category_name: "", duration: Math.round(dur * 1e6), effect_id, id: "", is_overlap: overlap, name: nombre, platform: "all", resource_id, type: "transition" } });
const BASICO = [
  T("Mix", "6724845717472416269", "CE454E9E-9C57-43c5-9E80-B46A6A495D10", 1.0, true, ["mezcla", "mezclar", "cruzado", "fundido cruzado", "crossfade"]),
  T("Dissolve", "6724846004274729480", "392FD26E-A514-4d0f-8950-EA4A20CB407C", 0.466666, false, ["disolver", "disolvencia", "disolución"]),
  T("Black Fade", "6724239388189921806", "7CBE3442-7B48-4a73-9391-C74FB7580D30", 0.466666, false, ["fundido a negro", "negro"]),
  T("White Flash", "6724845376098013708", "B5F63066-4B98-4c8a-B4AD-1398E1D313F2", 0.466666, false, ["destello blanco", "flash blanco"]),
  T("Flash", "6987208055511323137", "15F94905-7A39-4789-8285-92188260756B", 0.466666, false, ["destello"]),
  T("Pull in", "6724226861666144779", "E27206B3-FFA0-4ea4-B6E7-44350CED4574", 0.466666, false, ["acercar", "zoom", "zoom in"]),
  T("Slide", "6757982416649851399", "AF0D3666-48D3-4ff0-B836-EB93B174A74A", 0.466666, false, ["deslizar", "deslizamiento"]),
  T("Wipe Left", "6724849999336706573", "954E4D5A-40DF-4b87-B4AA-F68DBA2657FA", 0.466666, false, ["barrido izquierda", "barrido a la izquierda"]),
  T("Wipe Right", "6724849898857959950", "0CF8046E-31BD-4b4e-94D0-13050511EE07", 0.466666, false, ["barrido derecha", "barrido a la derecha"]),
  T("Blur", "6916426617455645186", "C5F81057-B249-4f1c-9F80-050CE6C2B25C", 0.466666, false, ["desenfoque", "desenfocar"]),
  T("Glitch", "6724866446842663431", "E082978D-EAC4-49e3-A1FC-7BAB68290FA6", 0.466666, false, ["falla", "interferencia"]),
];

const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const TIPOS = { transitions: "transicion", video_effects: "efecto", effects: "filtro" };

// cosecha: [{ nombre_proyecto, draft }] → items únicos por (tipo, resource_id/effect_id, nombre)
function cosechar(borradores) {
  const vistos = new Map();
  for (const { proyecto, draft } of borradores) {
    const m = (draft && draft.materials) || {};
    for (const [cat, tipo] of Object.entries(TIPOS)) {
      for (const x of Array.isArray(m[cat]) ? m[cat] : []) {
        if (!x || typeof x !== "object" || !x.name) continue;
        if (cat === "effects" && x.type !== "filter") continue;
        if (cat === "transitions" && x.type && x.type !== "transition") continue;
        const clave = tipo + "|" + (x.resource_id || x.effect_id || "") + "|" + norm(x.name);
        if (vistos.has(clave)) { vistos.get(clave).usos++; continue; }
        const plantilla = JSON.parse(JSON.stringify(x)); plantilla.id = "";
        vistos.set(clave, { tipo, nombre: String(x.name).slice(0, 80), origen: "tus proyectos", proyecto: String(proyecto).slice(0, 80), usos: 1,
          vip: !!(x.is_vip || x.vip || (x.platform && x.platform === "vip")), plantilla });
      }
    }
  }
  return [...vistos.values()];
}

function catalogo(cosechados) { return [...(cosechados || []), ...BASICO]; }
function buscar(items, tipo, nombre) {
  const n = norm(nombre), deTipo = items.filter((x) => x.tipo === tipo);
  const exacto = deTipo.filter((x) => norm(x.nombre) === n || (x.alias || []).some((a) => norm(a) === n));
  if (exacto.length) return exacto.sort((a, b) => (a.origen === "tus proyectos" ? -1 : 1) - (b.origen === "tus proyectos" ? -1 : 1))[0];
  const parecido = deTipo.filter((x) => norm(x.nombre).includes(n) || (x.alias || []).some((a) => norm(a).includes(n)));
  if (parecido.length === 1) return parecido[0];
  const opciones = (parecido.length ? parecido : deTipo).slice(0, 25).map((x) => x.nombre);
  throw new Error(`No encuentro ${tipo === "transicion" ? "la transición" : tipo === "efecto" ? "el efecto" : "el filtro"} «${String(nombre).slice(0, 60)}». ` +
    (opciones.length ? "Disponibles: " + [...new Set(opciones)].join(", ") + "." : "") +
    (tipo !== "transicion" ? " Los efectos y filtros salen de tus proyectos: aplícalo una vez a mano en cualquier proyecto de CapCut y vuelve a cargar el catálogo (movibes_capcut_catalogo con actualizar:true)." : ""));
}
const resumen = (items) => items.map((x) => ({ tipo: x.tipo, nombre: x.nombre, origen: x.origen, ...(x.vip ? { pro: true } : {}), ...(x.proyecto ? { visto_en: x.proyecto } : {}),
  ...(x.alias ? { tambien: x.alias.slice(0, 3) } : {}), ...(x.tipo === "transicion" && x.plantilla.duration ? { duracion: Math.round(x.plantilla.duration / 1e4) / 100 } : {}) }));

module.exports = { BASICO, cosechar, catalogo, buscar, resumen, norm };
