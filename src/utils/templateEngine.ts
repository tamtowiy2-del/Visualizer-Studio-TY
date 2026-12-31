import {
  createDefaultCanvasBackground,
  createDefaultCanvasDisplay,
  createDefaultColorGrading,
  createDefaultCompositingSettings,
  createDefaultImageStyle,
  createDefaultMaskSettings,
  createDefaultPlayback,
  createDefaultTextStyle,
  createDefaultTrackAudioProcessing,
  createDefaultTrackMixer,
  createDefaultTransform,
  createDefaultVideoEditorProject,
  detectCanvasResolution,
  getCanvasSizeForAspect,
  type ClipEffect,
  type ClipTransform,
  type ColorGradingSettings,
  type EditorAspectRatio,
  type EditorCanvasResolution,
  type EditorClip,
  type EditorEffectType,
  type EditorTrack,
  type EditorTransitionType,
  type Keyframe,
  type MediaAsset,
  type TimelineMarker,
  type VideoEditorProject,
} from "../types/videoEditor.ts";
import type {
  AppliedTemplateMeta,
  TemplateApplyOptions,
  TemplateAspectRatio,
  TemplateClipConfig,
  TemplateCompatibilityReport,
  TemplateEngineConfig,
  TemplateKeyframePresetId,
  TemplatePlaceholderGroup,
  TemplatePlaceholderRole,
  TemplatePlaceholderSpec,
  TemplateTrackConfig,
  TemplateValidationResult,
} from "../types/templateEngine.ts";
import type { LibraryTemplate, PendingEditorTemplateHandoff } from "../types/templateLibrary.ts";
import { findParticlePreset } from "./videoEditorParticles.ts";
import {
  PHASE2_TRANSITION_LIBRARY,
  PHASE2_VIDEO_EFFECT_LIBRARY,
} from "./videoEditorPhase2.ts";
import {
  VIDEO_EDITOR_TEMPLATES,
  type VideoTemplatePreset,
} from "./videoEditorTemplates.ts";
import { INITIAL_TEMPLATE_CATALOG, getCategoryMeta } from "./templateLibraryCatalog.ts";
import { generateEditorId } from "./videoEditorEngine.ts";
import { loadCreatorTemplateRecord } from "./templateCreator.ts";

export const ALL_TEMPLATE_ASPECT_RATIOS: TemplateAspectRatio[] = [
  "16:9",
  "9:16",
  "1:1",
  "4:5",
  "21:9",
];

const SUPPORTED_TRANSITION_TYPES = new Set<string>([
  ...PHASE2_TRANSITION_LIBRARY.map((t) => t.type),
  "fade",
  "slide_left",
  "slide_right",
  "wipe_left",
]);

const SUPPORTED_EFFECT_TYPES = new Set<string>([
  ...PHASE2_VIDEO_EFFECT_LIBRARY.map((e) => e.type),
  "brightness",
  "contrast",
  "saturation",
  "hue",
]);

/** Maps friendly template preset labels onto actual Video Editor transition types. */
export const TEMPLATE_TRANSITION_ALIASES: Record<string, EditorTransitionType> = {
  fade: "fade",
  dissolve: "cross_dissolve",
  cross_zoom: "zoom_in",
  zoom_in: "zoom_in",
  zoom_out: "zoom_out",
  spin: "spin",
  slide: "slide",
  swipe: "wipe",
  glitch: "glitch",
  flash: "flash",
  blur: "blur",
  whip_pan: "whip_pan",
  shake: "shake_cut",
  rgb_split: "rgb_glitch",
  mask: "mask_transition",
  light_leak: "light_leak",
  film_burn: "film_burn",
  "3d_rotation": "cube_spin",
};

/** Maps friendly template preset labels onto actual Video Editor effect types. */
export const TEMPLATE_EFFECT_ALIASES: Record<string, EditorEffectType> = {
  glow: "glow",
  gaussian_blur: "blur",
  motion_blur: "motion_blur",
  film_grain: "film_grain",
  vignette: "vignette",
  chromatic_aberration: "chromatic_aberration",
  glitch: "glitch",
  noise: "noise",
  vhs: "vhs",
  retro: "sepia",
  light_leak: "light_leak",
  lens_flare: "lens_flare",
  neon: "sharpen_edge",
  rgb_split: "rgb_split",
  distortion: "wave",
};

export const PLACEHOLDER_ROLE_LABELS: Record<TemplatePlaceholderRole, string> = {
  main_video: "Main Video",
  secondary_video: "Secondary Video",
  b_roll: "B-Roll",
  background_video: "Background Video",
  overlay_video: "Overlay Video",
  main_image: "Main Image",
  photo_1: "Photo 1",
  photo_2: "Photo 2",
  photo_3: "Photo 3",
  background_image: "Background Image",
  product_image: "Product Image",
  album_artwork: "Album Artwork",
  logo: "Logo",
  background_music: "Background Music",
  voice_recording: "Voice Recording",
  sound_effect: "Sound Effect",
  main_title: "Main Title",
  subtitle: "Subtitle",
  description: "Description",
  artist_name: "Artist Name",
  song_title: "Song Title",
  brand_name: "Brand Name",
  date: "Date",
  location: "Location",
  cta: "CTA",
};

export function inferPlaceholderGroup(role: TemplatePlaceholderRole): TemplatePlaceholderGroup {
  if (
    role === "main_video" ||
    role === "secondary_video" ||
    role === "b_roll" ||
    role === "background_video" ||
    role === "overlay_video"
  ) {
    return "video";
  }
  if (
    role === "main_image" ||
    role === "photo_1" ||
    role === "photo_2" ||
    role === "photo_3" ||
    role === "background_image" ||
    role === "product_image" ||
    role === "album_artwork" ||
    role === "logo"
  ) {
    return "image";
  }
  if (role === "background_music" || role === "voice_recording" || role === "sound_effect") {
    return "audio";
  }
  return "text";
}

function defaultMimeTypesForGroup(group: TemplatePlaceholderGroup): string[] {
  if (group === "video") return ["video/mp4", "video/webm", "video/quicktime"];
  if (group === "image") return ["image/jpeg", "image/png", "image/webp"];
  if (group === "audio") return ["audio/mpeg", "audio/wav", "audio/mp4", "audio/ogg"];
  return ["text/plain"];
}

export function resolveTransitionType(raw: string): EditorTransitionType | null {
  const key = raw.trim().toLowerCase();
  if (SUPPORTED_TRANSITION_TYPES.has(key)) return key as EditorTransitionType;
  if (key in TEMPLATE_TRANSITION_ALIASES) return TEMPLATE_TRANSITION_ALIASES[key];
  return null;
}

export function resolveEffectType(raw: string): EditorEffectType | null {
  const key = raw.trim().toLowerCase();
  if (SUPPORTED_EFFECT_TYPES.has(key)) return key as EditorEffectType;
  if (key in TEMPLATE_EFFECT_ALIASES) return TEMPLATE_EFFECT_ALIASES[key];
  return null;
}

/**
 * Generates real editable Keyframe[] for all 14 standardized motion presets.
 */
export function buildKeyframesFromPreset(
  preset: TemplateKeyframePresetId,
  durationSec: number,
  canvasWidth: number,
  canvasHeight: number,
): Keyframe[] {
  const d = Math.max(0.5, durationSec);
  const shiftX = Math.round(canvasWidth * 0.08);
  const shiftY = Math.round(canvasHeight * 0.08);
  const slideX = Math.round(canvasWidth * 0.25);
  const mk = (
    property: Keyframe["property"],
    timeSec: number,
    value: number,
    easing: Keyframe["easing"] = "ease_in_out",
    bezier?: [number, number, number, number],
  ): Keyframe => ({
    id: generateEditorId("kf"),
    property,
    timeSec: Number(Math.max(0, Math.min(d, timeSec)).toFixed(3)),
    value,
    easing,
    ...(bezier ? { bezier } : {}),
  });

  switch (preset) {
    case "slow_zoom_in":
      return [
        mk("scaleX", 0, 1, "linear"),
        mk("scaleX", d, 1.18, "ease_in_out"),
        mk("scaleY", 0, 1, "linear"),
        mk("scaleY", d, 1.18, "ease_in_out"),
      ];
    case "slow_zoom_out":
      return [
        mk("scaleX", 0, 1.2, "linear"),
        mk("scaleX", d, 1, "ease_out"),
        mk("scaleY", 0, 1.2, "linear"),
        mk("scaleY", d, 1, "ease_out"),
      ];
    case "dynamic_zoom":
      return [
        mk("scaleX", 0, 1, "cubic_bezier", [0.22, 1, 0.36, 1]),
        mk("scaleX", d * 0.35, 1.16, "ease_in_out"),
        mk("scaleX", d, 1.06, "ease_out"),
        mk("scaleY", 0, 1, "cubic_bezier", [0.22, 1, 0.36, 1]),
        mk("scaleY", d * 0.35, 1.16, "ease_in_out"),
        mk("scaleY", d, 1.06, "ease_out"),
      ];
    case "pan_left":
      return [mk("positionX", 0, shiftX, "ease_in_out"), mk("positionX", d, -shiftX, "ease_in_out")];
    case "pan_right":
      return [mk("positionX", 0, -shiftX, "ease_in_out"), mk("positionX", d, shiftX, "ease_in_out")];
    case "pan_up":
      return [mk("positionY", 0, shiftY, "ease_in_out"), mk("positionY", d, -shiftY, "ease_in_out")];
    case "pan_down":
      return [mk("positionY", 0, -shiftY, "ease_in_out"), mk("positionY", d, shiftY, "ease_in_out")];
    case "bounce":
      return [
        mk("scaleX", 0, 0.65, "ease_out"),
        mk("scaleX", Math.min(d * 0.28, 0.35), 1.12, "ease_in_out"),
        mk("scaleX", Math.min(d * 0.48, 0.65), 1, "ease_out"),
        mk("scaleY", 0, 0.65, "ease_out"),
        mk("scaleY", Math.min(d * 0.28, 0.35), 1.12, "ease_in_out"),
        mk("scaleY", Math.min(d * 0.48, 0.65), 1, "ease_out"),
      ];
    case "shake":
      return [
        mk("positionX", 0, 0, "linear"),
        mk("positionX", d * 0.1, 14, "linear"),
        mk("positionX", d * 0.2, -14, "linear"),
        mk("positionX", d * 0.3, 10, "linear"),
        mk("positionX", d * 0.4, -8, "linear"),
        mk("positionX", d * 0.55, 0, "ease_out"),
      ];
    case "rotation":
      return [mk("rotation", 0, -6, "ease_in_out"), mk("rotation", d, 6, "ease_in_out")];
    case "fade_in":
      return [mk("opacity", 0, 0, "ease_out"), mk("opacity", Math.min(d * 0.4, 0.9), 1, "ease_out")];
    case "fade_out":
      return [
        mk("opacity", Math.max(0, d - Math.min(d * 0.4, 0.9)), 1, "ease_in"),
        mk("opacity", d, 0, "ease_in"),
      ];
    case "slide_in":
      return [
        mk("positionX", 0, -slideX, "cubic_bezier", [0.22, 1, 0.36, 1]),
        mk("positionX", Math.min(d * 0.35, 0.8), 0, "ease_out"),
        mk("opacity", 0, 0, "ease_out"),
        mk("opacity", Math.min(d * 0.25, 0.5), 1, "ease_out"),
      ];
    case "slide_out":
      return [
        mk("positionX", Math.max(0, d - Math.min(d * 0.35, 0.8)), 0, "ease_in"),
        mk("positionX", d, slideX, "ease_in"),
        mk("opacity", Math.max(0, d - Math.min(d * 0.3, 0.6)), 1, "ease_in"),
        mk("opacity", d, 0, "ease_in"),
      ];
    default:
      return [];
  }
}

export const TEMPLATE_KEYFRAME_PRESET_LIST: Array<{
  id: TemplateKeyframePresetId;
  label: string;
}> = [
  { id: "slow_zoom_in", label: "Slow Zoom In" },
  { id: "slow_zoom_out", label: "Slow Zoom Out" },
  { id: "dynamic_zoom", label: "Dynamic Zoom" },
  { id: "pan_left", label: "Pan Left" },
  { id: "pan_right", label: "Pan Right" },
  { id: "pan_up", label: "Pan Up" },
  { id: "pan_down", label: "Pan Down" },
  { id: "bounce", label: "Bounce" },
  { id: "shake", label: "Shake" },
  { id: "rotation", label: "Rotation" },
  { id: "fade_in", label: "Fade In" },
  { id: "fade_out", label: "Fade Out" },
  { id: "slide_in", label: "Slide In" },
  { id: "slide_out", label: "Slide Out" },
];

/** Deep-clones any plain JSON template configuration to guarantee immutability. */
export function cloneTemplateConfig(config: TemplateEngineConfig): TemplateEngineConfig {
  return JSON.parse(JSON.stringify(config)) as TemplateEngineConfig;
}

/**
 * Validates a TemplateEngineConfig before allowing application into a project.
 * Any structural, track-reference, timing, effect, transition, or keyframe flaw blocks application.
 */
export function validateTemplateConfig(
  config: TemplateEngineConfig | null | undefined,
): TemplateValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!config || typeof config !== "object") {
    return { valid: false, errors: ["Konfigurasi template kosong atau rusak."], warnings };
  }
  if (!config.id || typeof config.id !== "string" || !config.id.trim()) {
    errors.push("Template ID tidak valid atau kosong.");
  }
  if (!config.version || typeof config.version !== "string") {
    errors.push("Template version wajib diisi.");
  }
  if (!config.name || typeof config.name !== "string" || !config.name.trim()) {
    errors.push("Nama template wajib diisi.");
  }
  if (!Array.isArray(config.supportedAspectRatios) || config.supportedAspectRatios.length === 0) {
    errors.push("Daftar aspect ratio yang didukung tidak boleh kosong.");
  }
  if (!ALL_TEMPLATE_ASPECT_RATIOS.includes(config.defaultAspectRatio)) {
    errors.push(`Aspect ratio default tidak didukung: ${String(config.defaultAspectRatio)}.`);
  }
  if (!Number.isFinite(config.fps) || config.fps < 12 || config.fps > 120) {
    errors.push("Frame rate (FPS) template harus berada di antara 12 dan 120.");
  }
  if (!Number.isFinite(config.defaultDurationSec) || config.defaultDurationSec <= 0) {
    errors.push("Durasi default template harus lebih besar dari 0 detik.");
  }
  if (!Array.isArray(config.tracks) || config.tracks.length === 0) {
    errors.push("Template harus memiliki minimal 1 track.");
  }
  if (!Array.isArray(config.clips)) {
    errors.push("Konfigurasi clip template tidak valid.");
  }

  const trackIds = new Set<string>();
  for (const tr of config.tracks ?? []) {
    if (!tr.id || typeof tr.id !== "string") {
      errors.push("Terdapat track tanpa ID unik.");
      continue;
    }
    if (trackIds.has(tr.id)) {
      errors.push(`Duplikasi ID track terdeteksi: ${tr.id}.`);
    }
    trackIds.add(tr.id);
  }

  const clipIds = new Set<string>();
  for (const clip of config.clips ?? []) {
    if (!clip.id || clipIds.has(clip.id)) {
      errors.push(`ID clip tidak valid atau duplikat: ${String(clip.id)}.`);
    }
    clipIds.add(clip.id);
    if (!trackIds.has(clip.trackId)) {
      errors.push(`Clip "${clip.label}" merujuk ke track yang tidak ditemukan (${clip.trackId}).`);
    }
    if (!Number.isFinite(clip.startTime) || clip.startTime < 0) {
      errors.push(`Start time clip "${clip.label}" tidak valid.`);
    }
    if (!Number.isFinite(clip.durationSec) || clip.durationSec <= 0) {
      errors.push(`Durasi clip "${clip.label}" harus lebih besar dari 0 detik.`);
    }
    if (clip.transitionIn && clip.transitionIn.type !== "none") {
      if (!resolveTransitionType(clip.transitionIn.type)) {
        errors.push(`Transisi masuk tidak didukung pada "${clip.label}": ${clip.transitionIn.type}.`);
      }
    }
    if (clip.transitionOut && clip.transitionOut.type !== "none") {
      if (!resolveTransitionType(clip.transitionOut.type)) {
        errors.push(`Transisi keluar tidak didukung pada "${clip.label}": ${clip.transitionOut.type}.`);
      }
    }
    for (const fx of clip.effects ?? []) {
      if (!resolveEffectType(fx.type)) {
        errors.push(`Efek tidak didukung pada "${clip.label}": ${fx.type}.`);
      }
      if (!Number.isFinite(fx.intensity)) {
        errors.push(`Intensitas efek "${fx.label}" tidak valid.`);
      }
    }
    for (const kf of clip.keyframes ?? []) {
      if (!Number.isFinite(kf.timeSec) || !Number.isFinite(kf.value)) {
        errors.push(`Keyframe tidak valid pada clip "${clip.label}".`);
      }
    }
    if (clip.startTime + clip.durationSec > config.defaultDurationSec + 0.5) {
      warnings.push(
        `Clip "${clip.label}" melewati durasi default template (${config.defaultDurationSec}d).`,
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function checkTemplateCompatibility(
  project: VideoEditorProject,
  config: TemplateEngineConfig,
): TemplateCompatibilityReport {
  const existingClipCount = project.clips.length;
  const existingAssetCount = project.assets.length;
  const existingAudioCount = project.clips.filter((c) => c.kind === "audio").length;
  const hasExistingWork = existingClipCount > 0 || existingAssetCount > 0;
  const aspectMatches =
    project.aspectRatio === config.defaultAspectRatio ||
    (project.aspectRatio !== "custom" &&
      config.supportedAspectRatios.includes(project.aspectRatio));

  const warnings: string[] = [];
  if (hasExistingWork) {
    warnings.push(
      `Proyek aktif memiliki ${existingClipCount} clip dan ${existingAssetCount} aset media.`,
    );
  }
  if (!aspectMatches) {
    warnings.push(
      `Rasio proyek aktif (${project.aspectRatio}) berbeda dari default template (${config.defaultAspectRatio}).`,
    );
  }
  if (existingAudioCount > 0) {
    warnings.push(
      `Terdapat ${existingAudioCount} clip audio di proyek aktif yang dapat dipertahankan saat penerapan.`,
    );
  }

  return {
    compatible: true,
    hasExistingWork,
    existingClipCount,
    existingAssetCount,
    existingAudioCount,
    aspectMatches,
    projectAspectRatio: project.aspectRatio,
    templateAspectRatio: config.defaultAspectRatio,
    warnings,
  };
}

function buildBeatMarkers(durationSec: number): TemplateEngineConfig["audioConfig"]["beatMarkers"] {
  const markers: TemplateEngineConfig["audioConfig"]["beatMarkers"] = [];
  const step = durationSec <= 10 ? 2 : 3;
  let index = 1;
  for (let t = 0; t < durationSec - 0.5; t += step) {
    markers.push({
      timeSec: Number(t.toFixed(2)),
      label: index === 1 ? "Intro Beat" : `Beat ${index}`,
      color: index === 1 ? "#f59e0b" : "#38bdf8",
    });
    index += 1;
  }
  return markers;
}

function makePlaceholder(
  id: string,
  role: TemplatePlaceholderRole,
  required: boolean,
  defaultDurationSec: number,
  description: string,
  defaultText?: string,
): TemplatePlaceholderSpec {
  const group = inferPlaceholderGroup(role);
  return {
    id,
    role,
    group,
    label: PLACEHOLDER_ROLE_LABELS[role],
    description,
    required,
    acceptedMimeTypes: defaultMimeTypesForGroup(group),
    defaultDurationSec,
    ...(defaultText !== undefined ? { defaultText } : {}),
  };
}

function textRoleForLayerIndex(idx: number, content: string): TemplatePlaceholderRole {
  if (idx === 0) return "main_title";
  if (idx === 1) return "subtitle";
  if (content.toLowerCase().includes("tanggal") || /\b202\d\b/.test(content)) return "date";
  if (content.toLowerCase().includes("jakarta") || content.toLowerCase().includes("bali")) {
    return "location";
  }
  if (content.toLowerCase().includes("sekarang") || content.toLowerCase().includes("ikuti")) {
    return "cta";
  }
  return "description";
}

function defaultColorConfigForCategory(category: string): Partial<ColorGradingSettings> {
  const lower = category.toLowerCase();
  if (lower.includes("cinematic") || lower.includes("sinematik")) {
    return { enabled: true, contrast: 16, saturation: 6, temperature: 8, vignette: 0.32 };
  }
  if (lower.includes("romantic") || lower.includes("aesthetic")) {
    return { enabled: true, temperature: 18, highlights: 10, saturation: -8, vignette: 0.2 };
  }
  if (lower.includes("gaming")) {
    return { enabled: true, contrast: 20, saturation: 22, sharpen: 0.25 };
  }
  if (lower.includes("travel")) {
    return { enabled: true, saturation: 14, temperature: 10, contrast: 10 };
  }
  return { enabled: false };
}

/**
 * Converts a legacy VideoTemplatePreset into a full data-driven TemplateEngineConfig
 * with typed placeholders, 9-role track topology, effects, transitions, keyframes, and beat markers.
 */
export function buildEngineConfigFromVideoPreset(
  preset: VideoTemplatePreset,
  requiredMediaCount = 1,
  libraryTemplateId?: string,
): TemplateEngineConfig {
  const dur = Math.max(4, preset.durationSec);
  const tracks: TemplateTrackConfig[] = [
    { id: "tpl_trk_overlay", name: "Overlay Track", role: "overlay", type: "overlay", order: 0, heightPx: 40 },
    { id: "tpl_trk_fx", name: "Effects Track", role: "effects", type: "overlay", order: 1, heightPx: 36 },
  ];

  // Create dedicated text tracks so simultaneous layers never collide
  const textTrackCount = Math.max(1, Math.min(4, preset.layers.length));
  for (let i = 0; i < textTrackCount; i++) {
    tracks.push({
      id: `tpl_trk_text_${i + 1}`,
      name: `Text Track ${i + 1}`,
      role: "text",
      type: "text",
      order: tracks.length,
      heightPx: 40,
    });
  }

  tracks.push(
    { id: "tpl_trk_image", name: "Image Track", role: "image", type: "image", order: tracks.length, heightPx: 44 },
    { id: "tpl_trk_video_sec", name: "Secondary Video Track", role: "secondary_video", type: "video", order: tracks.length + 1, heightPx: 46 },
    { id: "tpl_trk_video_main", name: "Main Video Track", role: "main_video", type: "video", order: tracks.length + 2, heightPx: 50 },
    { id: "tpl_trk_music", name: "Music Track", role: "music", type: "audio", order: tracks.length + 3, heightPx: 46, volume: 0.85 },
    { id: "tpl_trk_voice", name: "Voice Track", role: "voice", type: "audio", order: tracks.length + 4, heightPx: 42, volume: 1.0 },
    { id: "tpl_trk_sfx", name: "Sound Effects Track", role: "sfx", type: "audio", order: tracks.length + 5, heightPx: 38, volume: 0.75 },
  );

  const placeholders: TemplatePlaceholderSpec[] = [];
  const clips: TemplateClipConfig[] = [];

  // Particle overlay clip
  if (preset.particlePresetId) {
    const pDef = findParticlePreset(preset.particlePresetId);
    clips.push({
      id: `tpl_clip_particle`,
      trackId: "tpl_trk_overlay",
      label: `Partikel: ${pDef.label}`,
      kind: "overlay",
      startTime: 0,
      durationSec: dur,
      particle: {
        presetId: pDef.id,
        density: pDef.defaultDensity,
        speed: pDef.defaultSpeed,
        size: pDef.defaultSize,
        color: pDef.color,
        colorSecondary: pDef.colorSecondary,
        opacity: pDef.defaultOpacity,
      },
      colorTag: preset.accentHex,
    });
  }

  // Primary visual media placeholders based on template media count
  if (requiredMediaCount >= 1) {
    const mainPh = makePlaceholder(
      "ph_main_video",
      "main_video",
      true,
      dur,
      "Slot video atau footage utama untuk latar belakang adegan.",
    );
    placeholders.push(mainPh);
    clips.push({
      id: "tpl_clip_main_video",
      trackId: "tpl_trk_video_main",
      placeholderId: mainPh.id,
      label: "Main Video",
      kind: "video",
      startTime: 0,
      durationSec: dur,
      transform: { fitMode: "cover", opacity: 0.92 },
      effects: [
        { type: "vignette", label: "Vignette", enabled: true, intensity: 0.35 },
      ],
      transitionIn: { type: "none", durationSec: 0 },
      transitionOut: { type: "fade_black", durationSec: 0.5, intensity: 1, startTime: dur - 0.5, endTime: dur },
      keyframePreset: "slow_zoom_in",
      colorTag: "#0284c7",
    });
  }

  if (requiredMediaCount >= 2) {
    const secPh = makePlaceholder(
      "ph_secondary_media",
      requiredMediaCount >= 3 ? "b_roll" : "photo_1",
      false,
      Math.max(2, dur * 0.45),
      "Slot visual pendukung (B-Roll atau foto sisipan).",
    );
    placeholders.push(secPh);
    clips.push({
      id: "tpl_clip_sec_media",
      trackId: secPh.group === "image" ? "tpl_trk_image" : "tpl_trk_video_sec",
      placeholderId: secPh.id,
      label: secPh.label,
      kind: secPh.group === "image" ? "image" : "video",
      startTime: Math.min(dur * 0.35, dur - 2),
      durationSec: Math.min(dur * 0.4, dur - 1),
      transform: { fitMode: "cover", scaleX: 0.42, scaleY: 0.42, positionX: 280, positionY: -140, opacity: 0.95 },
      transitionIn: { type: "slide", durationSec: 0.45, direction: "right", intensity: 1 },
      transitionOut: { type: "fade", durationSec: 0.35, intensity: 1 },
      keyframePreset: "pan_left",
      colorTag: "#10b981",
    });
  }

  // Optional Logo & Background Music placeholders
  const logoPh = makePlaceholder(
    "ph_logo",
    "logo",
    false,
    dur,
    "Logo brand atau watermark opsional.",
  );
  const musicPh = makePlaceholder(
    "ph_bg_music",
    "background_music",
    false,
    dur,
    "Musik latar untuk mengiringi template.",
  );
  const sfxPh = makePlaceholder(
    "ph_sfx",
    "sound_effect",
    false,
    2.5,
    "Efek suara transisi atau intro (opsional).",
  );
  placeholders.push(logoPh, musicPh, sfxPh);

  // Audio music placeholder slot on Music Track
  clips.push({
    id: "tpl_clip_music",
    trackId: "tpl_trk_music",
    placeholderId: musicPh.id,
    label: "Background Music",
    kind: "audio",
    startTime: 0,
    durationSec: dur,
    volume: 0.85,
    fadeInSec: 0.4,
    fadeOutSec: 0.8,
    colorTag: "#14b8a6",
  });

  // Text layers mapped to dedicated text tracks + editable text placeholders
  preset.layers.forEach((layer, idx) => {
    const trackId = `tpl_trk_text_${(idx % textTrackCount) + 1}`;
    const role = textRoleForLayerIndex(idx, layer.content);
    const phId = `ph_text_${idx + 1}`;
    const textPh = makePlaceholder(
      phId,
      role,
      false,
      layer.durationSec,
      `Teks dinamis untuk lapisan "${layer.content.slice(0, 24)}".`,
      layer.content,
    );
    placeholders.push(textPh);

    clips.push({
      id: `tpl_clip_text_${idx + 1}`,
      trackId,
      placeholderId: phId,
      label: layer.content.replace(/\n/g, " ").slice(0, 26),
      kind: "text",
      startTime: layer.startSec,
      durationSec: layer.durationSec,
      posXNorm: layer.posXNorm ?? 0,
      posYNorm: layer.posYNorm ?? 0,
      fontSizeScale: layer.fontSizeScale ?? 0.055,
      textStyle: {
        content: layer.content,
        fontFamily: layer.fontFamily,
        fontWeight: layer.fontWeight ?? "700",
        color: layer.color ?? "#ffffff",
        gradientEnabled: Boolean(layer.gradientEnabled),
        gradientColorA: layer.gradientColorA ?? "#38bdf8",
        gradientColorB: layer.gradientColorB ?? "#f59e0b",
        backgroundColor: layer.backgroundColor ?? "#000000",
        backgroundOpacity: layer.backgroundOpacity ?? 0.4,
        align: layer.align ?? "center",
        strokeColor: layer.strokeColor ?? "#000000",
        strokeWidth: layer.strokeWidth ?? 0,
        letterSpacing: layer.letterSpacing ?? 0,
        animationPreset: layer.animationPreset ?? "none",
        tickerSpeed: layer.tickerSpeed ?? 0,
        karaokeEnabled: Boolean(layer.karaokeEnabled),
      },
      transitionIn: layer.transitionIn
        ? {
            type: layer.transitionIn,
            durationSec: 0.6,
            direction: "left",
            intensity: 1,
            startTime: layer.startSec,
            endTime: layer.startSec + 0.6,
          }
        : { type: "none", durationSec: 0 },
      transitionOut: layer.transitionOut
        ? {
            type: layer.transitionOut,
            durationSec: 0.55,
            direction: "left",
            intensity: 1,
            startTime: Math.max(layer.startSec, layer.startSec + layer.durationSec - 0.55),
            endTime: layer.startSec + layer.durationSec,
          }
        : { type: "none", durationSec: 0 },
      keyframePreset: idx === 0 ? "slow_zoom_in" : undefined,
      colorTag: preset.accentHex,
    });
  });

  const requiredMedia = placeholders.filter((p) => p.required);
  const optionalMedia = placeholders.filter((p) => !p.required);

  return {
    id: libraryTemplateId ?? preset.id,
    version: "2.0.0",
    name: preset.name,
    category: preset.category,
    description: preset.description,
    supportedAspectRatios: Array.from(
      new Set<TemplateAspectRatio>([preset.aspectRatio, "16:9", "9:16", "1:1", "4:5", "21:9"]),
    ),
    defaultAspectRatio: preset.aspectRatio,
    resolution: "1080p",
    fps: 30,
    defaultDurationSec: dur,
    requiredMedia,
    optionalMedia,
    placeholders,
    canvasBg: {
      type: "gradient",
      color: preset.bgColorA,
      gradientColorA: preset.bgColorA,
      gradientColorB: preset.bgColorB,
      gradientAngle: preset.bgAngle,
      animation: preset.bgAnimation,
      durationSec: Math.max(8, dur),
    },
    colorConfig: defaultColorConfigForCategory(preset.category),
    audioConfig: {
      defaultMusicVolume: 0.85,
      duckingEnabled: preset.category === "Berita",
      visualizerCue: preset.category === "Musik",
      beatMarkers: buildBeatMarkers(dur),
    },
    tracks,
    clips,
    sourceLibraryTemplateId: libraryTemplateId,
    sourceEditorTemplateId: preset.id,
  };
}

/**
 * Generates a full executable TemplateEngineConfig for ANY LibraryTemplate
 * (linked VideoEditorPreset OR catalog-only OR user-created My Template draft).
 */
export function resolveTemplateConfigForLibraryItem(
  item: LibraryTemplate,
): TemplateEngineConfig {
  if (item.editorTemplateId) {
    const matched = VIDEO_EDITOR_TEMPLATES.find((p) => p.id === item.editorTemplateId);
    if (matched) {
      return buildEngineConfigFromVideoPreset(matched, item.requiredMedia, item.id);
    }
  }

  const catMeta = getCategoryMeta(item.category);
  const dur = Math.max(4, item.duration || 10);
  const primaryAspect: TemplateAspectRatio =
    ALL_TEMPLATE_ASPECT_RATIOS.includes(item.aspectRatios[0] as TemplateAspectRatio)
      ? (item.aspectRatios[0] as TemplateAspectRatio)
      : "16:9";
  const gradA = item.previewGradient?.[0] ?? "#09090b";
  const gradB = item.previewGradient?.[1] ?? "#1e293b";

  const tracks: TemplateTrackConfig[] = [
    { id: "tpl_trk_overlay", name: "Overlay Track", role: "overlay", type: "overlay", order: 0, heightPx: 40 },
    { id: "tpl_trk_text_1", name: "Text Track 1", role: "text", type: "text", order: 1, heightPx: 40 },
    { id: "tpl_trk_text_2", name: "Text Track 2", role: "text", type: "text", order: 2, heightPx: 40 },
    { id: "tpl_trk_image", name: "Image Track", role: "image", type: "image", order: 3, heightPx: 44 },
    { id: "tpl_trk_video_main", name: "Main Video Track", role: "main_video", type: "video", order: 4, heightPx: 50 },
    { id: "tpl_trk_music", name: "Music Track", role: "music", type: "audio", order: 5, heightPx: 46, volume: 0.85 },
    { id: "tpl_trk_voice", name: "Voice Track", role: "voice", type: "audio", order: 6, heightPx: 42, volume: 1 },
  ];

  const placeholders: TemplatePlaceholderSpec[] = [];
  const clips: TemplateClipConfig[] = [];

  // Particle layer for visual polish
  const pDef = findParticlePreset(item.category === "music_lyrics" ? "bokeh_gold" : "golden_dust");
  clips.push({
    id: "tpl_clip_overlay_1",
    trackId: "tpl_trk_overlay",
    label: `Partikel: ${pDef.label}`,
    kind: "overlay",
    startTime: 0,
    durationSec: dur,
    particle: {
      presetId: pDef.id,
      density: pDef.defaultDensity,
      speed: pDef.defaultSpeed,
      size: pDef.defaultSize,
      color: item.accentColor ?? pDef.color,
      colorSecondary: pDef.colorSecondary,
      opacity: 0.45,
    },
  });

  if (item.requiredMedia >= 1) {
    const mediaRole: TemplatePlaceholderRole =
      item.templateType === "slideshow" ? "main_image" : "main_video";
    const ph = makePlaceholder(
      "ph_main_media",
      mediaRole,
      true,
      dur,
      `Media utama untuk template "${item.name}".`,
    );
    placeholders.push(ph);
    clips.push({
      id: "tpl_clip_main_media",
      trackId: mediaRole === "main_image" ? "tpl_trk_image" : "tpl_trk_video_main",
      placeholderId: ph.id,
      label: ph.label,
      kind: mediaRole === "main_image" ? "image" : "video",
      startTime: 0,
      durationSec: dur,
      transform: { fitMode: "cover", opacity: 0.94 },
      effects: [{ type: "vignette", label: "Vignette", enabled: true, intensity: 0.3 }],
      transitionIn: { type: "cross_dissolve", durationSec: 0.6, intensity: 1 },
      transitionOut: { type: "fade_black", durationSec: 0.6, intensity: 1 },
      keyframePreset: "slow_zoom_in",
      colorTag: "#0284c7",
    });
  }

  const titlePh = makePlaceholder(
    "ph_main_title",
    "main_title",
    false,
    dur,
    "Judul utama template.",
    item.name.toUpperCase(),
  );
  const subPh = makePlaceholder(
    "ph_subtitle",
    "subtitle",
    false,
    Math.max(2, dur - 0.8),
    "Subjudul atau keterangan singkat.",
    catMeta.name,
  );
  const musicPh = makePlaceholder(
    "ph_bg_music",
    "background_music",
    false,
    dur,
    "Musik latar opsional.",
  );
  placeholders.push(titlePh, subPh, musicPh);

  clips.push(
    {
      id: "tpl_clip_title",
      trackId: "tpl_trk_text_1",
      placeholderId: titlePh.id,
      label: titlePh.label,
      kind: "text",
      startTime: 0.2,
      durationSec: Math.max(2, dur - 0.4),
      posYNorm: -0.06,
      fontSizeScale: 0.075,
      textStyle: {
        content: titlePh.defaultText,
        fontFamily: '"Plus Jakarta Sans", ui-sans-serif, sans-serif',
        fontWeight: "800",
        color: "#ffffff",
        backgroundColor: "#000000",
        backgroundOpacity: 0.45,
        animationPreset: "fade_up",
      },
      transitionIn: { type: "none", durationSec: 0 },
      keyframePreset: "slow_zoom_in",
      colorTag: item.accentColor ?? catMeta.accentColor,
    },
    {
      id: "tpl_clip_sub",
      trackId: "tpl_trk_text_2",
      placeholderId: subPh.id,
      label: subPh.label,
      kind: "text",
      startTime: 0.6,
      durationSec: Math.max(2, dur - 0.8),
      posYNorm: 0.14,
      fontSizeScale: 0.036,
      textStyle: {
        content: subPh.defaultText,
        fontFamily: '"Inter", system-ui, sans-serif',
        fontWeight: "600",
        color: "#fef08a",
        backgroundColor: "#09090b",
        backgroundOpacity: 0.35,
        animationPreset: "fade_up",
      },
      colorTag: "#f59e0b",
    },
    {
      id: "tpl_clip_music",
      trackId: "tpl_trk_music",
      placeholderId: musicPh.id,
      label: "Background Music",
      kind: "audio",
      startTime: 0,
      durationSec: dur,
      volume: 0.85,
      fadeInSec: 0.4,
      fadeOutSec: 0.8,
      colorTag: "#14b8a6",
    },
  );

  return {
    id: item.id,
    version: item.version || "2.0.0",
    name: item.name,
    category: catMeta.name,
    description: item.description,
    supportedAspectRatios: ALL_TEMPLATE_ASPECT_RATIOS,
    defaultAspectRatio: primaryAspect,
    resolution: "1080p",
    fps: 30,
    defaultDurationSec: dur,
    requiredMedia: placeholders.filter((p) => p.required),
    optionalMedia: placeholders.filter((p) => !p.required),
    placeholders,
    canvasBg: {
      type: "gradient",
      color: gradA,
      gradientColorA: gradA,
      gradientColorB: gradB,
      gradientAngle: 135,
      animation: "gradient_shift",
      durationSec: Math.max(8, dur),
    },
    colorConfig: defaultColorConfigForCategory(catMeta.name),
    audioConfig: {
      defaultMusicVolume: 0.85,
      duckingEnabled: false,
      visualizerCue: item.category === "music_lyrics",
      beatMarkers: buildBeatMarkers(dur),
    },
    tracks,
    clips,
    sourceLibraryTemplateId: item.id,
  };
}

/** Resolves a PendingEditorTemplateHandoff from Template Library into a validated config. */
export function resolveTemplateConfigFromHandoff(
  handoff: PendingEditorTemplateHandoff,
): TemplateEngineConfig {
  const customRecord = loadCreatorTemplateRecord(handoff.libraryTemplateId);
  if (customRecord?.config) {
    return cloneTemplateConfig(customRecord.config);
  }
  const fromLib = INITIAL_TEMPLATE_CATALOG.find((t) => t.id === handoff.libraryTemplateId);
  if (fromLib) return resolveTemplateConfigForLibraryItem(fromLib);
  if (handoff.editorTemplateId) {
    const preset = VIDEO_EDITOR_TEMPLATES.find((p) => p.id === handoff.editorTemplateId);
    if (preset) return buildEngineConfigFromVideoPreset(preset, 1, handoff.libraryTemplateId);
  }
  return resolveTemplateConfigForLibraryItem({
    id: handoff.libraryTemplateId,
    name: handoff.name,
    category: handoff.category,
    subcategory: "Umum",
    description: "Template kustom dari My Templates.",
    thumbnail: "",
    previewAsset: null,
    tags: [],
    duration: handoff.duration || 10,
    aspectRatios: [handoff.aspectRatio as LibraryTemplate["aspectRatios"][number]],
    requiredMedia: 1,
    templateType: "video",
    version: "1.0.0",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    isFavorite: false,
    usageCount: 0,
    editorTemplateId: handoff.editorTemplateId,
    isUserCreated: true,
  });
}

function buildEffectsFromConfig(clipCfg: TemplateClipConfig, colorCfg?: Partial<ColorGradingSettings>): ClipEffect[] {
  const list: ClipEffect[] = [];
  for (const fx of clipCfg.effects ?? []) {
    const resolved = resolveEffectType(fx.type);
    if (!resolved) continue;
    list.push({
      id: generateEditorId("fx"),
      type: resolved,
      label: fx.label || resolved,
      enabled: fx.enabled !== false,
      intensity: fx.intensity,
      ...(fx.param !== undefined ? { param: fx.param } : {}),
      ...(fx.startOffsetSec !== undefined ? { startOffsetSec: fx.startOffsetSec } : {}),
      ...(fx.durationSec !== undefined ? { durationSec: fx.durationSec } : {}),
    });
  }
  // Keep colorCfg optional on clip colorGrade instead of duplicating effects
  void colorCfg;
  return list;
}

/**
 * Core Template Engine instantiator: turns a validated TemplateEngineConfig into
 * a real editable VideoEditorProject on the main Multi-track Timeline.
 */
export function applyTemplateConfigToProject(
  current: VideoEditorProject,
  rawConfig: TemplateEngineConfig,
  options: TemplateApplyOptions,
): { project: VideoEditorProject; validation: TemplateValidationResult; createdNew: boolean } {
  const config = cloneTemplateConfig(rawConfig);
  const validation = validateTemplateConfig(config);
  if (!validation.valid) {
    return { project: current, validation, createdNew: false };
  }

  const aspect: TemplateAspectRatio = options.targetAspectRatio ?? config.defaultAspectRatio;
  const resolution: EditorCanvasResolution =
    options.targetResolution ?? detectCanvasResolution(current.canvasWidth, current.canvasHeight);
  const size = getCanvasSizeForAspect(aspect, resolution);
  const minSide = Math.min(size.width, size.height);

  const isCreateNew = options.mode === "create_new";
  const baseProject = isCreateNew
    ? createDefaultVideoEditorProject(options.customProjectName?.trim() || config.name)
    : { ...current, updatedAt: Date.now() };

  // Build fresh unique tracks from template configuration
  const trackIdMap = new Map<string, string>();
  const newTracks: EditorTrack[] = config.tracks.map((tr, idx) => {
    const realId = generateEditorId("trk");
    trackIdMap.set(tr.id, realId);
    const mixer =
      tr.type === "audio" || tr.type === "video"
        ? {
            ...createDefaultTrackMixer(),
            ...(tr.volume !== undefined ? { volume: tr.volume } : {}),
            processing: {
              ...createDefaultTrackAudioProcessing(),
              ...(tr.processing ?? {}),
              ...(tr.role === "music" && config.audioConfig.duckingEnabled
                ? { duckingEnabled: true }
                : {}),
            },
          }
        : undefined;
    return {
      id: realId,
      name: tr.name,
      type: tr.type,
      order: tr.order ?? idx,
      locked: Boolean(tr.locked),
      hidden: Boolean(tr.hidden),
      muted: Boolean(tr.muted),
      solo: Boolean(tr.solo),
      heightPx: tr.heightPx ?? 44,
      ...(mixer ? { mixer } : {}),
    };
  });

  const placeholderById = new Map<string, TemplatePlaceholderSpec>(
    config.placeholders.map((p) => [p.id, p]),
  );

  // Build clips + real editable keyframes + effects + transitions
  const newClips: EditorClip[] = config.clips.map((cfg) => {
    const mappedTrackId = trackIdMap.get(cfg.trackId) ?? newTracks[0].id;
    const ph = cfg.placeholderId ? placeholderById.get(cfg.placeholderId) : undefined;

    const transform: ClipTransform = {
      ...createDefaultTransform(cfg.kind === "text" || cfg.kind === "overlay" ? "custom" : "cover"),
      ...(cfg.transform ?? {}),
      ...(cfg.posXNorm !== undefined ? { positionX: Math.round(cfg.posXNorm * size.width) } : {}),
      ...(cfg.posYNorm !== undefined ? { positionY: Math.round(cfg.posYNorm * size.height) } : {}),
    };

    const explicitKeyframes: Keyframe[] = (cfg.keyframes ?? []).map((k) => ({
      ...k,
      id: generateEditorId("kf"),
    }));
    const presetKeyframes: Keyframe[] =
      cfg.keyframePreset && explicitKeyframes.length === 0
        ? buildKeyframesFromPreset(cfg.keyframePreset, cfg.durationSec, size.width, size.height)
        : [];

    const textStyle =
      cfg.kind === "text"
        ? {
            ...createDefaultTextStyle(cfg.textStyle?.content ?? ph?.defaultText ?? cfg.label),
            ...(cfg.textStyle ?? {}),
            fontSize:
              cfg.fontSizeScale !== undefined
                ? Math.max(18, Math.round(minSide * cfg.fontSizeScale))
                : cfg.textStyle?.fontSize ?? Math.max(24, Math.round(minSide * 0.055)),
            karaokeWords: cfg.textStyle?.karaokeEnabled
              ? (cfg.textStyle.content ?? "")
                  .split(/\s+/)
                  .filter(Boolean)
                  .map((word, idx, arr) => {
                    const step = cfg.durationSec / Math.max(1, arr.length);
                    return {
                      word,
                      startSec: Number((idx * step).toFixed(2)),
                      endSec: Number(((idx + 1) * step).toFixed(2)),
                    };
                  })
              : cfg.textStyle?.karaokeWords ?? [],
          }
        : undefined;

    const trInType = cfg.transitionIn?.type ? resolveTransitionType(cfg.transitionIn.type) : null;
    const trOutType = cfg.transitionOut?.type ? resolveTransitionType(cfg.transitionOut.type) : null;

    const colorGrade =
      (cfg.kind === "video" || cfg.kind === "image") && config.colorConfig?.enabled
        ? { ...createDefaultColorGrading(), ...config.colorConfig, enabled: true }
        : undefined;

    return {
      id: generateEditorId("clip"),
      trackId: mappedTrackId,
      assetId: null,
      kind: cfg.kind,
      label: cfg.label,
      startTime: cfg.startTime,
      duration: cfg.durationSec,
      sourceIn: 0,
      sourceOut: cfg.durationSec,
      sourceDuration: cfg.kind === "video" || cfg.kind === "audio" ? cfg.durationSec : 0,
      groupId: null,
      linkId: null,
      transform,
      playback: {
        ...createDefaultPlayback(),
        ...(cfg.volume !== undefined ? { volume: cfg.volume } : {}),
        ...(cfg.fadeInSec !== undefined ? { fadeInSec: cfg.fadeInSec } : {}),
        ...(cfg.fadeOutSec !== undefined ? { fadeOutSec: cfg.fadeOutSec } : {}),
        ...(cfg.audioSyncOffsetSec !== undefined
          ? { audioSyncOffsetSec: cfg.audioSyncOffsetSec }
          : {}),
      },
      imageStyle: cfg.kind === "image" ? createDefaultImageStyle() : undefined,
      mask: cfg.kind === "video" || cfg.kind === "image" ? createDefaultMaskSettings() : undefined,
      compositing:
        cfg.kind === "video" || cfg.kind === "image" || cfg.kind === "overlay"
          ? createDefaultCompositingSettings()
          : undefined,
      colorGrade,
      keyframes: [...explicitKeyframes, ...presetKeyframes],
      effects: buildEffectsFromConfig(cfg, config.colorConfig),
      transitionIn:
        trInType && trInType !== "none"
          ? {
              type: trInType,
              durationSec: cfg.transitionIn?.durationSec ?? 0.5,
              direction: cfg.transitionIn?.direction ?? "left",
              intensity: cfg.transitionIn?.intensity ?? 1,
            }
          : { type: "none", durationSec: 0 },
      transitionOut:
        trOutType && trOutType !== "none"
          ? {
              type: trOutType,
              durationSec: cfg.transitionOut?.durationSec ?? 0.5,
              direction: cfg.transitionOut?.direction ?? "left",
              intensity: cfg.transitionOut?.intensity ?? 1,
            }
          : { type: "none", durationSec: 0 },
      textStyle,
      particle: cfg.particle ? { ...cfg.particle } : undefined,
      colorTag: cfg.colorTag,
      templateId: config.id,
      ...(ph
        ? {
            templatePlaceholder: {
              placeholderId: ph.id,
              role: ph.role,
              group: ph.group,
              label: ph.label,
              required: ph.required,
              filled: ph.group === "text" && Boolean(textStyle?.content?.trim()),
              ...(ph.accessMode || cfg.accessMode
                ? { accessMode: ph.accessMode ?? cfg.accessMode }
                : {}),
            },
          }
        : {}),
    };
  });

  // Never silently replace existing user audio tracks when applying to current project
  let finalTracks = newTracks;
  let finalClips = newClips;
  if (!isCreateNew && options.preserveExistingAudio) {
    const existingAudioTracks = current.tracks.filter((t) => t.type === "audio");
    const existingAudioTrackIds = new Set(existingAudioTracks.map((t) => t.id));
    const existingAudioClips = current.clips.filter((c) => existingAudioTrackIds.has(c.trackId));
    if (existingAudioClips.length > 0) {
      const keptTracks = existingAudioTracks.map((t, i) => ({
        ...t,
        order: newTracks.length + i,
      }));
      finalTracks = [...newTracks, ...keptTracks];
      finalClips = [
        ...newClips.filter((c) => c.kind !== "audio"),
        ...existingAudioClips,
      ];
    }
  }

  const markers: TimelineMarker[] = config.audioConfig.beatMarkers.map((bm) => ({
    id: generateEditorId("mkr"),
    timeSec: bm.timeSec,
    label: bm.label,
    color: bm.color ?? "#f59e0b",
  }));

  const appliedMeta: AppliedTemplateMeta = {
    templateId: config.id,
    version: config.version,
    name: config.name,
    category: config.category,
    appliedAt: Date.now(),
    defaultAspectRatio: aspect,
    supportedAspectRatios: config.supportedAspectRatios,
    placeholders: config.placeholders,
    visualizerCue: config.audioConfig.visualizerCue,
  };

  return {
    createdNew: isCreateNew,
    validation,
    project: {
      ...baseProject,
      name: options.customProjectName?.trim() || (isCreateNew ? config.name : current.name),
      updatedAt: Date.now(),
      aspectRatio: aspect,
      canvasWidth: size.width,
      canvasHeight: size.height,
      fps: config.fps,
      backgroundColor: config.canvasBg.color ?? config.canvasBg.gradientColorA ?? "#09090b",
      canvasBg: {
        ...createDefaultCanvasBackground("#09090b"),
        ...config.canvasBg,
      },
      canvasDisplay: baseProject.canvasDisplay ?? createDefaultCanvasDisplay(),
      tracks: finalTracks,
      clips: finalClips,
      markers,
      appliedTemplateMeta: appliedMeta,
    },
  };
}

// ============================================================
// DYNAMIC MEDIA & TEXT PLACEHOLDER OPERATIONS
// ============================================================

/** Replaces a placeholder slot's media while preserving ALL keyframes, effects, transitions, and transform! */
export function replacePlaceholderMedia(
  project: VideoEditorProject,
  placeholderId: string,
  asset: MediaAsset,
): VideoEditorProject {
  return {
    ...project,
    updatedAt: Date.now(),
    clips: project.clips.map((clip) => {
      if (clip.templatePlaceholder?.placeholderId !== placeholderId) return clip;
      const sourceDur = asset.kind === "image" ? 0 : Math.max(0.5, asset.durationSec || clip.duration);
      return {
        ...clip,
        assetId: asset.id,
        label: asset.name,
        kind: asset.kind === "audio" ? "audio" : asset.kind === "image" ? "image" : "video",
        sourceIn: 0,
        sourceOut: Math.min(clip.duration, sourceDur || clip.duration),
        sourceDuration: sourceDur,
        templatePlaceholder: {
          ...clip.templatePlaceholder,
          filled: true,
        },
        // transform, playback, effects, transitionIn, transitionOut, keyframes, mask, compositing, colorGrade are 100% preserved!
      };
    }),
  };
}

/** Auto-matches a batch of uploaded assets to open media placeholders by compatible kind. */
export function replaceAllPlaceholderMedia(
  project: VideoEditorProject,
  assets: MediaAsset[],
): { project: VideoEditorProject; matchedCount: number } {
  let next = project;
  let matchedCount = 0;
  const usedAssetIds = new Set<string>();

  for (const clip of project.clips) {
    const ph = clip.templatePlaceholder;
    if (!ph || ph.group === "text") continue;
    const match = assets.find(
      (a) =>
        !usedAssetIds.has(a.id) &&
        ((ph.group === "audio" && a.kind === "audio") ||
          (ph.group === "image" && (a.kind === "image" || a.kind === "video")) ||
          (ph.group === "video" && (a.kind === "video" || a.kind === "image"))),
    );
    if (!match) continue;
    usedAssetIds.add(match.id);
    next = replacePlaceholderMedia(next, ph.placeholderId, match);
    matchedCount += 1;
  }

  return { project: next, matchedCount };
}

/** Clears assigned media from a placeholder slot without destroying template animations or effects. */
export function removePlaceholderMedia(
  project: VideoEditorProject,
  placeholderId: string,
): VideoEditorProject {
  return {
    ...project,
    updatedAt: Date.now(),
    clips: project.clips.map((clip) => {
      if (clip.templatePlaceholder?.placeholderId !== placeholderId) return clip;
      return {
        ...clip,
        assetId: null,
        label: clip.templatePlaceholder.label,
        templatePlaceholder: {
          ...clip.templatePlaceholder,
          filled: false,
        },
      };
    }),
  };
}

/** Adds a new editable placeholder slot directly onto the matching track on the main timeline. */
export function addPlaceholderSlot(
  project: VideoEditorProject,
  role: TemplatePlaceholderRole,
  durationSec = 5,
): VideoEditorProject {
  const group = inferPlaceholderGroup(role);
  const label = PLACEHOLDER_ROLE_LABELS[role];
  const phId = generateEditorId("ph");
  const trackType = group === "text" ? "text" : group === "audio" ? "audio" : group === "image" ? "image" : "video";
  let tracks = project.tracks;
  let targetTrack = tracks.find((t) => t.type === trackType && !t.locked);
  if (!targetTrack) {
    targetTrack = {
      id: generateEditorId("trk"),
      name: `${label} Track`,
      type: trackType,
      order: tracks.length,
      locked: false,
      hidden: false,
      muted: false,
      solo: false,
      heightPx: 44,
    };
    tracks = [...tracks, targetTrack];
  }
  const existingSameTrack = project.clips.filter((c) => c.trackId === targetTrack!.id);
  const startTime =
    existingSameTrack.length > 0
      ? Math.max(...existingSameTrack.map((c) => c.startTime + c.duration))
      : 0;

  const newClip: EditorClip = {
    id: generateEditorId("clip"),
    trackId: targetTrack.id,
    assetId: null,
    kind: trackType,
    label,
    startTime: Number(startTime.toFixed(2)),
    duration: Math.max(1, durationSec),
    sourceIn: 0,
    sourceOut: Math.max(1, durationSec),
    sourceDuration: trackType === "video" || trackType === "audio" ? Math.max(1, durationSec) : 0,
    groupId: null,
    linkId: null,
    transform: createDefaultTransform(trackType === "text" ? "custom" : "cover"),
    playback: createDefaultPlayback(),
    effects: [],
    transitionIn: { type: "fade", durationSec: 0.4, intensity: 1 },
    transitionOut: { type: "none", durationSec: 0 },
    textStyle: trackType === "text" ? createDefaultTextStyle(label) : undefined,
    templatePlaceholder: {
      placeholderId: phId,
      role,
      group,
      label,
      required: false,
      filled: trackType === "text",
    },
  };

  const phSpec = makePlaceholder(phId, role, false, durationSec, `Slot tambahan ${label}.`);

  return {
    ...project,
    updatedAt: Date.now(),
    tracks,
    clips: [...project.clips, newClip],
    appliedTemplateMeta: project.appliedTemplateMeta
      ? {
          ...project.appliedTemplateMeta,
          placeholders: [...project.appliedTemplateMeta.placeholders, phSpec],
        }
      : undefined,
  };
}

/** Reorders media placeholder clips sequentially on the timeline based on the provided ID order. */
export function reorderMediaPlaceholders(
  project: VideoEditorProject,
  orderedPlaceholderIds: string[],
): VideoEditorProject {
  const rank = new Map<string, number>();
  orderedPlaceholderIds.forEach((id, idx) => rank.set(id, idx));
  const targets = project.clips
    .filter((c) => c.templatePlaceholder && rank.has(c.templatePlaceholder.placeholderId))
    .sort(
      (a, b) =>
        (rank.get(a.templatePlaceholder!.placeholderId) ?? 0) -
        (rank.get(b.templatePlaceholder!.placeholderId) ?? 0),
    );
  if (targets.length < 2) return project;

  const startTimes = targets.map((c) => c.startTime).sort((a, b) => a - b);
  const newStartByClipId = new Map<string, number>();
  let cursor = startTimes[0] ?? 0;
  for (const clip of targets) {
    newStartByClipId.set(clip.id, Number(cursor.toFixed(2)));
    cursor += clip.duration;
  }

  return {
    ...project,
    updatedAt: Date.now(),
    clips: project.clips.map((c) => {
      const nextStart = newStartByClipId.get(c.id);
      return nextStart !== undefined ? { ...c, startTime: nextStart } : c;
    }),
  };
}

/** Updates a text placeholder's copy while preserving font, size, color, stroke, shadow, alignment, and layout. */
export function updateTextPlaceholderValue(
  project: VideoEditorProject,
  placeholderId: string,
  content: string,
): VideoEditorProject {
  return {
    ...project,
    updatedAt: Date.now(),
    clips: project.clips.map((clip) => {
      if (clip.templatePlaceholder?.placeholderId !== placeholderId || !clip.textStyle) {
        return clip;
      }
      return {
        ...clip,
        label: content.replace(/\n/g, " ").slice(0, 28) || clip.templatePlaceholder.label,
        textStyle: {
          ...clip.textStyle,
          content,
        },
        templatePlaceholder: {
          ...clip.templatePlaceholder,
          filled: Boolean(content.trim()),
        },
      };
    }),
  };
}

/** Adjusts placeholder clip duration, crop, position, scale, and rotation without destroying effects/keyframes. */
export function updatePlaceholderTransform(
  project: VideoEditorProject,
  placeholderId: string,
  patch: {
    duration?: number;
    positionX?: number;
    positionY?: number;
    scaleX?: number;
    scaleY?: number;
    rotation?: number;
    cropTop?: number;
    cropRight?: number;
    cropBottom?: number;
    cropLeft?: number;
  },
): VideoEditorProject {
  return {
    ...project,
    updatedAt: Date.now(),
    clips: project.clips.map((clip) => {
      if (clip.templatePlaceholder?.placeholderId !== placeholderId) return clip;
      const nextDuration =
        patch.duration !== undefined
          ? Math.max(0.5, Math.min(600, patch.duration))
          : clip.duration;
      return {
        ...clip,
        duration: nextDuration,
        sourceOut: Math.min(nextDuration, clip.sourceDuration || nextDuration),
        transform: {
          ...clip.transform,
          ...(patch.positionX !== undefined ? { positionX: patch.positionX } : {}),
          ...(patch.positionY !== undefined ? { positionY: patch.positionY } : {}),
          ...(patch.scaleX !== undefined ? { scaleX: Math.max(0.1, Math.min(4, patch.scaleX)) } : {}),
          ...(patch.scaleY !== undefined ? { scaleY: Math.max(0.1, Math.min(4, patch.scaleY)) } : {}),
          ...(patch.rotation !== undefined ? { rotation: patch.rotation } : {}),
          ...(patch.cropTop !== undefined ? { cropTop: Math.max(0, Math.min(45, patch.cropTop)) } : {}),
          ...(patch.cropRight !== undefined ? { cropRight: Math.max(0, Math.min(45, patch.cropRight)) } : {}),
          ...(patch.cropBottom !== undefined ? { cropBottom: Math.max(0, Math.min(45, patch.cropBottom)) } : {}),
          ...(patch.cropLeft !== undefined ? { cropLeft: Math.max(0, Math.min(45, patch.cropLeft)) } : {}),
        },
      };
    }),
  };
}

// ============================================================
// SMART ASPECT RATIO CONVERSION (9:16, 16:9, 1:1, 4:5, 21:9)
// ============================================================

/**
 * Converts a project's canvas aspect ratio cleanly while proportionally adapting:
 * element positions, text sizes, keyframes, background scale, safe area guides,
 * and preserving native image/video aspect ratios (zero stretching).
 */
export function convertProjectAspectRatio(
  project: VideoEditorProject,
  nextAspect: EditorAspectRatio,
  targetResolution?: EditorCanvasResolution,
): VideoEditorProject {
  const prevW = Math.max(1, project.canvasWidth);
  const prevH = Math.max(1, project.canvasHeight);
  const res = targetResolution ?? detectCanvasResolution(prevW, prevH);
  const size =
    nextAspect === "custom"
      ? { width: prevW, height: prevH }
      : getCanvasSizeForAspect(nextAspect, res);

  const rx = size.width / prevW;
  const ry = size.height / prevH;

  // Clamp elements safely inside the new frame bounds (safe area)
  const safeMaxX = size.width * 0.44;
  const safeMaxY = size.height * 0.44;
  const clamp = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));

  return {
    ...project,
    updatedAt: Date.now(),
    aspectRatio: nextAspect,
    canvasWidth: size.width,
    canvasHeight: size.height,
    canvasDisplay: {
      ...(project.canvasDisplay ?? createDefaultCanvasDisplay()),
      safeArea: nextAspect === "9:16" || nextAspect === "4:5" ? true : (project.canvasDisplay?.safeArea ?? false),
    },
    canvasBg: project.canvasBg
      ? {
          ...project.canvasBg,
          scale: Math.max(1, project.canvasBg.scale ?? 1),
        }
      : undefined,
    clips: project.clips.map((clip) => {
      const nextPosX = Math.round(clamp(clip.transform.positionX * rx, safeMaxX));
      const nextPosY = Math.round(clamp(clip.transform.positionY * ry, safeMaxY));

      // Preserve uniform proportions — never distort scaleX/scaleY ratio!
      const nextScaleX = clip.transform.scaleX;
      const nextScaleY = clip.transform.scaleY;

      const maxSafeFont = Math.round(Math.min(size.width, size.height) * 0.13);
      const nextTextStyle = clip.textStyle
        ? {
            ...clip.textStyle,
            fontSize: Math.max(
              14,
              Math.min(maxSafeFont, Math.round(clip.textStyle.fontSize * rx)),
            ),
          }
        : undefined;

      // Adapt positionX/positionY keyframes proportionally while keeping scale/rotation/opacity intact
      const nextKeyframes = clip.keyframes?.map((kf) => {
        if (kf.property === "positionX") {
          return { ...kf, value: Math.round(clamp(kf.value * rx, safeMaxX)) };
        }
        if (kf.property === "positionY") {
          return { ...kf, value: Math.round(clamp(kf.value * ry, safeMaxY)) };
        }
        return kf;
      });

      return {
        ...clip,
        transform: {
          ...clip.transform,
          positionX: nextPosX,
          positionY: nextPosY,
          scaleX: nextScaleX,
          scaleY: nextScaleY,
        },
        textStyle: nextTextStyle,
        keyframes: nextKeyframes,
      };
    }),
  };
}
