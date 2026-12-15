// Mov.ibes para CapCut — plantilla PROPIA de un borrador vacío (escrita por Mov.ibes a partir de la estructura pública del
// formato; no copiada de ningún repositorio). Solo se usa si no hay ningún proyecto hecho por CapCut del cual tomar las
// "marcas de versión" (lo recomendado: CapCut 8.7+ rechaza borradores con marcas viejas; ver capcut.js → semilla).
"use strict";
const { nuevoId } = require("./comun");

const CATEGORIAS_MATERIALES = ["ai_translates", "audio_balances", "audio_effects", "audio_fades", "audio_track_indexes", "audios", "beats", "canvases",
  "chromas", "color_curves", "common_mask", "digital_humans", "drafts", "effects", "flowers", "green_screens", "handwrites", "hsl", "images",
  "log_color_wheels", "loudnesses", "manual_beautys", "manual_deformations", "material_animations", "material_colors", "multi_language_refs",
  "placeholder_infos", "placeholders", "plugin_effects", "primary_color_wheels", "realtime_denoises", "shapes", "smart_crops", "smart_relights",
  "sound_channel_mappings", "speeds", "stickers", "tail_leaders", "text_templates", "texts", "time_marks", "transitions", "video_effects",
  "video_trackings", "videos", "vocal_beautifys", "vocal_separations"];

// Marcas de plataforma por defecto (las de la estructura pública más difundida: CapCut 6.5 en Mac). Con semilla se reemplazan.
const PLATAFORMA_BASE = { app_id: 359289, app_source: "cc", app_version: "6.5.0", os: (process.env.MOVIBES_PLATAFORMA || process.platform) === "win32" ? "windows" : "mac" };

function timelineVacio({ ancho, alto, ratio, fps, nombre }) {
  const materials = {}; for (const k of CATEGORIAS_MATERIALES) materials[k] = [];
  return {
    canvas_config: { background: null, height: alto, ratio, width: ancho },
    color_space: -1,
    config: { adjust_max_index: 1, attachment_info: [], combination_max_index: 1, export_range: null, extract_audio_last_index: 1, lyrics_recognition_id: "",
      lyrics_sync: true, lyrics_taskinfo: [], maintrack_adsorb: true, material_save_mode: 0, multi_language_current: "none", multi_language_list: [],
      multi_language_main: "none", multi_language_mode: "none", original_sound_last_index: 1, record_audio_last_index: 1, sticker_max_index: 1,
      subtitle_keywords_config: null, subtitle_recognition_id: "", subtitle_sync: true, subtitle_taskinfo: [], system_font_list: [], use_float_render: false,
      video_mute: false, zoom_info_params: null },
    cover: null, create_time: 0, duration: 0, extra_info: null, fps, free_render_index_mode_on: false, group_container: null, id: nuevoId(),
    is_drop_frame_timecode: false, keyframe_graph_list: [],
    keyframes: { adjusts: [], audios: [], effects: [], filters: [], handwrites: [], stickers: [], texts: [], videos: [] },
    last_modified_platform: { ...PLATAFORMA_BASE }, lyrics_effects: [], materials, mutable_config: null, name: nombre || "", new_version: "138.0.0",
    path: "", platform: { ...PLATAFORMA_BASE }, relationships: [], render_index_track_mode_on: true, retouch_cover: null, source: "default",
    static_cover_image_path: "", time_marks: null, tracks: [],
    uneven_animation_template_info: { composition: "", content: "", order: "", sub_template_info_list: [] }, update_time: 0, version: 360000,
  };
}

function metaVacio({ id, nombre, carpeta, raiz, ahoraUs }) {
  return {
    cloud_draft_cover: false, cloud_draft_sync: false, cloud_package_completed_time: "", draft_cloud_capcut_purchase_info: "",
    draft_cloud_last_action_download: false, draft_cloud_package_type: "", draft_cloud_purchase_info: "", draft_cloud_template_id: "",
    draft_cloud_tutorial_info: "", draft_cloud_videocut_purchase_info: "", draft_cover: "draft_cover.jpg", draft_deeplink_url: "",
    draft_enterprise_info: { draft_enterprise_extra: "", draft_enterprise_id: "", draft_enterprise_name: "", enterprise_material: [] },
    draft_fold_path: carpeta, draft_id: id, draft_is_ae_produce: false, draft_is_ai_packaging_used: false, draft_is_ai_shorts: false,
    draft_is_ai_translate: false, draft_is_article_video_draft: false, draft_is_cloud_temp_draft: false, draft_is_from_deeplink: "false",
    draft_is_invisible: false, draft_materials: [0, 1, 2, 3, 6, 7, 8].map((type) => ({ type, value: [] })), draft_materials_copied_info: [],
    draft_name: nombre, draft_need_rename_folder: false, draft_new_version: "", draft_removable_storage_device: "", draft_root_path: raiz,
    draft_segment_extra_info: [], draft_timeline_materials_size_: 0, draft_type: "", tm_draft_cloud_completed: "", tm_draft_cloud_entry_id: -1,
    tm_draft_cloud_modified: 0, tm_draft_cloud_parent_entry_id: -1, tm_draft_cloud_space_id: -1, tm_draft_cloud_user_id: -1,
    tm_draft_create: ahoraUs, tm_draft_modified: ahoraUs, tm_draft_removed: 0, tm_duration: 0,
  };
}

module.exports = { timelineVacio, metaVacio, CATEGORIAS_MATERIALES, PLATAFORMA_BASE };
