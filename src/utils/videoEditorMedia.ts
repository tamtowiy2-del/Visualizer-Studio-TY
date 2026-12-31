import type {
  MediaAsset,
  MediaAssetKind,
  MediaFilterKind,
  MediaSortKey,
} from "../types/videoEditor.ts";
import { generateEditorId } from "./videoEditorEngine.ts";

export function detectMediaKindFromFile(file: File): MediaAssetKind | null {
  const mime = (file.type || "").toLowerCase();
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";

  if (
    mime.startsWith("video/") ||
    ["mp4", "webm", "mov", "mkv", "m4v", "ogv", "3gp", "3g2", "avi", "ts", "mts", "flv", "wmv"].includes(ext)
  ) {
    return "video";
  }
  if (
    mime.startsWith("audio/") ||
    ["mp3", "wav", "m4a", "aac", "ogg", "oga", "flac", "opus", "wma", "amr", "caf", "aiff"].includes(ext)
  ) {
    return "audio";
  }
  if (
    mime.startsWith("image/") ||
    ["jpg", "jpeg", "jfif", "png", "webp", "gif", "bmp", "svg", "heic", "heif", "avif"].includes(ext)
  ) {
    return "image";
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 100 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

export function filterAndSortMediaAssets(params: {
  assets: MediaAsset[];
  search: string;
  filter: MediaFilterKind;
  folderId: string | null | "all";
  sortBy: MediaSortKey;
  sortDir: "asc" | "desc";
}): MediaAsset[] {
  const q = params.search.trim().toLowerCase();
  const filtered = params.assets.filter((asset) => {
    if (params.folderId !== "all" && asset.folderId !== params.folderId) {
      return false;
    }
    if (params.filter === "missing") {
      if (!asset.missing) return false;
    } else if (params.filter !== "all" && asset.kind !== params.filter) {
      return false;
    }
    if (q) {
      const hit =
        asset.name.toLowerCase().includes(q) ||
        asset.originalName.toLowerCase().includes(q) ||
        asset.kind.toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  });

  const dir = params.sortDir === "asc" ? 1 : -1;
  return filtered.slice().sort((a, b) => {
    switch (params.sortBy) {
      case "name":
        return a.name.localeCompare(b.name) * dir;
      case "duration":
        return (a.durationSec - b.durationSec) * dir;
      case "size":
        return (a.sizeBytes - b.sizeBytes) * dir;
      case "kind":
        return a.kind.localeCompare(b.kind) * dir;
      case "createdAt":
      default:
        return (a.createdAt - b.createdAt) * dir;
    }
  });
}

async function generateImageThumbnail(url: string): Promise<{
  width: number;
  height: number;
  thumbnailUrl?: string;
}> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (res: { width: number; height: number; thumbnailUrl?: string }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(res);
    };
    const timer = window.setTimeout(() => finish({ width: 0, height: 0 }), 4500);
    img.onload = () => {
      const w = img.naturalWidth || 0;
      const h = img.naturalHeight || 0;
      try {
        const maxSide = 220;
        const scale = Math.min(1, maxSide / Math.max(1, w, h));
        const tw = Math.max(1, Math.round(w * scale));
        const th = Math.max(1, Math.round(h * scale));
        const c = document.createElement("canvas");
        c.width = tw;
        c.height = th;
        const ctx = c.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, tw, th);
          finish({ width: w, height: h, thumbnailUrl: c.toDataURL("image/jpeg", 0.72) });
          return;
        }
      } catch {
        // ignore tainted/oversized canvas
      }
      finish({ width: w, height: h });
    };
    img.onerror = () => finish({ width: 0, height: 0 });
    img.src = url;
  });
}

async function extractVideoMetadataAndThumb(url: string): Promise<{
  durationSec: number;
  width: number;
  height: number;
  thumbnailUrl?: string;
}> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    let settled = false;

    const finish = (data: {
      durationSec: number;
      width: number;
      height: number;
      thumbnailUrl?: string;
    }) => {
      if (settled) return;
      settled = true;
      video.pause();
      video.removeAttribute("src");
      video.load();
      resolve(data);
    };

    const timer = window.setTimeout(() => {
      finish({
        durationSec: Number.isFinite(video.duration) ? video.duration : 0,
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
      });
    }, 5000);

    video.onloadedmetadata = () => {
      const targetTime = Number.isFinite(video.duration) && video.duration > 0.2 ? 0.15 : 0;
      try {
        video.currentTime = targetTime;
      } catch {
        window.clearTimeout(timer);
        finish({
          durationSec: Number.isFinite(video.duration) ? video.duration : 0,
          width: video.videoWidth || 0,
          height: video.videoHeight || 0,
        });
      }
    };

    video.onseeked = () => {
      window.clearTimeout(timer);
      const w = video.videoWidth || 0;
      const h = video.videoHeight || 0;
      let thumbnailUrl: string | undefined;
      if (w > 0 && h > 0) {
        try {
          const maxSide = 220;
          const scale = Math.min(1, maxSide / Math.max(w, h));
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(w * scale));
          c.height = Math.max(1, Math.round(h * scale));
          const ctx = c.getContext("2d");
          if (ctx) {
            ctx.drawImage(video, 0, 0, c.width, c.height);
            thumbnailUrl = c.toDataURL("image/jpeg", 0.72);
          }
        } catch {
          // ignore
        }
      }
      finish({
        durationSec: Number.isFinite(video.duration) ? video.duration : 0,
        width: w,
        height: h,
        thumbnailUrl,
      });
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      finish({ durationSec: 0, width: 0, height: 0 });
    };

    video.src = url;
  });
}

export function computeWaveformPeaks(buffer: AudioBuffer, bars = 120): number[] {
  const safeBars = Math.max(16, Math.min(400, Math.floor(bars)));
  const length = buffer.length;
  if (length === 0) return Array(safeBars).fill(0);
  const channels = Math.max(1, buffer.numberOfChannels);
  const chData: Float32Array[] = [];
  for (let c = 0; c < channels; c++) chData.push(buffer.getChannelData(c));
  const blockSize = Math.max(1, Math.floor(length / safeBars));
  const peaks: number[] = [];
  let maxPeak = 0;

  for (let i = 0; i < safeBars; i++) {
    const start = i * blockSize;
    const end = Math.min(length, start + blockSize);
    const step = Math.max(1, Math.floor((end - start) / 64));
    let peak = 0;
    for (let s = start; s < end; s += step) {
      let sum = 0;
      for (let c = 0; c < channels; c++) {
        sum += Math.abs(chData[c][s] ?? 0);
      }
      const avg = sum / channels;
      if (avg > peak) peak = avg;
    }
    peaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  if (maxPeak > 0) {
    return peaks.map((p) => Number((p / maxPeak).toFixed(3)));
  }
  return peaks;
}

async function readAudioDurationFallback(url: string): Promise<number> {
  return new Promise((resolve) => {
    const audio = document.createElement("audio");
    audio.preload = "metadata";
    let settled = false;
    const finish = (dur: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      audio.removeAttribute("src");
      audio.load();
      resolve(Number.isFinite(dur) && dur > 0 ? dur : 0);
    };
    const timer = window.setTimeout(() => finish(0), 4000);
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(0);
    audio.src = url;
  });
}

async function extractAudioMetadataAndPeaks(
  file: File,
  objectUrl: string,
): Promise<{
  durationSec: number;
  waveformPeaks: number[];
}> {
  // Skip full in-memory decode for very large audio files (>80MB) to avoid mobile OOM
  if (file.size > 80 * 1024 * 1024) {
    const durationSec = await readAudioDurationFallback(objectUrl);
    return { durationSec, waveformPeaks: [] };
  }

  const AudioCtx =
    typeof window !== "undefined"
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;
  if (!AudioCtx) {
    const durationSec = await readAudioDurationFallback(objectUrl);
    return { durationSec, waveformPeaks: [] };
  }

  const ctx = new AudioCtx();
  let timer = 0;
  try {
    const buf = await file.arrayBuffer();
    const decodePromise = ctx.decodeAudioData(buf);
    const timeoutPromise = new Promise<null>((resolve) => {
      timer = window.setTimeout(() => resolve(null), 6000);
    });
    const decoded = await Promise.race([decodePromise, timeoutPromise]);
    window.clearTimeout(timer);
    if (!decoded) {
      const durationSec = await readAudioDurationFallback(objectUrl);
      return { durationSec, waveformPeaks: [] };
    }
    return {
      durationSec: Number.isFinite(decoded.duration) ? decoded.duration : 0,
      waveformPeaks: computeWaveformPeaks(decoded, 128),
    };
  } catch {
    window.clearTimeout(timer);
    const durationSec = await readAudioDurationFallback(objectUrl);
    return { durationSec, waveformPeaks: [] };
  } finally {
    window.clearTimeout(timer);
    void ctx.close().catch(() => {});
  }
}

export async function createMediaAssetFromFile(
  file: File,
  folderId: string | null = null,
  sourceHint?: string,
): Promise<{ asset: MediaAsset; file: File } | null> {
  const kind = detectMediaKindFromFile(file);
  if (!kind) return null;

  const objectUrl = URL.createObjectURL(file);
  let durationSec = 0;
  let width = 0;
  let height = 0;
  let thumbnailUrl: string | undefined;
  let waveformPeaks: number[] | undefined;

  try {
    if (kind === "image") {
      const meta = await generateImageThumbnail(objectUrl);
      width = meta.width;
      height = meta.height;
      thumbnailUrl = meta.thumbnailUrl;
    } else if (kind === "video") {
      const meta = await extractVideoMetadataAndThumb(objectUrl);
      durationSec = meta.durationSec;
      width = meta.width;
      height = meta.height;
      thumbnailUrl = meta.thumbnailUrl;
      // Extract waveform softly for video audio track if file isn't massive
      if (file.size <= 45 * 1024 * 1024) {
        const audioMeta = await extractAudioMetadataAndPeaks(file, objectUrl);
        if (audioMeta.waveformPeaks.length > 0) {
          waveformPeaks = audioMeta.waveformPeaks;
        }
      }
    } else {
      const meta = await extractAudioMetadataAndPeaks(file, objectUrl);
      durationSec = meta.durationSec;
      waveformPeaks = meta.waveformPeaks;
    }
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  const assetId = generateEditorId("asset");
  const cleanName = file.name.replace(/\.[^/.]+$/, "") || file.name;

  const asset: MediaAsset = {
    id: assetId,
    name: cleanName,
    originalName: file.name,
    kind,
    mimeType: file.type || `${kind}/*`,
    sizeBytes: file.size,
    durationSec,
    width,
    height,
    fps: kind === "video" ? 30 : undefined,
    folderId,
    createdAt: Date.now(),
    thumbnailUrl,
    waveformPeaks,
    missing: false,
    blobKey: `blob_${assetId}`,
    sourceHint: sourceHint ?? file.name,
  };

  return { asset, file };
}
