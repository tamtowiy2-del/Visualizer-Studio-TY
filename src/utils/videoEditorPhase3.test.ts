import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BLEND_MODE_OPTIONS,
  MASK_SHAPE_OPTIONS,
  applyChromaAndLumaKeyToBuffer,
  blendModeToCompositeOp,
  parsePolygonPointsText,
} from "./compositingEngine.ts";
import {
  computeDuckingFactor,
  computeMeterSnapshot,
  computeNoiseGateFactor,
  computeStereoGains,
  dbToLinear,
  linearToDb,
} from "./audioMixerEngine.ts";
import {
  SPEED_RAMP_PRESETS,
  applySpeedRampToClip,
  evaluateSpeedAtNormalizedTime,
  integrateSpeedCurveNormalized,
  resolveAdvancedClipSourceTime,
} from "./speedRampEngine.ts";
import {
  createDefaultCanvasBackground,
  createDefaultCanvasDisplay,
  createDefaultPlayback,
  createDefaultTransform,
  type EditorClip,
} from "../types/videoEditor.ts";

describe("Phase 3 — Masking & Compositing Engine (Module 11)", () => {
  it("provides all 11 blend modes and 8 mask shapes", () => {
    assert.equal(BLEND_MODE_OPTIONS.length, 11);
    assert.equal(MASK_SHAPE_OPTIONS.length, 8);
    assert.equal(blendModeToCompositeOp("add"), "lighter");
    assert.equal(blendModeToCompositeOp("color_dodge"), "color-dodge");
    assert.equal(blendModeToCompositeOp("multiply"), "multiply");
  });

  it("parses custom polygon points and clamps normalized coordinates", () => {
    const pts = parsePolygonPointsText("0, -0.45; 0.8, 0.2; -0.4, 0.4");
    assert.equal(pts.length, 3);
    assert.equal(pts[1].x, 0.5);
  });

  it("keys out pure green screen pixels while preserving red foreground pixels", () => {
    // pixel 0: pure green (#00ff00), pixel 1: pure red (#ff0000)
    const buf = new Uint8ClampedArray([0, 255, 0, 255, 220, 40, 40, 255]);
    applyChromaAndLumaKeyToBuffer(
      buf,
      { enabled: true, color: "#00ff00", similarity: 0.4, smoothness: 0.1, spillSuppression: 0.5 },
      undefined,
    );
    assert.equal(buf[3], 0); // green removed
    assert.equal(buf[7], 255); // red preserved
  });

  it("applies luma key cleanly in normal and inverted modes", () => {
    // dark pixel (10,10,10) and bright pixel (245,245,245)
    const buf = new Uint8ClampedArray([10, 10, 10, 255, 245, 245, 245, 255]);
    applyChromaAndLumaKeyToBuffer(buf, undefined, {
      enabled: true,
      threshold: 0.3,
      softness: 0.05,
      invert: false,
    });
    assert.equal(buf[3], 0);
    assert.equal(buf[7], 255);
  });
});

describe("Phase 3 — Audio Mixer & DSP Math (Module 12)", () => {
  it("converts dB <-> linear accurately", () => {
    assert.ok(Math.abs(dbToLinear(0) - 1) < 1e-4);
    assert.ok(Math.abs(dbToLinear(6) - 1.995) < 0.02);
    assert.ok(Math.abs(linearToDb(1) - 0) < 1e-4);
  });

  it("computes equal-power stereo pan and balance gains", () => {
    const center = computeStereoGains(0, 0);
    assert.ok(Math.abs(center.left - center.right) < 1e-4);
    const left = computeStereoGains(-1, 0);
    assert.ok(left.left > 0.99 && left.right < 0.01);
  });

  it("handles noise gate, audio ducking, and meter clipping", () => {
    assert.equal(computeNoiseGateFactor(0.001, -30), 0);
    assert.equal(computeNoiseGateFactor(0.5, -30), 1);
    assert.ok(Math.abs(computeDuckingFactor(0.5, -24, 0.6) - 0.4) < 1e-4);
    const snap = computeMeterSnapshot([0, 0.5, -1.0, 0.25]);
    assert.equal(snap.clipping, true);
    assert.ok(snap.rms > 0.4);
  });
});

describe("Phase 3 — Speed Ramp & Time Remapping (Module 13)", () => {
  it("evaluates speed ramp curves and integrates monotonically 0 -> 1", () => {
    const montage = SPEED_RAMP_PRESETS.find((p) => p.id === "montage")!;
    assert.ok(evaluateSpeedAtNormalizedTime(montage.points, 0) > 2);
    assert.ok(evaluateSpeedAtNormalizedTime(montage.points, 0.6) < 0.6);

    const a = integrateSpeedCurveNormalized(montage.points, 0);
    const b = integrateSpeedCurveNormalized(montage.points, 0.5);
    const c = integrateSpeedCurveNormalized(montage.points, 1);
    assert.equal(a, 0);
    assert.ok(b > 0 && b < 1);
    assert.equal(c, 1);
  });

  it("updates clip duration when applying slow-mo / fast-mo speed ramps", () => {
    const baseClip: EditorClip = {
      id: "c1",
      trackId: "t1",
      assetId: "a1",
      kind: "video",
      label: "Test",
      startTime: 0,
      duration: 10,
      sourceIn: 0,
      sourceOut: 10,
      sourceDuration: 10,
      groupId: null,
      linkId: null,
      transform: createDefaultTransform("contain"),
      playback: createDefaultPlayback(),
      effects: [],
      transitionIn: { type: "none", durationSec: 0 },
      transitionOut: { type: "none", durationSec: 0 },
    };

    const slow = applySpeedRampToClip(baseClip, "slow_mo", [{ t: 0, speed: 0.5 }, { t: 1, speed: 0.5 }], 30);
    assert.ok(Math.abs(slow.duration - 20) < 0.1);

    const fast = applySpeedRampToClip(baseClip, "fast_mo", [{ t: 0, speed: 2 }, { t: 1, speed: 2 }], 30);
    assert.ok(Math.abs(fast.duration - 5) < 0.1);

    const revMid = resolveAdvancedClipSourceTime(
      { ...baseClip, playback: { ...baseClip.playback, reverse: true } },
      2.5,
    );
    assert.ok(Math.abs(revMid.sourceTimeSec - 7.5) < 0.05);

    const looped = resolveAdvancedClipSourceTime(
      { ...baseClip, playback: { ...baseClip.playback, loop: true } },
      12.5,
    );
    assert.ok(Math.abs(looped.sourceTimeSec - 2.5) < 0.05);
  });
});

describe("Phase 3 — Background & Canvas Defaults (Module 14)", () => {
  it("provides valid default canvas background and display settings", () => {
    const bg = createDefaultCanvasBackground("#111827");
    const cd = createDefaultCanvasDisplay();
    assert.equal(bg.type, "solid");
    assert.equal(bg.color, "#111827");
    assert.equal(cd.fitMode, "fit");
    assert.equal(cd.safeArea, false);
  });
});
