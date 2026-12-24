import type { StudioState } from "../types/studio";

export const MAX_EMBED_AUDIO_JSON_BYTES = 25 * 1024 * 1024; // 25 MB raw audio (~33 MB base64)
export const WARN_EMBED_AUDIO_JSON_BYTES = 8 * 1024 * 1024; // 8 MB soft warning for portable JSON
export const WARN_IDB_AUDIO_BYTES = 50 * 1024 * 1024; // 50 MB soft warning for IndexedDB

export interface ProjectAudioMeta {
  name: string;
  size: number;
  type: string;
  lastModified: number;
  durationSec?: number;
  assetId?: string;
}

export interface EmbeddedProjectAudio extends ProjectAudioMeta {
  dataUrl: string;
}

export interface StudioProjectFilePayload {
  version: number;
  savedAt: string;
  state: StudioState;
  rawLyricsText: string;
  includeAudio?: boolean;
  audioMeta?: ProjectAudioMeta | null;
  embeddedAudio?: EmbeddedProjectAudio | null;
}

export interface StorageFitResult {
  level: "ok" | "warning" | "blocked";
  estimatedBytes: number;
  message: string | null;
}

export interface MissingAudioNotice {
  source: "library" | "json";
  projectName: string;
  expectedName: string | null;
  expectedSizeBytes: number | null;
  expectedDurationSec?: number;
  reason: "excluded" | "missing" | "legacy";
  message: string;
}

export function estimateJsonAudioBytes(rawBytes: number): number {
  if (!Number.isFinite(rawBytes) || rawBytes <= 0) return 0;
  // Base64 expands binary by 4/3 plus small JSON overhead
  return Math.ceil((rawBytes * 4) / 3) + 512;
}

export function formatAudioSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function buildProjectAudioMeta(
  file: File,
  opts?: { durationSec?: number; assetId?: string },
): ProjectAudioMeta {
  const durationSec =
    typeof opts?.durationSec === "number" && Number.isFinite(opts.durationSec) && opts.durationSec > 0
      ? opts.durationSec
      : undefined;
  return {
    name: file.name || "audio",
    size: file.size,
    type: file.type || "audio/mpeg",
    lastModified: file.lastModified || 0,
    ...(durationSec !== undefined ? { durationSec } : {}),
    ...(opts?.assetId ? { assetId: opts.assetId } : {}),
  };
}

/**
 * Deterministic fast hash over metadata + head/middle/tail byte samples so identical
 * audio files reused across multiple projects map to the same IndexedDB asset ID.
 */
function fnv1aHex(bytes: Uint8Array, seed = 0x811c9dc5): string {
  let hash = seed >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export function buildAudioAssetIdFromSamples(params: {
  size: number;
  type: string;
  samples: Uint8Array;
}): string {
  const h1 = fnv1aHex(params.samples, 0x811c9dc5);
  const h2 = fnv1aHex(params.samples, 0x9e3779b9);
  const safeType = (params.type || "audio").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `aud-${params.size}-${h1}${h2}-${safeType}`;
}

export async function computeAudioAssetId(file: Blob): Promise<string> {
  const sampleSize = 64 * 1024;
  const size = file.size;
  const chunks: Uint8Array[] = [];

  if (size <= sampleSize * 3) {
    const buf = new Uint8Array(await file.arrayBuffer());
    chunks.push(buf);
  } else {
    const mid = Math.floor((size - sampleSize) / 2);
    const [head, middle, tail] = await Promise.all([
      file.slice(0, sampleSize).arrayBuffer(),
      file.slice(mid, mid + sampleSize).arrayBuffer(),
      file.slice(size - sampleSize, size).arrayBuffer(),
    ]);
    chunks.push(new Uint8Array(head), new Uint8Array(middle), new Uint8Array(tail));
  }

  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  return buildAudioAssetIdFromSamples({
    size,
    type: file.type || "audio",
    samples: merged,
  });
}

export function evaluateAudioStorageFit(params: {
  fileSizeBytes: number;
  mode: "library" | "json";
  quotaBytes?: number | null;
  usageBytes?: number | null;
  alreadyDeduplicated?: boolean;
}): StorageFitResult {
  const { fileSizeBytes, mode, quotaBytes, usageBytes, alreadyDeduplicated } = params;
  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
    return { level: "ok", estimatedBytes: 0, message: null };
  }

  if (mode === "json") {
    const estimatedBytes = estimateJsonAudioBytes(fileSizeBytes);
    if (fileSizeBytes > MAX_EMBED_AUDIO_JSON_BYTES) {
      return {
        level: "blocked",
        estimatedBytes,
        message: `Audio (${formatAudioSize(fileSizeBytes)}) terlalu besar untuk disematkan ke file .JSON (maks. ${formatAudioSize(MAX_EMBED_AUDIO_JSON_BYTES)}). Gunakan Simpan Proyek di browser atau matikan opsi Include Audio.`,
      };
    }
    if (fileSizeBytes > WARN_EMBED_AUDIO_JSON_BYTES) {
      return {
        level: "warning",
        estimatedBytes,
        message: `File .JSON akan berukuran ±${formatAudioSize(estimatedBytes)} karena audio disematkan.`,
      };
    }
    return { level: "ok", estimatedBytes, message: null };
  }

  // IndexedDB browser library mode
  if (alreadyDeduplicated) {
    return {
      level: "ok",
      estimatedBytes: 0,
      message: "Audio sama sudah tersimpan — referensi digunakan ulang tanpa duplikasi.",
    };
  }

  if (
    typeof quotaBytes === "number" &&
    quotaBytes > 0 &&
    typeof usageBytes === "number" &&
    usageBytes >= 0
  ) {
    const remaining = Math.max(0, quotaBytes - usageBytes);
    if (fileSizeBytes > remaining) {
      return {
        level: "blocked",
        estimatedBytes: fileSizeBytes,
        message: `Ruang browser tidak cukup (${formatAudioSize(remaining)} tersisa, butuh ${formatAudioSize(fileSizeBytes)}). Matikan Include Audio atau hapus proyek lama.`,
      };
    }
    if (fileSizeBytes > remaining * 0.7) {
      return {
        level: "warning",
        estimatedBytes: fileSizeBytes,
        message: `Sisa ruang browser terbatas (${formatAudioSize(remaining)} tersisa).`,
      };
    }
  }

  if (fileSizeBytes > WARN_IDB_AUDIO_BYTES) {
    return {
      level: "warning",
      estimatedBytes: fileSizeBytes,
      message: `File audio besar (${formatAudioSize(fileSizeBytes)}) akan memakai cukup banyak ruang penyimpanan browser.`,
    };
  }

  return { level: "ok", estimatedBytes: fileSizeBytes, message: null };
}

export function fileToAudioDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result.startsWith("data:")) {
        reject(new Error("Gagal mengonversi file audio."));
        return;
      }
      resolve(result);
    };
    reader.onerror = () => reject(new Error("Gagal membaca file audio."));
    reader.readAsDataURL(file);
  });
}

export function dataUrlToAudioFile(
  dataUrl: string,
  meta: Pick<ProjectAudioMeta, "name" | "type" | "lastModified">,
): File {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx < 0) {
    throw new Error("Format audio dalam proyek tidak valid.");
  }
  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = /^data:([^;,]+)/i.exec(header);
  const mime = meta.type || mimeMatch?.[1] || "audio/mpeg";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], meta.name || "audio.mp3", {
    type: mime,
    lastModified: meta.lastModified || Date.now(),
  });
}

export function buildMissingAudioNotice(params: {
  source: "library" | "json";
  projectName: string;
  includeAudio?: boolean;
  audioMeta?: ProjectAudioMeta | null;
  legacyAudioName?: string | null;
  hasResolvedAudio: boolean;
  hadAudioFlag?: boolean;
}): MissingAudioNotice | null {
  if (params.hasResolvedAudio) return null;

  const expectedName = params.audioMeta?.name ?? params.legacyAudioName ?? null;
  const expectedSizeBytes = params.audioMeta?.size ?? null;
  const expectedDurationSec = params.audioMeta?.durationSec;

  if (params.hadAudioFlag) {
    return {
      source: params.source,
      projectName: params.projectName,
      expectedName,
      expectedSizeBytes,
      expectedDurationSec,
      reason: "missing",
      message: expectedName
        ? `File audio "${expectedName}" tidak ditemukan di penyimpanan proyek. Pilih ulang file audio untuk menjaga sinkronisasi lirik.`
        : `File audio untuk proyek "${params.projectName}" tidak ditemukan. Pilih ulang file audio untuk melanjutkan.`,
    };
  }

  if (params.includeAudio === false || expectedName) {
    return {
      source: params.source,
      projectName: params.projectName,
      expectedName,
      expectedSizeBytes,
      expectedDurationSec,
      reason: "excluded",
      message: expectedName
        ? `Proyek ini disimpan tanpa file audio (referensi: "${expectedName}"). Pilih ulang file audio agar lirik karaoke tetap sinkron.`
        : `Proyek "${params.projectName}" disimpan tanpa file audio. Pilih file audio untuk memutar dan mengekspor.`,
    };
  }

  return {
    source: params.source,
    projectName: params.projectName,
    expectedName: null,
    expectedSizeBytes: null,
    reason: "legacy",
    message: `Proyek "${params.projectName}" tidak menyertakan file audio. Pilih file audio untuk memutar dan menjaga sinkronisasi lirik.`,
  };
}

export function parseProjectAudioPayload(raw: unknown): {
  embeddedAudio: EmbeddedProjectAudio | null;
  audioMeta: ProjectAudioMeta | null;
  includeAudio?: boolean;
} {
  if (!raw || typeof raw !== "object") {
    return { embeddedAudio: null, audioMeta: null };
  }
  const obj = raw as Partial<StudioProjectFilePayload>;
  const includeAudio = typeof obj.includeAudio === "boolean" ? obj.includeAudio : undefined;

  let audioMeta: ProjectAudioMeta | null = null;
  if (obj.audioMeta && typeof obj.audioMeta === "object" && typeof obj.audioMeta.name === "string") {
    audioMeta = {
      name: obj.audioMeta.name,
      size: typeof obj.audioMeta.size === "number" && Number.isFinite(obj.audioMeta.size) ? obj.audioMeta.size : 0,
      type: typeof obj.audioMeta.type === "string" ? obj.audioMeta.type : "audio/mpeg",
      lastModified:
        typeof obj.audioMeta.lastModified === "number" && Number.isFinite(obj.audioMeta.lastModified)
          ? obj.audioMeta.lastModified
          : 0,
      durationSec:
        typeof obj.audioMeta.durationSec === "number" &&
        Number.isFinite(obj.audioMeta.durationSec) &&
        obj.audioMeta.durationSec > 0
          ? obj.audioMeta.durationSec
          : undefined,
    };
  }

  let embeddedAudio: EmbeddedProjectAudio | null = null;
  if (
    obj.embeddedAudio &&
    typeof obj.embeddedAudio === "object" &&
    typeof obj.embeddedAudio.dataUrl === "string" &&
    obj.embeddedAudio.dataUrl.startsWith("data:") &&
    typeof obj.embeddedAudio.name === "string"
  ) {
    embeddedAudio = {
      name: obj.embeddedAudio.name,
      size:
        typeof obj.embeddedAudio.size === "number" && Number.isFinite(obj.embeddedAudio.size)
          ? obj.embeddedAudio.size
          : 0,
      type: typeof obj.embeddedAudio.type === "string" ? obj.embeddedAudio.type : "audio/mpeg",
      lastModified:
        typeof obj.embeddedAudio.lastModified === "number" && Number.isFinite(obj.embeddedAudio.lastModified)
          ? obj.embeddedAudio.lastModified
          : 0,
      durationSec:
        typeof obj.embeddedAudio.durationSec === "number" &&
        Number.isFinite(obj.embeddedAudio.durationSec) &&
        obj.embeddedAudio.durationSec > 0
          ? obj.embeddedAudio.durationSec
          : undefined,
      dataUrl: obj.embeddedAudio.dataUrl,
    };
  }

  return { embeddedAudio, audioMeta, includeAudio };
}
