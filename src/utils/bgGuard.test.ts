import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveSyncedBgPreset, shouldPreserveCustomBgOnPreset } from "./bgGuard";

const PHOTO_IDS = new Set(["dusk_horizon", "studio_bokeh", "neon_city"]);
const isPhoto = (id: string) => PHOTO_IDS.has(id);

describe("bgGuard", () => {
  it("preserves local custom_image against any remote gradient preset", () => {
    assert.equal(
      resolveSyncedBgPreset({
        localPreset: "custom_image",
        remotePreset: "midnight_aurora",
        sanitizedRemotePreset: "midnight_aurora",
        defaultPreset: "dusk_gradient",
        hasLocalBgImage: true,
        hasLocalBgVideo: false,
        isHydrated: true,
        isPhotoPreset: isPhoto,
      }),
      "custom_image",
    );
  });

  it("preserves local custom_image while IndexedDB hydration is still running", () => {
    assert.equal(
      resolveSyncedBgPreset({
        localPreset: "custom_image",
        remotePreset: "dusk_gradient",
        sanitizedRemotePreset: "dusk_gradient",
        defaultPreset: "dusk_gradient",
        hasLocalBgImage: false,
        hasLocalBgVideo: false,
        isHydrated: false,
        isPhotoPreset: isPhoto,
      }),
      "custom_image",
    );
  });

  it("does not clobber local photo preset with remote default dusk_gradient", () => {
    assert.equal(
      resolveSyncedBgPreset({
        localPreset: "studio_bokeh",
        remotePreset: "dusk_gradient",
        sanitizedRemotePreset: "dusk_gradient",
        defaultPreset: "dusk_gradient",
        hasLocalBgImage: false,
        hasLocalBgVideo: false,
        isHydrated: true,
        isPhotoPreset: isPhoto,
      }),
      "studio_bokeh",
    );
  });

  it("keeps current local background if remote references custom media unavailable locally", () => {
    assert.equal(
      resolveSyncedBgPreset({
        localPreset: "neon_city",
        remotePreset: "custom_image",
        sanitizedRemotePreset: "dusk_gradient",
        defaultPreset: "dusk_gradient",
        hasLocalBgImage: false,
        hasLocalBgVideo: false,
        isHydrated: true,
        isPhotoPreset: isPhoto,
      }),
      "neon_city",
    );
  });

  it("allows explicit remote background changes when local is not custom media", () => {
    assert.equal(
      resolveSyncedBgPreset({
        localPreset: "studio_bokeh",
        remotePreset: "midnight_aurora",
        sanitizedRemotePreset: "midnight_aurora",
        defaultPreset: "dusk_gradient",
        hasLocalBgImage: false,
        hasLocalBgVideo: false,
        isHydrated: true,
        isPhotoPreset: isPhoto,
      }),
      "midnight_aurora",
    );
  });

  it("preserves custom background during Quick Preset switching", () => {
    assert.equal(
      shouldPreserveCustomBgOnPreset({
        currentPreset: "custom_image",
        hasLocalBgImage: true,
        hasLocalBgVideo: false,
      }),
      true,
    );
    assert.equal(
      shouldPreserveCustomBgOnPreset({
        currentPreset: "dusk_gradient",
        hasLocalBgImage: true,
        hasLocalBgVideo: false,
      }),
      false,
    );
  });
});
