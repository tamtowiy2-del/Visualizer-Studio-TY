import { DEFAULT_OPENING_AUDIO_URL } from "../constants/presets.ts";

export const OPENING_DURATION_MS = 5000;
export const OPENING_EXIT_START_MS = 4450;

export interface OpeningBeatFrame {
  /** Low-frequency kick/bass energy normalized to 0..1 */
  bass: number;
  /** Mid-frequency vocal/guitar energy normalized to 0..1 */
  mid: number;
  /** Overall RMS/energy normalized to 0..1 */
  energy: number;
  /** 11 visualizer bar heights normalized to 0..1 */
  bars: number[];
  /** True when the audio context is actively playing audible sound */
  isAudioPlaying: boolean;
}

export interface OpeningAudioController {
  getBeatFrame: (elapsedMs: number) => OpeningBeatFrame;
  tryResume: () => void;
  stop: () => void;
}

const BAR_COUNT = 11;

/**
 * Exact bass/kick onset timestamps (ms) extracted from the uploaded hard-rock jingle
 * (shidenbeatsmusic-guitar-jingle-hard-rock-style-21867_213e4949.mp3).
 */
export const DEFAULT_INTRO_BEATS_MS = [
  200, 500, 800, 1200, 1400, 1800, 2200, 2400, 2800, 3050, 3200, 3400,
] as const;

/** Normalized 100ms-stepped low-frequency bass envelope extracted directly from the MP3 (0..4900ms). */
const DEFAULT_ROCK_BASS_ENV = [
  0, 0.62, 0.72, 0.67, 0.67, 0.72, 0.57, 0.75, 0.78, 0.66,
  0.44, 0.7, 1, 0.63, 0.65, 0.71, 0.37, 0.6, 0.99, 0.5,
  0.51, 0.58, 0.69, 0.57, 0.93, 0.46, 0.29, 0.44, 0.56, 0.69,
  0.62, 0.58, 0.65, 0.39, 0.76, 0.17, 0.07, 0.02, 0.01, 0.01,
  0.01, 0.01, 0, 0, 0, 0, 0, 0, 0, 0,
] as const;

/** Normalized 100ms-stepped full-band RMS envelope extracted directly from the MP3 (0..4900ms). */
const DEFAULT_ROCK_RMS_ENV = [
  0, 0.69, 0.83, 0.83, 0.75, 0.91, 0.8, 0.8, 0.75, 0.66,
  0.57, 0.76, 0.91, 0.75, 0.91, 0.71, 0.56, 0.66, 0.94, 0.57,
  0.56, 0.59, 0.97, 0.59, 0.91, 0.67, 0.54, 0.67, 0.94, 1,
  0.76, 0.73, 0.83, 0.57, 0.71, 0.46, 0.35, 0.27, 0.2, 0.16,
  0.11, 0.09, 0.07, 0.06, 0.05, 0.04, 0.03, 0.02, 0.02, 0.01,
] as const;

function sampleEnv(env: readonly number[], ms: number): number {
  const idxFloat = Math.max(0, Math.min(env.length - 1, ms / 100));
  const i0 = Math.floor(idxFloat);
  const i1 = Math.min(env.length - 1, i0 + 1);
  const frac = idxFloat - i0;
  return env[i0] * (1 - frac) + env[i1] * frac;
}

/**
 * Beat envelope matched directly to the uploaded hard-rock guitar jingle MP3.
 * Used both as the seamless pre-gesture fallback and to guarantee exact rock-riff sync.
 */
export function computeFallbackBeatFrame(elapsedMs: number): OpeningBeatFrame {
  const clamped = Math.max(0, Math.min(OPENING_DURATION_MS, elapsedMs));
  const outroFade =
    clamped >= OPENING_EXIT_START_MS
      ? Math.max(0, 1 - (clamped - OPENING_EXIT_START_MS) / (OPENING_DURATION_MS - OPENING_EXIT_START_MS))
      : 1;

  const bassSample = sampleEnv(DEFAULT_ROCK_BASS_ENV, clamped);
  const rmsSample = sampleEnv(DEFAULT_ROCK_RMS_ENV, clamped);

  // Add subtle sharp transient punch right on each detected drum/guitar peak
  let transientBoost = 0;
  for (let i = 0; i < DEFAULT_INTRO_BEATS_MS.length; i += 1) {
    const dt = clamped - DEFAULT_INTRO_BEATS_MS[i];
    if (dt >= 0 && dt < 160) {
      transientBoost = Math.max(transientBoost, Math.exp(-dt / 48) * 0.22);
    }
  }

  const bass = Math.max(0, Math.min(1, (bassSample * 0.92 + transientBoost) * outroFade));
  const mid = Math.max(0, Math.min(1, rmsSample * 0.95 * outroFade));
  const energy = Math.max(0, Math.min(1, (bass * 0.6 + mid * 0.4) * outroFade));

  const bars: number[] = [];
  for (let i = 0; i < BAR_COUNT; i += 1) {
    const dist = Math.abs(i - (BAR_COUNT - 1) / 2) / ((BAR_COUNT - 1) / 2);
    const wave = 0.55 + 0.45 * Math.sin(clamped * 0.018 + i * 0.92);
    const isLowBand = i < 4;
    const bandBase = isLowBand ? bass : i < 8 ? mid : rmsSample * 0.85;
    const weight = 1 - dist * 0.38;
    const h = Math.max(0.08, Math.min(1, bandBase * weight * (0.7 + 0.3 * wave) * outroFade));
    bars.push(h);
  }

  return {
    bass,
    mid,
    energy,
    bars,
    isAudioPlaying: false,
  };
}

// Cache fetched ArrayBuffer of the default opening MP3 so replay ("Uji") is instant
let cachedDefaultArrayBuffer: ArrayBuffer | null = null;
let defaultFetchPromise: Promise<ArrayBuffer | null> | null = null;

function fetchDefaultOpeningBuffer(): Promise<ArrayBuffer | null> {
  if (cachedDefaultArrayBuffer) return Promise.resolve(cachedDefaultArrayBuffer);
  if (defaultFetchPromise) return defaultFetchPromise;
  defaultFetchPromise = fetch(DEFAULT_OPENING_AUDIO_URL, { cache: "default" })
    .then((res) => (res.ok ? res.arrayBuffer() : null))
    .then((buf) => {
      if (buf && buf.byteLength > 0) {
        cachedDefaultArrayBuffer = buf;
        return buf;
      }
      defaultFetchPromise = null;
      return null;
    })
    .catch(() => {
      defaultFetchPromise = null;
      return null;
    });
  return defaultFetchPromise;
}

/**
 * Starts the 5-second opening sound using the user's custom uploaded audio file if set,
 * otherwise playing the embedded hard-rock guitar jingle MP3 synced through a live FFT analyser.
 */
export function startOpeningAudio(customSoundFile: File | Blob | null): OpeningAudioController {
  if (typeof window === "undefined") {
    return {
      getBeatFrame: (ms) => computeFallbackBeatFrame(ms),
      tryResume: () => {},
      stop: () => {},
    };
  }

  const mountWallMs = performance.now();
  let disposed = false;
  let audioReady = false;
  let playbackMode: "none" | "webaudio" | "htmlaudio" = "none";

  // Web Audio state (preferred when AudioContext is already unlocked, e.g. replay "Uji")
  let ctx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let masterGain: GainNode | null = null;
  let freqData: Uint8Array<ArrayBuffer> | null = null;
  let decodedBuffer: AudioBuffer | null = null;
  let activeSource: AudioBufferSourceNode | null = null;

  // HTML5 Audio state (fast-path autoplay attempt that works immediately when browser permits)
  let htmlAudio: HTMLAudioElement | null = null;
  let customObjectUrl: string | null = null;
  let htmlPlayInFlight = false;
  let autoplayBlockedByPolicy = false;
  let canplayRetryAttached = false;

  const stopHtmlAudio = () => {
    if (!htmlAudio) return;
    try {
      htmlAudio.pause();
      htmlAudio.currentTime = 0;
    } catch {
      // ignore
    }
  };

  const stopWebAudio = () => {
    try {
      activeSource?.stop();
    } catch {
      // already stopped
    }
    activeSource = null;
  };

  const beginWebAudio = () => {
    if (
      disposed ||
      playbackMode !== "none" ||
      !ctx ||
      !analyser ||
      !masterGain ||
      !decodedBuffer
    ) {
      return;
    }
    if (ctx.state !== "running") return;

    const elapsedSec = Math.max(0, (performance.now() - mountWallMs) / 1000);
    const totalSec = OPENING_DURATION_MS / 1000;
    const remainingSec = Math.min(decodedBuffer.duration - elapsedSec, totalSec - elapsedSec);
    if (remainingSec <= 0.12) return;

    playbackMode = "webaudio";
    stopHtmlAudio();

    const now = ctx.currentTime;
    const fadeStartOffset = Math.max(0, OPENING_EXIT_START_MS / 1000 - elapsedSec);

    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(0.85, now);
    masterGain.gain.setValueAtTime(0.85, now + fadeStartOffset);
    masterGain.gain.linearRampToValueAtTime(0.001, now + remainingSec);

    const src = ctx.createBufferSource();
    src.buffer = decodedBuffer;
    src.connect(analyser);
    // Start at exact current elapsed offset so audio stays locked to visual beat position
    src.start(0, elapsedSec > 0.25 ? elapsedSec : 0, remainingSec);
    activeSource = src;
    audioReady = true;
  };

  const tryHtmlAutoplay = () => {
    if (disposed || playbackMode !== "none" || !htmlAudio || htmlPlayInFlight) return;
    const elapsedSec = Math.max(0, (performance.now() - mountWallMs) / 1000);
    if (elapsedSec >= OPENING_DURATION_MS / 1000 - 0.12) return;

    try {
      if (elapsedSec > 0.25 && htmlAudio.readyState >= 1) {
        htmlAudio.currentTime = Math.min(
          elapsedSec,
          Math.max(0, (htmlAudio.duration || 5) - 0.15),
        );
      }
      htmlAudio.muted = false;
      htmlAudio.volume = 0.85;
      htmlPlayInFlight = true;
      const playPromise = htmlAudio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            htmlPlayInFlight = false;
            autoplayBlockedByPolicy = false;
            if (disposed || playbackMode === "webaudio") {
              stopHtmlAudio();
              return;
            }
            playbackMode = "htmlaudio";
            stopWebAudio();
            audioReady = true;
          })
          .catch((err: unknown) => {
            htmlPlayInFlight = false;
            const errName =
              typeof err === "object" && err !== null && "name" in err
                ? String((err as { name?: unknown }).name)
                : "";
            if (errName === "NotAllowedError") {
              autoplayBlockedByPolicy = true;
            }
            // Browser blocked autoplay until user gesture or buffer not ready yet; visual fallback stays synced.
          });
      } else {
        htmlPlayInFlight = false;
      }
    } catch {
      htmlPlayInFlight = false;
    }
  };

  const handleCanPlayRetry = () => {
    if (disposed || playbackMode !== "none" || autoplayBlockedByPolicy) return;
    if (ctx && ctx.state === "running" && decodedBuffer) return;
    tryHtmlAutoplay();
  };

  // Set up HTML5 Audio element immediately so autoplay attempt fires on frame 0 without waiting for fetch/decode
  if (typeof Audio !== "undefined") {
    try {
      const srcUrl = customSoundFile
        ? (customObjectUrl = URL.createObjectURL(customSoundFile))
        : DEFAULT_OPENING_AUDIO_URL;
      const el = new Audio(srcUrl);
      el.preload = "auto";
      el.volume = 0.85;
      el.muted = false;
      (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
      el.addEventListener("canplay", handleCanPlayRetry, { once: true });
      canplayRetryAttached = true;
      htmlAudio = el;
    } catch {
      htmlAudio = null;
    }
  }

  // Set up Web Audio analyser in parallel for live FFT bars when unlocked
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (AudioCtx) {
    try {
      ctx = new AudioCtx();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.6;
      freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.85, ctx.currentTime);
      analyser.connect(masterGain);
      masterGain.connect(ctx.destination);

      const bufferPromise = customSoundFile
        ? customSoundFile.arrayBuffer()
        : fetchDefaultOpeningBuffer();

      void bufferPromise
        .then((buf) => {
          if (disposed || !ctx || !buf) return null;
          return ctx.decodeAudioData(buf.slice(0));
        })
        .then((decoded) => {
          if (disposed || !decoded) return;
          decodedBuffer = decoded;
          beginWebAudio();
        })
        .catch(() => {
          // HTML5 Audio or fallback envelope handles playback cleanly
        });

      if (ctx.state === "suspended") {
        void ctx
          .resume()
          .then(() => beginWebAudio())
          .catch(() => {});
      }
    } catch {
      ctx = null;
      analyser = null;
    }
  }

  // Attempt immediate unmuted HTML5 autoplay when AudioContext is not already running
  if (!ctx || ctx.state !== "running") {
    tryHtmlAutoplay();
  }

  return {
    getBeatFrame: (elapsedMs: number): OpeningBeatFrame => {
      const outroFade =
        elapsedMs >= OPENING_EXIT_START_MS
          ? Math.max(
              0,
              1 - (elapsedMs - OPENING_EXIT_START_MS) / (OPENING_DURATION_MS - OPENING_EXIT_START_MS),
            )
          : 1;

      // Sync fade-out cleanly on HTML5 Audio path
      if (playbackMode === "htmlaudio" && htmlAudio && !htmlAudio.paused) {
        try {
          htmlAudio.volume = Math.max(0, Math.min(0.85, 0.85 * outroFade));
        } catch {
          // ignore
        }
        const frame = computeFallbackBeatFrame(elapsedMs);
        return {
          ...frame,
          isAudioPlaying: true,
        };
      }

      if (
        playbackMode !== "webaudio" ||
        !ctx ||
        !analyser ||
        !freqData ||
        !audioReady ||
        ctx.state !== "running"
      ) {
        return computeFallbackBeatFrame(elapsedMs);
      }

      analyser.getByteFrequencyData(freqData);
      const len = freqData.length;

      let bassSum = 0;
      const bassEnd = Math.max(4, Math.min(len, 9));
      for (let i = 0; i < bassEnd; i += 1) bassSum += freqData[i];
      const rawBass = bassSum / (bassEnd * 255);

      let midSum = 0;
      const midEnd = Math.max(bassEnd + 4, Math.min(len, 32));
      for (let i = bassEnd; i < midEnd; i += 1) midSum += freqData[i];
      const rawMid = midSum / ((midEnd - bassEnd) * 255);

      const bass = Math.max(0, Math.min(1, rawBass * 1.45 * outroFade));
      const mid = Math.max(0, Math.min(1, rawMid * 1.45 * outroFade));
      const energy = Math.max(0, Math.min(1, (bass * 0.62 + mid * 0.38) * outroFade));

      const bars: number[] = [];
      for (let i = 0; i < BAR_COUNT; i += 1) {
        const idx = Math.min(len - 1, Math.floor((i / BAR_COUNT) * Math.min(len, 46)));
        const v = (freqData[idx] ?? 0) / 255;
        bars.push(Math.max(0.08, Math.min(1, v * 1.3 * outroFade)));
      }

      return {
        bass,
        mid,
        energy,
        bars,
        isAudioPlaying: true,
      };
    },
    tryResume: () => {
      if (playbackMode !== "none") return;
      if (ctx && (ctx.state === "suspended" || (ctx.state as string) === "interrupted")) {
        void ctx
          .resume()
          .then(() => {
            if (decodedBuffer) beginWebAudio();
            else tryHtmlAutoplay();
          })
          .catch(() => {
            tryHtmlAutoplay();
          });
      } else if (decodedBuffer) {
        beginWebAudio();
      } else {
        tryHtmlAutoplay();
      }
    },
    stop: () => {
      disposed = true;
      stopHtmlAudio();
      if (htmlAudio) {
        if (canplayRetryAttached) {
          try {
            htmlAudio.removeEventListener("canplay", handleCanPlayRetry);
          } catch {
            // ignore
          }
          canplayRetryAttached = false;
        }
        try {
          htmlAudio.src = "";
        } catch {
          // ignore
        }
        htmlAudio = null;
      }
      if (customObjectUrl) {
        try {
          URL.revokeObjectURL(customObjectUrl);
        } catch {
          // ignore
        }
        customObjectUrl = null;
      }
      stopWebAudio();
      if (masterGain && ctx) {
        try {
          masterGain.gain.cancelScheduledValues(ctx.currentTime);
          masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
        } catch {
          // ignore
        }
      }
      if (ctx) {
        const closingCtx = ctx;
        window.setTimeout(() => {
          void closingCtx.close().catch(() => {});
        }, 120);
      }
    },
  };
}
