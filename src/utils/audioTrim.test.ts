import test from "node:test";
import assert from "node:assert/strict";
import {
  applyFadeToPlanarChunk,
  applyQuickClipLength,
  clampTrimEnd,
  clampTrimStart,
  clipTimeToSongTime,
  computeFadeEnvelope,
  formatTrimBadge,
  resolveTrimRange,
} from "./audioTrim";

test("resolveTrimRange returns full song when disabled", () => {
  const range = resolveTrimRange(
    { trimEnabled: false, trimStart: 20, trimEnd: 50, trimFadeInSec: 2, trimFadeOutSec: 3 },
    180,
  );
  assert.equal(range.start, 0);
  assert.equal(range.end, 180);
  assert.equal(range.duration, 180);
  assert.equal(range.fadeInSec, 0);
  assert.equal(range.fadeOutSec, 0);
  assert.equal(range.isTrimmed, false);
});

test("resolveTrimRange clamps invalid bounds and enforces min duration gap", () => {
  const range = resolveTrimRange(
    { trimEnabled: true, trimStart: 179.9, trimEnd: 250 },
    180,
  );
  assert.equal(range.start, 179.5);
  assert.equal(range.end, 180);
  assert.equal(range.duration, 0.5);
  assert.equal(range.isTrimmed, true);
});

test("resolveTrimRange treats trimEnd = 0 as end of song", () => {
  const range = resolveTrimRange({ trimEnabled: true, trimStart: 30, trimEnd: 0 }, 120);
  assert.equal(range.start, 30);
  assert.equal(range.end, 120);
  assert.equal(range.duration, 90);
  assert.equal(range.isTrimmed, true);
});

test("resolveTrimRange detects fade-only trim as active", () => {
  const range = resolveTrimRange(
    { trimEnabled: true, trimStart: 0, trimEnd: 120, trimFadeInSec: 1.5, trimFadeOutSec: 0 },
    120,
  );
  assert.equal(range.isTrimmed, true);
  assert.equal(range.fadeInSec, 1.5);
});

test("clampTrimStart and clampTrimEnd keep at least 0.5s gap", () => {
  assert.equal(clampTrimStart(50, 40, 100), 39.5);
  assert.equal(clampTrimStart(-10, 40, 100), 0);
  assert.equal(clampTrimEnd(10, 30, 100), 30.5);
  assert.equal(clampTrimEnd(999, 30, 100), 100);
});

test("applyQuickClipLength shifts start backward when near song end", () => {
  const res = applyQuickClipLength(110, 30, 120);
  assert.equal(res.trimStart, 90);
  assert.equal(res.trimEnd, 120);

  const shortSong = applyQuickClipLength(5, 60, 20);
  assert.equal(shortSong.trimStart, 0);
  assert.equal(shortSong.trimEnd, 20);
});

test("computeFadeEnvelope computes smooth linear ramps and handles overlapping fades", () => {
  assert.equal(computeFadeEnvelope(0, 10, 2, 2), 0);
  assert.equal(computeFadeEnvelope(1, 10, 2, 2), 0.5);
  assert.equal(computeFadeEnvelope(5, 10, 2, 2), 1);
  assert.equal(computeFadeEnvelope(9, 10, 2, 2), 0.5);
  assert.equal(computeFadeEnvelope(10, 10, 2, 2), 0);

  // Overlapping: 4s fade-in + 4s fade-out on 4s clip scales to 2s + 2s
  assert.equal(computeFadeEnvelope(2, 4, 4, 4), 1);
  assert.equal(computeFadeEnvelope(1, 4, 4, 4), 0.5);
  assert.equal(computeFadeEnvelope(3, 4, 4, 4), 0.5);
});

test("applyFadeToPlanarChunk scales stereo samples cleanly", () => {
  const planar = new Float32Array([1, 1, 1, 1, 1, 1, 1, 1]); // 4 frames, 2 channels
  applyFadeToPlanarChunk(planar, 4, 2, 0, 10, 4, 0, 1); // frames at t=0,1,2,3s over 4s fade-in
  assert.deepEqual(Array.from(planar), [0, 0.25, 0.5, 0.75, 0, 0.25, 0.5, 0.75]);
});

test("applyFadeToPlanarChunk skips processing outside fade regions", () => {
  const planar = new Float32Array([0.8, 0.8, -0.5, -0.5]);
  const snapshot = Array.from(planar);
  applyFadeToPlanarChunk(planar, 2, 2, 5, 20, 2, 2, 48000);
  assert.deepEqual(Array.from(planar), snapshot);
});

test("clipTimeToSongTime keeps original song timeline intact for lyrics", () => {
  assert.equal(clipTimeToSongTime(0, 45.5), 45.5);
  assert.equal(clipTimeToSongTime(12.25, 45.5), 57.75);
});

test("formatTrimBadge renders readable Indonesian clock range", () => {
  const range = resolveTrimRange({ trimEnabled: true, trimStart: 30, trimEnd: 95 }, 200);
  assert.equal(formatTrimBadge(range), "00:30 – 01:35 · 65 dtk");
});
