import type { ReverbRoomType } from "../audio/audioMath";

export type AspectRatio = "16:9" | "9:16" | "1:1";

export type VisualizerMode =
  | "radial_dust"
  | "radial"
  | "bars"
  | "mirror_horizon"
  | "wave"
  | "silk_ribbon"
  | "orbit_rings"
  | "led_matrix"
  | "pulse_sphere"
  | "prism_tunnel"
  | "kaleidoscope"
  | "frequency_dna"
  | "particles"
  | "vinyl"
  | "jedag_jedug"
  | "circular_bars"
  | "mountain_scape"
  | "aurora_curtain"
  | "heart_pulse"
  | "geometric_lattice";

export type ParticleType =
  | "none"
  | "dust"
  | "embers"
  | "snow"
  | "stars"
  | "fireflies"
  | "rain"
  | "burst"
  | "aurora_orbs"
  | "petals"
  | "bubbles"
  | "confetti"
  | "lightning"
  | "musical_notes"
  | "matrix"
  | "nebula_sparks"
  | "hearts"
  | "leaves"
  | "feathers"
  | "triangles"
  | "glitter";

export type ColorMode = "solid" | "gradient2" | "gradient3" | "rainbow";

export type BgPresetId =
  | "dusk_horizon"
  | "studio_bokeh"
  | "stage_spotlight"
  | "rainy_window"
  | "cosmic_nebula"
  | "forest_mist"
  | "moonlit_ocean"
  | "neon_city"
  | "desert_sunset"
  | "concert_crowd"
  | "dusk_gradient"
  | "midnight_aurora"
  | "obsidian_minimal"
  | "warm_amber_void"
  | "crimson_velvet"
  | "emerald_abyss"
  | "royal_indigo"
  | "rose_twilight"
  | "cyber_violet"
  | "arctic_slate"
  | "sepia_vintage"
  | "custom_image"
  | "custom_video";

export type FontOption =
  | "serif"
  | "cinzel"
  | "cormorant"
  | "fraunces"
  | "lora"
  | "merriweather"
  | "libre_baskerville"
  | "source_serif"
  | "sans"
  | "montserrat"
  | "poppins"
  | "raleway"
  | "inter"
  | "space_grotesk"
  | "syne"
  | "roboto"
  | "lato"
  | "dm_sans"
  | "ibm_plex_sans"
  | "work_sans"
  | "rubik"
  | "nunito"
  | "quicksand"
  | "comfortaa"
  | "josefin_sans"
  | "kanit"
  | "handwritten"
  | "dancing"
  | "satisfy"
  | "great_vibes"
  | "pacifico"
  | "permanent_marker"
  | "alex_brush"
  | "sacramento"
  | "yellowtail"
  | "lobster"
  | "indie_flower"
  | "shadows_into_light"
  | "display"
  | "bebas"
  | "abril"
  | "bungee"
  | "righteous"
  | "anton"
  | "archivo_black"
  | "barlow_condensed"
  | "teko"
  | "orbitron"
  | "jetbrains_mono"
  | "fira_code";

export type LogoShape = "circle" | "square" | "original";

export type LogoPlacement = "center" | "top-left" | "top-right" | "bottom-right";

export type LyricAnimation =
  | "fade"
  | "slide"
  | "slide_down"
  | "slide_left"
  | "slide_right"
  | "scroll_up"
  | "credit_roll"
  | "glow"
  | "karaoke"
  | "typewriter"
  | "blur_reveal"
  | "scale_pop"
  | "zoom_out"
  | "wave_bounce"
  | "elastic_drop"
  | "flip_in"
  | "neon_flicker"
  | "glitch"
  | "split_reveal"
  | "spotlight_sweep";

export type LyricWordMode = "highlight" | "reveal" | "bounce";

export type LyricPosition = "bottom" | "center" | "top";

export type FftSizeOption = 64 | 128 | 256 | 512 | 1024 | 2048;

export type SidebarTab = "visual" | "background" | "text" | "lyrics" | "mixer" | "audio";

export type QuickPresetId =
  | "melancholic_slow_rock"
  | "jedag_jedug_viral"
  | "neon_club"
  | "edm_festival_kick"
  | "minimalist_studio"
  | "classic_vinyl"
  | "lofi_night_rain"
  | "cyberpunk_neon"
  | "dark_trap_bass"
  | "acoustic_cafe_warm"
  | "synthwave_retro"
  | "chillhop_sunset"
  | "epic_orchestral_gold"
  | "midnight_jazz_club"
  | "phonk_drift_red"
  | "aurora_ballad_scroll"
  | "sacred_mandala_zen"
  | "bioluminescent_dna"
  | "vintage_cinema_noir";

export type ExportResolution = "720p" | "1080p" | "2k" | "4k";
export type ExportFps = 30 | 60;
export type ExportSpeedMode = "fast" | "realtime";
export type SocialBadgeLayout = "stack" | "row";

export type ThemeMode = "dark" | "light";
export type ThemeAccentId =
  | "amber"
  | "gold"
  | "orange"
  | "crimson"
  | "rose"
  | "fuchsia"
  | "purple"
  | "violet"
  | "indigo"
  | "blue"
  | "sky"
  | "cyan"
  | "teal"
  | "emerald";

export type BgBeatMotion =
  | "none"
  | "pulse"
  | "shake"
  | "drift"
  | "flash"
  | "zoom_in_kick"
  | "zoom_out_kick"
  | "sway_lr"
  | "tilt_beat"
  | "earthquake"
  | "strobe_soft"
  | "float_wave"
  | "punch_up"
  | "cinema_breathe"
  | "dynamic";

export type LogoBeatMotion =
  | "none"
  | "pulse"
  | "bounce"
  | "shake"
  | "swing"
  | "spin_kick"
  | "heartbeat"
  | "zoom_snap"
  | "wobble"
  | "float_beat"
  | "pendulum"
  | "tilt_pop"
  | "orbit_kick"
  | "slam_down"
  | "dynamic";

export interface LyricWord {
  time: number; // seconds
  text: string;
}

export interface LyricLine {
  id: string;
  time: number; // seconds
  endTime?: number; // optional explicit line end
  text: string;
  words?: LyricWord[]; // optional Enhanced LRC word-level timestamps
  /** True when pasted from plain full-song lyrics and waiting for manual timestamp selection. */
  timeUnset?: boolean;
}

export interface StudioState {
  activePreset: QuickPresetId | "custom";
  aspectRatio: AspectRatio;

  // Visual
  visualizerMode: VisualizerMode;
  particleType: ParticleType;
  colorMode: ColorMode;
  colorPrimary: string;
  colorSecondary: string;
  colorTertiary: string;
  glowIntensity: number; // 0..1
  barThickness: number; // 1..8
  mirrorBars: boolean;
  particleDensity: number; // 20..220
  particleSpeed: number; // 0.2..2.5
  particleUseThemeColor: boolean; // sync particle color with studio theme accent
  radialRadius: number; // 0.6..1.35
  visualizerOffsetX?: number; // -50..50 (%)
  visualizerOffsetY?: number; // -50..50 (%)

  // Background
  bgPreset: BgPresetId;
  bgBrightness: number; // 15..130 (%)
  bgBlur: number; // 0..20 (px)
  vignette: number; // 0..1
  filmGrain: number; // 0..0.45
  bgMotion: boolean; // subtle slow Ken Burns pan/zoom
  lightOverlayOpacity?: number; // 0..100 (%) white wash opacity in light video mode

  // Text & Branding
  songTitle: string;
  artistName: string;
  watermark: string;
  titleFont: FontOption;
  titleSize: number; // 20..88 (normalized to 1080p height)
  titleColor: string;
  titleLetterSpacing: number; // 0..0.35 (em)
  textOffsetY: number; // -35..35 (%)
  showSongMetadata: boolean;

  // Logo & Emblem
  logoPlacement: LogoPlacement;
  logoShape: LogoShape;
  logoSize: number; // 60..280 (normalized to 1080p height)
  logoGlow: boolean;
  logoGlowColor: string;
  showCenterEmblem: boolean; // keep logo & monogram emblem visible on ALL visualizer modes
  logoOffsetX?: number; // -50..50 (%)
  logoOffsetY?: number; // -50..50 (%)

  // Social Media Account Badges (Top-Left overlay on video)
  showSocialBadges: boolean;
  socialInstagram: string;
  socialTiktok: string;
  socialFacebook: string;
  socialYoutube: string;
  socialBadgeLayout: SocialBadgeLayout;
  socialBadgeSize: number; // 0.65..1.65
  socialBadgeOffsetX?: number; // -50..50 (%)
  socialBadgeOffsetY?: number; // -50..50 (%)

  // Lyrics & Per-Word Vocal Reactivity
  showLyrics: boolean;
  lyricPosition: LyricPosition;
  lyricAnimation: LyricAnimation;
  lyricFont: FontOption;
  lyricItalic: boolean;
  lyricSize: number; // 18..75 (normalized to 1080p height)
  lyricColor: string;
  karaokeHighlightColor: string;
  lyricHideBeforeVoice: boolean; // strict: hide lyrics before timestamp / voice arrival
  lyricWordSync: boolean; // enable per-word vocal-sensitive rendering
  lyricWordMode: LyricWordMode; // highlight | reveal | bounce
  lyricVocalSensitivity: number; // 0.2..2.5 (vocal band reactivity)
  lyricVocalGate: number; // 0..0.45 (minimum vocal energy to trigger/brighten word)
  lyricBackdropOpacity: number; // 0..0.85 (optional subtle plate behind lyrics)
  lyricBackdropTheme: "dark" | "light"; // dark or light plate behind lyrics
  lyricShowNextLine: boolean; // optional dimmed preview of next line (off by default)

  // Analyser & Reactivity
  fftSize: FftSizeOption;
  smoothing: number; // 0..0.96
  bassSensitivity: number; // 0.4..2.4
  trebleSensitivity: number; // 0.4..2.4
  bassPulseBackground: boolean;
  bassPulseLogo: boolean;
  bassPulseEdge: boolean;
  bassPulseStrength: number; // 0..0.12 (0.03 = 1.00 - 1.03 zoom)
  bgBeatMotion: BgBeatMotion;
  logoBeatMotion: LogoBeatMotion;
  beatMotionIntensity: number; // 0.2..2.0
  beatSensitivity: number; // 0.5..2.5 (overall visualizer beat/kick responsiveness)

  // App Theme
  themeMode: ThemeMode;
  themeAccent: ThemeAccentId;

  // Legacy 3-band fields kept in sync for backward compatibility with saved JSON
  eqLowGain: number; // -12..12 dB
  eqMidGain: number; // -12..12 dB
  eqHighGain: number; // -12..12 dB

  // Audio Mixer, 10-Band EQ & Studio FX
  mixerBypassFx: boolean;
  mixerPreGainDb: number; // -12..+12 dB
  mixerPan: number; // -1..+1 (L..R)
  mixerStereoWidth: number; // 0..1 (mono..full stereo)
  eqEnabled: boolean;
  eqBands10: [number, number, number, number, number, number, number, number, number, number];
  eqLowCutHz: number; // 20..400 Hz
  eqHighCutHz: number; // 2000..20000 Hz
  compEnabled: boolean;
  compThresholdDb: number; // -48..0 dB
  compRatio: number; // 1..20
  compAttackSec: number; // 0.001..0.25
  compReleaseSec: number; // 0.05..1.0
  reverbEnabled: boolean;
  reverbRoom: ReverbRoomType;
  reverbMix: number; // 0..0.85
  delayEnabled: boolean;
  delayTimeMs: number; // 40..1000 ms
  delayFeedback: number; // 0..0.78
  delayMix: number; // 0..0.75

  // Studio Metronome
  metroBpm: number; // 40..240
  metroTimeSig: string; // e.g. "4/4"
  metroSubdivision: 1 | 2 | 3 | 4;
  metroSound: "wood" | "digital" | "rimshot" | "hihat" | "bell";
  metroVolume: number; // 0..1
  metroSyncPlayback: boolean;
  metroCountInBars: 0 | 1 | 2;
  metroIncludeInExport: boolean;
  metroAccents: number[]; // 2=accent, 1=normal, 0=mute per beat

  // Non-destructive Audio Trimming (optional for backward compatibility)
  trimEnabled?: boolean;
  trimStart?: number; // seconds
  trimEnd?: number; // seconds (0 = full audio duration)
  trimFadeInSec?: number; // 0..5 seconds (applied on fast export)
  trimFadeOutSec?: number; // 0..5 seconds (applied on fast export)
}

export interface ExportSettings {
  resolution: ExportResolution;
  fps: ExportFps;
  speedMode?: ExportSpeedMode;
}

export interface AudioMeterLevels {
  bass: number; // 0..1
  vocal: number; // 0..1
  treble: number; // 0..1
  peakL?: number; // 0..1
  peakR?: number; // 0..1
  compReductionDb?: number; // negative dB when compressing
}
