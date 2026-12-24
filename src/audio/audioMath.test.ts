import test from "node:test";
import assert from "node:assert/strict";
import {
  EQ_BAND_FREQUENCIES,
  EQ_PRESETS_10,
  REVERB_ROOMS,
  buildEqCurvePath,
  clampBpm,
  computeAuxDryWetGains,
  computeStereoWidthGains,
  computeTapTempoBpm,
  createDefaultBeatAccents,
  dbToGain,
  getDelayTimeSeconds,
  getMetronomeTickSeconds,
  resolveActiveFxFlags,
} from "./audioMath";

test("dbToGain converts decibels accurately and clamps extreme bounds", () => {
  assert.equal(Math.abs(dbToGain(0) - 1) < 0.0001, true);
  assert.equal(Math.abs(dbToGain(6) - 1.9953) < 0.01, true);
  assert.equal(Math.abs(dbToGain(-6) - 0.5012) < 0.01, true);
  assert.equal(dbToGain(100), dbToGain(24));
  assert.equal(dbToGain(-100), dbToGain(-60));
});

test("clampBpm enforces 40..240 BPM range and handles non-finite inputs", () => {
  assert.equal(clampBpm(20), 40);
  assert.equal(clampBpm(320), 240);
  assert.equal(clampBpm(127.6), 128);
  assert.equal(clampBpm(Number.NaN), 120);
});

test("computeTapTempoBpm calculates tempo accurately and ignores stale taps", () => {
  assert.equal(computeTapTempoBpm([]), null);
  assert.equal(computeTapTempoBpm([1000]), null);
  // 500ms interval -> 120 BPM
  assert.equal(computeTapTempoBpm([0, 500, 1000, 1500]), 120);
  // Stale gap (>2.5s) is ignored
  assert.equal(computeTapTempoBpm([0, 5000, 5600, 6200]), 100);
});

test("getMetronomeTickSeconds handles 4/4, 6/8, and subdivisions precisely", () => {
  // 120 BPM quarter = 0.5s
  assert.equal(Math.abs(getMetronomeTickSeconds(120, 4, 1) - 0.5) < 0.0001, true);
  assert.equal(Math.abs(getMetronomeTickSeconds(120, 4, 2) - 0.25) < 0.0001, true);
  assert.equal(Math.abs(getMetronomeTickSeconds(120, 4, 4) - 0.125) < 0.0001, true);
  // 6/8 beatUnit=8 is half a quarter note
  assert.equal(Math.abs(getMetronomeTickSeconds(120, 8, 1) - 0.25) < 0.0001, true);
});

test("getDelayTimeSeconds clamps safely between 40ms and 1000ms", () => {
  assert.equal(getDelayTimeSeconds(10), 0.04);
  assert.equal(getDelayTimeSeconds(250), 0.25);
  assert.equal(getDelayTimeSeconds(3000), 1.0);
  assert.equal(getDelayTimeSeconds(Number.NaN), 0.28);
});

test("EQ_PRESETS_10 all have 10 bands matching EQ_BAND_FREQUENCIES and buildEqCurvePath renders SVG path", () => {
  assert.equal(EQ_BAND_FREQUENCIES.length, 10);
  assert.equal(EQ_PRESETS_10.length, 10);
  for (const preset of EQ_PRESETS_10) {
    assert.equal(preset.gains.length, 10);
  }
  const path = buildEqCurvePath([0, 3, 6, 0, -3, -6, 0, 2, 4, 0], 280, 68);
  assert.equal(path.startsWith("M "), true);
  assert.equal(path.includes(" C "), true);
  assert.equal(buildEqCurvePath([]), "");
});

test("createDefaultBeatAccents places strong accent on beat 1 only", () => {
  assert.deepEqual(createDefaultBeatAccents(4), [2, 1, 1, 1]);
  assert.deepEqual(createDefaultBeatAccents(3), [2, 1, 1]);
  assert.deepEqual(createDefaultBeatAccents(6), [2, 1, 1, 1, 1, 1]);
});

test("resolveActiveFxFlags uses pure bit-transparent bypass when default FX are flat/off", () => {
  const flat = resolveActiveFxFlags({
    bypassFx: false,
    lowCutHz: 20,
    highCutHz: 20000,
    eqEnabled: true,
    eqBands10: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    compEnabled: false,
    stereoWidth: 1,
    pan: 0,
    reverbEnabled: false,
    reverbMix: 0.22,
    delayEnabled: false,
    delayMix: 0.18,
  });
  assert.equal(flat.isPureBypass, true);
  assert.equal(flat.useComp, false);
  assert.equal(flat.useWidth, false);
  assert.equal(flat.useReverb, false);
  assert.equal(flat.useDelay, false);

  const active = resolveActiveFxFlags({
    bypassFx: false,
    lowCutHz: 80,
    highCutHz: 20000,
    eqEnabled: true,
    eqBands10: [0, 0, 0, 0, 0, 3, 0, 0, 0, 0],
    compEnabled: true,
    stereoWidth: 0.6,
    pan: -0.2,
    reverbEnabled: true,
    reverbMix: 0.3,
    delayEnabled: true,
    delayMix: 0.25,
  });
  assert.equal(active.isPureBypass, false);
  assert.equal(active.useLowCut, true);
  assert.equal(active.useHighCut, false);
  assert.equal(active.useEq, true);
  assert.equal(active.useComp, true);
  assert.equal(active.useWidth, true);
  assert.equal(active.usePan, true);
  assert.equal(active.useReverb, true);
  assert.equal(active.useDelay, true);

  const bypassed = resolveActiveFxFlags({
    bypassFx: true,
    lowCutHz: 120,
    highCutHz: 8000,
    eqEnabled: true,
    eqBands10: [6, 6, 6, 0, 0, 0, 0, 0, 0, 0],
    compEnabled: true,
    stereoWidth: 0.2,
    pan: 0.5,
    reverbEnabled: true,
    reverbMix: 0.5,
    delayEnabled: true,
    delayMix: 0.5,
  });
  assert.equal(bypassed.isPureBypass, true);
});

test("computeStereoWidthGains always sums to 1.0 and computeAuxDryWetGains preserves headroom", () => {
  assert.deepEqual(computeStereoWidthGains(1), { main: 1, cross: 0 });
  assert.deepEqual(computeStereoWidthGains(0), { main: 0.5, cross: 0.5 });
  const mid = computeStereoWidthGains(0.4);
  assert.equal(Math.abs(mid.main + mid.cross - 1) < 0.0001, true);

  const dryOnly = computeAuxDryWetGains(false, 0.5, false, 0.5);
  assert.deepEqual(dryOnly, { dry: 1, reverbWet: 0, delayWet: 0 });

  const wet = computeAuxDryWetGains(true, 0.4, true, 0.3);
  assert.equal(wet.dry < 1 && wet.dry >= 0.65, true);
  assert.equal(wet.reverbWet > 0 && wet.reverbWet < 0.3, true);
  assert.equal(wet.delayWet > 0 && wet.delayWet < 0.25, true);
});

test("REVERB_ROOMS defines 15 unique stereo spaces with valid acoustic bounds", () => {
  assert.equal(REVERB_ROOMS.length, 15);
  const ids = new Set(REVERB_ROOMS.map((r) => r.id));
  assert.equal(ids.size, 15);
  for (const room of REVERB_ROOMS) {
    assert.equal(room.decay >= 0.25 && room.decay <= 6, true, `Invalid decay for ${room.id}`);
    assert.equal(room.damping >= 0 && room.damping <= 0.95, true, `Invalid damping for ${room.id}`);
    assert.equal(room.curve >= 1 && room.curve <= 5, true, `Invalid curve for ${room.id}`);
    assert.equal(room.preDelayMs >= 0 && room.preDelayMs <= 80, true, `Invalid preDelayMs for ${room.id}`);
    assert.equal(room.stereoSpread >= 0.3 && room.stereoSpread <= 1, true, `Invalid stereoSpread for ${room.id}`);
  }
});
