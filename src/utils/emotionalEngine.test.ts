import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildColorFilterCss,
  computeEmotionalFadeGain,
  computeEmotionalRenderSignature,
  computeSceneTimeline,
  computeTextAnimationTransform,
  createDefaultEmotionalProject,
  findActiveSceneAtTime,
  getEmotionalProjectDuration,
  resolveEmotionalAudioWindow,
} from "./emotionalEngine";

describe("emotionalEngine", () => {
  it("computes contiguous scene timelines accurately", () => {
    const proj = createDefaultEmotionalProject("Senja", "TY MUSIC STUDIO", "senja.mp3", 120);
    const { segments, totalDurationSec } = computeSceneTimeline(proj.story.scenes);

    assert.equal(segments.length, 3);
    assert.equal(segments[0].startSec, 0);
    assert.equal(segments[0].endSec, 5);
    assert.equal(segments[1].startSec, 5);
    assert.equal(segments[1].endSec, 10);
    assert.equal(segments[2].startSec, 10);
    assert.equal(segments[2].endSec, 15);
    assert.equal(totalDurationSec, 15);
  });

  it("finds active scene, previous scene, and transition progress", () => {
    const proj = createDefaultEmotionalProject("Senja");
    const { segments } = computeSceneTimeline(proj.story.scenes);

    const atStart = findActiveSceneAtTime(segments, 0.2);
    assert.ok(atStart);
    assert.equal(atStart.current.index, 0);
    assert.equal(atStart.previous, null);
    assert.equal(atStart.isInTransition, true);

    const midScene2 = findActiveSceneAtTime(segments, 7.5);
    assert.ok(midScene2);
    assert.equal(midScene2.current.index, 1);
    assert.equal(midScene2.previous?.index, 0);
    assert.equal(midScene2.isInTransition, false);
    assert.ok(Math.abs(midScene2.localProgress - 0.5) < 0.001);

    const clampedEnd = findActiveSceneAtTime(segments, 999);
    assert.ok(clampedEnd);
    assert.equal(clampedEnd.current.index, 2);
  });

  it("handles text animation timing bounds and typewriter progression", () => {
    const before = computeTextAnimationTransform("fade", 0.1, 1, 5);
    assert.equal(before.visible, false);
    assert.equal(before.opacity, 0);

    const insideType = computeTextAnimationTransform("typewriter", 2.0, 1, 5);
    assert.equal(insideType.visible, true);
    assert.ok(insideType.revealedRatio > 0 && insideType.revealedRatio < 1);

    const after = computeTextAnimationTransform("slide_up", 6.0, 1, 5);
    assert.equal(after.visible, false);
  });

  it("clamps audio clip windows and fade envelopes safely", () => {
    const win = resolveEmotionalAudioWindow(180, 30, 45, 15);
    assert.equal(win.startSec, 30);
    assert.equal(win.endSec, 45);
    assert.equal(win.clipDurationSec, 15);
    assert.equal(win.willLoopVisualOrClampAudio, false);

    assert.equal(computeEmotionalFadeGain(0, 10, 2, 2), 0);
    assert.equal(computeEmotionalFadeGain(1, 10, 2, 2), 0.5);
    assert.equal(computeEmotionalFadeGain(5, 10, 2, 2), 1);
    assert.equal(computeEmotionalFadeGain(9, 10, 2, 2), 0.5);
    assert.equal(computeEmotionalFadeGain(10, 10, 2, 2), 0);
  });

  it("produces deterministic render signatures that change when edits happen", () => {
    const proj = createDefaultEmotionalProject("Lagu A", "TY", "a.mp3", 60);
    const sig1 = computeEmotionalRenderSignature(proj, "a.mp3:100");
    const sig2 = computeEmotionalRenderSignature(proj, "a.mp3:100");
    assert.equal(sig1, sig2);

    const modified = {
      ...proj,
      aspectRatio: "1:1" as const,
    };
    const sig3 = computeEmotionalRenderSignature(modified, "a.mp3:100");
    assert.notEqual(sig1, sig3);

    const dur = getEmotionalProjectDuration({ ...proj, mode: "story" });
    assert.equal(dur, 15);

    const filter = buildColorFilterCss("noir", 90, 110, 100, 2);
    assert.ok(filter.filter.includes("blur(2.0px)"));
    assert.ok(filter.filter.includes("saturate(0.000)"));
  });

  it("provides exact expanded catalog counts and animated background split", async () => {
    const engine = await import("./emotionalEngine");
    const catalog = await import("./emotionalCatalog");

    assert.equal(engine.EMOTIONAL_BG_LIBRARY.length, 40);
    assert.equal(engine.EMOTIONAL_BG_LIBRARY.filter((b) => b.isAnimated).length, 20);
    assert.equal(
      engine.EMOTIONAL_BG_LIBRARY.filter((b) => b.isAnimated && !b.url.startsWith("proc:")).length,
      10,
    );
    assert.equal(
      engine.EMOTIONAL_BG_LIBRARY.filter((b) => b.isAnimated && b.url.startsWith("proc:")).length,
      10,
    );
    assert.equal(engine.EMOTIONAL_BG_LIBRARY.filter((b) => !b.isAnimated).length, 20);

    assert.equal(catalog.BG_COLOR_EFFECT_OPTIONS.length, 20);
    assert.equal(catalog.EMOTIONAL_PARTICLE_OPTIONS.length, 30);
    assert.equal(catalog.EMOTIONAL_VIDEO_EFFECT_OPTIONS.length, 30);
    assert.equal(catalog.EMOTIONAL_FILTER_OPTIONS.length, 30);
    assert.equal(catalog.EMOTIONAL_STICKER_OPTIONS.length, 30);

    assert.equal(engine.TRANSITION_OPTIONS.length, 20);
    assert.equal(engine.TEXT_ANIMATION_OPTIONS.length, 20);
    assert.equal(engine.COLOR_PRESET_META.length, 20);
  });

  it("computes valid transforms for all 20 text animations and auto-syncs project subtitles", async () => {
    const engine = await import("./emotionalEngine");
    const catalog = await import("./emotionalCatalog");

    for (const opt of engine.TEXT_ANIMATION_OPTIONS) {
      const f = computeTextAnimationTransform(opt.id, 1.5, 0.5, 5);
      assert.equal(f.visible, true);
      assert.ok(Number.isFinite(f.opacity) && f.opacity >= 0 && f.opacity <= 1);
      assert.ok(Number.isFinite(f.scale) && f.scale > 0);
      assert.ok(Number.isFinite(f.offsetX));
      assert.ok(Number.isFinite(f.offsetY));
      assert.ok(Number.isFinite(f.rotationRad));
    }

    const proj = createDefaultEmotionalProject("Rindu");
    const sampleLyrics = [
      { id: "1", time: 0.5, text: "Hujan turun di sudut malam" },
      { id: "2", time: 5.5, text: "Namamu masih tinggal di sini" },
      { id: "3", time: 10.5, text: "Biar waktu yang menyembuhkan" },
    ];
    const synced = engine.syncProjectSubtitlesToScenes(proj.story.scenes, sampleLyrics, "", 0);
    assert.equal(synced[0].subtitle, "Hujan turun di sudut malam");
    assert.equal(synced[1].subtitle, "Namamu masih tinggal di sini");
    assert.equal(synced[2].subtitle, "Biar waktu yang menyembuhkan");

    const subAtMid = engine.getProjectSubtitleAtTime(6.0, 0, 15, sampleLyrics, "");
    assert.equal(subAtMid, "Namamu masih tinggal di sini");

    const resolvedFx = catalog.resolveEmotionalFx(undefined);
    assert.equal(resolvedFx.syncProjectSubtitles, true);
    assert.equal(resolvedFx.particle, "none");
  });
});
