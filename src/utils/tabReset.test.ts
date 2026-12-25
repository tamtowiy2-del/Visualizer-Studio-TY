import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_STUDIO_STATE } from "../constants/presets";
import type { SidebarTab, StudioState } from "../types/studio";
import { RESET_KEYS_BY_TAB, TAB_RESET_LABELS, resetTabState } from "./tabReset";

function createModifiedState(): StudioState {
  return {
    ...DEFAULT_STUDIO_STATE,
    aspectRatio: "9:16",
    activePreset: "neon_club",
    visualizerMode: "kaleidoscope",
    visualizerOffsetX: 15,
    visualizerOffsetY: -10,
    colorPrimary: "#ff0055",
    bgPreset: "cosmic_nebula",
    bgBlur: 12,
    lightOverlayOpacity: 0,
    songTitle: "Lagu Uji",
    artistName: "ARTIS KUSTOM",
    logoOffsetX: -20,
    logoOffsetY: 12,
    socialInstagram: "@artis",
    socialBadgeOffsetX: 25,
    socialBadgeOffsetY: 8,
    lyricAnimation: "scroll_up",
    lyricSize: 48,
    reverbEnabled: true,
    reverbRoom: "ethereal",
    eqBands10: [4, 3, 2, 1, 0, -1, -2, 1, 3, 5],
    metroBpm: 148,
    bgBeatMotion: "earthquake",
    logoBeatMotion: "heartbeat",
    beatSensitivity: 2.1,
    trimEnabled: true,
    trimStart: 12,
    trimEnd: 42,
    themeMode: "light",
  };
}

describe("tabReset", () => {
  it("resets only visual settings without affecting other tabs or trim", () => {
    const modified = createModifiedState();
    const result = resetTabState(modified, "visual");

    assert.equal(result.visualizerMode, DEFAULT_STUDIO_STATE.visualizerMode);
    assert.equal(result.colorPrimary, DEFAULT_STUDIO_STATE.colorPrimary);
    assert.equal(result.activePreset, DEFAULT_STUDIO_STATE.activePreset);

    // Other tabs untouched
    assert.equal(result.bgPreset, "cosmic_nebula");
    assert.equal(result.songTitle, "Lagu Uji");
    assert.equal(result.artistName, "ARTIS KUSTOM");
    assert.equal(result.lyricAnimation, "scroll_up");
    assert.equal(result.reverbRoom, "ethereal");
    assert.equal(result.bgBeatMotion, "earthquake");
    assert.equal(result.trimEnabled, true);
    assert.equal(result.trimStart, 12);
    assert.equal(result.aspectRatio, "9:16");
    assert.equal(result.themeMode, "light");
  });

  it("resets only mixer settings and clones arrays cleanly", () => {
    const modified = createModifiedState();
    const result = resetTabState(modified, "mixer");

    assert.equal(result.reverbEnabled, DEFAULT_STUDIO_STATE.reverbEnabled);
    assert.equal(result.reverbRoom, DEFAULT_STUDIO_STATE.reverbRoom);
    assert.equal(result.metroBpm, DEFAULT_STUDIO_STATE.metroBpm);
    assert.deepEqual(result.eqBands10, DEFAULT_STUDIO_STATE.eqBands10);
    assert.notEqual(result.eqBands10, DEFAULT_STUDIO_STATE.eqBands10);
    assert.notEqual(result.metroAccents, DEFAULT_STUDIO_STATE.metroAccents);

    // Other tabs untouched
    assert.equal(result.visualizerMode, "kaleidoscope");
    assert.equal(result.bgPreset, "cosmic_nebula");
    assert.equal(result.songTitle, "Lagu Uji");
    assert.equal(result.lyricSize, 48);
    assert.equal(result.logoBeatMotion, "heartbeat");
  });

  it("resets every tab independently with non-empty label & key set", () => {
    const tabs: SidebarTab[] = ["visual", "background", "text", "lyrics", "mixer", "audio"];
    const modified = createModifiedState();

    for (const tab of tabs) {
      assert.ok(TAB_RESET_LABELS[tab].length > 0);
      assert.ok(RESET_KEYS_BY_TAB[tab].length > 0);
      const next = resetTabState(modified, tab);
      for (const key of RESET_KEYS_BY_TAB[tab]) {
        assert.deepEqual(next[key], DEFAULT_STUDIO_STATE[key]);
      }
      // Trim & theme should never be wiped by any tab reset
      assert.equal(next.trimEnabled, true);
      assert.equal(next.trimEnd, 42);
      assert.equal(next.themeMode, "light");
    }
  });
});
