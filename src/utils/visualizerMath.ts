import type { AspectRatio, ColorMode, ExportResolution } from "../types/studio";

export interface Dimensions {
  width: number;
  height: number;
}

export function getExportDimensions(
  aspectRatio: AspectRatio,
  resolution: ExportResolution
): Dimensions {
  if (resolution === "4k") {
    if (aspectRatio === "9:16") return { width: 2160, height: 3840 };
    if (aspectRatio === "1:1") return { width: 2160, height: 2160 };
    return { width: 3840, height: 2160 };
  }
  if (resolution === "2k") {
    if (aspectRatio === "9:16") return { width: 1440, height: 2560 };
    if (aspectRatio === "1:1") return { width: 1440, height: 1440 };
    return { width: 2560, height: 1440 };
  }
  if (resolution === "1080p") {
    if (aspectRatio === "9:16") return { width: 1080, height: 1920 };
    if (aspectRatio === "1:1") return { width: 1080, height: 1080 };
    return { width: 1920, height: 1080 };
  }
  if (aspectRatio === "9:16") return { width: 720, height: 1280 };
  if (aspectRatio === "1:1") return { width: 720, height: 720 };
  return { width: 1280, height: 720 };
}

export function getExportBitrate(resolution: ExportResolution): number {
  switch (resolution) {
    case "4k":
      return 32_000_000;
    case "2k":
      return 16_000_000;
    case "1080p":
      return 8_000_000;
    default:
      return 4_000_000;
  }
}

export function getExportAudioBitrate(resolution: ExportResolution): number {
  switch (resolution) {
    case "4k":
      return 320_000;
    case "2k":
      return 256_000;
    case "1080p":
      return 192_000;
    default:
      return 128_000;
  }
}

export function estimateExportSizeMb(
  resolution: ExportResolution,
  durationSeconds: number
): number {
  const safeDur = Math.max(0, Number.isFinite(durationSeconds) ? durationSeconds : 0);
  const totalBitsPerSec = getExportBitrate(resolution) + getExportAudioBitrate(resolution);
  return (totalBitsPerSec * safeDur) / (8 * 1024 * 1024);
}

export function computeCoverRect(
  sourceW: number,
  sourceH: number,
  targetW: number,
  targetH: number
): { sx: number; sy: number; sw: number; sh: number } {
  if (sourceW <= 0 || sourceH <= 0 || targetW <= 0 || targetH <= 0) {
    return { sx: 0, sy: 0, sw: Math.max(1, sourceW), sh: Math.max(1, sourceH) };
  }
  const sourceRatio = sourceW / sourceH;
  const targetRatio = targetW / targetH;

  if (sourceRatio > targetRatio) {
    const sw = sourceH * targetRatio;
    const sx = (sourceW - sw) * 0.5;
    return { sx, sy: 0, sw, sh: sourceH };
  }
  const sh = sourceW / targetRatio;
  const sy = (sourceH - sh) * 0.5;
  return { sx: 0, sy, sw: sourceW, sh };
}

export function extractBandEnergy(
  frequencyData: Uint8Array,
  startFraction: number,
  endFraction: number,
  sensitivity = 1
): number {
  const len = frequencyData.length;
  if (len === 0) return 0;
  const start = Math.max(0, Math.min(len - 1, Math.floor(len * startFraction)));
  const end = Math.max(start + 1, Math.min(len, Math.ceil(len * endFraction)));
  let sum = 0;
  for (let i = start; i < end; i += 1) {
    sum += frequencyData[i];
  }
  const avg = sum / ((end - start) * 255);
  return Math.max(0, Math.min(1.5, avg * sensitivity));
}

export function computeBassPulseScale(
  bassEnergy: number,
  pulseStrength: number,
  enabled: boolean
): number {
  if (!enabled || pulseStrength <= 0) return 1;
  const clampedEnergy = Math.max(0, Math.min(1, bassEnergy));
  return 1 + clampedEnergy * pulseStrength;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 217, g: 119, b: 6 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbaString(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

export function lerpColor(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = Math.round(a.r + (b.r - a.r) * clamped);
  const g = Math.round(a.g + (b.g - a.g) * clamped);
  const bl = Math.round(a.b + (b.b - a.b) * clamped);
  return `rgb(${r}, ${g}, ${bl})`;
}

export function samplePaletteColor(
  t: number,
  colorMode: ColorMode,
  primary: string,
  secondary: string,
  tertiary: string,
  phaseOffset = 0
): string {
  const u = Math.max(0, Math.min(1, t));
  if (colorMode === "solid") return primary;
  if (colorMode === "gradient2") return lerpColor(primary, secondary, u);
  if (colorMode === "gradient3") {
    if (u < 0.5) return lerpColor(primary, secondary, u * 2);
    return lerpColor(secondary, tertiary, (u - 0.5) * 2);
  }
  const hue = Math.round(((u * 360 + phaseOffset * 60) % 360 + 360) % 360);
  return `hsl(${hue}, 86%, 64%)`;
}

export interface BeatMotionTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  rotationRad: number;
  flashAlpha: number;
}

/**
 * Pure transform calculator for drum-bass reactive background motion.
 * Guarantees overscan >= 1.05 when shaking/drifting so canvas edges stay completely hidden.
 */
export function computeBgBeatTransform(
  mode: "none" | "pulse" | "shake" | "drift" | "flash" | "dynamic",
  beatImpulse: number,
  smoothBass: number,
  polarity: number,
  strength: number,
  intensity: number,
  width: number,
  height: number,
  elapsedSec: number
): BeatMotionTransform {
  const impulse = Math.max(0, Math.min(1, beatImpulse));
  const bass = Math.max(0, Math.min(1, smoothBass));
  const amt = Math.max(0.2, Math.min(2.0, intensity));

  if (mode === "none") {
    return { scale: 1, offsetX: 0, offsetY: 0, rotationRad: 0, flashAlpha: 0 };
  }

  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let rotationRad = 0;
  let flashAlpha = 0;

  if (mode === "pulse" || mode === "dynamic") {
    scale = 1 + bass * strength + impulse * 0.028 * amt;
  }
  if (mode === "shake" || mode === "dynamic") {
    const kickScale = mode === "dynamic" ? 0.011 : 0.016;
    offsetX += polarity * impulse * width * kickScale * amt;
    offsetY += -impulse * height * (kickScale * 0.65) * amt;
    rotationRad += polarity * impulse * 0.0085 * amt;
    scale = Math.max(scale, 1.055 + impulse * 0.02 * amt);
  }
  if (mode === "drift") {
    offsetX += Math.sin(elapsedSec * 1.8) * width * (0.014 + bass * 0.018) * amt + polarity * impulse * width * 0.012 * amt;
    offsetY += Math.cos(elapsedSec * 1.4) * height * (0.01 + bass * 0.014) * amt;
    scale = Math.max(scale, 1.07 + bass * strength);
  }
  if (mode === "flash" || mode === "dynamic") {
    flashAlpha = Math.min(mode === "flash" ? 0.28 : 0.16, impulse * (mode === "flash" ? 0.24 : 0.13) * amt);
  }

  return { scale, offsetX, offsetY, rotationRad, flashAlpha };
}

/**
 * Pure transform calculator for drum-bass reactive logo/emblem motion.
 */
export function computeLogoBeatTransform(
  mode: "none" | "pulse" | "bounce" | "shake" | "swing" | "spin_kick" | "dynamic",
  beatImpulse: number,
  smoothBass: number,
  polarity: number,
  strength: number,
  intensity: number,
  scaleUnit: number
): BeatMotionTransform {
  const impulse = Math.max(0, Math.min(1, beatImpulse));
  const bass = Math.max(0, Math.min(1, smoothBass));
  const amt = Math.max(0.2, Math.min(2.0, intensity));

  if (mode === "none") {
    return { scale: 1, offsetX: 0, offsetY: 0, rotationRad: 0, flashAlpha: 0 };
  }

  let scale = 1 + bass * strength * 1.25;
  let offsetX = 0;
  let offsetY = 0;
  let rotationRad = 0;
  let flashAlpha = impulse * 0.35 * amt;

  if (mode === "pulse" || mode === "dynamic") {
    scale += impulse * 0.095 * amt;
  }
  if (mode === "bounce" || mode === "dynamic") {
    offsetY -= impulse * 18 * scaleUnit * amt;
    scale += impulse * 0.055 * amt;
  }
  if (mode === "shake") {
    offsetX += polarity * impulse * 14 * scaleUnit * amt;
    offsetY += impulse * 5 * scaleUnit * amt;
    rotationRad += polarity * impulse * 0.065 * amt;
    scale += impulse * 0.06 * amt;
  }
  if (mode === "swing" || mode === "dynamic") {
    rotationRad += polarity * impulse * (mode === "swing" ? 0.14 : 0.075) * amt;
  }
  if (mode === "spin_kick") {
    rotationRad += impulse * 0.22 * amt;
    scale += impulse * 0.06 * amt;
  }

  return { scale, offsetX, offsetY, rotationRad, flashAlpha: Math.min(0.65, flashAlpha) };
}
