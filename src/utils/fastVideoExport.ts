import {
  ArrayBufferTarget as Mp4ArrayBufferTarget,
  Muxer as Mp4Muxer,
} from "mp4-muxer";
import {
  ArrayBufferTarget as WebmArrayBufferTarget,
  Muxer as WebmMuxer,
} from "webm-muxer";
import { OfflineAudioAnalyzer } from "./offlineFft";
import { applyFadeToPlanarChunk, clipTimeToSongTime } from "./audioTrim";
import type { VisualizerRenderer } from "../canvas/renderVisualizer";
import type { ExportFps, LyricLine, StudioState } from "../types/studio";

export interface FastExportProgress {
  phase: "preparing" | "encoding" | "finalizing";
  percent: number; // 0..100
  renderedFrames: number;
  totalFrames: number;
  elapsedSec: number;
  etaSec: number;
  speedMultiplier: number; // e.g., 3.2x real-time
  containerLabel: "MP4" | "WebM";
}

export interface FastExportOptions {
  audioFile: File;
  width: number;
  height: number;
  fps: ExportFps;
  state: StudioState;
  lyrics: LyricLine[];
  rendererFactory: () => VisualizerRenderer;
  bgImageEl: HTMLImageElement | null;
  bgVideoEl: HTMLVideoElement | null;
  logoImageEl: HTMLImageElement | null;
  presetBgImages: Map<string, HTMLImageElement>;
  trim?: {
    startSec: number;
    endSec: number;
    fadeInSec?: number;
    fadeOutSec?: number;
  };
  signal: AbortSignal;
  onProgress: (progress: FastExportProgress) => void;
}

export interface FastExportResult {
  blob: Blob;
  extension: "mp4" | "webm";
  mimeType: string;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  renderedFrames: number;
  elapsedSec: number;
}

const VIDEO_BITRATE_BY_PIXELS = (w: number, h: number): number => {
  const px = w * h;
  if (px >= 3840 * 2160 * 0.9) return 22_000_000;
  if (px >= 2560 * 1440 * 0.9) return 14_000_000;
  if (px >= 1920 * 1080 * 0.9) return 9_000_000;
  return 5_000_000;
};

/**
 * Non-throttled macro-task yield using MessageChannel so background browser tabs
 * keep encoding at full speed (setTimeout gets throttled to >=1000ms in hidden tabs).
 */
function yieldBackgroundTick(): Promise<void> {
  if (typeof MessageChannel === "undefined") {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => resolve();
    ch.port2.postMessage(null);
  });
}

function getEvenDimension(n: number): number {
  const r = Math.round(n);
  return r % 2 === 0 ? r : r + 1;
}

function fillAudioChunkPlanar(
  buffer: AudioBuffer,
  target: Float32Array,
  startFrame: number,
  frameCount: number,
): Float32Array {
  const channels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const needed = frameCount * channels;
  const planar = target.length === needed ? target : new Float32Array(needed);
  for (let c = 0; c < channels; c++) {
    const src = buffer.getChannelData(c);
    const dstOffset = c * frameCount;
    const available = Math.min(frameCount, Math.max(0, src.length - startFrame));
    if (available > 0) {
      planar.set(src.subarray(startFrame, startFrame + available), dstOffset);
    }
    if (available < frameCount) {
      planar.fill(0, dstOffset + available, dstOffset + frameCount);
    }
  }
  return planar;
}

async function pickSupportedVideoConfig(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<{
  codec: string;
  container: "mp4" | "webm";
  muxerCodec: "avc" | "vp9" | "vp8";
  hardwareAcceleration: HardwareAcceleration;
} | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") {
    return null;
  }

  const candidates: Array<{
    codec: string;
    container: "mp4" | "webm";
    muxerCodec: "avc" | "vp9" | "vp8";
  }> = [
    { codec: "avc1.640033", container: "mp4", muxerCodec: "avc" }, // H.264 High L5.1 (4K)
    { codec: "avc1.640028", container: "mp4", muxerCodec: "avc" }, // H.264 High L4.0 (1080p)
    { codec: "avc1.4d002a", container: "mp4", muxerCodec: "avc" }, // H.264 Main L4.2
    { codec: "avc1.42001f", container: "mp4", muxerCodec: "avc" }, // H.264 Baseline L3.1
    { codec: "vp09.00.41.08", container: "webm", muxerCodec: "vp9" },
    { codec: "vp8", container: "webm", muxerCodec: "vp8" },
  ];

  // Prefer hardware encoding first across all H.264/VP9 candidates before software fallback
  for (const cand of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec: cand.codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration: "prefer-hardware",
      });
      if (support.supported) {
        return { ...cand, hardwareAcceleration: "prefer-hardware" };
      }
    } catch {
      // Try next codec
    }
  }

  for (const cand of candidates) {
    try {
      const swSupport = await VideoEncoder.isConfigSupported({
        codec: cand.codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration: "no-preference",
      });
      if (swSupport.supported) {
        return { ...cand, hardwareAcceleration: "no-preference" };
      }
    } catch {
      // Try next codec
    }
  }
  return null;
}

async function pickSupportedAudioConfig(
  container: "mp4" | "webm",
  sampleRate: number,
  numberOfChannels: number,
): Promise<{ codec: string; muxerCodec: "aac" | "opus" } | null> {
  if (typeof AudioEncoder === "undefined" || typeof AudioData === "undefined") {
    return null;
  }

  const ch = Math.min(2, Math.max(1, numberOfChannels));
  const candidates: Array<{ codec: string; muxerCodec: "aac" | "opus"; sr: number }> =
    container === "mp4"
      ? [
          { codec: "mp4a.40.2", muxerCodec: "aac", sr: sampleRate },
          { codec: "mp4a.40.2", muxerCodec: "aac", sr: 48000 },
          { codec: "mp4a.40.2", muxerCodec: "aac", sr: 44100 },
        ]
      : [{ codec: "opus", muxerCodec: "opus", sr: 48000 }];

  for (const cand of candidates) {
    try {
      const support = await AudioEncoder.isConfigSupported({
        codec: cand.codec,
        numberOfChannels: ch,
        sampleRate: cand.sr,
        bitrate: 192_000,
      });
      if (support.supported) {
        return { codec: cand.codec, muxerCodec: cand.muxerCodec };
      }
    } catch {
      // Try next
    }
  }
  return null;
}

export function isFastWebCodecsSupported(): boolean {
  return (
    typeof VideoEncoder !== "undefined" &&
    typeof VideoFrame !== "undefined" &&
    typeof AudioEncoder !== "undefined" &&
    typeof AudioData !== "undefined"
  );
}

/**
 * Bounded queue wait so a stalled or slow software encoder never hangs the UI indefinitely.
 * Throws WEBCODECS_UNSUPPORTED on timeout so caller seamlessly falls back to MediaRecorder.
 */
async function waitForQueueDrain(
  getQueueSize: () => number,
  maxQueue: number,
  signal: AbortSignal,
  stallTimeoutMs = 4500,
): Promise<void> {
  if (getQueueSize() <= maxQueue) return;
  let lastSize = getQueueSize();
  let lastProgressAt = performance.now();

  while (getQueueSize() > maxQueue) {
    if (signal.aborted) {
      throw new DOMException("Ekspor dibatalkan.", "AbortError");
    }
    const now = performance.now();
    const curSize = getQueueSize();
    if (curSize < lastSize) {
      lastSize = curSize;
      lastProgressAt = now;
    } else if (now - lastProgressAt > stallTimeoutMs) {
      throw new Error("WEBCODECS_UNSUPPORTED");
    }
    await yieldBackgroundTick();
  }
}

async function flushEncoderWithTimeout(
  encoder: { flush: () => Promise<void>; state: string },
  timeoutMs = 8000,
): Promise<void> {
  if (encoder.state !== "configured") return;
  await Promise.race([
    encoder.flush(),
    new Promise<void>((_, reject) =>
      setTimeout(() => reject(new Error("WEBCODECS_UNSUPPORTED")), timeoutMs),
    ),
  ]);
}

/**
 * Renders the full audio+visual track faster than real-time using WebCodecs + mp4-muxer/webm-muxer.
 * Runs cleanly even when the browser tab is hidden/minimized (no rAF throttling).
 */
export async function exportVideoFastBackground(
  opts: FastExportOptions,
): Promise<FastExportResult> {
  const tStart = performance.now();
  const width = getEvenDimension(opts.width);
  const height = getEvenDimension(opts.height);
  const fps = opts.fps;
  const bitrate = VIDEO_BITRATE_BY_PIXELS(width, height);

  opts.onProgress({
    phase: "preparing",
    percent: 2,
    renderedFrames: 0,
    totalFrames: 1,
    elapsedSec: 0,
    etaSec: 0,
    speedMultiplier: 0,
    containerLabel: "MP4",
  });

  const videoSupport = await pickSupportedVideoConfig(width, height, fps, bitrate);
  if (!videoSupport) {
    throw new Error("WEBCODECS_UNSUPPORTED");
  }

  // Decode uploaded audio file into raw PCM AudioBuffer for deterministic offline FFT & muxing
  const arrayBuf = await opts.audioFile.arrayBuffer();
  if (opts.signal.aborted) throw new DOMException("Ekspor dibatalkan.", "AbortError");

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error("WEBCODECS_UNSUPPORTED");
  }
  const decodeCtx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(arrayBuf);
  } finally {
    void decodeCtx.close().catch(() => {});
  }

  const fullDurationSec = Math.max(0.5, decoded.duration);
  const sampleRate = decoded.sampleRate;
  const trimStartSec = opts.trim
    ? Math.max(0, Math.min(fullDurationSec - 0.5, opts.trim.startSec))
    : 0;
  const trimEndSec = opts.trim
    ? Math.max(trimStartSec + 0.5, Math.min(fullDurationSec, opts.trim.endSec))
    : fullDurationSec;
  const fadeInSec = Math.max(0, opts.trim?.fadeInSec ?? 0);
  const fadeOutSec = Math.max(0, opts.trim?.fadeOutSec ?? 0);
  const startSample = Math.max(0, Math.min(decoded.length, Math.floor(trimStartSec * sampleRate)));
  const endSample = Math.max(
    startSample + 1,
    Math.min(decoded.length, Math.ceil(trimEndSec * sampleRate)),
  );
  const durationSec = Math.max(0.5, (endSample - startSample) / sampleRate);
  const channels = Math.min(2, Math.max(1, decoded.numberOfChannels));
  const audioSupport = await pickSupportedAudioConfig(
    videoSupport.container,
    sampleRate,
    channels,
  );
  if (!audioSupport) {
    throw new Error("WEBCODECS_UNSUPPORTED");
  }

  const container = videoSupport.container;
  const totalFrames = Math.max(1, Math.ceil(durationSec * fps));
  const frameDurationUs = Math.round(1_000_000 / fps);

  let videoMuxerError: Error | null = null;
  let audioMuxerError: Error | null = null;

  const mp4Target = container === "mp4" ? new Mp4ArrayBufferTarget() : null;
  const webmTarget = container === "webm" ? new WebmArrayBufferTarget() : null;

  const mp4Muxer =
    container === "mp4" && mp4Target
      ? new Mp4Muxer({
          target: mp4Target,
          video: {
            codec: "avc",
            width,
            height,
            frameRate: fps,
          },
          audio: {
            codec: "aac",
            numberOfChannels: channels,
            sampleRate,
          },
          fastStart: "in-memory",
          firstTimestampBehavior: "offset",
        })
      : null;

  const webmMuxer =
    container === "webm" && webmTarget
      ? new WebmMuxer({
          target: webmTarget,
          video: {
            codec: videoSupport.muxerCodec === "vp9" ? "V_VP9" : "V_VP8",
            width,
            height,
            frameRate: fps,
          },
          audio: {
            codec: "A_OPUS",
            numberOfChannels: channels,
            sampleRate,
          },
          firstTimestampBehavior: "offset",
        })
      : null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (mp4Muxer) mp4Muxer.addVideoChunk(chunk, meta);
      else if (webmMuxer) webmMuxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      videoMuxerError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: videoSupport.codec,
    width,
    height,
    bitrate,
    framerate: fps,
    hardwareAcceleration: videoSupport.hardwareAcceleration,
  });

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => {
      if (mp4Muxer) mp4Muxer.addAudioChunk(chunk, meta);
      else if (webmMuxer) webmMuxer.addAudioChunk(chunk, meta);
    },
    error: (err) => {
      audioMuxerError = err instanceof Error ? err : new Error(String(err));
    },
  });

  audioEncoder.configure({
    codec: audioSupport.codec,
    numberOfChannels: channels,
    sampleRate,
    bitrate: 192_000,
  });

  // Prefer OffscreenCanvas for zero-DOM overhead & GPU-accelerated 2D rendering,
  // with clean fallback to DOM canvas on browsers where OffscreenCanvas 2D is unavailable.
  let offCanvas: HTMLCanvasElement | OffscreenCanvas | null = null;
  let offCtx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null = null;
  if (typeof OffscreenCanvas !== "undefined") {
    try {
      const oc = new OffscreenCanvas(width, height);
      const ctx =
        oc.getContext("2d", { alpha: false, desynchronized: true }) ??
        oc.getContext("2d", { alpha: false });
      if (ctx) {
        offCanvas = oc;
        offCtx = ctx;
      }
    } catch {
      offCanvas = null;
      offCtx = null;
    }
  }
  if (!offCanvas || !offCtx) {
    const domCanvas = document.createElement("canvas");
    domCanvas.width = width;
    domCanvas.height = height;
    offCanvas = domCanvas;
    offCtx = domCanvas.getContext("2d", { alpha: false });
  }
  if (!offCtx || !offCanvas) {
    videoEncoder.close();
    audioEncoder.close();
    throw new Error("Canvas 2D context tidak tersedia untuk ekspor cepat.");
  }

  const renderer = opts.rendererFactory();
  if (opts.presetBgImages && opts.presetBgImages.size > 0) {
    const targetPresetMap = renderer.getPresetImages();
    for (const [key, img] of opts.presetBgImages.entries()) {
      targetPresetMap.set(key, img);
    }
  }
  const analyzer = OfflineAudioAnalyzer.fromAudioBuffer(decoded, opts.state.fftSize);

  const audioChunkSize = 4096;
  const audioScratch = new Float32Array(audioChunkSize * channels);
  let audioCursorFrame = startSample;
  const videoQueueLimit = videoSupport.hardwareAcceleration === "prefer-hardware" ? 24 : 14;

  // Warm up offline FFT smoothing slightly before clip start so frame 0 has natural energy
  if (trimStartSec > 0) {
    const warmupSteps = 4;
    for (let w = warmupSteps; w >= 1; w--) {
      const wt = Math.max(0, trimStartSec - w / fps);
      analyzer.analyzeAt(wt, opts.state.smoothing);
    }
  }

  // Batch-encode audio cleanly using 4096-frame reusable chunks ahead of the tight video loop
  const pumpAudioUpTo = async (targetLocalSec: number) => {
    const targetSample = Math.min(
      endSample,
      startSample + Math.ceil(Math.max(0, targetLocalSec) * sampleRate),
    );
    while (audioCursorFrame < targetSample) {
      if (audioMuxerError) throw audioMuxerError;
      if (opts.signal.aborted) throw new DOMException("Ekspor dibatalkan.", "AbortError");

      if (audioEncoder.encodeQueueSize > 48) {
        await waitForQueueDrain(() => audioEncoder.encodeQueueSize, 32, opts.signal);
      }

      const frameCount = Math.min(audioChunkSize, endSample - audioCursorFrame);
      const planar = fillAudioChunkPlanar(
        decoded,
        audioScratch,
        audioCursorFrame,
        frameCount,
      );
      const localOffsetFrames = audioCursorFrame - startSample;
      const chunkStartSec = localOffsetFrames / sampleRate;
      if (fadeInSec > 0 || fadeOutSec > 0) {
        applyFadeToPlanarChunk(
          planar,
          frameCount,
          channels,
          chunkStartSec,
          durationSec,
          fadeInSec,
          fadeOutSec,
          sampleRate,
        );
      }
      const timestampUs = Math.round(chunkStartSec * 1_000_000);
      const audioData = new AudioData({
        format: "f32-planar",
        sampleRate,
        numberOfFrames: frameCount,
        numberOfChannels: channels,
        timestamp: timestampUs,
        data: planar.buffer as ArrayBuffer,
      });
      audioEncoder.encode(audioData);
      audioData.close();
      audioCursorFrame += frameCount;
    }
  };

  let lastProgressEmit = 0;

  try {
    // Pre-encode audio track in full bulk so the video loop runs uninterrupted
    await pumpAudioUpTo(durationSec + 0.1);
    const keyFrameInterval = fps * 3;
    const exactFrameStepUs = 1_000_000 / fps;

    for (let i = 0; i < totalFrames; i++) {
      if (opts.signal.aborted) {
        throw new DOMException("Ekspor dibatalkan.", "AbortError");
      }
      if (videoMuxerError) throw videoMuxerError;
      if (audioMuxerError) throw audioMuxerError;

      const tLocal = Math.min(durationSec, i / fps);
      const tSong = clipTimeToSongTime(tLocal, trimStartSec);
      const frameAudio = analyzer.analyzeAt(tSong, opts.state.smoothing);

      renderer.render({
        ctx: offCtx,
        width,
        height,
        timeSec: tSong,
        elapsedSec: tLocal,
        isPlaying: true,
        freqData: frameAudio.freqData,
        beatFreqData: frameAudio.freqData,
        timeData: frameAudio.timeData,
        state: opts.state,
        lyrics: opts.lyrics,
        bgImageEl: opts.bgImageEl,
        bgVideoEl: opts.bgVideoEl,
        logoImageEl: opts.logoImageEl,
      });

      // Keep hardware/software encoder pipeline saturated without overflowing memory
      if (videoEncoder.encodeQueueSize > videoQueueLimit) {
        await waitForQueueDrain(
          () => videoEncoder.encodeQueueSize,
          Math.max(8, videoQueueLimit - 8),
          opts.signal,
        );
      }

      const frame = new VideoFrame(offCanvas, {
        timestamp: Math.round(i * exactFrameStepUs),
        duration: frameDurationUs,
      });
      videoEncoder.encode(frame, { keyFrame: i % keyFrameInterval === 0 });
      frame.close();

      const now = performance.now();
      if (i === 0 || i === totalFrames - 1 || now - lastProgressEmit > 220) {
        lastProgressEmit = now;
        const elapsedSec = Math.max(0.05, (now - tStart) / 1000);
        const doneFrames = i + 1;
        const mediaRenderedSec = doneFrames / fps;
        const speedMultiplier = mediaRenderedSec / elapsedSec;
        const remainingFrames = Math.max(0, totalFrames - doneFrames);
        const fpsEncode = doneFrames / elapsedSec;
        const etaSec = fpsEncode > 0 ? remainingFrames / fpsEncode : 0;
        const percent = Math.min(96, Math.round(4 + (doneFrames / totalFrames) * 92));

        opts.onProgress({
          phase: "encoding",
          percent,
          renderedFrames: doneFrames,
          totalFrames,
          elapsedSec,
          etaSec,
          speedMultiplier,
          containerLabel: container === "mp4" ? "MP4" : "WebM",
        });

        await yieldBackgroundTick();
      }
    }

    opts.onProgress({
      phase: "finalizing",
      percent: 98,
      renderedFrames: totalFrames,
      totalFrames,
      elapsedSec: (performance.now() - tStart) / 1000,
      etaSec: 0,
      speedMultiplier: durationSec / Math.max(0.1, (performance.now() - tStart) / 1000),
      containerLabel: container === "mp4" ? "MP4" : "WebM",
    });

    await Promise.all([
      flushEncoderWithTimeout(videoEncoder),
      flushEncoderWithTimeout(audioEncoder),
    ]);

    if (videoMuxerError) throw videoMuxerError;
    if (audioMuxerError) throw audioMuxerError;

    let blob: Blob;
    let mimeType: string;
    if (mp4Muxer && mp4Target) {
      mp4Muxer.finalize();
      mimeType = "video/mp4";
      blob = new Blob([mp4Target.buffer], { type: mimeType });
    } else if (webmMuxer && webmTarget) {
      webmMuxer.finalize();
      mimeType = "video/webm";
      blob = new Blob([webmTarget.buffer], { type: mimeType });
    } else {
      throw new Error("Muxer tidak terinisialisasi.");
    }

    const elapsedSec = (performance.now() - tStart) / 1000;
    return {
      blob,
      extension: container,
      mimeType,
      durationSec,
      width,
      height,
      fps,
      renderedFrames: totalFrames,
      elapsedSec,
    };
  } finally {
    try {
      if (videoEncoder.state !== "closed") videoEncoder.close();
    } catch {
      // ignore
    }
    try {
      if (audioEncoder.state !== "closed") audioEncoder.close();
    } catch {
      // ignore
    }
  }
}
