import { DEFAULT_STUDIO_STATE } from "../constants/presets";
import type {
  FontOption,
  LogoPlacement,
  LogoShape,
  SocialBadgeLayout,
  StudioState,
} from "../types/studio";

/**
 * Isolated branding bundle stored independently from Quick Presets.
 * Never touches songTitle, audio/trim, lyrics, visualizer mode, background, or mixer settings.
 */
export interface BrandingPresetConfig {
  artistName: string;
  watermark: string;
  showSongMetadata: boolean;

  titleFont: FontOption;
  titleSize: number;
  titleColor: string;
  titleLetterSpacing: number;
  textOffsetY: number;

  logoPlacement: LogoPlacement;
  logoShape: LogoShape;
  logoSize: number;
  logoGlow: boolean;
  logoGlowColor: string;
  showCenterEmblem: boolean;

  showSocialBadges: boolean;
  socialInstagram: string;
  socialTiktok: string;
  socialFacebook: string;
  socialYoutube: string;
  socialBadgeLayout: SocialBadgeLayout;
  socialBadgeSize: number;
}

const VALID_PLACEMENTS: LogoPlacement[] = ["center", "top-left", "top-right", "bottom-right"];
const VALID_SHAPES: LogoShape[] = ["circle", "square", "original"];
const VALID_LAYOUTS: SocialBadgeLayout[] = ["stack", "row"];

function finiteOr(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === "number" && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

function stringOr(val: unknown, fallback: string): string {
  return typeof val === "string" ? val : fallback;
}

function boolOr(val: unknown, fallback: boolean): boolean {
  return typeof val === "boolean" ? val : fallback;
}

export function extractBrandingConfig(state: StudioState): BrandingPresetConfig {
  return {
    artistName: state.artistName,
    watermark: state.watermark,
    showSongMetadata: state.showSongMetadata,

    titleFont: state.titleFont,
    titleSize: state.titleSize,
    titleColor: state.titleColor,
    titleLetterSpacing: state.titleLetterSpacing,
    textOffsetY: state.textOffsetY,

    logoPlacement: state.logoPlacement,
    logoShape: state.logoShape,
    logoSize: state.logoSize,
    logoGlow: state.logoGlow,
    logoGlowColor: state.logoGlowColor,
    showCenterEmblem: state.showCenterEmblem,

    showSocialBadges: state.showSocialBadges,
    socialInstagram: state.socialInstagram,
    socialTiktok: state.socialTiktok,
    socialFacebook: state.socialFacebook,
    socialYoutube: state.socialYoutube,
    socialBadgeLayout: state.socialBadgeLayout,
    socialBadgeSize: state.socialBadgeSize,
  };
}

export function sanitizeBrandingConfig(raw: unknown): BrandingPresetConfig {
  const defaults = extractBrandingConfig(DEFAULT_STUDIO_STATE);
  if (!raw || typeof raw !== "object") return defaults;
  const p = raw as Partial<BrandingPresetConfig>;

  return {
    artistName: stringOr(p.artistName, defaults.artistName),
    watermark: stringOr(p.watermark, defaults.watermark),
    showSongMetadata: boolOr(p.showSongMetadata, defaults.showSongMetadata),

    titleFont: (stringOr(p.titleFont, defaults.titleFont) as FontOption),
    titleSize: finiteOr(p.titleSize, defaults.titleSize, 20, 88),
    titleColor: stringOr(p.titleColor, defaults.titleColor),
    titleLetterSpacing: finiteOr(p.titleLetterSpacing, defaults.titleLetterSpacing, 0, 0.35),
    textOffsetY: finiteOr(p.textOffsetY, defaults.textOffsetY, -35, 35),

    logoPlacement: VALID_PLACEMENTS.includes(p.logoPlacement as LogoPlacement)
      ? (p.logoPlacement as LogoPlacement)
      : defaults.logoPlacement,
    logoShape: VALID_SHAPES.includes(p.logoShape as LogoShape)
      ? (p.logoShape as LogoShape)
      : defaults.logoShape,
    logoSize: finiteOr(p.logoSize, defaults.logoSize, 60, 280),
    logoGlow: boolOr(p.logoGlow, defaults.logoGlow),
    logoGlowColor: stringOr(p.logoGlowColor, defaults.logoGlowColor),
    showCenterEmblem: boolOr(p.showCenterEmblem, defaults.showCenterEmblem),

    showSocialBadges: boolOr(p.showSocialBadges, defaults.showSocialBadges),
    socialInstagram: stringOr(p.socialInstagram, ""),
    socialTiktok: stringOr(p.socialTiktok, ""),
    socialFacebook: stringOr(p.socialFacebook, ""),
    socialYoutube: stringOr(p.socialYoutube, ""),
    socialBadgeLayout: VALID_LAYOUTS.includes(p.socialBadgeLayout as SocialBadgeLayout)
      ? (p.socialBadgeLayout as SocialBadgeLayout)
      : defaults.socialBadgeLayout,
    socialBadgeSize: finiteOr(p.socialBadgeSize, defaults.socialBadgeSize, 0.65, 1.65),
  };
}

/**
 * Applies only branding properties onto `current`, preserving songTitle,
 * activePreset, visualizer mode, background, audio trim, lyrics, theme, and mixer.
 */
export function applyBrandingConfig(
  current: StudioState,
  rawConfig: BrandingPresetConfig,
): StudioState {
  const safe = sanitizeBrandingConfig(rawConfig);
  return {
    ...current,
    ...safe,
  };
}

export function countActiveSocialAccounts(config: BrandingPresetConfig): number {
  return [
    config.socialInstagram,
    config.socialTiktok,
    config.socialFacebook,
    config.socialYoutube,
  ].filter((v) => typeof v === "string" && v.trim().length > 0).length;
}
