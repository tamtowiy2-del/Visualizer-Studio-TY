import { DEFAULT_STUDIO_STATE } from "../constants/presets";
import type { SidebarTab, StudioState } from "../types/studio";

export const TAB_RESET_LABELS: Record<SidebarTab, string> = {
  visual: "Visual",
  background: "Background",
  text: "Teks & Logo",
  lyrics: "Lirik",
  mixer: "Mixer",
  audio: "Reaksi",
};

export const RESET_KEYS_BY_TAB: Record<SidebarTab, ReadonlyArray<keyof StudioState>> = {
  visual: [
    "activePreset",
    "visualizerMode",
    "particleType",
    "colorMode",
    "colorPrimary",
    "colorSecondary",
    "colorTertiary",
    "glowIntensity",
    "barThickness",
    "mirrorBars",
    "particleDensity",
    "particleSpeed",
    "particleUseThemeColor",
    "radialRadius",
    "visualizerOffsetX",
    "visualizerOffsetY",
  ],
  background: [
    "bgPreset",
    "bgBrightness",
    "bgBlur",
    "vignette",
    "filmGrain",
    "bgMotion",
    "lightOverlayOpacity",
  ],
  text: [
    "songTitle",
    "artistName",
    "watermark",
    "titleFont",
    "titleSize",
    "titleColor",
    "titleLetterSpacing",
    "textOffsetY",
    "showSongMetadata",
    "logoPlacement",
    "logoShape",
    "logoSize",
    "logoGlow",
    "logoGlowColor",
    "showCenterEmblem",
    "logoOffsetX",
    "logoOffsetY",
    "showSocialBadges",
    "socialInstagram",
    "socialTiktok",
    "socialFacebook",
    "socialYoutube",
    "socialBadgeLayout",
    "socialBadgeSize",
    "socialBadgeOffsetX",
    "socialBadgeOffsetY",
  ],
  lyrics: [
    "showLyrics",
    "lyricPosition",
    "lyricAnimation",
    "lyricFont",
    "lyricItalic",
    "lyricSize",
    "lyricColor",
    "karaokeHighlightColor",
    "lyricHideBeforeVoice",
    "lyricWordSync",
    "lyricWordMode",
    "lyricVocalSensitivity",
    "lyricVocalGate",
    "lyricBackdropOpacity",
    "lyricBackdropTheme",
    "lyricShowNextLine",
  ],
  mixer: [
    "mixerBypassFx",
    "mixerPreGainDb",
    "mixerPan",
    "mixerStereoWidth",
    "eqEnabled",
    "eqBands10",
    "eqLowCutHz",
    "eqHighCutHz",
    "compEnabled",
    "compThresholdDb",
    "compRatio",
    "compAttackSec",
    "compReleaseSec",
    "reverbEnabled",
    "reverbRoom",
    "reverbMix",
    "delayEnabled",
    "delayTimeMs",
    "delayFeedback",
    "delayMix",
    "metroBpm",
    "metroTimeSig",
    "metroSubdivision",
    "metroSound",
    "metroVolume",
    "metroSyncPlayback",
    "metroCountInBars",
    "metroIncludeInExport",
    "metroAccents",
    "eqLowGain",
    "eqMidGain",
    "eqHighGain",
  ],
  audio: [
    "fftSize",
    "smoothing",
    "bassSensitivity",
    "trebleSensitivity",
    "bassPulseBackground",
    "bassPulseLogo",
    "bassPulseEdge",
    "bassPulseStrength",
    "bgBeatMotion",
    "logoBeatMotion",
    "beatMotionIntensity",
    "beatSensitivity",
  ],
};

/**
 * Returns a new StudioState where ONLY the settings belonging to the given tab
 * are restored to DEFAULT_STUDIO_STATE. All other tabs, trim ranges, aspectRatio,
 * and theme settings remain untouched.
 */
export function resetTabState(
  current: StudioState,
  tab: SidebarTab,
  defaults: StudioState = DEFAULT_STUDIO_STATE
): StudioState {
  const keys = RESET_KEYS_BY_TAB[tab];
  const next: StudioState = { ...current };
  for (const key of keys) {
    const val = defaults[key];
    // Clone array fields so subsequent edits never mutate DEFAULT_STUDIO_STATE
    (next as unknown as Record<string, unknown>)[key] = Array.isArray(val) ? [...val] : val;
  }
  return next;
}
