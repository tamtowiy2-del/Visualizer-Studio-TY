import type {
  CanvasBackgroundSettings,
  ClipEffect,
  ClipTextStyle,
  ClipTransform,
  ClipTransition,
  ColorGradingSettings,
  EditorAspectRatio,
  EditorCanvasResolution,
  EditorTrackType,
  Keyframe,
  ParticleClipSettings,
  TrackAudioProcessing,
} from "./videoEditor.ts";

export type TemplateTrackRole =
  | "main_video"
  | "secondary_video"
  | "image"
  | "overlay"
  | "text"
  | "effects"
  | "music"
  | "voice"
  | "sfx";

export type TemplatePlaceholderGroup = "video" | "image" | "audio" | "text";

export type TemplatePlaceholderRole =
  // Video
  | "main_video"
  | "secondary_video"
  | "b_roll"
  | "background_video"
  | "overlay_video"
  // Image
  | "main_image"
  | "photo_1"
  | "photo_2"
  | "photo_3"
  | "background_image"
  | "product_image"
  | "album_artwork"
  | "logo"
  // Audio
  | "background_music"
  | "voice_recording"
  | "sound_effect"
  // Text
  | "main_title"
  | "subtitle"
  | "description"
  | "artist_name"
  | "song_title"
  | "brand_name"
  | "date"
  | "location"
  | "cta";

export type TemplateKeyframePresetId =
  | "slow_zoom_in"
  | "slow_zoom_out"
  | "pan_left"
  | "pan_right"
  | "pan_up"
  | "pan_down"
  | "bounce"
  | "shake"
  | "rotation"
  | "fade_in"
  | "fade_out"
  | "dynamic_zoom"
  | "slide_in"
  | "slide_out";

export type TemplateAspectRatio = Exclude<EditorAspectRatio, "custom">;

export interface TemplateTrackConfig {
  id: string;
  name: string;
  role: TemplateTrackRole;
  type: EditorTrackType;
  order: number;
  locked?: boolean;
  hidden?: boolean;
  muted?: boolean;
  solo?: boolean;
  heightPx?: number;
  volume?: number;
  processing?: Partial<TrackAudioProcessing>;
}

export interface TemplatePlaceholderSpec {
  id: string;
  role: TemplatePlaceholderRole;
  group: TemplatePlaceholderGroup;
  label: string;
  description: string;
  required: boolean;
  acceptedMimeTypes: string[];
  defaultDurationSec: number;
  defaultText?: string;
  accessMode?: "editable" | "replaceable" | "locked" | "hidden";
}

export interface TemplateClipConfig {
  id: string;
  trackId: string;
  placeholderId?: string;
  label: string;
  kind: EditorTrackType;
  startTime: number;
  durationSec: number;
  posXNorm?: number; // -0.5..0.5 canvas width fraction
  posYNorm?: number; // -0.5..0.5 canvas height fraction
  fontSizeScale?: number; // fraction of min(width, height)
  transform?: Partial<ClipTransform>;
  textStyle?: Partial<ClipTextStyle>;
  effects?: Array<Omit<ClipEffect, "id"> & { id?: string }>;
  transitionIn?: ClipTransition & { startTime?: number; endTime?: number };
  transitionOut?: ClipTransition & { startTime?: number; endTime?: number };
  keyframes?: Array<Omit<Keyframe, "id"> & { id?: string }>;
  keyframePreset?: TemplateKeyframePresetId;
  particle?: ParticleClipSettings;
  volume?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  audioSyncOffsetSec?: number;
  colorTag?: string;
  accessMode?: "editable" | "replaceable" | "locked" | "hidden";
}

export interface TemplateBeatMarkerConfig {
  timeSec: number;
  label: string;
  color?: string;
}

export interface TemplateAudioConfig {
  defaultMusicVolume: number;
  duckingEnabled: boolean;
  visualizerCue: boolean;
  beatMarkers: TemplateBeatMarkerConfig[];
}

export interface TemplateEngineConfig {
  id: string;
  version: string;
  name: string;
  category: string;
  description: string;
  supportedAspectRatios: TemplateAspectRatio[];
  defaultAspectRatio: TemplateAspectRatio;
  resolution: EditorCanvasResolution;
  fps: number;
  defaultDurationSec: number;
  requiredMedia: TemplatePlaceholderSpec[];
  optionalMedia: TemplatePlaceholderSpec[];
  placeholders: TemplatePlaceholderSpec[];
  canvasBg: Partial<CanvasBackgroundSettings>;
  colorConfig?: Partial<ColorGradingSettings>;
  audioConfig: TemplateAudioConfig;
  tracks: TemplateTrackConfig[];
  clips: TemplateClipConfig[];
  sourceLibraryTemplateId?: string;
  sourceEditorTemplateId?: string;
}

export interface TemplateValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface TemplateCompatibilityReport {
  compatible: boolean;
  hasExistingWork: boolean;
  existingClipCount: number;
  existingAssetCount: number;
  existingAudioCount: number;
  aspectMatches: boolean;
  projectAspectRatio: EditorAspectRatio;
  templateAspectRatio: TemplateAspectRatio;
  warnings: string[];
}

export type TemplateApplyMode = "create_new" | "apply_current";

export interface TemplateApplyOptions {
  mode: TemplateApplyMode;
  targetAspectRatio?: TemplateAspectRatio;
  targetResolution?: EditorCanvasResolution;
  preserveExistingAudio?: boolean;
  customProjectName?: string;
}

export interface TemplateClipPlaceholderMeta {
  placeholderId: string;
  role: TemplatePlaceholderRole;
  group: TemplatePlaceholderGroup;
  label: string;
  required: boolean;
  filled: boolean;
  accessMode?: "editable" | "replaceable" | "locked" | "hidden";
}

export interface AppliedTemplateMeta {
  templateId: string;
  version: string;
  name: string;
  category: string;
  appliedAt: number;
  defaultAspectRatio: TemplateAspectRatio;
  supportedAspectRatios: TemplateAspectRatio[];
  placeholders: TemplatePlaceholderSpec[];
  visualizerCue: boolean;
}
