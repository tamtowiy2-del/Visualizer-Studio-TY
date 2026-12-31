/**
 * Pure audio mixer math utilities shared between the Web Audio engine,
 * Audio Mixer panel meters, and Node unit tests.
 */

export function dbToLinear(db: number): number {
  if (!Number.isFinite(db)) return 1;
  return Math.pow(10, Math.max(-60, Math.min(24, db)) / 20);
}

export function linearToDb(linear: number): number {
  if (!Number.isFinite(linear) || linear <= 0.00001) return -96;
  return Math.max(-96, Math.min(24, 20 * Math.log10(linear)));
}

/**
 * Equal-power stereo pan + balance gains for Left and Right channels.
 */
export function computeStereoGains(pan: number, balance: number): { left: number; right: number } {
  const p = Math.max(-1, Math.min(1, Number.isFinite(pan) ? pan : 0));
  const b = Math.max(-1, Math.min(1, Number.isFinite(balance) ? balance : 0));
  const combined = Math.max(-1, Math.min(1, p + b * 0.5));
  const angle = ((combined + 1) * Math.PI) / 4; // 0..pi/2
  return {
    left: Math.cos(angle),
    right: Math.sin(angle),
  };
}

export function computeNoiseGateFactor(levelLinear: number, thresholdDb: number): number {
  if (thresholdDb <= -79) return 1; // off
  const db = linearToDb(levelLinear);
  if (db >= thresholdDb) return 1;
  const knee = 8;
  const diff = thresholdDb - db;
  if (diff >= knee) return 0;
  return Math.max(0, 1 - diff / knee);
}

export function computeDuckingFactor(
  sidechainLevelLinear: number,
  thresholdDb: number,
  duckingAmount: number,
): number {
  const db = linearToDb(sidechainLevelLinear);
  if (db < thresholdDb) return 1;
  const amt = Math.max(0, Math.min(1, duckingAmount));
  return 1 - amt;
}

/**
 * Computes normalized [0..1] RMS and Peak levels from PCM samples for real-time audio meters.
 */
export function computeMeterSnapshot(samples: ArrayLike<number>): {
  rms: number;
  peak: number;
  rmsDb: number;
  peakDb: number;
  clipping: boolean;
} {
  if (!samples || samples.length === 0) {
    return { rms: 0, peak: 0, rmsDb: -96, peakDb: -96, clipping: false };
  }
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i]);
    sumSq += v * v;
    if (v > peak) peak = v;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  return {
    rms: Math.min(1, rms),
    peak: Math.min(1, peak),
    rmsDb: linearToDb(rms),
    peakDb: linearToDb(peak),
    clipping: peak >= 0.99,
  };
}

/**
 * Generates a synthetic stereo impulse response buffer for lightweight algorithmic reverb.
 */
export function fillImpulseResponseChannel(
  target: Float32Array,
  sampleRate: number,
  decaySec = 1.6,
): void {
  const len = target.length;
  for (let i = 0; i < len; i++) {
    const env = Math.pow(1 - i / Math.max(1, len), Math.max(1, decaySec * 2));
    // Deterministic pseudo-random noise for reproducible studio tail
    const hash = Math.sin((i + 1) * 12.9898 + sampleRate * 0.001) * 43758.5453;
    const white = (hash - Math.floor(hash)) * 2 - 1;
    target[i] = white * env * 0.6;
  }
}
