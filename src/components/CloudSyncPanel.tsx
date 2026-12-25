import { useState } from "react";
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { useFirebaseAuth } from "../contexts/FirebaseContext";
import {
  deleteCloudProject,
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
  cloudProjects: CloudProjectRecord[];
  cloudSyncStatus: "idle" | "syncing" | "synced" | "error";
  lastCloudSyncAt: number | null;
  lastCloudOrigin: string | null;
  cloudSyncError: string | null;
  onSyncNow: () => Promise<void>;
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
  cloudProjects,
  cloudSyncStatus,
  lastCloudSyncAt,
  lastCloudOrigin,
  cloudSyncError,
  onSyncNow,
  onOpenCloudProject,
  onNotify,
}: CloudSyncPanelProps) {
  const {
    authReady,
    profileReady,
    user,
    isBusy,
    authError,
    profileError,
    signInWithGoogle,
    signOutUser,
    retryProfileSync,
    clearAuthError,
  } = useFirebaseAuth();
  const [saving, setSaving] = useState(false);
  const [manualSyncing, setManualSyncing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [cloudName, setCloudName] = useState("");

  const uid = user?.uid ?? null;
  const displayedError = localError ?? profileError ?? cloudSyncError ?? authError;

  const handleSaveCloud = async () => {
    if (!uid || !profileReady) return;
    const trimmed =
      cloudName.trim() ||
      currentState.songTitle.trim() ||
      `Proyek Cloud ${new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`;
    setSaving(true);
    setLocalError(null);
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
      onNotify(`Proyek "${saved.name}" tersimpan ke Cloud Firebase`);
    } catch (err) {
      setLocalError(extractFriendlyCloudError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (proj: CloudProjectRecord) => {
    if (!uid) return;
    setLocalError(null);
    try {
      await deleteCloudProject(uid, proj.id);
      onNotify(`Proyek cloud "${proj.name}" dihapus`);
    } catch (err) {
      setLocalError(extractFriendlyCloudError(err));
    }
  };

  const handleManualSync = async () => {
    if (!uid || !profileReady) return;
    setManualSyncing(true);
    setLocalError(null);
    try {
      await onSyncNow();
    } catch (err) {
      setLocalError(extractFriendlyCloudError(err));
    } finally {
      setManualSyncing(false);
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
              setLocalError(null);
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
          Opsional: masuk Google untuk menyinkronkan sesi, proyek, lirik &amp; preset branding otomatis antara AI Studio dan Netlify. Penyimpanan lokal tetap aktif tanpa login.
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

          <div
            className={`flex items-center justify-between gap-2 rounded-md border px-2 py-1.5 ${
              profileError
                ? "border-amber-500/35 bg-amber-500/10"
                : "border-emerald-500/25 bg-emerald-500/10"
            }`}
          >
            <div className="min-w-0">
              <div
                className={`flex items-center gap-1 text-[10px] font-semibold ${
                  profileError ? "text-amber-300" : "text-emerald-300"
                }`}
              >
                {cloudSyncStatus === "syncing" || (!profileReady && !profileError) ? (
                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                ) : profileError ? (
                  <CloudOff className="h-2.5 w-2.5" />
                ) : (
                  <CheckCircle2 className="h-2.5 w-2.5" />
                )}
                <span>
                  {profileError
                    ? "Koneksi Cloud Tertunda"
                    : !profileReady
                      ? "Menyiapkan Cloud..."
                      : cloudSyncStatus === "syncing"
                        ? "Menyinkronkan..."
                        : "Sinkron Otomatis Aktif"}
                </span>
              </div>
              <div
                className={`truncate text-[9px] ${
                  profileError ? "text-amber-200/80" : "text-emerald-200/75"
                }`}
              >
                {profileError
                  ? "Login Google aktif · gagal baca profil"
                  : lastCloudSyncAt
                    ? `Terakhir: ${new Date(lastCloudSyncAt).toLocaleTimeString("id-ID", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}${lastCloudOrigin ? ` · ${lastCloudOrigin}` : ""}`
                    : "AI Studio ↔ Netlify via Firestore"}
              </div>
            </div>
            {profileError ? (
              <button
                type="button"
                data-testid="firebase-retry-btn"
                disabled={isBusy}
                onClick={() => {
                  setLocalError(null);
                  void retryProfileSync();
                }}
                className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-amber-500/40 bg-zinc-950/60 px-2 text-[10px] font-medium text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
              >
                <RefreshCw className={`h-2.5 w-2.5 ${isBusy ? "animate-spin" : ""}`} />
                <span>Coba Lagi</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!profileReady || manualSyncing}
                onClick={() => void handleManualSync()}
                className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-emerald-500/35 bg-zinc-950/60 px-2 text-[10px] font-medium text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50"
              >
                <RefreshCw className={`h-2.5 w-2.5 ${manualSyncing ? "animate-spin" : ""}`} />
                <span>Sync Sekarang</span>
              </button>
            )}
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              value={cloudName}
              maxLength={120}
              placeholder="Simpan snapshot proyek cloud..."
              onChange={(e) => setCloudName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleSaveCloud();
              }}
              className="h-7 min-w-0 flex-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={!profileReady || saving}
              onClick={() => void handleSaveCloud()}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-emerald-600 px-2 text-[10px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <UploadCloud className="h-3 w-3" />
              )}
              <span>Simpan</span>
            </button>
          </div>

          <div className="max-h-32 space-y-1 overflow-y-auto pr-0.5">
            {cloudProjects.length === 0 ? (
              <p className="py-1.5 text-center text-[10px] text-zinc-500">
                Belum ada proyek tersinkron di cloud.
              </p>
            ) : (
              cloudProjects.map((proj) => (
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

      {displayedError && (
        <p className="mt-1.5 rounded border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] text-red-200">
          {displayedError}
        </p>
      )}
    </div>
  );
}
