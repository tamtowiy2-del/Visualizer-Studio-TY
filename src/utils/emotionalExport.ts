import {
  ArrayBufferTarget as Mp4ArrayBufferTarget,
  Muxer as Mp4Muxer,
} from "mp4-muxer";
import {
  ArrayBufferTarget as WebmArrayBufferTarget,
  Muxer as WebmMuxer,
} from "webm-muxer";
import { drawEmotionalFrame, type DrawableMedia } from "../canvas/renderEmotional";
import type { EmotionalMediaRef, EmotionalProjectState } from "../types/phase2";
import type { LyricLine } from "../types/studio";
import {
  computeEmotionalFadeGain,
  getEmotionalProjectDuration,
  resolveEmotionalAudioWindow,
} from "./emotionalEngine";
import { fixRecordedVideoDuration } from "./videoDurationFix";
import { getExportDimensions } from "./visualizerMath";

export type EmotionalExportMode = "auto" | "record";

export interface EmotionalExportProgress {
  percent: number;
  phase: "preparing" | "rendering" | "finalizing";
  engineLabel: "WebCodecs MP4" | "WebCodecs WebM" | "Rekam Real-Time";
  elapsedSec: number;
  durationSec: number;
}

export interface EmotionalExportResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  extension: "mp4" | "webm";
  durationSec: number;
  width: number;
  height: number;
  engineLabel: "WebCodecs MP4" | "WebCodecs WebM" | "Rekam Real-Time";
}

export interface EmotionalExportCapabilities {
  webCodecs: boolean;
  mediaRecorder: boolean;
  preferredRecordMime: string;
  preferredRecordExt: "mp4" | "webm";
}

const RECORD_MIME_CANDIDATES = [
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
  "video/mp4",
];

function safeIsMimeSupported(mime: string): boolean {
  try {
    return (
      typeof MediaRecorder !== "undefined" &&
      typeof MediaRecorder.isTypeSupported === "function" &&
      MediaRecorder.isTypeSupported(mime)
    );
  } catch {
    return false;
  }
}

export function getEmotionalExportCapabilities(): EmotionalExportCapabilities {
  const hasWebCodecs =
    typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined";
  const hasCanvasStream =
    typeof document !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function";
  const hasMediaRecorder = typeof MediaRecorder !== "undefined" && hasCanvasStream;
  const preferredRecordMime = hasMediaRecorder
    ? RECORD_MIME_CANDIDATES.find(safeIsMimeSupported) ?? ""
    : "";
  const preferredRecordExt: "mp4" | "webm" = preferredRecordMime.includes("mp4") ? "mp4" : "webm";

  return {
    webCodecs: hasWebCodecs,
    mediaRecorder: hasMediaRecorder,
    preferredRecordMime,
    preferredRecordExt,
  };
}

export function triggerFileDownload(url: string, filename: string): void {
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch {
    // Manual download link stays visible in the export modal.
  }
}

function yieldTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function makeFilename(project: EmotionalProjectState, ext: "mp4" | "webm"): string {
  const safeName = (project.name || "TY_Emotional")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  const ratioTag = project.aspectRatio.replace(":", "x");
  return `${safeName || "TY_Emotional"}_${project.mode}_${ratioTag}_${project.resolution}.${ext}`;
}

function createAudioContext(): AudioContext {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error("AudioContext tidak tersedia di browser ini.");
  }
  return new AudioCtx();
}

async function decodeTrimmedAudioBuffer(
  audioFile: File,
  audioDurationHintSec: number,
  trimStartSec: number,
  trimEndSec: number,
  clipDurationSec: number,
  fadeInSec: number,
  fadeOutSec: number,
  volume: number,
  targetSampleRate?: number,
): Promise<{ buffer: AudioBuffer; sourceDurationSec: number }> {
  const arrayBuffer = await audioFile.arrayBuffer();
  const ctx = createAudioContext();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const srcSampleRate = decoded.sampleRate;
    const sourceDurationSec =
      Number.isFinite(decoded.duration) && decoded.duration > 0
        ? decoded.duration
        : Math.max(audioDurationHintSec, clipDurationSec);
    const win = resolveEmotionalAudioWindow(
      sourceDurationSec,
      trimStartSec,
      trimEndSec,
      clipDurationSec,
    );

    const channels = Math.min(2, Math.max(1, decoded.numberOfChannels));
    const totalFrames = Math.max(1, Math.floor(clipDurationSec * srcSampleRate));
    const offsetFrames = Math.max(0, Math.floor(win.startSec * srcSampleRate));

    const offline = new OfflineAudioContext(channels, totalFrames, srcSampleRate);
    const outBuffer = offline.createBuffer(channels, totalFrames, srcSampleRate);

    for (let c = 0; c < channels; c += 1) {
      const src = decoded.getChannelData(c);
      const dst = outBuffer.getChannelData(c);
      const available = Math.min(totalFrames, Math.max(0, src.length - offsetFrames));
      for (let i = 0; i < available; i += 1) {
        const t = i / srcSampleRate;
        const fade = computeEmotionalFadeGain(t, clipDurationSec, fadeInSec, fadeOutSec);
        dst[i] = src[offsetFrames + i] * fade * volume;
      }
    }

    if (targetSampleRate && targetSampleRate !== srcSampleRate) {
      const resampledFrames = Math.max(1, Math.ceil(clipDurationSec * targetSampleRate));
      const resampleCtx = new OfflineAudioContext(channels, resampledFrames, targetSampleRate);
      const srcNode = resampleCtx.createBufferSource();
      srcNode.buffer = outBuffer;
      srcNode.connect(resampleCtx.destination);
      srcNode.start(0);
      return { buffer: await resampleCtx.startRendering(), sourceDurationSec };
    }

    return { buffer: outBuffer, sourceDurationSec };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

async function resampleAudioBuffer(
  buffer: AudioBuffer,
  clipDurationSec: number,
  targetSampleRate: number,
): Promise<AudioBuffer> {
  if (buffer.sampleRate === targetSampleRate) return buffer;
  const channels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const resampledFrames = Math.max(1, Math.ceil(clipDurationSec * targetSampleRate));
  const resampleCtx = new OfflineAudioContext(channels, resampledFrames, targetSampleRate);
  const srcNode = resampleCtx.createBufferSource();
  srcNode.buffer = buffer;
  srcNode.connect(resampleCtx.destination);
  srcNode.start(0);
  return await resampleCtx.startRendering();
}

function collectReferencedVideoElements(
  project: EmotionalProjectState,
  resolveMediaElement: (ref: EmotionalMediaRef | null | undefined) => DrawableMedia | null,
): HTMLVideoElement[] {
  const refs: Array<EmotionalMediaRef | null | undefined> =
    project.mode === "quote"
      ? [project.quote.media]
      : project.mode === "mood"
        ? [project.mood.media]
        : project.story.scenes.map((s) => s.media);
  const videos = new Set<HTMLVideoElement>();
  for (const ref of refs) {
    const el = resolveMediaElement(ref);
    if (el instanceof HTMLVideoElement) {
      videos.add(el);
    }
  }
  return Array.from(videos);
}

interface SelectedWebCodecsConfig {
  codec: string;
  container: "mp4" | "webm";
  muxerCodec: "avc" | "vp9" | "vp8";
  audioCodec: string | null;
  audioSampleRate: number | null;
  hardwareAcceleration: HardwareAcceleration;
}

async function findSupportedAudioCodec(
  container: "mp4" | "webm",
  preferredSampleRate: number,
  channels: number,
): Promise<{ codec: string; sampleRate: number } | null> {
  if (typeof AudioEncoder === "undefined" || typeof AudioData === "undefined") {
    return null;
  }
  const ch = Math.min(2, Math.max(1, channels));
  const candidates =
    container === "mp4"
      ? [
          { codec: "mp4a.40.2", sampleRate: preferredSampleRate },
          { codec: "mp4a.40.2", sampleRate: 48000 },
          { codec: "mp4a.40.2", sampleRate: 44100 },
        ]
      : [
          { codec: "opus", sampleRate: 48000 },
          { codec: "opus", sampleRate: preferredSampleRate },
        ];
  for (const cand of candidates) {
    try {
      const support = await AudioEncoder.isConfigSupported({
        codec: cand.codec,
        sampleRate: cand.sampleRate,
        numberOfChannels: ch,
        bitrate: 160_000,
      });
      if (support.supported) return cand;
    } catch {
      // Try next sample rate
    }
  }
  return null;
}

async function pickWebCodecsConfig(
  width: number,
  height: number,
  fps: number,
  needsAudio: boolean,
  preferredSampleRate = 48000,
  channels = 2,
): Promise<SelectedWebCodecsConfig | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return null;
  const bitrate = width * height >= 1920 * 1080 * 0.9 ? 8_000_000 : 4_500_000;
  const candidates: Array<{ codec: string; container: "mp4" | "webm"; muxerCodec: "avc" | "vp9" | "vp8" }> = [
    { codec: "avc1.640028", container: "mp4", muxerCodec: "avc" },
    { codec: "avc1.4d002a", container: "mp4", muxerCodec: "avc" },
    { codec: "avc1.42002a", container: "mp4", muxerCodec: "avc" },
    { codec: "avc1.42001f", container: "mp4", muxerCodec: "avc" },
    { codec: "vp09.00.41.08", container: "webm", muxerCodec: "vp9" },
    { codec: "vp09.00.40.08", container: "webm", muxerCodec: "vp9" },
    { codec: "vp8", container: "webm", muxerCodec: "vp8" },
  ];

  // Probe audio encoder support per container first so we never drop user audio into a silent MP4
  const audioSupportByContainer = needsAudio
    ? {
        mp4: await findSupportedAudioCodec("mp4", preferredSampleRate, channels),
        webm: await findSupportedAudioCodec("webm", preferredSampleRate, channels),
      }
    : { mp4: null, webm: null };

  const accelModes: HardwareAcceleration[] = ["prefer-hardware", "no-preference"];
  for (const hardwareAcceleration of accelModes) {
    for (const cand of candidates) {
      if (needsAudio && !audioSupportByContainer[cand.container]) {
        continue;
      }
      try {
        const support = await VideoEncoder.isConfigSupported({
          codec: cand.codec,
          width,
          height,
          bitrate,
          framerate: fps,
          hardwareAcceleration,
        });
        if (support.supported) {
          const audio = audioSupportByContainer[cand.container];
          return {
            ...cand,
            audioCodec: audio?.codec ?? null,
            audioSampleRate: audio?.sampleRate ?? null,
            hardwareAcceleration,
          };
        }
      } catch {
        // Try next codec
      }
    }
  }
  return null;
}

async function waitForEncoderQueue(
  getSize: () => number,
  maxSize: number,
  signal: AbortSignal,
): Promise<void> {
  let spins = 0;
  while (getSize() > maxSize && spins < 300) {
    if (signal.aborted) throw new DOMException("Ekspor dibatalkan.", "AbortError");
    await new Promise((resolve) => setTimeout(resolve, 12));
    spins += 1;
  }
}

export async function recordEmotionalVideoRealtime(params: {
  project: EmotionalProjectState;
  audioFile: File | null;
  audioDurationSec: number;
  width: number;
  height: number;
  durationSec: number;
  resolveMediaElement: (ref: EmotionalMediaRef | null | undefined) => DrawableMedia | null;
  projectLyrics?: LyricLine[] | null;
  projectRawLyrics?: string | null;
  signal: AbortSignal;
  stopEarlySignal?: AbortSignal;
  onProgress: (p: EmotionalExportProgress) => void;
}): Promise<EmotionalExportResult> {
  const {
    project,
    audioFile,
    audioDurationSec,
    width,
    height,
    durationSec,
    resolveMediaElement,
    projectLyrics,
    projectRawLyrics,
    signal,
    stopEarlySignal,
    onProgress,
  } = params;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  // Keep recording canvas attached off-screen so Chromium compositor never throttles captureStream
  canvas.style.position = "fixed";
  canvas.style.left = "-9999px";
  canvas.style.top = "0";
  canvas.style.width = `${Math.max(16, Math.round(width / 16))}px`;
  canvas.style.height = `${Math.max(16, Math.round(height / 16))}px`;
  canvas.style.opacity = "0";
  canvas.style.pointerEvents = "none";
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    throw new Error("Canvas 2D tidak tersedia untuk merekam video.");
  }

  if (typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") {
    canvas.remove();
    throw new Error(
      "Browser Anda belum mendukung perekaman video secara langsung. Gunakan Chrome/Edge/Safari versi terbaru.",
    );
  }

  onProgress({
    phase: "preparing",
    percent: 2,
    engineLabel: "Rekam Real-Time",
    elapsedSec: 0,
    durationSec,
  });

  // Draw initial frame before creating/starting MediaRecorder so frame 0 is never blank black
  drawEmotionalFrame(ctx, {
    width,
    height,
    timeSec: 0,
    project,
    resolveMediaElement,
    projectLyrics,
    projectRawLyrics,
  });

  const stream = canvas.captureStream(project.fps);
  const videoTrack = stream.getVideoTracks()[0] as (MediaStreamTrack & { requestFrame?: () => void }) | undefined;
  let audioCtx: AudioContext | null = null;
  let sourceNode: AudioBufferSourceNode | null = null;
  const startedVideos: HTMLVideoElement[] = [];

  // Play referenced video background elements during real-time recording
  for (const vid of collectReferencedVideoElements(project, resolveMediaElement)) {
    try {
      if (vid.paused) {
        vid.muted = true;
        vid.loop = true;
        await vid.play();
        startedVideos.push(vid);
      }
    } catch {
      // Video may remain on its current frame if browser blocks playback
    }
  }

  try {
    if (audioFile) {
      try {
        const { buffer } = await decodeTrimmedAudioBuffer(
          audioFile,
          audioDurationSec,
          project.audio.trimStartSec,
          project.audio.trimEndSec,
          durationSec,
          project.audio.fadeInSec,
          project.audio.fadeOutSec,
          project.audio.volume,
        );
        audioCtx = createAudioContext();
        if (audioCtx.state === "suspended") {
          await audioCtx.resume().catch(() => undefined);
        }
        const dest = audioCtx.createMediaStreamDestination();
        sourceNode = audioCtx.createBufferSource();
        sourceNode.buffer = buffer;
        sourceNode.connect(dest);
        for (const track of dest.stream.getAudioTracks()) {
          stream.addTrack(track);
        }
      } catch {
        // Continue video-only if browser blocks audio decode on unusual file format
      }
    }

    const chosenMime = RECORD_MIME_CANDIDATES.find(safeIsMimeSupported) ?? "";
    const bitrate = width * height >= 1920 * 1080 * 0.9 ? 6_500_000 : 4_200_000;
    let recorder: MediaRecorder;
    try {
      recorder = chosenMime
        ? new MediaRecorder(stream, {
            mimeType: chosenMime,
            videoBitsPerSecond: bitrate,
          })
        : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }

    const effectiveMime = recorder.mimeType || chosenMime || "video/webm";
    const isMp4 = effectiveMime.includes("mp4");
    const ext: "mp4" | "webm" = isMp4 ? "mp4" : "webm";
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const stopPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: effectiveMime }));
      };
      recorder.onerror = () => {
        reject(new Error("Perekaman video gagal. Coba resolusi 720p atau tutup tab berat lainnya."));
      };
    });

    const startMs = performance.now();
    recorder.start(200);
    videoTrack?.requestFrame?.();
    sourceNode?.start(0);

    let recordedDurationSec = durationSec;
    await new Promise<void>((resolve, reject) => {
      let rafId = 0;
      const step = () => {
        if (signal.aborted) {
          cancelAnimationFrame(rafId);
          if (recorder.state !== "inactive") {
            try {
              recorder.stop();
            } catch {
              // ignore
            }
          }
          reject(new DOMException("Ekspor dibatalkan.", "AbortError"));
          return;
        }
        const elapsedSec = (performance.now() - startMs) / 1000;
        if (stopEarlySignal?.aborted && elapsedSec >= 0.4) {
          recordedDurationSec = Math.max(0.5, elapsedSec);
          resolve();
          return;
        }
        const t = Math.min(durationSec, elapsedSec);
        drawEmotionalFrame(ctx, {
          width,
          height,
          timeSec: t,
          project,
          resolveMediaElement,
          projectLyrics,
          projectRawLyrics,
        });
        videoTrack?.requestFrame?.();
        onProgress({
          phase: "rendering",
          percent: Math.min(98, Math.round((t / durationSec) * 100)),
          engineLabel: "Rekam Real-Time",
          elapsedSec: t,
          durationSec,
        });
        if (elapsedSec >= durationSec) {
          recordedDurationSec = durationSec;
          resolve();
          return;
        }
        rafId = requestAnimationFrame(step);
      };
      rafId = requestAnimationFrame(step);
    });

    try {
      sourceNode?.stop();
    } catch {
      // ignore
    }
    onProgress({
      phase: "finalizing",
      percent: 99,
      engineLabel: "Rekam Real-Time",
      elapsedSec: recordedDurationSec,
      durationSec,
    });
    if (recorder.state === "recording") {
      try {
        recorder.requestData();
      } catch {
        // ignore
      }
      // Small flush tick so the final encoded frames arrive before stop()
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
    if (recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }

    const rawBlob = await stopPromise;
    if (rawBlob.size === 0) {
      throw new Error(
        "Rekaman menghasilkan file kosong (0 byte). Browser belum berhasil mengkodekan frame video — coba gunakan Chrome/Edge atau resolusi 720p.",
      );
    }

    const fixedBlob = await fixRecordedVideoDuration(
      rawBlob,
      ext,
      Math.max(500, recordedDurationSec * 1000),
    );

    return {
      blob: fixedBlob,
      filename: makeFilename(project, ext),
      mimeType: effectiveMime,
      extension: ext,
      durationSec: Number(recordedDurationSec.toFixed(2)),
      width,
      height,
      engineLabel: "Rekam Real-Time",
    };
  } finally {
    canvas.remove();
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // ignore
      }
    }
    for (const vid of startedVideos) {
      try {
        vid.pause();
      } catch {
        // ignore
      }
    }
    await audioCtx?.close().catch(() => undefined);
  }
}

export async function exportEmotionalVideo(params: {
  project: EmotionalProjectState;
  audioFile: File | null;
  audioDurationSec: number;
  resolveMediaElement: (ref: EmotionalMediaRef | null | undefined) => DrawableMedia | null;
  projectLyrics?: LyricLine[] | null;
  projectRawLyrics?: string | null;
  mode?: EmotionalExportMode;
  signal: AbortSignal;
  stopEarlySignal?: AbortSignal;
  onProgress: (p: EmotionalExportProgress) => void;
}): Promise<EmotionalExportResult> {
  const {
    project,
    audioFile,
    audioDurationSec,
    resolveMediaElement,
    projectLyrics,
    projectRawLyrics,
    mode = "auto",
    signal,
    stopEarlySignal,
    onProgress,
  } = params;
  const dims = getExportDimensions(project.aspectRatio, project.resolution);
  const width = dims.width % 2 === 0 ? dims.width : dims.width + 1;
  const height = dims.height % 2 === 0 ? dims.height : dims.height + 1;
  const visualDur = getEmotionalProjectDuration(project);
  const fps = project.fps;

  // Explicit Real-Time Recorder mode (like Music Visualizer)
  if (mode === "record") {
    return recordEmotionalVideoRealtime({
      project,
      audioFile,
      audioDurationSec,
      width,
      height,
      durationSec: visualDur,
      resolveMediaElement,
      projectLyrics,
      projectRawLyrics,
      signal,
      stopEarlySignal,
      onProgress,
    });
  }

  onProgress({
    phase: "preparing",
    percent: 2,
    engineLabel: "WebCodecs MP4",
    elapsedSec: 0,
    durationSec: visualDur,
  });

  // Decode audio up front so WebCodecs picks a compatible sample rate and true audio duration
  let predecodedAudio: AudioBuffer | null = null;
  if (audioFile) {
    try {
      const decoded = await decodeTrimmedAudioBuffer(
        audioFile,
        audioDurationSec,
        project.audio.trimStartSec,
        project.audio.trimEndSec,
        visualDur,
        project.audio.fadeInSec,
        project.audio.fadeOutSec,
        project.audio.volume,
      );
      predecodedAudio = decoded.buffer;
    } catch {
      // Fall back to MediaRecorder if WebCodecs path can't decode audio cleanly
      return recordEmotionalVideoRealtime({
        project,
        audioFile,
        audioDurationSec,
        width,
        height,
        durationSec: visualDur,
        resolveMediaElement,
        projectLyrics,
        projectRawLyrics,
        signal,
        stopEarlySignal,
        onProgress,
      });
    }
  }

  const vcConfig = await pickWebCodecsConfig(
    width,
    height,
    fps,
    Boolean(predecodedAudio),
    predecodedAudio?.sampleRate ?? 48000,
    predecodedAudio?.numberOfChannels ?? 2,
  );
  if (!vcConfig) {
    return recordEmotionalVideoRealtime({
      project,
      audioFile,
      audioDurationSec,
      width,
      height,
      durationSec: visualDur,
      resolveMediaElement,
      projectLyrics,
      projectRawLyrics,
      signal,
      stopEarlySignal,
      onProgress,
    });
  }

  const engineLabel = vcConfig.container === "mp4" ? "WebCodecs MP4" : "WebCodecs WebM";
  onProgress({
    phase: "preparing",
    percent: 5,
    engineLabel,
    elapsedSec: 0,
    durationSec: visualDur,
  });

  let videoEncoder: VideoEncoder | null = null;
  let audioEncoder: AudioEncoder | null = null;

  try {
    let audioBuffer: AudioBuffer | null = predecodedAudio;
    if (audioBuffer && vcConfig.audioSampleRate && audioBuffer.sampleRate !== vcConfig.audioSampleRate) {
      audioBuffer = await resampleAudioBuffer(audioBuffer, visualDur, vcConfig.audioSampleRate);
    }

    const includeEncodedAudio = Boolean(audioBuffer && vcConfig.audioCodec);
    const bitrate = width * height >= 1920 * 1080 * 0.9 ? 8_000_000 : 4_500_000;

    let mp4Target: Mp4ArrayBufferTarget | null = null;
    let mp4Muxer: Mp4Muxer<Mp4ArrayBufferTarget> | null = null;
    let webmTarget: WebmArrayBufferTarget | null = null;
    let webmMuxer: WebmMuxer<WebmArrayBufferTarget> | null = null;

    if (vcConfig.container === "mp4") {
      mp4Target = new Mp4ArrayBufferTarget();
      mp4Muxer = new Mp4Muxer({
        target: mp4Target,
        video: { codec: "avc", width, height },
        audio:
          includeEncodedAudio && audioBuffer
            ? {
                codec: "aac",
                sampleRate: audioBuffer.sampleRate,
                numberOfChannels: Math.min(2, Math.max(1, audioBuffer.numberOfChannels)),
              }
            : undefined,
        fastStart: "in-memory",
      });
    } else {
      webmTarget = new WebmArrayBufferTarget();
      webmMuxer = new WebmMuxer({
        target: webmTarget,
        video: { codec: vcConfig.muxerCodec === "vp8" ? "V_VP8" : "V_VP9", width, height },
        audio:
          includeEncodedAudio && audioBuffer
            ? {
                codec: "A_OPUS",
                sampleRate: audioBuffer.sampleRate,
                numberOfChannels: Math.min(2, Math.max(1, audioBuffer.numberOfChannels)),
              }
            : undefined,
      });
    }

    let encodeError: Error | null = null;
    videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        if (mp4Muxer) mp4Muxer.addVideoChunk(chunk, meta);
        else if (webmMuxer) webmMuxer.addVideoChunk(chunk, meta);
      },
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });

    videoEncoder.configure({
      codec: vcConfig.codec,
      width,
      height,
      bitrate,
      framerate: fps,
      hardwareAcceleration: vcConfig.hardwareAcceleration,
    });

    if (includeEncodedAudio && audioBuffer && vcConfig.audioCodec) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => {
          if (mp4Muxer) mp4Muxer.addAudioChunk(chunk, meta);
          else if (webmMuxer) webmMuxer.addAudioChunk(chunk, meta);
        },
        error: (err) => {
          encodeError = err instanceof Error ? err : new Error(String(err));
        },
      });
      audioEncoder.configure({
        codec: vcConfig.audioCodec,
        sampleRate: audioBuffer.sampleRate,
        numberOfChannels: Math.min(2, Math.max(1, audioBuffer.numberOfChannels)),
        bitrate: 160_000,
      });

      const chunkSize = 1024;
      const channels = Math.min(2, Math.max(1, audioBuffer.numberOfChannels));
      for (let offset = 0; offset < audioBuffer.length; offset += chunkSize) {
        if (signal.aborted) throw new DOMException("Ekspor dibatalkan.", "AbortError");
        if (encodeError) throw encodeError;
        await waitForEncoderQueue(() => audioEncoder?.encodeQueueSize ?? 0, 24, signal);
        const frameCount = Math.min(chunkSize, audioBuffer.length - offset);
        const planar = new Float32Array(frameCount * channels);
        for (let c = 0; c < channels; c += 1) {
          planar.set(audioBuffer.getChannelData(c).subarray(offset, offset + frameCount), c * frameCount);
        }
        const audioData = new AudioData({
          format: "f32-planar",
          sampleRate: audioBuffer.sampleRate,
          numberOfFrames: frameCount,
          numberOfChannels: channels,
          timestamp: Math.round((offset / audioBuffer.sampleRate) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
      }
      await audioEncoder.flush();
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D tidak tersedia untuk ekspor.");

    const totalFrames = Math.max(1, Math.round(visualDur * fps));
    for (let i = 0; i < totalFrames; i += 1) {
      if (signal.aborted) {
        throw new DOMException("Ekspor dibatalkan.", "AbortError");
      }
      if (encodeError) throw encodeError;

      await waitForEncoderQueue(() => videoEncoder?.encodeQueueSize ?? 0, 10, signal);

      const timeSec = i / fps;
      drawEmotionalFrame(ctx, {
        width,
        height,
        timeSec,
        project,
        resolveMediaElement,
        projectLyrics,
        projectRawLyrics,
      });

      const frame = new VideoFrame(canvas, {
        timestamp: Math.round(timeSec * 1_000_000),
        duration: Math.round((1 / fps) * 1_000_000),
      });
      videoEncoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();

      if (i % 6 === 0) {
        onProgress({
          phase: "rendering",
          percent: Math.min(96, 8 + Math.round(((i + 1) / totalFrames) * 88)),
          engineLabel,
          elapsedSec: timeSec,
          durationSec: visualDur,
        });
        await yieldTick();
      }
    }

    onProgress({
      phase: "finalizing",
      percent: 98,
      engineLabel,
      elapsedSec: visualDur,
      durationSec: visualDur,
    });
    await videoEncoder.flush();
    if (encodeError) throw encodeError;

    let blob: Blob;
    let ext: "mp4" | "webm";
    let mimeType: string;

    if (mp4Muxer && mp4Target) {
      mp4Muxer.finalize();
      blob = new Blob([mp4Target.buffer], { type: "video/mp4" });
      ext = "mp4";
      mimeType = "video/mp4";
    } else if (webmMuxer && webmTarget) {
      webmMuxer.finalize();
      blob = new Blob([webmTarget.buffer], { type: "video/webm" });
      ext = "webm";
      mimeType = "video/webm";
    } else {
      throw new Error("Output muxer tidak tersedia.");
    }

    if (blob.size === 0) {
      throw new Error("Hasil WebCodecs kosong.");
    }

    return {
      blob,
      filename: makeFilename(project, ext),
      mimeType,
      extension: ext,
      durationSec: visualDur,
      width,
      height,
      engineLabel,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    // Seamless fallback to real-time MediaRecorder (like Music Visualizer) whenever WebCodecs fails at runtime
    return recordEmotionalVideoRealtime({
      project,
      audioFile,
      audioDurationSec,
      width,
      height,
      durationSec: visualDur,
      resolveMediaElement,
      projectLyrics,
      projectRawLyrics,
      signal,
      stopEarlySignal,
      onProgress,
    });
  } finally {
    try {
      if (videoEncoder && videoEncoder.state !== "closed") videoEncoder.close();
    } catch {
      // ignore
    }
    try {
      if (audioEncoder && audioEncoder.state !== "closed") audioEncoder.close();
    } catch {
      // ignore
    }
  }
}
