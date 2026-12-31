import type {
  ClipTransform,
  ImageStyleSettings,
  Keyframe,
  KeyframeEasing,
  KeyframeProperty,
} from "../types/videoEditor.ts";

let kfSeq = 1;
function nextKeyframeId(): string {
  kfSeq += 1;
  return `kf_${Date.now().toString(36)}_${kfSeq.toString(36)}`;
}

export interface KeyframePropertyMeta {
  property: KeyframeProperty;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  group: "transform" | "audio" | "color" | "effect" | "mask";
}

export const KEYFRAME_PROPERTIES: KeyframePropertyMeta[] = [
  { property: "positionX", label: "Position X", min: -1920, max: 1920, step: 1, unit: "px", group: "transform" },
  { property: "positionY", label: "Position Y", min: -1080, max: 1080, step: 1, unit: "px", group: "transform" },
  { property: "scaleX", label: "Scale X", min: 0.1, max: 4, step: 0.05, unit: "×", group: "transform" },
  { property: "scaleY", label: "Scale Y", min: 0.1, max: 4, step: 0.05, unit: "×", group: "transform" },
  { property: "rotation", label: "Rotation", min: -360, max: 360, step: 1, unit: "°", group: "transform" },
  { property: "opacity", label: "Opacity", min: 0, max: 1, step: 0.02, unit: "", group: "transform" },
  { property: "volume", label: "Volume", min: 0, max: 2, step: 0.05, unit: "×", group: "audio" },
  { property: "blur", label: "Blur", min: 0, max: 30, step: 0.5, unit: "px", group: "color" },
  { property: "brightness", label: "Brightness", min: -100, max: 100, step: 1, unit: "", group: "color" },
  { property: "contrast", label: "Contrast", min: -100, max: 100, step: 1, unit: "", group: "color" },
  { property: "saturation", label: "Saturation", min: -100, max: 100, step: 1, unit: "", group: "color" },
  { property: "effectIntensity", label: "Effect Intensity", min: 0, max: 2, step: 0.05, unit: "", group: "effect" },
  { property: "maskScale", label: "Mask Scale", min: 0.3, max: 1.6, step: 0.05, unit: "×", group: "mask" },
  { property: "maskFeather", label: "Mask Feather", min: 0, max: 100, step: 1, unit: "px", group: "mask" },
  { property: "maskOffsetX", label: "Mask Offset X", min: -0.5, max: 0.5, step: 0.02, unit: "", group: "mask" },
  { property: "maskOffsetY", label: "Mask Offset Y", min: -0.5, max: 0.5, step: 0.02, unit: "", group: "mask" },
  { property: "maskX", label: "Mask Pos X", min: -0.5, max: 0.5, step: 0.02, unit: "", group: "mask" },
  { property: "maskY", label: "Mask Pos Y", min: -0.5, max: 0.5, step: 0.02, unit: "", group: "mask" },
  { property: "maskWidth", label: "Mask Width", min: 0.1, max: 1.5, step: 0.02, unit: "", group: "mask" },
  { property: "maskHeight", label: "Mask Height", min: 0.1, max: 1.5, step: 0.02, unit: "", group: "mask" },
  { property: "maskRotation", label: "Mask Rotation", min: -180, max: 180, step: 1, unit: "°", group: "mask" },
  { property: "maskExpansion", label: "Mask Expansion", min: -100, max: 100, step: 1, unit: "px", group: "mask" },
  { property: "maskOpacity", label: "Mask Opacity", min: 0, max: 1, step: 0.02, unit: "", group: "mask" },
];

export const KEYFRAME_EASING_OPTIONS: Array<{
  id: KeyframeEasing;
  label: string;
  defaultBezier: [number, number, number, number];
}> = [
  { id: "linear", label: "Linear", defaultBezier: [0, 0, 1, 1] },
  { id: "ease_in", label: "Ease In", defaultBezier: [0.42, 0, 1, 1] },
  { id: "ease_out", label: "Ease Out", defaultBezier: [0, 0, 0.58, 1] },
  { id: "ease_in_out", label: "Ease In-Out", defaultBezier: [0.42, 0, 0.58, 1] },
  { id: "cubic_bezier", label: "Cubic Bezier", defaultBezier: [0.22, 1, 0.36, 1] },
  { id: "custom", label: "Custom Easing", defaultBezier: [0.34, 1.56, 0.64, 1] },
];

/**
 * Evaluates a cubic bezier curve y(t) for normalized progress x in [0, 1]
 * using Newton-Raphson iteration with bisection fallback.
 */
export function evaluateCubicBezier(
  x: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const target = Math.max(0, Math.min(1, x));
  if (target === 0 || target === 1) return target;

  const sampleX = (t: number) =>
    3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t;
  const sampleY = (t: number) =>
    3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
  const sampleDX = (t: number) =>
    3 * (1 - t) * (1 - t) * x1 + 6 * (1 - t) * t * (x2 - x1) + 3 * t * t * (1 - x2);

  let lo = 0;
  let hi = 1;
  let t = target;

  for (let i = 0; i < 8; i++) {
    const err = sampleX(t) - target;
    if (Math.abs(err) < 1e-5) break;
    if (err > 0) hi = t;
    else lo = t;
    const dx = sampleDX(t);
    if (Math.abs(dx) < 1e-5) {
      t = (lo + hi) / 2;
    } else {
      const next = t - err / dx;
      t = next >= lo && next <= hi ? next : (lo + hi) / 2;
    }
  }

  return sampleY(t);
}

export function applyEasing(
  progress: number,
  easing: KeyframeEasing,
  bezier?: [number, number, number, number],
): number {
  const t = Math.max(0, Math.min(1, progress));
  switch (easing) {
    case "ease_in":
      return t * t * t;
    case "ease_out":
      return 1 - Math.pow(1 - t, 3);
    case "ease_in_out":
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    case "cubic_bezier": {
      const [x1, y1, x2, y2] = bezier ?? [0.22, 1, 0.36, 1];
      return evaluateCubicBezier(t, x1, y1, x2, y2);
    }
    case "custom": {
      const [x1, y1, x2, y2] = bezier ?? [0.34, 1.56, 0.64, 1];
      return evaluateCubicBezier(t, x1, y1, x2, y2);
    }
    case "linear":
    default:
      return t;
  }
}

export function evaluateKeyframeProperty(
  keyframes: Keyframe[] | undefined,
  property: KeyframeProperty,
  localTimeSec: number,
  fallbackValue: number,
): number {
  if (!keyframes || keyframes.length === 0) return fallbackValue;
  const track = keyframes
    .filter((k) => k.property === property)
    .sort((a, b) => a.timeSec - b.timeSec);
  if (track.length === 0) return fallbackValue;
  if (track.length === 1) return track[0].value;
  if (localTimeSec <= track[0].timeSec) return track[0].value;
  const last = track[track.length - 1];
  if (localTimeSec >= last.timeSec) return last.value;

  for (let i = 0; i < track.length - 1; i++) {
    const a = track[i];
    const b = track[i + 1];
    if (localTimeSec >= a.timeSec && localTimeSec <= b.timeSec) {
      const span = b.timeSec - a.timeSec;
      if (span <= 1e-6) return b.value;
      const rawT = (localTimeSec - a.timeSec) / span;
      const eased = applyEasing(rawT, a.easing, a.bezier);
      return a.value + (b.value - a.value) * eased;
    }
  }
  return fallbackValue;
}

export function upsertKeyframe(
  keyframes: Keyframe[] | undefined,
  params: {
    property: KeyframeProperty;
    timeSec: number;
    value: number;
    easing: KeyframeEasing;
    bezier?: [number, number, number, number];
  },
): Keyframe[] {
  const list = [...(keyframes ?? [])];
  const roundedTime = Math.max(0, Number(params.timeSec.toFixed(3)));
  const existingIdx = list.findIndex(
    (k) => k.property === params.property && Math.abs(k.timeSec - roundedTime) < 0.04,
  );
  if (existingIdx >= 0) {
    list[existingIdx] = {
      ...list[existingIdx],
      value: params.value,
      easing: params.easing,
      bezier: params.bezier ?? list[existingIdx].bezier,
    };
  } else {
    list.push({
      id: nextKeyframeId(),
      property: params.property,
      timeSec: roundedTime,
      value: params.value,
      easing: params.easing,
      bezier: params.bezier,
    });
  }
  return list.sort((a, b) => a.timeSec - b.timeSec);
}

export function deleteKeyframe(keyframes: Keyframe[] | undefined, keyframeId: string): Keyframe[] {
  return (keyframes ?? []).filter((k) => k.id !== keyframeId);
}

export function moveKeyframe(
  keyframes: Keyframe[] | undefined,
  keyframeId: string,
  nextTimeSec: number,
  clipDurationSec: number,
): Keyframe[] {
  const clamped = Math.max(0, Math.min(Math.max(0, clipDurationSec), Number(nextTimeSec.toFixed(3))));
  return (keyframes ?? [])
    .map((k) => (k.id === keyframeId ? { ...k, timeSec: clamped } : k))
    .sort((a, b) => a.timeSec - b.timeSec);
}

export function pasteKeyframesAtTime(
  existing: Keyframe[] | undefined,
  copied: Keyframe[],
  targetLocalTimeSec: number,
  clipDurationSec: number,
): Keyframe[] {
  if (copied.length === 0) return existing ?? [];
  const minT = Math.min(...copied.map((k) => k.timeSec));
  let result = [...(existing ?? [])];
  for (const k of copied) {
    const nextT = Math.max(0, Math.min(clipDurationSec, targetLocalTimeSec + (k.timeSec - minT)));
    result = upsertKeyframe(result, {
      property: k.property,
      timeSec: nextT,
      value: k.value,
      easing: k.easing,
      bezier: k.bezier,
    });
  }
  return result;
}

export function evaluateKenBurnsTransform(
  base: ClipTransform,
  style: ImageStyleSettings | undefined,
  localTimeSec: number,
  durationSec: number,
): { scaleX: number; scaleY: number; positionX: number; positionY: number } {
  if (!style?.kenBurnsEnabled) {
    return {
      scaleX: base.scaleX,
      scaleY: base.scaleY,
      positionX: base.positionX,
      positionY: base.positionY,
    };
  }
  const p = durationSec > 0 ? Math.max(0, Math.min(1, localTimeSec / durationSec)) : 0;
  // Smooth ease-in-out curve for cinematic pan & zoom
  const s = p * p * (3 - 2 * p);
  const scaleMul = style.kenBurnsStartScale + (style.kenBurnsEndScale - style.kenBurnsStartScale) * s;
  const dx = style.kenBurnsStartX + (style.kenBurnsEndX - style.kenBurnsStartX) * s;
  const dy = style.kenBurnsStartY + (style.kenBurnsEndY - style.kenBurnsStartY) * s;
  return {
    scaleX: base.scaleX * scaleMul,
    scaleY: base.scaleY * scaleMul,
    positionX: base.positionX + dx,
    positionY: base.positionY + dy,
  };
}
