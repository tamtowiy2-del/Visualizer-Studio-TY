import { CheckCircle2, CircleDot, Download, Film, Loader2, Square, X, Zap } from "lucide-react";
import type { CachedEmotionalRender, EmotionalProjectState } from "../../../types/phase2";
import type {
  EmotionalExportCapabilities,
  EmotionalExportMode,
  EmotionalExportProgress,
} from "../../../utils/emotionalExport";
import { formatTime } from "../../../utils/lrc";

interface EmotionalExportModalProps {
  open: boolean;
  project: EmotionalProjectState;
  exportMode: EmotionalExportMode;
  onChangeMode: (mode: EmotionalExportMode) => void;
  capabilities: EmotionalExportCapabilities;
  visualDuration: number;
  hasAudio: boolean;
  audioName: string | null;
  isExporting: boolean;
  activeRunMode: EmotionalExportMode;
  exportProgress: EmotionalExportProgress | null;
  exportError: string | null;
  downloadUrl: string | null;
  downloadInfo: CachedEmotionalRender | null;
  hasValidCachedRender: boolean;
  onStartExport: (mode: EmotionalExportMode, forceRerender?: boolean) => void;
  onStopEarly: () => void;
  onCancel: () => void;
  onClose: () => void;
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function EmotionalExportModal({
  open,
  project,
  exportMode,
  onChangeMode,
  capabilities,
  visualDuration,
  hasAudio,
  audioName,
  isExporting,
  activeRunMode,
  exportProgress,
  exportError,
  downloadUrl,
  downloadInfo,
  hasValidCachedRender,
  onStartExport,
  onStopEarly,
  onCancel,
  onClose,
}: EmotionalExportModalProps) {
  if (!open) return null;

  const isRealtimeActive =
    isExporting &&
    (activeRunMode === "record" || exportProgress?.engineLabel === "Rekam Real-Time");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export & Rekam Video Emotional"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-4"
    >
      <div className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-2xl border border-zinc-800 bg-[#101014] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2 min-w-0">
            <Film className="h-4 w-4 shrink-0 text-amber-400" />
            <h2 className="truncate text-sm font-semibold text-zinc-100">
              Export & Rekam Video
            </h2>
          </div>
          <button
            type="button"
            aria-label="Tutup dialog export"
            disabled={isExporting}
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 text-zinc-400 hover:text-zinc-100 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {/* Summary strip */}
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-2.5 text-center text-[11px]">
            <div>
              <div className="text-zinc-500">Format</div>
              <div className="mt-0.5 font-mono-num font-semibold text-zinc-100">
                {project.aspectRatio} · {project.resolution}
              </div>
            </div>
            <div>
              <div className="text-zinc-500">Durasi</div>
              <div className="mt-0.5 font-mono-num font-semibold text-amber-300">
                {formatTime(visualDuration)}
              </div>
            </div>
            <div>
              <div className="text-zinc-500">Audio</div>
              <div className="mt-0.5 truncate px-1 font-medium text-zinc-200" title={audioName ?? "Tanpa audio"}>
                {hasAudio ? "Terhubung" : "Tanpa audio"}
              </div>
            </div>
          </div>

          {/* Mode Selection (hidden while actively exporting) */}
          {!isExporting && (
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-zinc-400">Pilih Metode Pembuatan Video</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  data-testid="emo-export-mode-auto"
                  onClick={() => onChangeMode("auto")}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                    exportMode === "auto"
                      ? "border-amber-500/70 bg-amber-500/10"
                      : "border-zinc-800 bg-zinc-950/50 hover:border-zinc-600"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
                    <Zap className="h-3.5 w-3.5 text-amber-400" />
                    <span>Export Cepat</span>
                  </div>
                  <p className="text-[11px] leading-snug text-zinc-400">
                    Render otomatis MP4/WebM{capabilities.webCodecs ? " (WebCodecs)" : ""} dan otomatis beralih ke Rekam Real-Time jika tidak didukung.
                  </p>
                </button>

                <button
                  type="button"
                  data-testid="emo-export-mode-record"
                  onClick={() => onChangeMode("record")}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                    exportMode === "record"
                      ? "border-red-500/70 bg-red-500/10"
                      : "border-zinc-800 bg-zinc-950/50 hover:border-zinc-600"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
                    <CircleDot className="h-3.5 w-3.5 text-red-400" />
                    <span>Rekam Video (Real-Time)</span>
                  </div>
                  <p className="text-[11px] leading-snug text-zinc-400">
                    Merekam langsung kanvas seperti Music Visualizer ({capabilities.preferredRecordExt.toUpperCase()}). Mendukung Stop & Simpan.
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* Active Progress / Recording */}
          {isExporting && (
            <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-zinc-100">
                  {isRealtimeActive ? (
                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
                  ) : (
                    <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                  )}
                  <span className="font-medium">
                    {isRealtimeActive
                      ? "Merekam video secara langsung..."
                      : `Merender video (${exportProgress?.engineLabel ?? "Otomatis"})...`}
                  </span>
                </div>
                <span className="font-mono-num font-semibold text-amber-300">
                  {exportProgress?.percent ?? 0}%
                </span>
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={`h-full transition-[width] duration-150 ${
                    isRealtimeActive ? "bg-red-500" : "bg-amber-500"
                  }`}
                  style={{ width: `${Math.max(2, exportProgress?.percent ?? 0)}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span className="font-mono-num">
                  {formatTime(exportProgress?.elapsedSec ?? 0)} / {formatTime(exportProgress?.durationSec ?? visualDuration)}
                </span>
                <span>
                  {exportProgress?.phase === "finalizing"
                    ? "Menyusun file video..."
                    : exportProgress?.phase === "preparing"
                      ? "Menyiapkan media & audio..."
                      : "Jangan tutup halaman ini"}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                {isRealtimeActive && (
                  <button
                    type="button"
                    data-testid="emo-stop-record-btn"
                    onClick={onStopEarly}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-zinc-950 hover:bg-amber-500"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    <span>Stop & Simpan</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="emo-cancel-export-btn"
                  onClick={onCancel}
                  className="inline-flex h-8 items-center rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-red-300 hover:border-red-500/50"
                >
                  Batalkan
                </button>
              </div>
            </div>
          )}

          {/* Error Box with Direct Real-Time Recording Fallback */}
          {!isExporting && exportError && (
            <div className="space-y-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
              <p>{exportError}</p>
              {capabilities.mediaRecorder && (
                <button
                  type="button"
                  onClick={() => onStartExport("record", true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-400/50 bg-red-500/20 px-3 text-[11px] font-semibold text-red-100 hover:bg-red-500/30"
                >
                  <CircleDot className="h-3.5 w-3.5" />
                  <span>Coba Rekam Video (Real-Time)</span>
                </button>
              )}
            </div>
          )}

          {/* Ready Preview & Download */}
          {!isExporting && downloadUrl && downloadInfo && (
            <div className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Video siap diunduh!</span>
              </div>
              <video
                src={downloadUrl}
                controls
                playsInline
                className="max-h-[240px] w-full rounded-lg border border-zinc-800 bg-black object-contain"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-300">
                <div className="min-w-0 flex-1 space-y-0.5 font-mono-num">
                  <div className="truncate font-semibold text-zinc-100">{downloadInfo.filename}</div>
                  <div className="text-[10px] text-zinc-400">
                    {downloadInfo.width}×{downloadInfo.height} · {downloadInfo.durationSec.toFixed(1)} dtk · {formatFileSize(downloadInfo.blob.size)}
                  </div>
                </div>
                <a
                  href={downloadUrl}
                  download={downloadInfo.filename}
                  data-testid="emo-download-file-link"
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-zinc-950 hover:bg-amber-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh File</span>
                </a>
              </div>
            </div>
          )}

          {/* Action Footer */}
          {!isExporting && (
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-800/80 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 items-center rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Tutup
              </button>
              {hasValidCachedRender && (
                <button
                  type="button"
                  onClick={() => onStartExport(exportMode, true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/10 px-3.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
                >
                  {exportMode === "record" ? (
                    <CircleDot className="h-3.5 w-3.5" />
                  ) : (
                    <Zap className="h-3.5 w-3.5" />
                  )}
                  <span>{exportMode === "record" ? "Rekam Ulang" : "Render Ulang"}</span>
                </button>
              )}
              <button
                type="button"
                data-testid="emo-start-export-btn"
                onClick={() => onStartExport(exportMode, !hasValidCachedRender)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold transition-colors ${
                  exportMode === "record"
                    ? "bg-red-600 text-white hover:bg-red-500"
                    : "bg-amber-600 text-zinc-950 hover:bg-amber-500"
                }`}
              >
                {hasValidCachedRender ? (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    <span>Unduh Video</span>
                  </>
                ) : exportMode === "record" ? (
                  <>
                    <CircleDot className="h-3.5 w-3.5" />
                    <span>Mulai Rekam Video</span>
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    <span>Mulai Export Video</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
