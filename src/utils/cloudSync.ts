import type { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import type { StudioState } from "../types/studio";
import type { BrandingPresetConfig } from "./brandingPresets";

// Verbatim bounds synchronized with firebase-blueprint.json & firestore.rules
export const CLOUD_LIMITS = {
  MAX_ID_LEN: 128,
  MAX_NAME_LEN: 120,
  MAX_EMAIL_LEN: 254,
  MAX_PHOTO_LEN: 500,
  MAX_LYRICS_LEN: 200000,
  MAX_FILE_NAME_LEN: 255,
  MAX_ORIGIN_LEN: 120,
  MAX_LIST_LIMIT: 50,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
} as const;

export interface CloudProjectRecord {
  id: string;
  ownerId: string;
  name: string;
  state: StudioState;
  rawLyricsText: string;
  audioName: string | null;
  audioSizeBytes: number;
  audioAssetId: string | null;
  bgImageName: string | null;
  bgVideoName: string | null;
  logoName: string | null;
  schemaVersion: 1;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CloudBrandingPresetRecord {
  id: string;
  ownerId: string;
  name: string;
  config: BrandingPresetConfig;
  logoName: string | null;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CloudSessionRecord {
  ownerId: string;
  state: StudioState;
  rawLyricsText: string;
  audioName: string | null;
  audioSizeBytes: number;
  bgImageName: string | null;
  bgVideoName: string | null;
  logoName: string | null;
  sourceOrigin: string | null;
  clientId: string;
  clientUpdatedAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export function detectSourceOrigin(hostname?: string): string {
  const host = (
    hostname ?? (typeof window !== "undefined" ? window.location.hostname : "")
  ).toLowerCase();
  if (!host) return "AI Studio";
  if (host.includes("netlify.app") || host.includes("netlify.live")) return "Netlify";
  if (host.includes("run.app") || host.includes("ai.studio") || host.includes("aistudio")) {
    return "AI Studio";
  }
  if (host === "localhost" || host === "127.0.0.1") return "Lokal";
  return clampString(host, CLOUD_LIMITS.MAX_ORIGIN_LEN) || "Web";
}

export function createSyncClientId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return sanitizeId(`tab-${Date.now()}-${rand}`, "tab");
}

function stableStringify(val: unknown): string {
  if (val === null || typeof val !== "object") return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map(stableStringify).join(",")}]`;
  const obj = val as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

export function computeSessionSyncHash(params: {
  state: StudioState;
  rawLyricsText?: string;
  audioName?: string | null;
  audioSizeBytes?: number;
  bgImageName?: string | null;
  bgVideoName?: string | null;
  logoName?: string | null;
}): string {
  const safeState = stripUndefinedDeep(params.state);
  const rawLyricsText =
    typeof params.rawLyricsText === "string"
      ? params.rawLyricsText.slice(0, CLOUD_LIMITS.MAX_LYRICS_LEN)
      : "";
  const audioName = optionalString(params.audioName, CLOUD_LIMITS.MAX_FILE_NAME_LEN);
  const audioSizeBytes =
    typeof params.audioSizeBytes === "number" && Number.isFinite(params.audioSizeBytes)
      ? Math.max(0, Math.min(10737418240, Math.round(params.audioSizeBytes)))
      : 0;
  const bgImageName = optionalString(params.bgImageName, CLOUD_LIMITS.MAX_FILE_NAME_LEN);
  const bgVideoName = optionalString(params.bgVideoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN);
  const logoName = optionalString(params.logoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN);
  return stableStringify({
    state: safeState,
    rawLyricsText,
    audioName,
    audioSizeBytes,
    bgImageName,
    bgVideoName,
    logoName,
  });
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  const trimmed = val.trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function optionalString(val: unknown, maxLen: number): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, CLOUD_LIMITS.MAX_ID_LEN);
  if (cleaned.length >= 1 && CLOUD_LIMITS.ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      if (typeof v === "number" && !Number.isFinite(v)) continue;
      out[k] = stripUndefinedDeep(v);
    }
    return out as T;
  }
  return value;
}

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === "number" && Number.isFinite(val)) return val;
  return Date.now();
}

const inFlightProfiles = new Map<string, Promise<void>>();

export async function ensureUserProfile(user: User): Promise<void> {
  const uid = sanitizeId(user.uid, "u");
  const existingPromise = inFlightProfiles.get(uid);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async () => {
    const path = `users/${uid}`;
    const ref = doc(db, "users", uid);
    const displayName =
      clampString(user.displayName || user.email || "Kreator Studio", CLOUD_LIMITS.MAX_NAME_LEN) ||
      "Kreator Studio";
    const email = optionalString(user.email, CLOUD_LIMITS.MAX_EMAIL_LEN);
    const photoURL = optionalString(user.photoURL, CLOUD_LIMITS.MAX_PHOTO_LEN);

    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        try {
          await setDoc(ref, {
            uid,
            displayName,
            ...(email ? { email } : {}),
            ...(photoURL ? { photoURL } : {}),
            role: "user",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return;
        } catch (createErr) {
          // Cross-tab/cross-origin race: if another session created the profile
          // at the same instant, re-read before treating it as a failure.
          const verifySnap = await getDoc(ref).catch(() => null);
          if (verifySnap?.exists()) {
            return;
          }
          throw createErr;
        }
      }

      const existing = snap.data() as {
        displayName?: string;
        email?: string | null;
        photoURL?: string | null;
      };
      const nextEmail = email ?? existing.email ?? null;
      const nextPhoto = photoURL ?? existing.photoURL ?? null;
      if (
        existing.displayName === displayName &&
        (existing.email ?? null) === nextEmail &&
        (existing.photoURL ?? null) === nextPhoto
      ) {
        // Skip no-op write to save Firestore quota
        return;
      }
      await updateDoc(ref, {
        displayName,
        email: nextEmail,
        photoURL: nextPhoto,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  })();

  inFlightProfiles.set(uid, task);
  try {
    await task;
  } finally {
    if (inFlightProfiles.get(uid) === task) {
      inFlightProfiles.delete(uid);
    }
  }
}

export async function listCloudProjects(uid: string): Promise<CloudProjectRecord[]> {
  const safeUid = sanitizeId(uid, "u");
  const colPath = `users/${safeUid}/projects`;
  try {
    const q = query(
      collection(db, colPath),
      where("ownerId", "==", safeUid),
      limit(CLOUD_LIMITS.MAX_LIST_LIMIT),
    );
    const snap = await getDocs(q);
    const rows: CloudProjectRecord[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? safeUid),
        name: clampString(data.name, CLOUD_LIMITS.MAX_NAME_LEN) || "Proyek Cloud",
        state: (data.state ?? {}) as StudioState,
        rawLyricsText: typeof data.rawLyricsText === "string" ? data.rawLyricsText : "",
        audioName: optionalString(data.audioName, CLOUD_LIMITS.MAX_FILE_NAME_LEN),
        audioSizeBytes:
          typeof data.audioSizeBytes === "number" && Number.isFinite(data.audioSizeBytes)
            ? Math.max(0, data.audioSizeBytes)
            : 0,
        audioAssetId: optionalString(data.audioAssetId, CLOUD_LIMITS.MAX_ID_LEN),
        bgImageName: optionalString(data.bgImageName, CLOUD_LIMITS.MAX_FILE_NAME_LEN),
        bgVideoName: optionalString(data.bgVideoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN),
        logoName: optionalString(data.logoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN),
        schemaVersion: 1,
        createdAtMs: tsToMs(data.createdAt),
        updatedAtMs: tsToMs(data.updatedAt),
      };
    });
    return rows.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveCloudProject(
  uid: string,
  params: {
    id?: string;
    name: string;
    state: StudioState;
    rawLyricsText?: string;
    audioName?: string | null;
    audioSizeBytes?: number;
    audioAssetId?: string | null;
    bgImageName?: string | null;
    bgVideoName?: string | null;
    logoName?: string | null;
  },
): Promise<CloudProjectRecord> {
  const safeUid = sanitizeId(uid, "u");
  const projectId = params.id
    ? sanitizeId(params.id, "proj")
    : `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const docPath = `users/${safeUid}/projects/${projectId}`;
  const ref = doc(db, "users", safeUid, "projects", projectId);

  const name = clampString(params.name, CLOUD_LIMITS.MAX_NAME_LEN) || "Proyek Cloud";
  const safeState = stripUndefinedDeep(params.state);
  const rawLyricsText =
    typeof params.rawLyricsText === "string"
      ? params.rawLyricsText.slice(0, CLOUD_LIMITS.MAX_LYRICS_LEN)
      : "";
  const audioName = optionalString(params.audioName, CLOUD_LIMITS.MAX_FILE_NAME_LEN);
  const audioSizeBytes =
    typeof params.audioSizeBytes === "number" && Number.isFinite(params.audioSizeBytes)
      ? Math.max(0, Math.min(10737418240, Math.round(params.audioSizeBytes)))
      : 0;
  const rawAssetId = optionalString(params.audioAssetId, CLOUD_LIMITS.MAX_ID_LEN);
  const audioAssetId =
    rawAssetId && CLOUD_LIMITS.ID_PATTERN.test(rawAssetId) ? rawAssetId : null;
  const bgImageName = optionalString(params.bgImageName, CLOUD_LIMITS.MAX_FILE_NAME_LEN);
  const bgVideoName = optionalString(params.bgVideoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN);
  const logoName = optionalString(params.logoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: safeUid,
        name,
        state: safeState,
        rawLyricsText,
        audioName,
        audioSizeBytes,
        audioAssetId,
        bgImageName,
        bgVideoName,
        logoName,
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name,
        state: safeState,
        rawLyricsText,
        audioName,
        audioSizeBytes,
        audioAssetId,
        bgImageName,
        bgVideoName,
        logoName,
        schemaVersion: 1,
        updatedAt: serverTimestamp(),
      });
    }
    const now = Date.now();
    return {
      id: projectId,
      ownerId: safeUid,
      name,
      state: safeState,
      rawLyricsText,
      audioName,
      audioSizeBytes,
      audioAssetId,
      bgImageName,
      bgVideoName,
      logoName,
      schemaVersion: 1,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteCloudProject(uid: string, projectId: string): Promise<void> {
  const safeUid = sanitizeId(uid, "u");
  const safeProjId = sanitizeId(projectId, "proj");
  const docPath = `users/${safeUid}/projects/${safeProjId}`;
  try {
    await deleteDoc(doc(db, "users", safeUid, "projects", safeProjId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function listCloudBrandingPresets(
  uid: string,
): Promise<CloudBrandingPresetRecord[]> {
  const safeUid = sanitizeId(uid, "u");
  const colPath = `users/${safeUid}/brandingPresets`;
  try {
    const q = query(
      collection(db, colPath),
      where("ownerId", "==", safeUid),
      limit(CLOUD_LIMITS.MAX_LIST_LIMIT),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? safeUid),
          name: clampString(data.name, CLOUD_LIMITS.MAX_NAME_LEN) || "Branding Cloud",
          config: (data.config ?? {}) as BrandingPresetConfig,
          logoName: optionalString(data.logoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN),
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveCloudBrandingPreset(
  uid: string,
  params: {
    id?: string;
    name: string;
    config: BrandingPresetConfig;
    logoName?: string | null;
  },
): Promise<CloudBrandingPresetRecord> {
  const safeUid = sanitizeId(uid, "u");
  const presetId = params.id
    ? sanitizeId(params.id, "brand")
    : `brand-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const docPath = `users/${safeUid}/brandingPresets/${presetId}`;
  const ref = doc(db, "users", safeUid, "brandingPresets", presetId);

  const name = clampString(params.name, CLOUD_LIMITS.MAX_NAME_LEN) || "Branding Cloud";
  const safeConfig = stripUndefinedDeep(params.config);
  const logoName = optionalString(params.logoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: safeUid,
        name,
        config: safeConfig,
        logoName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name,
        config: safeConfig,
        logoName,
        updatedAt: serverTimestamp(),
      });
    }
    const now = Date.now();
    return {
      id: presetId,
      ownerId: safeUid,
      name,
      config: safeConfig,
      logoName,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteCloudBrandingPreset(
  uid: string,
  presetId: string,
): Promise<void> {
  const safeUid = sanitizeId(uid, "u");
  const safeId = sanitizeId(presetId, "brand");
  const docPath = `users/${safeUid}/brandingPresets/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", safeUid, "brandingPresets", safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

function parseCloudProjectDoc(
  id: string,
  data: Record<string, unknown>,
  safeUid: string,
): CloudProjectRecord {
  return {
    id,
    ownerId: String(data.ownerId ?? safeUid),
    name: clampString(data.name, CLOUD_LIMITS.MAX_NAME_LEN) || "Proyek Cloud",
    state: (data.state ?? {}) as StudioState,
    rawLyricsText: typeof data.rawLyricsText === "string" ? data.rawLyricsText : "",
    audioName: optionalString(data.audioName, CLOUD_LIMITS.MAX_FILE_NAME_LEN),
    audioSizeBytes:
      typeof data.audioSizeBytes === "number" && Number.isFinite(data.audioSizeBytes)
        ? Math.max(0, data.audioSizeBytes)
        : 0,
    audioAssetId: optionalString(data.audioAssetId, CLOUD_LIMITS.MAX_ID_LEN),
    bgImageName: optionalString(data.bgImageName, CLOUD_LIMITS.MAX_FILE_NAME_LEN),
    bgVideoName: optionalString(data.bgVideoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN),
    logoName: optionalString(data.logoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN),
    schemaVersion: 1,
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

function parseCloudBrandingPresetDoc(
  id: string,
  data: Record<string, unknown>,
  safeUid: string,
): CloudBrandingPresetRecord {
  return {
    id,
    ownerId: String(data.ownerId ?? safeUid),
    name: clampString(data.name, CLOUD_LIMITS.MAX_NAME_LEN) || "Branding Cloud",
    config: (data.config ?? {}) as BrandingPresetConfig,
    logoName: optionalString(data.logoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

function parseCloudSessionDoc(
  data: Record<string, unknown>,
  safeUid: string,
): CloudSessionRecord {
  return {
    ownerId: String(data.ownerId ?? safeUid),
    state: (data.state ?? {}) as StudioState,
    rawLyricsText: typeof data.rawLyricsText === "string" ? data.rawLyricsText : "",
    audioName: optionalString(data.audioName, CLOUD_LIMITS.MAX_FILE_NAME_LEN),
    audioSizeBytes:
      typeof data.audioSizeBytes === "number" && Number.isFinite(data.audioSizeBytes)
        ? Math.max(0, data.audioSizeBytes)
        : 0,
    bgImageName: optionalString(data.bgImageName, CLOUD_LIMITS.MAX_FILE_NAME_LEN),
    bgVideoName: optionalString(data.bgVideoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN),
    logoName: optionalString(data.logoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN),
    sourceOrigin: optionalString(data.sourceOrigin, CLOUD_LIMITS.MAX_ORIGIN_LEN),
    clientId: clampString(data.clientId, CLOUD_LIMITS.MAX_ID_LEN) || "unknown",
    clientUpdatedAtMs:
      typeof data.clientUpdatedAtMs === "number" && Number.isFinite(data.clientUpdatedAtMs)
        ? Math.max(0, Math.min(9999999999999, Math.round(data.clientUpdatedAtMs)))
        : 0,
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

const sessionExistsCache = new Map<string, boolean>();

export async function loadCloudSession(uid: string): Promise<CloudSessionRecord | null> {
  const safeUid = sanitizeId(uid, "u");
  const docPath = `users/${safeUid}/session/current`;
  const ref = doc(db, "users", safeUid, "session", "current");
  try {
    const snap = await getDoc(ref);
    sessionExistsCache.set(safeUid, snap.exists());
    if (!snap.exists()) return null;
    return parseCloudSessionDoc(snap.data() as Record<string, unknown>, safeUid);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }
}

export async function saveCloudSession(
  uid: string,
  params: {
    state: StudioState;
    rawLyricsText?: string;
    audioName?: string | null;
    audioSizeBytes?: number;
    bgImageName?: string | null;
    bgVideoName?: string | null;
    logoName?: string | null;
    clientId: string;
    sourceOrigin?: string;
    clientUpdatedAtMs?: number;
  },
): Promise<CloudSessionRecord> {
  const safeUid = sanitizeId(uid, "u");
  const docPath = `users/${safeUid}/session/current`;
  const ref = doc(db, "users", safeUid, "session", "current");

  const safeState = stripUndefinedDeep(params.state);
  const rawLyricsText =
    typeof params.rawLyricsText === "string"
      ? params.rawLyricsText.slice(0, CLOUD_LIMITS.MAX_LYRICS_LEN)
      : "";
  const audioName = optionalString(params.audioName, CLOUD_LIMITS.MAX_FILE_NAME_LEN);
  const audioSizeBytes =
    typeof params.audioSizeBytes === "number" && Number.isFinite(params.audioSizeBytes)
      ? Math.max(0, Math.min(10737418240, Math.round(params.audioSizeBytes)))
      : 0;
  const bgImageName = optionalString(params.bgImageName, CLOUD_LIMITS.MAX_FILE_NAME_LEN);
  const bgVideoName = optionalString(params.bgVideoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN);
  const logoName = optionalString(params.logoName, CLOUD_LIMITS.MAX_FILE_NAME_LEN);
  const sourceOrigin = optionalString(
    params.sourceOrigin ?? detectSourceOrigin(),
    CLOUD_LIMITS.MAX_ORIGIN_LEN,
  );
  const clientId = sanitizeId(params.clientId, "tab");
  const clientUpdatedAtMs =
    typeof params.clientUpdatedAtMs === "number" && Number.isFinite(params.clientUpdatedAtMs)
      ? Math.max(0, Math.min(9999999999999, Math.round(params.clientUpdatedAtMs)))
      : Date.now();

  const mutablePayload = {
    state: safeState,
    rawLyricsText,
    audioName,
    audioSizeBytes,
    bgImageName,
    bgVideoName,
    logoName,
    sourceOrigin,
    clientId,
    clientUpdatedAtMs,
    updatedAt: serverTimestamp(),
  };

  try {
    let exists = sessionExistsCache.get(safeUid);
    if (exists === undefined) {
      const existingSnap = await getDoc(ref);
      exists = existingSnap.exists();
      sessionExistsCache.set(safeUid, exists);
    }

    if (!exists) {
      await setDoc(ref, {
        ownerId: safeUid,
        ...mutablePayload,
        createdAt: serverTimestamp(),
      });
      sessionExistsCache.set(safeUid, true);
    } else {
      try {
        await updateDoc(ref, mutablePayload);
      } catch (updateErr) {
        const code =
          typeof updateErr === "object" && updateErr !== null && "code" in updateErr
            ? String((updateErr as { code?: unknown }).code)
            : "";
        if (code === "not-found") {
          await setDoc(ref, {
            ownerId: safeUid,
            ...mutablePayload,
            createdAt: serverTimestamp(),
          });
          sessionExistsCache.set(safeUid, true);
        } else {
          throw updateErr;
        }
      }
    }

    const now = Date.now();
    return {
      ownerId: safeUid,
      state: safeState,
      rawLyricsText,
      audioName,
      audioSizeBytes,
      bgImageName,
      bgVideoName,
      logoName,
      sourceOrigin,
      clientId,
      clientUpdatedAtMs,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export function subscribeCloudSession(
  uid: string,
  onData: (session: CloudSessionRecord | null, hasPendingWrites: boolean) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const safeUid = sanitizeId(uid, "u");
  const docPath = `users/${safeUid}/session/current`;
  const ref = doc(db, "users", safeUid, "session", "current");

  return onSnapshot(
    ref,
    (snap) => {
      sessionExistsCache.set(safeUid, snap.exists());
      if (!snap.exists()) {
        onData(null, snap.metadata.hasPendingWrites);
        return;
      }
      onData(
        parseCloudSessionDoc(snap.data() as Record<string, unknown>, safeUid),
        snap.metadata.hasPendingWrites,
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, docPath);
      } catch (structuredErr) {
        onError?.(structuredErr);
      }
    },
  );
}

export function subscribeCloudProjects(
  uid: string,
  onData: (projects: CloudProjectRecord[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const safeUid = sanitizeId(uid, "u");
  const colPath = `users/${safeUid}/projects`;
  const q = query(
    collection(db, colPath),
    where("ownerId", "==", safeUid),
    limit(CLOUD_LIMITS.MAX_LIST_LIMIT),
  );

  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => parseCloudProjectDoc(d.id, d.data() as Record<string, unknown>, safeUid))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(rows);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, colPath);
      } catch (structuredErr) {
        onError?.(structuredErr);
      }
    },
  );
}

export function subscribeCloudBrandingPresets(
  uid: string,
  onData: (presets: CloudBrandingPresetRecord[]) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  const safeUid = sanitizeId(uid, "u");
  const colPath = `users/${safeUid}/brandingPresets`;
  const q = query(
    collection(db, colPath),
    where("ownerId", "==", safeUid),
    limit(CLOUD_LIMITS.MAX_LIST_LIMIT),
  );

  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => parseCloudBrandingPresetDoc(d.id, d.data() as Record<string, unknown>, safeUid))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(rows);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, colPath);
      } catch (structuredErr) {
        onError?.(structuredErr);
      }
    },
  );
}
