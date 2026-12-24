import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_STUDIO_STATE } from "../constants/presets";
import {
  applyBrandingConfig,
  countActiveSocialAccounts,
  extractBrandingConfig,
  sanitizeBrandingConfig,
} from "./brandingPresets";

test("extractBrandingConfig captures only identity, title style, logo, and social fields", () => {
  const state = {
    ...DEFAULT_STUDIO_STATE,
    songTitle: "Lagu Rahasia",
    artistName: "Channel Keren",
    watermark: "@channelkeren",
    socialInstagram: "@channelkeren",
    socialYoutube: "ChannelKeren",
    trimEnabled: true,
    trimStart: 12,
    trimEnd: 42,
    visualizerMode: "led_matrix" as const,
  };

  const config = extractBrandingConfig(state);
  assert.equal(config.artistName, "Channel Keren");
  assert.equal(config.watermark, "@channelkeren");
  assert.equal(config.socialInstagram, "@channelkeren");
  assert.equal(countActiveSocialAccounts(config), 2);
  assert.equal("songTitle" in config, false);
  assert.equal("trimEnabled" in config, false);
  assert.equal("visualizerMode" in config, false);
});

test("applyBrandingConfig preserves songTitle, Quick Preset, trim, visualizer, and theme", () => {
  const current = {
    ...DEFAULT_STUDIO_STATE,
    activePreset: "neon_club" as const,
    songTitle: "Senja di Pantai",
    visualizerMode: "jedag_jedug" as const,
    bgPreset: "neon_city" as const,
    themeMode: "light" as const,
    trimEnabled: true,
    trimStart: 25,
    trimEnd: 55,
    eqLowGain: 4,
  };

  const branding = sanitizeBrandingConfig({
    artistName: "TY OFFICIAL",
    watermark: "TY Studio Live",
    titleColor: "#fde68a",
    logoPlacement: "top-right",
    socialTiktok: "@tyofficial",
  });

  const merged = applyBrandingConfig(current, branding);

  // Branding updated
  assert.equal(merged.artistName, "TY OFFICIAL");
  assert.equal(merged.watermark, "TY Studio Live");
  assert.equal(merged.titleColor, "#fde68a");
  assert.equal(merged.logoPlacement, "top-right");
  assert.equal(merged.socialTiktok, "@tyofficial");

  // Unrelated studio settings remain untouched
  assert.equal(merged.activePreset, "neon_club");
  assert.equal(merged.songTitle, "Senja di Pantai");
  assert.equal(merged.visualizerMode, "jedag_jedug");
  assert.equal(merged.bgPreset, "neon_city");
  assert.equal(merged.themeMode, "light");
  assert.equal(merged.trimEnabled, true);
  assert.equal(merged.trimStart, 25);
  assert.equal(merged.trimEnd, 55);
  assert.equal(merged.eqLowGain, 4);
});

test("sanitizeBrandingConfig safely clamps invalid numeric and enum values", () => {
  const safe = sanitizeBrandingConfig({
    titleSize: 999,
    logoSize: -20,
    socialBadgeSize: 50,
    logoPlacement: "invalid" as never,
    logoShape: "triangle" as never,
    socialBadgeLayout: "grid" as never,
  });

  assert.equal(safe.titleSize, 88);
  assert.equal(safe.logoSize, 60);
  assert.equal(safe.socialBadgeSize, 1.65);
  assert.equal(safe.logoPlacement, DEFAULT_STUDIO_STATE.logoPlacement);
  assert.equal(safe.logoShape, DEFAULT_STUDIO_STATE.logoShape);
  assert.equal(safe.socialBadgeLayout, DEFAULT_STUDIO_STATE.socialBadgeLayout);
});
