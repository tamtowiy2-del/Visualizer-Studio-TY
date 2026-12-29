import type { StudioState } from "../types/studio";
import type { BrandingPresetConfig } from "./brandingPresets";
import {
  buildProjectAudioMeta,
  computeAudioAssetId,
  type ProjectAudioMeta,
} from "./projectAudio";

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
  includeAudio?: boolean;
  audioAssetId?: string | null;
  audioMeta?: ProjectAudioMeta | null;
  rawLyricsText?: string;
}

export interface SavedBrandingPreset {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  config: BrandingPresetConfig;
  hasLogo: boolean;
  logoName: string | null;
}

interface StoredBrandingRecord extends SavedBrandingPreset {
  logoMedia?: StoredMediaRecord | null;
}

interface StoredProjectRecord extends SavedLibraryProject {
  media: Partial<Record<MediaSlotKey, StoredMediaRecord>>;
}

interface StoredAudioAssetRecord extends StoredMediaRecord {
  assetId: string;
}

const DB_NAME = "ty-visualizer-studio-db";
const DB_VERSION = 3;
const STORE_SESSION = "session";
const STORE_PROJECTS = "projects";
const STORE_BRANDING = "brandingPresets";
const STORE_AUDIO_ASSETS = "audioAssets";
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
      if (!db.objectStoreNames.contains(STORE_BRANDING)) {
        db.createObjectStore(STORE_BRANDING, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO_ASSETS)) {
        db.createObjectStore(STORE_AUDIO_ASSETS, { keyPath: "assetId" });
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

export async function getBrowserStorageEstimate(): Promise<{
  quotaBytes: number | null;
  usageBytes: number | null;
}> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.estimate) {
      return { quotaBytes: null, usageBytes: null };
    }
    const est = await navigator.storage.estimate();
    return {
      quotaBytes: typeof est.quota === "number" && Number.isFinite(est.quota) ? est.quota : null,
      usageBytes: typeof est.usage === "number" && Number.isFinite(est.usage) ? est.usage : null,
    };
  } catch {
    return { quotaBytes: null, usageBytes: null };
  }
}

export async function checkAudioAssetExists(file: File): Promise<{
  exists: boolean;
  assetId: string;
}> {
  const assetId = await computeAudioAssetId(file);
  if (!isIndexedDbAvailable()) return { exists: false, assetId };
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_AUDIO_ASSETS, "readonly");
    const existing = (await reqToPromise(
      tx.objectStore(STORE_AUDIO_ASSETS).getKey(assetId),
    )) as IDBValidKey | undefined;
    return { exists: Boolean(existing), assetId };
  } catch {
    return { exists: false, assetId };
  }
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
  includeAudio?: boolean;
  rawLyricsText?: string;
  audioDurationSec?: number;
}): Promise<SavedLibraryProject & { audioDeduplicated?: boolean }> {
  const db = await openDb();
  const now = Date.now();
  const id = params.id ?? `proj-${now}-${Math.random().toString(36).slice(2, 7)}`;
  const includeAudio = params.includeAudio ?? true;

  const media: Partial<Record<MediaSlotKey, StoredMediaRecord>> = {};
  let totalBytes = 0;

  for (const slot of ["bgImage", "bgVideo", "logo"] as MediaSlotKey[]) {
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

  const audioFile = params.files.audio ?? null;
  let audioAssetId: string | null = null;
  let audioMeta: ProjectAudioMeta | null = null;
  let audioDeduplicated = false;
  let shouldStoreAudioBlob = false;

  if (audioFile) {
    audioMeta = buildProjectAudioMeta(audioFile, {
      durationSec: params.audioDurationSec,
    });
    if (includeAudio) {
      audioAssetId = await computeAudioAssetId(audioFile);
      audioMeta.assetId = audioAssetId;
      totalBytes += audioFile.size;
      shouldStoreAudioBlob = true;
    }
  }

  const lyricsBytes = params.rawLyricsText ? new Blob([params.rawLyricsText]).size : 0;
  const stateBytes = new Blob([JSON.stringify(params.state)]).size;
  totalBytes += stateBytes + lyricsBytes;

  const summary: SavedLibraryProject = {
    id,
    name: params.name.trim() || "Proyek Tanpa Judul",
    createdAt: now,
    updatedAt: now,
    state: params.state,
    audioName: audioFile?.name ?? null,
    bgImageName: params.files.bgImage?.name ?? null,
    bgVideoName: params.files.bgVideo?.name ?? null,
    logoName: params.files.logo?.name ?? null,
    totalBytes,
    hasAudio: Boolean(includeAudio && audioFile),
    hasBgImage: Boolean(params.files.bgImage),
    hasBgVideo: Boolean(params.files.bgVideo),
    hasLogo: Boolean(params.files.logo),
    includeAudio,
    audioAssetId,
    audioMeta,
    ...(typeof params.rawLyricsText === "string" ? { rawLyricsText: params.rawLyricsText } : {}),
  };

  const record: StoredProjectRecord = { ...summary, media };
  const tx = db.transaction([STORE_PROJECTS, STORE_AUDIO_ASSETS], "readwrite");

  if (shouldStoreAudioBlob && audioFile && audioAssetId) {
    const assetStore = tx.objectStore(STORE_AUDIO_ASSETS);
    const getKeyReq = assetStore.getKey(audioAssetId);
    getKeyReq.onsuccess = () => {
      if (getKeyReq.result) {
        // Reuse shared audio blob without duplicating bytes in IndexedDB
        audioDeduplicated = true;
      } else {
        const assetRecord: StoredAudioAssetRecord = {
          assetId: audioAssetId,
          blob: audioFile,
          name: audioFile.name,
          type: audioFile.type || "audio/mpeg",
          size: audioFile.size,
          updatedAt: now,
        };
        assetStore.put(assetRecord);
      }
      tx.objectStore(STORE_PROJECTS).put(record);
    };
  } else {
    tx.objectStore(STORE_PROJECTS).put(record);
  }

  await txDone(tx);
  return { ...summary, audioDeduplicated };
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
    const tx = db.transaction([STORE_PROJECTS, STORE_AUDIO_ASSETS], "readonly");
    const rec = (await reqToPromise(
      tx.objectStore(STORE_PROJECTS).get(id),
    )) as StoredProjectRecord | undefined;
    if (!rec) return null;

    const { media, ...summary } = rec;
    const files: Partial<Record<MediaSlotKey, File | null>> = {};

    // Load deduplicated audio asset first; fall back to legacy embedded media.audio blob
    if (summary.audioAssetId) {
      const asset = (await reqToPromise(
        tx.objectStore(STORE_AUDIO_ASSETS).get(summary.audioAssetId),
      )) as StoredAudioAssetRecord | undefined;
      if (asset?.blob) {
        files.audio =
          asset.blob instanceof File && asset.blob.name === (summary.audioMeta?.name ?? asset.name)
            ? asset.blob
            : new File([asset.blob], summary.audioMeta?.name || asset.name || "audio", {
                type: summary.audioMeta?.type || asset.type || asset.blob.type || "audio/mpeg",
                lastModified: summary.audioMeta?.lastModified || asset.updatedAt || Date.now(),
              });
      } else {
        files.audio = null;
      }
    } else if (media?.audio?.blob) {
      const m = media.audio;
      files.audio =
        m.blob instanceof File && m.blob.name === m.name
          ? m.blob
          : new File([m.blob], m.name || "audio", {
              type: m.type || m.blob.type || "audio/mpeg",
              lastModified: m.updatedAt || Date.now(),
            });
    } else {
      files.audio = null;
    }

    for (const slot of ["bgImage", "bgVideo", "logo"] as MediaSlotKey[]) {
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
  const tx = db.transaction([STORE_PROJECTS, STORE_AUDIO_ASSETS], "readwrite");
  const projStore = tx.objectStore(STORE_PROJECTS);
  const getReq = projStore.get(id);
  getReq.onsuccess = () => {
    const target = getReq.result as StoredProjectRecord | undefined;
    const targetAssetId = target?.audioAssetId ?? null;
    projStore.delete(id);

    if (targetAssetId) {
      const allReq = projStore.getAll();
      allReq.onsuccess = () => {
        const remaining = (allReq.result as StoredProjectRecord[]) ?? [];
        const stillReferenced = remaining.some(
          (p) => p.id !== id && p.audioAssetId === targetAssetId,
        );
        if (!stillReferenced) {
          tx.objectStore(STORE_AUDIO_ASSETS).delete(targetAssetId);
        }
      };
    }
  };
  await txDone(tx);
}

export async function renameNamedLibraryProject(
  id: string,
  newName: string,
): Promise<SavedLibraryProject | null> {
  if (!isIndexedDbAvailable()) return null;
  const trimmed = newName.trim();
  if (!trimmed) return null;
  const db = await openDb();
  const tx = db.transaction(STORE_PROJECTS, "readwrite");
  const store = tx.objectStore(STORE_PROJECTS);
  const existing = (await reqToPromise(store.get(id))) as StoredProjectRecord | undefined;
  if (!existing) return null;
  const updated: StoredProjectRecord = {
    ...existing,
    name: trimmed,
    updatedAt: Date.now(),
  };
  store.put(updated);
  await txDone(tx);
  const { media: _media, ...summary } = updated;
  return summary;
}

export async function duplicateNamedLibraryProject(
  id: string,
): Promise<SavedLibraryProject | null> {
  if (!isIndexedDbAvailable()) return null;
  const db = await openDb();
  const now = Date.now();
  const newId = `proj-${now}-${Math.random().toString(36).slice(2, 7)}`;
  const tx = db.transaction(STORE_PROJECTS, "readwrite");
  const store = tx.objectStore(STORE_PROJECTS);
  const existing = (await reqToPromise(store.get(id))) as StoredProjectRecord | undefined;
  if (!existing) return null;
  // Reuses existing audioAssetId reference without duplicating binary audio bytes
  const copy: StoredProjectRecord = {
    ...existing,
    id: newId,
    name: `${existing.name} (Salinan)`,
    createdAt: now,
    updatedAt: now,
  };
  store.put(copy);
  await txDone(tx);
  const { media: _media, ...summary } = copy;
  return summary;
}

export async function saveBrandingPreset(params: {
  id?: string;
  name: string;
  config: BrandingPresetConfig;
  logoFile?: File | null;
}): Promise<SavedBrandingPreset> {
  const db = await openDb();
  const now = Date.now();
  const id = params.id ?? `brand-${now}-${Math.random().toString(36).slice(2, 7)}`;

  const logoMedia: StoredMediaRecord | null = params.logoFile
    ? {
        blob: params.logoFile,
        name: params.logoFile.name,
        type: params.logoFile.type || "image/png",
        size: params.logoFile.size,
        updatedAt: now,
      }
    : null;

  const summary: SavedBrandingPreset = {
    id,
    name: params.name.trim() || "Branding Tanpa Nama",
    createdAt: now,
    updatedAt: now,
    config: params.config,
    hasLogo: Boolean(logoMedia),
    logoName: logoMedia?.name ?? null,
  };

  const record: StoredBrandingRecord = { ...summary, logoMedia };
  const tx = db.transaction(STORE_BRANDING, "readwrite");
  tx.objectStore(STORE_BRANDING).put(record);
  await txDone(tx);
  return summary;
}

export async function listBrandingPresets(): Promise<SavedBrandingPreset[]> {
  if (!isIndexedDbAvailable()) return [];
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_BRANDING, "readonly");
    const rows = (await reqToPromise(
      tx.objectStore(STORE_BRANDING).getAll(),
    )) as StoredBrandingRecord[];
    return (rows ?? [])
      .map(({ logoMedia: _logoMedia, ...summary }) => summary)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export async function loadBrandingPreset(id: string): Promise<{
  summary: SavedBrandingPreset;
  logoFile: File | null;
} | null> {
  if (!isIndexedDbAvailable()) return null;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_BRANDING, "readonly");
    const rec = (await reqToPromise(
      tx.objectStore(STORE_BRANDING).get(id),
    )) as StoredBrandingRecord | undefined;
    if (!rec) return null;

    const { logoMedia, ...summary } = rec;
    let logoFile: File | null = null;
    if (logoMedia?.blob) {
      logoFile =
        logoMedia.blob instanceof File && logoMedia.blob.name === logoMedia.name
          ? logoMedia.blob
          : new File([logoMedia.blob], logoMedia.name || "logo.png", {
              type: logoMedia.type || logoMedia.blob.type || "image/png",
              lastModified: logoMedia.updatedAt || Date.now(),
            });
    }
    return { summary, logoFile };
  } catch {
    return null;
  }
}

export async function deleteBrandingPreset(id: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openDb();
  const tx = db.transaction(STORE_BRANDING, "readwrite");
  tx.objectStore(STORE_BRANDING).delete(id);
  await txDone(tx);
}

export async function clearAllStudioStorage(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openDb();
  const tx = db.transaction(
    [STORE_SESSION, STORE_PROJECTS, STORE_BRANDING, STORE_AUDIO_ASSETS],
    "readwrite",
  );
  tx.objectStore(STORE_SESSION).clear();
  tx.objectStore(STORE_PROJECTS).clear();
  tx.objectStore(STORE_BRANDING).clear();
  tx.objectStore(STORE_AUDIO_ASSETS).clear();
  await txDone(tx);
}
