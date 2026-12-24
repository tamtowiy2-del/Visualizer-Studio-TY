import type {
  AspectRatio,
  BgBeatMotion,
  ColorMode,
  ExportResolution,
  LogoBeatMotion,
} from "../types/studio";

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

export interface BeatOnsetState {
  kickAvg: number;
  kickSlowAvg: number;
  kickFluxAvg: number;
  prevKickEnergy: number;
  snareAvg: number;
  prevSnareEnergy: number;
  beatImpulse: number;
  snareImpulse: number;
  beatPolarity: number;
  lastBeatElapsed: number;
  lastSnareElapsed: number;
}

export interface BeatOnsetResult {
  beatTriggered: boolean;
  snareTriggered: boolean;
  rawKick: number;
  kickFlux: number;
  bassPulse: number;
}

export function createBeatOnsetState(): BeatOnsetState {
  return {
    kickAvg: 0,
    kickSlowAvg: 0,
    kickFluxAvg: 0,
    prevKickEnergy: 0,
    snareAvg: 0,
    prevSnareEnergy: 0,
    beatImpulse: 0,
    snareImpulse: 0,
    beatPolarity: 1,
    lastBeatElapsed: -1,
    lastSnareElapsed: -1,
  };
}

/**
 * Adaptive kick + snare onset detector combining narrow sub-bass/kick energy
 * with positive frame-to-frame spectral flux. Reliable on compressed pop/rock/EDM
 * tracks, quiet ballads, and high visualizer smoothing values.
 */
export function updateBeatOnsetDetector(
  tracker: BeatOnsetState,
  freqData: Uint8Array,
  params: {
    isPlaying: boolean;
    dt: number;
    elapsedSec: number;
    beatSensitivity: number;
    bassSensitivity: number;
  }
): BeatOnsetResult {
  const dt = Math.max(0.001, Math.min(0.1, params.dt));
  const beatSens = Math.max(0.5, Math.min(2.5, params.beatSensitivity));
  const bassSens = Math.max(0.4, Math.min(2.5, params.bassSensitivity));

  // Narrow kick-focused bands (approx. 40Hz–380Hz on 512 FFT @ 44.1/48kHz)
  const rawSub = extractBandEnergy(freqData, 0, 0.048, bassSens * (0.8 + beatSens * 0.35));
  const rawKickPunch = extractBandEnergy(freqData, 0.012, 0.105, bassSens * (0.72 + beatSens * 0.3));
  const rawKick = Math.min(1.5, Math.max(rawSub, rawKickPunch * 0.96));
  const rawSnare = extractBandEnergy(freqData, 0.12, 0.32, 0.78 + beatSens * 0.32);

  // Positive spectral flux detects sharp kick hits even in brickwall-mastered music
  const kickFlux = Math.max(0, rawKick - tracker.prevKickEnergy);
  const snareFlux = Math.max(0, rawSnare - tracker.prevSnareEnergy);
  tracker.prevKickEnergy = rawKick;
  tracker.prevSnareEnergy = rawSnare;

  let beatTriggered = false;
  let snareTriggered = false;
  let bassPulse = 0;

  if (params.isPlaying && (rawKick > 0.012 || rawSnare > 0.015)) {
    // Fast baseline follows phrase loudness; slow baseline tracks overall track loudness
    tracker.kickAvg =
      tracker.kickAvg === 0 ? rawKick * 0.8 : tracker.kickAvg * 0.9 + rawKick * 0.1;
    tracker.kickSlowAvg =
      tracker.kickSlowAvg === 0
        ? rawKick * 0.78
        : tracker.kickSlowAvg * 0.975 + rawKick * 0.025;
    tracker.kickFluxAvg =
      tracker.kickFluxAvg === 0
        ? Math.max(0.015, kickFlux * 0.85)
        : tracker.kickFluxAvg * 0.88 + kickFlux * 0.12;

    const sinceLastBeat = params.elapsedSec - tracker.lastBeatElapsed;
    const energyRatio = Math.max(1.03, 1.19 - beatSens * 0.075);
    const energyThresh = Math.max(0.045, tracker.kickAvg * energyRatio + 0.008 / beatSens);
    const fluxThresh = Math.max(0.022 / beatSens, tracker.kickFluxAvg * Math.max(1.18, 1.75 - beatSens * 0.25));

    const energyHit = rawKick > energyThresh;
    const fluxHit = rawKick > 0.045 && kickFlux > fluxThresh && rawKick >= tracker.kickAvg * 0.92;

    if ((energyHit || fluxHit) && sinceLastBeat >= 0.145) {
      const overEnergy = Math.max(0, rawKick - tracker.kickAvg);
      const hitStrength = Math.max(
        0.38,
        Math.min(
          1,
          (0.46 + overEnergy * 2.9 + kickFlux * 3.8) * (0.72 + beatSens * 0.28)
        )
      );
      tracker.beatImpulse = Math.max(tracker.beatImpulse, hitStrength);
      tracker.beatPolarity = -tracker.beatPolarity;
      tracker.lastBeatElapsed = params.elapsedSec;
      beatTriggered = true;
    }

    // Continuous rhythmic bass envelope relative to slow track baseline
    const surge = Math.max(0, rawKick - tracker.kickSlowAvg * 0.62);
    bassPulse = Math.max(0, Math.min(1, rawKick * 0.45 + surge * 1.65));

    // Snare / clap transient onset
    tracker.snareAvg =
      tracker.snareAvg === 0 ? rawSnare * 0.82 : tracker.snareAvg * 0.9 + rawSnare * 0.1;
    const snareThresh = Math.max(0.06, tracker.snareAvg * (1.22 - beatSens * 0.07) + 0.012);
    const snareHit =
      rawSnare > snareThresh || (rawSnare > 0.06 && snareFlux > Math.max(0.032 / beatSens, tracker.snareAvg * 0.22));
    if (snareHit && params.elapsedSec - tracker.lastSnareElapsed >= 0.12) {
      const snareStrength = Math.max(
        0.3,
        Math.min(1, 0.42 + Math.max(0, rawSnare - tracker.snareAvg) * 2.4 + snareFlux * 2.8)
      );
      tracker.snareImpulse = Math.max(tracker.snareImpulse, snareStrength);
      tracker.lastSnareElapsed = params.elapsedSec;
      snareTriggered = true;
    }
  } else if (!params.isPlaying) {
    tracker.kickAvg *= 0.9;
    tracker.kickSlowAvg *= 0.94;
    tracker.kickFluxAvg *= 0.9;
    tracker.snareAvg *= 0.9;
  }

  tracker.beatImpulse *= Math.exp(-dt * 6.8);
  if (tracker.beatImpulse < 0.002) tracker.beatImpulse = 0;
  tracker.snareImpulse *= Math.exp(-dt * 10.5);
  if (tracker.snareImpulse < 0.002) tracker.snareImpulse = 0;

  return { beatTriggered, snareTriggered, rawKick, kickFlux, bassPulse };
}

/**
 * Pure transform calculator for drum-bass reactive background motion (15 modes).
 * Guarantees overscan >= 1.07 when shaking/drifting/rotating so canvas edges stay completely hidden.
 */
export function computeBgBeatTransform(
  mode: BgBeatMotion,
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
  const energy = Math.max(impulse, bass * 0.58);

  if (mode === "none") {
    return { scale: 1, offsetX: 0, offsetY: 0, rotationRad: 0, flashAlpha: 0 };
  }

  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let rotationRad = 0;
  let flashAlpha = 0;

  if (mode === "pulse" || mode === "dynamic") {
    scale = 1 + bass * (strength * 1.4 + 0.03 * amt) + impulse * 0.055 * amt;
  }
  if (mode === "shake" || mode === "dynamic") {
    const kickScale = mode === "dynamic" ? 0.015 : 0.022;
    offsetX += polarity * energy * width * kickScale * amt;
    offsetY += -energy * height * (kickScale * 0.65) * amt;
    rotationRad += polarity * energy * 0.012 * amt;
    scale = Math.max(scale, 1.075 + energy * 0.03 * amt);
  }
  if (mode === "drift") {
    offsetX += Math.sin(elapsedSec * 2.1) * width * (0.016 + bass * 0.022) * amt + polarity * impulse * width * 0.018 * amt;
    offsetY += Math.cos(elapsedSec * 1.6) * height * (0.012 + bass * 0.018) * amt;
    scale = Math.max(scale, 1.085 + bass * Math.max(0.04, strength));
  }
  if (mode === "flash" || mode === "dynamic") {
    const flashEnergy = Math.max(impulse, Math.max(0, bass - 0.35) * 0.85);
    flashAlpha = Math.min(mode === "flash" ? 0.38 : 0.22, flashEnergy * (mode === "flash" ? 0.34 : 0.18) * amt);
    scale = Math.max(scale, 1 + impulse * 0.02 * amt);
  }
  if (mode === "zoom_in_kick") {
    scale = 1.03 + bass * 0.03 * amt + impulse * 0.095 * amt;
  } else if (mode === "zoom_out_kick") {
    scale = Math.max(1.01, 1.12 - impulse * 0.085 * amt + bass * 0.02);
  } else if (mode === "sway_lr") {
    offsetX = Math.sin(elapsedSec * 2.6) * width * (0.014 + energy * 0.026) * amt + polarity * impulse * width * 0.012 * amt;
    scale = Math.max(scale, 1.095 + energy * 0.02 * amt);
  } else if (mode === "tilt_beat") {
    rotationRad = polarity * (impulse * 0.026 + bass * 0.012) * amt;
    scale = Math.max(scale, 1.095 + energy * 0.028 * amt);
  } else if (mode === "earthquake") {
    const hfX = Math.sin(elapsedSec * 42) * width * 0.018 * energy * amt;
    const hfY = Math.cos(elapsedSec * 37) * height * 0.018 * energy * amt;
    offsetX = hfX + polarity * impulse * width * 0.014 * amt;
    offsetY = hfY;
    rotationRad = Math.sin(elapsedSec * 29) * 0.014 * energy * amt;
    scale = Math.max(scale, 1.11 + energy * 0.038 * amt);
  } else if (mode === "strobe_soft") {
    const strobe = (0.5 + 0.5 * Math.sin(elapsedSec * 16)) * impulse;
    flashAlpha = Math.min(0.42, (strobe * 0.28 + bass * 0.14) * amt);
    scale = Math.max(scale, 1.02 + impulse * 0.035 * amt);
  } else if (mode === "float_wave") {
    offsetX = Math.sin(elapsedSec * 1.4) * width * 0.014 * amt;
    offsetY = Math.sin(elapsedSec * 2.8) * height * (0.01 + bass * 0.024) * amt - impulse * height * 0.01 * amt;
    rotationRad = Math.sin(elapsedSec * 1.2) * 0.009 * amt;
    scale = Math.max(scale, 1.09 + bass * 0.03 * amt);
  } else if (mode === "punch_up") {
    offsetY = -(impulse * 0.03 + bass * 0.012) * height * amt;
    scale = Math.max(scale, 1.085 + impulse * 0.045 * amt);
  } else if (mode === "cinema_breathe") {
    const slow = 0.5 + 0.5 * Math.sin(elapsedSec * 0.95);
    scale = 1.02 + slow * 0.045 * amt + bass * (strength + 0.025 * amt);
    offsetY = Math.sin(elapsedSec * 0.65) * height * 0.006 * amt;
    flashAlpha = Math.min(0.14, impulse * 0.09 * amt);
  }

  return { scale, offsetX, offsetY, rotationRad, flashAlpha };
}

/**
 * Pure transform calculator for drum-bass reactive logo/emblem motion (15 modes).
 */
export function computeLogoBeatTransform(
  mode: LogoBeatMotion,
  beatImpulse: number,
  smoothBass: number,
  polarity: number,
  strength: number,
  intensity: number,
  scaleUnit: number,
  elapsedSec = 0
): BeatMotionTransform {
  const impulse = Math.max(0, Math.min(1, beatImpulse));
  const bass = Math.max(0, Math.min(1, smoothBass));
  const amt = Math.max(0.2, Math.min(2.0, intensity));

  if (mode === "none") {
    return { scale: 1, offsetX: 0, offsetY: 0, rotationRad: 0, flashAlpha: 0 };
  }

  const energy = Math.max(impulse, bass * 0.6);
  let scale = 1 + bass * (strength * 1.8 + 0.045 * amt);
  let offsetX = 0;
  let offsetY = 0;
  let rotationRad = 0;
  let flashAlpha = energy * 0.42 * amt;

  if (mode === "pulse" || mode === "dynamic") {
    scale += impulse * 0.14 * amt;
  }
  if (mode === "bounce" || mode === "dynamic") {
    offsetY -= energy * 24 * scaleUnit * amt;
    scale += impulse * 0.08 * amt;
  }
  if (mode === "shake") {
    offsetX += polarity * energy * 18 * scaleUnit * amt;
    offsetY += energy * 7 * scaleUnit * amt;
    rotationRad += polarity * energy * 0.09 * amt;
    scale += impulse * 0.085 * amt;
  }
  if (mode === "swing" || mode === "dynamic") {
    rotationRad += polarity * energy * (mode === "swing" ? 0.2 : 0.1) * amt;
  }
  if (mode === "spin_kick") {
    rotationRad += (impulse * 0.34 + bass * 0.12) * amt;
    scale += impulse * 0.08 * amt;
  }
  if (mode === "heartbeat") {
    const doubleBeat = Math.max(impulse, Math.pow(Math.max(0, Math.sin(elapsedSec * 7.2)), 4) * bass * 0.85);
    scale += doubleBeat * 0.21 * amt;
    flashAlpha = Math.max(flashAlpha, doubleBeat * 0.62 * amt);
  } else if (mode === "zoom_snap") {
    scale = 1 + Math.pow(impulse, 0.72) * 0.26 * amt + bass * 0.04 * amt;
  } else if (mode === "wobble") {
    const w = Math.sin(elapsedSec * 14) * energy;
    offsetX = w * 14 * scaleUnit * amt;
    rotationRad = w * 0.14 * amt;
    scale += impulse * 0.09 * amt;
  } else if (mode === "float_beat") {
    offsetY = Math.sin(elapsedSec * 2.2) * 12 * scaleUnit * amt - impulse * 18 * scaleUnit * amt;
    offsetX = Math.cos(elapsedSec * 1.3) * 6 * scaleUnit * amt;
    scale += bass * 0.04 * amt + impulse * 0.05 * amt;
  } else if (mode === "pendulum") {
    rotationRad = Math.sin(elapsedSec * 3.1) * (0.14 + bass * 0.14) * amt + polarity * impulse * 0.09 * amt;
    offsetX = Math.sin(elapsedSec * 3.1) * 14 * scaleUnit * amt;
  } else if (mode === "tilt_pop") {
    rotationRad = polarity * (impulse * 0.18 + bass * 0.05) * amt;
    scale += impulse * 0.16 * amt;
    offsetY -= impulse * 10 * scaleUnit * amt;
  } else if (mode === "orbit_kick") {
    const orbitR = (6 + energy * 18) * scaleUnit * amt;
    const ang = elapsedSec * 3.6 + polarity * impulse * 0.6;
    offsetX = Math.cos(ang) * orbitR;
    offsetY = Math.sin(ang) * orbitR * 0.7;
    scale += impulse * 0.07 * amt;
  } else if (mode === "slam_down") {
    offsetY = (impulse * 22 - bass * 6) * scaleUnit * amt;
    scale += impulse * 0.12 * amt;
  }

  return { scale, offsetX, offsetY, rotationRad, flashAlpha: Math.min(0.75, flashAlpha) };
}

/**
 * Relative luminance (0 = pure black, 1 = pure white) for contrast-aware canvas text.
 */
export function getColorLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const srgb = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

/**
 * Automatically adapts default near-white text to dark ink when video theme is light.
 */
export function ensureReadableTextColor(
  preferredColor: string,
  isLightSurface: boolean,
  darkFallback = "#0f172a",
  lightFallback = "#f8fafc"
): string {
  const lum = getColorLuminance(preferredColor);
  if (isLightSurface && lum > 0.62) return darkFallback;
  if (!isLightSurface && lum < 0.14) return lightFallback;
  return preferredColor;
}

