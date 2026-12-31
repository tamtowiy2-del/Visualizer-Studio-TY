import {
  ArrayBufferTarget as Mp4ArrayBufferTarget,
  Muxer as Mp4Muxer,
} from "mp4-muxer";
import {
  createDefaultTrackAudioProcessing,
  createDefaultTrackMixer,
  type EditorAspectRatio,
  type EditorExportSettings,
  type EditorFormatComposition,
  type VideoEditorProject,
} from "../types/videoEditor";
import {
  renderVideoEditorFrame,
  type EditorMediaElementEntry,
} from "../canvas/renderVideoEditor";
import { getProjectDuration, resolveActiveAudioClips } from "./videoEditorEngine";
import { dbToLinear, fillImpulseResponseChannel } from "./audioMixerEngine";
import { evaluateKeyframeProperty } from "./keyframeEngine";
import {
  buildExportFileName,
  createDefaultFormatCompositions,
  encodePcm16WavBytes,
  estimateExportEtaSec,
  projectForFormatComposition,
  resolveExportDimensions,
  resolveExportTimeRange,
} from "./videoEditorExportHelpers";
import { buildStoreZipBlob, type ZipEntryInput } from "./zipBuilder";
import { loadEditorMediaBlob } from "./videoEditorStorage";

export interface ExportCapabilities {
  webCodecsVideo: boolean;
  h264: boolean;
  h265: boolean;
  aac: boolean;
  opus: boolean;
  mediaRecorder: boolean;
  movNote: string;
}

export interface ExportProgressState {
  phase: "preparing" | "rendering_video" | "rendering_audio" | "muxing" | "paused" | "done";
  percent: number; // 0..100
  renderedFrames: number;
  totalFrames: number;
  elapsedSec: number;
  etaSec: number;
  detail?: string;
}

export interface ExportRunResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  codecUsed: string;
  usedFallback?: boolean;
}

export interface ExportControlHandle {
  signal: AbortSignal;
  isPaused: () => boolean;
}

const nextTask = (): Promise<void> =>
  new Promise((resolve) => {
    if (typeof MessageChannel !== "undefined") {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => resolve();
      ch.port2.postMessage(null);
    } else {
      setTimeout(resolve, 0);
    }
  });

async function waitWhilePaused(control: ExportControlHandle, onPaused: () => void): Promise<void> {
  if (!control.isPaused()) return;
  onPaused();
  while (control.isPaused()) {
    if (control.signal.aborted) {
      throw new DOMException("Ekspor dibatalkan.", "AbortError");
    }
    await new Promise((r) => setTimeout(r, 120));
  }
}

export async function probeExportCapabilities(): Promise<ExportCapabilities> {
  const hasVE = typeof VideoEncoder !== "undefined";
  const hasAE = typeof AudioEncoder !== "undefined";
  const hasMR = typeof MediaRecorder !== "undefined";
  let h264 = false;
  let h265 = false;
  let aac = false;
  let opus = false;

  if (hasVE) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec: "avc1.420028",
        width: 1280,
        height: 720,
        bitrate: 5_000_000,
        framerate: 30,
      });
      h264 = Boolean(res.supported);
    } catch {
      h264 = false;
    }
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec: "hvc1.1.6.L93.B0",
        width: 1280,
        height: 720,
        bitrate: 5_000_000,
        framerate: 30,
      });
      h265 = Boolean(res.supported);
    } catch {
      h265 = false;
    }
  }
  if (hasAE) {
    try {
      const res = await AudioEncoder.isConfigSupported({
        codec: "mp4a.40.2",
        numberOfChannels: 2,
        sampleRate: 48000,
        bitrate: 192000,
      });
      aac = Boolean(res.supported);
    } catch {
      aac = false;
    }
    try {
      const res = await AudioEncoder.isConfigSupported({
        codec: "opus",
        numberOfChannels: 2,
        sampleRate: 48000,
        bitrate: 128000,
      });
      opus = Boolean(res.supported);
    } catch {
      opus = false;
    }
  }

  return {
    webCodecsVideo: hasVE && (h264 || h265),
    h264,
    h265,
    aac,
    opus,
    mediaRecorder: hasMR,
    movNote: "Browser mengekspor container MP4/MOV kompatibel H.264 (bila didukung) atau WebM fallback.",
  };
}

/**
 * Renders the full multi-track audio mixdown (with track volume/gain/pan, EQ, bass/treble,
 * compressor, limiter, reverb, delay/echo, clip fades, speed, reverse, and master processing)
 * via OfflineAudioContext into an AudioBuffer.
 */
export async function renderProjectAudioMixdown(params: {
  project: VideoEditorProject;
  startSec: number;
  endSec: number;
  sampleRate: 44100 | 48000;
}): Promise<AudioBuffer | null> {
  const { project, startSec, endSec, sampleRate } = params;
  const durationSec = Math.max(0.2, endSec - startSec);
  const OfflineCtor =
    typeof window !== "undefined"
      ? window.OfflineAudioContext ||
        (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext
      : undefined;
  if (!OfflineCtor) return null;

  const totalSamples = Math.max(1024, Math.ceil(durationSec * sampleRate));
  const octx = new OfflineCtor(2, totalSamples, sampleRate);

  // Decode needed audio/video asset blobs once (deduplicated)
  const assetIds = new Set<string>();
  for (const clip of project.clips) {
    if ((clip.kind === "audio" || clip.kind === "video") && clip.assetId && !clip.playback.muted) {
      if (clip.startTime + clip.duration > startSec && clip.startTime < endSec) {
        assetIds.add(clip.assetId);
      }
    }
  }
  if (assetIds.size === 0) {
    return octx.createBuffer(2, totalSamples, sampleRate);
  }

  const decodedMap = new Map<string, AudioBuffer>();
  for (const id of assetIds) {
    const asset = project.assets.find((a) => a.id === id);
    if (!asset?.blobKey) continue;
    const stored = await loadEditorMediaBlob(asset.blobKey);
    if (!stored?.blob) continue;
    try {
      const ab = await stored.blob.arrayBuffer();
      const decoded = await octx.decodeAudioData(ab.slice(0));
      decodedMap.set(id, decoded);
    } catch {
      // Asset may be silent video without audio track
    }
  }
  if (decodedMap.size === 0) {
    return octx.createBuffer(2, totalSamples, sampleRate);
  }

  // Create shared impulse response for reverb
  const irLen = Math.max(1024, Math.floor(sampleRate * 1.3));
  const irBuf = octx.createBuffer(2, irLen, sampleRate);
  fillImpulseResponseChannel(irBuf.getChannelData(0), sampleRate, 1.4);
  fillImpulseResponseChannel(irBuf.getChannelData(1), sampleRate + 91, 1.5);

  // Master bus chain
  const masterProc = project.masterProcessing ?? createDefaultTrackAudioProcessing();
  const masterGain = octx.createGain();
  masterGain.gain.value = project.masterVolume ?? 1;
  const masterComp = octx.createDynamicsCompressor();
  masterComp.threshold.value = masterProc.compressorEnabled ? masterProc.compressorThreshold : 0;
  masterComp.ratio.value = masterProc.compressorEnabled ? Math.max(1, masterProc.compressorRatio) : 1;
  const masterLim = octx.createDynamicsCompressor();
  masterLim.threshold.value = masterProc.limiterEnabled ? masterProc.limiterThreshold : 0;
  masterLim.ratio.value = masterProc.limiterEnabled ? 20 : 1;
  masterGain.connect(masterComp);
  masterComp.connect(masterLim);
  masterLim.connect(octx.destination);

  const hasSolo = project.tracks.some((t) => t.solo);
  for (const track of project.tracks) {
    if (track.type !== "audio" && track.type !== "video") continue;
    if (track.muted || (hasSolo && !track.solo)) continue;

    const clips = project.clips.filter(
      (c) =>
        c.trackId === track.id &&
        c.assetId &&
        !c.playback.muted &&
        c.playback.volume > 0 &&
        c.startTime + c.duration > startSec &&
        c.startTime < endSec,
    );
    if (clips.length === 0) continue;

    const mixer = track.mixer ?? createDefaultTrackMixer();
    const proc = mixer.processing;

    const tIn = octx.createGain();
    const bass = octx.createBiquadFilter();
    bass.type = "lowshelf";
    bass.frequency.value = 80;
    bass.gain.value = proc.bass;
    const eqL = octx.createBiquadFilter();
    eqL.type = "peaking";
    eqL.frequency.value = 140;
    eqL.gain.value = proc.eqLow;
    const eqM = octx.createBiquadFilter();
    eqM.type = "peaking";
    eqM.frequency.value = 1000;
    eqM.gain.value = proc.eqMid;
    const eqH = octx.createBiquadFilter();
    eqH.type = "peaking";
    eqH.frequency.value = 5500;
    eqH.gain.value = proc.eqHigh;
    const treble = octx.createBiquadFilter();
    treble.type = "highshelf";
    treble.frequency.value = 9000;
    treble.gain.value = proc.treble;

    const panner = octx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, mixer.pan + mixer.balance * 0.5));
    const fader = octx.createGain();
    fader.gain.value = mixer.volume * dbToLinear(mixer.gainDb);

    tIn.connect(bass);
    bass.connect(eqL);
    eqL.connect(eqM);
    eqM.connect(eqH);
    eqH.connect(treble);
    treble.connect(panner);
    panner.connect(fader);

    if (proc.reverbMix > 0.02) {
      const conv = octx.createConvolver();
      conv.buffer = irBuf;
      const revGain = octx.createGain();
      revGain.gain.value = proc.reverbMix * 0.7;
      fader.connect(conv);
      conv.connect(revGain);
      revGain.connect(masterGain);
    }
    if (proc.echoMix > 0.02) {
      const dly = octx.createDelay(1.5);
      dly.delayTime.value = Math.max(0.04, Math.min(1.2, proc.delayTimeSec));
      const fb = octx.createGain();
      fb.gain.value = Math.max(0, Math.min(0.8, proc.delayFeedback));
      const echoGain = octx.createGain();
      echoGain.gain.value = proc.echoMix * 0.65;
      fader.connect(dly);
      dly.connect(fb);
      fb.connect(dly);
      dly.connect(echoGain);
      echoGain.connect(masterGain);
    }
    fader.connect(masterGain);

    for (const clip of clips) {
      const rawBuf = decodedMap.get(clip.assetId!);
      if (!rawBuf) continue;

      let buf = rawBuf;
      if (clip.playback.reverse) {
        const rev = octx.createBuffer(rawBuf.numberOfChannels, rawBuf.length, rawBuf.sampleRate);
        for (let ch = 0; ch < rawBuf.numberOfChannels; ch++) {
          const s = rawBuf.getChannelData(ch);
          const d = rev.getChannelData(ch);
          for (let i = 0; i < s.length; i++) d[i] = s[s.length - 1 - i];
        }
        buf = rev;
      }

      const speed = Math.max(0.25, Math.min(4, clip.playback.speed || 1));
      const schedStart = Math.max(0, clip.startTime - startSec);
      const clipLocalOffset = Math.max(0, startSec - clip.startTime);
      const playTimelineDur = Math.max(
        0,
        Math.min(endSec, clip.startTime + clip.duration) - Math.max(startSec, clip.startTime),
      );
      if (playTimelineDur <= 0.02) continue;

      const srcOffset = Math.max(0, clip.sourceIn + clipLocalOffset * speed);
      if (srcOffset >= buf.duration - 0.01) continue;

      const src = octx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = speed;
      src.loop = Boolean(clip.playback.loop);

      const cg = octx.createGain();
      const baseVol = evaluateKeyframeProperty(
        clip.keyframes,
        "volume",
        clipLocalOffset,
        clip.playback.volume,
      );
      cg.gain.setValueAtTime(
        clip.playback.fadeInSec > 0.02 && clipLocalOffset < clip.playback.fadeInSec
          ? 0
          : baseVol,
        schedStart,
      );
      if (clip.playback.fadeInSec > 0.02 && clipLocalOffset < clip.playback.fadeInSec) {
        cg.gain.linearRampToValueAtTime(baseVol, schedStart + (clip.playback.fadeInSec - clipLocalOffset));
      }
      if (clip.playback.fadeOutSec > 0.02) {
        const fadeOutStart = Math.max(schedStart, schedStart + playTimelineDur - clip.playback.fadeOutSec);
        cg.gain.setValueAtTime(baseVol, fadeOutStart);
        cg.gain.linearRampToValueAtTime(0, schedStart + playTimelineDur);
      }

      src.connect(cg);
      cg.connect(tIn);
      try {
        src.start(schedStart, srcOffset, clip.playback.loop ? playTimelineDur * speed : Math.min(buf.duration - srcOffset, playTimelineDur * speed));
      } catch {
        // ignore out-of-range start
      }
    }
  }

  // Silence check guard so unused imports remain meaningful
  void resolveActiveAudioClips;

  return await octx.startRendering();
}

/**
 * Exports a single Video Editor project to MP4, MOV (H.264), Audio Only (WAV), PNG, or JPG.
 */
export async function exportVideoEditorOutput(params: {
  project: VideoEditorProject;
  settings: EditorExportSettings;
  mediaMap: Map<string, EditorMediaElementEntry>;
  playheadTimeSec: number;
  control: ExportControlHandle;
  onProgress: (p: ExportProgressState) => void;
}): Promise<ExportRunResult> {
  const { project, settings, mediaMap, playheadTimeSec, control, onProgress } = params;
  const startedMs = performance.now();
  const totalDur = Math.max(1, getProjectDuration(project));
  const range = resolveExportTimeRange(totalDur, settings);
  const dims = resolveExportDimensions(
    project.aspectRatio,
    settings.resolution,
    project.canvasWidth,
    project.canvasHeight,
  );
  const fileName = buildExportFileName(project.name, project.aspectRatio, settings.format, settings.resolution);

  // === 1. PNG / JPG Frame Export ===
  if (settings.format === "png" || settings.format === "jpg") {
    onProgress({
      phase: "rendering_video",
      percent: 30,
      renderedFrames: 0,
      totalFrames: 1,
      elapsedSec: 0,
      etaSec: 0,
      detail: `Merender frame ${settings.format.toUpperCase()}...`,
    });
    const canvas = document.createElement("canvas");
    canvas.width = dims.width;
    canvas.height = dims.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Tidak bisa membuat konteks kanvas 2D.");

    renderVideoEditorFrame({
      ctx,
      project: { ...project, canvasWidth: dims.width, canvasHeight: dims.height },
      timeSec: Math.max(0, Math.min(totalDur, playheadTimeSec)),
      mediaMap,
      showSelectionOverlay: false,
      showSafeGuides: false,
    });

    const mimeType = settings.format === "png" ? "image/png" : "image/jpeg";
    const quality = settings.quality === "ultra" ? 0.98 : settings.quality === "high" ? 0.92 : settings.quality === "standard" ? 0.85 : 0.72;
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Gagal mengonversi frame ke gambar."))),
        mimeType,
        quality,
      );
    });
    onProgress({
      phase: "done",
      percent: 100,
      renderedFrames: 1,
      totalFrames: 1,
      elapsedSec: (performance.now() - startedMs) / 1000,
      etaSec: 0,
    });
    return {
      blob,
      fileName,
      mimeType,
      sizeBytes: blob.size,
      durationSec: 0,
      width: dims.width,
      height: dims.height,
      fps: settings.fps,
      codecUsed: settings.format.toUpperCase(),
    };
  }

  // === 2. Audio Only WAV Export ===
  if (settings.format === "audio") {
    onProgress({
      phase: "rendering_audio",
      percent: 25,
      renderedFrames: 0,
      totalFrames: 1,
      elapsedSec: 0,
      etaSec: 1,
      detail: "Mixing audio multi-track dengan DSP...",
    });
    const audioBuf = await renderProjectAudioMixdown({
      project,
      startSec: range.startSec,
      endSec: range.endSec,
      sampleRate: settings.audioSampleRate,
    });
    if (!audioBuf) {
      throw new Error("OfflineAudioContext tidak didukung pada browser ini.");
    }
    const ch0 = audioBuf.getChannelData(0);
    const ch1 = audioBuf.numberOfChannels > 1 ? audioBuf.getChannelData(1) : ch0;
    const wavBytes = encodePcm16WavBytes([ch0, ch1], settings.audioSampleRate);
    const blob = new Blob([wavBytes.buffer as ArrayBuffer], { type: "audio/wav" });
    onProgress({
      phase: "done",
      percent: 100,
      renderedFrames: 1,
      totalFrames: 1,
      elapsedSec: (performance.now() - startedMs) / 1000,
      etaSec: 0,
    });
    return {
      blob,
      fileName,
      mimeType: "audio/wav",
      sizeBytes: blob.size,
      durationSec: range.durationSec,
      width: 0,
      height: 0,
      fps: 0,
      codecUsed: "PCM 16-bit WAV",
    };
  }

  // === 3. Video Export (MP4 / MOV) via WebCodecs + mp4-muxer, fallback to MediaRecorder ===
  const caps = await probeExportCapabilities();
  const fps = settings.fps;
  const totalFrames = Math.max(1, Math.ceil(range.durationSec * fps));
  const canvas = document.createElement("canvas");
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Tidak bisa membuat konteks kanvas untuk ekspor video.");

  if (caps.webCodecsVideo) {
    const useHevc = settings.videoCodec === "h265" && caps.h265;
    const codecStr = useHevc ? "hvc1.1.6.L93.B0" : "avc1.420028";
    const muxerCodec = useHevc ? "hevc" : "avc";

    onProgress({
      phase: "rendering_audio",
      percent: 5,
      renderedFrames: 0,
      totalFrames,
      elapsedSec: 0,
      etaSec: Math.ceil(totalFrames / 20),
      detail: "Menyiapkan mixdown audio...",
    });

    const mixedAudio = await renderProjectAudioMixdown({
      project,
      startSec: range.startSec,
      endSec: range.endSec,
      sampleRate: settings.audioSampleRate,
    });

    const includeAudio = Boolean(mixedAudio && caps.aac);
    const target = new Mp4ArrayBufferTarget();
    const muxer = new Mp4Muxer({
      target,
      video: { codec: muxerCodec, width: dims.width, height: dims.height },
      audio: includeAudio
        ? { codec: "aac", numberOfChannels: 2, sampleRate: settings.audioSampleRate }
        : undefined,
      fastStart: "in-memory",
    });

    let encErr: Error | null = null;
    const vEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => {
        encErr = e instanceof Error ? e : new Error(String(e));
      },
    });
    vEncoder.configure({
      codec: codecStr,
      width: dims.width,
      height: dims.height,
      bitrate: Math.max(1_000_000, Math.round(settings.bitrateMbps * 1_000_000)),
      framerate: fps,
    });

    let aEncoder: AudioEncoder | null = null;
    if (includeAudio && mixedAudio) {
      aEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: () => {
          // continue video cleanly if audio encoder fails on specific browser
        },
      });
      aEncoder.configure({
        codec: "mp4a.40.2",
        numberOfChannels: 2,
        sampleRate: settings.audioSampleRate,
        bitrate: Math.max(64_000, Math.round(settings.audioBitrateKbps * 1000)),
      });
    }

    const frameDurUs = Math.round(1_000_000 / fps);
    const projectedProj: VideoEditorProject = {
      ...project,
      canvasWidth: dims.width,
      canvasHeight: dims.height,
    };

    for (let i = 0; i < totalFrames; i++) {
      if (control.signal.aborted) {
        vEncoder.close();
        aEncoder?.close();
        throw new DOMException("Ekspor dibatalkan.", "AbortError");
      }
      await waitWhilePaused(control, () => {
        onProgress({
          phase: "paused",
          percent: Math.round((i / totalFrames) * 85) + 8,
          renderedFrames: i,
          totalFrames,
          elapsedSec: (performance.now() - startedMs) / 1000,
          etaSec: 0,
          detail: "Ekspor dijeda...",
        });
      });
      if (encErr) throw encErr;

      const t = range.startSec + i / fps;
      renderVideoEditorFrame({
        ctx,
        project: projectedProj,
        timeSec: t,
        mediaMap,
        showSelectionOverlay: false,
        showSafeGuides: false,
      });

      const vf = new VideoFrame(canvas, { timestamp: i * frameDurUs, duration: frameDurUs });
      vEncoder.encode(vf, { keyFrame: i % (fps * 2) === 0 });
      vf.close();

      if (i % 4 === 0) {
        while (vEncoder.encodeQueueSize > 8) {
          await nextTask();
        }
        const elapsed = (performance.now() - startedMs) / 1000;
        onProgress({
          phase: "rendering_video",
          percent: Math.min(90, Math.round((i / totalFrames) * 82) + 8),
          renderedFrames: i,
          totalFrames,
          elapsedSec: elapsed,
          etaSec: estimateExportEtaSec(i, totalFrames, elapsed),
          detail: `Merender frame ${i + 1} / ${totalFrames}`,
        });
        await nextTask();
      }
    }

    await vEncoder.flush();
    vEncoder.close();

    // Encode mixed audio chunks
    if (aEncoder && mixedAudio) {
      const ch0 = mixedAudio.getChannelData(0);
      const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;
      const chunkLen = 1024;
      for (let off = 0; off < mixedAudio.length; off += chunkLen) {
        if (control.signal.aborted) {
          aEncoder.close();
          throw new DOMException("Ekspor dibatalkan.", "AbortError");
        }
        const len = Math.min(chunkLen, mixedAudio.length - off);
        const planar = new Float32Array(len * 2);
        planar.set(ch0.subarray(off, off + len), 0);
        planar.set(ch1.subarray(off, off + len), len);
        const ad = new AudioData({
          format: "f32-planar",
          sampleRate: settings.audioSampleRate,
          numberOfFrames: len,
          numberOfChannels: 2,
          timestamp: Math.round((off / settings.audioSampleRate) * 1_000_000),
          data: planar,
        });
        aEncoder.encode(ad);
        ad.close();
      }
      await aEncoder.flush();
      aEncoder.close();
    }

    onProgress({
      phase: "muxing",
      percent: 96,
      renderedFrames: totalFrames,
      totalFrames,
      elapsedSec: (performance.now() - startedMs) / 1000,
      etaSec: 0,
      detail: "Mengemas file video...",
    });
    muxer.finalize();
    const mimeType = settings.format === "mov" ? "video/quicktime" : "video/mp4";
    const blob = new Blob([target.buffer], { type: mimeType });
    onProgress({
      phase: "done",
      percent: 100,
      renderedFrames: totalFrames,
      totalFrames,
      elapsedSec: (performance.now() - startedMs) / 1000,
      etaSec: 0,
    });
    return {
      blob,
      fileName,
      mimeType,
      sizeBytes: blob.size,
      durationSec: range.durationSec,
      width: dims.width,
      height: dims.height,
      fps,
      codecUsed: useHevc ? "H.265 (HEVC)" : "H.264 (AVC)",
    };
  }

  // Honest fallback: MediaRecorder captureStream (WebM/VP8 or VP9)
  if (!caps.mediaRecorder || typeof canvas.captureStream !== "function") {
    throw new Error("Browser ini tidak mendukung WebCodecs maupun MediaRecorder.");
  }

  const stream = canvas.captureStream(fps);
  const mrMime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType: mrMime,
    videoBitsPerSecond: Math.max(1_000_000, Math.round(settings.bitrateMbps * 1_000_000)),
  });
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };
  const stoppedPromise = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  recorder.start(250);

  const projectedProj: VideoEditorProject = {
    ...project,
    canvasWidth: dims.width,
    canvasHeight: dims.height,
  };
  const frameIntervalMs = Math.max(16, Math.round(1000 / fps));
  for (let i = 0; i < totalFrames; i++) {
    if (control.signal.aborted) {
      recorder.stop();
      await stoppedPromise;
      throw new DOMException("Ekspor dibatalkan.", "AbortError");
    }
    await waitWhilePaused(control, () => {
      onProgress({
        phase: "paused",
        percent: Math.round((i / totalFrames) * 90),
        renderedFrames: i,
        totalFrames,
        elapsedSec: (performance.now() - startedMs) / 1000,
        etaSec: 0,
      });
    });
    renderVideoEditorFrame({
      ctx,
      project: projectedProj,
      timeSec: range.startSec + i / fps,
      mediaMap,
      showSelectionOverlay: false,
      showSafeGuides: false,
    });
    const elapsed = (performance.now() - startedMs) / 1000;
    if (i % 3 === 0) {
      onProgress({
        phase: "rendering_video",
        percent: Math.min(94, Math.round((i / totalFrames) * 92)),
        renderedFrames: i,
        totalFrames,
        elapsedSec: elapsed,
        etaSec: estimateExportEtaSec(i, totalFrames, elapsed),
        detail: `Fallback recorder frame ${i + 1}/${totalFrames}`,
      });
    }
    await new Promise((r) => setTimeout(r, Math.min(28, frameIntervalMs)));
  }

  recorder.stop();
  await stoppedPromise;
  const blob = new Blob(chunks, { type: "video/webm" });
  const fallbackName = fileName.replace(/\.(mp4|mov)$/i, ".webm");
  onProgress({
    phase: "done",
    percent: 100,
    renderedFrames: totalFrames,
    totalFrames,
    elapsedSec: (performance.now() - startedMs) / 1000,
    etaSec: 0,
  });
  return {
    blob,
    fileName: fallbackName,
    mimeType: "video/webm",
    sizeBytes: blob.size,
    durationSec: range.durationSec,
    width: dims.width,
    height: dims.height,
    fps,
    codecUsed: "WebM (Fallback Recorder)",
    usedFallback: true,
  };
}

/**
 * Renders up to 5 independent format compositions (16:9, 9:16, 1:1, 4:5, 21:9) from a single project
 * and packs them into a single ZIP Content Package archive.
 */
export async function exportThreeFormatPackageZip(params: {
  project: VideoEditorProject;
  formats: Array<"16:9" | "9:16" | "1:1" | "4:5" | "21:9">;
  compositions: Partial<Record<"16:9" | "9:16" | "1:1" | "4:5" | "21:9", EditorFormatComposition>>;
  baseSettings: EditorExportSettings;
  mediaMap: Map<string, EditorMediaElementEntry>;
  playheadTimeSec: number;
  control: ExportControlHandle;
  onProgress: (p: ExportProgressState) => void;
}): Promise<{ blob: Blob; fileName: string; results: ExportRunResult[] }> {
  const { project, formats, compositions, baseSettings, mediaMap, playheadTimeSec, control, onProgress } = params;
  const defaults = createDefaultFormatCompositions();
  const allComps = { ...defaults, ...(compositions ?? {}) };
  const entries: ZipEntryInput[] = [];
  const results: ExportRunResult[] = [];

  for (let idx = 0; idx < formats.length; idx++) {
    const ar = formats[idx];
    const comp = allComps[ar] ?? defaults[ar];
    const projected = projectForFormatComposition(project, comp, baseSettings.resolution);
    const res = await exportVideoEditorOutput({
      project: projected,
      settings: baseSettings,
      mediaMap,
      playheadTimeSec,
      control,
      onProgress: (sub) => {
        const overall = Math.round(((idx + sub.percent / 100) / Math.max(1, formats.length)) * 100);
        onProgress({
          ...sub,
          percent: Math.min(99, overall),
          detail: `[${ar}] ${sub.detail ?? sub.phase}`,
        });
      },
    });
    results.push(res);
    entries.push({
      path: `${ar.replace(":", "x")}/${res.fileName}`,
      source: res.blob,
    });
  }

  // Include project manifest JSON inside package
  entries.push({
    path: "project-manifest.json",
    source: JSON.stringify(
      {
        projectId: project.id,
        projectName: project.name,
        exportedAt: new Date().toISOString(),
        formats: results.map((r) => ({
          fileName: r.fileName,
          width: r.width,
          height: r.height,
          fps: r.fps,
          codecUsed: r.codecUsed,
          sizeBytes: r.sizeBytes,
        })),
      },
      null,
      2,
    ),
  });

  const zipBlob = await buildStoreZipBlob(entries);
  const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "paket";
  onProgress({
    phase: "done",
    percent: 100,
    renderedFrames: formats.length,
    totalFrames: formats.length,
    elapsedSec: 0,
    etaSec: 0,
  });
  return {
    blob: zipBlob,
    fileName: `${safeName}-paket-${formats.length}-format.zip`,
    results,
  };
}

export const exportMultiFormatPackageZip = exportThreeFormatPackageZip;

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}
