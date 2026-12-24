import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeFallbackBeatFrame,
  DEFAULT_INTRO_BEATS_MS,
  OPENING_DURATION_MS,
  OPENING_EXIT_START_MS,
} from "./openingSound.ts";

describe("openingSound beat timing", () => {
  it("runs for exactly 5000ms with exit starting before completion", () => {
    assert.equal(OPENING_DURATION_MS, 5000);
    assert.ok(OPENING_EXIT_START_MS >= 4000 && OPENING_EXIT_START_MS < OPENING_DURATION_MS);
    assert.ok(DEFAULT_INTRO_BEATS_MS.length >= 10);
  });

  it("matches the uploaded hard-rock guitar jingle peaks and fades cleanly at 5000ms", () => {
    const firstChord = computeFallbackBeatFrame(1200);
    const secondHit = computeFallbackBeatFrame(1800);
    const finalChord = computeFallbackBeatFrame(3400);
    const cymbalTail = computeFallbackBeatFrame(4200);
    const atEnd = computeFallbackBeatFrame(5000);

    assert.ok(firstChord.bass > 0.85, `Expected strong bass hit at 1200ms, got ${firstChord.bass}`);
    assert.ok(secondHit.bass > 0.85, `Expected strong bass hit at 1800ms, got ${secondHit.bass}`);
    assert.ok(finalChord.bass > 0.7, `Expected final power chord hit at 3400ms, got ${finalChord.bass}`);
    assert.ok(cymbalTail.bass < finalChord.bass, "Expected bass to decay during cymbal tail");
    assert.equal(atEnd.energy, 0);
    assert.equal(atEnd.bass, 0);
    assert.equal(firstChord.bars.length, 11);
    for (const h of firstChord.bars) {
      assert.ok(h >= 0 && h <= 1, `Bar height out of bounds: ${h}`);
    }
  });
});
