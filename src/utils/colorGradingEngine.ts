import {
  createDefaultColorGrading,
  type ColorGradePreset,
  type ColorGradingSettings,
  type RGBTriple,
} from "../types/videoEditor.ts";

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/**
 * Parses standard Adobe `.cube` 3D LUT text into flattened RGB float array.
 */
export function parseCubeLut(cubeText: string, fallbackName = "Custom LUT"): {
  lutSize: number;
  lutData: number[];
  lutName: string;
} | null {
  const lines = cubeText.split(/\r?\n/);
  let lutSize = 0;
  let lutName = fallbackName;
  const values: number[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("TITLE")) {
      const m = line.match(/TITLE\s+"?([^"]+)"?/i);
      if (m?.[1]) lutName = m[1].trim();
      continue;
    }
    if (line.startsWith("LUT_3D_SIZE")) {
      const n = Number(line.split(/\s+/)[1]);
      if (Number.isFinite(n) && n >= 2 && n <= 65) lutSize = Math.round(n);
      continue;
    }
    if (/^(LUT_1D_SIZE|DOMAIN_MIN|DOMAIN_MAX)/i.test(line)) {
      continue;
    }
    const parts = line.split(/\s+/);
    if (parts.length >= 3) {
      const r = Number(parts[0]);
      const g = Number(parts[1]);
      const b = Number(parts[2]);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        values.push(clamp01(r), clamp01(g), clamp01(b));
      }
    }
  }

  if (lutSize < 2) return null;
  const expected = lutSize * lutSize * lutSize * 3;
  if (values.length < expected) return null;
  return {
    lutSize,
    lutData: values.slice(0, expected),
    lutName,
  };
}

/**
 * Evaluates a quadratic tone curve using [low, mid, high] offsets in [-1, 1].
 */
export function evaluateToneCurve(x: number, curve: RGBTriple): number {
  const t = clamp01(x);
  const [low, mid, high] = curve;
  // Smooth basis centered around 0.18 (shadows), 0.5 (midtones), 0.85 (highlights)
  const wLow = Math.pow(1 - t, 2);
  const wMid = 2 * t * (1 - t);
  const wHigh = t * t;
  const offset = wLow * low * 0.45 + wMid * mid * 0.5 + wHigh * high * 0.45;
  return clamp01(t + offset);
}

/**
 * Samples a 3D LUT using trilinear interpolation.
 */
export function sampleCubeLut(
  r: number,
  g: number,
  b: number,
  lutSize: number,
  lutData: number[],
): RGBTriple {
  const maxIdx = lutSize - 1;
  const rf = clamp01(r) * maxIdx;
  const gf = clamp01(g) * maxIdx;
  const bf = clamp01(b) * maxIdx;
  const r0 = Math.floor(rf);
  const g0 = Math.floor(gf);
  const b0 = Math.floor(bf);
  const r1 = Math.min(maxIdx, r0 + 1);
  const g1 = Math.min(maxIdx, g0 + 1);
  const b1 = Math.min(maxIdx, b0 + 1);
  const dr = rf - r0;
  const dg = gf - g0;
  const db = bf - b0;

  const at = (ri: number, gi: number, bi: number): RGBTriple => {
    const idx = (bi * lutSize * lutSize + gi * lutSize + ri) * 3;
    return [lutData[idx] ?? 0, lutData[idx + 1] ?? 0, lutData[idx + 2] ?? 0];
  };

  const lerp = (a: number, bVal: number, t: number) => a + (bVal - a) * t;
  const c000 = at(r0, g0, b0);
  const c100 = at(r1, g0, b0);
  const c010 = at(r0, g1, b0);
  const c110 = at(r1, g1, b0);
  const c001 = at(r0, g0, b1);
  const c101 = at(r1, g0, b1);
  const c011 = at(r0, g1, b1);
  const c111 = at(r1, g1, b1);

  const out: RGBTriple = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const c00 = lerp(c000[ch], c100[ch], dr);
    const c10 = lerp(c010[ch], c110[ch], dr);
    const c01 = lerp(c001[ch], c101[ch], dr);
    const c11 = lerp(c011[ch], c111[ch], dr);
    const c0 = lerp(c00, c10, dg);
    const c1 = lerp(c01, c11, dg);
    out[ch] = clamp01(lerp(c0, c1, db));
  }
  return out;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hueToRgb(p: number, q: number, t: number): number {
  let x = t;
  if (x < 0) x += 1;
  if (x > 1) x -= 1;
  if (x < 1 / 6) return p + (q - p) * 6 * x;
  if (x < 1 / 2) return q;
  if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number): RGBTriple {
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hueToRgb(p, q, h + 1 / 3), hueToRgb(p, q, h), hueToRgb(p, q, h - 1 / 3)];
}

export function isColorGradingActive(grade: ColorGradingSettings | undefined): boolean {
  if (!grade || !grade.enabled) return false;
  return true;
}

/**
 * Applies full non-destructive Color Correction & Grading pipeline onto raw RGBA pixel buffer.
 * Supports Exposure, Brightness, Contrast, Saturation, Temperature, Tint, Highlights, Shadows,
 * Whites, Blacks, HSL, RGB Curves, Lift/Gamma/Gain Color Wheels, 3D .cube LUT, Dehaze, and Grain.
 */
export function applyColorGradingToBuffer(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  grade: ColorGradingSettings,
  keyframeOverrides?: {
    brightness?: number;
    contrast?: number;
    saturation?: number;
  },
  frameSeed = 0,
): void {
  const brightness = (keyframeOverrides?.brightness ?? grade.brightness) / 100;
  const exposureMul = Math.pow(2, grade.exposure);
  const contrastVal = (keyframeOverrides?.contrast ?? grade.contrast) / 100;
  const contrastMul = Math.max(0.1, 1 + contrastVal);
  const satMul = Math.max(0, 1 + (keyframeOverrides?.saturation ?? grade.saturation) / 100);
  const temp = grade.temperature / 100;
  const tint = grade.tint / 100;
  const highlights = grade.highlights / 100;
  const shadows = grade.shadows / 100;
  const whites = grade.whites / 100;
  const blacks = grade.blacks / 100;
  const dehaze = grade.dehaze;
  const grainAmp = grade.grain * 28;
  const useHsl =
    Math.abs(grade.hslHue) > 0.5 ||
    Math.abs(grade.hslSaturation) > 0.5 ||
    Math.abs(grade.hslLuminance) > 0.5;
  const useLut = Boolean(grade.lutSize && grade.lutData && grade.lutData.length > 0);
  const useCurves =
    grade.curveMaster.some((v) => v !== 0) ||
    grade.curveRed.some((v) => v !== 0) ||
    grade.curveGreen.some((v) => v !== 0) ||
    grade.curveBlue.some((v) => v !== 0);

  const len = data.length;
  const hasGain =
    grade.gain[0] !== 0 || grade.gain[1] !== 0 || grade.gain[2] !== 0;
  const hasLift =
    grade.lift[0] !== 0 || grade.lift[1] !== 0 || grade.lift[2] !== 0;
  const hasGamma =
    grade.gamma[0] !== 0 || grade.gamma[1] !== 0 || grade.gamma[2] !== 0;

  let rng = (Math.floor(frameSeed * 997) + 1337) | 0;
  const nextRand = () => {
    rng = (rng * 1664525 + 1013904223) | 0;
    return ((rng >>> 0) / 4294967295) * 2 - 1;
  };

  for (let i = 0; i < len; i += 4) {
    let r = (data[i] / 255) * exposureMul + brightness;
    let g = (data[i + 1] / 255) * exposureMul + brightness;
    let b = (data[i + 2] / 255) * exposureMul + brightness;

    // Temperature & tint
    r += temp * 0.16 + tint * 0.08;
    g -= tint * 0.12;
    b -= temp * 0.16 + tint * 0.08;

    // Dehaze (adds punchy contrast + subtle black drop)
    if (dehaze !== 0) {
      const dm = 1 + dehaze * 0.35;
      r = (r - 0.5) * dm + 0.5 - dehaze * 0.04;
      g = (g - 0.5) * dm + 0.5 - dehaze * 0.04;
      b = (b - 0.5) * dm + 0.5 - dehaze * 0.04;
    }

    // Contrast
    r = (r - 0.5) * contrastMul + 0.5;
    g = (g - 0.5) * contrastMul + 0.5;
    b = (b - 0.5) * contrastMul + 0.5;

    // Highlights / Shadows / Whites / Blacks
    const lum = clamp01(0.2126 * r + 0.7152 * g + 0.0722 * b);
    const shadowMask = Math.pow(1 - lum, 2);
    const highlightMask = Math.pow(lum, 2);
    const whiteMask = Math.pow(lum, 4);
    const blackMask = Math.pow(1 - lum, 4);
    const tonalDelta =
      shadows * 0.28 * shadowMask +
      highlights * 0.28 * highlightMask +
      whites * 0.24 * whiteMask +
      blacks * 0.24 * blackMask;
    r += tonalDelta;
    g += tonalDelta;
    b += tonalDelta;

    // Color wheels: Lift / Gamma / Gain
    if (hasLift) {
      const lm = 1 - lum;
      r += grade.lift[0] * 0.45 * lm;
      g += grade.lift[1] * 0.45 * lm;
      b += grade.lift[2] * 0.45 * lm;
    }
    if (hasGamma) {
      r = Math.pow(clamp01(r), Math.max(0.25, 1 - grade.gamma[0] * 0.85));
      g = Math.pow(clamp01(g), Math.max(0.25, 1 - grade.gamma[1] * 0.85));
      b = Math.pow(clamp01(b), Math.max(0.25, 1 - grade.gamma[2] * 0.85));
    }
    if (hasGain) {
      r *= 1 + grade.gain[0] * 0.75;
      g *= 1 + grade.gain[1] * 0.75;
      b *= 1 + grade.gain[2] * 0.75;
    }

    // Saturation
    if (satMul !== 1) {
      const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = gray + (r - gray) * satMul;
      g = gray + (g - gray) * satMul;
      b = gray + (b - gray) * satMul;
    }

    r = clamp01(r);
    g = clamp01(g);
    b = clamp01(b);

    // HSL shift
    if (useHsl) {
      const [h, s, l] = rgbToHsl(r, g, b);
      const nh = (h + grade.hslHue / 360 + 1) % 1;
      const ns = clamp01(s + grade.hslSaturation / 100);
      const nl = clamp01(l + grade.hslLuminance / 200);
      [r, g, b] = hslToRgb(nh, ns, nl);
    }

    // RGB Curves
    if (useCurves) {
      r = evaluateToneCurve(evaluateToneCurve(r, grade.curveMaster), grade.curveRed);
      g = evaluateToneCurve(evaluateToneCurve(g, grade.curveMaster), grade.curveGreen);
      b = evaluateToneCurve(evaluateToneCurve(b, grade.curveMaster), grade.curveBlue);
    }

    // 3D LUT
    if (useLut && grade.lutSize && grade.lutData) {
      [r, g, b] = sampleCubeLut(r, g, b, grade.lutSize, grade.lutData);
    }

    // Grain
    let outR = r * 255;
    let outG = g * 255;
    let outB = b * 255;
    if (grainAmp > 0.2) {
      const n = nextRand() * grainAmp;
      outR += n;
      outG += n;
      outB += n;
    }

    data[i] = clamp255(outR);
    data[i + 1] = clamp255(outG);
    data[i + 2] = clamp255(outB);
  }

  // Subtle unsharp mask for Sharpen
  if (grade.sharpen > 0.02 && width > 2 && height > 2) {
    const amount = grade.sharpen * 0.65;
    const copy = new Uint8ClampedArray(data);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        const left = idx - 4;
        const right = idx + 4;
        const up = idx - width * 4;
        const down = idx + width * 4;
        for (let ch = 0; ch < 3; ch++) {
          const lap =
            5 * copy[idx + ch] -
            copy[left + ch] -
            copy[right + ch] -
            copy[up + ch] -
            copy[down + ch];
          data[idx + ch] = clamp255(copy[idx + ch] * (1 - amount) + lap * amount);
        }
      }
    }
  }
}

export function createPresetFromColorGrade(
  name: string,
  grade: ColorGradingSettings,
): ColorGradePreset {
  const { beforeAfterEnabled: _ba, beforeAfterSplit: _bs, ...rest } = grade;
  return {
    id: `cgp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || "Preset Warna",
    settings: { ...createDefaultColorGrading(), ...rest, enabled: true },
    createdAt: Date.now(),
  };
}

export const BUILTIN_COLOR_PRESETS: ColorGradePreset[] = [
  {
    id: "builtin_cinematic_teal_orange",
    name: "Teal & Orange",
    createdAt: 1,
    settings: {
      ...createDefaultColorGrading(),
      enabled: true,
      contrast: 18,
      saturation: 12,
      temperature: 14,
      shadows: -12,
      highlights: 8,
      lift: [-0.14, 0.04, 0.16],
      gain: [0.16, 0.04, -0.1],
      vignette: 0.35,
    },
  },
  {
    id: "builtin_moody_film",
    name: "Moody Film",
    createdAt: 2,
    settings: {
      ...createDefaultColorGrading(),
      enabled: true,
      exposure: -0.25,
      contrast: 22,
      saturation: -24,
      blacks: 14,
      curveMaster: [0.12, -0.04, -0.08],
      grain: 0.32,
      vignette: 0.48,
    },
  },
  {
    id: "builtin_warm_golden",
    name: "Golden Hour",
    createdAt: 3,
    settings: {
      ...createDefaultColorGrading(),
      enabled: true,
      temperature: 34,
      tint: 8,
      exposure: 0.15,
      highlights: 16,
      saturation: 16,
      gain: [0.18, 0.08, -0.06],
    },
  },
  {
    id: "builtin_crisp_bw",
    name: "Noir B&W",
    createdAt: 4,
    settings: {
      ...createDefaultColorGrading(),
      enabled: true,
      saturation: -100,
      contrast: 38,
      blacks: -18,
      whites: 15,
      sharpen: 0.35,
      grain: 0.28,
      vignette: 0.4,
    },
  },
];
