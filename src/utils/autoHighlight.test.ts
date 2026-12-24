import test from "node:test";
import assert from "node:assert/strict";
import { computeEnergyEnvelope, detectHighlights } from "./autoHighlight";

function synthSegment(
  sampleRate: number,
  durationSec: number,
  amplitude: number,
  freqHz: number,
): Float32Array {
  const len = Math.floor(sampleRate * durationSec);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = amplitude * Math.sin((2 * Math.PI * freqHz * i) / sampleRate);
  }
  return out;
}

function concatSamples(chunks: Float32Array[]): Float32Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

test("detectHighlights accurately finds loudest bass-heavy chorus window", () => {
  const sr = 2000;
  // 0-15s quiet intro, 15-35s verse, 35-55s LOUD bass drop/chorus, 55-75s quiet bridge, 75-95s second chorus
  const track = concatSamples([
    synthSegment(sr, 15, 0.05, 440),
    synthSegment(sr, 20, 0.25, 320),
    synthSegment(sr, 20, 0.95, 70),
    synthSegment(sr, 20, 0.2, 440),
    synthSegment(sr, 20, 0.72, 85),
  ]);

  const env = computeEnergyEnvelope(track, sr, 0.5);
  const candidates = detectHighlights(env, 15, 3);

  assert.ok(candidates.length >= 2);
  const top = candidates[0];
  assert.equal(top.rank, 1);
  assert.equal(top.score, 100);
  // Top 15s window should land squarely inside the 35s..55s drop
  assert.ok(top.startSec >= 33 && top.startSec <= 42, `expected ~35-40s, got ${top.startSec}`);
  assert.ok(top.endSec >= 48 && top.endSec <= 57, `expected ~50-55s, got ${top.endSec}`);

  // Second candidate should be well separated (near the 75s..95s chorus)
  const second = candidates[1];
  assert.ok(Math.abs(second.startSec - top.startSec) >= 15);
  assert.ok(second.startSec >= 70 && second.startSec <= 82, `expected ~75-80s, got ${second.startSec}`);
});

test("detectHighlights clamps cleanly when song is shorter than requested window", () => {
  const sr = 1000;
  const track = synthSegment(sr, 12, 0.5, 100);
  const env = computeEnergyEnvelope(track, sr, 0.25);
  const candidates = detectHighlights(env, 30, 3);

  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].startSec, 0);
  assert.equal(candidates[0].endSec, 12);
  assert.equal(candidates[0].score, 100);
});

test("detectHighlights handles complete silence without NaN or crashes", () => {
  const sr = 1000;
  const silent = new Float32Array(sr * 40);
  const env = computeEnergyEnvelope(silent, sr, 0.5);
  const candidates = detectHighlights(env, 15, 3);

  assert.ok(candidates.length >= 1);
  for (const c of candidates) {
    assert.ok(Number.isFinite(c.startSec));
    assert.ok(Number.isFinite(c.endSec));
    assert.ok(Number.isFinite(c.score));
  }
});

test("computeEnergyEnvelope handles empty samples gracefully", () => {
  const env = computeEnergyEnvelope(new Float32Array(0), 44100);
  assert.equal(env.durationSec, 0);
  assert.equal(env.combined.length, 0);
  assert.deepEqual(detectHighlights(env, 15, 3), []);
});
