import type { AspectRatio, ExportResolution, FontOption } from "./studio";

export type EmotionalMode = "quote" | "story" | "mood";

export type TextAnimationType =
  | "none"
  | "fade"
  | "slide_up"
  | "slide_down"
  | "slide_left"
  | "slide_right"
  | "typewriter"
  | "zoom_in"
  | "zoom_out"
  | "glow_pulse"
  | "float_soft"
  | "bounce_in"
  | "blur_in"
  | "rotate_in"
  | "swing_soft"
  | "tracking_expand"
  | "heartbeat"
  | "flicker_cinema"
  | "drop_bounce"
  | "wave_drift";

export type SceneTransitionType =
  | "cut"
  | "fade"
  | "fade_white"
  | "crossfade"
  | "slide_left"
  | "slide_right"
  | "slide_up"
  | "slide_down"
  | "zoom_fade"
  | "zoom_out_fade"
  | "wipe_left"
  | "wipe_right"
  | "wipe_up"
  | "wipe_down"
  | "circle_open"
  | "circle_close"
  | "split_horizontal"
  | "split_vertical"
  | "flash_amber"
  | "rotate_zoom";

export type ColorPresetId =
  | "none"
  | "warm_cinema"
  | "cold_rain"
  | "noir"
  | "golden_hour"
  | "dreamy_rose"
  | "vintage_film"
  | "teal_orange"
  | "midnight_blue"
  | "sepia_classic"
  | "emerald_mist"
  | "crimson_night"
  | "pastel_soft"
  | "arctic_fade"
  | "cyber_neon"
  | "autumn_amber"
  | "lavender_dusk"
  | "silver_mono"
  | "sunset_glow"
  | "moody_forest";

export type BgColorEffectId =
  | "none"
  | "amber_glow"
  | "blue_mist"
  | "rose_blush"
  | "violet_haze"
  | "emerald_aura"
  | "sunset_gradient"
  | "midnight_fade"
  | "crimson_pulse"
  | "gold_rim"
  | "cyan_horizon"
  | "aurora_wash"
  | "peach_cream"
  | "indigo_depth"
  | "mocha_warm"
  | "teal_duotone"
  | "magenta_dream"
  | "obsidian_edge"
  | "coral_breeze"
  | "nordic_ice";

export type EmotionalParticleId =
  | "none"
  | "dust_gold"
  | "snow_soft"
  | "rain_light"
  | "rain_heavy"
  | "bokeh_warm"
  | "bokeh_cool"
  | "hearts_float"
  | "petals_rose"
  | "petals_sakura"
  | "fireflies"
  | "stars_twinkle"
  | "sparks_amber"
  | "embers_rise"
  | "bubbles_soft"
  | "leaves_autumn"
  | "notes_music"
  | "confetti_gold"
  | "feathers_white"
  | "ash_drift"
  | "sparkles_white"
  | "meteor_streaks"
  | "orbs_violet"
  | "orbs_cyan"
  | "prism_shards"
  | "dandelion"
  | "fog_puffs"
  | "ripple_rings"
  | "glitter_rain"
  | "constellation";

export type EmotionalVideoEffectId =
  | "none"
  | "light_leak_warm"
  | "light_leak_cool"
  | "lens_flare"
  | "vhs_retro"
  | "scanlines"
  | "chromatic_split"
  | "film_flicker"
  | "letterbox_classic"
  | "letterbox_wide"
  | "border_frame_gold"
  | "border_polaroid"
  | "soft_bloom"
  | "dream_haze"
  | "camera_shake"
  | "heartbeat_zoom"
  | "vignette_pulse"
  | "prism_edges"
  | "sun_rays"
  | "rain_on_glass"
  | "spotlight_sweep"
  | "duotone_sweep"
  | "crt_glow"
  | "film_scratches"
  | "mirror_sides"
  | "fade_breathe"
  | "flash_beat"
  | "corners_dark"
  | "horizon_glow"
  | "cinema_matte";

export type EmotionalFilterId =
  | "none"
  | "warm_glow"
  | "cool_tone"
  | "matte_film"
  | "fade_bw"
  | "high_contrast"
  | "soft_pastel"
  | "kodak_warm"
  | "fuji_green"
  | "polaroid_fade"
  | "sepia_soft"
  | "rose_tint"
  | "violet_mood"
  | "golden_wash"
  | "deep_shadow"
  | "crisp_hd"
  | "muted_melancholy"
  | "sunset_warmth"
  | "blue_hour"
  | "coffee_tone"
  | "cherry_noir"
  | "cyber_cool"
  | "misty_white"
  | "retro_70s"
  | "retro_90s"
  | "amber_noir"
  | "ice_silver"
  | "velvet_red"
  | "jade_cinema"
  | "dream_soft";

export type EmotionalStickerId =
  | "none"
  | "heart_outline"
  | "heart_double"
  | "music_note"
  | "vinyl_disc"
  | "cassette_tape"
  | "moon_crescent"
  | "star_spark"
  | "quote_mark"
  | "rec_badge"
  | "now_playing"
  | "sound_wave"
  | "butterfly"
  | "rose_emblem"
  | "coffee_warm"
  | "paper_plane"
  | "envelope_love"
  | "infinity_gold"
  | "halo_ring"
  | "candle_flame"
  | "raindrop_pair"
  | "star_cluster"
  | "crown_gold"
  | "diamond_line"
  | "leaf_branch"
  | "headphones"
  | "microphone"
  | "compass_star"
  | "clock_midnight"
  | "bookmark_ribbon";

export type StickerPositionId =
  | "top_left"
  | "top_center"
  | "top_right"
  | "center_left"
  | "center_right"
  | "bottom_left"
  | "bottom_center"
  | "bottom_right";

export interface EmotionalFxSettings {
  bgColorEffect: BgColorEffectId;
  particle: EmotionalParticleId;
  particleIntensity: number; // 0.2..1.5
  videoEffect: EmotionalVideoEffectId;
  filter: EmotionalFilterId;
  sticker: EmotionalStickerId;
  stickerPosition: StickerPositionId;
  stickerScale: number; // 0.6..1.8
  syncProjectSubtitles: boolean;
}

export type MediaSourceKind = "project" | "preset" | "upload";

export interface EmotionalMediaRef {
  id: string;
  source: MediaSourceKind;
  kind: "image" | "video";
  name: string;
  /** Built-in preset URL or static asset URL when source === "preset" */
  presetUrl?: string;
  /** Procedural static or animated background ID when source === "preset" */
  proceduralBgId?: string;
  /** True when this background renders smoothly moving animation per frame */
  isAnimatedBg?: boolean;
  /** IndexedDB key inside phase2Storage when source === "upload" */
  storedKey?: string;
}

export interface EmotionalAudioConfig {
  source: "project" | "upload" | "none";
  name: string;
  /** IndexedDB key inside phase2Storage when source === "upload" */
  storedKey?: string;
  trimStartSec: number;
  trimEndSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  volume: number;
}

export interface EmotionalQuoteConfig {
  headline: string;
  quoteText: string;
  authorLabel: string;
  font: FontOption;
  fontSize: number;
  textColor: string;
  accentColor: string;
  textAlign: "left" | "center" | "right";
  textPositionY: number; // 0..100 (% from top)
  textPositionX: number; // 0..100 (% from left)
  textAnimation: TextAnimationType;
  textStartSec: number;
  textEndSec: number;
  textBackdropOpacity: number; // 0..0.85
  italic: boolean;
  media: EmotionalMediaRef | null;
  bgBlur: number; // 0..24
  bgBrightness: number; // 20..140
  vignette: number; // 0..1
  filmGrain: number; // 0..0.5
  kenBurns: boolean;
  colorPreset: ColorPresetId;
  durationSec: number;
}

export interface EmotionalScene {
  id: string;
  title: string;
  durationSec: number;
  overlayText: string;
  subtitle: string;
  transition: SceneTransitionType;
  textAnimation: TextAnimationType;
  media: EmotionalMediaRef | null;
  bgBlur: number;
  bgBrightness: number;
  colorPreset: ColorPresetId;
}

export interface EmotionalStoryConfig {
  scenes: EmotionalScene[];
  font: FontOption;
  overlaySize: number;
  subtitleSize: number;
  textColor: string;
  accentColor: string;
  vignette: number;
  filmGrain: number;
  showSceneTitles: boolean;
}

export interface EmotionalMoodConfig {
  titleText: string;
  subtitleText: string;
  font: FontOption;
  titleSize: number;
  textColor: string;
  accentColor: string;
  textPositionY: number;
  textStartSec: number;
  textEndSec: number;
  textAnimation: TextAnimationType;
  media: EmotionalMediaRef | null;
  colorPreset: ColorPresetId;
  brightness: number; // 30..150
  contrast: number; // 60..160
  saturation: number; // 0..180
  bgBlur: number; // 0..24
  vignette: number; // 0..1
  filmGrain: number; // 0..0.5
  letterbox: boolean;
  lightLeak: boolean;
  slowZoom: boolean;
  durationSec: number;
}

export interface EmotionalProjectState {
  id: string;
  name: string;
  mode: EmotionalMode;
  aspectRatio: AspectRatio;
  resolution: ExportResolution;
  fps: 30 | 60;
  updatedAt: number;
  audio: EmotionalAudioConfig;
  quote: EmotionalQuoteConfig;
  story: EmotionalStoryConfig;
  mood: EmotionalMoodConfig;
  watermarkText: string;
  sourceAiLabel?: string | null;
  /** Optional shared FX & subtitle sync config (defaults apply cleanly for legacy saved projects) */
  fx?: EmotionalFxSettings;
}

export interface CachedEmotionalRender {
  signature: string;
  aspectRatio: AspectRatio;
  blob: Blob;
  filename: string;
  mimeType: string;
  extension: "mp4" | "webm";
  durationSec: number;
  width: number;
  height: number;
  createdAt: number;
}

export interface AiContentInput {
  songTitle: string;
  lyrics: string;
  theme: string;
  genre: string;
  mood: string;
  targetPlatform: "TikTok" | "Instagram Reels" | "YouTube Shorts" | "YouTube" | "Facebook";
  durationSec: number;
  audioName: string | null;
  hasAudioAnalysis: boolean;
  audioHighlights: Array<{
    startSec: number;
    endSec: number;
    score: number;
    label: string;
  }>;
}

export interface AiStoryboardScene {
  sceneTitle: string;
  durationSec: number;
  overlayText: string;
  subtitle: string;
  visualDirection: string;
  mood: string;
}

export interface AiContentResult {
  model: string;
  generatedAt: number;
  songAnalysis: {
    mainTheme: string;
    lyricMeaning: string;
    dominantEmotion: string;
    songAtmosphere: string;
    mostEmotionalPart: string;
  };
  emotionalQuotes: {
    shortQuotes: string[];
    touchingLines: string[];
    reflectiveSentences: string[];
    openingHooks: string[];
  };
  videoIdeas: {
    shortConcept: string;
    storyArc: string;
    recommendedVisuals: string[];
    storyboard: AiStoryboardScene[];
  };
  socialMediaContent: {
    youtubeCaption: string;
    tiktokCaption: string;
    instagramCaption: string;
    facebookCaption: string;
    hashtags: string[];
  };
  musicSegmentRecommendation: {
    basis: "audio_analysis" | "lyrics_structure";
    startSec: number | null;
    endSec: number | null;
    sectionLabel: string;
    reason: string;
    confirmationNote: string;
  };
}

export interface AiSavedDraft {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  input: AiContentInput;
  result: AiContentResult;
}

export interface AiHandoffPayload {
  targetMode: EmotionalMode;
  label: string;
  quoteText?: string;
  headline?: string;
  authorLabel?: string;
  storyboard?: AiStoryboardScene[];
  moodTitle?: string;
  moodSubtitle?: string;
  suggestedColorPreset?: ColorPresetId;
  recommendedStartSec?: number | null;
  recommendedEndSec?: number | null;
  receivedAt: number;
}
