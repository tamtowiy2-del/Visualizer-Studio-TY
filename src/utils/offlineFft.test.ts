import assert from "node:assert/strict";
import test from "node:test";
import { computeFftInPlace, nextPowerOfTwo, OfflineAudioAnalyzer } from "./offlineFft";

test("nextPowerOfTwo rounds correctly", () => {
  assert.equal(nextPowerOfTwo(1), 1);
  assert.equal(nextPowerOfTwo(64), 64);
  assert.equal(nextPowerOfTwo(65), 128);
  assert.equal(nextPowerOfTwo(300), 512);
});

test("computeFftInPlace detects sine wave peak bin", () => {
  const n = 256;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  const targetBin = 12;
  for (let i = 0; i < n; i++) {
    real[i] = Math.sin((2 * Math.PI * targetBin * i) / n);
  }
  computeFftInPlace(real, imag);

  let peakBin = 0;
  let peakMag = 0;
  for (let i = 1; i < n / 2; i++) {
    const mag = Math.hypot(real[i], imag[i]);
    if (mag > peakMag) {
      peakMag = mag;
      peakBin = i;
    }
  }
  assert.equal(peakBin, targetBin);
  assert.ok(peakMag > n * 0.4);
});

test("OfflineAudioAnalyzer detects bass sine tone with smoothing=0", () => {
  const sr = 44100;
  const durationSec = 0.5;
  const samples = new Float32Array(Math.floor(sr * durationSec));
  const freqHz = 86; // ~bin 1 at fftSize=512, sr=44100
  for (let i = 0; i < samples.length; i++) {
    samples[i] = 0.9 * Math.sin((2 * Math.PI * freqHz * i) / sr);
  }

  const analyzer = new OfflineAudioAnalyzer(samples, sr, 512);
  assert.equal(analyzer.frequencyBinCount, 256);

  const frame = analyzer.analyzeAt(0.3, 0);
  const bassPeak = Math.max(frame.freqData[0], frame.freqData[1], frame.freqData[2]);
  assert.ok(bassPeak > 200, `Expected bass peak > 200, got ${bassPeak}`);
  assert.ok(frame.freqData[100] < bassPeak / 2);
});
