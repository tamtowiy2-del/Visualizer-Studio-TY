import {
  detectCanvasResolution,
  type EditorAspectRatio,
  type EditorClip,
  type VideoEditorProject,
} from "../types/videoEditor.ts";
import type {
  TemplateAspectRatio as EngineAspectRatio,
  TemplateClipConfig,
  TemplateEngineConfig,
  TemplatePlaceholderRole,
  TemplatePlaceholderSpec,
  TemplateTrackConfig,
  TemplateTrackRole,
} from "../types/templateEngine.ts";
import type {
  LibraryTemplate,
  TemplateAspectRatio as LibraryAspectRatio,
  TemplateCategoryId,
  TemplateLibraryPersistedState,
} from "../types/templateLibrary.ts";
import type {
  CreatorTemplateRecord,
  ElementAccessMode,
  ProjectTemplateCompatibility,
  TemplateAssetManifestEntry,
  TemplateCreatorStoreState,
  TemplateElementRule,
  TemplateExportPackage,
  TemplatePackageValidationResult,
  TemplateStorageUsageReport,
  TemplateVersionSnapshot,
} from "../types/templateCreator.ts";
import { getCategoryMeta } from "./templateLibraryCatalog.ts";
import { TEMPLATE_LIBRARY_STORAGE_KEY } from "./templateLibraryStorage.ts";

export const TEMPLATE_CREATOR_CONFIGS_KEY = "ty-template-creator-configs-v1";
export const TEMPLATE_LIBRARY_BACKUP_KEY = "ty-template-library-backup-v1";
export const TEMPLATE_CREATOR_BACKUP_KEY = "ty-template-creator-backup-v1";
export const TEMPLATE_PACKAGE_FORMAT = "ty-template-package";
export const TEMPLATE_PACKAGE_SCHEMA_VERSION = 1;
export const TEMPLATE_ENGINE_VERSION = "3.0.0";
export const MAX_VERSION_SNAPSHOTS = 12;

export const ELEMENT_ACCESS_LABELS: Record<ElementAccessMode, string> = {
  editable: "Editable",
  replaceable: "Replaceable",
  locked: "Locked",
  hidden: "Hidden",
};

const FORBIDDEN_SCRIPT_PATTERN =
  /<script\b|javascript:|vbscript:|onerror\s*=|onload\s*=|onclick\s*=|data:text\/html/i;

function safeUtf8Bytes(text: string): number {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(text).length;
  }
  return text.length * 2;
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Deterministic non-cryptographic checksum for package integrity verification. */
export function computePackageChecksum(payload: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export function bumpTemplateVersion(
  version: string,
  level: "major" | "minor" | "patch" = "minor",
): string {
  const parts = version
    .split(".")
    .map((n) => Number.parseInt(n, 10))
    .filter((n) => Number.isFinite(n) && n >= 0);
  const major = parts[0] ?? 1;
  const minor = parts[1] ?? 0;
  const patch = parts[2] ?? 0;
  if (level === "major") return `${major + 1}.0.0`;
  if (level === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

function trackRoleFromType(type: string, name: string): TemplateTrackRole {
  const lower = name.toLowerCase();
  if (type === "audio") {
    if (lower.includes("voice") || lower.includes("vokal")) return "voice";
    if (lower.includes("sfx") || lower.includes("efek")) return "sfx";
    return "music";
  }
  if (type === "video") {
    return lower.includes("sec") || lower.includes("b-roll") ? "secondary_video" : "main_video";
  }
  if (type === "image") return "image";
  if (type === "overlay") return lower.includes("effect") ? "effects" : "overlay";
  return "text";
}

function inferPlaceholderRoleFromClip(clip: EditorClip, idx: number): TemplatePlaceholderRole {
  const label = clip.label.toLowerCase();
  if (clip.kind === "audio") {
    if (label.includes("voice") || label.includes("narasi") || label.includes("vokal")) {
      return "voice_recording";
    }
    if (label.includes("sfx") || label.includes("sound effect")) return "sound_effect";
    return "background_music";
  }
  if (clip.kind === "text") {
    if (idx === 0 || label.includes("judul") || label.includes("title")) return "main_title";
    if (label.includes("cta") || label.includes("promo")) return "cta";
    return "subtitle";
  }
  if (clip.kind === "image") {
    if (label.includes("logo") || label.includes("watermark")) return "logo";
    if (label.includes("bg") || label.includes("background")) return "background_image";
    if (idx === 0) return "main_image";
    return (`photo_${Math.min(3, Math.max(1, idx))}` as TemplatePlaceholderRole);
  }
  if (label.includes("b-roll")) return "b_roll";
  if (label.includes("bg") || label.includes("background")) return "background_video";
  return idx === 0 ? "main_video" : "secondary_video";
}

function defaultMimeTypesForKind(kind: EditorClip["kind"]): string[] {
  if (kind === "video") return ["video/mp4", "video/webm", "video/quicktime"];
  if (kind === "image") return ["image/jpeg", "image/png", "image/webp"];
  if (kind === "audio") return ["audio/mpeg", "audio/wav", "audio/mp4", "audio/ogg"];
  return ["text/plain"];
}

/** Checks whether a Video Editor project can safely be saved as a reusable template. */
export function checkProjectForTemplateExport(
  project: VideoEditorProject,
): ProjectTemplateCompatibility {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!project || !Array.isArray(project.tracks) || !Array.isArray(project.clips)) {
    return {
      compatible: false,
      clipCount: 0,
      trackCount: 0,
      assetCount: 0,
      missingAssetCount: 0,
      audioClipCount: 0,
      durationSec: 0,
      warnings: [],
      errors: ["Struktur proyek tidak valid atau rusak."],
    };
  }

  if (project.tracks.length === 0) {
    errors.push("Proyek belum memiliki track timeline.");
  }
  if (project.clips.length === 0) {
    warnings.push("Proyek belum memiliki klip — template akan disimpan dengan struktur dasar.");
  }

  const missingAssets = (project.assets ?? []).filter((a) => a.missing);
  if (missingAssets.length > 0) {
    warnings.push(
      `${missingAssets.length} aset media sedang tidak ditemukan; slot tetap disimpan sebagai placeholder replaceable.`,
    );
  }

  const audioClipCount = project.clips.filter((c) => c.kind === "audio").length;
  const durationSec = project.clips.reduce(
    (max, c) => Math.max(max, (c.startTime || 0) + (c.duration || 0)),
    0,
  );

  return {
    compatible: errors.length === 0,
    clipCount: project.clips.length,
    trackCount: project.tracks.length,
    assetCount: project.assets?.length ?? 0,
    missingAssetCount: missingAssets.length,
    audioClipCount,
    durationSec: Number(Math.max(4, durationSec).toFixed(1)),
    warnings,
    errors,
  };
}

/** Builds default per-element permission rules matching the Fase 3 creator spec. */
export function buildDefaultElementRules(config: TemplateEngineConfig): TemplateElementRule[] {
  const rules: TemplateElementRule[] = [
    {
      elementId: "global_background",
      label: "Background",
      elementKind: "background",
      accessMode: "replaceable",
    },
    {
      elementId: "global_color_preset",
      label: "Color Preset",
      elementKind: "color_preset",
      accessMode: "editable",
    },
    {
      elementId: "global_animation",
      label: "Animation & Keyframes",
      elementKind: "animation",
      accessMode: "locked",
    },
    {
      elementId: "global_transition",
      label: "Transition",
      elementKind: "transition",
      accessMode: "locked",
    },
  ];

  for (const ph of config.placeholders) {
    const lower = ph.label.toLowerCase();
    let kind: TemplateElementRule["elementKind"] = "text";
    let defaultMode: ElementAccessMode = "editable";

    if (ph.group === "video") {
      kind = ph.role === "main_video" ? "main_video" : "secondary_video";
      defaultMode = "replaceable";
    } else if (ph.group === "image") {
      kind = ph.role === "logo" || lower.includes("logo") ? "logo" : "image";
      defaultMode = "replaceable";
    } else if (ph.group === "audio") {
      kind = ph.role === "background_music" ? "music" : "audio";
      defaultMode = "replaceable";
    } else {
      kind = ph.role === "main_title" ? "title" : "text";
      defaultMode = "editable";
    }

    rules.push({
      elementId: ph.id,
      label: ph.label,
      elementKind: kind,
      accessMode: ph.accessMode ?? defaultMode,
    });
  }

  return rules;
}

/** Applies per-element accessMode rules cleanly onto a TemplateEngineConfig snapshot. */
export function applyElementRulesToConfig(
  config: TemplateEngineConfig,
  rules: TemplateElementRule[],
): TemplateEngineConfig {
  const byId = new Map(rules.map((r) => [r.elementId, r.accessMode]));
  const nextPlaceholders = config.placeholders.map((ph) => ({
    ...ph,
    accessMode: byId.get(ph.id) ?? ph.accessMode ?? (ph.group === "text" ? "editable" : "replaceable"),
  }));
  const nextClips = config.clips.map((c) => {
    if (!c.placeholderId) return c;
    const mode = byId.get(c.placeholderId);
    return mode ? { ...c, accessMode: mode } : c;
  });
  return {
    ...config,
    placeholders: nextPlaceholders,
    requiredMedia: nextPlaceholders.filter((p) => p.required),
    optionalMedia: nextPlaceholders.filter((p) => !p.required),
    clips: nextClips,
  };
}

/** Extracts a full executable TemplateEngineConfig directly from a VideoEditorProject. */
export function extractTemplateConfigFromProject(
  project: VideoEditorProject,
  meta: {
    id: string;
    name: string;
    category: string;
    description: string;
    version?: string;
    supportedAspectRatios?: EngineAspectRatio[];
    defaultAspectRatio?: EngineAspectRatio;
    defaultDurationSec?: number;
    resolution?: TemplateEngineConfig["resolution"];
    fps?: number;
    requiredMediaCount?: number;
  },
): TemplateEngineConfig {
  const width = Math.max(1, project.canvasWidth || 1920);
  const height = Math.max(1, project.canvasHeight || 1080);
  const minSide = Math.min(width, height);
  const aspect: EngineAspectRatio =
    meta.defaultAspectRatio ??
    (project.aspectRatio === "custom" ? "16:9" : (project.aspectRatio as EngineAspectRatio));
  const supportedAspects: EngineAspectRatio[] =
    meta.supportedAspectRatios && meta.supportedAspectRatios.length > 0
      ? meta.supportedAspectRatios
      : [aspect];

  const tracks: TemplateTrackConfig[] = project.tracks.map((tr, idx) => ({
    id: tr.id,
    name: tr.name,
    role: trackRoleFromType(tr.type, tr.name),
    type: tr.type,
    order: tr.order ?? idx,
    locked: Boolean(tr.locked),
    hidden: Boolean(tr.hidden),
    muted: Boolean(tr.muted),
    solo: Boolean(tr.solo),
    heightPx: tr.heightPx ?? 44,
    volume: tr.mixer?.volume,
    processing: tr.mixer?.processing ? deepClone(tr.mixer.processing) : undefined,
  }));

  const placeholders: TemplatePlaceholderSpec[] = [];
  const clips: TemplateClipConfig[] = [];
  let textIdx = 0;
  let mediaIdx = 0;

  project.clips.forEach((clip, idx) => {
    const isOverlay = clip.kind === "overlay";
    let phId: string | undefined;

    if (!isOverlay) {
      const existingPh = clip.templatePlaceholder;
      phId = existingPh?.placeholderId ?? `ph_${clip.kind}_${idx + 1}`;
      const role =
        existingPh?.role ??
        inferPlaceholderRoleFromClip(clip, clip.kind === "text" ? textIdx++ : mediaIdx++);
      const group: TemplatePlaceholderSpec["group"] =
        clip.kind === "audio"
          ? "audio"
          : clip.kind === "text"
            ? "text"
            : clip.kind === "image"
              ? "image"
              : "video";
      const required =
        existingPh?.required ??
        (meta.requiredMediaCount !== undefined
          ? group !== "text" && placeholders.filter((p) => p.required).length < meta.requiredMediaCount
          : group === "video" || group === "image");

      placeholders.push({
        id: phId,
        role,
        group,
        label: existingPh?.label ?? clip.label,
        description: `Slot ${group} dari proyek "${project.name}".`,
        required,
        acceptedMimeTypes: defaultMimeTypesForKind(clip.kind),
        defaultDurationSec: Math.max(1, Number(clip.duration.toFixed(2))),
        ...(clip.kind === "text" && clip.textStyle?.content
          ? { defaultText: clip.textStyle.content }
          : {}),
        accessMode: existingPh?.accessMode ?? (group === "text" ? "editable" : "replaceable"),
      });
    }

    clips.push({
      id: clip.id,
      trackId: clip.trackId,
      placeholderId: phId,
      label: clip.label,
      kind: clip.kind,
      startTime: Number(Math.max(0, clip.startTime).toFixed(2)),
      durationSec: Number(Math.max(0.5, clip.duration).toFixed(2)),
      posXNorm: Number((clip.transform.positionX / width).toFixed(4)),
      posYNorm: Number((clip.transform.positionY / height).toFixed(4)),
      ...(clip.textStyle
        ? { fontSizeScale: Number((clip.textStyle.fontSize / minSide).toFixed(4)) }
        : {}),
      transform: deepClone(clip.transform),
      textStyle: clip.textStyle ? deepClone(clip.textStyle) : undefined,
      effects: (clip.effects ?? []).map((fx) => ({
        type: fx.type,
        label: fx.label,
        enabled: fx.enabled,
        intensity: fx.intensity,
        param: fx.param,
        startOffsetSec: fx.startOffsetSec,
        durationSec: fx.durationSec,
      })),
      transitionIn: clip.transitionIn ? deepClone(clip.transitionIn) : undefined,
      transitionOut: clip.transitionOut ? deepClone(clip.transitionOut) : undefined,
      keyframes: (clip.keyframes ?? []).map((kf) => ({
        property: kf.property,
        timeSec: kf.timeSec,
        value: kf.value,
        easing: kf.easing,
        bezier: kf.bezier ? [...kf.bezier] : undefined,
      })),
      particle: clip.particle ? deepClone(clip.particle) : undefined,
      volume: clip.playback?.volume,
      fadeInSec: clip.playback?.fadeInSec,
      fadeOutSec: clip.playback?.fadeOutSec,
      audioSyncOffsetSec: clip.playback?.audioSyncOffsetSec,
      colorTag: clip.colorTag,
    });
  });

  const computedDuration = clips.reduce(
    (max, c) => Math.max(max, c.startTime + c.durationSec),
    0,
  );
  const dur = Math.max(4, Math.round(meta.defaultDurationSec ?? computedDuration ?? 10));

  const requiredMedia = placeholders.filter((p) => p.required);
  const optionalMedia = placeholders.filter((p) => !p.required);

  const colorSourceClip = project.clips.find((c) => c.colorGrade?.enabled);

  return {
    id: meta.id,
    version: meta.version ?? "1.0.0",
    name: meta.name.trim() || project.name,
    category: meta.category,
    description: meta.description.trim(),
    supportedAspectRatios: supportedAspects,
    defaultAspectRatio: aspect,
    resolution: meta.resolution ?? detectCanvasResolution(width, height),
    fps: meta.fps ?? project.fps ?? 30,
    defaultDurationSec: dur,
    requiredMedia,
    optionalMedia,
    placeholders,
    canvasBg: project.canvasBg
      ? deepClone(project.canvasBg)
      : { type: "solid", color: project.backgroundColor || "#09090b" },
    colorConfig: colorSourceClip?.colorGrade ? deepClone(colorSourceClip.colorGrade) : undefined,
    audioConfig: {
      defaultMusicVolume: 0.85,
      duckingEnabled: false,
      visualizerCue: Boolean(project.appliedTemplateMeta?.visualizerCue),
      beatMarkers: (project.markers ?? []).map((m) => ({
        timeSec: m.timeSec,
        label: m.label,
        color: m.color,
      })),
    },
    tracks,
    clips,
    sourceLibraryTemplateId: meta.id,
  };
}

/** Creates an immutable version snapshot so editing never breaks projects using old versions. */
export function createVersionSnapshot(
  config: TemplateEngineConfig,
  elementRules: TemplateElementRule[],
  version: string,
  label: string,
  thumbnail?: string,
  note?: string,
  nowIso = new Date().toISOString(),
): TemplateVersionSnapshot {
  return {
    version,
    label,
    note,
    savedAt: nowIso,
    config: deepClone(config),
    elementRules: deepClone(elementRules),
    thumbnail,
  };
}

/** Creates or updates a CreatorTemplateRecord with full immutable version history. */
export function upsertCreatorRecord(
  existing: CreatorTemplateRecord | undefined,
  config: TemplateEngineConfig,
  elementRules: TemplateElementRule[],
  opts: {
    thumbnail?: string;
    previewDurationSec?: number;
    previewVideoUrl?: string | null;
    versionNote?: string;
    bump?: "major" | "minor" | "patch";
    nowIso?: string;
  } = {},
): CreatorTemplateRecord {
  const nowIso = opts.nowIso ?? new Date().toISOString();
  const nextVersion = existing
    ? bumpTemplateVersion(existing.version, opts.bump ?? "minor")
    : config.version || "1.0.0";
  const stampedConfig = applyElementRulesToConfig(
    { ...deepClone(config), version: nextVersion },
    elementRules,
  );
  const snapshot = createVersionSnapshot(
    stampedConfig,
    elementRules,
    nextVersion,
    existing ? `Pembaruan v${nextVersion}` : `Rilis Awal v${nextVersion}`,
    opts.thumbnail ?? existing?.thumbnail,
    opts.versionNote,
    nowIso,
  );
  const nextVersions = [snapshot, ...(existing?.versions ?? [])].slice(0, MAX_VERSION_SNAPSHOTS);
  return {
    templateId: stampedConfig.id,
    version: nextVersion,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
    config: stampedConfig,
    elementRules: deepClone(elementRules),
    previewDurationSec: Math.max(2, Math.min(30, opts.previewDurationSec ?? existing?.previewDurationSec ?? Math.min(8, stampedConfig.defaultDurationSec))),
    previewVideoUrl: opts.previewVideoUrl !== undefined ? opts.previewVideoUrl : (existing?.previewVideoUrl ?? null),
    thumbnail: opts.thumbnail !== undefined ? opts.thumbnail : existing?.thumbnail,
    versions: nextVersions,
  };
}

/** Restores a previous version snapshot as the newest bumped version (preserving history). */
export function restoreTemplateVersion(
  record: CreatorTemplateRecord,
  targetVersion: string,
  nowIso = new Date().toISOString(),
): CreatorTemplateRecord | null {
  const snap = record.versions.find((v) => v.version === targetVersion);
  if (!snap) return null;
  return upsertCreatorRecord(record, snap.config, snap.elementRules, {
    thumbnail: snap.thumbnail ?? record.thumbnail,
    previewDurationSec: record.previewDurationSec,
    versionNote: `Dipulihkan dari v${targetVersion}`,
    bump: "minor",
    nowIso,
  });
}

/** Duplicates a specific version snapshot as an independent brand-new template record. */
export function duplicateVersionAsNewTemplate(
  source: CreatorTemplateRecord,
  libraryItem: LibraryTemplate,
  targetVersion?: string,
  nowIso = new Date().toISOString(),
  newId = `user_tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
): { libraryItem: LibraryTemplate; record: CreatorTemplateRecord } {
  const snap = targetVersion
    ? source.versions.find((v) => v.version === targetVersion)
    : source.versions[0];
  const baseConfig = deepClone(snap?.config ?? source.config);
  const baseRules = deepClone(snap?.elementRules ?? source.elementRules);
  const copyName = targetVersion
    ? `${libraryItem.name} (v${targetVersion} Salinan)`
    : `${libraryItem.name} (Salinan)`;

  baseConfig.id = newId;
  baseConfig.name = copyName;
  baseConfig.version = "1.0.0";
  baseConfig.sourceLibraryTemplateId = newId;

  const newRecord = upsertCreatorRecord(undefined, baseConfig, baseRules, {
    thumbnail: snap?.thumbnail ?? source.thumbnail,
    previewDurationSec: source.previewDurationSec,
    versionNote: `Diduplikasi dari "${libraryItem.name}" v${snap?.version ?? source.version}`,
    nowIso,
  });

  const newLibItem: LibraryTemplate = {
    ...libraryItem,
    id: newId,
    name: copyName,
    version: "1.0.0",
    createdAt: nowIso,
    updatedAt: nowIso,
    thumbnail: snap?.thumbnail ?? libraryItem.thumbnail,
    isFavorite: false,
    usageCount: 0,
    featured: false,
    trending: false,
    isUserCreated: true,
    hasCreatorConfig: true,
    previewDurationSec: newRecord.previewDurationSec,
  };

  return { libraryItem: newLibItem, record: newRecord };
}

/** Migrates older partial template configs safely up to TEMPLATE_ENGINE_VERSION. */
export function migrateTemplateConfig(raw: Partial<TemplateEngineConfig>): TemplateEngineConfig {
  const fallbackAspect: EngineAspectRatio =
    raw.defaultAspectRatio &&
    (["16:9", "9:16", "1:1", "4:5", "21:9"] as EngineAspectRatio[]).includes(raw.defaultAspectRatio)
      ? raw.defaultAspectRatio
      : "16:9";
  const placeholders = Array.isArray(raw.placeholders)
    ? raw.placeholders.map((p) => ({
        ...p,
        accessMode: p.accessMode ?? (p.group === "text" ? "editable" : "replaceable"),
      }))
    : [];
  return {
    id: typeof raw.id === "string" && raw.id.trim() ? raw.id : `tpl_migrated_${Date.now().toString(36)}`,
    version: typeof raw.version === "string" && raw.version.trim() ? raw.version : "1.0.0",
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name : "Template Tanpa Nama",
    category: typeof raw.category === "string" ? raw.category : "Umum",
    description: typeof raw.description === "string" ? raw.description : "",
    supportedAspectRatios:
      Array.isArray(raw.supportedAspectRatios) && raw.supportedAspectRatios.length > 0
        ? raw.supportedAspectRatios
        : [fallbackAspect],
    defaultAspectRatio: fallbackAspect,
    resolution: raw.resolution ?? "1080p",
    fps: typeof raw.fps === "number" && Number.isFinite(raw.fps) && raw.fps > 0 ? raw.fps : 30,
    defaultDurationSec:
      typeof raw.defaultDurationSec === "number" && raw.defaultDurationSec > 0
        ? raw.defaultDurationSec
        : 10,
    requiredMedia: placeholders.filter((p) => p.required),
    optionalMedia: placeholders.filter((p) => !p.required),
    placeholders,
    canvasBg: raw.canvasBg ?? { type: "solid", color: "#09090b" },
    colorConfig: raw.colorConfig,
    audioConfig: raw.audioConfig ?? {
      defaultMusicVolume: 0.85,
      duckingEnabled: false,
      visualizerCue: false,
      beatMarkers: [],
    },
    tracks: Array.isArray(raw.tracks) ? raw.tracks : [],
    clips: Array.isArray(raw.clips) ? raw.clips : [],
    sourceLibraryTemplateId: raw.sourceLibraryTemplateId,
    sourceEditorTemplateId: raw.sourceEditorTemplateId,
  };
}

/** Builds a standardized safe JSON export package (never contains executable scripts). */
export function buildTemplateExportPackage(
  libraryItem: LibraryTemplate,
  config: TemplateEngineConfig,
  elementRules: TemplateElementRule[],
  opts: { thumbnailDataUrl?: string; previewDurationSec?: number; exportedAt?: string } = {},
): TemplateExportPackage {
  const fontSet = new Set<string>();
  const effectSet = new Set<string>();
  for (const clip of config.clips) {
    if (clip.textStyle?.fontFamily) fontSet.add(clip.textStyle.fontFamily);
    for (const fx of clip.effects ?? []) effectSet.add(fx.type);
    if (clip.particle?.presetId) effectSet.add(`particle:${clip.particle.presetId}`);
  }

  const manifest: TemplateAssetManifestEntry[] = config.placeholders
    .filter((p) => p.group !== "text")
    .map((p) => ({
      id: p.id,
      label: p.label,
      kind: p.group as "video" | "image" | "audio",
      required: p.required,
      mimeTypes: p.acceptedMimeTypes,
      defaultDurationSec: p.defaultDurationSec,
    }));

  const bodyWithoutChecksum = {
    format: TEMPLATE_PACKAGE_FORMAT as "ty-template-package",
    schemaVersion: TEMPLATE_PACKAGE_SCHEMA_VERSION as 1,
    engineVersion: TEMPLATE_ENGINE_VERSION,
    exportedAt: opts.exportedAt ?? new Date().toISOString(),
    metadata: {
      id: libraryItem.id,
      name: libraryItem.name,
      description: libraryItem.description,
      category: libraryItem.category,
      subcategory: libraryItem.subcategory,
      tags: [...libraryItem.tags],
      version: config.version || libraryItem.version,
      duration: config.defaultDurationSec || libraryItem.duration,
      aspectRatios: [...libraryItem.aspectRatios],
      requiredMedia: manifest.filter((m) => m.required).length,
      templateType: libraryItem.templateType,
      createdAt: libraryItem.createdAt,
      updatedAt: libraryItem.updatedAt,
    },
    config: deepClone(config),
    elementRules: deepClone(elementRules),
    ...(opts.thumbnailDataUrl ? { thumbnailDataUrl: opts.thumbnailDataUrl } : {}),
    fontReferences: Array.from(fontSet),
    effectReferences: Array.from(effectSet),
    requiredAssetManifest: manifest,
    previewDurationSec: opts.previewDurationSec ?? libraryItem.previewDurationSec ?? 6,
  };

  const checksum = computePackageChecksum(JSON.stringify(bodyWithoutChecksum));
  return { ...bodyWithoutChecksum, checksum };
}

/** Validates an imported template package strictly and blocks scripts or corrupted payloads. */
export function validateAndParseTemplatePackage(
  rawJson: string,
): TemplatePackageValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const missingAssets: string[] = [];

  if (!rawJson || typeof rawJson !== "string") {
    return {
      valid: false,
      errors: ["File paket template kosong atau tidak terbaca."],
      warnings,
      missingAssets,
      packageData: null,
    };
  }

  // Block dangerous script/code injection before parsing or storing
  if (FORBIDDEN_SCRIPT_PATTERN.test(rawJson)) {
    return {
      valid: false,
      errors: ["Paket template ditolak karena mengandung pola skrip atau kode tidak tepercaya."],
      warnings,
      missingAssets,
      packageData: null,
    };
  }

  let parsed: Record<string, unknown>;
  try {
    const val = JSON.parse(rawJson);
    if (!val || typeof val !== "object" || Array.isArray(val)) {
      throw new Error("Root bukan objek JSON");
    }
    parsed = val as Record<string, unknown>;
  } catch {
    return {
      valid: false,
      errors: ["Format JSON paket template rusak atau tidak valid."],
      warnings,
      missingAssets,
      packageData: null,
    };
  }

  if (parsed.format !== TEMPLATE_PACKAGE_FORMAT) {
    errors.push(`Format file tidak dikenali (diharapkan "${TEMPLATE_PACKAGE_FORMAT}").`);
  }
  if (typeof parsed.schemaVersion !== "number" || parsed.schemaVersion > TEMPLATE_PACKAGE_SCHEMA_VERSION) {
    errors.push(`Versi schema (${String(parsed.schemaVersion)}) tidak kompatibel dengan versi aplikasi ini.`);
  }
  if (!parsed.metadata || typeof parsed.metadata !== "object") {
    errors.push("Metadata paket template tidak ditemukan.");
  }
  if (!parsed.config || typeof parsed.config !== "object") {
    errors.push("Konfigurasi timeline template tidak ditemukan.");
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings, missingAssets, packageData: null };
  }

  const pkg = parsed as unknown as TemplateExportPackage;
  // Verify integrity checksum when present
  if (typeof pkg.checksum === "string" && pkg.checksum.startsWith("fnv1a_")) {
    const { checksum: provided, ...rest } = pkg;
    const expected = computePackageChecksum(JSON.stringify(rest));
    if (provided !== expected) {
      warnings.push("Checksum paket berbeda dari aslinya (file mungkin telah diubah secara manual).");
    }
  } else {
    warnings.push("Paket tidak menyertakan checksum integritas.");
  }

  // Check required media asset manifest
  if (Array.isArray(pkg.requiredAssetManifest)) {
    for (const entry of pkg.requiredAssetManifest) {
      if (entry.required) {
        missingAssets.push(`${entry.label} (${entry.kind})`);
      }
    }
    if (missingAssets.length > 0) {
      warnings.push(
        `${missingAssets.length} slot media wajib perlu diisi ulang pengguna setelah impor.`,
      );
    }
  }

  // Validate thumbnail safety (allow only safe image data URLs or local paths)
  if (pkg.thumbnailDataUrl) {
    const okThumb =
      pkg.thumbnailDataUrl.startsWith("data:image/jpeg;base64,") ||
      pkg.thumbnailDataUrl.startsWith("data:image/png;base64,") ||
      pkg.thumbnailDataUrl.startsWith("data:image/webp;base64,") ||
      pkg.thumbnailDataUrl.startsWith("/");
    if (!okThumb) {
      warnings.push("Thumbnail pada paket diabaikan karena sumber tidak didukung.");
      pkg.thumbnailDataUrl = undefined;
    }
  }

  const migratedConfig = migrateTemplateConfig(pkg.config);
  const rules = Array.isArray(pkg.elementRules) && pkg.elementRules.length > 0
    ? pkg.elementRules
    : buildDefaultElementRules(migratedConfig);

  if (migratedConfig.tracks.length === 0) {
    errors.push("Konfigurasi template tidak memiliki track.");
    return { valid: false, errors, warnings, missingAssets, packageData: null };
  }

  return {
    valid: true,
    errors,
    warnings,
    missingAssets,
    packageData: {
      ...pkg,
      config: migratedConfig,
      elementRules: rules,
    },
  };
}

/** Converts a validated TemplateExportPackage into a fresh independent user template record. */
export function instantiateImportedPackage(
  pkg: TemplateExportPackage,
  nowIso = new Date().toISOString(),
  newId = `user_tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
): { libraryItem: LibraryTemplate; record: CreatorTemplateRecord } {
  const catMeta = getCategoryMeta(pkg.metadata.category);
  const config = deepClone(pkg.config);
  config.id = newId;
  config.sourceLibraryTemplateId = newId;
  const rules = deepClone(pkg.elementRules);
  const record = upsertCreatorRecord(undefined, config, rules, {
    thumbnail: pkg.thumbnailDataUrl,
    previewDurationSec: pkg.previewDurationSec ?? 6,
    versionNote: `Diimpor dari paket v${pkg.metadata.version}`,
    nowIso,
  });

  const aspectRatios = (pkg.metadata.aspectRatios?.length
    ? pkg.metadata.aspectRatios
    : [config.defaultAspectRatio === "21:9" ? "16:9" : config.defaultAspectRatio]) as LibraryAspectRatio[];

  const libraryItem: LibraryTemplate = {
    id: newId,
    name: pkg.metadata.name || "Template Impor",
    category: (pkg.metadata.category || "social_content") as TemplateCategoryId,
    subcategory: pkg.metadata.subcategory || catMeta.subcategories[0] || "Umum",
    description: pkg.metadata.description || "Template impor dari paket .tytemplate.json.",
    thumbnail: pkg.thumbnailDataUrl ?? "",
    previewAsset: null,
    tags: Array.isArray(pkg.metadata.tags) ? pkg.metadata.tags : [],
    duration: Math.max(1, Math.round(config.defaultDurationSec)),
    aspectRatios,
    requiredMedia: config.requiredMedia.length,
    templateType: pkg.metadata.templateType || "video",
    version: record.version,
    createdAt: nowIso,
    updatedAt: nowIso,
    isFavorite: false,
    usageCount: 0,
    accentColor: catMeta.accentColor,
    previewGradient: [
      config.canvasBg?.gradientColorA ?? "#18181b",
      config.canvasBg?.gradientColorB ?? "#27272a",
    ],
    isUserCreated: true,
    hasCreatorConfig: true,
    previewDurationSec: record.previewDurationSec,
  };

  return { libraryItem, record };
}

// ============================================================
// PERSISTENCE, BACKUP RECOVERY & STORAGE QUOTA MANAGEMENT
// ============================================================

export function loadCreatorStore(): TemplateCreatorStoreState {
  if (typeof window === "undefined" || !window.localStorage) {
    return { version: 1, records: {} };
  }
  try {
    const raw = window.localStorage.getItem(TEMPLATE_CREATOR_CONFIGS_KEY);
    if (!raw) return { version: 1, records: {} };
    const parsed = JSON.parse(raw) as Partial<TemplateCreatorStoreState>;
    if (!parsed || typeof parsed.records !== "object" || !parsed.records) {
      return { version: 1, records: {} };
    }
    return { version: 1, records: parsed.records };
  } catch {
    return { version: 1, records: {} };
  }
}

export function loadCreatorTemplateRecord(templateId: string): CreatorTemplateRecord | null {
  const store = loadCreatorStore();
  return store.records[templateId] ?? null;
}

export function saveCreatorTemplateRecord(
  record: CreatorTemplateRecord,
): { ok: boolean; error: string | null } {
  if (typeof window === "undefined" || !window.localStorage) {
    return { ok: true, error: null };
  }
  try {
    const prevCfgRaw = window.localStorage.getItem(TEMPLATE_CREATOR_CONFIGS_KEY);
    if (prevCfgRaw) {
      try {
        window.localStorage.setItem(TEMPLATE_CREATOR_BACKUP_KEY, prevCfgRaw);
      } catch {
        // Ignore backup quota errors gracefully
      }
    }
    const store = loadCreatorStore();
    store.records[record.templateId] = record;
    const serialized = JSON.stringify(store);
    // Keep a safety backup of the library before overwriting
    const prevLib = window.localStorage.getItem(TEMPLATE_LIBRARY_STORAGE_KEY);
    if (prevLib) {
      try {
        window.localStorage.setItem(TEMPLATE_LIBRARY_BACKUP_KEY, prevLib);
      } catch {
        // Ignore backup quota errors gracefully
      }
    }
    window.localStorage.setItem(TEMPLATE_CREATOR_CONFIGS_KEY, serialized);
    return { ok: true, error: null };
  } catch {
    return {
      ok: false,
      error:
        "Penyimpanan lokal browser penuh. Hapus riwayat versi atau thumbnail besar lalu coba lagi.",
    };
  }
}

export function deleteCreatorTemplateRecord(templateId: string): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const prevCfgRaw = window.localStorage.getItem(TEMPLATE_CREATOR_CONFIGS_KEY);
    if (prevCfgRaw) {
      try {
        window.localStorage.setItem(TEMPLATE_CREATOR_BACKUP_KEY, prevCfgRaw);
      } catch {
        // Ignore backup quota errors gracefully
      }
    }
    const store = loadCreatorStore();
    delete store.records[templateId];
    window.localStorage.setItem(TEMPLATE_CREATOR_CONFIGS_KEY, JSON.stringify(store));
  } catch {
    // No-op on storage error
  }
}

export function saveTemplateLibraryBackup(state: TemplateLibraryPersistedState): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    window.localStorage.setItem(TEMPLATE_LIBRARY_BACKUP_KEY, JSON.stringify(state));
  } catch {
    // Ignore backup quota errors
  }
}

export function recoverTemplateLibraryBackup(): TemplateLibraryPersistedState | null {
  if (typeof window === "undefined" || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(TEMPLATE_LIBRARY_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TemplateLibraryPersistedState;
    if (!parsed || !Array.isArray(parsed.userTemplates)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function recoverCreatorStoreBackup(): { ok: boolean; count: number } {
  if (typeof window === "undefined" || !window.localStorage) {
    return { ok: false, count: 0 };
  }
  try {
    const raw = window.localStorage.getItem(TEMPLATE_CREATOR_BACKUP_KEY);
    if (!raw) return { ok: false, count: 0 };
    const parsed = JSON.parse(raw) as Partial<TemplateCreatorStoreState>;
    if (!parsed || typeof parsed.records !== "object" || !parsed.records) {
      return { ok: false, count: 0 };
    }
    window.localStorage.setItem(TEMPLATE_CREATOR_CONFIGS_KEY, raw);
    return { ok: true, count: Object.keys(parsed.records).length };
  } catch {
    return { ok: false, count: 0 };
  }
}

export function getTemplateStorageUsageReport(): TemplateStorageUsageReport {
  if (typeof window === "undefined" || !window.localStorage) {
    return {
      templateCount: 0,
      versionSnapshotCount: 0,
      libraryBytes: 0,
      creatorConfigBytes: 0,
      backupBytes: 0,
      totalBytes: 0,
      estimatedQuotaBytes: 5 * 1024 * 1024,
      usagePercent: 0,
      hasBackup: false,
    };
  }
  const libRaw = window.localStorage.getItem(TEMPLATE_LIBRARY_STORAGE_KEY) ?? "";
  const cfgRaw = window.localStorage.getItem(TEMPLATE_CREATOR_CONFIGS_KEY) ?? "";
  const bakRaw = window.localStorage.getItem(TEMPLATE_LIBRARY_BACKUP_KEY) ?? "";
  const cfgBakRaw = window.localStorage.getItem(TEMPLATE_CREATOR_BACKUP_KEY) ?? "";
  const store = loadCreatorStore();
  const records = Object.values(store.records);
  const versionSnapshotCount = records.reduce((sum, r) => sum + (r.versions?.length ?? 0), 0);

  const libraryBytes = safeUtf8Bytes(libRaw);
  const creatorConfigBytes = safeUtf8Bytes(cfgRaw);
  const backupBytes = safeUtf8Bytes(bakRaw) + safeUtf8Bytes(cfgBakRaw);
  const totalBytes = libraryBytes + creatorConfigBytes + backupBytes;
  const estimatedQuotaBytes = 5 * 1024 * 1024;
  return {
    templateCount: records.length,
    versionSnapshotCount,
    libraryBytes,
    creatorConfigBytes,
    backupBytes,
    totalBytes,
    estimatedQuotaBytes,
    usagePercent: Math.min(100, Number(((totalBytes / estimatedQuotaBytes) * 100).toFixed(1))),
    hasBackup: bakRaw.length > 0 || cfgBakRaw.length > 0,
  };
}

export function mapEditorAspectToLibraryAspect(aspect: EditorAspectRatio): LibraryAspectRatio {
  if (aspect === "9:16" || aspect === "1:1" || aspect === "4:5" || aspect === "16:9") {
    return aspect;
  }
  return "16:9";
}
