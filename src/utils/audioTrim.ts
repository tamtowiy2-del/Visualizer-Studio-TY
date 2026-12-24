export const MIN_TRIM_DURATION_SEC = 0.5;
export const MAX_TRIM_FADE_SEC = 5;

export interface TrimStateFields {
  trimEnabled?: boolean;
  trimStart?: number;
  trimEnd?: number;
  trimFadeInSec?: number;
  trimFadeOutSec?: number;
}

export interface TrimRange {
  start: number;
  end: number;
  duration: number;
  fadeInSec: number;
  fadeOutSec: number;
  isTrimmed: boolean;
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Resolves raw studio trim fields against the active audio duration.
 * Never mutates lyrics; callers add `range.start` to local clip time to keep
 * karaoke & FFT locked to the original audio timeline.
 */
export function resolveTrimRange(
  state: TrimStateFields,
  totalDuration: number,
): TrimRange {
  const safeTotal = Math.max(0, finiteOr(totalDuration, 0));
  const fadeInRaw = Math.max(0, Math.min(MAX_TRIM_FADE_SEC, finiteOr(state.trimFadeInSec, 0)));
  const fadeOutRaw = Math.max(0, Math.min(MAX_TRIM_FADE_SEC, finiteOr(state.trimFadeOutSec, 0)));

  if (!state.trimEnabled || safeTotal <= 0) {
    return {
      start: 0,
      end: safeTotal,
      duration: safeTotal,
      fadeInSec: 0,
      fadeOutSec: 0,
      isTrimmed: false,
    };
  }

  const minGap = Math.min(MIN_TRIM_DURATION_SEC, safeTotal);
  const rawStart = Math.max(0, finiteOr(state.trimStart, 0));
  const rawEndVal = finiteOr(state.trimEnd, 0);
  const rawEnd = rawEndVal > 0 ? Math.min(safeTotal, rawEndVal) : safeTotal;

  let start = Math.min(rawStart, Math.max(0, safeTotal - minGap));
  let end = Math.min(safeTotal, Math.max(start + minGap, rawEnd));

  if (end > safeTotal) {
    end = safeTotal;
    start = Math.max(0, end - minGap);
  }

  const duration = Math.max(0, end - start);
  const isRangeShortened = start > 0.05 || end < safeTotal - 0.05;
  const hasFade = fadeInRaw > 0.01 || fadeOutRaw > 0.01;

  // Clamp fade lengths if their sum exceeds clip duration
  let fadeInSec = Math.min(fadeInRaw, duration);
  let fadeOutSec = Math.min(fadeOutRaw, duration);
  const fadeSum = fadeInSec + fadeOutSec;
  if (fadeSum > duration && fadeSum > 0) {
    const scale = duration / fadeSum;
    fadeInSec *= scale;
    fadeOutSec *= scale;
  }

  return {
    start,
    end,
    duration,
    fadeInSec,
    fadeOutSec,
    isTrimmed: isRangeShortened || hasFade,
  };
}

export function clampTrimStart(
  nextStart: number,
  currentEnd: number,
  totalDuration: number,
): number {
  const safeTotal = Math.max(0, finiteOr(totalDuration, 0));
  if (safeTotal <= 0) return 0;
  const effectiveEnd =
    finiteOr(currentEnd, 0) > 0 ? Math.min(safeTotal, currentEnd) : safeTotal;
  const minGap = Math.min(MIN_TRIM_DURATION_SEC, safeTotal);
  const maxStart = Math.max(0, effectiveEnd - minGap);
  return Math.max(0, Math.min(maxStart, finiteOr(nextStart, 0)));
}

export function clampTrimEnd(
  nextEnd: number,
  currentStart: number,
  totalDuration: number,
): number {
  const safeTotal = Math.max(0, finiteOr(totalDuration, 0));
  if (safeTotal <= 0) return 0;
  const safeStart = Math.max(0, Math.min(safeTotal, finiteOr(currentStart, 0)));
  const minGap = Math.min(MIN_TRIM_DURATION_SEC, safeTotal);
  const minEnd = Math.min(safeTotal, safeStart + minGap);
  return Math.max(minEnd, Math.min(safeTotal, finiteOr(nextEnd, safeTotal)));
}

export function applyQuickClipLength(
  currentStart: number,
  lengthSec: number,
  totalDuration: number,
): { trimStart: number; trimEnd: number } {
  const safeTotal = Math.max(0, finiteOr(totalDuration, 0));
  if (safeTotal <= 0) {
    return { trimStart: 0, trimEnd: 0 };
  }
  const desiredLen = Math.max(MIN_TRIM_DURATION_SEC, Math.min(safeTotal, lengthSec));
  let start = Math.max(0, Math.min(safeTotal, finiteOr(currentStart, 0)));
  if (start + desiredLen > safeTotal) {
    start = Math.max(0, safeTotal - desiredLen);
  }
  const end = Math.min(safeTotal, start + desiredLen);
  return {
    trimStart: Number(start.toFixed(2)),
    trimEnd: Number(end.toFixed(2)),
  };
}

/**
 * Returns linear gain multiplier in [0, 1] at `localSec` within a clip of `durationSec`.
 * Gracefully scales overlapping fade-in and fade-out ramps so they never exceed 1.
 */
export function computeFadeEnvelope(
  localSec: number,
  durationSec: number,
  fadeInSec: number,
  fadeOutSec: number,
): number {
  if (durationSec <= 0) return 1;
  const t = Math.max(0, Math.min(durationSec, localSec));
  let fi = Math.max(0, fadeInSec);
  let fo = Math.max(0, fadeOutSec);
  const sum = fi + fo;
  if (sum > durationSec && sum > 0) {
    const scale = durationSec / sum;
    fi *= scale;
    fo *= scale;
  }

  let gain = 1;
  if (fi > 0 && t < fi) {
    gain = Math.min(gain, t / fi);
  }
  if (fo > 0 && t > durationSec - fo) {
    gain = Math.min(gain, (durationSec - t) / fo);
  }
  return Math.max(0, Math.min(1, gain));
}

/**
 * Applies sample-accurate linear fade-in / fade-out directly to an f32-planar chunk
 * during offline WebCodecs encoding.
 */
export function applyFadeToPlanarChunk(
  planar: Float32Array,
  frameCount: number,
  channels: number,
  chunkStartSec: number,
  durationSec: number,
  fadeInSec: number,
  fadeOutSec: number,
  sampleRate: number,
): void {
  if (frameCount <= 0 || channels <= 0 || sampleRate <= 0) return;
  if (fadeInSec <= 0 && fadeOutSec <= 0) return;

  const chunkEndSec = chunkStartSec + frameCount / sampleRate;
  const inFadeIn = fadeInSec > 0 && chunkStartSec < fadeInSec;
  const inFadeOut = fadeOutSec > 0 && chunkEndSec > durationSec - fadeOutSec;
  if (!inFadeIn && !inFadeOut) return;

  for (let i = 0; i < frameCount; i++) {
    const localSec = chunkStartSec + i / sampleRate;
    const gain = computeFadeEnvelope(localSec, durationSec, fadeInSec, fadeOutSec);
    if (gain === 1) continue;
    for (let c = 0; c < channels; c++) {
      planar[c * frameCount + i] *= gain;
    }
  }
}

export function formatTrimBadge(range: TrimRange): string {
  const dur = Math.round(range.duration);
  return `${formatClock(range.start)} – ${formatClock(range.end)} · ${dur} dtk`;
}

/**
 * Maps a clip-local timestamp back to the original song timeline so lyric & FFT
 * lookups remain strictly synchronized without mutating .LRC timestamps.
 */
export function clipTimeToSongTime(localSec: number, trimStart: number): number {
  return Math.max(0, trimStart + Math.max(0, localSec));
}
