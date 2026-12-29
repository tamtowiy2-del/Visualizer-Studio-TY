import type { AiContentResult, EmotionalProjectState } from "../types/phase2";
import type { AspectRatio } from "../types/studio";
import type { StudioRouteId } from "./studioRoutes";
import { crc32, normalizeZipEntryPath } from "./zipBuilder";

export type AssetAvailabilityStatus = "available" | "missing" | "processing" | "failed";

export type PackageCategoryId =
  | "video"
  | "audio"
  | "visual"
  | "lyrics"
  | "promotion"
  | "storyboard"
  | "info";

export type ExportPresetId = "smart" | "full_video" | "social_promo" | "audio_lyrics";

export interface ExtendedPackageSelection {
  // 01_VIDEO
  video16x9: boolean;
  video9x16: boolean;
  video1x1: boolean;
  emotionalQuoteVideo: boolean;
  emotionalStoryVideo: boolean;
  emotionalMoodVideo: boolean;
  // 02_AUDIO
  originalAudio: boolean;
  trimmedAudio: boolean;
  // 03_COVER_ART
  coverArt: boolean;
  youtubeThumbnail: boolean;
  socialMediaCover: boolean;
  backgroundImage: boolean;
  // 04_LYRICS
  lyricsTxt: boolean;
  lyricsSrt: boolean;
  // 05_PROMOTION
  promoYoutube: boolean;
  promoInstagram: boolean;
  promoFacebook: boolean;
  promoTiktok: boolean;
  promoHashtags: boolean;
  // 06_STORYBOARD
  storyboardTxt: boolean;
  storyboardJson: boolean;
  // PROJECT_INFO
  projectMetadata: boolean;
}

export const DEFAULT_EXTENDED_SELECTION: ExtendedPackageSelection = {
  video16x9: true,
  video9x16: true,
  video1x1: true,
  emotionalQuoteVideo: true,
  emotionalStoryVideo: true,
  emotionalMoodVideo: true,
  originalAudio: true,
  trimmedAudio: true,
  coverArt: true,
  youtubeThumbnail: true,
  socialMediaCover: true,
  backgroundImage: true,
  lyricsTxt: true,
  lyricsSrt: true,
  promoYoutube: true,
  promoInstagram: true,
  promoFacebook: true,
  promoTiktok: true,
  promoHashtags: true,
  storyboardTxt: true,
  storyboardJson: true,
  projectMetadata: true,
};

export const CATEGORY_KEYS: Record<PackageCategoryId, Array<keyof ExtendedPackageSelection>> = {
  video: [
    "video16x9",
    "video9x16",
    "video1x1",
    "emotionalQuoteVideo",
    "emotionalStoryVideo",
    "emotionalMoodVideo",
  ],
  audio: ["originalAudio", "trimmedAudio"],
  visual: ["coverArt", "youtubeThumbnail", "socialMediaCover", "backgroundImage"],
  lyrics: ["lyricsTxt", "lyricsSrt"],
  promotion: ["promoYoutube", "promoInstagram", "promoFacebook", "promoTiktok", "promoHashtags"],
  storyboard: ["storyboardTxt", "storyboardJson"],
  info: ["projectMetadata"],
};

export const EXPORT_PRESET_META: Array<{
  id: ExportPresetId;
  label: string;
  description: string;
}> = [
  {
    id: "smart",
    label: "Smart Export",
    description: "Pilih otomatis semua aset tersedia & relevan untuk proyek aktif",
  },
  {
    id: "full_video",
    label: "Video Lengkap",
    description: "Semua video siap pakai, audio, cover art & metadata",
  },
  {
    id: "social_promo",
    label: "Promo Sosmed",
    description: "Video pendek 9:16/1:1/Emotional, cover, caption, hashtag & storyboard",
  },
  {
    id: "audio_lyrics",
    label: "Audio & Lirik",
    description: "Audio asli/potongan, lirik TXT/SRT, cover art & metadata",
  },
];

export type AvailabilityMap = Partial<Record<keyof ExtendedPackageSelection, boolean>>;

/** Builds a Smart Export selection picking only available assets so no empty files are generated. */
export function buildSmartSelection(availability: AvailabilityMap): ExtendedPackageSelection {
  const next = { ...DEFAULT_EXTENDED_SELECTION };
  for (const key of Object.keys(next) as Array<keyof ExtendedPackageSelection>) {
    next[key] = Boolean(availability[key]);
  }
  return next;
}

export function buildPresetSelection(
  preset: ExportPresetId,
  availability: AvailabilityMap,
): ExtendedPackageSelection {
  if (preset === "smart") {
    return buildSmartSelection(availability);
  }
  const empty: ExtendedPackageSelection = {
    video16x9: false,
    video9x16: false,
    video1x1: false,
    emotionalQuoteVideo: false,
    emotionalStoryVideo: false,
    emotionalMoodVideo: false,
    originalAudio: false,
    trimmedAudio: false,
    coverArt: false,
    youtubeThumbnail: false,
    socialMediaCover: false,
    backgroundImage: false,
    lyricsTxt: false,
    lyricsSrt: false,
    promoYoutube: false,
    promoInstagram: false,
    promoFacebook: false,
    promoTiktok: false,
    promoHashtags: false,
    storyboardTxt: false,
    storyboardJson: false,
    projectMetadata: true,
  };
  const enableIfAvailable = (keys: Array<keyof ExtendedPackageSelection>) => {
    for (const k of keys) {
      empty[k] = Boolean(availability[k]);
    }
  };
  if (preset === "full_video") {
    enableIfAvailable([
      ...CATEGORY_KEYS.video,
      "originalAudio",
      "trimmedAudio",
      ...CATEGORY_KEYS.visual,
      ...CATEGORY_KEYS.lyrics,
      "projectMetadata",
    ]);
  } else if (preset === "social_promo") {
    enableIfAvailable([
      "video9x16",
      "video1x1",
      "emotionalQuoteVideo",
      "emotionalStoryVideo",
      "emotionalMoodVideo",
      "coverArt",
      "socialMediaCover",
      ...CATEGORY_KEYS.promotion,
      ...CATEGORY_KEYS.storyboard,
      "projectMetadata",
    ]);
  } else if (preset === "audio_lyrics") {
    enableIfAvailable([
      "originalAudio",
      "trimmedAudio",
      "coverArt",
      "lyricsTxt",
      "lyricsSrt",
      "projectMetadata",
    ]);
  }
  return empty;
}

export function toggleCategorySelection(
  current: ExtendedPackageSelection,
  category: PackageCategoryId,
  enabled: boolean,
): ExtendedPackageSelection {
  const next = { ...current };
  for (const key of CATEGORY_KEYS[category]) {
    next[key] = enabled;
  }
  return next;
}

export interface ValidationCandidate {
  id: string;
  label: string;
  path: string;
  sizeBytes: number;
  available: boolean;
  isStale?: boolean;
  accessible?: boolean;
}

export interface ExportValidationReport {
  ready: boolean;
  validCount: number;
  totalBytes: number;
  duplicatePaths: string[];
  emptyItems: string[];
  inaccessibleItems: string[];
  staleItems: string[];
  warnings: string[];
  errors: string[];
}

export function validateExportCandidates(
  candidates: ValidationCandidate[],
): ExportValidationReport {
  const seen = new Map<string, number>();
  const duplicatePaths: string[] = [];
  const emptyItems: string[] = [];
  const inaccessibleItems: string[] = [];
  const staleItems: string[] = [];
  const warnings: string[] = [];
  const errors: string[] = [];
  let validCount = 0;
  let totalBytes = 0;

  for (const c of candidates) {
    if (!c.available) continue;
    const normalized = normalizeZipEntryPath(c.path);
    const key = normalized.toLowerCase();
    const prevCount = seen.get(key) ?? 0;
    seen.set(key, prevCount + 1);
    if (prevCount >= 1) {
      duplicatePaths.push(normalized);
    }

    if (c.accessible === false) {
      inaccessibleItems.push(c.label);
      errors.push(`Akses file ditolak atau tidak terbaca: ${c.label}`);
      continue;
    }

    if (!Number.isFinite(c.sizeBytes) || c.sizeBytes <= 0) {
      emptyItems.push(c.label);
      warnings.push(`File kosong dilewati: ${c.label}`);
      continue;
    }

    if (c.isStale) {
      staleItems.push(c.label);
      warnings.push(`Versi render lama (perlu render ulang): ${c.label}`);
      continue;
    }

    validCount += 1;
    totalBytes += c.sizeBytes;
  }

  if (duplicatePaths.length > 0) {
    warnings.push(
      `${duplicatePaths.length} nama file ganda terdeteksi — akan diberi akhiran otomatis agar tidak saling menimpa.`,
    );
  }
  if (validCount === 0) {
    errors.push("Belum ada file valid yang siap dikemas ke arsip ZIP.");
  }

  return {
    ready: validCount > 0 && errors.length === 0,
    validCount,
    totalBytes,
    duplicatePaths,
    emptyItems,
    inaccessibleItems,
    staleItems,
    warnings,
    errors,
  };
}

export interface VerifiedZipEntry {
  path: string;
  size: number;
  crc32: number;
  crcOk: boolean;
}

export interface ZipIntegrityReport {
  valid: boolean;
  entryCount: number;
  totalUncompressedBytes: number;
  entries: VerifiedZipEntry[];
  errors: string[];
}

const utf8Decoder = new TextDecoder("utf-8", { fatal: false });

/**
 * Parses a PKZIP STORE archive end-to-end and verifies every header, bounds,
 * duplicate path, and IEEE CRC-32 checksum before declaring export successful.
 */
export function verifyZipIntegrity(bytes: Uint8Array): ZipIntegrityReport {
  const errors: string[] = [];
  const entries: VerifiedZipEntry[] = [];

  if (bytes.byteLength < 22) {
    return {
      valid: false,
      entryCount: 0,
      totalUncompressedBytes: 0,
      entries: [],
      errors: ["Arsip ZIP terlalu kecil atau rusak (kurang dari 22 byte)."],
    };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate End of Central Directory (EOCD) signature scanning backward from EOF
  let eocdOffset = -1;
  const minScan = Math.max(0, bytes.byteLength - 65557);
  for (let i = bytes.byteLength - 22; i >= minScan; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset < 0) {
    return {
      valid: false,
      entryCount: 0,
      totalUncompressedBytes: 0,
      entries: [],
      errors: ["Header End-of-Central-Directory ZIP tidak ditemukan."],
    };
  }

  const expectedCount = view.getUint16(eocdOffset + 10, true);
  const centralDirSize = view.getUint32(eocdOffset + 12, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);

  if (centralDirOffset + centralDirSize > eocdOffset) {
    return {
      valid: false,
      entryCount: 0,
      totalUncompressedBytes: 0,
      entries: [],
      errors: ["Struktur Central Directory ZIP melampaui batas file."],
    };
  }

  let cursor = centralDirOffset;
  let totalUncompressedBytes = 0;
  const seenPaths = new Set<string>();

  for (let i = 0; i < expectedCount; i += 1) {
    if (cursor + 46 > eocdOffset) {
      errors.push(`Header Central Directory ke-${i + 1} terpotong.`);
      break;
    }
    const sig = view.getUint32(cursor, true);
    if (sig !== 0x02014b50) {
      errors.push(`Signature Central Directory ke-${i + 1} tidak valid.`);
      break;
    }
    const method = view.getUint16(cursor + 10, true);
    const cdCrc = view.getUint32(cursor + 16, true);
    const compSize = view.getUint32(cursor + 20, true);
    const uncompSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);

    if (cursor + 46 + nameLen > eocdOffset) {
      errors.push(`Nama file pada Central Directory ke-${i + 1} terpotong.`);
      break;
    }
    const path = utf8Decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    cursor += 46 + nameLen + extraLen + commentLen;

    if (seenPaths.has(path.toLowerCase())) {
      errors.push(`Duplikasi jalur di dalam ZIP: ${path}`);
    }
    seenPaths.add(path.toLowerCase());

    if (localOffset + 30 > centralDirOffset) {
      errors.push(`Offset header lokal tidak valid untuk ${path}`);
      entries.push({ path, size: uncompSize, crc32: cdCrc, crcOk: false });
      continue;
    }
    const localSig = view.getUint32(localOffset, true);
    if (localSig !== 0x04034b50) {
      errors.push(`Signature file lokal rusak untuk ${path}`);
      entries.push({ path, size: uncompSize, crc32: cdCrc, crcOk: false });
      continue;
    }
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const localCrc = view.getUint32(localOffset + 14, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;

    if (dataEnd > centralDirOffset) {
      errors.push(`Isi data file terpotong untuk ${path}`);
      entries.push({ path, size: uncompSize, crc32: cdCrc, crcOk: false });
      continue;
    }

    let crcOk = true;
    if (method === 0) {
      const payload = bytes.subarray(dataStart, dataEnd);
      const actualCrc = crc32(payload);
      crcOk = actualCrc === cdCrc && actualCrc === localCrc && compSize === uncompSize;
      if (!crcOk) {
        errors.push(`Checksum CRC-32 tidak cocok untuk ${path}`);
      }
    } else {
      crcOk = cdCrc === localCrc;
      if (!crcOk) {
        errors.push(`Header CRC tidak konsisten untuk ${path}`);
      }
    }

    totalUncompressedBytes += uncompSize;
    entries.push({ path, size: uncompSize, crc32: cdCrc, crcOk });
  }

  if (entries.length !== expectedCount) {
    errors.push(`Jumlah entri ZIP tidak cocok (${entries.length} dari ${expectedCount}).`);
  }

  return {
    valid: errors.length === 0 && entries.length === expectedCount && expectedCount > 0,
    entryCount: entries.length,
    totalUncompressedBytes,
    entries,
    errors,
  };
}

export async function verifyZipBlobIntegrity(blob: Blob): Promise<ZipIntegrityReport> {
  if (!blob || blob.size < 22) {
    return {
      valid: false,
      entryCount: 0,
      totalUncompressedBytes: 0,
      entries: [],
      errors: ["Blob ZIP kosong atau rusak."],
    };
  }
  const buf = await blob.arrayBuffer();
  return verifyZipIntegrity(new Uint8Array(buf));
}

export function buildStoryboardExportBundle(params: {
  songTitle: string;
  aiResult: AiContentResult | null;
  emotionalProject: EmotionalProjectState | null;
}): { txt: string; json: string } | null {
  const hasAiStoryboard = Boolean(
    params.aiResult?.videoIdeas?.storyboard &&
      params.aiResult.videoIdeas.storyboard.length > 0,
  );
  const hasEmotionalScenes = Boolean(
    params.emotionalProject?.story?.scenes &&
      params.emotionalProject.story.scenes.length > 0,
  );

  if (!hasAiStoryboard && !hasEmotionalScenes) return null;

  const lines: string[] = [
    `STORYBOARD — ${params.songTitle || "TY MUSIC STUDIO"}`,
    "=".repeat(48),
    "",
  ];

  if (hasAiStoryboard && params.aiResult) {
    lines.push("[SUMBER: AI CONTENT GENERATOR]");
    if (params.aiResult.videoIdeas.shortConcept) {
      lines.push(`Konsep : ${params.aiResult.videoIdeas.shortConcept}`);
    }
    if (params.aiResult.videoIdeas.storyArc) {
      lines.push(`Alur   : ${params.aiResult.videoIdeas.storyArc}`);
    }
    lines.push("");
    params.aiResult.videoIdeas.storyboard.forEach((sc, idx) => {
      lines.push(`Scene ${idx + 1}: ${sc.sceneTitle} (${sc.durationSec} dtk)`);
      if (sc.overlayText) lines.push(`  Teks Utama : ${sc.overlayText}`);
      if (sc.subtitle) lines.push(`  Subtitle   : ${sc.subtitle}`);
      if (sc.visualDirection) lines.push(`  Visual     : ${sc.visualDirection}`);
      if (sc.mood) lines.push(`  Mood       : ${sc.mood}`);
      lines.push("");
    });
  }

  if (hasEmotionalScenes && params.emotionalProject) {
    lines.push("[SUMBER: EMOTIONAL STORY VIDEO]");
    let cursor = 0;
    params.emotionalProject.story.scenes.forEach((sc, idx) => {
      const end = cursor + sc.durationSec;
      lines.push(
        `Scene ${idx + 1}: ${sc.title} (${cursor.toFixed(1)}s–${end.toFixed(1)}s, transisi: ${sc.transition})`,
      );
      if (sc.overlayText) lines.push(`  Teks Utama : ${sc.overlayText}`);
      if (sc.subtitle) lines.push(`  Subtitle   : ${sc.subtitle}`);
      lines.push("");
      cursor = end;
    });
  }

  const jsonPayload = {
    songTitle: params.songTitle || "TY MUSIC STUDIO",
    generatedAt: new Date().toISOString(),
    aiStoryboard: hasAiStoryboard ? params.aiResult?.videoIdeas.storyboard : [],
    aiConcept: hasAiStoryboard ? params.aiResult?.videoIdeas.shortConcept ?? "" : "",
    emotionalStoryScenes: hasEmotionalScenes
      ? params.emotionalProject?.story.scenes.map((s) => ({
          id: s.id,
          title: s.title,
          durationSec: s.durationSec,
          overlayText: s.overlayText,
          subtitle: s.subtitle,
          transition: s.transition,
          textAnimation: s.textAnimation,
          colorPreset: s.colorPreset,
        }))
      : [],
  };

  return {
    txt: lines.join("\n").trim() + "\n",
    json: `${JSON.stringify(jsonPayload, null, 2)}\n`,
  };
}

/** Encodes a Web Audio AudioBuffer into a standard uncompressed 16-bit PCM WAV Blob. */
export function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const channels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const frameCount = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frameCount * blockAlign;
  const totalSize = 44 + dataSize;
  const arr = new ArrayBuffer(totalSize);
  const view = new DataView(arr);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // Bits per sample
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  const channelData: Float32Array[] = [];
  for (let c = 0; c < channels; c += 1) {
    channelData.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < frameCount; i += 1) {
    for (let c = 0; c < channels; c += 1) {
      const sample = Math.max(-1, Math.min(1, channelData[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arr], { type: "audio/wav" });
}

export interface ProjectUsageSummary {
  assetId: string;
  referencingProjectIds: string[];
  referencingProjectNames: string[];
  sharedCount: number;
  isSharedAcrossProjects: boolean;
}

export function findAudioAssetReferences(
  assetId: string | null | undefined,
  projects: Array<{ id: string; name: string; audioAssetId?: string | null }>,
): ProjectUsageSummary | null {
  if (!assetId) return null;
  const matches = projects.filter((p) => p.audioAssetId === assetId);
  return {
    assetId,
    referencingProjectIds: matches.map((m) => m.id),
    referencingProjectNames: matches.map((m) => m.name),
    sharedCount: matches.length,
    isSharedAcrossProjects: matches.length > 1,
  };
}

export function computeAspectRatioLabel(ratio: AspectRatio): string {
  if (ratio === "9:16") return "9:16 Vertikal";
  if (ratio === "1:1") return "1:1 Persegi";
  return "16:9 Horizontal";
}

export function inferProjectLastWorkspace(
  metaWorkspace: StudioRouteId | undefined,
): StudioRouteId {
  if (
    metaWorkspace === "visualizer" ||
    metaWorkspace === "emotional" ||
    metaWorkspace === "ai-generator" ||
    metaWorkspace === "content-package"
  ) {
    return metaWorkspace;
  }
  return "visualizer";
}
