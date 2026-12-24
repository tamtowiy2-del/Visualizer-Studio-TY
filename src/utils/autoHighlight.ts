/**
 * Offline Auto Highlight detector for TY Visualizer Studio.
 * Uses a lightweight O(N) RMS + bass-emphasis + punch energy envelope (no FFT allocation)
 * and O(F) prefix-sum sliding windows to suggest the strongest 15s / 30s / 60s segments.
 */

export type HighlightWindowSec = 15 | 30 | 60;

export interface EnergyEnvelope {
  rms: Float32Array;
  bass: Float32Array;
  combined: Float32Array;
  hopSec: number;
  durationSec: number;
  peakSec: number;
}

export interface HighlightCandidate {
  id: string;
  rank: number;
  label: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  score: number; // 0..100 normalized relative to strongest window
}

export interface HighlightAnalysisResult {
  envelope: EnergyEnvelope;
  candidates: HighlightCandidate[];
}

const DEFAULT_HOP_SEC = 0.25;
const LOW_PASS_CUTOFF_HZ = 180;

/**
 * Downmixes an AudioBuffer into a mono Float32Array without allocating extra channel copies.
 */
function mixToMono(buffer: AudioBuffer): Float32Array {
  const length = buffer.length;
  const channels = Math.max(1, buffer.numberOfChannels);
  const mono = new Float32Array(length);
  for (let c = 0; c < channels; c++) {
    const ch = buffer.getChannelData(c);
    const inv = 1 / channels;
    for (let i = 0; i < length; i++) {
      mono[i] += ch[i] * inv;
    }
  }
  return mono;
}

/**
 * Computes per-frame RMS, low-frequency bass energy (~<180 Hz via 1-pole low-pass filter),
 * and a combined energy + onset punch curve.
 */
export function computeEnergyEnvelope(
  monoSamples: Float32Array,
  sampleRate: number,
  hopSec = DEFAULT_HOP_SEC,
): EnergyEnvelope {
  const safeRate = Math.max(1, Number.isFinite(sampleRate) ? sampleRate : 44100);
  const safeHopSec = Math.max(0.05, Number.isFinite(hopSec) ? hopSec : DEFAULT_HOP_SEC);
  const hopSamples = Math.max(1, Math.round(safeRate * safeHopSec));
  const totalSamples = monoSamples.length;
  const durationSec = totalSamples / safeRate;

  if (totalSamples === 0) {
    return {
      rms: new Float32Array(0),
      bass: new Float32Array(0),
      combined: new Float32Array(0),
      hopSec: safeHopSec,
      durationSec: 0,
      peakSec: 0,
    };
  }

  const frameCount = Math.max(1, Math.ceil(totalSamples / hopSamples));
  const rms = new Float32Array(frameCount);
  const bass = new Float32Array(frameCount);
  const combined = new Float32Array(frameCount);

  // Single-pole RC low-pass filter coeff for ~180 Hz bass emphasis
  const dt = 1 / safeRate;
  const rc = 1 / (2 * Math.PI * LOW_PASS_CUTOFF_HZ);
  const alpha = dt / (rc + dt);
  let lp = 0;

  let maxRms = 0;
  let maxBass = 0;

  for (let f = 0; f < frameCount; f++) {
    const start = f * hopSamples;
    const end = Math.min(totalSamples, start + hopSamples);
    const count = Math.max(1, end - start);
    let sumSq = 0;
    let bassSq = 0;

    for (let i = start; i < end; i++) {
      const s = monoSamples[i];
      sumSq += s * s;
      lp += alpha * (s - lp);
      bassSq += lp * lp;
    }

    const r = Math.sqrt(sumSq / count);
    const b = Math.sqrt(bassSq / count);
    rms[f] = r;
    bass[f] = b;
    if (r > maxRms) maxRms = r;
    if (b > maxBass) maxBass = b;
  }

  const invRms = maxRms > 1e-6 ? 1 / maxRms : 0;
  const invBass = maxBass > 1e-6 ? 1 / maxBass : 0;

  let peakVal = -1;
  let peakIdx = 0;
  let prevEnergy = 0;

  for (let f = 0; f < frameCount; f++) {
    const nRms = rms[f] * invRms;
    const nBass = bass[f] * invBass;
    const energy = 0.58 * nRms + 0.42 * nBass;
    const onsetPunch = Math.max(0, energy - prevEnergy);
    prevEnergy = energy;

    const score = energy + 0.35 * onsetPunch;
    combined[f] = score;
    if (score > peakVal) {
      peakVal = score;
      peakIdx = f;
    }
  }

  return {
    rms,
    bass,
    combined,
    hopSec: safeHopSec,
    durationSec,
    peakSec: Number((peakIdx * safeHopSec).toFixed(2)),
  };
}

function buildCandidateLabel(rank: number, startSec: number, durationSec: number): string {
  if (rank === 1) return "Puncak Energi / Reff";
  if (durationSec > 0 && startSec / durationSec > 0.55) {
    return `Bagian Drop #${rank}`;
  }
  return `Segmen Kuat #${rank}`;
}

/**
 * Slides a window of `windowSec` across the combined energy envelope using prefix sums
 * and returns up to `maxResults` non-overlapping top highlight candidates.
 */
export function detectHighlights(
  envelope: EnergyEnvelope,
  windowSec: number,
  maxResults = 3,
): HighlightCandidate[] {
  const { combined, hopSec, durationSec } = envelope;
  const n = combined.length;
  if (n === 0 || durationSec <= 0) return [];

  const desiredSec = Math.max(0.5, Math.min(durationSec, windowSec));
  if (durationSec <= desiredSec + Math.max(0.5, hopSec)) {
    return [
      {
        id: "hl-1",
        rank: 1,
        label: "Durasi Penuh (Energi Tertinggi)",
        startSec: 0,
        endSec: Number(durationSec.toFixed(2)),
        durationSec: Number(durationSec.toFixed(2)),
        score: 100,
      },
    ];
  }

  const winFrames = Math.max(1, Math.min(n, Math.round(desiredSec / hopSec)));
  const maxStartIdx = Math.max(0, n - winFrames);

  // Prefix sums for O(F) window energy computation
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    prefix[i + 1] = prefix[i] + combined[i];
  }

  // Evaluate raw scores with mild edge dampening so mid-song drops/choruses win over intro hits
  const rawScores = new Float64Array(maxStartIdx + 1);
  let bestRaw = 0;

  for (let i = 0; i <= maxStartIdx; i++) {
    const avg = (prefix[i + winFrames] - prefix[i]) / winFrames;
    const centerRatio = ((i + winFrames * 0.5) * hopSec) / durationSec;
    let positionWeight = 1.0;
    if (durationSec >= desiredSec * 1.6) {
      if (centerRatio < 0.08) positionWeight = 0.88;
      else if (centerRatio > 0.94) positionWeight = 0.9;
    }
    const weighted = avg * positionWeight;
    rawScores[i] = weighted;
    if (weighted > bestRaw) bestRaw = weighted;
  }

  // Build sorted candidate indices using a lightweight stride to keep selection fast on long songs
  const step = maxStartIdx > 600 ? Math.max(1, Math.floor(maxStartIdx / 400)) : 1;
  const order: number[] = [];
  for (let i = 0; i <= maxStartIdx; i += step) {
    order.push(i);
  }
  if (order[order.length - 1] !== maxStartIdx) order.push(maxStartIdx);

  order.sort((a, b) => rawScores[b] - rawScores[a]);

  const picked: HighlightCandidate[] = [];
  // Require strong separation between candidates (at least 65% of window length apart)
  const minSeparationFrames = Math.max(1, Math.floor(winFrames * 0.65));
  const pickedFrames: number[] = [];
  const limit = Math.max(1, Math.min(5, maxResults));

  for (const idx of order) {
    if (picked.length >= limit) break;
    const tooClose = pickedFrames.some((p) => Math.abs(p - idx) < minSeparationFrames);
    if (tooClose) continue;

    // Refine start index around coarse stride to exact frame peak
    let refinedIdx = idx;
    if (step > 1) {
      const lo = Math.max(0, idx - step);
      const hi = Math.min(maxStartIdx, idx + step);
      for (let k = lo; k <= hi; k++) {
        if (rawScores[k] > rawScores[refinedIdx]) refinedIdx = k;
      }
    }

    const startSec = Math.max(0, Math.min(durationSec - desiredSec, refinedIdx * hopSec));
    const endSec = Math.min(durationSec, startSec + desiredSec);
    const normScore =
      bestRaw > 1e-6 ? Math.max(1, Math.min(100, Math.round((rawScores[refinedIdx] / bestRaw) * 100))) : 50;
    const rank = picked.length + 1;

    pickedFrames.push(refinedIdx);
    picked.push({
      id: `hl-${rank}`,
      rank,
      label: buildCandidateLabel(rank, startSec, durationSec),
      startSec: Number(startSec.toFixed(2)),
      endSec: Number(endSec.toFixed(2)),
      durationSec: Number((endSec - startSec).toFixed(2)),
      score: normScore,
    });
  }

  return picked;
}

/**
 * Decodes an uploaded audio file into a lightweight EnergyEnvelope.
 * Callers can cache the returned envelope per `File` reference to re-score
 * 15s / 30s / 60s windows instantaneously without re-decoding audio.
 */
export async function computeFileEnergyEnvelope(file: File): Promise<EnergyEnvelope> {
  const arrayBuf = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error("Browser tidak mendukung Web Audio untuk analisis highlight.");
  }

  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    const mono = mixToMono(decoded);
    return computeEnergyEnvelope(mono, decoded.sampleRate, DEFAULT_HOP_SEC);
  } finally {
    void ctx.close().catch(() => {});
  }
}

export async function analyzeAudioFileHighlights(
  file: File,
  windowSec: number,
  cachedEnvelope?: EnergyEnvelope | null,
  maxResults = 3,
): Promise<HighlightAnalysisResult> {
  const envelope = cachedEnvelope ?? (await computeFileEnergyEnvelope(file));
  const candidates = detectHighlights(envelope, windowSec, maxResults);
  return { envelope, candidates };
}
