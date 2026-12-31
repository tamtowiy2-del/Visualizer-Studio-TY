import type { TemplateEngineConfig } from "./templateEngine.ts";
import type { LibraryTemplate, TemplateCategoryId } from "./templateLibrary.ts";

/** Per-element access permission controlled by the template creator. */
export type ElementAccessMode = "editable" | "replaceable" | "locked" | "hidden";

export interface TemplateElementRule {
  elementId: string;
  label: string;
  elementKind:
    | "background"
    | "main_video"
    | "secondary_video"
    | "image"
    | "title"
    | "text"
    | "logo"
    | "overlay"
    | "animation"
    | "transition"
    | "color_preset"
    | "music"
    | "audio";
  accessMode: ElementAccessMode;
}

export interface TemplateVersionSnapshot {
  version: string;
  label: string;
  note?: string;
  savedAt: string;
  config: TemplateEngineConfig;
  elementRules: TemplateElementRule[];
  thumbnail?: string;
}

export interface CreatorTemplateRecord {
  templateId: string;
  version: string;
  createdAt: string;
  updatedAt: string;
  config: TemplateEngineConfig;
  elementRules: TemplateElementRule[];
  previewDurationSec: number;
  previewVideoUrl?: string | null;
  thumbnail?: string;
  versions: TemplateVersionSnapshot[];
}

export interface TemplateCreatorStoreState {
  version: number;
  records: Record<string, CreatorTemplateRecord>;
}

export interface TemplateAssetManifestEntry {
  id: string;
  label: string;
  kind: "video" | "image" | "audio";
  required: boolean;
  mimeTypes: string[];
  defaultDurationSec: number;
}

export interface TemplateExportPackage {
  format: "ty-template-package";
  schemaVersion: 1;
  engineVersion: string;
  exportedAt: string;
  checksum: string;
  metadata: {
    id: string;
    name: string;
    description: string;
    category: TemplateCategoryId;
    subcategory: string;
    tags: string[];
    version: string;
    duration: number;
    aspectRatios: LibraryTemplate["aspectRatios"];
    requiredMedia: number;
    templateType: LibraryTemplate["templateType"];
    createdAt: string;
    updatedAt: string;
  };
  config: TemplateEngineConfig;
  elementRules: TemplateElementRule[];
  thumbnailDataUrl?: string;
  fontReferences: string[];
  effectReferences: string[];
  requiredAssetManifest: TemplateAssetManifestEntry[];
  previewDurationSec?: number;
}

export interface TemplatePackageValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  missingAssets: string[];
  packageData: TemplateExportPackage | null;
}

export interface ProjectTemplateCompatibility {
  compatible: boolean;
  clipCount: number;
  trackCount: number;
  assetCount: number;
  missingAssetCount: number;
  audioClipCount: number;
  durationSec: number;
  warnings: string[];
  errors: string[];
}

export interface TemplateStorageUsageReport {
  templateCount: number;
  versionSnapshotCount: number;
  libraryBytes: number;
  creatorConfigBytes: number;
  backupBytes: number;
  totalBytes: number;
  estimatedQuotaBytes: number;
  usagePercent: number;
  hasBackup: boolean;
}
