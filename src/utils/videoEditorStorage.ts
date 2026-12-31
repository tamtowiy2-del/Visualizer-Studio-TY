import type {
  EditorExportHistoryEntry,
  EditorProjectSummary,
  EditorProjectVersion,
  VideoEditorProject,
} from "../types/videoEditor";
import { getProjectDuration } from "./videoEditorEngine";
import { buildStoreZipBlob, type ZipEntryInput } from "./zipBuilder";

const DB_NAME = "ty-video-editor-db";
const DB_VERSION = 2;
const STORE_PROJECTS = "projects";
const STORE_BLOBS = "media_blobs";
const STORE_INDEX = "projects_index";
const STORE_VERSIONS = "project_versions";
const STORE_AUTOSAVE = "autosave_recovery";
const STORE_EXPORT_HISTORY = "export_history";

const ACTIVE_PROJECT_KEY = "active_project";
const AUTOSAVE_KEY = "latest_autosave";
const MAX_VERSIONS_PER_PROJECT = 12;
const MAX_EXPORT_HISTORY = 40;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB tidak tersedia"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS);
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
      if (!db.objectStoreNames.contains(STORE_INDEX)) {
        db.createObjectStore(STORE_INDEX);
      }
      if (!db.objectStoreNames.contains(STORE_VERSIONS)) {
        db.createObjectStore(STORE_VERSIONS);
      }
      if (!db.objectStoreNames.contains(STORE_AUTOSAVE)) {
        db.createObjectStore(STORE_AUTOSAVE);
      }
      if (!db.objectStoreNames.contains(STORE_EXPORT_HISTORY)) {
        db.createObjectStore(STORE_EXPORT_HISTORY);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Gagal membuka IndexedDB Video Editor"));
  });
}

function summarizeProject(p: VideoEditorProject): EditorProjectSummary {
  return {
    id: p.id,
    name: p.name,
    aspectRatio: p.aspectRatio,
    canvasWidth: p.canvasWidth,
    canvasHeight: p.canvasHeight,
    fps: p.fps,
    clipCount: p.clips.length,
    assetCount: p.assets.length,
    durationSec: getProjectDuration(p),
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export async function saveEditorProjectToDb(project: VideoEditorProject): Promise<void> {
  const db = await openDb();
  const stamped: VideoEditorProject = { ...project, updatedAt: Date.now() };
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_PROJECTS, STORE_INDEX], "readwrite");
      tx.objectStore(STORE_PROJECTS).put(stamped, ACTIVE_PROJECT_KEY);
      tx.objectStore(STORE_INDEX).put(stamped, stamped.id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Gagal menyimpan proyek Video Editor"));
    });
  } finally {
    db.close();
  }
}

export async function loadEditorProjectFromDb(): Promise<VideoEditorProject | null> {
  const db = await openDb();
  try {
    return await new Promise<VideoEditorProject | null>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, "readonly");
      const req = tx.objectStore(STORE_PROJECTS).get(ACTIVE_PROJECT_KEY);
      req.onsuccess = () => resolve((req.result as VideoEditorProject | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error("Gagal memuat proyek Video Editor"));
    });
  } finally {
    db.close();
  }
}

export async function listEditorProjects(): Promise<EditorProjectSummary[]> {
  const db = await openDb();
  try {
    return await new Promise<EditorProjectSummary[]>((resolve, reject) => {
      const tx = db.transaction(STORE_INDEX, "readonly");
      const req = tx.objectStore(STORE_INDEX).getAll();
      req.onsuccess = () => {
        const all = (req.result as VideoEditorProject[] | undefined) ?? [];
        resolve(
          all
            .filter((p) => p && typeof p.id === "string" && Array.isArray(p.tracks))
            .map(summarizeProject)
            .sort((a, b) => b.updatedAt - a.updatedAt),
        );
      };
      req.onerror = () => reject(req.error ?? new Error("Gagal membaca daftar proyek"));
    });
  } finally {
    db.close();
  }
}

export async function loadEditorProjectById(id: string): Promise<VideoEditorProject | null> {
  const db = await openDb();
  try {
    return await new Promise<VideoEditorProject | null>((resolve, reject) => {
      const tx = db.transaction(STORE_INDEX, "readonly");
      const req = tx.objectStore(STORE_INDEX).get(id);
      req.onsuccess = () => resolve((req.result as VideoEditorProject | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error("Gagal memuat proyek"));
    });
  } finally {
    db.close();
  }
}

export async function deleteEditorProjectById(id: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_INDEX, STORE_VERSIONS], "readwrite");
      tx.objectStore(STORE_INDEX).delete(id);
      tx.objectStore(STORE_VERSIONS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Gagal menghapus proyek"));
    });
  } finally {
    db.close();
  }
}

// === Version History ===
export async function saveProjectVersion(
  project: VideoEditorProject,
  label = "Checkpoint Manual",
): Promise<EditorProjectVersion[]> {
  const db = await openDb();
  try {
    const existing = await new Promise<EditorProjectVersion[]>((resolve) => {
      const tx = db.transaction(STORE_VERSIONS, "readonly");
      const req = tx.objectStore(STORE_VERSIONS).get(project.id);
      req.onsuccess = () => resolve((req.result as EditorProjectVersion[] | undefined) ?? []);
      req.onerror = () => resolve([]);
    });
    const entry: EditorProjectVersion = {
      id: `ver_${Date.now().toString(36)}`,
      projectId: project.id,
      label,
      savedAt: Date.now(),
      clipCount: project.clips.length,
      assetCount: project.assets.length,
      snapshot: JSON.parse(JSON.stringify(project)) as VideoEditorProject,
    };
    const next = [entry, ...existing].slice(0, MAX_VERSIONS_PER_PROJECT);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_VERSIONS, "readwrite");
      tx.objectStore(STORE_VERSIONS).put(next, project.id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Gagal menyimpan riwayat versi"));
    });
    return next;
  } finally {
    db.close();
  }
}

export async function listProjectVersions(projectId: string): Promise<EditorProjectVersion[]> {
  const db = await openDb();
  try {
    return await new Promise<EditorProjectVersion[]>((resolve) => {
      const tx = db.transaction(STORE_VERSIONS, "readonly");
      const req = tx.objectStore(STORE_VERSIONS).get(projectId);
      req.onsuccess = () => resolve((req.result as EditorProjectVersion[] | undefined) ?? []);
      req.onerror = () => resolve([]);
    });
  } finally {
    db.close();
  }
}

// === Auto-Save & Crash Recovery ===
export async function saveAutoSaveSnapshot(project: VideoEditorProject): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_AUTOSAVE, "readwrite");
      tx.objectStore(STORE_AUTOSAVE).put(
        { project: { ...project, updatedAt: Date.now() }, savedAt: Date.now() },
        AUTOSAVE_KEY,
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadAutoSaveSnapshot(): Promise<{
  project: VideoEditorProject;
  savedAt: number;
} | null> {
  const db = await openDb();
  try {
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_AUTOSAVE, "readonly");
      const req = tx.objectStore(STORE_AUTOSAVE).get(AUTOSAVE_KEY);
      req.onsuccess = () =>
        resolve((req.result as { project: VideoEditorProject; savedAt: number } | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } finally {
    db.close();
  }
}

export async function clearAutoSaveSnapshot(): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_AUTOSAVE, "readwrite");
      tx.objectStore(STORE_AUTOSAVE).delete(AUTOSAVE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } finally {
    db.close();
  }
}

// === Export History ===
export async function appendExportHistory(
  entry: EditorExportHistoryEntry,
): Promise<EditorExportHistoryEntry[]> {
  const db = await openDb();
  try {
    const existing = await new Promise<EditorExportHistoryEntry[]>((resolve) => {
      const tx = db.transaction(STORE_EXPORT_HISTORY, "readonly");
      const req = tx.objectStore(STORE_EXPORT_HISTORY).get("history");
      req.onsuccess = () => resolve((req.result as EditorExportHistoryEntry[] | undefined) ?? []);
      req.onerror = () => resolve([]);
    });
    const next = [entry, ...existing].slice(0, MAX_EXPORT_HISTORY);
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_EXPORT_HISTORY, "readwrite");
      tx.objectStore(STORE_EXPORT_HISTORY).put(next, "history");
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    return next;
  } finally {
    db.close();
  }
}

export async function loadExportHistory(): Promise<EditorExportHistoryEntry[]> {
  const db = await openDb();
  try {
    return await new Promise<EditorExportHistoryEntry[]>((resolve) => {
      const tx = db.transaction(STORE_EXPORT_HISTORY, "readonly");
      const req = tx.objectStore(STORE_EXPORT_HISTORY).get("history");
      req.onsuccess = () => resolve((req.result as EditorExportHistoryEntry[] | undefined) ?? []);
      req.onerror = () => resolve([]);
    });
  } finally {
    db.close();
  }
}

// === Media Blobs ===
export async function saveEditorMediaBlob(blobKey: string, blob: Blob, name: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, "readwrite");
      tx.objectStore(STORE_BLOBS).put(
        { blob, name, type: blob.type, savedAt: Date.now() },
        blobKey,
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Gagal menyimpan media Video Editor"));
    });
  } finally {
    db.close();
  }
}

export async function loadEditorMediaBlob(
  blobKey: string,
): Promise<{ blob: Blob; name: string; type: string } | null> {
  const db = await openDb();
  try {
    return await new Promise<{ blob: Blob; name: string; type: string } | null>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, "readonly");
      const req = tx.objectStore(STORE_BLOBS).get(blobKey);
      req.onsuccess = () =>
        resolve((req.result as { blob: Blob; name: string; type: string } | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error("Gagal membaca media Video Editor"));
    });
  } finally {
    db.close();
  }
}

export async function deleteEditorMediaBlob(blobKey: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, "readwrite");
      tx.objectStore(STORE_BLOBS).delete(blobKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Gagal menghapus media Video Editor"));
    });
  } finally {
    db.close();
  }
}

/**
 * Collects project JSON + all stored media blobs into a single portable .zip archive.
 */
export async function collectProjectAssetsZip(project: VideoEditorProject): Promise<{
  blob: Blob;
  fileName: string;
  collectedCount: number;
  missingCount: number;
}> {
  const entries: ZipEntryInput[] = [
    {
      path: "project.json",
      source: exportEditorProjectJson(project),
    },
  ];
  let collectedCount = 0;
  let missingCount = 0;

  for (const asset of project.assets) {
    if (!asset.blobKey) {
      missingCount += 1;
      continue;
    }
    const stored = await loadEditorMediaBlob(asset.blobKey);
    if (!stored?.blob) {
      missingCount += 1;
      continue;
    }
    const safeName = asset.originalName || asset.name || `${asset.id}.bin`;
    entries.push({
      path: `media/${safeName}`,
      source: stored.blob,
    });
    collectedCount += 1;
  }

  const safeSlug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "proyek";
  return {
    blob: await buildStoreZipBlob(entries),
    fileName: `${safeSlug}-collected-assets.zip`,
    collectedCount,
    missingCount,
  };
}

export function exportEditorProjectJson(project: VideoEditorProject): string {
  return JSON.stringify(
    {
      ...project,
      updatedAt: Date.now(),
    },
    null,
    2,
  );
}

/**
 * Preserves 100% of Phase 1, Phase 2, Phase 3, and Phase 4 project data when restoring JSON.
 */
export function parseEditorProjectJson(raw: string): VideoEditorProject | null {
  try {
    const parsed = JSON.parse(raw) as Partial<VideoEditorProject>;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.tracks) || !Array.isArray(parsed.clips)) {
      return null;
    }
    const validAspect =
      parsed.aspectRatio === "9:16" ||
      parsed.aspectRatio === "1:1" ||
      parsed.aspectRatio === "4:5" ||
      parsed.aspectRatio === "21:9" ||
      parsed.aspectRatio === "custom"
        ? parsed.aspectRatio
        : "16:9";
    return {
      version: 1,
      id: typeof parsed.id === "string" ? parsed.id : `ve_${Date.now().toString(36)}`,
      name: typeof parsed.name === "string" ? parsed.name : "Proyek Video Editor",
      createdAt: typeof parsed.createdAt === "number" ? parsed.createdAt : Date.now(),
      updatedAt: Date.now(),
      canvasWidth: Number(parsed.canvasWidth) || 1920,
      canvasHeight: Number(parsed.canvasHeight) || 1080,
      aspectRatio: validAspect,
      fps: Number(parsed.fps) || 30,
      backgroundColor: typeof parsed.backgroundColor === "string" ? parsed.backgroundColor : "#09090b",
      loopPlayback: Boolean(parsed.loopPlayback),
      snapEnabled: parsed.snapEnabled !== false,
      rippleEditEnabled: Boolean(parsed.rippleEditEnabled),
      folders: Array.isArray(parsed.folders) ? parsed.folders : [],
      assets: Array.isArray(parsed.assets)
        ? parsed.assets.map((a) => ({ ...a, missing: true }))
        : [],
      tracks: parsed.tracks,
      clips: parsed.clips,
      markers: Array.isArray(parsed.markers) ? parsed.markers : [],
      savedColorPresets: Array.isArray(parsed.savedColorPresets) ? parsed.savedColorPresets : [],
      canvasBg: parsed.canvasBg,
      canvasDisplay: parsed.canvasDisplay,
      masterProcessing: parsed.masterProcessing,
      masterVolume: typeof parsed.masterVolume === "number" ? parsed.masterVolume : 1,
      exportSettings: parsed.exportSettings,
      formatCompositions: parsed.formatCompositions,
      appliedTemplateMeta: parsed.appliedTemplateMeta,
    };
  } catch {
    return null;
  }
}
