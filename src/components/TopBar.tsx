import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  Clapperboard,
  Clock,
  Download,
  FileText,
  FolderArchive,
  FolderOpen,
  LayoutGrid,
  Loader2,
  Maximize2,
  Music2,
  Package,
  Play,
  Plus,
  Save,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { DEFAULT_LOGO_URL } from "../constants/presets";
import type { AspectRatio, StudioState, ThemeAccentId, ThemeMode } from "../types/studio";
import type { CloudProjectRecord } from "../utils/cloudSync";
import {
  evaluateAudioStorageFit,
  formatAudioSize,
} from "../utils/projectAudio";
import { formatStorageBytes, type SavedLibraryProject } from "../utils/studioStorage";
import { CloudSyncPanel } from "./CloudSyncPanel";
import { PWAInstallButton } from "./PWAInstallButton";
import { ThemePopover } from "./ThemePopover";

interface TopBarProps {
  aspectRatio: AspectRatio;
  isFullscreen: boolean;
  themeMode: ThemeMode;
  themeAccent: ThemeAccentId;
  saveStatus: "idle" | "saving" | "saved" | "error";
  lastSavedAt: number | null;
  savedProjects: SavedLibraryProject[];
  openingSoundName: string | null;
  openingSoundEnabled?: boolean;
  onToggleOpeningSound?: () => void;
  onAspectRatioChange: (ratio: AspectRatio) => void;
  onImportAudio: (file: File) => void;
  onImportLyrics: (file: File) => void;
  onBackToDashboard?: () => void;
  onOpenVideoEditor?: () => void;
  onImportOpeningSound: (file: File) => void;
  onClearOpeningSound: () => void;
  onReplayOpening: () => void;
  onSaveProject: () => void;
  onLoadProject: (file: File) => void;
  onSaveNamedProject: (name: string) => Promise<void>;
  onOpenNamedProject: (id: string) => Promise<void>;
  onDeleteNamedProject: (id: string) => Promise<void>;
  onClearBrowserData: () => Promise<void>;
  onThemeModeChange: (mode: ThemeMode) => void;
  onThemeAccentChange: (accent: ThemeAccentId) => void;
  onToggleFullscreen: () => void;
  onOpenGuide: () => void;
  onOpenExport: () => void;
  onOpenContentPackage?: () => void;
  includeAudioInProject?: boolean;
  onToggleIncludeAudio?: (include: boolean) => void;
  audioFileName?: string | null;
  audioFileSizeBytes?: number;
  storageQuotaBytes?: number | null;
  storageUsageBytes?: number | null;
  audioAlreadyDeduplicated?: boolean;
  onOpenProjectLibrary?: () => void;
  cloudState?: StudioState;
  cloudRawLyricsText?: string;
  cloudBgImageName?: string | null;
  cloudBgVideoName?: string | null;
  cloudLogoName?: string | null;
  cloudProjects?: CloudProjectRecord[];
  cloudSyncStatus?: "idle" | "syncing" | "synced" | "error";
  lastCloudSyncAt?: number | null;
  lastCloudOrigin?: string | null;
  cloudSyncError?: string | null;
  onSyncCloudNow?: () => Promise<void>;
  onOpenCloudProject?: (project: CloudProjectRecord) => void;
  onCloudNotify?: (msg: string) => void;
}

const ASPECT_RATIOS: Array<{ id: AspectRatio; label: string; desc: string }> = [
  { id: "16:9", label: "16:9", desc: "YouTube" },
  { id: "9:16", label: "9:16", desc: "TikTok / Reels" },
  { id: "1:1", label: "1:1", desc: "Feed" },
];

export function TopBar({
  aspectRatio,
  isFullscreen,
  themeMode,
  themeAccent,
  saveStatus,
  lastSavedAt,
  savedProjects,
  openingSoundName,
  openingSoundEnabled = true,
  onToggleOpeningSound,
  onBackToDashboard,
  onOpenVideoEditor,
  onAspectRatioChange,
  onImportAudio,
  onImportLyrics,
  onImportOpeningSound,
  onClearOpeningSound,
  onReplayOpening,
  onSaveProject,
  onLoadProject,
  onSaveNamedProject,
  onOpenNamedProject,
  onDeleteNamedProject,
  onClearBrowserData,
  onThemeModeChange,
  onThemeAccentChange,
  onToggleFullscreen,
  onOpenGuide,
  onOpenExport,
  onOpenContentPackage,
  includeAudioInProject = false,
  onToggleIncludeAudio,
  audioFileName = null,
  audioFileSizeBytes = 0,
  storageQuotaBytes = null,
  storageUsageBytes = null,
  audioAlreadyDeduplicated = false,
  onOpenProjectLibrary,
  cloudState,
  cloudRawLyricsText = "",
  cloudBgImageName = null,
  cloudBgVideoName = null,
  cloudLogoName = null,
  cloudProjects = [],
  cloudSyncStatus = "idle",
  lastCloudSyncAt = null,
  lastCloudOrigin = null,
  cloudSyncError = null,
  onSyncCloudNow,
  onOpenCloudProject,
  onCloudNotify,
}: TopBarProps) {
  const audioInputRef = useRef<HTMLInputElement>(null);
  const lyricsInputRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);
  const openingSoundInputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const [libraryOpen, setLibraryOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [isSavingNamed, setIsSavingNamed] = useState(false);

  useEffect(() => {
    if (!libraryOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setLibraryOpen(false);
      }
    };
    window.addEventListener("mousedown", onDocClick);
    return () => window.removeEventListener("mousedown", onDocClick);
  }, [libraryOpen]);

  const handleSaveNamedSubmit = async () => {
    const trimmed = newProjectName.trim();
    setIsSavingNamed(true);
    try {
      await onSaveNamedProject(trimmed || `Proyek ${new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`);
      setNewProjectName("");
    } finally {
      setIsSavingNamed(false);
    }
  };

  const hasCurrentAudio = Boolean(audioFileName && audioFileSizeBytes > 0);
  const libraryFit = hasCurrentAudio
    ? evaluateAudioStorageFit({
        fileSizeBytes: audioFileSizeBytes,
        mode: "library",
        quotaBytes: storageQuotaBytes,
        usageBytes: storageUsageBytes,
        alreadyDeduplicated: audioAlreadyDeduplicated,
      })
    : null;
  const jsonFit = hasCurrentAudio
    ? evaluateAudioStorageFit({
        fileSizeBytes: audioFileSizeBytes,
        mode: "json",
      })
    : null;
  const remainingStorageBytes =
    typeof storageQuotaBytes === "number" &&
    storageQuotaBytes > 0 &&
    typeof storageUsageBytes === "number" &&
    storageUsageBytes >= 0
      ? Math.max(0, storageQuotaBytes - storageUsageBytes)
      : null;

  return (
    <header className="studio-topbar sticky top-0 z-40 flex shrink-0 flex-col gap-1.5 border-b border-zinc-800/80 bg-[#0d0d11] px-2 py-1.5 sm:px-4 sm:py-2 lg:flex-row lg:flex-nowrap lg:items-center lg:justify-between lg:gap-2 lg:px-4 lg:py-2 xl:px-5">
      {/* Row 1 on mobile (lg:contents flattens Brand & Utilities into the desktop single row) */}
      <div className="flex w-full items-center justify-between gap-1.5 lg:contents">
        {/* Brand Wordmark & Return to Dashboard */}
        <div className="flex min-w-0 shrink items-center gap-1.5 sm:gap-2 lg:order-1 lg:shrink-0">
          {onBackToDashboard && (
            <button
              type="button"
              data-testid="back-to-dashboard-btn"
              onClick={onBackToDashboard}
              title="Kembali ke Dashboard TY MUSIC STUDIO"
              aria-label="Kembali ke Dashboard"
              className="inline-flex h-7.5 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border border-zinc-800 bg-zinc-900 px-1.5 text-[11px] font-medium text-zinc-300 transition-colors hover:border-amber-500/50 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:h-8.5 sm:px-2.5"
            >
              <LayoutGrid className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden xl:inline">Dashboard</span>
            </button>
          )}
          {onOpenVideoEditor && (
            <button
              type="button"
              data-testid="switch-to-video-editor-btn"
              onClick={onOpenVideoEditor}
              title="Buka Professional Video Editor Mode"
              aria-label="Buka Video Editor Mode"
              className="inline-flex h-7.5 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border border-sky-500/40 bg-sky-950/50 px-1.5 text-[11px] font-semibold text-sky-300 transition-colors hover:bg-sky-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 sm:h-8.5 sm:px-2.5"
            >
              <Clapperboard className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Video Editor</span>
            </button>
          )}
          <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-amber-500/40 bg-white shadow-sm sm:h-8 sm:w-8">
            <img
              src={DEFAULT_LOGO_URL}
              alt="TY MUSIC STUDIO"
              className="h-full w-full object-contain p-0.5"
            />
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate whitespace-nowrap text-[13px] font-semibold tracking-wide text-zinc-100 sm:text-base">
              TY MUSIC STUDIO
            </h1>
            <span
              data-testid="autosave-status"
              title={
                lastSavedAt
                  ? `Tersimpan otomatis pukul ${new Date(lastSavedAt).toLocaleTimeString("id-ID")}`
                  : "Perubahan & file disimpan otomatis di browser"
              }
              className="hidden items-center gap-1 rounded border border-zinc-800 bg-zinc-900/70 px-1.5 py-0.5 text-[10px] text-zinc-400 sm:inline-flex lg:hidden 2xl:inline-flex"
            >
              {saveStatus === "saving" ? (
                <>
                  <Loader2 className="h-2.5 w-2.5 animate-spin text-amber-400" />
                  <span>Menyimpan...</span>
                </>
              ) : saveStatus === "saved" ? (
                <>
                  <Check className="h-2.5 w-2.5 text-emerald-400" />
                  <span className="text-emerald-300/90">Tersimpan</span>
                </>
              ) : (
                <>
                  <Clock className="h-2.5 w-2.5 text-zinc-500" />
                  <span>Auto-Simpan</span>
                </>
              )}
            </span>
          </div>
        </div>

        {/* Right Utility Cluster (stays in top-right corner on BOTH mobile Row 1 and desktop) */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 lg:order-3">
          <ThemePopover
            themeMode={themeMode}
            themeAccent={themeAccent}
            onChangeMode={onThemeModeChange}
            onChangeAccent={onThemeAccentChange}
          />

          <PWAInstallButton />

          <button
            type="button"
            title="Panduan Penggunaan & Fungsi"
            aria-label="Buka panduan penggunaan"
            data-testid="open-guide-btn"
            onClick={onOpenGuide}
            className="inline-flex h-7.5 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-zinc-800 bg-zinc-900 px-2 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-600 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:h-8.5 sm:px-2.5"
          >
            <BookOpen className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden xl:inline">Panduan</span>
          </button>

          <button
            type="button"
            title={isFullscreen ? "Mode Layar Penuh Wajib Aktif" : "Aktifkan Layar Penuh (F)"}
            aria-label={isFullscreen ? "Mode layar penuh wajib aktif" : "Aktifkan layar penuh"}
            onClick={onToggleFullscreen}
            className="flex h-7.5 w-7.5 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 transition-colors hover:border-zinc-600 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:h-8.5 sm:w-8.5"
          >
            {isFullscreen ? (
              <Maximize2 className="h-3.5 w-3.5 text-amber-400" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>

          {onToggleOpeningSound && (
            <button
              type="button"
              data-testid="opening-sound-toggle-btn"
              aria-pressed={openingSoundEnabled}
              aria-label={openingSoundEnabled ? "Matikan musik opening" : "Aktifkan musik opening"}
              title={
                openingSoundEnabled
                  ? "Musik Opening: AKTIF (tersimpan permanen) — klik untuk mematikan"
                  : "Musik Opening: MATI (tersimpan permanen) — klik untuk mengaktifkan"
              }
              onClick={onToggleOpeningSound}
              className={`inline-flex h-7.5 w-7.5 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-0 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:h-8.5 sm:w-auto sm:px-2 ${
                openingSoundEnabled
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                  : "border-zinc-700/80 bg-zinc-900 text-zinc-500 hover:border-zinc-600 hover:text-zinc-300"
              }`}
            >
              {openingSoundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-zinc-500" />
              )}
              <span className="hidden 2xl:inline">
                Opening {openingSoundEnabled ? "ON" : "OFF"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2 on mobile: Media Imports, Proyek, Aspect Ratio, ZIP & Export */}
      <div className="flex w-full flex-nowrap items-center justify-between gap-1 max-[385px]:gap-0.5 sm:gap-1.5 lg:order-2 lg:ml-auto lg:w-auto lg:justify-end xl:gap-2">
        <input
          ref={audioInputRef}
          type="file"
          accept=".mp3,.wav,.m4a,.ogg,.webm,.flac,audio/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportAudio(file);
            e.target.value = "";
          }}
        />
        <input
          ref={lyricsInputRef}
          type="file"
          accept=".lrc,.txt,text/plain"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportLyrics(file);
            e.target.value = "";
          }}
        />
        <input
          ref={projectInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onLoadProject(file);
            e.target.value = "";
          }}
        />

        <button
          type="button"
          onClick={() => audioInputRef.current?.click()}
          className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-zinc-700/80 bg-zinc-900 px-1.5 text-[10.5px] font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 max-[385px]:gap-0.5 max-[385px]:px-1 max-[385px]:text-[10px] sm:h-8.5 sm:gap-1.5 sm:px-2.5 sm:text-xs xl:px-3"
        >
          <Music2 className="h-3 w-3 shrink-0 text-amber-400 sm:h-3.5 sm:w-3.5" />
          <span className="hidden sm:inline lg:hidden 2xl:inline">Import Audio</span>
          <span className="sm:hidden lg:inline 2xl:hidden">Audio</span>
        </button>

        <button
          type="button"
          onClick={() => lyricsInputRef.current?.click()}
          className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-zinc-700/80 bg-zinc-900 px-1.5 text-[10.5px] font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 max-[385px]:gap-0.5 max-[385px]:px-1 max-[385px]:text-[10px] sm:h-8.5 sm:gap-1.5 sm:px-2.5 sm:text-xs xl:px-3"
        >
          <FileText className="h-3 w-3 shrink-0 text-zinc-400 sm:h-3.5 sm:w-3.5" />
          <span className="hidden sm:inline lg:hidden 2xl:inline">Import Lirik</span>
          <span className="sm:hidden lg:inline 2xl:hidden">Lirik</span>
        </button>

        {/* Saved Projects Library Popover */}
        <div className="relative shrink-0" ref={popoverRef}>
          <button
            type="button"
            aria-expanded={libraryOpen}
            onClick={() => {
              setLibraryOpen((o) => {
                const next = !o;
                if (next && onOpenProjectLibrary) onOpenProjectLibrary();
                return next;
              });
            }}
            className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border border-zinc-700/80 bg-zinc-900 px-1.5 text-[10.5px] font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 max-[385px]:gap-0.5 max-[385px]:px-1 max-[385px]:text-[10px] sm:h-8.5 sm:gap-1.5 sm:px-2.5 sm:text-xs"
          >
            <FolderArchive className="h-3 w-3 shrink-0 text-amber-400 sm:h-3.5 sm:w-3.5" />
            <span>Proyek</span>
            {savedProjects.length > 0 && (
              <span className="hidden rounded bg-zinc-800 px-1 font-mono-num text-[10px] text-amber-300 sm:inline">
                {savedProjects.length}
              </span>
            )}
          </button>

          {libraryOpen && (
            <div className="fixed inset-x-3 top-auto z-50 mt-2 max-h-[75dvh] overflow-y-auto rounded-xl border border-zinc-800 bg-[#121217] p-3 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 sm:mt-0 sm:w-80">
              <div className="mb-2.5 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold text-zinc-100">Penyimpanan Proyek</h3>
                  <p className="text-[10px] text-zinc-400">
                    Menyimpan visualizer, background, logo, lirik & pengaturan
                  </p>
                </div>
              </div>

              {cloudState && onOpenCloudProject && onCloudNotify && (
                <CloudSyncPanel
                  currentState={cloudState}
                  rawLyricsText={cloudRawLyricsText}
                  audioName={audioFileName}
                  audioSizeBytes={audioFileSizeBytes}
                  bgImageName={cloudBgImageName}
                  bgVideoName={cloudBgVideoName}
                  logoName={cloudLogoName}
                  cloudProjects={cloudProjects}
                  cloudSyncStatus={cloudSyncStatus}
                  lastCloudSyncAt={lastCloudSyncAt}
                  lastCloudOrigin={lastCloudOrigin}
                  cloudSyncError={cloudSyncError}
                  onSyncNow={onSyncCloudNow ?? (async () => {})}
                  onOpenCloudProject={(proj) => {
                    onOpenCloudProject(proj);
                    setLibraryOpen(false);
                  }}
                  onNotify={onCloudNotify}
                />
              )}

              {/* Include Audio in Project Toggle + Size & Storage Quota */}
              {onToggleIncludeAudio && (
                <div className="mb-2.5 rounded-lg border border-zinc-800/90 bg-zinc-950/70 p-2.5">
                  <label className="flex cursor-pointer items-start gap-2">
                    <input
                      type="checkbox"
                      data-testid="include-audio-toggle"
                      checked={includeAudioInProject}
                      onChange={(e) => onToggleIncludeAudio(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 accent-amber-500"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold text-zinc-200">
                        Include Audio in Project
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-zinc-400">
                        {hasCurrentAudio ? (
                          <>
                            <span className="font-mono-num text-zinc-200">
                              {formatAudioSize(audioFileSizeBytes)}
                            </span>
                            {" · "}
                            <span className="truncate">{audioFileName}</span>
                          </>
                        ) : (
                          "Belum ada file audio aktif untuk disertakan."
                        )}
                      </p>
                    </div>
                  </label>

                  {remainingStorageBytes !== null && (
                    <p
                      data-testid="storage-remaining-info"
                      className="mt-1.5 font-mono-num text-[10px] text-zinc-500"
                    >
                      Sisa ruang browser: ±{formatAudioSize(remainingStorageBytes)}
                    </p>
                  )}

                  {includeAudioInProject && hasCurrentAudio && libraryFit?.message && (
                    <p
                      className={`mt-1.5 text-[10px] leading-snug ${
                        libraryFit.level === "blocked"
                          ? "text-red-300"
                          : libraryFit.level === "warning"
                            ? "text-amber-300"
                            : "text-emerald-300"
                      }`}
                    >
                      {libraryFit.message}
                    </p>
                  )}

                  {includeAudioInProject &&
                    hasCurrentAudio &&
                    jsonFit &&
                    jsonFit.level !== "ok" &&
                    jsonFit.message && (
                      <p
                        className={`mt-1 text-[10px] leading-snug ${
                          jsonFit.level === "blocked" ? "text-red-300" : "text-amber-300"
                        }`}
                      >
                        {jsonFit.message}
                      </p>
                    )}

                  {!includeAudioInProject && (
                    <p className="mt-1 text-[10px] leading-snug text-zinc-500">
                      Hanya pengaturan, lirik & referensi nama audio yang disimpan (hemat ruang).
                    </p>
                  )}
                </div>
              )}

              {/* Save new named snapshot */}
              <div className="mb-3 flex gap-1.5">
                <input
                  type="text"
                  value={newProjectName}
                  placeholder="Nama proyek baru..."
                  onChange={(e) => setNewProjectName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleSaveNamedSubmit();
                  }}
                  className="h-8 min-w-0 flex-1 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={isSavingNamed}
                  onClick={() => void handleSaveNamedSubmit()}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-amber-600 px-2.5 text-xs font-semibold text-zinc-950 hover:bg-amber-500 disabled:opacity-60"
                >
                  {isSavingNamed ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  <span>Simpan</span>
                </button>
              </div>

              {/* Saved Browser Projects List */}
              <div className="mb-3 max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
                {savedProjects.length === 0 ? (
                  <p className="rounded-md border border-dashed border-zinc-800 px-3 py-4 text-center text-[11px] text-zinc-500">
                    Belum ada proyek tersimpan. Sesi aktif Anda tetap tersimpan otomatis.
                  </p>
                ) : (
                  savedProjects.map((proj) => (
                    <div
                      key={proj.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800/90 bg-zinc-950/70 px-2.5 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          void onOpenNamedProject(proj.id);
                          setLibraryOpen(false);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-xs font-medium text-zinc-100 hover:text-amber-300">
                          {proj.name}
                        </div>
                        <div className="mt-0.5 truncate text-[10px] text-zinc-500">
                          {new Date(proj.updatedAt).toLocaleString("id-ID", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}{" "}
                          · {formatStorageBytes(proj.totalBytes)}
                          {proj.hasAudio ? " · Audio" : " · Tanpa Audio"}
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus proyek ${proj.name}`}
                        onClick={() => void onDeleteNamedProject(proj.id)}
                        className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Custom Opening Sound (5s Intro) */}
              <div className="mb-2.5 rounded-lg border border-zinc-800/90 bg-zinc-950/60 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-200">
                      <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                      <span>Suara Opening (5 dtk)</span>
                    </div>
                    <p className="mt-0.5 truncate text-[10px] text-zinc-500">
                      {openingSoundName ?? "Default: Guitar Jingle Hard Rock"}
                    </p>
                  </div>
                  <button
                    type="button"
                    title="Putar ulang animasi opening 5 detik"
                    onClick={() => {
                      setLibraryOpen(false);
                      onReplayOpening();
                    }}
                    className="inline-flex h-6.5 shrink-0 items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 text-[10px] font-medium text-amber-300 hover:bg-amber-500/20"
                  >
                    <Play className="h-2.5 w-2.5 fill-current" />
                    <span>Uji</span>
                  </button>
                </div>
                <input
                  ref={openingSoundInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.webm"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onImportOpeningSound(file);
                    e.target.value = "";
                  }}
                />
                <div className="mt-2 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => openingSoundInputRef.current?.click()}
                    className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 text-[10px] font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <Music2 className="h-3 w-3 text-amber-400" />
                    <span>{openingSoundName ? "Ganti Musik Opening" : "Upload Musik Opening"}</span>
                  </button>
                  {openingSoundName && (
                    <button
                      type="button"
                      title="Kembalikan ke suara opening bawaan"
                      onClick={onClearOpeningSound}
                      className="inline-flex h-7 items-center justify-center rounded border border-zinc-700 bg-zinc-900 px-2 text-[10px] text-zinc-400 hover:bg-zinc-800 hover:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* JSON export/import & clear browser storage */}
              <div className="grid grid-cols-2 gap-1.5 border-t border-zinc-800/80 pt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onSaveProject();
                    setLibraryOpen(false);
                  }}
                  className="inline-flex h-7.5 items-center justify-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 text-[11px] text-zinc-200 hover:bg-zinc-800"
                >
                  <Save className="h-3 w-3" />
                  <span>Ekspor .JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    projectInputRef.current?.click();
                    setLibraryOpen(false);
                  }}
                  className="inline-flex h-7.5 items-center justify-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 text-[11px] text-zinc-200 hover:bg-zinc-800"
                >
                  <FolderOpen className="h-3 w-3" />
                  <span>Impor .JSON</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  void onClearBrowserData();
                  setLibraryOpen(false);
                }}
                className="mt-2 w-full rounded border border-red-500/25 bg-red-500/10 py-1.5 text-[10px] font-medium text-red-300 hover:bg-red-500/20"
              >
                Bersihkan Semua Data Tersimpan di Browser
              </button>
            </div>
          )}
        </div>

        {/* Aspect Ratio Segmented Selector */}
        <div
          role="group"
          aria-label="Rasio aspek kanvas"
          className="flex shrink-0 items-center rounded-md border border-zinc-800 bg-zinc-950 p-0.5"
        >
          {ASPECT_RATIOS.map((item) => {
            const active = aspectRatio === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.desc}
                aria-pressed={active}
                onClick={() => onAspectRatioChange(item.id)}
                className={`h-6 whitespace-nowrap rounded px-1 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 max-[385px]:px-[3px] sm:h-7 sm:px-2 sm:text-xs xl:px-2.5 ${
                  active
                    ? "bg-zinc-800 text-amber-200"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Content Package Export (ZIP) */}
        {onOpenContentPackage && (
          <button
            type="button"
            data-testid="open-content-package-btn"
            title="Export seluruh materi rilis ke dalam satu paket ZIP"
            aria-label="Buka Content Package Export"
            onClick={onOpenContentPackage}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-amber-500/40 bg-amber-500/10 px-0 text-xs font-medium text-amber-200 transition-colors hover:border-amber-400/70 hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:h-8.5 sm:w-auto sm:px-2.5"
          >
            <Package className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden xl:inline">Paket ZIP</span>
          </button>
        )}

        {/* Primary Action: Export Video (MP4) */}
        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-amber-600 px-1.5 text-[10.5px] font-semibold text-zinc-950 transition-colors hover:bg-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 max-[385px]:gap-0.5 max-[385px]:px-1 max-[385px]:text-[10px] sm:h-8.5 sm:gap-1.5 sm:px-3 sm:text-xs xl:px-3.5"
        >
          <Download className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
          <span className="hidden sm:inline lg:hidden 2xl:inline">Export Video (MP4)</span>
          <span className="sm:hidden lg:inline 2xl:hidden">Export</span>
        </button>
      </div>
    </header>
  );
}
