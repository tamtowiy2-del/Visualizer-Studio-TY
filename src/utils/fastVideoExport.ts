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

interface SupportedVideoCandidate {
  codec: string;
  container: "mp4" | "webm";
  muxerCodec: "avc" | "vp9" | "vp8";
  hardwareAcceleration: HardwareAcceleration;
  latencyMode: LatencyMode;
  useDomCanvas?: boolean;
  usePixelBuffer?: boolean;
}

interface SupportedAudioConfig {
  codec: string;
  muxerCodec: "aac" | "opus";
  sampleRate: number;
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

function toTightArrayBuffer(view: Float32Array): ArrayBuffer {
  if (view.byteOffset === 0 && view.buffer.byteLength === view.byteLength) {
    return view.buffer as ArrayBuffer;
  }
  return view.slice().buffer as ArrayBuffer;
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

async function waitForImageReady(
  img: HTMLImageElement | null | undefined,
  timeoutMs = 1800,
): Promise<void> {
  if (!img) return;
  if (img.complete && img.naturalWidth > 0) return;
  await Promise.race([
    new Promise<void>((resolve) => {
      if (img.complete) {
        resolve();
        return;
      }
      const finish = () => {
        img.removeEventListener("load", finish);
        img.removeEventListener("error", finish);
        resolve();
      };
      img.addEventListener("load", finish, { once: true });
      img.addEventListener("error", finish, { once: true });
      if (typeof img.decode === "function") {
        void img.decode().then(finish, () => {
          // wait for load/error or timeout
        });
      }
    }),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

async function pickSupportedVideoConfigs(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
  allowedContainers: { mp4: boolean; webm: boolean },
): Promise<SupportedVideoCandidate[]> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") {
    return [];
  }

  const isUltraRes = width * height >= 2560 * 1440 * 0.9;
  const mp4Candidates: Array<{
    codec: string;
    container: "mp4";
    muxerCodec: "avc";
  }> = isUltraRes
    ? [
        { codec: "avc1.640033", container: "mp4", muxerCodec: "avc" }, // H.264 High L5.1 (2K/4K)
        { codec: "avc1.640028", container: "mp4", muxerCodec: "avc" },
        { codec: "avc1.4d002a", container: "mp4", muxerCodec: "avc" },
        { codec: "avc1.42001f", container: "mp4", muxerCodec: "avc" },
      ]
    : [
        { codec: "avc1.640028", container: "mp4", muxerCodec: "avc" }, // H.264 High L4.0 (best <=1080p compat)
        { codec: "avc1.4d002a", container: "mp4", muxerCodec: "avc" }, // H.264 Main L4.2
        { codec: "avc1.42001f", container: "mp4", muxerCodec: "avc" }, // H.264 Baseline L3.1
        { codec: "avc1.640033", container: "mp4", muxerCodec: "avc" },
      ];

  const webmQualityCandidates: Array<{
    codec: string;
    container: "webm";
    muxerCodec: "vp9" | "vp8";
  }> = [
    { codec: "vp09.00.41.08", container: "webm", muxerCodec: "vp9" },
    { codec: "vp09.00.10.08", container: "webm", muxerCodec: "vp9" },
    { codec: "vp8", container: "webm", muxerCodec: "vp8" },
  ];

  // For software/fallback WebM, VP8 realtime + CPU RGBA buffer has zero lookahead/GPU stall
  const webmRealtimeCandidates: Array<{
    codec: string;
    container: "webm";
    muxerCodec: "vp9" | "vp8";
  }> = [
    { codec: "vp8", container: "webm", muxerCodec: "vp8" },
    { codec: "vp09.00.10.08", container: "webm", muxerCodec: "vp9" },
    { codec: "vp09.00.41.08", container: "webm", muxerCodec: "vp9" },
  ];

  const supported: SupportedVideoCandidate[] = [];
  const seen = new Set<string>();

  const tryPass = async (
    hw: HardwareAcceleration,
    latencyMode: LatencyMode,
    webmList: typeof webmQualityCandidates,
    usePixelBuffer: boolean,
  ) => {
    const ordered = [
      ...(allowedContainers.mp4 ? mp4Candidates : []),
      ...(allowedContainers.webm ? webmList : []),
    ];
    for (const cand of ordered) {
      const key = `${cand.codec}|${hw}|${latencyMode}|${usePixelBuffer ? "rgba" : "canvas"}`;
      if (seen.has(key)) continue;
      try {
        const res = await VideoEncoder.isConfigSupported({
          codec: cand.codec,
          width,
          height,
          bitrate,
          framerate: fps,
          hardwareAcceleration: hw,
          latencyMode,
        });
        if (res.supported) {
          seen.add(key);
          supported.push({ ...cand, hardwareAcceleration: hw, latencyMode, usePixelBuffer });
        }
      } catch {
        // Ignore unsupported codec/accel probe
      }
    }
  };

  // 1) Hardware quality with zero-copy canvas VideoFrame (fastest on real GPUs)
  await tryPass("prefer-hardware", "quality", webmQualityCandidates, false);
  // 2) No-preference realtime with CPU RGBA pixel buffer (avoids GPU-mailbox stalls on software encoders)
  await tryPass("no-preference", "realtime", webmRealtimeCandidates, true);
  // 3) Explicit software realtime with CPU RGBA pixel buffer
  await tryPass("prefer-software", "realtime", webmRealtimeCandidates, true);
  // 4) Safety fallback: DOM canvas VideoFrame if RGBA path ever fails on an exotic browser
  if (supported.length > 0) {
    const best = supported[0];
    supported.push({ ...best, useDomCanvas: true, usePixelBuffer: false });
  }

  return supported;
}

async function pickSupportedAudioConfig(
  container: "mp4" | "webm",
  sampleRate: number,
  numberOfChannels: number,
): Promise<SupportedAudioConfig | null> {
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
        return { codec: cand.codec, muxerCodec: cand.muxerCodec, sampleRate: cand.sr };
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
 * Bounded queue wait that tracks both queue shrinkage and emitted chunk count
 * so healthy software encoders never trip false stalls while hung encoders exit promptly.
 */
async function waitForQueueDrain(
  getQueueSize: () => number,
  maxQueue: number,
  signal: AbortSignal,
  stallTimeoutMs = 15000,
  getOutputCount?: () => number,
): Promise<void> {
  if (getQueueSize() <= maxQueue) return;
  let lastSize = getQueueSize();
  let lastOut = getOutputCount ? getOutputCount() : 0;
  let lastProgressAt = performance.now();

  while (getQueueSize() > maxQueue) {
    if (signal.aborted) {
      throw new DOMException("Ekspor dibatalkan.", "AbortError");
    }
    const now = performance.now();
    const curSize = getQueueSize();
    const curOut = getOutputCount ? getOutputCount() : 0;
    if (curSize < lastSize || curOut > lastOut) {
      lastSize = curSize;
      lastOut = curOut;
      lastProgressAt = now;
    } else if (now - lastProgressAt > stallTimeoutMs) {
      throw new Error("ENCODER_STALLED");
    }
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
}

async function flushEncoderWithTimeout(
  encoder: { flush: () => Promise<void>; state: string },
  timeoutMs = 45000,
  signal?: AbortSignal,
): Promise<void> {
  if (encoder.state !== "configured") return;
  if (signal?.aborted) {
    throw new DOMException("Ekspor dibatalkan.", "AbortError");
  }
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error("ENCODER_FLUSH_TIMEOUT"));
      }
    }, timeoutMs);
    const onAbort = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new DOMException("Ekspor dibatalkan.", "AbortError"));
      }
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    encoder.flush().then(
      () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          signal?.removeEventListener("abort", onAbort);
          resolve();
        }
      },
      (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          signal?.removeEventListener("abort", onAbort);
          reject(err);
        }
      },
    );
  });
}

function createRenderCanvas(
  width: number,
  height: number,
  forceDomCanvas = false,
  willReadFrequently = false,
): {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
} {
  const ctxOpts: CanvasRenderingContext2DSettings = willReadFrequently
    ? { alpha: false, willReadFrequently: true }
    : { alpha: false };
  // Prefer OffscreenCanvas without desynchronized flag so VideoFrame always receives complete flushed frames
  if (!forceDomCanvas && typeof OffscreenCanvas !== "undefined") {
    try {
      const oc = new OffscreenCanvas(width, height);
      const ctx = oc.getContext("2d", ctxOpts);
      if (ctx) return { canvas: oc, ctx };
    } catch {
      // Fallback to DOM canvas
    }
  }
  const domCanvas = document.createElement("canvas");
  domCanvas.width = width;
  domCanvas.height = height;
  const ctx = domCanvas.getContext("2d", ctxOpts);
  if (!ctx) {
    throw new Error("Canvas 2D context tidak tersedia untuk ekspor cepat.");
  }
  return { canvas: domCanvas, ctx };
}

async function encodeWithCandidate(params: {
  opts: FastExportOptions;
  videoSupport: SupportedVideoCandidate;
  audioSupport: SupportedAudioConfig;
  decoded: AudioBuffer;
  encodeBuffer: AudioBuffer;
  encodeStartSample: number;
  encodeEndSample: number;
  width: number;
  height: number;
  fps: ExportFps;
  bitrate: number;
  durationSec: number;
  trimStartSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  channels: number;
  tStart: number;
}): Promise<FastExportResult> {
  const {
    opts,
    videoSupport,
    audioSupport,
    decoded,
    encodeBuffer,
    encodeStartSample,
    encodeEndSample,
    width,
    height,
    fps,
    bitrate,
    durationSec,
    trimStartSec,
    fadeInSec,
    fadeOutSec,
    channels,
    tStart,
  } = params;

  const container = videoSupport.container;
  const encodeSampleRate = audioSupport.sampleRate;
  const totalFrames = Math.max(1, Math.ceil(durationSec * fps));
  const frameDurationUs = Math.round(1_000_000 / fps);
  const isHardware = videoSupport.hardwareAcceleration === "prefer-hardware";

  let videoMuxerError: Error | null = null;
  let audioMuxerError: Error | null = null;
  let videoOutputCount = 0;
  let audioOutputCount = 0;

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
            // CRITICAL: match actual encoded sample rate (e.g., 48000 Hz after resampling)
            sampleRate: encodeSampleRate,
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
            sampleRate: encodeSampleRate,
          },
          firstTimestampBehavior: "offset",
        })
      : null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      videoOutputCount += 1;
      try {
        if (mp4Muxer) mp4Muxer.addVideoChunk(chunk, meta);
        else if (webmMuxer) webmMuxer.addVideoChunk(chunk, meta);
      } catch (err) {
        videoMuxerError = err instanceof Error ? err : new Error(String(err));
      }
    },
    error: (err) => {
      videoMuxerError = err instanceof Error ? err : new Error(String(err));
    },
  });

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => {
      audioOutputCount += 1;
      try {
        if (mp4Muxer) mp4Muxer.addAudioChunk(chunk, meta);
        else if (webmMuxer) webmMuxer.addAudioChunk(chunk, meta);
      } catch (err) {
        audioMuxerError = err instanceof Error ? err : new Error(String(err));
      }
    },
    error: (err) => {
      audioMuxerError = err instanceof Error ? err : new Error(String(err));
    },
  });

  try {
    videoEncoder.configure({
      codec: videoSupport.codec,
      width,
      height,
      bitrate,
      framerate: fps,
      hardwareAcceleration: videoSupport.hardwareAcceleration,
      latencyMode: videoSupport.latencyMode,
    });

    audioEncoder.configure({
      codec: audioSupport.codec,
      numberOfChannels: channels,
      sampleRate: encodeSampleRate,
      bitrate: 192_000,
    });

    const usePixelBuffer = Boolean(videoSupport.usePixelBuffer);
    const { canvas: offCanvas, ctx: offCtx } = createRenderCanvas(
      width,
      height,
      Boolean(videoSupport.useDomCanvas),
      usePixelBuffer,
    );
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
    let audioCursorFrame = encodeStartSample;
    const videoQueueLimit = isHardware ? 20 : 12;
    const stallTimeoutMs = isHardware ? 15000 : 20000;

    if (trimStartSec > 0) {
      for (let w = 4; w >= 1; w--) {
        analyzer.analyzeAt(Math.max(0, trimStartSec - w / fps), opts.state.smoothing);
      }
    }

    const pumpAudioUpTo = async (targetLocalSec: number) => {
      const targetSample = Math.min(
        encodeEndSample,
        encodeStartSample + Math.ceil(Math.max(0, targetLocalSec) * encodeSampleRate),
      );
      while (audioCursorFrame < targetSample) {
        if (audioMuxerError) throw audioMuxerError;
        if (opts.signal.aborted) throw new DOMException("Ekspor dibatalkan.", "AbortError");

        if (audioEncoder.encodeQueueSize > 32) {
          await waitForQueueDrain(
            () => audioEncoder.encodeQueueSize,
            16,
            opts.signal,
            15000,
            () => audioOutputCount,
          );
        }

        const frameCount = Math.min(audioChunkSize, encodeEndSample - audioCursorFrame);
        const planar = fillAudioChunkPlanar(
          encodeBuffer,
          audioScratch,
          audioCursorFrame,
          frameCount,
        );
        const localOffsetFrames = audioCursorFrame - encodeStartSample;
        const chunkStartSec = localOffsetFrames / encodeSampleRate;
        if (fadeInSec > 0 || fadeOutSec > 0) {
          applyFadeToPlanarChunk(
            planar,
            frameCount,
            channels,
            chunkStartSec,
            durationSec,
            fadeInSec,
            fadeOutSec,
            encodeSampleRate,
          );
        }
        const timestampUs = Math.round(chunkStartSec * 1_000_000);
        const audioData = new AudioData({
          format: "f32-planar",
          sampleRate: encodeSampleRate,
          numberOfFrames: frameCount,
          numberOfChannels: channels,
          timestamp: timestampUs,
          data: toTightArrayBuffer(planar),
        });
        audioEncoder.encode(audioData);
        audioData.close();
        audioCursorFrame += frameCount;
      }
    };

    // Pre-encode full audio buffer cleanly
    await pumpAudioUpTo(durationSec + 0.1);
    const keyFrameInterval = Math.max(1, fps * 2);
    const exactFrameStepUs = 1_000_000 / fps;
    const encodeStart = performance.now();
    let lastProgressEmit = 0;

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
        ctx: offCtx as CanvasRenderingContext2D,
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

      // Smooth backpressure without mid-stream flush (keeps GOP continuity intact on software encoders)
      if (videoEncoder.encodeQueueSize > videoQueueLimit) {
        await waitForQueueDrain(
          () => videoEncoder.encodeQueueSize,
          Math.max(4, Math.floor(videoQueueLimit / 2)),
          opts.signal,
          stallTimeoutMs,
          () => videoOutputCount,
        );
      }

      const timestampUs = Math.round(i * exactFrameStepUs);
      let frame: VideoFrame;
      if (usePixelBuffer) {
        const imgData = (offCtx as CanvasRenderingContext2D).getImageData(0, 0, width, height);
        frame = new VideoFrame(imgData.data, {
          format: "RGBA",
          codedWidth: width,
          codedHeight: height,
          timestamp: timestampUs,
          duration: frameDurationUs,
        });
      } else {
        frame = new VideoFrame(offCanvas, {
          timestamp: timestampUs,
          duration: frameDurationUs,
        });
      }
      videoEncoder.encode(frame, { keyFrame: i % keyFrameInterval === 0 });
      frame.close();

      const now = performance.now();
      if (i === 0 || i === totalFrames - 1 || now - lastProgressEmit > 200) {
        lastProgressEmit = now;
        const loopElapsedSec = Math.max(0.05, (now - encodeStart) / 1000);
        const totalElapsedSec = Math.max(0.05, (now - tStart) / 1000);
        const doneFrames = i + 1;
        const mediaRenderedSec = doneFrames / fps;
        const speedMultiplier = mediaRenderedSec / loopElapsedSec;
        const remainingFrames = Math.max(0, totalFrames - doneFrames);
        const fpsEncode = doneFrames / loopElapsedSec;
        const etaSec = i === 0 ? 0 : fpsEncode > 0 ? remainingFrames / fpsEncode : 0;
        const percent = Math.min(96, Math.round(4 + (doneFrames / totalFrames) * 92));

        opts.onProgress({
          phase: "encoding",
          percent,
          renderedFrames: doneFrames,
          totalFrames,
          elapsedSec: totalElapsedSec,
          etaSec,
          speedMultiplier,
          containerLabel: container === "mp4" ? "MP4" : "WebM",
        });

        await yieldBackgroundTick();
      } else if (!isHardware) {
        // Yield between software-encoded frames so the browser UI & encoder threads stay responsive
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
      speedMultiplier: durationSec / Math.max(0.1, (performance.now() - encodeStart) / 1000),
      containerLabel: container === "mp4" ? "MP4" : "WebM",
    });

    await Promise.all([
      flushEncoderWithTimeout(videoEncoder, isHardware ? 30000 : 60000, opts.signal),
      flushEncoderWithTimeout(audioEncoder, 30000, opts.signal),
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

    if (blob.size < 1024) {
      throw new Error("EMPTY_OUTPUT");
    }

    return {
      blob,
      extension: container,
      mimeType,
      durationSec,
      width,
      height,
      fps,
      renderedFrames: totalFrames,
      elapsedSec: (performance.now() - tStart) / 1000,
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

/**
 * Renders the full audio+visual track faster than real-time using WebCodecs + mp4-muxer/webm-muxer.
 * Automatically tries fallback codecs/acceleration/latency/canvas modes before throwing WEBCODECS_UNSUPPORTED.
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

  if (!isFastWebCodecsSupported()) {
    throw new Error("WEBCODECS_UNSUPPORTED");
  }

  // Ensure active background photo & logo are fully loaded before frame 0 so exports never drop to gradient
  const activeBgImg =
    opts.state.bgPreset === "custom_image"
      ? opts.bgImageEl
      : opts.presetBgImages?.get(opts.state.bgPreset) ?? null;
  await Promise.all([
    waitForImageReady(activeBgImg, 1800),
    waitForImageReady(opts.logoImageEl, 1200),
  ]);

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

  const [mp4AudioSupport, webmAudioSupport] = await Promise.all([
    pickSupportedAudioConfig("mp4", sampleRate, channels),
    pickSupportedAudioConfig("webm", sampleRate, channels),
  ]);
  const videoCandidates = await pickSupportedVideoConfigs(width, height, fps, bitrate, {
    mp4: Boolean(mp4AudioSupport),
    webm: Boolean(webmAudioSupport),
  });
  if (videoCandidates.length === 0) {
    throw new Error("WEBCODECS_UNSUPPORTED");
  }

  // Cache resampled audio buffers per target sample rate so retries don't re-resample
  const resampledCache = new Map<
    number,
    { buffer: AudioBuffer; startSample: number; endSample: number }
  >();
  const getEncodeBuffer = async (targetRate: number) => {
    const existing = resampledCache.get(targetRate);
    if (existing) return existing;
    if (targetRate === sampleRate) {
      const entry = { buffer: decoded, startSample, endSample };
      resampledCache.set(targetRate, entry);
      return entry;
    }
    const resampledFrames = Math.max(1, Math.ceil(durationSec * targetRate));
    const resampleCtx = new OfflineAudioContext(channels, resampledFrames, targetRate);
    const srcNode = resampleCtx.createBufferSource();
    srcNode.buffer = decoded;
    srcNode.connect(resampleCtx.destination);
    srcNode.start(0, trimStartSec, durationSec);
    const rendered = await resampleCtx.startRendering();
    const entry = { buffer: rendered, startSample: 0, endSample: rendered.length };
    resampledCache.set(targetRate, entry);
    return entry;
  };

  let lastErr: unknown = null;
  for (const videoSupport of videoCandidates) {
    if (opts.signal.aborted) {
      throw new DOMException("Ekspor dibatalkan.", "AbortError");
    }
    const audioSupport = videoSupport.container === "mp4" ? mp4AudioSupport : webmAudioSupport;
    if (!audioSupport) continue;

    try {
      opts.onProgress({
        phase: "preparing",
        percent: 3,
        renderedFrames: 0,
        totalFrames: Math.max(1, Math.ceil(durationSec * fps)),
        elapsedSec: (performance.now() - tStart) / 1000,
        etaSec: 0,
        speedMultiplier: 0,
        containerLabel: videoSupport.container === "mp4" ? "MP4" : "WebM",
      });
      const audioPrep = await getEncodeBuffer(audioSupport.sampleRate);
      return await encodeWithCandidate({
        opts,
        videoSupport,
        audioSupport,
        decoded,
        encodeBuffer: audioPrep.buffer,
        encodeStartSample: audioPrep.startSample,
        encodeEndSample: audioPrep.endSample,
        width,
        height,
        fps,
        bitrate,
        durationSec,
        trimStartSec,
        fadeInSec,
        fadeOutSec,
        channels,
        tStart,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }
      lastErr = err;
      console.warn(
        `[fastVideoExport] Candidate failed (${videoSupport.codec} ${videoSupport.hardwareAcceleration} ${videoSupport.latencyMode}${videoSupport.usePixelBuffer ? " rgba" : " canvas"}${videoSupport.useDomCanvas ? " domCanvas" : ""}):`,
        err,
      );
      // Try next supported codec / acceleration / latency / canvas candidate
      continue;
    }
  }

  console.warn("[fastVideoExport] All WebCodecs candidates failed:", lastErr);
  throw new Error("WEBCODECS_UNSUPPORTED");
}
