import { useRef, useState } from "react";
import {
  Check,
  Maximize2,
  Minimize2,
  Moon,
  Music2,
  Play,
  Settings,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { THEME_ACCENTS } from "../../constants/themes";
import type { StudioState, ThemeAccentId, ThemeMode } from "../../types/studio";
import type { CloudProjectRecord } from "../../utils/cloudSync";
import { formatAudioSize } from "../../utils/projectAudio";
import { BRAND_NAME, BRAND_TAGLINE, type StudioRouteId } from "../../utils/studioRoutes";
import { CloudSyncPanel } from "../CloudSyncPanel";

interface SettingsPageProps {
  state: StudioState;
  rawLyricsText: string;
  audioName: string | null;
  audioSizeBytes: number;
  bgImageName: string | null;
  bgVideoName: string | null;
  logoName: string | null;
  onThemeModeChange: (mode: ThemeMode) => void;
  onThemeAccentChange: (accent: ThemeAccentId) => void;
  openingSoundEnabled: boolean;
  openingSoundName: string | null;
  onToggleOpeningSound: () => void;
  onImportOpeningSound: (file: File) => void;
  onClearOpeningSound: () => void;
  onReplayOpening: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  storageQuotaBytes: number | null;
  storageUsageBytes: number | null;
  onClearBrowserData: () => Promise<void>;
  cloudProjects: CloudProjectRecord[];
  cloudSyncStatus: "idle" | "syncing" | "synced" | "error";
  lastCloudSyncAt: number | null;
  lastCloudOrigin: string | null;
  cloudSyncError: string | null;
  onSyncCloudNow: () => Promise<void>;
  onOpenCloudProject: (project: CloudProjectRecord) => void;
  onNavigate: (route: StudioRouteId) => void;
  onNotify: (msg: string) => void;
}

export function SettingsPage({
  state,
  rawLyricsText,
  audioName,
  audioSizeBytes,
  bgImageName,
  bgVideoName,
  logoName,
  onThemeModeChange,
  onThemeAccentChange,
  openingSoundEnabled,
  openingSoundName,
  onToggleOpeningSound,
  onImportOpeningSound,
  onClearOpeningSound,
  onReplayOpening,
  isFullscreen,
  onToggleFullscreen,
  storageQuotaBytes,
  storageUsageBytes,
  onClearBrowserData,
  cloudProjects,
  cloudSyncStatus,
  lastCloudSyncAt,
  lastCloudOrigin,
  cloudSyncError,
  onSyncCloudNow,
  onOpenCloudProject,
  onNavigate,
  onNotify,
}: SettingsPageProps) {
  const openingRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const remainingBytes =
    typeof storageQuotaBytes === "number" &&
    storageQuotaBytes > 0 &&
    typeof storageUsageBytes === "number" &&
    storageUsageBytes >= 0
      ? Math.max(0, storageQuotaBytes - storageUsageBytes)
      : null;

  return (
    <div className="space-y-8 pb-6">
      <div className="space-y-1.5 border-b border-zinc-800/80 pb-6">
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <Settings className="h-4 w-4 text-amber-400" />
          <span>{BRAND_NAME}</span>
        </div>
        <h1 className="font-display-serif text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
          Settings
        </h1>
        <p className="text-sm text-zinc-400">
          Sesuaikan tampilan, audio opening, sinkronisasi Cloud Firebase, dan penyimpanan browser.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Theme & Accent */}
        <section className="space-y-5 rounded-xl border border-zinc-800/80 bg-[#101014] p-5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Tema & Warna Aplikasi</h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Berlaku serentak di Dashboard, menu library, dan Music Visualizer.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-lg border border-zinc-800 bg-zinc-950 p-1">
            <button
              type="button"
              aria-pressed={state.themeMode === "dark"}
              onClick={() => onThemeModeChange("dark")}
              className={`inline-flex h-9 items-center justify-center gap-2 rounded-md text-xs font-medium transition-colors ${
                state.themeMode === "dark"
                  ? "bg-zinc-800 text-amber-200"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              <span>Mode Gelap</span>
            </button>
            <button
              type="button"
              aria-pressed={state.themeMode === "light"}
              onClick={() => onThemeModeChange("light")}
              className={`inline-flex h-9 items-center justify-center gap-2 rounded-md text-xs font-medium transition-colors ${
                state.themeMode === "light"
                  ? "bg-zinc-800 text-amber-200"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              <span>Mode Terang</span>
            </button>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-zinc-300">
              Warna Aksen ({THEME_ACCENTS.length} pilihan)
            </div>
            <div className="grid grid-cols-7 gap-2">
              {THEME_ACCENTS.map((accent) => {
                const selected = state.themeAccent === accent.id;
                return (
                  <button
                    key={accent.id}
                    type="button"
                    title={accent.name}
                    aria-label={`Warna tema ${accent.name}`}
                    aria-pressed={selected}
                    onClick={() => onThemeAccentChange(accent.id)}
                    style={{ backgroundColor: accent.swatch }}
                    className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform hover:scale-110 ${
                      selected ? "scale-110 border-white shadow-md" : "border-transparent"
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5 stroke-[3] text-white" />}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Opening Sound & Display */}
        <section className="space-y-5 rounded-xl border border-zinc-800/80 bg-[#101014] p-5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Musik Opening & Layar</h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Preferensi suara opening tersimpan permanen meski halaman dimuat ulang.
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950/70 px-3.5 py-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-100">Suara Opening (5 detik)</div>
              <div className="truncate text-[11px] text-zinc-400">
                {openingSoundName ?? "Default: Guitar Jingle Hard Rock"}
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleOpeningSound}
              aria-pressed={openingSoundEnabled}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors ${
                openingSoundEnabled
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                  : "border-zinc-700 bg-zinc-900 text-zinc-400"
              }`}
            >
              {openingSoundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              <span>{openingSoundEnabled ? "Aktif" : "Mati"}</span>
            </button>
          </div>

          <input
            ref={openingRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.webm"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportOpeningSound(f);
              e.target.value = "";
            }}
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openingRef.current?.click()}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <Music2 className="h-3.5 w-3.5 text-amber-400" />
              <span>{openingSoundName ? "Ganti Audio" : "Upload Audio"}</span>
            </button>
            <button
              type="button"
              onClick={onReplayOpening}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <Play className="h-3 w-3 fill-current text-amber-400" />
              <span>Putar Intro</span>
            </button>
            {openingSoundName && (
              <button
                type="button"
                onClick={onClearOpeningSound}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-400 hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div className="border-t border-zinc-800/70 pt-4">
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5 text-amber-400" />
              )}
              <span>{isFullscreen ? "Keluar Layar Penuh" : "Aktifkan Layar Penuh"}</span>
            </button>
          </div>
        </section>

        {/* Cloud Sync */}
        <section className="rounded-xl border border-zinc-800/80 bg-[#101014] p-5">
          <h2 className="mb-3 text-sm font-semibold text-zinc-100">
            Sinkronisasi Cloud Firebase
          </h2>
          <CloudSyncPanel
            currentState={state}
            rawLyricsText={rawLyricsText}
            audioName={audioName}
            audioSizeBytes={audioSizeBytes}
            bgImageName={bgImageName}
            bgVideoName={bgVideoName}
            logoName={logoName}
            cloudProjects={cloudProjects}
            cloudSyncStatus={cloudSyncStatus}
            lastCloudSyncAt={lastCloudSyncAt}
            lastCloudOrigin={lastCloudOrigin}
            cloudSyncError={cloudSyncError}
            onSyncNow={onSyncCloudNow}
            onOpenCloudProject={(proj) => {
              onOpenCloudProject(proj);
              onNavigate("visualizer");
            }}
            onNotify={onNotify}
          />
        </section>

        {/* Storage & App Info */}
        <section className="space-y-4 rounded-xl border border-zinc-800/80 bg-[#101014] p-5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Penyimpanan Browser & Info Aplikasi</h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {BRAND_NAME} — {BRAND_TAGLINE}
            </p>
          </div>

          <div className="space-y-1.5 rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 text-xs text-zinc-300">
            <div className="flex justify-between">
              <span className="text-zinc-400">Terpakai</span>
              <span className="font-mono-num">
                {storageUsageBytes !== null ? formatAudioSize(storageUsageBytes) : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Sisa Kapasitas</span>
              <span className="font-mono-num">
                {remainingBytes !== null ? `±${formatAudioSize(remainingBytes)}` : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">Kompatibilitas Data Lama</span>
              <span className="text-emerald-400">Aktif (Non-destruktif)</span>
            </div>
          </div>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 text-xs font-medium text-red-300 hover:bg-red-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Bersihkan Data Lokal Browser</span>
            </button>
          ) : (
            <div className="space-y-2.5 rounded-lg border border-red-500/40 bg-red-500/10 p-3">
              <p className="text-xs text-red-200">
                Yakin ingin menghapus seluruh proyek lokal, sesi, dan media tersimpan di browser ini?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void onClearBrowserData();
                    setConfirmClear(false);
                  }}
                  className="inline-flex h-8 items-center rounded-md bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-500"
                >
                  Ya, Bersihkan
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="inline-flex h-8 items-center rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-200 hover:bg-zinc-800"
                >
                  Batal
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
