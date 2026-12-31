import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createDefaultColorGrading,
  createDefaultImageStyle,
  createDefaultTransform,
} from "../types/videoEditor.ts";
import {
  deleteKeyframe,
  evaluateCubicBezier,
  evaluateKenBurnsTransform,
  evaluateKeyframeProperty,
  moveKeyframe,
  pasteKeyframesAtTime,
  upsertKeyframe,
} from "./keyframeEngine.ts";
import {
  applyColorGradingToBuffer,
  BUILTIN_COLOR_PRESETS,
  createPresetFromColorGrade,
  evaluateToneCurve,
  parseCubeLut,
  sampleCubeLut,
} from "./colorGradingEngine.ts";
import {
  buildAutoKaraokeWords,
  evaluateTextAnimation,
  FONT_FAMILY_OPTIONS,
  PHASE2_TRANSITION_LIBRARY,
  PHASE2_VIDEO_EFFECT_LIBRARY,
  resolveActiveKaraokeWordIndex,
  TEXT_TEMPLATES,
} from "./videoEditorPhase2.ts";
import { VIDEO_EDITOR_PARTICLE_PRESETS } from "./videoEditorParticles.ts";
import {
  buildProjectFromVideoTemplate,
  VIDEO_EDITOR_TEMPLATES,
} from "./videoEditorTemplates.ts";
import { createDefaultVideoEditorProject } from "../types/videoEditor.ts";

describe("Phase 2 — Keyframe Engine (Module 7)", () => {
  it("interpolates linear, ease, and cubic bezier curves accurately", () => {
    let kfs = upsertKeyframe([], { property: "opacity", timeSec: 0, value: 0, easing: "linear" });
    kfs = upsertKeyframe(kfs, { property: "opacity", timeSec: 2, value: 1, easing: "linear" });
    assert.equal(evaluateKeyframeProperty(kfs, "opacity", 0, 1), 0);
    assert.ok(Math.abs(evaluateKeyframeProperty(kfs, "opacity", 1, 0) - 0.5) < 0.001);
    assert.equal(evaluateKeyframeProperty(kfs, "opacity", 2, 0), 1);

    const b = evaluateCubicBezier(0.5, 0.25, 0.1, 0.25, 1);
    assert.ok(b > 0.7 && b < 0.9, `expected fast ease-out bezier > 0.7, got ${b}`);
  });

  it("supports move, delete, and copy/paste of keyframes", () => {
    let kfs = upsertKeyframe([], { property: "scaleX", timeSec: 0, value: 1, easing: "ease_in_out" });
    kfs = upsertKeyframe(kfs, { property: "scaleX", timeSec: 1, value: 1.5, easing: "linear" });
    const moved = moveKeyframe(kfs, kfs[1].id, 2.5, 5);
    assert.equal(moved[1].timeSec, 2.5);

    const pasted = pasteKeyframesAtTime(moved, [moved[0], moved[1]], 3, 10);
    assert.equal(pasted.length, 4);

    const removed = deleteKeyframe(moved, moved[0].id);
    assert.equal(removed.length, 1);
  });

  it("evaluates Ken Burns animation smoothly across clip duration", () => {
    const base = createDefaultTransform("contain");
    const imgStyle = {
      ...createDefaultImageStyle(),
      kenBurnsEnabled: true,
      kenBurnsStartScale: 1,
      kenBurnsEndScale: 1.2,
      kenBurnsStartX: 0,
      kenBurnsEndX: 40,
    };
    const start = evaluateKenBurnsTransform(base, imgStyle, 0, 4);
    const mid = evaluateKenBurnsTransform(base, imgStyle, 2, 4);
    const end = evaluateKenBurnsTransform(base, imgStyle, 4, 4);
    assert.equal(start.scaleX, 1);
    assert.ok(mid.scaleX > 1.09 && mid.scaleX < 1.11);
    assert.ok(Math.abs(end.scaleX - 1.2) < 0.001);
    assert.ok(Math.abs(end.positionX - 40) < 0.001);
  });
});

describe("Phase 2 — Color Correction & Grading (Module 8)", () => {
  it("parses and samples a 2x2x2 .cube 3D LUT correctly", () => {
    const cube = [
      'TITLE "Identity Test"',
      "LUT_3D_SIZE 2",
      "0 0 0",
      "1 0 0",
      "0 1 0",
      "1 1 0",
      "0 0 1",
      "1 0 1",
      "0 1 1",
      "1 1 1",
    ].join("\n");
    const parsed = parseCubeLut(cube);
    assert.ok(parsed);
    assert.equal(parsed.lutSize, 2);
    assert.equal(parsed.lutName, "Identity Test");
    const sample = sampleCubeLut(0.5, 0.25, 0.75, parsed.lutSize, parsed.lutData);
    assert.ok(Math.abs(sample[0] - 0.5) < 0.001);
    assert.ok(Math.abs(sample[1] - 0.25) < 0.001);
    assert.ok(Math.abs(sample[2] - 0.75) < 0.001);
  });

  it("modifies RGBA buffer pixels non-destructively and builds presets", () => {
    const buf = new Uint8ClampedArray([100, 120, 140, 255, 50, 60, 70, 255]);
    const grade = {
      ...createDefaultColorGrading(),
      enabled: true,
      exposure: 0.5,
      temperature: 25,
      saturation: 20,
      contrast: 15,
    };
    applyColorGradingToBuffer(buf, 2, 1, grade);
    assert.ok(buf[0] > 100, "exposure + warm temp should boost red channel");
    assert.equal(buf[3], 255, "alpha preserved");

    assert.ok(evaluateToneCurve(0.5, [0, 0.4, 0]) > 0.5);
    assert.ok(BUILTIN_COLOR_PRESETS.length >= 4);
    const saved = createPresetFromColorGrade("Warm Studio", grade);
    assert.equal(saved.name, "Warm Studio");
    assert.equal(saved.settings.enabled, true);
  });
});

describe("Phase 2 — Catalogs, Templates & Karaoke (Modules 6, 9, 10)", () => {
  it("provides 50 fonts, 35 video effects, 35 transitions, 40 particles, and 25 templates", () => {
    assert.equal(FONT_FAMILY_OPTIONS.length, 50);
    assert.equal(PHASE2_VIDEO_EFFECT_LIBRARY.length, 35);
    assert.equal(PHASE2_TRANSITION_LIBRARY.length, 36); // "none" cut + 35 real transitions
    assert.equal(VIDEO_EDITOR_PARTICLE_PRESETS.length, 40);
    assert.equal(VIDEO_EDITOR_TEMPLATES.length, 25);
    assert.ok(TEXT_TEMPLATES.length >= 5);

    const newsTemplates = VIDEO_EDITOR_TEMPLATES.filter((t) => t.category === "Berita");
    assert.ok(newsTemplates.length >= 2, "must include news templates");
    const baseProj = createDefaultVideoEditorProject("Test");
    const built = buildProjectFromVideoTemplate(baseProj, newsTemplates[0]);
    assert.ok(built.clips.length >= 4, "news template must create multi-layer clips");
    assert.ok(
      built.clips.some((c) => (c.textStyle?.tickerSpeed ?? 0) > 0),
      "breaking news template must include running ticker clip",
    );
    assert.ok(
      built.clips.some((c) => Boolean(c.particle)),
      "breaking news template must include particle overlay",
    );
  });

  it("builds manual karaoke timings and resolves active word with timing offset", () => {
    const words = buildAutoKaraokeWords("create music tell stories", 4);
    assert.equal(words.length, 4);
    assert.equal(resolveActiveKaraokeWordIndex(words, 0.5, 0), 0);
    assert.equal(resolveActiveKaraokeWordIndex(words, 1.5, 0), 1);
    assert.equal(resolveActiveKaraokeWordIndex(words, 1.5, 1.0), 0);

    const anim = evaluateTextAnimation("typewriter", 0.35, 0.7);
    assert.ok(Math.abs(anim.visibleCharsRatio - 0.5) < 0.001);
    const pop = evaluateTextAnimation("pop_in", 0.2, 0.7);
    assert.ok(pop.scaleMul > 0);
  });
});
