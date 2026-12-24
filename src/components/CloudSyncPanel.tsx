import { useCallback, useEffect, useState } from "react";
import { Cloud, CloudOff, Loader2, LogIn, LogOut, Trash2, UploadCloud } from "lucide-react";
import { useFirebaseAuth } from "../contexts/FirebaseContext";
import {
  deleteCloudProject,
  listCloudProjects,
  saveCloudProject,
  type CloudProjectRecord,
} from "../utils/cloudSync";
import type { StudioState } from "../types/studio";

interface CloudSyncPanelProps {
  currentState: StudioState;
  rawLyricsText: string;
  audioName: string | null;
  audioSizeBytes: number;
  audioAssetId?: string | null;
  bgImageName?: string | null;
  bgVideoName?: string | null;
  logoName?: string | null;
  isPopoverOpen: boolean;
  onOpenCloudProject: (project: CloudProjectRecord) => void;
  onNotify: (msg: string) => void;
}

function extractFriendlyCloudError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("Quota exceeded")) {
    return "Kuota harian Firestore tercapai (reset tengah malam waktu Pasifik). Penyimpanan lokal tetap aman.";
  }
  if (raw.includes("permission-denied") || raw.includes("insufficient permissions")) {
    return "Akses cloud ditolak. Pastikan Anda masuk dengan akun Google yang terverifikasi.";
  }
  return "Gagal menyinkronkan ke cloud. Penyimpanan lokal browser tetap aman.";
}

export function CloudSyncPanel({
  currentState,
  rawLyricsText,
  audioName,
  audioSizeBytes,
  audioAssetId = null,
  bgImageName = null,
  bgVideoName = null,
  logoName = null,
  isPopoverOpen,
  onOpenCloudProject,
  onNotify,
}: CloudSyncPanelProps) {
  const { authReady, user, isBusy, authError, signInWithGoogle, signOutUser, clearAuthError } =
    useFirebaseAuth();
  const [projects, setProjects] = useState<CloudProjectRecord[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudName, setCloudName] = useState("");

  const uid = user?.uid ?? null;

  const refreshList = useCallback(async () => {
    if (!uid) {
      setProjects([]);
      return;
    }
    setLoadingList(true);
    setCloudError(null);
    try {
      const rows = await listCloudProjects(uid);
      setProjects(rows);
    } catch (err) {
      setCloudError(extractFriendlyCloudError(err));
    } finally {
      setLoadingList(false);
    }
  }, [uid]);

  // Fetch cloud project list only when authenticated and popover is opened (quota-efficient)
  useEffect(() => {
    if (!authReady || !uid || !isPopoverOpen) return;
    void refreshList();
  }, [authReady, uid, isPopoverOpen, refreshList]);

  useEffect(() => {
    if (!uid) {
      setProjects([]);
      setCloudError(null);
    }
  }, [uid]);

  const handleSaveCloud = async () => {
    if (!uid) return;
    const trimmed =
      cloudName.trim() ||
      currentState.songTitle.trim() ||
      `Proyek Cloud ${new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`;
    setSaving(true);
    setCloudError(null);
    try {
      const saved = await saveCloudProject(uid, {
        name: trimmed,
        state: currentState,
        rawLyricsText,
        audioName,
        audioSizeBytes,
        audioAssetId,
        bgImageName,
        bgVideoName,
        logoName,
      });
      setCloudName("");
      setProjects((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
      onNotify(`Proyek "${saved.name}" tersimpan ke Cloud Firebase`);
    } catch (err) {
      setCloudError(extractFriendlyCloudError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (proj: CloudProjectRecord) => {
    if (!uid) return;
    setCloudError(null);
    try {
      await deleteCloudProject(uid, proj.id);
      setProjects((prev) => prev.filter((p) => p.id !== proj.id));
      onNotify(`Proyek cloud "${proj.name}" dihapus`);
    } catch (err) {
      setCloudError(extractFriendlyCloudError(err));
    }
  };

  return (
    <div
      data-testid="cloud-sync-panel"
      className="mb-2.5 rounded-lg border border-amber-500/25 bg-amber-500/5 p-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {user ? (
            <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          ) : (
            <CloudOff className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          )}
          <span className="truncate text-[11px] font-semibold text-zinc-100">
            Cloud Sync (Firebase)
          </span>
        </div>

        {user ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void signOutUser()}
            className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-1.5 text-[10px] text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
          >
            <LogOut className="h-2.5 w-2.5" />
            <span>Keluar</span>
          </button>
        ) : (
          <button
            type="button"
            data-testid="firebase-signin-btn"
            disabled={!authReady || isBusy}
            onClick={() => {
              clearAuthError();
              void signInWithGoogle();
            }}
            className="inline-flex h-6 shrink-0 items-center gap-1 rounded bg-amber-600 px-2 text-[10px] font-semibold text-zinc-950 hover:bg-amber-500 disabled:opacity-60"
          >
            {isBusy ? (
              <Loader2 className="h-2.5 w-2.5 animate-spin" />
            ) : (
              <LogIn className="h-2.5 w-2.5" />
            )}
            <span>Masuk Google</span>
          </button>
        )}
      </div>

      {!user ? (
        <p className="mt-1 text-[10px] leading-snug text-zinc-400">
          Opsional: masuk Google untuk menyinkronkan pengaturan proyek &amp; lirik lintas perangkat. Penyimpanan lokal tetap aktif tanpa login.
        </p>
      ) : (
        <div className="mt-2 space-y-2">
          <div className="flex items-center gap-2 rounded-md border border-zinc-800/80 bg-zinc-950/60 px-2 py-1.5">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName ?? "Pengguna"}
                className="h-5 w-5 rounded-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/20 text-[10px] font-bold text-amber-300">
                {(user.displayName ?? user.email ?? "U").slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-[10px] font-medium text-zinc-100">
                {user.displayName ?? "Akun Google"}
              </div>
              {user.email && (
                <div className="truncate text-[9px] text-zinc-500">{user.email}</div>
              )}
            </div>
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              value={cloudName}
              maxLength={120}
              placeholder="Nama proyek cloud..."
              onChange={(e) => setCloudName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleSaveCloud();
              }}
              className="h-7 min-w-0 flex-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveCloud()}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-emerald-600 px-2 text-[10px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <UploadCloud className="h-3 w-3" />
              )}
              <span>Sync</span>
            </button>
          </div>

          <div className="max-h-32 space-y-1 overflow-y-auto pr-0.5">
            {loadingList ? (
              <div className="flex items-center justify-center gap-1.5 py-2 text-[10px] text-zinc-400">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Memuat proyek cloud...</span>
              </div>
            ) : projects.length === 0 ? (
              <p className="py-1.5 text-center text-[10px] text-zinc-500">
                Belum ada proyek tersinkron di cloud.
              </p>
            ) : (
              projects.map((proj) => (
                <div
                  key={proj.id}
                  className="flex items-center justify-between gap-1.5 rounded border border-zinc-800/80 bg-zinc-950/60 px-2 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => onOpenCloudProject(proj)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-[11px] font-medium text-zinc-100 hover:text-amber-300">
                      {proj.name}
                    </div>
                    <div className="truncate text-[9px] text-zinc-500">
                      {new Date(proj.updatedAtMs).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                      {proj.audioName ? ` · Ref: ${proj.audioName}` : ""}
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label={`Hapus proyek cloud ${proj.name}`}
                    onClick={() => void handleDelete(proj)}
                    className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))
            )}
          </div>
          <p className="text-[9px] leading-snug text-zinc-500">
            Catatan: file audio/video besar tetap disimpan lokal di perangkat (tidak diunggah ke Firestore).
          </p>
        </div>
      )}

      {(authError || cloudError) && (
        <p className="mt-1.5 rounded border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] text-red-200">
          {cloudError ?? authError}
        </p>
      )}
    </div>
  );
}
