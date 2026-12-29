import type { StudioRouteId } from "./studioRoutes";

export type ProjectLifecycleStatus = "active" | "archived";
export type ProjectKindLabel = "visualizer" | "emotional" | "integrated";

export interface ProjectMetaExtension {
  projectId: string;
  status: ProjectLifecycleStatus;
  projectType: ProjectKindLabel;
  lastWorkspace: StudioRouteId;
  thumbnailDataUrl?: string | null;
  archivedAt?: number | null;
  updatedAt: number;
}

export type ExportHistoryStatus = "completed" | "failed" | "cancelled";

export interface ExportHistoryRecord {
  id: string;
  projectName: string;
  packageRootName: string;
  zipFilename: string;
  exportedAt: number;
  fileCount: number;
  sizeBytes: number;
  status: ExportHistoryStatus;
  verifiedCrc: boolean;
  hasStoredBlob: boolean;
  storedBlobKey?: string | null;
  errorMessage?: string | null;
  categoriesIncluded: string[];
}

const PHASE3_DB_NAME = "ty-music-studio-phase3-db";
const PHASE3_DB_VERSION = 1;
const STORE_EXPORT_HISTORY = "exportHistory";
const STORE_EXPORT_BLOBS = "exportBlobs";
const STORE_PROJECT_META = "projectMeta";

export const MAX_STORED_EXPORT_ZIP_BYTES = 60 * 1024 * 1024; // 60 MB cap to protect browser quota
export const MAX_EXPORT_HISTORY_ITEMS = 30;

let dbPromise: Promise<IDBDatabase> | null = null;

function isIndexedDbAvailable(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
  } catch {
    return false;
  }
}

function openPhase3Db(): Promise<IDBDatabase> {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new Error("IndexedDB tidak tersedia di browser ini."));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = window.indexedDB.open(PHASE3_DB_NAME, PHASE3_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_EXPORT_HISTORY)) {
        db.createObjectStore(STORE_EXPORT_HISTORY, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_EXPORT_BLOBS)) {
        db.createObjectStore(STORE_EXPORT_BLOBS, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORE_PROJECT_META)) {
        db.createObjectStore(STORE_PROJECT_META, { keyPath: "projectId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error("Gagal membuka penyimpanan riwayat ekspor."));
    };
  });

  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Operasi IndexedDB gagal."));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Transaksi IndexedDB gagal."));
    tx.onabort = () => reject(tx.error ?? new Error("Transaksi IndexedDB dibatalkan."));
  });
}

export async function listExportHistory(): Promise<ExportHistoryRecord[]> {
  if (!isIndexedDbAvailable()) return [];
  try {
    const db = await openPhase3Db();
    const tx = db.transaction(STORE_EXPORT_HISTORY, "readonly");
    const rows = (await reqToPromise(
      tx.objectStore(STORE_EXPORT_HISTORY).getAll(),
    )) as ExportHistoryRecord[];
    return (rows ?? []).sort((a, b) => b.exportedAt - a.exportedAt);
  } catch {
    return [];
  }
}

export async function recordExportHistory(params: {
  projectName: string;
  packageRootName: string;
  zipFilename: string;
  fileCount: number;
  sizeBytes: number;
  status: ExportHistoryStatus;
  verifiedCrc: boolean;
  zipBlob?: Blob | null;
  errorMessage?: string | null;
  categoriesIncluded?: string[];
}): Promise<ExportHistoryRecord> {
  const now = Date.now();
  const id = `exp-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let hasStoredBlob = false;
  let storedBlobKey: string | null = null;

  if (
    params.status === "completed" &&
    params.zipBlob &&
    params.zipBlob.size > 0 &&
    params.zipBlob.size <= MAX_STORED_EXPORT_ZIP_BYTES &&
    isIndexedDbAvailable()
  ) {
    try {
      const db = await openPhase3Db();
      storedBlobKey = `blob-${id}`;
      const blobTx = db.transaction(STORE_EXPORT_BLOBS, "readwrite");
      blobTx.objectStore(STORE_EXPORT_BLOBS).put({
        key: storedBlobKey,
        blob: params.zipBlob,
        filename: params.zipFilename,
        savedAt: now,
      });
      await txDone(blobTx);
      hasStoredBlob = true;
    } catch {
      storedBlobKey = null;
      hasStoredBlob = false;
    }
  }

  const record: ExportHistoryRecord = {
    id,
    projectName: params.projectName || "Proyek Tanpa Judul",
    packageRootName: params.packageRootName,
    zipFilename: params.zipFilename,
    exportedAt: now,
    fileCount: params.fileCount,
    sizeBytes: params.sizeBytes,
    status: params.status,
    verifiedCrc: params.verifiedCrc,
    hasStoredBlob,
    storedBlobKey,
    errorMessage: params.errorMessage ?? null,
    categoriesIncluded: params.categoriesIncluded ?? [],
  };

  if (isIndexedDbAvailable()) {
    try {
      const db = await openPhase3Db();
      const tx = db.transaction([STORE_EXPORT_HISTORY, STORE_EXPORT_BLOBS], "readwrite");
      const histStore = tx.objectStore(STORE_EXPORT_HISTORY);
      const blobStore = tx.objectStore(STORE_EXPORT_BLOBS);
      histStore.put(record);
      const allReq = histStore.getAll();
      allReq.onsuccess = () => {
        const sorted = ((allReq.result as ExportHistoryRecord[]) ?? []).sort(
          (a, b) => b.exportedAt - a.exportedAt,
        );
        if (sorted.length > MAX_EXPORT_HISTORY_ITEMS) {
          for (const old of sorted.slice(MAX_EXPORT_HISTORY_ITEMS)) {
            histStore.delete(old.id);
            if (old.storedBlobKey) blobStore.delete(old.storedBlobKey);
          }
        }
      };
      await txDone(tx);
    } catch {
      // Non-fatal history write error
    }
  }

  return record;
}

export async function loadExportHistoryBlob(storedBlobKey: string): Promise<Blob | null> {
  if (!storedBlobKey || !isIndexedDbAvailable()) return null;
  try {
    const db = await openPhase3Db();
    const tx = db.transaction(STORE_EXPORT_BLOBS, "readonly");
    const rec = (await reqToPromise(
      tx.objectStore(STORE_EXPORT_BLOBS).get(storedBlobKey),
    )) as { key: string; blob: Blob } | undefined;
    return rec?.blob ?? null;
  } catch {
    return null;
  }
}

export async function deleteExportHistoryItem(id: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openPhase3Db();
    const tx = db.transaction([STORE_EXPORT_HISTORY, STORE_EXPORT_BLOBS], "readwrite");
    const histStore = tx.objectStore(STORE_EXPORT_HISTORY);
    const getReq = histStore.get(id);
    getReq.onsuccess = () => {
      const item = getReq.result as ExportHistoryRecord | undefined;
      if (item?.storedBlobKey) {
        tx.objectStore(STORE_EXPORT_BLOBS).delete(item.storedBlobKey);
      }
      histStore.delete(id);
    };
    await txDone(tx);
  } catch {
    // Non-fatal
  }
}

export async function listProjectMetaExtensions(): Promise<Record<string, ProjectMetaExtension>> {
  if (!isIndexedDbAvailable()) return {};
  try {
    const db = await openPhase3Db();
    const tx = db.transaction(STORE_PROJECT_META, "readonly");
    const rows = (await reqToPromise(
      tx.objectStore(STORE_PROJECT_META).getAll(),
    )) as ProjectMetaExtension[];
    const map: Record<string, ProjectMetaExtension> = {};
    for (const r of rows ?? []) {
      map[r.projectId] = r;
    }
    return map;
  } catch {
    return {};
  }
}

export async function saveProjectMetaExtension(
  ext: ProjectMetaExtension,
): Promise<ProjectMetaExtension> {
  const stamped: ProjectMetaExtension = { ...ext, updatedAt: Date.now() };
  if (!isIndexedDbAvailable()) return stamped;
  try {
    const db = await openPhase3Db();
    const tx = db.transaction(STORE_PROJECT_META, "readwrite");
    tx.objectStore(STORE_PROJECT_META).put(stamped);
    await txDone(tx);
  } catch {
    // Non-fatal
  }
  return stamped;
}

export async function deleteProjectMetaExtension(projectId: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openPhase3Db();
    const tx = db.transaction(STORE_PROJECT_META, "readwrite");
    tx.objectStore(STORE_PROJECT_META).delete(projectId);
    await txDone(tx);
  } catch {
    // Non-fatal
  }
}
