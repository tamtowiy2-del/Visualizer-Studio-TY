/**
 * Centralized, frame-accurate timeline clock utilities for Professional Video Editor Mode.
 * Pure TypeScript so it runs identically in browser and Node unit tests.
 */

export function sanitizeFps(fps: number): number {
  if (!Number.isFinite(fps) || fps <= 0) return 30;
  return Math.max(1, Math.min(120, Math.round(fps)));
}

export function secondsToFrame(timeSec: number, fps: number): number {
  const safeFps = sanitizeFps(fps);
  if (!Number.isFinite(timeSec) || timeSec <= 0) return 0;
  return Math.round(timeSec * safeFps);
}

export function frameToSeconds(frame: number, fps: number): number {
  const safeFps = sanitizeFps(fps);
  if (!Number.isFinite(frame) || frame <= 0) return 0;
  return Math.round(frame) / safeFps;
}

export function snapToFrame(timeSec: number, fps: number): number {
  return frameToSeconds(secondsToFrame(timeSec, fps), fps);
}

export function clampTime(timeSec: number, minSec: number, maxSec: number): number {
  const lo = Number.isFinite(minSec) ? minSec : 0;
  const hi = Number.isFinite(maxSec) ? Math.max(lo, maxSec) : lo;
  if (!Number.isFinite(timeSec)) return lo;
  return Math.max(lo, Math.min(hi, timeSec));
}

export function stepFrame(timeSec: number, deltaFrames: number, fps: number, maxSec: number): number {
  const safeFps = sanitizeFps(fps);
  const currentFrame = secondsToFrame(timeSec, safeFps);
  const nextFrame = Math.max(0, currentFrame + Math.round(deltaFrames));
  const nextSec = nextFrame / safeFps;
  return Math.min(Math.max(0, maxSec), nextSec);
}

/**
 * Formats timeline time as SMPTE-style non-drop timecode `HH:MM:SS:FF`.
 */
export function formatTimecode(timeSec: number, fps: number): string {
  const safeFps = sanitizeFps(fps);
  const totalFrames = secondsToFrame(Math.max(0, timeSec), safeFps);
  const ff = totalFrames % safeFps;
  const totalSeconds = Math.floor(totalFrames / safeFps);
  const ss = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const mm = totalMinutes % 60;
  const hh = Math.floor(totalMinutes / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(hh)}:${pad(mm)}:${pad(ss)}:${pad(ff)}`;
}

export function formatRulerTime(timeSec: number): string {
  const clamped = Math.max(0, timeSec);
  const totalSec = Math.floor(clamped);
  const mm = Math.floor(totalSec / 60);
  const ss = totalSec % 60;
  const frac = Math.round((clamped - totalSec) * 10);
  if (frac > 0 && frac < 10) {
    return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}.${frac}`;
  }
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

export function chooseRulerStep(pixelsPerSec: number): {
  majorSec: number;
  minorDivisions: number;
} {
  if (pixelsPerSec >= 240) return { majorSec: 0.5, minorDivisions: 5 };
  if (pixelsPerSec >= 120) return { majorSec: 1, minorDivisions: 4 };
  if (pixelsPerSec >= 55) return { majorSec: 2, minorDivisions: 4 };
  if (pixelsPerSec >= 28) return { majorSec: 5, minorDivisions: 5 };
  if (pixelsPerSec >= 14) return { majorSec: 10, minorDivisions: 5 };
  if (pixelsPerSec >= 6) return { majorSec: 30, minorDivisions: 6 };
  return { majorSec: 60, minorDivisions: 6 };
}

/**
 * Computes source media timestamp for a clip at a given timeline playhead time,
 * accounting for speed, reverse, and freeze frame.
 */
export function resolveClipSourceTime(params: {
  timelineTimeSec: number;
  startTime: number;
  duration: number;
  sourceIn: number;
  sourceOut: number;
  speed: number;
  reverse: boolean;
  freezeFrame: boolean;
  freezeAtSec: number;
}): number {
  if (params.freezeFrame) {
    return Math.max(0, params.freezeAtSec);
  }
  const safeSpeed = Number.isFinite(params.speed) && params.speed > 0 ? params.speed : 1;
  const localTime = Math.max(0, Math.min(params.duration, params.timelineTimeSec - params.startTime));
  const rawOffset = localTime * safeSpeed;
  const span = Math.max(0, params.sourceOut - params.sourceIn);
  const clampedOffset = span > 0 ? Math.min(span, rawOffset) : rawOffset;
  if (params.reverse) {
    return Math.max(params.sourceIn, params.sourceOut - clampedOffset);
  }
  return params.sourceIn + clampedOffset;
}
