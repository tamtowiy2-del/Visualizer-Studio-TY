import type {
  EditorAspectRatio,
  EditorAudioCodec,
  EditorExportFps,
  EditorExportResolution,
  EditorExportSettings,
  EditorVideoCodec,
  VideoEditorProject,
} from "../types/videoEditor.ts";
import type { CreatorTemplateRecord } from "../types/templateCreator.ts";
import type { LibraryTemplate } from "../types/templateLibrary.ts";
import { TEMPLATE_CREATOR_BACKUP_KEY, TEMPLATE_CREATOR_CONFIGS_KEY, loadCreatorStore } from "./templateCreator.ts";
import { getProjectDuration } from "./videoEditorEngine.ts";

export type TemplateExportPresetId =
  | "tiktok"
  | "instagram_reels"
  | "youtube_shorts"
  | "youtube_landscape"
  | "facebook_reels"
  | "instagram_feed"
  | "custom";

export interface TemplateExportPreset {
  id: TemplateExportPresetId;
  label: string;
  platform: string;
  description: string;
  aspectRatio: EditorAspectRatio;
  resolution: EditorExportResolution;
  fps: EditorExportFps;
  bitrateMbps: number;
  videoCodec: EditorVideoCodec;
  audioCodec: EditorAudioCodec;
  audioBitrateKbps: number;
}

export const TEMPLATE_EXPORT_PRESETS: TemplateExportPreset[] = [
  {
    id: "tiktok",
    label: "TikTok",
    platform: "TikTok",
    description: "Vertikal penuh 9:16 untuk FYP & video pendek.",
    aspectRatio: "9:16",
    resolution: "1080p",
    fps: 30,
    bitrateMbps: 10,
    videoCodec: "h264",
    audioCodec: "aac",
    audioBitrateKbps: 192,
  },
  {
    id: "instagram_reels",
    label: "Instagram Reels",
    platform: "Instagram",
    description: "Vertikal 9:16 dengan bitrate optimal Reels.",
    aspectRatio: "9:16",
    resolution: "1080p",
    fps: 30,
    bitrateMbps: 10,
    videoCodec: "h264",
    audioCodec: "aac",
    audioBitrateKbps: 192,
  },
  {
    id: "youtube_shorts",
    label: "YouTube Shorts",
    platform: "YouTube",
    description: "Vertikal 9:16 60 FPS mulus untuk Shorts.",
    aspectRatio: "9:16",
    resolution: "1080p",
    fps: 60,
    bitrateMbps: 13.5,
    videoCodec: "h264",
    audioCodec: "aac",
    audioBitrateKbps: 192,
  },
  {
    id: "youtube_landscape",
    label: "YouTube Landscape",
    platform: "YouTube",
    description: "Horizontal 16:9 Full HD audio stereo jernih.",
    aspectRatio: "16:9",
    resolution: "1080p",
    fps: 30,
    bitrateMbps: 12,
    videoCodec: "h264",
    audioCodec: "aac",
    audioBitrateKbps: 256,
  },
  {
    id: "facebook_reels",
    label: "Facebook Reels",
    platform: "Facebook",
    description: "Vertikal 9:16 ringan untuk unggahan cepat.",
    aspectRatio: "9:16",
    resolution: "1080p",
    fps: 30,
    bitrateMbps: 8.5,
    videoCodec: "h264",
    audioCodec: "aac",
    audioBitrateKbps: 128,
  },
  {
    id: "instagram_feed",
    label: "Instagram Feed",
    platform: "Instagram",
    description: "Potret 4:5 (1080×1350) ideal untuk feed.",
    aspectRatio: "4:5",
    resolution: "1080p",
    fps: 30,
    bitrateMbps: 8.5,
    videoCodec: "h264",
    audioCodec: "aac",
    audioBitrateKbps: 192,
  },
  {
    id: "custom",
    label: "Custom",
    platform: "Bebas",
    description: "Atur resolusi, FPS, rasio, dan bitrate secara manual.",
    aspectRatio: "16:9",
    resolution: "1080p",
    fps: 30,
    bitrateMbps: 10,
    videoCodec: "h264",
    audioCodec: "aac",
    audioBitrateKbps: 192,
  },
];

export function getExportPresetById(id: TemplateExportPresetId): TemplateExportPreset {
  return (
    TEMPLATE_EXPORT_PRESETS.find((p) => p.id === id) ??
    TEMPLATE_EXPORT_PRESETS[TEMPLATE_EXPORT_PRESETS.length - 1]
  );
}

export const CUSTOM_EXPORT_PRESETS_STORAGE_KEY = "ty-custom-export-presets-v1";
export const MAX_CUSTOM_EXPORT_PRESETS = 24;

export interface CustomExportPreset {
  id: string;
  label: string;
  aspectRatio: EditorAspectRatio;
  resolution: EditorExportResolution;
  fps: EditorExportFps;
  quality: EditorExportSettings["quality"];
  bitrateMbps: number;
  videoCodec: EditorVideoCodec;
  audioCodec: EditorAudioCodec;
  audioBitrateKbps: number;
  audioSampleRate: 44100 | 48000;
  createdAt: string;
  updatedAt: string;
}

const VALID_ASPECT_RATIOS = new Set<EditorAspectRatio>(["16:9", "9:16", "1:1", "4:5", "21:9", "custom"]);
const VALID_RESOLUTIONS = new Set<EditorExportResolution>(["480p", "720p", "1080p", "2k", "1440p", "4k"]);
const VALID_FPS = new Set<EditorExportFps>([24, 25, 30, 50, 60]);
const VALID_QUALITIES = new Set<EditorExportSettings["quality"]>(["draft", "standard", "high", "ultra"]);
const VALID_VIDEO_CODECS = new Set<EditorVideoCodec>(["h264", "h265"]);
const VALID_AUDIO_CODECS = new Set<EditorAudioCodec>(["aac", "opus", "wav"]);

export function normalizeCustomExportPreset(raw: unknown): CustomExportPreset | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<CustomExportPreset>;
  const label = typeof r.label === "string" ? r.label.trim().slice(0, 40) : "";
  const id = typeof r.id === "string" ? r.id.trim() : "";
  if (!id || !label) return null;
  const now = new Date().toISOString();
  const bitrateNum = typeof r.bitrateMbps === "number" && Number.isFinite(r.bitrateMbps) ? r.bitrateMbps : 10;
  const audioBitrateNum =
    typeof r.audioBitrateKbps === "number" && Number.isFinite(r.audioBitrateKbps) ? r.audioBitrateKbps : 192;
  return {
    id,
    label,
    aspectRatio: VALID_ASPECT_RATIOS.has(r.aspectRatio as EditorAspectRatio) ? (r.aspectRatio as EditorAspectRatio) : "16:9",
    resolution: VALID_RESOLUTIONS.has(r.resolution as EditorExportResolution) ? (r.resolution as EditorExportResolution) : "1080p",
    fps: VALID_FPS.has(r.fps as EditorExportFps) ? (r.fps as EditorExportFps) : 30,
    quality: VALID_QUALITIES.has(r.quality as EditorExportSettings["quality"]) ? (r.quality as EditorExportSettings["quality"]) : "high",
    bitrateMbps: Math.max(1, Math.min(80, Number(bitrateNum.toFixed(1)))),
    videoCodec: VALID_VIDEO_CODECS.has(r.videoCodec as EditorVideoCodec) ? (r.videoCodec as EditorVideoCodec) : "h264",
    audioCodec: VALID_AUDIO_CODECS.has(r.audioCodec as EditorAudioCodec) ? (r.audioCodec as EditorAudioCodec) : "aac",
    audioBitrateKbps: [128, 192, 256, 320].includes(audioBitrateNum) ? audioBitrateNum : 192,
    audioSampleRate: r.audioSampleRate === 44100 ? 44100 : 48000,
    createdAt: typeof r.createdAt === "string" ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : now,
  };
}

export function loadCustomExportPresets(storage?: Pick<Storage, "getItem">): CustomExportPreset[] {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return [];
  try {
    const raw = store.getItem(CUSTOM_EXPORT_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => normalizeCustomExportPreset(item))
      .filter((item): item is CustomExportPreset => item !== null)
      .slice(0, MAX_CUSTOM_EXPORT_PRESETS);
  } catch {
    return [];
  }
}

function writeCustomExportPresets(
  list: CustomExportPreset[],
  storage?: Pick<Storage, "setItem">,
): boolean {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return false;
  try {
    store.setItem(CUSTOM_EXPORT_PRESETS_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_CUSTOM_EXPORT_PRESETS)));
    return true;
  } catch {
    return false;
  }
}

export interface SaveCustomExportPresetInput {
  label: string;
  aspectRatio: EditorAspectRatio;
  settings: Pick<
    EditorExportSettings,
    "resolution" | "fps" | "quality" | "bitrateMbps" | "videoCodec" | "audioCodec" | "audioBitrateKbps" | "audioSampleRate"
  >;
}

export function saveCustomExportPreset(
  input: SaveCustomExportPresetInput,
  existingId?: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
): { ok: boolean; presets: CustomExportPreset[]; saved?: CustomExportPreset; error?: string } {
  const cleanLabel = input.label.trim().slice(0, 40);
  if (!cleanLabel) {
    return { ok: false, presets: loadCustomExportPresets(storage), error: "Nama preset wajib diisi." };
  }
  const current = loadCustomExportPresets(storage);
  const now = new Date().toISOString();
  const id = existingId?.trim() || `cxp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const existingIdx = current.findIndex((p) => p.id === id);

  if (existingIdx < 0 && current.length >= MAX_CUSTOM_EXPORT_PRESETS) {
    return {
      ok: false,
      presets: current,
      error: `Maksimal ${MAX_CUSTOM_EXPORT_PRESETS} preset kustom tersimpan. Hapus salah satu terlebih dahulu.`,
    };
  }

  const candidate = normalizeCustomExportPreset({
    id,
    label: cleanLabel,
    aspectRatio: input.aspectRatio,
    resolution: input.settings.resolution,
    fps: input.settings.fps,
    quality: input.settings.quality,
    bitrateMbps: input.settings.bitrateMbps,
    videoCodec: input.settings.videoCodec,
    audioCodec: input.settings.audioCodec,
    audioBitrateKbps: input.settings.audioBitrateKbps,
    audioSampleRate: input.settings.audioSampleRate,
    createdAt: existingIdx >= 0 ? current[existingIdx].createdAt : now,
    updatedAt: now,
  });

  if (!candidate) {
    return { ok: false, presets: current, error: "Konfigurasi preset tidak valid." };
  }

  const next =
    existingIdx >= 0
      ? current.map((p, i) => (i === existingIdx ? candidate : p))
      : [candidate, ...current];

  if (!writeCustomExportPresets(next, storage)) {
    return { ok: false, presets: current, error: "Gagal menyimpan preset ke penyimpanan browser." };
  }
  return { ok: true, presets: next, saved: candidate };
}

export function renameCustomExportPreset(
  id: string,
  nextLabel: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
): { ok: boolean; presets: CustomExportPreset[]; error?: string } {
  const cleanLabel = nextLabel.trim().slice(0, 40);
  const current = loadCustomExportPresets(storage);
  if (!cleanLabel) return { ok: false, presets: current, error: "Nama preset tidak boleh kosong." };
  const target = current.find((p) => p.id === id);
  if (!target) return { ok: false, presets: current, error: "Preset tidak ditemukan." };
  const now = new Date().toISOString();
  const next = current.map((p) => (p.id === id ? { ...p, label: cleanLabel, updatedAt: now } : p));
  if (!writeCustomExportPresets(next, storage)) {
    return { ok: false, presets: current, error: "Gagal memperbarui nama preset." };
  }
  return { ok: true, presets: next };
}

export function deleteCustomExportPreset(
  id: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
): { ok: boolean; presets: CustomExportPreset[] } {
  const current = loadCustomExportPresets(storage);
  const next = current.filter((p) => p.id !== id);
  if (next.length === current.length) return { ok: true, presets: current };
  return { ok: writeCustomExportPresets(next, storage), presets: next };
}


/** Estimates output MP4/MOV size in megabytes from duration and video/audio bitrates. */
export function estimateOutputFileSizeMb(
  durationSec: number,
  videoBitrateMbps: number,
  audioBitrateKbps: number,
): number {
  const safeDur = Math.max(0.5, durationSec);
  const totalMbps = Math.max(0.2, videoBitrateMbps) + Math.max(0, audioBitrateKbps) / 1000;
  return Number(((totalMbps * safeDur) / 8).toFixed(2));
}

export interface TemplateRenderReadinessReport {
  ready: boolean;
  durationSec: number;
  clipCount: number;
  audioClipCount: number;
  effectCount: number;
  keyframeCount: number;
  missingAssetCount: number;
  unfilledRequiredSlotCount: number;
  estimatedSizeMb: number;
  warnings: string[];
  errors: string[];
}

/**
 * Validates project & template readiness before starting an export job.
 * Catches empty timelines, missing media, unfilled template slots, and heavy 4K advisories.
 */
export function validateTemplateRenderReadiness(
  project: VideoEditorProject,
  settings: EditorExportSettings,
): TemplateRenderReadinessReport {
  const warnings: string[] = [];
  const errors: string[] = [];
  const durationSec = Math.max(0, getProjectDuration(project));
  const clipCount = project.clips.length;
  const audioClipCount = project.clips.filter((c) => c.kind === "audio").length;
  const effectCount = project.clips.reduce((sum, c) => sum + (c.effects?.length ?? 0), 0);
  const keyframeCount = project.clips.reduce((sum, c) => sum + (c.keyframes?.length ?? 0), 0);
  const missingAssets = (project.assets ?? []).filter((a) => a.missing);
  const unfilledRequiredSlots = project.clips.filter(
    (c) =>
      c.templatePlaceholder &&
      c.templatePlaceholder.required &&
      !c.templatePlaceholder.filled &&
      c.templatePlaceholder.accessMode !== "hidden",
  );

  if (clipCount === 0 && settings.format !== "png" && settings.format !== "jpg") {
    warnings.push("Timeline masih kosong; hasil ekspor hanya menampilkan latar kanvas.");
  }
  if (missingAssets.length > 0) {
    warnings.push(
      `${missingAssets.length} media hilang dari penyimpanan. Relink media agar tidak tampil kosong saat render.`,
    );
  }
  if (unfilledRequiredSlots.length > 0) {
    warnings.push(
      `${unfilledRequiredSlots.length} slot template wajib belum diisi media.`,
    );
  }
  if (settings.format === "audio" && audioClipCount === 0 && !project.clips.some((c) => c.kind === "video" && c.assetId)) {
    errors.push("Tidak ada klip audio atau video aktif untuk diekspor sebagai WAV.");
  }
  if ((settings.resolution === "4k" || settings.resolution === "2k") && settings.fps >= 50) {
    warnings.push(
      `Kombinasi ${settings.resolution.toUpperCase()} ${settings.fps} FPS membutuhkan memori lebih besar; gunakan Close tab lain bila render melambat.`,
    );
  }
  const hasOversizedText = project.clips.some(
    (c) => c.kind === "text" && (c.textStyle?.fontSize ?? 0) > Math.min(project.canvasWidth, project.canvasHeight) * 0.25,
  );
  if (hasOversizedText) {
    warnings.push("Sebagian teks berukuran sangat besar dan berisiko terpotong pada tepi frame.");
  }

  return {
    ready: errors.length === 0,
    durationSec,
    clipCount,
    audioClipCount,
    effectCount,
    keyframeCount,
    missingAssetCount: missingAssets.length,
    unfilledRequiredSlotCount: unfilledRequiredSlots.length,
    estimatedSizeMb:
      settings.format === "png" || settings.format === "jpg"
        ? 0.6
        : settings.format === "audio"
          ? Number(((durationSec * settings.audioSampleRate * 4) / (1024 * 1024)).toFixed(2))
          : estimateOutputFileSizeMb(
              settings.rangeMode === "selected" && settings.rangeEndSec > settings.rangeStartSec
                ? settings.rangeEndSec - settings.rangeStartSec
                : durationSec,
              settings.bitrateMbps,
              settings.audioBitrateKbps,
            ),
    warnings,
    errors,
  };
}

export interface ProjectAssetAudit {
  totalAssets: number;
  missingAssetIds: string[];
  unusedAssetIds: string[];
  duplicateAssetGroups: string[][];
}

/** Detects missing, unused, and duplicate assets in a VideoEditorProject without deleting anything. */
export function auditProjectStorageAssets(project: VideoEditorProject): ProjectAssetAudit {
  const usedIds = new Set<string>();
  for (const clip of project.clips) {
    if (clip.assetId) usedIds.add(clip.assetId);
  }
  if (project.canvasBg?.assetId) usedIds.add(project.canvasBg.assetId);

  const missingAssetIds: string[] = [];
  const unusedAssetIds: string[] = [];
  const fpMap = new Map<string, string[]>();

  for (const asset of project.assets ?? []) {
    if (asset.missing) missingAssetIds.push(asset.id);
    if (!usedIds.has(asset.id)) unusedAssetIds.push(asset.id);
    const fp = `${asset.kind}|${asset.name.trim().toLowerCase()}|${asset.sizeBytes ?? 0}`;
    const bucket = fpMap.get(fp);
    if (bucket) bucket.push(asset.id);
    else fpMap.set(fp, [asset.id]);
  }

  const duplicateAssetGroups = Array.from(fpMap.values()).filter((g) => g.length > 1);
  return {
    totalAssets: project.assets?.length ?? 0,
    missingAssetIds,
    unusedAssetIds,
    duplicateAssetGroups,
  };
}

export interface TemplateStorageOptimizationReport {
  duplicateTemplateGroups: Array<{ label: string; ids: string[] }>;
  prunableSnapshotCount: number;
  estimatedReclaimableBytes: number;
  templateSizes: Array<{ id: string; name: string; bytes: number; snapshotCount: number }>;
}

function estimateUtf8Bytes(str: string): number {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(str).length;
  return str.length * 2;
}

/** Analyzes duplicate user templates, package sizes, and prunable older version snapshots. */
export function analyzeTemplateStorageOptimization(
  userTemplates: LibraryTemplate[],
  records: Record<string, CreatorTemplateRecord>,
  keepLatest = 2,
): TemplateStorageOptimizationReport {
  const fpMap = new Map<string, { label: string; ids: string[] }>();
  for (const tpl of userTemplates) {
    const key = `${tpl.name.trim().toLowerCase()}|${tpl.duration}|${tpl.category}`;
    const entry = fpMap.get(key);
    if (entry) entry.ids.push(tpl.id);
    else fpMap.set(key, { label: tpl.name, ids: [tpl.id] });
  }
  const duplicateTemplateGroups = Array.from(fpMap.values()).filter((g) => g.ids.length > 1);

  let prunableSnapshotCount = 0;
  let estimatedReclaimableBytes = 0;
  const templateSizes: TemplateStorageOptimizationReport["templateSizes"] = [];

  for (const rec of Object.values(records)) {
    const serialized = JSON.stringify(rec);
    const bytes = estimateUtf8Bytes(serialized);
    const snapCount = rec.versions?.length ?? 0;
    templateSizes.push({
      id: rec.templateId,
      name: rec.config.name,
      bytes,
      snapshotCount: snapCount,
    });
    if (snapCount > keepLatest) {
      const extras = rec.versions.slice(keepLatest);
      prunableSnapshotCount += extras.length;
      estimatedReclaimableBytes += estimateUtf8Bytes(JSON.stringify(extras));
    }
  }

  templateSizes.sort((a, b) => b.bytes - a.bytes);
  return {
    duplicateTemplateGroups,
    prunableSnapshotCount,
    estimatedReclaimableBytes,
    templateSizes,
  };
}

/**
 * Safely trims older redundant version snapshots per creator template while keeping the newest
 * `keepLatest` snapshots and NEVER deleting any user template or media asset.
 */
export function pruneCreatorVersionHistory(
  keepLatest = 2,
): { ok: boolean; prunedCount: number; freedBytes: number } {
  if (typeof window === "undefined" || !window.localStorage) {
    return { ok: true, prunedCount: 0, freedBytes: 0 };
  }
  try {
    const beforeRaw = window.localStorage.getItem(TEMPLATE_CREATOR_CONFIGS_KEY) ?? "";
    const beforeBytes = estimateUtf8Bytes(beforeRaw);
    const store = loadCreatorStore();
    let prunedCount = 0;

    for (const id of Object.keys(store.records)) {
      const rec = store.records[id];
      if (rec.versions && rec.versions.length > keepLatest) {
        prunedCount += rec.versions.length - keepLatest;
        store.records[id] = {
          ...rec,
          versions: rec.versions.slice(0, keepLatest),
        };
      }
    }

    if (prunedCount === 0) {
      return { ok: true, prunedCount: 0, freedBytes: 0 };
    }

    // Keep safety backup before pruning
    if (beforeRaw) {
      try {
        window.localStorage.setItem(TEMPLATE_CREATOR_BACKUP_KEY, beforeRaw);
      } catch {
        // Ignore backup quota error
      }
    }
    const afterRaw = JSON.stringify(store);
    window.localStorage.setItem(TEMPLATE_CREATOR_CONFIGS_KEY, afterRaw);
    return {
      ok: true,
      prunedCount,
      freedBytes: Math.max(0, beforeBytes - estimateUtf8Bytes(afterRaw)),
    };
  } catch {
    return { ok: false, prunedCount: 0, freedBytes: 0 };
  }
}
