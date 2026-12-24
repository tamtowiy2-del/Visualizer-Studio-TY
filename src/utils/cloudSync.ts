import type { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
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

export async function ensureUserProfile(user: User): Promise<void> {
  const uid = sanitizeId(user.uid, "u");
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  const displayName = clampString(user.displayName || user.email || "Kreator Studio", CLOUD_LIMITS.MAX_NAME_LEN) || "Kreator Studio";
  const email = optionalString(user.email, CLOUD_LIMITS.MAX_EMAIL_LEN);
  const photoURL = optionalString(user.photoURL, CLOUD_LIMITS.MAX_PHOTO_LEN);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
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
    }

    const existing = snap.data() as {
      displayName?: string;
      email?: string | null;
      photoURL?: string | null;
    };
    const nextEmail = email ?? null;
    const nextPhoto = photoURL ?? null;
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
