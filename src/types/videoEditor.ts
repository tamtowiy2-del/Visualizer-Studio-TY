import type {
  AppliedTemplateMeta,
  TemplateClipPlaceholderMeta,
} from "./templateEngine.ts";

export type EditorTrackType = "video" | "audio" | "image" | "text" | "overlay";

export type MediaAssetKind = "video" | "audio" | "image";

export type TimelineToolMode = "select" | "slip" | "slide";

export type EditorEffectType =
  | "brightness"
  | "contrast"
  | "saturation"
  | "blur"
  | "motion_blur"
  | "radial_blur"
  | "glow"
  | "lens_flare"
  | "light_leak"
  | "glitch"
  | "rgb_split"
  | "wave"
  | "ripple"
  | "chromatic_aberration"
  | "film_grain"
  | "vignette"
  | "film_dust"
  | "film_scratches"
  | "pixelate"
  | "posterize"
  | "mosaic"
  | "noise"
  | "color_shift"
  | "grayscale"
  | "sepia"
  | "hue"
  | "warmth"
  | "invert"
  | "duotone"
  | "halftone"
  | "scanlines"
  | "vhs"
  | "mirror_h"
  | "kaleidoscope_fx"
  | "thermal"
  | "night_vision"
  | "prism"
  | "sharpen_edge"
  | "rain_drops";

export type EditorTransitionType =
  | "none"
  | "fade"
  | "fade_black"
  | "fade_white"
  | "cross_dissolve"
  | "zoom"
  | "zoom_in"
  | "zoom_out"
  | "slide"
  | "slide_left"
  | "slide_right"
  | "slide_up"
  | "slide_down"
  | "push"
  | "wipe"
  | "wipe_left"
  | "diagonal_wipe"
  | "clock_wipe"
  | "blinds"
  | "barn_door"
  | "split_screen"
  | "diamond_iris"
  | "heart_iris"
  | "star_iris"
  | "spin"
  | "cube_spin"
  | "page_flip"
  | "blur"
  | "iris_blur"
  | "glitch"
  | "rgb_glitch"
  | "flash"
  | "strobe"
  | "light_leak"
  | "film_burn"
  | "whip_pan"
  | "mask_transition"
  | "ripple_fade"
  | "pixel_dissolve"
  | "shake_cut";

export type TransitionDirection = "left" | "right" | "up" | "down" | "in" | "out";

export type ImageMaskShape =
  | "none"
  | "circle"
  | "ellipse"
  | "rounded"
  | "diamond"
  | "heart"
  | "star"
  | "vignette_oval";

export interface ImageStyleSettings {
  borderWidth: number;
  borderColor: string;
  shadowEnabled: boolean;
  shadowBlur: number;
  shadowColor: string;
  shadowOffsetX: number;
  shadowOffsetY: number;
  cornerRadius: number;
  maskShape: ImageMaskShape;
  maskFeather: number; // 0..100
  maskScale: number; // 0.3..1.6
  maskOffsetX: number; // -0.5..0.5 normalized
  maskOffsetY: number; // -0.5..0.5 normalized
  kenBurnsEnabled: boolean;
  kenBurnsStartScale: number;
  kenBurnsEndScale: number;
  kenBurnsStartX: number; // px offset
  kenBurnsStartY: number;
  kenBurnsEndX: number;
  kenBurnsEndY: number;
}

export type TextAnimationPreset =
  | "none"
  | "fade_up"
  | "typewriter"
  | "pop_in"
  | "slide_in_left"
  | "slide_in_right"
  | "bounce"
  | "glow_pulse"
  | "zoom_blur"
  | "blur_in";

export type TextTemplateCategory = "title" | "subtitle" | "lower_third" | "credits" | "lyrics";

export interface KaraokeWordTiming {
  word: string;
  startSec: number; // relative to clip start
  endSec: number;
}

export type KeyframeEasing =
  | "linear"
  | "ease_in"
  | "ease_out"
  | "ease_in_out"
  | "cubic_bezier"
  | "custom";

export type KeyframeProperty =
  | "positionX"
  | "positionY"
  | "scaleX"
  | "scaleY"
  | "rotation"
  | "opacity"
  | "volume"
  | "blur"
  | "brightness"
  | "contrast"
  | "saturation"
  | "effectIntensity"
  | "maskScale"
  | "maskFeather"
  | "maskOffsetX"
  | "maskOffsetY"
  | "maskX"
  | "maskY"
  | "maskWidth"
  | "maskHeight"
  | "maskRotation"
  | "maskExpansion"
  | "maskOpacity";

export interface Keyframe {
  id: string;
  property: KeyframeProperty;
  timeSec: number; // relative to clip start (0..clip.duration)
  value: number;
  easing: KeyframeEasing;
  bezier?: [number, number, number, number]; // [x1, y1, x2, y2] for cubic_bezier / custom
}

// ============================================================
// PHASE 3 — MODULE 11: MASKING & COMPOSITING
// ============================================================

export type AdvancedMaskShape =
  | "none"
  | "rectangle"
  | "circle"
  | "ellipse"
  | "linear"
  | "radial"
  | "polygon"
  | "freeform";

export interface MaskPoint {
  x: number; // -0.5..0.5 normalized relative to clip box
  y: number;
}

export interface MaskSettings {
  shape: AdvancedMaskShape;
  x: number; // -0.5..0.5 normalized center offset
  y: number;
  width: number; // 0.1..1.5 normalized
  height: number; // 0.1..1.5 normalized
  rotation: number; // degrees -180..180
  feather: number; // 0..100 px
  expansion: number; // -100..100 px
  invert: boolean;
  opacity: number; // 0..1
  linearAngle?: number; // degrees for linear gradient mask
  polygonPoints?: MaskPoint[];
  freeformPoints?: MaskPoint[];
}

export type BlendMode =
  | "normal"
  | "multiply"
  | "screen"
  | "overlay"
  | "soft_light"
  | "hard_light"
  | "darken"
  | "lighten"
  | "difference"
  | "add"
  | "color_dodge";

export interface ChromaKeySettings {
  enabled: boolean;
  color: string; // e.g. "#00ff00"
  similarity: number; // 0..1
  smoothness: number; // 0..1
  spillSuppression: number; // 0..1
}

export interface LumaKeySettings {
  enabled: boolean;
  threshold: number; // 0..1
  softness: number; // 0..1
  invert: boolean;
}

export interface CompositingSettings {
  blendMode: BlendMode;
  alphaChannel: number; // 0..1 extra alpha multiplier
  dropShadowEnabled: boolean;
  dropShadowColor: string;
  dropShadowBlur: number;
  dropShadowX: number;
  dropShadowY: number;
  glowEnabled: boolean;
  glowColor: string;
  glowBlur: number;
  glowIntensity: number; // 0..1
  chromaKey: ChromaKeySettings;
  lumaKey: LumaKeySettings;
}

// ============================================================
// PHASE 3 — MODULE 12: AUDIO MIXER & DSP PROCESSING
// ============================================================

export interface TrackAudioProcessing {
  eqLow: number; // -12..12 dB (120Hz)
  eqMid: number; // -12..12 dB (1000Hz)
  eqHigh: number; // -12..12 dB (6000Hz)
  bass: number; // -12..12 dB (80Hz shelf)
  treble: number; // -12..12 dB (9000Hz shelf)
  compressorEnabled: boolean;
  compressorThreshold: number; // -60..0 dB
  compressorRatio: number; // 1..20
  limiterEnabled: boolean;
  limiterThreshold: number; // -24..0 dB
  reverbMix: number; // 0..1
  delayTimeSec: number; // 0..1.2
  delayFeedback: number; // 0..0.85
  echoMix: number; // 0..1
  noiseGateThreshold: number; // -80..0 dB (-80 = off)
  noiseReduction: number; // 0..1 (manual low-pass + high-pass hiss/rumble trim)
  duckingEnabled: boolean;
  duckingThreshold: number; // -40..0 dB
  duckingAmount: number; // 0..1 (gain reduction when sidechain active)
}

export interface TrackMixerSettings {
  volume: number; // 0..2
  gainDb: number; // -18..18 dB
  pan: number; // -1..1 (stereo panner)
  balance: number; // -1..1 (L/R balance)
  processing: TrackAudioProcessing;
}

// ============================================================
// PHASE 3 — MODULE 13: SPEED & TIME EFFECTS
// ============================================================

export type SpeedInterpolationMode = "sampling" | "blending" | "optical_flow_approx";

export interface SpeedRampPoint {
  t: number; // 0..1 normalized clip timeline position
  speed: number; // 0.1..6
}

export type SpeedRampPreset =
  | "normal"
  | "slow_mo"
  | "fast_mo"
  | "montage"
  | "hero_slow"
  | "ramp_up"
  | "ramp_down"
  | "custom";

// ============================================================
// PHASE 3 — MODULE 14: BACKGROUND & CANVAS
// ============================================================

export type CanvasBackgroundType =
  | "solid"
  | "gradient"
  | "image"
  | "video"
  | "blurred"
  | "transparent";

export type CanvasBackgroundAnimation =
  | "none"
  | "slow_zoom"
  | "pan_drift"
  | "gradient_shift"
  | "pulse";

export interface CanvasBackgroundSettings {
  type: CanvasBackgroundType;
  color: string;
  gradientColorA: string;
  gradientColorB: string;
  gradientAngle: number; // degrees
  assetId: string | null;
  opacity: number; // 0..1
  posX: number; // -0.5..0.5
  posY: number;
  scale: number; // 0.5..2.5
  blur: number; // 0..60 px
  animation: CanvasBackgroundAnimation;
  durationSec: number; // animation cycle seconds
}

export interface CanvasDisplaySettings {
  borderWidth: number;
  borderColor: string;
  shadowEnabled: boolean;
  shadowBlur: number;
  shadowColor: string;
  safeArea: boolean;
  centerGuides: boolean;
  gridGuides: boolean;
  fitMode: "fit" | "fill";
}

export type RGBTriple = [number, number, number];

export interface ColorGradingSettings {
  enabled: boolean;
  beforeAfterEnabled: boolean;
  beforeAfterSplit: number; // 0..1 divider across canvas width
  brightness: number; // -100..100
  exposure: number; // -2..2 EV
  contrast: number; // -100..100
  saturation: number; // -100..100
  temperature: number; // -100..100 (cool..warm)
  tint: number; // -100..100 (green..magenta)
  highlights: number; // -100..100
  shadows: number; // -100..100
  whites: number; // -100..100
  blacks: number; // -100..100
  hslHue: number; // -180..180
  hslSaturation: number; // -100..100
  hslLuminance: number; // -100..100
  curveMaster: RGBTriple; // [low, mid, high] -1..1 offset
  curveRed: RGBTriple;
  curveGreen: RGBTriple;
  curveBlue: RGBTriple;
  lift: RGBTriple; // -0.5..0.5
  gamma: RGBTriple; // -0.5..0.5
  gain: RGBTriple; // -0.5..0.5
  lutName?: string;
  lutSize?: number; // N for NxNxN 3D LUT
  lutData?: number[]; // flattened RGB floats 0..1 (length N^3 * 3)
  vignette: number; // 0..1
  sharpen: number; // 0..1
  grain: number; // 0..1
  dehaze: number; // -1..1
}

export interface ColorGradePreset {
  id: string;
  name: string;
  settings: Omit<ColorGradingSettings, "beforeAfterEnabled" | "beforeAfterSplit">;
  createdAt: number;
}

export interface ClipTransform {
  positionX: number; // px offset from canvas center
  positionY: number; // px offset from canvas center
  scaleX: number; // 1 = 100%
  scaleY: number; // 1 = 100%
  uniformScale: boolean;
  rotation: number; // degrees
  anchorX: number; // 0..1 normalized
  anchorY: number; // 0..1 normalized
  opacity: number; // 0..1
  cropTop: number; // 0..45 (% of source)
  cropRight: number; // 0..45 (% of source)
  cropBottom: number; // 0..45 (% of source)
  cropLeft: number; // 0..45 (% of source)
  flipH: boolean;
  flipV: boolean;
  fitMode: "contain" | "cover" | "custom";
}

export interface ClipEffect {
  id: string;
  type: EditorEffectType;
  label: string;
  enabled: boolean;
  intensity: number; // normalized range per effect type
  param?: number; // secondary parameter (e.g., angle, block size, frequency, count)
  startOffsetSec?: number; // 0 = clip start
  durationSec?: number; // 0 or undefined = full clip duration
}

export interface ClipTransition {
  type: EditorTransitionType;
  durationSec: number; // seconds
  direction?: TransitionDirection;
  intensity?: number; // 0..1 (default 1)
}

export interface ClipTextStyle {
  content: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: "400" | "600" | "700" | "800";
  color: string;
  gradientEnabled?: boolean;
  gradientColorA?: string;
  gradientColorB?: string;
  gradientAngle?: number; // degrees
  letterSpacing?: number; // px
  lineHeight?: number; // multiplier e.g. 1.24
  backgroundColor: string;
  backgroundOpacity: number;
  align: "left" | "center" | "right";
  shadow: boolean;
  strokeColor: string;
  strokeWidth: number;
  templateCategory?: TextTemplateCategory;
  animationPreset?: TextAnimationPreset;
  animationDurationSec?: number;
  karaokeEnabled?: boolean;
  karaokeHighlightColor?: string;
  karaokeHighlightBg?: string;
  karaokeOffsetSec?: number;
  karaokeWords?: KaraokeWordTiming[];
  tickerSpeed?: number; // px/sec for running news ticker text (0 = static)
}

export interface ParticleClipSettings {
  presetId: string;
  density: number; // 10..200
  speed: number; // 0.2..3
  size: number; // 0.4..3
  color: string;
  colorSecondary?: string;
  opacity: number; // 0..1
}

export interface ClipPlaybackSettings {
  speed: number; // 0.25..4
  reverse: boolean;
  freezeFrame: boolean;
  freezeAtSec: number; // source time to freeze
  volume: number; // 0..2
  muted: boolean;
  fadeInSec: number;
  fadeOutSec: number;
  loop?: boolean;
  audioSyncOffsetSec?: number; // -5..5s manual A/V sync offset
  speedRampEnabled?: boolean;
  speedRampPreset?: SpeedRampPreset;
  speedRampPoints?: SpeedRampPoint[];
  frameInterpolation?: SpeedInterpolationMode;
  timeRemapEnabled?: boolean;
}

export interface MediaFolder {
  id: string;
  name: string;
  createdAt: number;
}

export interface MediaAsset {
  id: string;
  name: string;
  originalName: string;
  kind: MediaAssetKind;
  mimeType: string;
  sizeBytes: number;
  durationSec: number; // 0 for images (default clip duration applied on timeline)
  width: number;
  height: number;
  fps?: number;
  folderId: string | null;
  createdAt: number;
  thumbnailUrl?: string; // data URL (persisted) or object URL
  waveformPeaks?: number[]; // normalized 0..1 array for audio/video waveforms
  missing: boolean; // true when binary blob cannot be resolved
  blobKey?: string; // key in editor IndexedDB blob store
  sourceHint?: string; // e.g., filename or "visualizer"
}

export interface EditorClip {
  id: string;
  trackId: string;
  assetId: string | null; // null for text clips
  kind: EditorTrackType;
  label: string;
  startTime: number; // timeline start (seconds)
  duration: number; // timeline duration (seconds)
  sourceIn: number; // source start offset (seconds)
  sourceOut: number; // source end offset (seconds)
  sourceDuration: number; // full source media length (0 for infinite image/text)
  groupId: string | null;
  linkId: string | null;
  transform: ClipTransform;
  playback: ClipPlaybackSettings;
  imageStyle?: ImageStyleSettings;
  mask?: MaskSettings;
  compositing?: CompositingSettings;
  colorGrade?: ColorGradingSettings;
  keyframes?: Keyframe[];
  effects: ClipEffect[];
  transitionIn: ClipTransition;
  transitionOut: ClipTransition;
  textStyle?: ClipTextStyle;
  particle?: ParticleClipSettings;
  colorTag?: string;
  templateId?: string;
  templatePlaceholder?: TemplateClipPlaceholderMeta;
}

export interface EditorTrack {
  id: string;
  name: string;
  type: EditorTrackType;
  order: number; // 0 = top-most visual layer (or top row in timeline)
  locked: boolean;
  hidden: boolean;
  muted: boolean;
  solo: boolean;
  heightPx: number;
  mixer?: TrackMixerSettings;
}

export interface TimelineMarker {
  id: string;
  timeSec: number;
  label: string;
  color: string;
}

export type EditorAspectRatio = "16:9" | "9:16" | "1:1" | "4:5" | "21:9" | "custom";

// ============================================================
// PHASE 4 — MODULE 15: EXPORT & RENDERING
// ============================================================

export type EditorExportFormat = "mp4" | "mov" | "audio" | "png" | "jpg";
export type EditorVideoCodec = "h264" | "h265";
export type EditorCanvasResolution = "720p" | "1080p" | "2k" | "4k";
export type EditorExportResolution = "480p" | "720p" | "1080p" | "2k" | "1440p" | "4k";
export type EditorExportFps = 24 | 25 | 30 | 50 | 60;
export type EditorExportQuality = "draft" | "standard" | "high" | "ultra";
export type EditorAudioCodec = "aac" | "opus" | "wav";

export interface EditorExportSettings {
  format: EditorExportFormat;
  videoCodec: EditorVideoCodec;
  resolution: EditorExportResolution;
  fps: EditorExportFps;
  bitrateMbps: number;
  quality: EditorExportQuality;
  audioCodec: EditorAudioCodec;
  audioBitrateKbps: number;
  audioSampleRate: 44100 | 48000;
  rangeMode: "full" | "selected";
  rangeStartSec: number;
  rangeEndSec: number;
}

export interface EditorFormatComposition {
  aspectRatio: EditorAspectRatio;
  fitMode: "fit" | "fill";
  zoom: number; // 0.5..2.5
  offsetX: number; // -0.5..0.5 normalized
  offsetY: number;
}

export interface EditorExportQueueJob {
  id: string;
  projectId: string;
  projectName: string;
  formatLabel: string;
  aspectRatio: EditorAspectRatio;
  settings: EditorExportSettings;
  status: "queued" | "rendering" | "paused" | "done" | "error" | "cancelled";
  progressPercent: number;
  etaSec: number;
  fileName?: string;
  sizeBytes?: number;
  errorMessage?: string;
  createdAt: number;
}

export interface EditorExportHistoryEntry {
  id: string;
  projectId: string;
  projectName: string;
  formatLabel: string;
  aspectRatio: EditorAspectRatio;
  resolution: EditorExportResolution;
  fps: number;
  durationSec: number;
  sizeBytes: number;
  fileName: string;
  exportedAt: number;
  status: "success" | "error" | "cancelled";
  errorMessage?: string;
}

// ============================================================
// PHASE 4 — MODULE 16: PROJECT MANAGEMENT
// ============================================================

export interface EditorProjectSummary {
  id: string;
  name: string;
  aspectRatio: EditorAspectRatio;
  canvasWidth: number;
  canvasHeight: number;
  fps: number;
  clipCount: number;
  assetCount: number;
  durationSec: number;
  createdAt: number;
  updatedAt: number;
}

export interface EditorProjectVersion {
  id: string;
  projectId: string;
  label: string;
  savedAt: number;
  clipCount: number;
  assetCount: number;
  snapshot: VideoEditorProject;
}

export interface VideoEditorProject {
  version: 1;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  canvasWidth: number;
  canvasHeight: number;
  aspectRatio: EditorAspectRatio;
  fps: number;
  backgroundColor: string;
  loopPlayback: boolean;
  snapEnabled: boolean;
  rippleEditEnabled: boolean;
  folders: MediaFolder[];
  assets: MediaAsset[];
  tracks: EditorTrack[];
  clips: EditorClip[];
  markers: TimelineMarker[];
  savedColorPresets?: ColorGradePreset[];
  canvasBg?: CanvasBackgroundSettings;
  canvasDisplay?: CanvasDisplaySettings;
  masterProcessing?: TrackAudioProcessing;
  masterVolume?: number;
  exportSettings?: EditorExportSettings;
  formatCompositions?: Partial<Record<"16:9" | "9:16" | "1:1" | "4:5" | "21:9", EditorFormatComposition>>;
  appliedTemplateMeta?: AppliedTemplateMeta;
}

export type MediaFilterKind = "all" | MediaAssetKind | "missing";
export type MediaSortKey = "createdAt" | "name" | "duration" | "size" | "kind";

export interface EditorPanelLayout {
  leftWidth: number;
  rightWidth: number;
  timelineHeight: number;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  timelineCollapsed: boolean;
}

export function createDefaultTransform(
  fitMode: "contain" | "cover" | "custom" = "contain",
): ClipTransform {
  return {
    positionX: 0,
    positionY: 0,
    scaleX: 1,
    scaleY: 1,
    uniformScale: true,
    rotation: 0,
    anchorX: 0.5,
    anchorY: 0.5,
    opacity: 1,
    cropTop: 0,
    cropRight: 0,
    cropBottom: 0,
    cropLeft: 0,
    flipH: false,
    flipV: false,
    fitMode,
  };
}

export function createDefaultImageStyle(): ImageStyleSettings {
  return {
    borderWidth: 0,
    borderColor: "#ffffff",
    shadowEnabled: false,
    shadowBlur: 24,
    shadowColor: "#000000",
    shadowOffsetX: 0,
    shadowOffsetY: 10,
    cornerRadius: 0,
    maskShape: "none",
    maskFeather: 0,
    maskScale: 1,
    maskOffsetX: 0,
    maskOffsetY: 0,
    kenBurnsEnabled: false,
    kenBurnsStartScale: 1,
    kenBurnsEndScale: 1.18,
    kenBurnsStartX: 0,
    kenBurnsStartY: 0,
    kenBurnsEndX: 0,
    kenBurnsEndY: -24,
  };
}

export function createDefaultMaskSettings(): MaskSettings {
  return {
    shape: "none",
    x: 0,
    y: 0,
    width: 0.72,
    height: 0.72,
    rotation: 0,
    feather: 0,
    expansion: 0,
    invert: false,
    opacity: 1,
    linearAngle: 0,
    polygonPoints: [
      { x: 0, y: -0.45 },
      { x: 0.42, y: -0.15 },
      { x: 0.28, y: 0.42 },
      { x: -0.28, y: 0.42 },
      { x: -0.42, y: -0.15 },
    ],
    freeformPoints: [
      { x: -0.4, y: -0.2 },
      { x: -0.15, y: -0.42 },
      { x: 0.2, y: -0.35 },
      { x: 0.42, y: -0.05 },
      { x: 0.3, y: 0.32 },
      { x: -0.05, y: 0.44 },
      { x: -0.38, y: 0.25 },
    ],
  };
}

export function createDefaultCompositingSettings(): CompositingSettings {
  return {
    blendMode: "normal",
    alphaChannel: 1,
    dropShadowEnabled: false,
    dropShadowColor: "#000000",
    dropShadowBlur: 24,
    dropShadowX: 0,
    dropShadowY: 12,
    glowEnabled: false,
    glowColor: "#38bdf8",
    glowBlur: 28,
    glowIntensity: 0.65,
    chromaKey: {
      enabled: false,
      color: "#00ff00",
      similarity: 0.38,
      smoothness: 0.16,
      spillSuppression: 0.55,
    },
    lumaKey: {
      enabled: false,
      threshold: 0.15,
      softness: 0.12,
      invert: false,
    },
  };
}

export function createDefaultTrackAudioProcessing(): TrackAudioProcessing {
  return {
    eqLow: 0,
    eqMid: 0,
    eqHigh: 0,
    bass: 0,
    treble: 0,
    compressorEnabled: false,
    compressorThreshold: -18,
    compressorRatio: 4,
    limiterEnabled: false,
    limiterThreshold: -1,
    reverbMix: 0,
    delayTimeSec: 0.25,
    delayFeedback: 0.35,
    echoMix: 0,
    noiseGateThreshold: -80,
    noiseReduction: 0,
    duckingEnabled: false,
    duckingThreshold: -24,
    duckingAmount: 0.6,
  };
}

export function createDefaultTrackMixer(): TrackMixerSettings {
  return {
    volume: 1,
    gainDb: 0,
    pan: 0,
    balance: 0,
    processing: createDefaultTrackAudioProcessing(),
  };
}

export function createDefaultCanvasBackground(color = "#09090b"): CanvasBackgroundSettings {
  return {
    type: "solid",
    color,
    gradientColorA: "#0f172a",
    gradientColorB: "#1e1b4b",
    gradientAngle: 135,
    assetId: null,
    opacity: 1,
    posX: 0,
    posY: 0,
    scale: 1,
    blur: 0,
    animation: "none",
    durationSec: 12,
  };
}

export function createDefaultCanvasDisplay(): CanvasDisplaySettings {
  return {
    borderWidth: 0,
    borderColor: "#38bdf8",
    shadowEnabled: false,
    shadowBlur: 32,
    shadowColor: "#000000",
    safeArea: false,
    centerGuides: false,
    gridGuides: false,
    fitMode: "fit",
  };
}

export function createDefaultColorGrading(): ColorGradingSettings {
  return {
    enabled: false,
    beforeAfterEnabled: false,
    beforeAfterSplit: 0.5,
    brightness: 0,
    exposure: 0,
    contrast: 0,
    saturation: 0,
    temperature: 0,
    tint: 0,
    highlights: 0,
    shadows: 0,
    whites: 0,
    blacks: 0,
    hslHue: 0,
    hslSaturation: 0,
    hslLuminance: 0,
    curveMaster: [0, 0, 0],
    curveRed: [0, 0, 0],
    curveGreen: [0, 0, 0],
    curveBlue: [0, 0, 0],
    lift: [0, 0, 0],
    gamma: [0, 0, 0],
    gain: [0, 0, 0],
    vignette: 0,
    sharpen: 0,
    grain: 0,
    dehaze: 0,
  };
}

export function createDefaultPlayback(): ClipPlaybackSettings {
  return {
    speed: 1,
    reverse: false,
    freezeFrame: false,
    freezeAtSec: 0,
    volume: 1,
    muted: false,
    fadeInSec: 0,
    fadeOutSec: 0,
    loop: false,
    audioSyncOffsetSec: 0,
    speedRampEnabled: false,
    speedRampPreset: "normal",
    speedRampPoints: [
      { t: 0, speed: 1 },
      { t: 1, speed: 1 },
    ],
    frameInterpolation: "sampling",
    timeRemapEnabled: false,
  };
}

export function createDefaultTextStyle(content = "Teks Overlay"): ClipTextStyle {
  return {
    content,
    fontFamily: "Inter, system-ui, sans-serif",
    fontSize: 64,
    fontWeight: "700",
    color: "#ffffff",
    gradientEnabled: false,
    gradientColorA: "#38bdf8",
    gradientColorB: "#f59e0b",
    gradientAngle: 90,
    letterSpacing: 0,
    lineHeight: 1.24,
    backgroundColor: "#000000",
    backgroundOpacity: 0.35,
    align: "center",
    shadow: true,
    strokeColor: "#000000",
    strokeWidth: 0,
    animationPreset: "none",
    animationDurationSec: 0.7,
    karaokeEnabled: false,
    karaokeHighlightColor: "#09090b",
    karaokeHighlightBg: "#fbbf24",
    karaokeOffsetSec: 0,
    karaokeWords: [],
  };
}

export function getCanvasSizeForAspect(
  aspect: EditorAspectRatio,
  resolution: EditorCanvasResolution = "1080p",
): {
  width: number;
  height: number;
} {
  const shortByRes: Record<EditorCanvasResolution, number> = {
    "720p": 720,
    "1080p": 1080,
    "2k": 1440,
    "4k": 2160,
  };
  const s = shortByRes[resolution] ?? 1080;
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  if (aspect === "9:16") return { width: even(s), height: even((s * 16) / 9) };
  if (aspect === "1:1") return { width: even(s), height: even(s) };
  if (aspect === "4:5") return { width: even(s), height: even((s * 5) / 4) };
  if (aspect === "21:9") return { width: even((s * 21) / 9), height: even(s) };
  return { width: even((s * 16) / 9), height: even(s) };
}

export function detectCanvasResolution(width: number, height: number): EditorCanvasResolution {
  const shortSide = Math.min(width || 0, height || 0);
  if (shortSide >= 1900) return "4k";
  if (shortSide >= 1300) return "2k";
  if (shortSide <= 800 && shortSide > 0) return "720p";
  return "1080p";
}

export function createDefaultTracks(): EditorTrack[] {
  return [
    {
      id: "trk_overlay_1",
      name: "Overlay 1",
      type: "overlay",
      order: 0,
      locked: false,
      hidden: false,
      muted: false,
      solo: false,
      heightPx: 40,
    },
    {
      id: "trk_text_1",
      name: "Text 1",
      type: "text",
      order: 1,
      locked: false,
      hidden: false,
      muted: false,
      solo: false,
      heightPx: 40,
    },
    {
      id: "trk_image_1",
      name: "Image 1",
      type: "image",
      order: 2,
      locked: false,
      hidden: false,
      muted: false,
      solo: false,
      heightPx: 44,
    },
    {
      id: "trk_video_1",
      name: "Video 1",
      type: "video",
      order: 3,
      locked: false,
      hidden: false,
      muted: false,
      solo: false,
      heightPx: 48,
      mixer: createDefaultTrackMixer(),
    },
    {
      id: "trk_audio_1",
      name: "Audio 1",
      type: "audio",
      order: 4,
      locked: false,
      hidden: false,
      muted: false,
      solo: false,
      heightPx: 46,
      mixer: createDefaultTrackMixer(),
    },
  ];
}

export function createDefaultVideoEditorProject(name = "Proyek Video Editor"): VideoEditorProject {
  const now = Date.now();
  return {
    version: 1,
    id: `ve_${now.toString(36)}`,
    name,
    createdAt: now,
    updatedAt: now,
    canvasWidth: 1920,
    canvasHeight: 1080,
    aspectRatio: "16:9",
    fps: 30,
    backgroundColor: "#09090b",
    loopPlayback: false,
    snapEnabled: true,
    rippleEditEnabled: false,
    folders: [],
    assets: [],
    tracks: createDefaultTracks(),
    clips: [],
    markers: [],
    savedColorPresets: [],
    canvasBg: createDefaultCanvasBackground("#09090b"),
    canvasDisplay: createDefaultCanvasDisplay(),
    masterProcessing: createDefaultTrackAudioProcessing(),
    masterVolume: 1,
  };
}

export const DEFAULT_PANEL_LAYOUT: EditorPanelLayout = {
  leftWidth: 304,
  rightWidth: 332,
  timelineHeight: 292,
  leftCollapsed: false,
  rightCollapsed: false,
  timelineCollapsed: false,
};
