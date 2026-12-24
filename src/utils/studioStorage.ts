import type { StudioState } from "../types/studio";

export type MediaSlotKey = "audio" | "bgImage" | "bgVideo" | "logo" | "openingSound";

export interface StoredMediaMeta {
  name: string;
  type: string;
  size: number;
  updatedAt: number;
}

export interface StoredMediaRecord extends StoredMediaMeta {
  blob: Blob;
}

export interface ActiveSessionSnapshot {
  id: "current";
  updatedAt: number;
  state: StudioState;
  audioName: string | null;
  bgImageName: string | null;
  bgVideoName: string | null;
  logoName: string | null;
  mediaKeys: {
    audio: boolean;
    bgImage: boolean;
    bgVideo: boolean;
    logo: boolean;
  };
}

export interface SavedLibraryProject {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  state: StudioState;
  audioName: string | null;
  bgImageName: string | null;
  bgVideoName: string | null;
  logoName: string | null;
  totalBytes: number;
  hasAudio: boolean;
  hasBgImage: boolean;
  hasBgVideo: boolean;
  hasLogo: boolean;
}

interface StoredProjectRecord extends SavedLibraryProject {
  media: Partial<Record<MediaSlotKey, StoredMediaRecord>>;
}

const DB_NAME = "ty-visualizer-studio-db";
const DB_VERSION = 1;
const STORE_SESSION = "session";
const STORE_PROJECTS = "projects";
const SESSION_KEY = "current";

const mediaKey = (slot: MediaSlotKey) => `media:${slot}`;

let dbPromise: Promise<IDBDatabase> | null = null;

function isIndexedDbAvailable(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
  } catch {
    return false;
  }
}

function openDb(): Promise<IDBDatabase> {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new Error("IndexedDB tidak tersedia di browser ini."));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SESSION)) {
        db.createObjectStore(STORE_SESSION);
      }
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error("Gagal membuka penyimpanan browser."));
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

export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export async function saveMediaBlob(slot: MediaSlotKey, file: File | Blob, name?: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openDb();
  const tx = db.transaction(STORE_SESSION, "readwrite");
  const record: StoredMediaRecord = {
    blob: file,
    name: name ?? (file instanceof File ? file.name : slot),
    type: file.type || "application/octet-stream",
    size: file.size,
    updatedAt: Date.now(),
  };
  tx.objectStore(STORE_SESSION).put(record, mediaKey(slot));
  await txDone(tx);
}

export async function loadMediaBlob(slot: MediaSlotKey): Promise<File | null> {
  if (!isIndexedDbAvailable()) return null;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_SESSION, "readonly");
    const rec = (await reqToPromise(
      tx.objectStore(STORE_SESSION).get(mediaKey(slot)),
    )) as StoredMediaRecord | undefined;
    if (!rec || !rec.blob) return null;
    if (rec.blob instanceof File && rec.blob.name === rec.name) return rec.blob;
    return new File([rec.blob], rec.name || slot, {
      type: rec.type || rec.blob.type || "application/octet-stream",
      lastModified: rec.updatedAt || Date.now(),
    });
  } catch {
    return null;
  }
}

export async function deleteMediaBlob(slot: MediaSlotKey): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_SESSION, "readwrite");
    tx.objectStore(STORE_SESSION).delete(mediaKey(slot));
    await txDone(tx);
  } catch {
    // Ignore storage cleanup error
  }
}

export async function saveProjectSnapshot(snapshot: Omit<ActiveSessionSnapshot, "id" | "updatedAt">): Promise<number> {
  const updatedAt = Date.now();
  if (!isIndexedDbAvailable()) return updatedAt;
  const db = await openDb();
  const tx = db.transaction(STORE_SESSION, "readwrite");
  const payload: ActiveSessionSnapshot = {
    ...snapshot,
    id: SESSION_KEY,
    updatedAt,
  };
  tx.objectStore(STORE_SESSION).put(payload, SESSION_KEY);
  await txDone(tx);
  return updatedAt;
}

export async function loadProjectSnapshot(): Promise<ActiveSessionSnapshot | null> {
  if (!isIndexedDbAvailable()) return null;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_SESSION, "readonly");
    const snap = (await reqToPromise(
      tx.objectStore(STORE_SESSION).get(SESSION_KEY),
    )) as ActiveSessionSnapshot | undefined;
    return snap ?? null;
  } catch {
    return null;
  }
}

export async function saveNamedLibraryProject(params: {
  id?: string;
  name: string;
  state: StudioState;
  files: Partial<Record<MediaSlotKey, File | null>>;
}): Promise<SavedLibraryProject> {
  const db = await openDb();
  const now = Date.now();
  const id = params.id ?? `proj-${now}-${Math.random().toString(36).slice(2, 7)}`;

  const media: Partial<Record<MediaSlotKey, StoredMediaRecord>> = {};
  let totalBytes = 0;

  for (const slot of ["audio", "bgImage", "bgVideo", "logo"] as MediaSlotKey[]) {
    const f = params.files[slot];
    if (f) {
      totalBytes += f.size;
      media[slot] = {
        blob: f,
        name: f.name,
        type: f.type || "application/octet-stream",
        size: f.size,
        updatedAt: now,
      };
    }
  }

  const stateBytes = new Blob([JSON.stringify(params.state)]).size;
  totalBytes += stateBytes;

  const summary: SavedLibraryProject = {
    id,
    name: params.name.trim() || "Proyek Tanpa Judul",
    createdAt: now,
    updatedAt: now,
    state: params.state,
    audioName: params.files.audio?.name ?? null,
    bgImageName: params.files.bgImage?.name ?? null,
    bgVideoName: params.files.bgVideo?.name ?? null,
    logoName: params.files.logo?.name ?? null,
    totalBytes,
    hasAudio: Boolean(params.files.audio),
    hasBgImage: Boolean(params.files.bgImage),
    hasBgVideo: Boolean(params.files.bgVideo),
    hasLogo: Boolean(params.files.logo),
  };

  const record: StoredProjectRecord = { ...summary, media };
  const tx = db.transaction(STORE_PROJECTS, "readwrite");
  tx.objectStore(STORE_PROJECTS).put(record);
  await txDone(tx);
  return summary;
}

export async function listNamedLibraryProjects(): Promise<SavedLibraryProject[]> {
  if (!isIndexedDbAvailable()) return [];
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_PROJECTS, "readonly");
    const rows = (await reqToPromise(
      tx.objectStore(STORE_PROJECTS).getAll(),
    )) as StoredProjectRecord[];
    return (rows ?? [])
      .map(({ media: _media, ...summary }) => summary)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function loadNamedLibraryProject(id: string): Promise<{
  summary: SavedLibraryProject;
  files: Partial<Record<MediaSlotKey, File | null>>;
} | null> {
  if (!isIndexedDbAvailable()) return null;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_PROJECTS, "readonly");
    const rec = (await reqToPromise(
      tx.objectStore(STORE_PROJECTS).get(id),
    )) as StoredProjectRecord | undefined;
    if (!rec) return null;

    const { media, ...summary } = rec;
    const files: Partial<Record<MediaSlotKey, File | null>> = {};
    for (const slot of ["audio", "bgImage", "bgVideo", "logo"] as MediaSlotKey[]) {
      const m = media?.[slot];
      if (m?.blob) {
        files[slot] =
          m.blob instanceof File && m.blob.name === m.name
            ? m.blob
            : new File([m.blob], m.name || slot, {
                type: m.type || m.blob.type || "application/octet-stream",
                lastModified: m.updatedAt || Date.now(),
              });
      } else {
        files[slot] = null;
      }
    }
    return { summary, files };
  } catch {
    return null;
  }
}

export async function deleteNamedLibraryProject(id: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openDb();
  const tx = db.transaction(STORE_PROJECTS, "readwrite");
  tx.objectStore(STORE_PROJECTS).delete(id);
  await txDone(tx);
}

export async function clearAllStudioStorage(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openDb();
  const tx = db.transaction([STORE_SESSION, STORE_PROJECTS], "readwrite");
  tx.objectStore(STORE_SESSION).clear();
  tx.objectStore(STORE_PROJECTS).clear();
  await txDone(tx);
}
