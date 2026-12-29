import type {
  ColorPresetId,
  EmotionalMode,
  EmotionalProjectState,
  EmotionalScene,
  SceneTransitionType,
  TextAnimationType,
} from "../types/phase2";
import type { LyricLine } from "../types/studio";
import {
  DUSK_HORIZON_BG_URL,
  FOREST_MIST_BG_URL,
  MOONLIT_OCEAN_BG_URL,
  NEON_CITY_BG_URL,
  RAINY_WINDOW_BG_URL,
  STAGE_SPOTLIGHT_BG_URL,
  STUDIO_BOKEH_BG_URL,
  DESERT_SUNSET_BG_URL,
  CONCERT_CROWD_BG_URL,
  COSMIC_NEBULA_BG_URL,
} from "../constants/presets";
import {
  DEFAULT_EMOTIONAL_FX,
  PROCEDURAL_ANIMATED_BGS,
  PROCEDURAL_STATIC_BGS,
} from "./emotionalCatalog";

export interface PresetLibraryItem {
  id: string;
  name: string;
  mood: string;
  url: string;
  proceduralBgId?: string;
  isAnimated: boolean;
  previewCss?: string;
}

const PHOTO_BG_LIBRARY: PresetLibraryItem[] = [
  { id: "rainy_window", name: "Hujan Malam", mood: "Melankolis", url: RAINY_WINDOW_BG_URL, isAnimated: false },
  { id: "dusk_horizon", name: "Danau Senja", mood: "Reflektif", url: DUSK_HORIZON_BG_URL, isAnimated: false },
  { id: "moonlit_ocean", name: "Laut Rembulan", mood: "Tenang", url: MOONLIT_OCEAN_BG_URL, isAnimated: false },
  { id: "forest_mist", name: "Hutan Kabut", mood: "Sendu", url: FOREST_MIST_BG_URL, isAnimated: false },
  { id: "studio_bokeh", name: "Studio Bokeh", mood: "Hangat", url: STUDIO_BOKEH_BG_URL, isAnimated: false },
  { id: "desert_sunset", name: "Gurun Senja", mood: "Nostalgia", url: DESERT_SUNSET_BG_URL, isAnimated: false },
  { id: "stage_spotlight", name: "Panggung Sorot", mood: "Dramatis", url: STAGE_SPOTLIGHT_BG_URL, isAnimated: false },
  { id: "neon_city", name: "Kota Neon Hujan", mood: "Malam", url: NEON_CITY_BG_URL, isAnimated: false },
  { id: "cosmic_nebula", name: "Nebula Kosmik", mood: "Mimpi", url: COSMIC_NEBULA_BG_URL, isAnimated: false },
  { id: "concert_crowd", name: "Konser Arena", mood: "Epik", url: CONCERT_CROWD_BG_URL, isAnimated: false },
];

const PHOTO_ANIMATED_BG_LIBRARY: PresetLibraryItem[] = [
  { id: "photo_anim_rainy_window", name: "Hujan Malam (Gerak)", mood: "Melankolis", url: RAINY_WINDOW_BG_URL, proceduralBgId: "photo_anim_rainy_window", isAnimated: true },
  { id: "photo_anim_dusk_horizon", name: "Danau Senja (Gerak)", mood: "Reflektif", url: DUSK_HORIZON_BG_URL, proceduralBgId: "photo_anim_dusk_horizon", isAnimated: true },
  { id: "photo_anim_moonlit_ocean", name: "Laut Rembulan (Gerak)", mood: "Tenang", url: MOONLIT_OCEAN_BG_URL, proceduralBgId: "photo_anim_moonlit_ocean", isAnimated: true },
  { id: "photo_anim_forest_mist", name: "Hutan Kabut (Gerak)", mood: "Sendu", url: FOREST_MIST_BG_URL, proceduralBgId: "photo_anim_forest_mist", isAnimated: true },
  { id: "photo_anim_studio_bokeh", name: "Studio Bokeh (Gerak)", mood: "Hangat", url: STUDIO_BOKEH_BG_URL, proceduralBgId: "photo_anim_studio_bokeh", isAnimated: true },
  { id: "photo_anim_desert_sunset", name: "Gurun Senja (Gerak)", mood: "Nostalgia", url: DESERT_SUNSET_BG_URL, proceduralBgId: "photo_anim_desert_sunset", isAnimated: true },
  { id: "photo_anim_stage_spotlight", name: "Panggung Sorot (Gerak)", mood: "Dramatis", url: STAGE_SPOTLIGHT_BG_URL, proceduralBgId: "photo_anim_stage_spotlight", isAnimated: true },
  { id: "photo_anim_neon_city", name: "Kota Neon (Gerak)", mood: "Malam", url: NEON_CITY_BG_URL, proceduralBgId: "photo_anim_neon_city", isAnimated: true },
  { id: "photo_anim_cosmic_nebula", name: "Nebula Kosmik (Gerak)", mood: "Mimpi", url: COSMIC_NEBULA_BG_URL, proceduralBgId: "photo_anim_cosmic_nebula", isAnimated: true },
  { id: "photo_anim_concert_crowd", name: "Konser Arena (Gerak)", mood: "Epik", url: CONCERT_CROWD_BG_URL, proceduralBgId: "photo_anim_concert_crowd", isAnimated: true },
];

export const EMOTIONAL_BG_LIBRARY: PresetLibraryItem[] = [
  ...PHOTO_BG_LIBRARY,
  ...PHOTO_ANIMATED_BG_LIBRARY,
  ...PROCEDURAL_STATIC_BGS.map((bg) => ({
    id: bg.id,
    name: bg.name,
    mood: bg.mood,
    url: `proc:${bg.id}`,
    proceduralBgId: bg.id,
    isAnimated: false,
    previewCss: bg.previewCss,
  })),
  ...PROCEDURAL_ANIMATED_BGS.map((bg) => ({
    id: bg.id,
    name: bg.name,
    mood: bg.mood,
    url: `proc:${bg.id}`,
    proceduralBgId: bg.id,
    isAnimated: true,
    previewCss: bg.previewCss,
  })),
];

export const COLOR_PRESET_META: Array<{
  id: ColorPresetId;
  label: string;
  tint: string;
  filterBoost: { contrast: number; saturate: number; sepia: number; brightness: number; hueRotate: number };
}> = [
  { id: "none", label: "Asli", tint: "transparent", filterBoost: { contrast: 1, saturate: 1, sepia: 0, brightness: 1, hueRotate: 0 } },
  { id: "warm_cinema", label: "Warm Cinema", tint: "rgba(217, 119, 6, 0.16)", filterBoost: { contrast: 1.08, saturate: 1.12, sepia: 0.18, brightness: 0.96, hueRotate: -4 } },
  { id: "cold_rain", label: "Cold Rain", tint: "rgba(14, 116, 144, 0.22)", filterBoost: { contrast: 1.08, saturate: 0.78, sepia: 0.04, brightness: 0.9, hueRotate: 8 } },
  { id: "noir", label: "Noir Monokrom", tint: "rgba(9, 9, 11, 0.22)", filterBoost: { contrast: 1.24, saturate: 0.0, sepia: 0.06, brightness: 0.94, hueRotate: 0 } },
  { id: "golden_hour", label: "Golden Hour", tint: "rgba(245, 158, 11, 0.2)", filterBoost: { contrast: 1.06, saturate: 1.22, sepia: 0.24, brightness: 1.03, hueRotate: -6 } },
  { id: "dreamy_rose", label: "Dreamy Rose", tint: "rgba(225, 29, 72, 0.14)", filterBoost: { contrast: 0.98, saturate: 1.08, sepia: 0.12, brightness: 1.0, hueRotate: -12 } },
  { id: "vintage_film", label: "Vintage Film", tint: "rgba(120, 53, 15, 0.2)", filterBoost: { contrast: 0.96, saturate: 0.76, sepia: 0.36, brightness: 0.95, hueRotate: -2 } },
  { id: "teal_orange", label: "Teal & Orange", tint: "rgba(13, 148, 136, 0.16)", filterBoost: { contrast: 1.14, saturate: 1.18, sepia: 0.1, brightness: 0.97, hueRotate: -8 } },
  { id: "midnight_blue", label: "Midnight Blue", tint: "rgba(30, 58, 138, 0.24)", filterBoost: { contrast: 1.12, saturate: 0.85, sepia: 0, brightness: 0.84, hueRotate: 12 } },
  { id: "sepia_classic", label: "Sepia Klasik", tint: "rgba(113, 63, 18, 0.2)", filterBoost: { contrast: 1.02, saturate: 0.55, sepia: 0.55, brightness: 0.95, hueRotate: 0 } },
  { id: "emerald_mist", label: "Kabut Zamrud", tint: "rgba(5, 150, 105, 0.16)", filterBoost: { contrast: 1.04, saturate: 0.92, sepia: 0.05, brightness: 0.94, hueRotate: 14 } },
  { id: "crimson_night", label: "Malam Merah", tint: "rgba(159, 18, 57, 0.2)", filterBoost: { contrast: 1.16, saturate: 1.15, sepia: 0.08, brightness: 0.86, hueRotate: -16 } },
  { id: "pastel_soft", label: "Pastel Lembut", tint: "rgba(244, 114, 182, 0.1)", filterBoost: { contrast: 0.88, saturate: 0.85, sepia: 0.08, brightness: 1.12, hueRotate: -4 } },
  { id: "arctic_fade", label: "Arktik Pudar", tint: "rgba(125, 211, 252, 0.14)", filterBoost: { contrast: 0.92, saturate: 0.62, sepia: 0, brightness: 1.04, hueRotate: 10 } },
  { id: "cyber_neon", label: "Cyber Neon", tint: "rgba(124, 58, 237, 0.2)", filterBoost: { contrast: 1.24, saturate: 1.38, sepia: 0, brightness: 0.96, hueRotate: 18 } },
  { id: "autumn_amber", label: "Musim Gugur", tint: "rgba(180, 83, 9, 0.22)", filterBoost: { contrast: 1.08, saturate: 1.14, sepia: 0.28, brightness: 0.94, hueRotate: -10 } },
  { id: "lavender_dusk", label: "Senja Lavender", tint: "rgba(139, 92, 246, 0.16)", filterBoost: { contrast: 0.98, saturate: 1.02, sepia: 0.08, brightness: 0.98, hueRotate: 22 } },
  { id: "silver_mono", label: "Perak Monokrom", tint: "rgba(148, 163, 184, 0.14)", filterBoost: { contrast: 1.1, saturate: 0.08, sepia: 0, brightness: 1.02, hueRotate: 0 } },
  { id: "sunset_glow", label: "Pendar Senja", tint: "rgba(234, 88, 12, 0.2)", filterBoost: { contrast: 1.1, saturate: 1.26, sepia: 0.16, brightness: 1.0, hueRotate: -12 } },
  { id: "moody_forest", label: "Hutan Kelam", tint: "rgba(20, 83, 45, 0.24)", filterBoost: { contrast: 1.12, saturate: 0.72, sepia: 0.1, brightness: 0.86, hueRotate: 8 } },
];

export const TEXT_ANIMATION_OPTIONS: Array<{ id: TextAnimationType; label: string }> = [
  { id: "none", label: "Diam" },
  { id: "fade", label: "Fade In/Out" },
  { id: "slide_up", label: "Geser Naik" },
  { id: "slide_down", label: "Geser Turun" },
  { id: "slide_left", label: "Geser dari Kanan" },
  { id: "slide_right", label: "Geser dari Kiri" },
  { id: "typewriter", label: "Ketik Otomatis" },
  { id: "zoom_in", label: "Zoom Masuk" },
  { id: "zoom_out", label: "Zoom Keluar" },
  { id: "glow_pulse", label: "Denyut Cahaya" },
  { id: "float_soft", label: "Mengambang Halus" },
  { id: "bounce_in", label: "Pantul Lembut" },
  { id: "blur_in", label: "Fokus Masuk" },
  { id: "rotate_in", label: "Putar Halus" },
  { id: "swing_soft", label: "Ayun Pelan" },
  { id: "tracking_expand", label: "Lebar Sinema" },
  { id: "heartbeat", label: "Detak Jantung" },
  { id: "flicker_cinema", label: "Kedip Proyektor" },
  { id: "drop_bounce", label: "Jatuh Lembut" },
  { id: "wave_drift", label: "Alun Gelombang" },
];

export const TRANSITION_OPTIONS: Array<{ id: SceneTransitionType; label: string }> = [
  { id: "cut", label: "Cut Langsung" },
  { id: "fade", label: "Fade Gelap" },
  { id: "fade_white", label: "Fade Putih" },
  { id: "crossfade", label: "Crossfade" },
  { id: "slide_left", label: "Geser Kiri" },
  { id: "slide_right", label: "Geser Kanan" },
  { id: "slide_up", label: "Geser Naik" },
  { id: "slide_down", label: "Geser Turun" },
  { id: "zoom_fade", label: "Zoom Masuk Fade" },
  { id: "zoom_out_fade", label: "Zoom Keluar Fade" },
  { id: "wipe_left", label: "Wipe Kiri" },
  { id: "wipe_right", label: "Wipe Kanan" },
  { id: "wipe_up", label: "Wipe Atas" },
  { id: "wipe_down", label: "Wipe Bawah" },
  { id: "circle_open", label: "Lingkaran Buka" },
  { id: "circle_close", label: "Lingkaran Tutup" },
  { id: "split_horizontal", label: "Belah Horizontal" },
  { id: "split_vertical", label: "Belah Vertikal" },
  { id: "flash_amber", label: "Kilat Amber" },
  { id: "rotate_zoom", label: "Putar & Zoom" },
];

export function createSceneId(prefix = "scene"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createDefaultEmotionalProject(
  songTitle = "",
  artistName = "TY MUSIC STUDIO",
  audioName = "",
  audioDurationSec = 0,
): EmotionalProjectState {
  const safeDuration = audioDurationSec > 3 ? Math.min(30, Math.round(audioDurationSec)) : 15;
  const trimEnd = audioDurationSec > 0 ? Math.min(audioDurationSec, safeDuration) : 0;

  return {
    id: `emo-${Date.now().toString(36)}`,
    name: songTitle.trim() ? `${songTitle.trim()} — Emotional` : "Proyek Emotional Baru",
    mode: "quote",
    aspectRatio: "9:16",
    resolution: "1080p",
    fps: 30,
    updatedAt: Date.now(),
    watermarkText: artistName.trim() || "TY MUSIC STUDIO",
    sourceAiLabel: null,
    fx: { ...DEFAULT_EMOTIONAL_FX },
    audio: {
      source: audioName ? "project" : "none",
      name: audioName,
      trimStartSec: 0,
      trimEndSec: trimEnd,
      fadeInSec: 1.0,
      fadeOutSec: 1.5,
      volume: 1.0,
    },
    quote: {
      headline: songTitle.trim() || "Kata yang Tak Terucap",
      quoteText: "Tidak semua rindu harus kembali. Ada yang cukup dikenang dalam diam dan lagu.",
      authorLabel: artistName.trim() || "TY MUSIC STUDIO",
      font: "serif",
      fontSize: 52,
      textColor: "#f8fafc",
      accentColor: "#f59e0b",
      textAlign: "center",
      textPositionY: 50,
      textPositionX: 50,
      textAnimation: "fade",
      textStartSec: 0.4,
      textEndSec: safeDuration - 0.3,
      textBackdropOpacity: 0.0,
      italic: true,
      media: {
        id: "preset-rainy_window",
        source: "preset",
        kind: "image",
        name: "Hujan Malam",
        presetUrl: RAINY_WINDOW_BG_URL,
      },
      bgBlur: 2,
      bgBrightness: 68,
      vignette: 0.72,
      filmGrain: 0.1,
      kenBurns: true,
      colorPreset: "cold_rain",
      durationSec: safeDuration,
    },
    story: {
      font: "serif",
      overlaySize: 44,
      subtitleSize: 28,
      textColor: "#f8fafc",
      accentColor: "#f59e0b",
      vignette: 0.68,
      filmGrain: 0.08,
      showSceneTitles: false,
      scenes: [
        {
          id: "scene-1",
          title: "Scene 1 — Pembuka",
          durationSec: 5,
          overlayText: "Malam itu terasa lebih sepi dari biasanya.",
          subtitle: "Lampu jalanan memantulkan hujan yang tak berhenti.",
          transition: "fade",
          textAnimation: "fade",
          media: {
            id: "preset-rainy_window",
            source: "preset",
            kind: "image",
            name: "Hujan Malam",
            presetUrl: RAINY_WINDOW_BG_URL,
          },
          bgBlur: 1,
          bgBrightness: 70,
          colorPreset: "cold_rain",
        },
        {
          id: "scene-2",
          title: "Scene 2 — Kenangan",
          durationSec: 5,
          overlayText: "Ada lagu yang selalu membawaku kembali ke namamu.",
          subtitle: "Meski langkah kita sudah berbeda arah.",
          transition: "crossfade",
          textAnimation: "slide_up",
          media: {
            id: "preset-dusk_horizon",
            source: "preset",
            kind: "image",
            name: "Danau Senja",
            presetUrl: DUSK_HORIZON_BG_URL,
          },
          bgBlur: 1,
          bgBrightness: 74,
          colorPreset: "warm_cinema",
        },
        {
          id: "scene-3",
          title: "Scene 3 — Penutup",
          durationSec: 5,
          overlayText: "Biar waktu yang menyembuhkan sisanya.",
          subtitle: "Simpan cerita ini untuk malam yang sama.",
          transition: "zoom_fade",
          textAnimation: "fade",
          media: {
            id: "preset-moonlit_ocean",
            source: "preset",
            kind: "image",
            name: "Laut Rembulan",
            presetUrl: MOONLIT_OCEAN_BG_URL,
          },
          bgBlur: 2,
          bgBrightness: 68,
          colorPreset: "noir",
        },
      ],
    },
    mood: {
      titleText: songTitle.trim() || "Suasana Malam",
      subtitleText: "Dengarkan perlahan. Biarkan nadanya berbicara.",
      font: "cormorant",
      titleSize: 58,
      textColor: "#fef3c7",
      accentColor: "#f59e0b",
      textPositionY: 50,
      textStartSec: 0.6,
      textEndSec: safeDuration - 0.5,
      textAnimation: "glow_pulse",
      media: {
        id: "preset-dusk_horizon",
        source: "preset",
        kind: "image",
        name: "Danau Senja",
        presetUrl: DUSK_HORIZON_BG_URL,
      },
      colorPreset: "warm_cinema",
      brightness: 72,
      contrast: 108,
      saturation: 95,
      bgBlur: 1,
      vignette: 0.72,
      filmGrain: 0.14,
      letterbox: true,
      lightLeak: true,
      slowZoom: true,
      durationSec: safeDuration,
    },
  };
}

export interface TimelineSegment {
  index: number;
  scene: EmotionalScene;
  startSec: number;
  endSec: number;
  durationSec: number;
}

export function computeSceneTimeline(scenes: EmotionalScene[]): {
  segments: TimelineSegment[];
  totalDurationSec: number;
} {
  let cursor = 0;
  const segments: TimelineSegment[] = [];
  for (let i = 0; i < scenes.length; i += 1) {
    const scene = scenes[i];
    const dur = Math.max(1, Number.isFinite(scene.durationSec) ? scene.durationSec : 4);
    segments.push({
      index: i,
      scene,
      startSec: Number(cursor.toFixed(3)),
      endSec: Number((cursor + dur).toFixed(3)),
      durationSec: dur,
    });
    cursor += dur;
  }
  return {
    segments,
    totalDurationSec: Number(cursor.toFixed(3)),
  };
}

export interface ActiveSceneState {
  current: TimelineSegment;
  previous: TimelineSegment | null;
  localTimeSec: number;
  localProgress: number; // 0..1
  transitionDurationSec: number;
  /** 0 at scene start, 1 once transition finishes */
  transitionProgress: number;
  isInTransition: boolean;
}

export function findActiveSceneAtTime(
  segments: TimelineSegment[],
  timeSec: number,
): ActiveSceneState | null {
  if (segments.length === 0) return null;
  const safeTime = Math.max(0, Number.isFinite(timeSec) ? timeSec : 0);

  let foundIndex = segments.length - 1;
  for (let i = 0; i < segments.length; i += 1) {
    if (safeTime < segments[i].endSec) {
      foundIndex = i;
      break;
    }
  }

  const current = segments[foundIndex];
  const previous = foundIndex > 0 ? segments[foundIndex - 1] : null;
  const localTimeSec = Math.max(0, Math.min(current.durationSec, safeTime - current.startSec));
  const localProgress = current.durationSec > 0 ? localTimeSec / current.durationSec : 1;

  const rawTransDur =
    current.scene.transition === "cut" ? 0 : Math.min(0.85, current.durationSec * 0.35);
  const transitionProgress =
    rawTransDur > 0 ? Math.max(0, Math.min(1, localTimeSec / rawTransDur)) : 1;

  return {
    current,
    previous,
    localTimeSec,
    localProgress,
    transitionDurationSec: rawTransDur,
    transitionProgress,
    isInTransition: rawTransDur > 0 && localTimeSec < rawTransDur,
  };
}

export interface TextAnimationFrame {
  visible: boolean;
  opacity: number;
  offsetX: number; // pixels relative to base
  offsetY: number; // pixels relative to base
  scale: number;
  rotationRad: number;
  revealedRatio: number; // 0..1 for typewriter
  glowBoost: number; // 0..1
  blurPx: number;
}

export function computeTextAnimationTransform(
  animation: TextAnimationType,
  timeSec: number,
  startSec: number,
  endSec: number,
): TextAnimationFrame {
  const safeStart = Math.max(0, startSec);
  const safeEnd = endSec > safeStart ? endSec : safeStart + 1;
  if (timeSec < safeStart || timeSec > safeEnd) {
    return {
      visible: false,
      opacity: 0,
      offsetX: 0,
      offsetY: 0,
      scale: 1,
      rotationRad: 0,
      revealedRatio: 0,
      glowBoost: 0,
      blurPx: 0,
    };
  }

  const span = Math.max(0.2, safeEnd - safeStart);
  const elapsed = timeSec - safeStart;
  const remaining = safeEnd - timeSec;
  const enterDur = Math.min(0.65, span * 0.25);
  const exitDur = Math.min(0.55, span * 0.22);

  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
  const easeOutBack = (t: number) => {
    const x = clamp01(t);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  };
  const enterT = enterDur > 0 ? easeOut(elapsed / enterDur) : 1;
  const enterRaw = enterDur > 0 ? clamp01(elapsed / enterDur) : 1;
  const exitT = exitDur > 0 ? clamp01(remaining / exitDur) : 1;
  const envelope = Math.min(enterT, exitT);

  const base: TextAnimationFrame = {
    visible: true,
    opacity: envelope,
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    rotationRad: 0,
    revealedRatio: 1,
    glowBoost: 0,
    blurPx: 0,
  };

  switch (animation) {
    case "none":
      return { ...base, opacity: 1 };
    case "fade":
      return base;
    case "slide_up":
      return { ...base, offsetY: Math.round((1 - enterT) * 42) };
    case "slide_down":
      return { ...base, offsetY: Math.round(-(1 - enterT) * 42) };
    case "slide_left":
      return { ...base, offsetX: Math.round((1 - enterT) * 70) };
    case "slide_right":
      return { ...base, offsetX: Math.round(-(1 - enterT) * 70) };
    case "typewriter": {
      const revealDur = Math.max(0.4, span * 0.55);
      return {
        ...base,
        opacity: exitT,
        revealedRatio: Math.max(0.05, Math.min(1, elapsed / revealDur)),
      };
    }
    case "zoom_in":
      return { ...base, scale: 0.82 + enterT * 0.18 };
    case "zoom_out":
      return { ...base, scale: 1.2 - enterT * 0.2 };
    case "glow_pulse":
      return {
        ...base,
        scale: 1 + Math.sin(elapsed * 2.6) * 0.018,
        glowBoost: 0.5 + 0.5 * Math.sin(elapsed * 3.1),
      };
    case "float_soft":
      return {
        ...base,
        offsetY: Math.sin(elapsed * 1.9) * 10,
      };
    case "bounce_in":
      return {
        ...base,
        scale: Math.max(0.6, easeOutBack(enterRaw)),
      };
    case "blur_in":
      return {
        ...base,
        blurPx: (1 - enterT) * 10,
      };
    case "rotate_in":
      return {
        ...base,
        rotationRad: (1 - enterT) * -0.14,
        scale: 0.92 + enterT * 0.08,
      };
    case "swing_soft":
      return {
        ...base,
        rotationRad: Math.sin(elapsed * 2.1) * 0.032,
      };
    case "tracking_expand":
      return {
        ...base,
        scale: 0.94 + Math.min(1, elapsed / Math.max(1.2, span * 0.5)) * 0.09,
        glowBoost: 0.18,
      };
    case "heartbeat": {
      const pulse = Math.pow(Math.max(0, Math.sin(elapsed * 3.8)), 4);
      return {
        ...base,
        scale: 1 + pulse * 0.065,
        glowBoost: pulse * 0.65,
      };
    }
    case "flicker_cinema": {
      const flk = 0.88 + 0.12 * Math.sin(elapsed * 23) * Math.cos(elapsed * 13);
      return {
        ...base,
        opacity: envelope * Math.max(0.55, Math.min(1, flk)),
        glowBoost: 0.25,
      };
    }
    case "drop_bounce":
      return {
        ...base,
        offsetY: Math.round(-(1 - easeOutBack(enterRaw)) * 56),
      };
    case "wave_drift":
      return {
        ...base,
        offsetX: Math.sin(elapsed * 1.3) * 14,
        offsetY: Math.cos(elapsed * 1.9) * 7,
      };
  }
}

export function getEmotionalProjectDuration(project: EmotionalProjectState): number {
  if (project.mode === "story") {
    return Math.max(2, computeSceneTimeline(project.story.scenes).totalDurationSec);
  }
  if (project.mode === "mood") {
    return Math.max(2, project.mood.durationSec || 15);
  }
  return Math.max(2, project.quote.durationSec || 15);
}

export function resolveEmotionalAudioWindow(
  audioDurationSec: number,
  trimStartSec: number,
  trimEndSec: number,
  visualDurationSec: number,
): {
  startSec: number;
  endSec: number;
  clipDurationSec: number;
  willLoopVisualOrClampAudio: boolean;
} {
  const safeVisual = Math.max(1, Number.isFinite(visualDurationSec) ? visualDurationSec : 15);
  if (!Number.isFinite(audioDurationSec) || audioDurationSec <= 0) {
    return {
      startSec: 0,
      endSec: safeVisual,
      clipDurationSec: safeVisual,
      willLoopVisualOrClampAudio: false,
    };
  }
  const safeStart = Math.max(0, Math.min(audioDurationSec - 0.5, trimStartSec || 0));
  const rawEnd = trimEndSec > safeStart ? trimEndSec : Math.min(audioDurationSec, safeStart + safeVisual);
  const safeEnd = Math.max(safeStart + 0.5, Math.min(audioDurationSec, rawEnd));
  const clipDurationSec = Number((safeEnd - safeStart).toFixed(3));
  return {
    startSec: Number(safeStart.toFixed(3)),
    endSec: Number(safeEnd.toFixed(3)),
    clipDurationSec,
    willLoopVisualOrClampAudio: Math.abs(clipDurationSec - safeVisual) > 0.25,
  };
}

export function computeEmotionalFadeGain(
  localTimeSec: number,
  clipDurationSec: number,
  fadeInSec: number,
  fadeOutSec: number,
): number {
  const safeDur = Math.max(0.1, clipDurationSec);
  const safeT = Math.max(0, Math.min(safeDur, localTimeSec));
  const safeIn = Math.max(0, Math.min(safeDur * 0.45, fadeInSec || 0));
  const safeOut = Math.max(0, Math.min(safeDur * 0.45, fadeOutSec || 0));

  let gain = 1;
  if (safeIn > 0 && safeT < safeIn) {
    gain = Math.min(gain, safeT / safeIn);
  }
  if (safeOut > 0 && safeT > safeDur - safeOut) {
    gain = Math.min(gain, (safeDur - safeT) / safeOut);
  }
  return Math.max(0, Math.min(1, Number(gain.toFixed(4))));
}

export function buildColorFilterCss(
  presetId: ColorPresetId,
  brightnessPct: number,
  contrastPct = 100,
  saturationPct = 100,
  blurPx = 0,
): { filter: string; tint: string } {
  const meta = COLOR_PRESET_META.find((p) => p.id === presetId) ?? COLOR_PRESET_META[0];
  const b = Math.max(0.2, Math.min(2, (brightnessPct / 100) * meta.filterBoost.brightness));
  const c = Math.max(0.4, Math.min(2, (contrastPct / 100) * meta.filterBoost.contrast));
  const s = Math.max(0, Math.min(2.5, (saturationPct / 100) * meta.filterBoost.saturate));
  const sep = meta.filterBoost.sepia;
  const hue = meta.filterBoost.hueRotate;
  const parts = [
    `brightness(${b.toFixed(3)})`,
    `contrast(${c.toFixed(3)})`,
    `saturate(${s.toFixed(3)})`,
  ];
  if (sep > 0) parts.push(`sepia(${sep.toFixed(2)})`);
  if (hue !== 0) parts.push(`hue-rotate(${hue}deg)`);
  if (blurPx > 0.2) parts.push(`blur(${blurPx.toFixed(1)}px)`);
  return {
    filter: parts.join(" "),
    tint: meta.tint,
  };
}

/**
 * Extract clean subtitle lines from saved project lyrics or raw text.
 */
export function extractProjectSubtitleLines(
  lyrics?: LyricLine[] | null,
  rawLyricsText?: string | null,
): Array<{ text: string; startSec: number | null }> {
  if (Array.isArray(lyrics) && lyrics.length > 0) {
    const cleaned = lyrics
      .map((l) => ({
        text: (l.text ?? "").trim(),
        startSec: Number.isFinite(l.time) ? l.time : null,
      }))
      .filter((l) => l.text.length > 0);
    if (cleaned.length > 0) return cleaned;
  }
  if (rawLyricsText && rawLyricsText.trim().length > 0) {
    return rawLyricsText
      .split(/\r?\n/)
      .map((line) => line.replace(/^\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/, "").trim())
      .filter((text) => text.length > 0)
      .map((text) => ({ text, startSec: null }));
  }
  return [];
}

/**
 * Auto-populate Story scenes' subtitles from saved project lyrics (respecting audio trim window when timestamps exist).
 */
export function syncProjectSubtitlesToScenes(
  scenes: EmotionalScene[],
  lyrics?: LyricLine[] | null,
  rawLyricsText?: string | null,
  audioTrimStartSec = 0,
): EmotionalScene[] {
  const lines = extractProjectSubtitleLines(lyrics, rawLyricsText);
  if (lines.length === 0 || scenes.length === 0) return scenes;

  const { segments } = computeSceneTimeline(scenes);
  const hasTimestamps = lines.some((l) => l.startSec !== null);

  return scenes.map((scene, idx) => {
    const seg = segments[idx];
    if (hasTimestamps && seg) {
      const windowStart = audioTrimStartSec + seg.startSec;
      const windowEnd = audioTrimStartSec + seg.endSec;
      const inWindow = lines.filter(
        (l) => l.startSec !== null && l.startSec >= windowStart - 0.5 && l.startSec < windowEnd,
      );
      if (inWindow.length > 0) {
        return { ...scene, subtitle: inWindow.map((l) => l.text).slice(0, 2).join(" / ") };
      }
    }
    const fallbackLine = lines[idx % lines.length];
    return { ...scene, subtitle: fallbackLine.text };
  });
}

/**
 * Resolve the subtitle line to show on Quote/Mood preview at `localTimeSec`.
 */
export function getProjectSubtitleAtTime(
  localTimeSec: number,
  audioTrimStartSec: number,
  totalDurationSec: number,
  lyrics?: LyricLine[] | null,
  rawLyricsText?: string | null,
): string {
  const lines = extractProjectSubtitleLines(lyrics, rawLyricsText);
  if (lines.length === 0) return "";
  const timed = lines.filter((l) => l.startSec !== null) as Array<{ text: string; startSec: number }>;
  if (timed.length > 0) {
    const songTime = Math.max(0, audioTrimStartSec + localTimeSec);
    let current = "";
    for (const line of timed) {
      if (line.startSec <= songTime + 0.15) {
        current = line.text;
      } else {
        break;
      }
    }
    return current || timed[0].text;
  }
  const perLine = Math.max(2, totalDurationSec / Math.max(1, lines.length));
  const idx = Math.min(lines.length - 1, Math.floor(Math.max(0, localTimeSec) / perLine));
  return lines[idx]?.text ?? "";
}

export function computeEmotionalRenderSignature(
  project: EmotionalProjectState,
  audioSignatureKey: string,
): string {
  const modePayload =
    project.mode === "quote"
      ? project.quote
      : project.mode === "story"
        ? project.story
        : project.mood;

  const canonical = JSON.stringify({
    v: 2,
    mode: project.mode,
    ratio: project.aspectRatio,
    res: project.resolution,
    fps: project.fps,
    watermark: project.watermarkText,
    fx: project.fx ?? DEFAULT_EMOTIONAL_FX,
    audio: {
      source: project.audio.source,
      key: audioSignatureKey,
      start: project.audio.trimStartSec,
      end: project.audio.trimEndSec,
      fadeIn: project.audio.fadeInSec,
      fadeOut: project.audio.fadeOutSec,
      vol: project.audio.volume,
    },
    payload: modePayload,
  });

  // Fast deterministic FNV-1a 32-bit hash (safe for browser + node tests)
  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `emo-${(hash >>> 0).toString(16).padStart(8, "0")}-${project.mode}-${project.aspectRatio.replace(":", "x")}-${project.resolution}`;
}

export function getModeDisplayLabel(mode: EmotionalMode): string {
  if (mode === "story") return "Emotional Story Video";
  if (mode === "mood") return "Music Mood Video";
  return "Emotional Quote Video";
}
