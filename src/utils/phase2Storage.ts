import type { AiSavedDraft, EmotionalProjectState } from "../types/phase2";

const PHASE2_DB_NAME = "ty-music-studio-phase2-db";
const PHASE2_DB_VERSION = 1;
const STORE_EMOTIONAL_ACTIVE = "emotionalActive";
const STORE_EMOTIONAL_PROJECTS = "emotionalProjects";
const STORE_AI_DRAFTS = "aiDrafts";
const STORE_PHASE2_MEDIA = "phase2Media";

interface StoredPhase2Media {
  key: string;
  name: string;
  type: string;
  size: number;
  updatedAt: number;
  blob: Blob;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function isIndexedDbAvailable(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
  } catch {
    return false;
  }
}

function openPhase2Db(): Promise<IDBDatabase> {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new Error("IndexedDB tidak tersedia."));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = window.indexedDB.open(PHASE2_DB_NAME, PHASE2_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_EMOTIONAL_ACTIVE)) {
        db.createObjectStore(STORE_EMOTIONAL_ACTIVE);
      }
      if (!db.objectStoreNames.contains(STORE_EMOTIONAL_PROJECTS)) {
        db.createObjectStore(STORE_EMOTIONAL_PROJECTS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_AI_DRAFTS)) {
        db.createObjectStore(STORE_AI_DRAFTS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_PHASE2_MEDIA)) {
        db.createObjectStore(STORE_PHASE2_MEDIA, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error("Gagal membuka penyimpanan Phase 2."));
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

export async function saveActiveEmotionalState(state: EmotionalProjectState): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openPhase2Db();
    const tx = db.transaction(STORE_EMOTIONAL_ACTIVE, "readwrite");
    tx.objectStore(STORE_EMOTIONAL_ACTIVE).put({ ...state, updatedAt: Date.now() }, "current");
    await txDone(tx);
  } catch {
    // Non-fatal fallback
  }
}

export async function loadActiveEmotionalState(): Promise<EmotionalProjectState | null> {
  if (!isIndexedDbAvailable()) return null;
  try {
    const db = await openPhase2Db();
    const tx = db.transaction(STORE_EMOTIONAL_ACTIVE, "readonly");
    const rec = (await reqToPromise(
      tx.objectStore(STORE_EMOTIONAL_ACTIVE).get("current"),
    )) as EmotionalProjectState | undefined;
    return rec ?? null;
  } catch {
    return null;
  }
}

export async function saveEmotionalProject(project: EmotionalProjectState): Promise<EmotionalProjectState> {
  const stamped: EmotionalProjectState = {
    ...project,
    id: project.id || `emo-${Date.now().toString(36)}`,
    updatedAt: Date.now(),
  };
  const db = await openPhase2Db();
  const tx = db.transaction([STORE_EMOTIONAL_PROJECTS, STORE_EMOTIONAL_ACTIVE], "readwrite");
  tx.objectStore(STORE_EMOTIONAL_PROJECTS).put(stamped);
  tx.objectStore(STORE_EMOTIONAL_ACTIVE).put(stamped, "current");
  await txDone(tx);
  return stamped;
}

export async function listEmotionalProjects(): Promise<EmotionalProjectState[]> {
  if (!isIndexedDbAvailable()) return [];
  try {
    const db = await openPhase2Db();
    const tx = db.transaction(STORE_EMOTIONAL_PROJECTS, "readonly");
    const all = (await reqToPromise(
      tx.objectStore(STORE_EMOTIONAL_PROJECTS).getAll(),
    )) as EmotionalProjectState[];
    return all.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

export async function deleteEmotionalProject(id: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openPhase2Db();
  const tx = db.transaction(STORE_EMOTIONAL_PROJECTS, "readwrite");
  tx.objectStore(STORE_EMOTIONAL_PROJECTS).delete(id);
  await txDone(tx);
}

export async function saveAiDraft(draft: AiSavedDraft): Promise<AiSavedDraft> {
  const stamped: AiSavedDraft = {
    ...draft,
    id: draft.id || `ai-${Date.now().toString(36)}`,
    updatedAt: Date.now(),
  };
  const db = await openPhase2Db();
  const tx = db.transaction(STORE_AI_DRAFTS, "readwrite");
  tx.objectStore(STORE_AI_DRAFTS).put(stamped);
  await txDone(tx);
  return stamped;
}

export async function listAiDrafts(): Promise<AiSavedDraft[]> {
  if (!isIndexedDbAvailable()) return [];
  try {
    const db = await openPhase2Db();
    const tx = db.transaction(STORE_AI_DRAFTS, "readonly");
    const all = (await reqToPromise(
      tx.objectStore(STORE_AI_DRAFTS).getAll(),
    )) as AiSavedDraft[];
    return all.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

export async function deleteAiDraft(id: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openPhase2Db();
  const tx = db.transaction(STORE_AI_DRAFTS, "readwrite");
  tx.objectStore(STORE_AI_DRAFTS).delete(id);
  await txDone(tx);
}

export async function savePhase2MediaBlob(file: File, customKey?: string): Promise<string> {
  const key = customKey || `p2m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const db = await openPhase2Db();
  const tx = db.transaction(STORE_PHASE2_MEDIA, "readwrite");
  const record: StoredPhase2Media = {
    key,
    name: file.name,
    type: file.type || "application/octet-stream",
    size: file.size,
    updatedAt: Date.now(),
    blob: file,
  };
  tx.objectStore(STORE_PHASE2_MEDIA).put(record);
  await txDone(tx);
  return key;
}

export async function loadPhase2MediaBlob(key: string): Promise<File | null> {
  if (!key || !isIndexedDbAvailable()) return null;
  try {
    const db = await openPhase2Db();
    const tx = db.transaction(STORE_PHASE2_MEDIA, "readonly");
    const rec = (await reqToPromise(
      tx.objectStore(STORE_PHASE2_MEDIA).get(key),
    )) as StoredPhase2Media | undefined;
    if (!rec?.blob) return null;
    if (rec.blob instanceof File && rec.blob.name === rec.name) return rec.blob;
    return new File([rec.blob], rec.name || key, {
      type: rec.type || rec.blob.type || "application/octet-stream",
      lastModified: rec.updatedAt || Date.now(),
    });
  } catch {
    return null;
  }
}
