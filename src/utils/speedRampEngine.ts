import type {
  EditorClip,
  SpeedInterpolationMode,
  SpeedRampPoint,
  SpeedRampPreset,
} from "../types/videoEditor.ts";
import { snapToFrame } from "./timelineClock.ts";

export interface SpeedRampPresetDef {
  id: SpeedRampPreset;
  label: string;
  description: string;
  points: SpeedRampPoint[];
}

export const SPEED_RAMP_PRESETS: SpeedRampPresetDef[] = [
  {
    id: "normal",
    label: "Normal (1×)",
    description: "Kecepatan konstan normal",
    points: [
      { t: 0, speed: 1 },
      { t: 1, speed: 1 },
    ],
  },
  {
    id: "slow_mo",
    label: "Slow Motion (0.5×)",
    description: "Gerak lambat halus menyeluruh",
    points: [
      { t: 0, speed: 0.5 },
      { t: 1, speed: 0.5 },
    ],
  },
  {
    id: "fast_mo",
    label: "Fast Motion (2×)",
    description: "Gerak cepat menyeluruh",
    points: [
      { t: 0, speed: 2 },
      { t: 1, speed: 2 },
    ],
  },
  {
    id: "montage",
    label: "Montage",
    description: "Cepat → lambat dramatis → cepat",
    points: [
      { t: 0, speed: 2.2 },
      { t: 0.3, speed: 2.2 },
      { t: 0.5, speed: 0.4 },
      { t: 0.72, speed: 0.4 },
      { t: 1, speed: 2.4 },
    ],
  },
  {
    id: "hero_slow",
    label: "Hero Moment",
    description: "Normal lalu slow-mo di tengah",
    points: [
      { t: 0, speed: 1.2 },
      { t: 0.35, speed: 0.35 },
      { t: 0.65, speed: 0.35 },
      { t: 1, speed: 1.5 },
    ],
  },
  {
    id: "ramp_up",
    label: "Ramp Up",
    description: "Makin lama makin cepat",
    points: [
      { t: 0, speed: 0.5 },
      { t: 0.5, speed: 1.2 },
      { t: 1, speed: 3.0 },
    ],
  },
  {
    id: "ramp_down",
    label: "Ramp Down",
    description: "Cepat lalu melambat halus",
    points: [
      { t: 0, speed: 3.0 },
      { t: 0.5, speed: 1.2 },
      { t: 1, speed: 0.45 },
    ],
  },
  {
    id: "custom",
    label: "Custom Curve",
    description: "Atur titik kecepatan manual",
    points: [
      { t: 0, speed: 1 },
      { t: 0.5, speed: 2 },
      { t: 1, speed: 0.5 },
    ],
  },
];

export const INTERPOLATION_MODE_OPTIONS: Array<{
  id: SpeedInterpolationMode;
  label: string;
}> = [
  { id: "sampling", label: "Frame Sampling" },
  { id: "blending", label: "Frame Blending" },
  { id: "optical_flow_approx", label: "Optical Flow (Non-AI Motion Blend)" },
];

export function sortRampPoints(points?: SpeedRampPoint[]): SpeedRampPoint[] {
  if (!points || points.length === 0) {
    return [
      { t: 0, speed: 1 },
      { t: 1, speed: 1 },
    ];
  }
  const sorted = points
    .map((p) => ({
      t: Math.max(0, Math.min(1, Number.isFinite(p.t) ? p.t : 0)),
      speed: Math.max(0.1, Math.min(6, Number.isFinite(p.speed) ? p.speed : 1)),
    }))
    .sort((a, b) => a.t - b.t);
  return sorted;
}

/**
 * Evaluates instantaneous playback speed along a speed ramp curve at normalized time t in [0..1].
 */
export function evaluateSpeedAtNormalizedTime(
  points: SpeedRampPoint[] | undefined,
  t: number,
  fallbackSpeed = 1,
): number {
  const safeFallback = Math.max(0.1, Math.min(6, fallbackSpeed || 1));
  if (!points || points.length === 0) return safeFallback;
  const sorted = sortRampPoints(points);
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= sorted[0].t) return sorted[0].speed;
  if (clamped >= sorted[sorted.length - 1].t) return sorted[sorted.length - 1].speed;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (clamped >= a.t && clamped <= b.t) {
      const span = b.t - a.t;
      if (span <= 1e-6) return b.speed;
      // Smoothstep easing between ramp nodes for natural speed curves
      const u = (clamped - a.t) / span;
      const eased = u * u * (3 - 2 * u);
      return a.speed + (b.speed - a.speed) * eased;
    }
  }
  return safeFallback;
}

/**
 * Computes average speed across the entire curve (used for duration recalculation).
 */
export function computeAverageRampSpeed(
  points: SpeedRampPoint[] | undefined,
  fallbackSpeed = 1,
  samples = 64,
): number {
  let sum = 0;
  for (let i = 0; i < samples; i++) {
    sum += evaluateSpeedAtNormalizedTime(points, (i + 0.5) / samples, fallbackSpeed);
  }
  return Math.max(0.1, sum / samples);
}

/**
 * Integrates the speed curve from 0..t, normalized over total integral [0..1]
 * so source media strictly starts at sourceIn (t=0) and ends at sourceOut (t=1).
 */
export function integrateSpeedCurveNormalized(
  points: SpeedRampPoint[] | undefined,
  t: number,
  fallbackSpeed = 1,
  steps = 48,
): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= 0) return 0;
  if (clamped >= 1) return 1;

  let totalArea = 0;
  let partialArea = 0;
  const dt = 1 / steps;
  for (let i = 0; i < steps; i++) {
    const mid = (i + 0.5) / steps;
    const area = evaluateSpeedAtNormalizedTime(points, mid, fallbackSpeed) * dt;
    totalArea += area;
    const segEnd = (i + 1) / steps;
    if (segEnd <= clamped) {
      partialArea += area;
    } else if (i / steps < clamped) {
      const frac = (clamped - i / steps) / dt;
      partialArea += area * frac;
    }
  }
  if (totalArea <= 1e-6) return clamped;
  return Math.max(0, Math.min(1, partialArea / totalArea));
}

export function applySpeedRampToClip(
  clip: EditorClip,
  preset: SpeedRampPreset,
  points: SpeedRampPoint[],
  fps: number,
): EditorClip {
  const sorted = sortRampPoints(points);
  const avgSpeed = computeAverageRampSpeed(sorted, clip.playback.speed);
  const sourceSpan = Math.max(0.1, clip.sourceOut - clip.sourceIn);
  const nextDuration = Math.max(1 / 30, snapToFrame(sourceSpan / avgSpeed, fps));
  return {
    ...clip,
    duration: nextDuration,
    playback: {
      ...clip.playback,
      speed: Number(avgSpeed.toFixed(2)),
      speedRampEnabled: preset !== "normal",
      speedRampPreset: preset,
      speedRampPoints: sorted,
    },
  };
}

/**
 * Resolves exact source timestamp for a clip accounting for speed ramp curves,
 * constant speed, reverse playback, freeze frame, loop, and A/V sync offset.
 */
export function resolveAdvancedClipSourceTime(
  clip: EditorClip,
  timelineTimeSec: number,
): { sourceTimeSec: number; instantaneousSpeed: number } {
  const pb = clip.playback;
  if (pb.freezeFrame) {
    return { sourceTimeSec: Math.max(0, pb.freezeAtSec), instantaneousSpeed: 0 };
  }

  const dur = Math.max(0.01, clip.duration);
  const syncOffset = Number.isFinite(pb.audioSyncOffsetSec) ? pb.audioSyncOffsetSec! : 0;
  let local = Math.max(0, timelineTimeSec - clip.startTime + syncOffset);
  if (pb.loop && dur > 0) {
    local = ((local % dur) + dur) % dur;
  } else {
    local = Math.min(dur, local);
  }
  const u = local / dur;
  const span = Math.max(0, clip.sourceOut - clip.sourceIn);

  let progress = u;
  let instSpeed = Math.max(0.1, Math.min(6, pb.speed || 1));

  if (pb.speedRampEnabled && pb.speedRampPoints && pb.speedRampPoints.length >= 2) {
    progress = integrateSpeedCurveNormalized(pb.speedRampPoints, u, instSpeed);
    instSpeed = evaluateSpeedAtNormalizedTime(pb.speedRampPoints, u, instSpeed);
  } else {
    const rawOffset = local * instSpeed;
    progress = span > 0 ? Math.min(1, rawOffset / span) : u;
  }

  const sourceTimeSec = pb.reverse
    ? Math.max(clip.sourceIn, clip.sourceOut - progress * span)
    : Math.min(clip.sourceOut, clip.sourceIn + progress * span);

  return { sourceTimeSec, instantaneousSpeed: instSpeed };
}
