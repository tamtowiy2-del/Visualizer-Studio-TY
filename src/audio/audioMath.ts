export const EQ_BAND_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_BAND_LABELS = ["31", "62", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"] as const;

export type EqPresetId =
  | "flat"
  | "bass_boost"
  | "vocal_focus"
  | "acoustic"
  | "warm_studio"
  | "rock"
  | "pop"
  | "electronic"
  | "late_night"
  | "live_stage";

export interface EqPresetDefinition {
  id: EqPresetId;
  label: string;
  gains: [number, number, number, number, number, number, number, number, number, number];
}

export const EQ_PRESETS_10: EqPresetDefinition[] = [
  { id: "flat", label: "Flat", gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: "bass_boost", label: "Bass Boost", gains: [6, 5, 4, 2, 0, -1, 0, 1, 2, 2] },
  { id: "vocal_focus", label: "Fokus Vokal", gains: [-3, -2, -1, 1, 3, 5, 5, 3, 1, 0] },
  { id: "acoustic", label: "Akustik", gains: [2, 2, 1, 0, 1, 2, 3, 4, 3, 2] },
  { id: "warm_studio", label: "Warm Studio", gains: [3, 3, 2, 1, 0, 0, -1, -2, -3, -3] },
  { id: "rock", label: "Rock", gains: [5, 4, 2, -1, -2, -1, 2, 4, 5, 4] },
  { id: "pop", label: "Pop", gains: [-1, 1, 3, 4, 2, 0, -1, 1, 3, 4] },
  { id: "electronic", label: "Elektronik", gains: [6, 5, 2, 0, -2, -1, 1, 3, 5, 6] },
  { id: "late_night", label: "Late Night", gains: [3, 2, 1, 0, 0, 1, 0, -1, -2, -3] },
  { id: "live_stage", label: "Live Stage", gains: [4, 3, 1, -2, 0, 2, 3, 4, 4, 3] },
];

export type ReverbRoomType =
  | "booth"
  | "room_small"
  | "studio"
  | "garage"
  | "lounge"
  | "chamber"
  | "spring"
  | "plate"
  | "club"
  | "tunnel"
  | "hall"
  | "arena"
  | "church"
  | "cathedral"
  | "ethereal";

export type MetronomeSound = "wood" | "digital" | "rimshot" | "hihat" | "bell";
export type MetronomeSubdivision = 1 | 2 | 3 | 4; // 1=1/4, 2=1/8, 3=1/8T, 4=1/16

export interface TimeSignatureOption {
  label: string;
  beatsPerBar: number;
  beatUnit: 4 | 8;
}

export const TIME_SIGNATURES: TimeSignatureOption[] = [
  { label: "2/4", beatsPerBar: 2, beatUnit: 4 },
  { label: "3/4", beatsPerBar: 3, beatUnit: 4 },
  { label: "4/4", beatsPerBar: 4, beatUnit: 4 },
  { label: "5/4", beatsPerBar: 5, beatUnit: 4 },
  { label: "6/8", beatsPerBar: 6, beatUnit: 8 },
  { label: "7/8", beatsPerBar: 7, beatUnit: 8 },
  { label: "12/8", beatsPerBar: 12, beatUnit: 8 },
];

export interface ReverbRoomDefinition {
  id: ReverbRoomType;
  label: string;
  decay: number; // seconds
  damping: number; // 0..0.95 (higher = warmer/darker tail)
  curve: number; // decay exponent (higher = faster initial drop)
  preDelayMs: number; // ms before main diffuse tail starts
  stereoSpread: number; // 0.3..1.0 L/R decorrelation gain
}

export const REVERB_ROOMS: ReverbRoomDefinition[] = [
  { id: "booth", label: "Vocal Booth", decay: 0.38, damping: 0.72, curve: 3.8, preDelayMs: 4, stereoSpread: 0.55 },
  { id: "room_small", label: "Kamar Kecil", decay: 0.58, damping: 0.65, curve: 3.4, preDelayMs: 7, stereoSpread: 0.68 },
  { id: "studio", label: "Studio", decay: 0.9, damping: 0.58, curve: 2.9, preDelayMs: 10, stereoSpread: 0.78 },
  { id: "garage", label: "Garasi Live", decay: 1.12, damping: 0.44, curve: 2.6, preDelayMs: 14, stereoSpread: 0.85 },
  { id: "lounge", label: "Acoustic Lounge", decay: 1.28, damping: 0.68, curve: 2.8, preDelayMs: 16, stereoSpread: 0.82 },
  { id: "chamber", label: "Chamber", decay: 1.48, damping: 0.56, curve: 2.7, preDelayMs: 18, stereoSpread: 0.88 },
  { id: "spring", label: "Vintage Spring", decay: 1.58, damping: 0.36, curve: 2.3, preDelayMs: 6, stereoSpread: 0.7 },
  { id: "plate", label: "Plate", decay: 1.75, damping: 0.32, curve: 2.5, preDelayMs: 12, stereoSpread: 0.94 },
  { id: "club", label: "Club / Bar", decay: 1.9, damping: 0.54, curve: 2.6, preDelayMs: 20, stereoSpread: 0.9 },
  { id: "tunnel", label: "Terowongan", decay: 2.25, damping: 0.42, curve: 2.2, preDelayMs: 28, stereoSpread: 0.96 },
  { id: "hall", label: "Concert Hall", decay: 2.65, damping: 0.52, curve: 2.4, preDelayMs: 32, stereoSpread: 0.96 },
  { id: "arena", label: "Stadion / Arena", decay: 3.2, damping: 0.6, curve: 2.25, preDelayMs: 42, stereoSpread: 1.0 },
  { id: "church", label: "Gereja Batu", decay: 3.65, damping: 0.48, curve: 2.15, preDelayMs: 36, stereoSpread: 0.98 },
  { id: "cathedral", label: "Cathedral", decay: 4.2, damping: 0.46, curve: 2.05, preDelayMs: 44, stereoSpread: 1.0 },
  { id: "ethereal", label: "Shimmer Space", decay: 5.0, damping: 0.28, curve: 1.85, preDelayMs: 52, stereoSpread: 1.0 },
];

export const METRONOME_SOUNDS: Array<{ id: MetronomeSound; label: string }> = [
  { id: "wood", label: "Click Kayu" },
  { id: "digital", label: "Beep Digital" },
  { id: "rimshot", label: "Rimshot" },
  { id: "hihat", label: "Hi-Hat" },
  { id: "bell", label: "Bell" },
];

export const METRONOME_SUBDIVISIONS: Array<{ id: MetronomeSubdivision; label: string; short: string }> = [
  { id: 1, label: "1/4 (Seperempat)", short: "1/4" },
  { id: 2, label: "1/8 (Seperdelapan)", short: "1/8" },
  { id: 3, label: "1/8T (Triplet)", short: "1/8T" },
  { id: 4, label: "1/16 (Seperenambelas)", short: "1/16" },
];

export function dbToGain(db: number): number {
  const clamped = Math.max(-60, Math.min(24, db));
  return Math.pow(10, clamped / 20);
}

export function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return 120;
  return Math.max(40, Math.min(240, Math.round(bpm)));
}

/**
 * Calculates BPM from recent tap timestamps (milliseconds).
 * Ignores stale gaps (> 2.5s) and returns null until at least 2 valid taps exist.
 */
export function computeTapTempoBpm(tapTimestampsMs: number[]): number | null {
  if (tapTimestampsMs.length < 2) return null;
  const intervals: number[] = [];
  for (let i = 1; i < tapTimestampsMs.length; i += 1) {
    const dt = tapTimestampsMs[i] - tapTimestampsMs[i - 1];
    if (dt >= 200 && dt <= 2500) {
      intervals.push(dt);
    }
  }
  if (intervals.length === 0) return null;
  const avgMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  return clampBpm(60000 / avgMs);
}

/**
 * Computes exact duration of a single metronome scheduler tick in seconds.
 */
export function getMetronomeTickSeconds(
  bpm: number,
  beatUnit: 4 | 8,
  subdivision: MetronomeSubdivision
): number {
  const safeBpm = clampBpm(bpm);
  const quarterSec = 60 / safeBpm;
  const beatSec = beatUnit === 8 ? quarterSec / 2 : quarterSec;
  return beatSec / Math.max(1, subdivision);
}

/**
 * Computes delay time in seconds from BPM note division or manual ms.
 */
export function getDelayTimeSeconds(manualMs: number): number {
  const safeMs = Number.isFinite(manualMs) ? Math.max(40, Math.min(1000, manualMs)) : 280;
  return safeMs / 1000;
}

/**
 * Builds an SVG polyline path representing the 10-band EQ curve (-12..+12 dB).
 */
export function buildEqCurvePath(
  gains: number[],
  width = 280,
  height = 68,
  paddingX = 10,
  paddingY = 10
): string {
  if (gains.length === 0) return "";
  const usableW = Math.max(1, width - paddingX * 2);
  const usableH = Math.max(1, height - paddingY * 2);
  const pts = gains.map((g, idx) => {
    const x =
      gains.length === 1
        ? width / 2
        : paddingX + (idx / (gains.length - 1)) * usableW;
    const clamped = Math.max(-12, Math.min(12, g));
    const y = paddingY + ((12 - clamped) / 24) * usableH;
    return { x, y };
  });

  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i += 1) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const mx = ((prev.x + curr.x) / 2).toFixed(1);
    d += ` C ${mx} ${prev.y.toFixed(1)}, ${mx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  return d;
}

export function createDefaultBeatAccents(beatsPerBar: number): number[] {
  // 2 = Strong Accent, 1 = Normal Click, 0 = Mute
  return Array.from({ length: Math.max(1, beatsPerBar) }, (_, idx) => (idx === 0 ? 2 : 1));
}

export interface FxRoutingInput {
  bypassFx: boolean;
  lowCutHz: number;
  highCutHz: number;
  eqEnabled: boolean;
  eqBands10: number[];
  compEnabled: boolean;
  stereoWidth: number;
  pan: number;
  reverbEnabled: boolean;
  reverbMix: number;
  delayEnabled: boolean;
  delayMix: number;
}

export interface ActiveFxFlags {
  useLowCut: boolean;
  useHighCut: boolean;
  useEq: boolean;
  useComp: boolean;
  useWidth: boolean;
  usePan: boolean;
  useReverb: boolean;
  useDelay: boolean;
  isPureBypass: boolean;
}

/**
 * Determines the minimal set of Web Audio DSP nodes that actually need to be connected.
 * Inactive FX nodes stay completely disconnected from the signal graph so uploaded songs
 * play bit-transparently with zero latency, feedback, hiss, or CPU overhead.
 */
export function resolveActiveFxFlags(cfg: FxRoutingInput): ActiveFxFlags {
  if (cfg.bypassFx) {
    return {
      useLowCut: false,
      useHighCut: false,
      useEq: false,
      useComp: false,
      useWidth: false,
      usePan: false,
      useReverb: false,
      useDelay: false,
      isPureBypass: true,
    };
  }

  const useLowCut = Number.isFinite(cfg.lowCutHz) && cfg.lowCutHz > 22;
  const useHighCut = Number.isFinite(cfg.highCutHz) && cfg.highCutHz < 19900;
  const useEq =
    cfg.eqEnabled &&
    Array.isArray(cfg.eqBands10) &&
    cfg.eqBands10.some((g) => Number.isFinite(g) && Math.abs(g) >= 0.05);
  const useComp = Boolean(cfg.compEnabled);
  const useWidth = Number.isFinite(cfg.stereoWidth) && cfg.stereoWidth < 0.995;
  const usePan = Number.isFinite(cfg.pan) && Math.abs(cfg.pan) >= 0.005;
  const useReverb = Boolean(cfg.reverbEnabled) && Number.isFinite(cfg.reverbMix) && cfg.reverbMix > 0.001;
  const useDelay = Boolean(cfg.delayEnabled) && Number.isFinite(cfg.delayMix) && cfg.delayMix > 0.001;

  const isPureBypass =
    !useLowCut &&
    !useHighCut &&
    !useEq &&
    !useComp &&
    !useWidth &&
    !usePan &&
    !useReverb &&
    !useDelay;

  return {
    useLowCut,
    useHighCut,
    useEq,
    useComp,
    useWidth,
    usePan,
    useReverb,
    useDelay,
    isPureBypass,
  };
}

/**
 * Computes stereo-width crossfeed gains that always sum to 1.0 (never boosting/clipping).
 */
export function computeStereoWidthGains(stereoWidth: number): { main: number; cross: number } {
  const w = Number.isFinite(stereoWidth) ? Math.max(0, Math.min(1, stereoWidth)) : 1;
  return {
    main: 0.5 + 0.5 * w,
    cross: 0.5 - 0.5 * w,
  };
}

/**
 * Computes dry, reverb wet, and delay wet return gains with headroom protection
 * so enabling reverb or echo blends warmly without digital clipping.
 */
export function computeAuxDryWetGains(
  reverbActive: boolean,
  reverbMix: number,
  delayActive: boolean,
  delayMix: number
): { dry: number; reverbWet: number; delayWet: number } {
  const r = reverbActive ? Math.max(0, Math.min(0.85, reverbMix)) : 0;
  const d = delayActive ? Math.max(0, Math.min(0.75, delayMix)) : 0;
  const wetTotal = r * 0.55 + d * 0.55;
  // Gently trim dry level only when wet FX are actually audible to prevent clipping
  const dry = wetTotal > 0 ? Math.max(0.65, 1 - wetTotal * 0.3) : 1;
  return {
    dry,
    reverbWet: r * 0.55,
    delayWet: d * 0.55,
  };
}

