import test from "node:test";
import assert from "node:assert/strict";
import {
  computeBassPulseScale,
  computeBgBeatTransform,
  computeCoverRect,
  computeLogoBeatTransform,
  createBeatOnsetState,
  ensureReadableTextColor,
  estimateExportSizeMb,
  extractBandEnergy,
  getColorLuminance,
  getExportAudioBitrate,
  getExportBitrate,
  getExportDimensions,
  lerpColor,
  samplePaletteColor,
  updateBeatOnsetDetector,
} from "./visualizerMath";

test("getExportDimensions returns exact pixel resolutions per aspect ratio", () => {
  assert.deepEqual(getExportDimensions("16:9", "1080p"), { width: 1920, height: 1080 });
  assert.deepEqual(getExportDimensions("9:16", "1080p"), { width: 1080, height: 1920 });
  assert.deepEqual(getExportDimensions("1:1", "720p"), { width: 720, height: 720 });
  assert.deepEqual(getExportDimensions("16:9", "2k"), { width: 2560, height: 1440 });
  assert.deepEqual(getExportDimensions("9:16", "2k"), { width: 1440, height: 2560 });
  assert.deepEqual(getExportDimensions("1:1", "2k"), { width: 1440, height: 1440 });
  assert.deepEqual(getExportDimensions("16:9", "4k"), { width: 3840, height: 2160 });
  assert.deepEqual(getExportDimensions("9:16", "4k"), { width: 2160, height: 3840 });
  assert.deepEqual(getExportDimensions("1:1", "4k"), { width: 2160, height: 2160 });
});

test("getExportBitrate scales cleanly from 720p up to 4k", () => {
  assert.equal(getExportBitrate("720p"), 4_000_000);
  assert.equal(getExportBitrate("1080p"), 8_000_000);
  assert.equal(getExportBitrate("2k"), 16_000_000);
  assert.equal(getExportBitrate("4k"), 32_000_000);
  assert.equal(getExportAudioBitrate("720p"), 128_000);
  assert.equal(getExportAudioBitrate("1080p"), 192_000);
  assert.equal(getExportAudioBitrate("2k"), 256_000);
  assert.equal(getExportAudioBitrate("4k"), 320_000);
  assert.equal(estimateExportSizeMb("1080p", 60) > 55, true);
  assert.equal(estimateExportSizeMb("4k", 60) > 220, true);
});

test("computeCoverRect crops source horizontally when wider than target", () => {
  const rect = computeCoverRect(1920, 1080, 1080, 1080);
  assert.equal(rect.sh, 1080);
  assert.equal(rect.sw, 1080);
  assert.equal(rect.sx, 420);
  assert.equal(rect.sy, 0);
});

test("extractBandEnergy computes normalized band energy with sensitivity", () => {
  const buf = new Uint8Array([255, 255, 0, 0]);
  assert.equal(extractBandEnergy(buf, 0, 0.5, 1), 1);
  assert.equal(extractBandEnergy(buf, 0.5, 1, 1), 0);
  assert.equal(extractBandEnergy(buf, 0, 0.5, 1.2), 1.2);
});

test("computeBassPulseScale enforces 1.00 - 1.03 subtle zoom range for 0.03 strength", () => {
  assert.equal(computeBassPulseScale(1, 0.03, true), 1.03);
  assert.equal(computeBassPulseScale(0, 0.03, true), 1);
  assert.equal(computeBassPulseScale(1, 0.03, false), 1);
});

test("samplePaletteColor interpolates solid, 2-color, 3-color, and rainbow", () => {
  assert.equal(samplePaletteColor(0.5, "solid", "#d97706", "#fef3c7", "#334155"), "#d97706");
  assert.equal(lerpColor("#000000", "#ffffff", 0.5), "rgb(128, 128, 128)");
  assert.equal(
    samplePaletteColor(0.5, "gradient3", "#d97706", "#fef3c7", "#334155"),
    "rgb(254, 243, 199)"
  );
  assert.match(
    samplePaletteColor(0.25, "rainbow", "#d97706", "#fef3c7", "#334155"),
    /^hsl\(\d+, 86%, 64%\)$/
  );
});

test("computeBgBeatTransform guarantees overscan on shake/drift and identity on none", () => {
  const none = computeBgBeatTransform("none", 1, 1, 1, 0.04, 1.2, 1280, 720, 2);
  assert.deepEqual(none, { scale: 1, offsetX: 0, offsetY: 0, rotationRad: 0, flashAlpha: 0 });

  const shake = computeBgBeatTransform("shake", 0.8, 0.5, 1, 0.03, 1.0, 1280, 720, 1);
  assert.equal(shake.scale >= 1.055, true);
  assert.equal(shake.offsetX > 0, true);
  assert.equal(shake.rotationRad > 0, true);

  const shakeNeg = computeBgBeatTransform("shake", 0.8, 0.5, -1, 0.03, 1.0, 1280, 720, 1);
  assert.equal(shakeNeg.offsetX < 0, true);
  assert.equal(shakeNeg.rotationRad < 0, true);

  const drift = computeBgBeatTransform("drift", 0.5, 0.7, 1, 0.03, 1.0, 1280, 720, 3);
  assert.equal(drift.scale >= 1.07, true);

  const flash = computeBgBeatTransform("flash", 1.0, 0.6, 1, 0.03, 1.0, 1280, 720, 1);
  assert.equal(flash.flashAlpha > 0.15, true);
});

test("computeLogoBeatTransform applies bounce, swing polarity, spin_kick, and identity", () => {
  const none = computeLogoBeatTransform("none", 1, 1, 1, 0.04, 1.0, 1);
  assert.deepEqual(none, { scale: 1, offsetX: 0, offsetY: 0, rotationRad: 0, flashAlpha: 0 });

  const bounce = computeLogoBeatTransform("bounce", 1, 0.5, 1, 0.03, 1.0, 1);
  assert.equal(bounce.offsetY < 0, true);
  assert.equal(bounce.scale > 1.05, true);

  const swingPos = computeLogoBeatTransform("swing", 1, 0.4, 1, 0.03, 1.0, 1);
  const swingNeg = computeLogoBeatTransform("swing", 1, 0.4, -1, 0.03, 1.0, 1);
  assert.equal(swingPos.rotationRad > 0, true);
  assert.equal(swingNeg.rotationRad, -swingPos.rotationRad);

  const spin = computeLogoBeatTransform("spin_kick", 1, 0.4, 1, 0.03, 1.0, 1);
  assert.equal(spin.rotationRad > 0.2, true);
});

test("getColorLuminance and ensureReadableTextColor preserve contrast on light and dark video", () => {
  assert.equal(getColorLuminance("#ffffff") > 0.99, true);
  assert.equal(getColorLuminance("#000000") < 0.01, true);
  assert.equal(ensureReadableTextColor("#f8fafc", true), "#0f172a");
  assert.equal(ensureReadableTextColor("#0f172a", false), "#f8fafc");
  assert.equal(ensureReadableTextColor("#d97706", true), "#d97706");
  assert.equal(ensureReadableTextColor("#d97706", false), "#d97706");
});

test("updateBeatOnsetDetector detects kicks in compressed mastered tracks and quiet ballads", () => {
  const tracker = createBeatOnsetState();
  const makeSpectrum = (subLevel: number, midLevel: number) => {
    const arr = new Uint8Array(256);
    for (let i = 0; i < 12; i += 1) arr[i] = subLevel;
    for (let i = 12; i < 90; i += 1) arr[i] = midLevel;
    return arr;
  };

  // Warm up on dense compressed song floor (high sustained bass & guitars)
  let t = 0;
  for (let f = 0; f < 25; f += 1) {
    t += 0.016;
    updateBeatOnsetDetector(tracker, makeSpectrum(165, 140), {
      isPlaying: true,
      dt: 0.016,
      elapsedSec: t,
      beatSensitivity: 1.15,
      bassSensitivity: 1.0,
    });
  }

  // Subtle kick transient (+32 above sustained 165) should still trigger via spectral flux
  t += 0.016;
  const hit = updateBeatOnsetDetector(tracker, makeSpectrum(197, 145), {
    isPlaying: true,
    dt: 0.016,
    elapsedSec: t,
    beatSensitivity: 1.15,
    bassSensitivity: 1.0,
  });
  assert.equal(hit.beatTriggered, true);
  assert.equal(tracker.beatImpulse > 0.35, true);
  assert.equal(hit.bassPulse > 0.4, true);

  // Quiet ballad tracker should detect gentle kick hits even below old 0.11 threshold
  const quiet = createBeatOnsetState();
  let qt = 0;
  for (let f = 0; f < 15; f += 1) {
    qt += 0.016;
    updateBeatOnsetDetector(quiet, makeSpectrum(12, 10), {
      isPlaying: true,
      dt: 0.016,
      elapsedSec: qt,
      beatSensitivity: 1.15,
      bassSensitivity: 1.0,
    });
  }
  qt += 0.016;
  const quietHit = updateBeatOnsetDetector(quiet, makeSpectrum(30, 12), {
    isPlaying: true,
    dt: 0.016,
    elapsedSec: qt,
    beatSensitivity: 1.15,
    bassSensitivity: 1.0,
  });
  assert.equal(quietHit.beatTriggered, true);
  assert.equal(quiet.beatImpulse > 0.3, true);

  // Paused state never triggers and decays cleanly
  const paused = updateBeatOnsetDetector(quiet, makeSpectrum(200, 180), {
    isPlaying: false,
    dt: 0.016,
    elapsedSec: qt + 0.5,
    beatSensitivity: 1.15,
    bassSensitivity: 1.0,
  });
  assert.equal(paused.beatTriggered, false);
  assert.equal(paused.snareTriggered, false);
});

test("all 15 logo beat motions and 15 background beat motions behave cleanly with safe overscan", () => {
  const logoModes = [
    "pulse",
    "bounce",
    "shake",
    "swing",
    "spin_kick",
    "heartbeat",
    "zoom_snap",
    "wobble",
    "float_beat",
    "pendulum",
    "tilt_pop",
    "orbit_kick",
    "slam_down",
    "dynamic",
  ] as const;
  for (const mode of logoModes) {
    const tr = computeLogoBeatTransform(mode, 0.72, 0.58, 1, 0.035, 1.15, 1, 1.25);
    const moved =
      Math.abs(tr.scale - 1) > 0.03 ||
      Math.abs(tr.offsetX) > 1 ||
      Math.abs(tr.offsetY) > 1 ||
      Math.abs(tr.rotationRad) > 0.03;
    assert.equal(moved, true, `Expected logo motion for mode "${mode}"`);
  }

  const bgMovingModes = [
    "shake",
    "drift",
    "sway_lr",
    "tilt_beat",
    "earthquake",
    "float_wave",
    "punch_up",
    "dynamic",
  ] as const;
  for (const mode of bgMovingModes) {
    const tr = computeBgBeatTransform(mode, 0.8, 0.6, 1, 0.03, 1.0, 1280, 720, 1.1);
    assert.equal(tr.scale >= 1.07, true, `Expected safe overscan >= 1.07 for bg mode "${mode}"`);
  }
});

test("expanded catalog counts match 20 modes, 20 animated particles, 19 presets, 20 lyric animations, and 15/15 beat motions", async () => {
  const presets = await import("../constants/presets");
  assert.equal(presets.VISUALIZER_MODES.length, 20);
  assert.equal(presets.PARTICLE_TYPES.filter((p) => p.id !== "none").length, 20);
  assert.equal(presets.QUICK_PRESETS.length, 19);
  assert.equal(presets.LYRIC_ANIMATIONS.length, 20);
  assert.equal(presets.BG_BEAT_MOTIONS.length, 15);
  assert.equal(presets.LOGO_BEAT_MOTIONS.length, 15);
  assert.equal(presets.LYRIC_ANIMATIONS.some((a) => a.id === "scroll_up"), true);
  assert.equal(presets.LYRIC_ANIMATIONS.some((a) => a.id === "credit_roll"), true);
});



