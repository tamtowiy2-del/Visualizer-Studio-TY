import { useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Minimize2,
  Share2,
  Square,
  Video,
  X,
  Zap,
} from "lucide-react";
import type {
  AspectRatio,
  ExportFps,
  ExportResolution,
  ExportSettings,
  ExportSpeedMode,
} from "../types/studio";
import type { FastExportProgress } from "../utils/fastVideoExport";
import { formatTime } from "../utils/lrc";
import {
  estimateExportSizeMb,
  getExportAudioBitrate,
  getExportBitrate,
  getExportDimensions,
} from "../utils/visualizerMath";

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMinimize: () => void;
  aspectRatio: AspectRatio;
  songTitle: string;
  artistName: string;
  settings: ExportSettings;
  onChangeSettings: (next: ExportSettings) => void;
  supportsNativeMp4: boolean;
  supportsFastExport: boolean;
  isRecording: boolean;
  fastExportProgress: FastExportProgress | null;
  recordingElapsed: number;
  recordedDuration: number;
  targetDuration: number;
  downloadUrl: string | null;
  downloadBlob: Blob | null;
  downloadFilename: string;
  exportError: string | null;
  onStartRecording: () => void;
  onStopRecording: () => void;
}

const RESOLUTIONS: Array<{ id: ExportResolution; label: string }> = [
  { id: "720p", label: "HD 720p" },
  { id: "1080p", label: "Full HD 1080p" },
  { id: "2k", label: "2K QHD (1440p)" },
  { id: "4k", label: "4K UHD (2160p)" },
];

const SOCIAL_PLATFORMS = [
  {
    id: "youtube",
    label: "YouTube",
    sub: "YouTube Studio",
    url: "https://studio.youtube.com/",
    color: "#ef4444",
    badge: "YT",
  },
  {
    id: "tiktok",
    label: "TikTok",
    sub: "Creator Upload",
    url: "https://www.tiktok.com/creator-center/upload",
    color: "#06b6d4",
    badge: "TT",
  },
  {
    id: "facebook",
    label: "Facebook",
    sub: "Reels / Video",
    url: "https://www.facebook.com/reels/create",
    color: "#3b82f6",
    badge: "FB",
  },
  {
    id: "instagram",
    label: "Instagram",
    sub: "Reels / Feed",
    url: "https://www.instagram.com/",
    color: "#ec4899",
    badge: "IG",
  },
] as const;

export function ExportModal({
  isOpen,
  onClose,
  onMinimize,
  aspectRatio,
  songTitle,
  artistName,
  settings,
  onChangeSettings,
  supportsNativeMp4,
  supportsFastExport,
  isRecording,
  fastExportProgress,
  recordingElapsed,
  recordedDuration,
  targetDuration,
  downloadUrl,
  downloadBlob,
  downloadFilename,
  exportError,
  onStartRecording,
  onStopRecording,
}: ExportModalProps) {
  const [copiedCaption, setCopiedCaption] = useState(false);

  if (!isOpen) return null;

  const dims = getExportDimensions(aspectRatio, settings.resolution);
  const bitrateMbps = Math.round(getExportBitrate(settings.resolution) / 1_000_000);
  const audioKbps = Math.round(getExportAudioBitrate(settings.resolution) / 1000);
  const estMb = estimateExportSizeMb(settings.resolution, targetDuration);
  const activeSpeedMode: ExportSpeedMode = settings.speedMode ?? "fast";

  const progressPct = fastExportProgress
    ? fastExportProgress.percent
    : targetDuration > 0
      ? Math.min(100, (recordingElapsed / targetDuration) * 100)
      : 0;

  const canWebShareFile = (() => {
    if (!downloadBlob || typeof navigator === "undefined" || !navigator.canShare) return false;
    try {
      const f = new File([downloadBlob], downloadFilename, {
        type: downloadBlob.type || "video/mp4",
      });
      return navigator.canShare({ files: [f] });
    } catch {
      return false;
    }
  })();

  const handleCopyCaption = async () => {
    const cleanTitle = (songTitle || "Video Visualizer").trim();
    const cleanArtist = (artistName || "TY MUSIC STUDIO").trim();
    const caption = `${cleanTitle} - ${cleanArtist}\n\n#TYMusicStudio #AudioVisualizer #Musik #LirikLagu`;
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2200);
    } catch {
      // Fallback safely ignored
    }
  };

  const handleNativeShare = async () => {
    if (!downloadBlob || !navigator.share) return;
    try {
      const file = new File([downloadBlob], downloadFilename, {
        type: downloadBlob.type || "video/mp4",
      });
      await navigator.share({
        title: songTitle || "TY Visualizer Studio",
        text: `${songTitle || "Visualizer"} - ${artistName || "TY MUSIC STUDIO"}`,
        files: [file],
      });
    } catch {
      // User cancelled share sheet
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="studio-scroll max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-zinc-800 bg-[#111116] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-800/80 pb-3.5">
          <div>
            <h2 id="export-dialog-title" className="text-base font-semibold text-zinc-100">
              Export Video (MP4)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {dims.width}×{dims.height} · {settings.fps} FPS · {bitrateMbps} Mbps · Audio{" "}
              {audioKbps} kbps
              {estMb >= 1 ? ` · ±${estMb.toFixed(0)} MB` : ""}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {isRecording && (
              <button
                type="button"
                title="Minimize ke Latar Belakang"
                aria-label="Minimize ke latar belakang"
                onClick={onMinimize}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-800"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Minimize</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Tutup dialog ekspor"
              disabled={isRecording}
              onClick={onClose}
              className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-4">
          {/* Speed / Background Render Mode */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Mode Perekaman
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isRecording}
                aria-pressed={activeSpeedMode === "fast"}
                onClick={() => onChangeSettings({ ...settings, speedMode: "fast" })}
                className={`rounded-md border px-3 py-2 text-left transition-colors disabled:opacity-50 ${
                  activeSpeedMode === "fast"
                    ? "border-amber-500/70 bg-amber-500/10 text-amber-200"
                    : "border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700"
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Zap className="h-3.5 w-3.5 text-amber-400" />
                  <span>Cepat (Latar Belakang)</span>
                </div>
                <div className="mt-0.5 text-[10px] text-zinc-400">
                  {supportsFastExport
                    ? "Lebih cepat dari real-time, tetap jalan di tab lain"
                    : "Otomatis beralih ke real-time jika WebCodecs terbatas"}
                </div>
              </button>

              <button
                type="button"
                disabled={isRecording}
                aria-pressed={activeSpeedMode === "realtime"}
                onClick={() => onChangeSettings({ ...settings, speedMode: "realtime" })}
                className={`rounded-md border px-3 py-2 text-left transition-colors disabled:opacity-50 ${
                  activeSpeedMode === "realtime"
                    ? "border-amber-500/70 bg-amber-500/10 text-amber-200"
                    : "border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700"
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Video className="h-3.5 w-3.5 text-zinc-400" />
                  <span>Real-Time</span>
                </div>
                <div className="mt-0.5 text-[10px] text-zinc-400">
                  Rekam sambil mendengarkan audio (termasuk efek mixer)
                </div>
              </button>
            </div>
          </div>

          {/* Resolution (720p, 1080p, 2K, 4K) */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Kualitas Resolusi
            </label>
            <div className="grid grid-cols-2 gap-2">
              {RESOLUTIONS.map((res) => {
                const active = settings.resolution === res.id;
                const d = getExportDimensions(aspectRatio, res.id);
                return (
                  <button
                    key={res.id}
                    type="button"
                    disabled={isRecording}
                    aria-pressed={active}
                    onClick={() => onChangeSettings({ ...settings, resolution: res.id })}
                    className={`rounded-md border px-3 py-2 text-left transition-colors disabled:opacity-50 ${
                      active
                        ? "border-amber-500/70 bg-amber-500/10 text-amber-200"
                        : "border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700"
                    }`}
                  >
                    <div className="text-xs font-semibold">{res.label}</div>
                    <div className="font-mono-num text-[11px] text-zinc-400">
                      {d.width}×{d.height}
                    </div>
                  </button>
                );
              })}
            </div>
            {(settings.resolution === "2k" || settings.resolution === "4k") && (
              <p className="mt-1.5 text-[11px] text-zinc-400">
                Resolusi tinggi membutuhkan performa GPU/CPU lebih besar agar proses render tetap cepat.
              </p>
            )}
          </div>

          {/* FPS */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Framerate Video
            </label>
            <div className="grid grid-cols-2 gap-2">
              {([30, 60] as ExportFps[]).map((fps) => {
                const active = settings.fps === fps;
                return (
                  <button
                    key={fps}
                    type="button"
                    disabled={isRecording}
                    aria-pressed={active}
                    onClick={() => onChangeSettings({ ...settings, fps })}
                    className={`rounded-md border px-3 py-2 text-left transition-colors disabled:opacity-50 ${
                      active
                        ? "border-amber-500/70 bg-amber-500/10 text-amber-200"
                        : "border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700"
                    }`}
                  >
                    <div className="font-mono-num text-xs font-semibold">{fps} FPS</div>
                    <div className="text-[11px] text-zinc-400">
                      {fps === 60 ? "Gerakan ekstra halus" : "Lebih cepat & stabil untuk 2K/4K"}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Native format status info */}
          <p className="rounded-md border border-zinc-800 bg-zinc-900/50 px-3 py-2 text-[11px] text-zinc-400">
            {supportsNativeMp4 || activeSpeedMode === "fast"
              ? "Format output aktif: MP4 (H.264 / AAC) dengan perbaikan header durasi otomatis agar terbaca penuh di semua perangkat."
              : "Format cadangan aktif: WebM dengan perbaikan metadata durasi otomatis."}
          </p>

          {exportError && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {exportError}
            </div>
          )}

          {isRecording && (
            <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-amber-200">
                  {fastExportProgress
                    ? fastExportProgress.phase === "preparing"
                      ? "Menyiapkan audio & kanvas..."
                      : fastExportProgress.phase === "finalizing"
                        ? `Mengemas file ${fastExportProgress.containerLabel}...`
                        : `Merender cepat di latar belakang (${fastExportProgress.speedMultiplier.toFixed(1)}×)`
                    : "Merekam visual & audio..."}
                </span>
                <span className="font-mono-num text-zinc-300">
                  {fastExportProgress
                    ? `${Math.round(progressPct)}%`
                    : `${formatTime(recordingElapsed)} / ${formatTime(targetDuration)}`}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full bg-amber-500 transition-[width] duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              {fastExportProgress ? (
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span className="font-mono-num">
                    Frame {fastExportProgress.renderedFrames} / {fastExportProgress.totalFrames}
                  </span>
                  <span className="font-mono-num">
                    Sisa ±{formatTime(Math.max(0, Math.ceil(fastExportProgress.etaSec)))}
                  </span>
                </div>
              ) : (
                <p className="text-[11px] text-zinc-400">
                  Biarkan tab ini tetap aktif hingga selesai atau klik Stop & Simpan lebih awal.
                </p>
              )}
            </div>
          )}

          {downloadUrl && !isRecording && (
            <div className="space-y-3">
              {/* Auto-download confirmation + fixed duration */}
              <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-emerald-200">
                    Video selesai & otomatis diunduh
                  </p>
                  <p className="truncate font-mono-num text-[11px] text-zinc-300">
                    {downloadFilename}
                    {recordedDuration > 0 ? ` · ${formatTime(recordedDuration)}` : ""}
                  </p>
                </div>
                <a
                  href={downloadUrl}
                  download={downloadFilename}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh Ulang</span>
                </a>
              </div>

              {/* Upload to Social Platforms */}
              <div className="space-y-2.5 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-zinc-200">
                      Upload Video ke Media Sosial
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      Pilih platform tujuan — video sudah tersimpan di perangkat & siap diunggah.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyCaption()}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] font-medium text-zinc-300 transition-colors hover:border-zinc-500 hover:text-zinc-100"
                  >
                    {copiedCaption ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        <span>Disalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Salin Judul</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {SOCIAL_PLATFORMS.map((platform) => (
                    <a
                      key={platform.id}
                      href={platform.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-left transition-colors hover:border-zinc-600 hover:bg-zinc-800/80"
                    >
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[10px] font-bold tracking-tight text-white"
                        style={{ backgroundColor: platform.color }}
                      >
                        {platform.badge}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-zinc-100">
                          {platform.label}
                        </div>
                        <div className="truncate text-[10px] text-zinc-400">{platform.sub}</div>
                      </div>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    </a>
                  ))}
                </div>

                {canWebShareFile && (
                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    className="inline-flex h-8.5 w-full items-center justify-center gap-1.5 rounded-md border border-amber-500/50 bg-amber-500/10 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/20"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Bagikan Langsung ke Aplikasi (Share)</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-zinc-800/80 pt-3.5">
          {!isRecording ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-zinc-800"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={onStartRecording}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-amber-600 px-4 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-500"
              >
                {activeSpeedMode === "fast" ? (
                  <Zap className="h-3.5 w-3.5" />
                ) : (
                  <Video className="h-3.5 w-3.5" />
                )}
                <span>{activeSpeedMode === "fast" ? "Mulai Render Cepat" : "Mulai Rekam"}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onMinimize}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Minimize ke Latar Belakang</span>
              </button>
              <button
                type="button"
                onClick={onStopRecording}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-red-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-red-500"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>{fastExportProgress ? "Batalkan" : "Stop & Simpan"}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
