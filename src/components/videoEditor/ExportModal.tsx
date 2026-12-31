import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Download,
  Film,
  History,
  ListPlus,
  Package,
  Pause,
  Pencil,
  Play,
  Square,
  Trash2,
  X,
} from "lucide-react";
import type {
  EditorAspectRatio,
  EditorAudioCodec,
  EditorExportFormat,
  EditorExportFps,
  EditorExportHistoryEntry,
  EditorExportQuality,
  EditorExportQueueJob,
  EditorExportResolution,
  EditorExportSettings,
  EditorFormatComposition,
  EditorVideoCodec,
  VideoEditorProject,
} from "../../types/videoEditor";
import type { EditorMediaElementEntry } from "../../canvas/renderVideoEditor";
import {
  exportThreeFormatPackageZip,
  exportVideoEditorOutput,
  probeExportCapabilities,
  triggerBlobDownload,
  type ExportCapabilities,
  type ExportProgressState,
} from "../../utils/videoEditorExport";
import {
  createDefaultExportSettings,
  createDefaultFormatCompositions,
  PACKAGE_ASPECT_LABELS,
  PACKAGE_ASPECT_RATIOS,
  projectForFormatComposition,
  recommendBitrateMbps,
  resolveExportDimensions,
  type EditorPackageAspectRatio,
} from "../../utils/videoEditorExportHelpers";
import {
  deleteCustomExportPreset,
  getExportPresetById,
  loadCustomExportPresets,
  renameCustomExportPreset,
  saveCustomExportPreset,
  TEMPLATE_EXPORT_PRESETS,
  validateTemplateRenderReadiness,
  type CustomExportPreset,
  type TemplateExportPresetId,
} from "../../utils/templateExportPresets";
import { getProjectDuration } from "../../utils/videoEditorEngine";
import { appendExportHistory, loadExportHistory } from "../../utils/videoEditorStorage";

interface ExportModalProps {
  project: VideoEditorProject;
  playheadTime: number;
  mediaMapRef: React.MutableRefObject<Map<string, EditorMediaElementEntry>>;
  onClose: () => void;
  onUpdateProject: (updater: (p: VideoEditorProject) => VideoEditorProject) => void;
  onNotify: (msg: string, type?: "info" | "success" | "warning" | "error") => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  playheadTime,
  mediaMapRef,
  onClose,
  onUpdateProject,
  onNotify,
}) => {
  const totalDur = Math.max(0.5, getProjectDuration(project));
  const [tab, setTab] = useState<"export" | "package" | "queue" | "history">("export");
  const [settings, setSettings] = useState<EditorExportSettings>(() => ({
    ...createDefaultExportSettings(project.fps),
    ...(project.exportSettings ?? {}),
    rangeEndSec:
      project.exportSettings?.rangeEndSec && project.exportSettings.rangeEndSec > 0
        ? project.exportSettings.rangeEndSec
        : Number(totalDur.toFixed(2)),
  }));
  const [compositions, setCompositions] = useState<
    Record<EditorPackageAspectRatio, EditorFormatComposition>
  >(() => ({
    ...createDefaultFormatCompositions(),
    ...(project.formatCompositions ?? {}),
  }));
  const [selectedFormats, setSelectedFormats] = useState<Record<EditorPackageAspectRatio, boolean>>({
    "16:9": true,
    "9:16": true,
    "1:1": true,
    "4:5": false,
    "21:9": false,
  });
  const [caps, setCaps] = useState<ExportCapabilities | null>(null);
  const [presetId, setPresetId] = useState<TemplateExportPresetId>("custom");
  const [customPresets, setCustomPresets] = useState<CustomExportPreset[]>(() =>
    loadCustomExportPresets(),
  );
  const [activeCustomPresetId, setActiveCustomPresetId] = useState<string | null>(null);
  const [showSavePresetForm, setShowSavePresetForm] = useState(false);
  const [presetNameDraft, setPresetNameDraft] = useState("");
  const [presetError, setPresetError] = useState<string | null>(null);
  const [renamingPresetId, setRenamingPresetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [targetAspect, setTargetAspect] = useState<EditorAspectRatio>(project.aspectRatio);
  const [isExporting, setIsExporting] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState<ExportProgressState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [queue, setQueue] = useState<EditorExportQueueJob[]>([]);
  const [history, setHistory] = useState<EditorExportHistoryEntry[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const pausedRef = useRef(false);
  pausedRef.current = isPaused;

  useEffect(() => {
    void probeExportCapabilities().then(setCaps);
    void loadExportHistory().then(setHistory);
  }, []);

  const persistSettings = (next: EditorExportSettings) => {
    setSettings(next);
    onUpdateProject((p) => ({ ...p, exportSettings: next }));
  };

  const patchSettings = (partial: Partial<EditorExportSettings>) => {
    const next = { ...settings, ...partial };
    if (partial.resolution || partial.fps || partial.quality) {
      next.bitrateMbps = recommendBitrateMbps(next.resolution, next.fps, next.quality);
    }
    setPresetId("custom");
    setActiveCustomPresetId(null);
    persistSettings(next);
  };

  const applyExportPreset = (id: TemplateExportPresetId) => {
    setPresetId(id);
    setActiveCustomPresetId(null);
    if (id === "custom") return;
    const preset = getExportPresetById(id);
    setTargetAspect(preset.aspectRatio);
    persistSettings({
      ...settings,
      format: "mp4",
      resolution: preset.resolution,
      fps: preset.fps,
      bitrateMbps: preset.bitrateMbps,
      videoCodec: preset.videoCodec,
      audioCodec: preset.audioCodec,
      audioBitrateKbps: preset.audioBitrateKbps,
    });
  };

  const applyCustomPreset = (preset: CustomExportPreset) => {
    setPresetId("custom");
    setActiveCustomPresetId(preset.id);
    setTargetAspect(preset.aspectRatio);
    persistSettings({
      ...settings,
      format: "mp4",
      resolution: preset.resolution,
      fps: preset.fps,
      quality: preset.quality,
      bitrateMbps: preset.bitrateMbps,
      videoCodec: preset.videoCodec,
      audioCodec: preset.audioCodec,
      audioBitrateKbps: preset.audioBitrateKbps,
      audioSampleRate: preset.audioSampleRate,
    });
  };

  const handleSaveCustomPreset = () => {
    setPresetError(null);
    const res = saveCustomExportPreset({
      label: presetNameDraft,
      aspectRatio: targetAspect,
      settings,
    });
    if (!res.ok) {
      setPresetError(res.error ?? "Gagal menyimpan preset.");
      return;
    }
    setCustomPresets(res.presets);
    if (res.saved) setActiveCustomPresetId(res.saved.id);
    setPresetNameDraft("");
    setShowSavePresetForm(false);
    onNotify(`Preset kustom "${res.saved?.label ?? ""}" tersimpan.`, "success");
  };

  const handleUpdateActiveCustomPreset = () => {
    if (!activeCustomPresetId) return;
    const target = customPresets.find((p) => p.id === activeCustomPresetId);
    if (!target) return;
    const res = saveCustomExportPreset(
      { label: target.label, aspectRatio: targetAspect, settings },
      target.id,
    );
    if (res.ok) {
      setCustomPresets(res.presets);
      onNotify(`Preset "${target.label}" diperbarui.`, "success");
    }
  };

  const handleConfirmRenamePreset = (id: string) => {
    const res = renameCustomExportPreset(id, renameDraft);
    if (!res.ok) {
      setPresetError(res.error ?? "Nama preset tidak valid.");
      return;
    }
    setPresetError(null);
    setCustomPresets(res.presets);
    setRenamingPresetId(null);
    setRenameDraft("");
    onNotify("Nama preset diperbarui.", "success");
  };

  const handleDeleteCustomPreset = (id: string) => {
    const target = customPresets.find((p) => p.id === id);
    const res = deleteCustomExportPreset(id);
    setCustomPresets(res.presets);
    if (activeCustomPresetId === id) setActiveCustomPresetId(null);
    if (renamingPresetId === id) setRenamingPresetId(null);
    onNotify(`Preset "${target?.label ?? ""}" dihapus.`, "info");
  };

  const updateComposition = (
    ar: EditorPackageAspectRatio,
    partial: Partial<EditorFormatComposition>,
  ) => {
    const next = { ...compositions, [ar]: { ...compositions[ar], ...partial } };
    setCompositions(next);
    onUpdateProject((p) => ({ ...p, formatCompositions: next }));
  };

  const recordHistory = async (entry: Omit<EditorExportHistoryEntry, "id" | "exportedAt">) => {
    const saved = await appendExportHistory({
      ...entry,
      id: `exp_${Date.now().toString(36)}`,
      exportedAt: Date.now(),
    });
    setHistory(saved);
  };

  const handleRunSingleExport = async (overrideSettings?: EditorExportSettings) => {
    const runSettings = overrideSettings ?? settings;
    setErrorMsg(null);
    setIsExporting(true);
    setIsPaused(false);
    const ac = new AbortController();
    abortRef.current = ac;

    try {
      const exportProject =
        targetAspect !== project.aspectRatio
          ? projectForFormatComposition(
              project,
              {
                aspectRatio: targetAspect,
                fitMode: targetAspect === "16:9" ? "fit" : "fill",
                zoom: 1,
                offsetX: 0,
                offsetY: 0,
              },
              runSettings.resolution,
            )
          : project;
      const res = await exportVideoEditorOutput({
        project: exportProject,
        settings: runSettings,
        mediaMap: mediaMapRef.current,
        playheadTimeSec: playheadTime,
        control: { signal: ac.signal, isPaused: () => pausedRef.current },
        onProgress: setProgress,
      });
      triggerBlobDownload(res.blob, res.fileName);
      await recordHistory({
        projectId: project.id,
        projectName: project.name,
        formatLabel: res.codecUsed,
        aspectRatio: exportProject.aspectRatio,
        resolution: runSettings.resolution,
        fps: runSettings.fps,
        durationSec: res.durationSec,
        sizeBytes: res.sizeBytes,
        fileName: res.fileName,
        status: "success",
      });
      onNotify(
        `Ekspor selesai: ${res.fileName} (${formatBytes(res.sizeBytes)})`,
        "success",
      );
      return res;
    } catch (err) {
      const aborted = err instanceof DOMException && err.name === "AbortError";
      const msg = aborted ? "Ekspor dibatalkan pengguna." : err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      await recordHistory({
        projectId: project.id,
        projectName: project.name,
        formatLabel: runSettings.format.toUpperCase(),
        aspectRatio: project.aspectRatio,
        resolution: runSettings.resolution,
        fps: runSettings.fps,
        durationSec: 0,
        sizeBytes: 0,
        fileName: "-",
        status: aborted ? "cancelled" : "error",
        errorMessage: msg,
      });
      onNotify(msg, aborted ? "info" : "error");
      return null;
    } finally {
      setIsExporting(false);
      setIsPaused(false);
      abortRef.current = null;
    }
  };

  const handleRunThreeFormatPackage = async () => {
    const activeFormats = PACKAGE_ASPECT_RATIOS.filter((f) => selectedFormats[f]);
    if (activeFormats.length === 0) {
      setErrorMsg("Pilih minimal satu format rasio.");
      return;
    }
    setErrorMsg(null);
    setIsExporting(true);
    setIsPaused(false);
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const pkg = await exportThreeFormatPackageZip({
        project,
        formats: activeFormats,
        compositions,
        baseSettings: settings,
        mediaMap: mediaMapRef.current,
        playheadTimeSec: playheadTime,
        control: { signal: ac.signal, isPaused: () => pausedRef.current },
        onProgress: setProgress,
      });
      triggerBlobDownload(pkg.blob, pkg.fileName);
      await recordHistory({
        projectId: project.id,
        projectName: project.name,
        formatLabel: `Paket (${activeFormats.join("+")})`,
        aspectRatio: project.aspectRatio,
        resolution: settings.resolution,
        fps: settings.fps,
        durationSec: totalDur,
        sizeBytes: pkg.blob.size,
        fileName: pkg.fileName,
        status: "success",
      });
      onNotify(`Paket ${activeFormats.length} Format selesai: ${pkg.fileName}`, "success");
    } catch (err) {
      const aborted = err instanceof DOMException && err.name === "AbortError";
      const msg = aborted ? "Ekspor paket dibatalkan pengguna." : err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      await recordHistory({
        projectId: project.id,
        projectName: project.name,
        formatLabel: `Paket (${activeFormats.join("+")})`,
        aspectRatio: project.aspectRatio,
        resolution: settings.resolution,
        fps: settings.fps,
        durationSec: 0,
        sizeBytes: 0,
        fileName: "-",
        status: aborted ? "cancelled" : "error",
        errorMessage: msg,
      });
      onNotify(msg, aborted ? "info" : "error");
    } finally {
      setIsExporting(false);
      setIsPaused(false);
      abortRef.current = null;
    }
  };

  const handleAddToQueue = () => {
    const job: EditorExportQueueJob = {
      id: `job_${Date.now().toString(36)}_${queue.length + 1}`,
      projectId: project.id,
      projectName: project.name,
      formatLabel: `${settings.format.toUpperCase()} • ${settings.resolution} • ${settings.fps}fps`,
      aspectRatio: project.aspectRatio,
      settings: { ...settings },
      status: "queued",
      progressPercent: 0,
      etaSec: 0,
      createdAt: Date.now(),
    };
    setQueue((prev) => [...prev, job]);
    onNotify("Job ditambahkan ke Export Queue.", "info");
  };

  const handleRunQueue = async () => {
    for (const job of queue) {
      if (job.status !== "queued") continue;
      setQueue((q) =>
        q.map((item) => (item.id === job.id ? { ...item, status: "rendering" } : item)),
      );
      const res = await handleRunSingleExport(job.settings);
      setQueue((q) =>
        q.map((item) =>
          item.id === job.id
            ? res
              ? {
                  ...item,
                  status: "done",
                  progressPercent: 100,
                  fileName: res.fileName,
                  sizeBytes: res.sizeBytes,
                }
              : { ...item, status: "error", errorMessage: "Gagal merender job" }
            : item,
        ),
      );
    }
  };

  const dims = resolveExportDimensions(
    targetAspect,
    settings.resolution,
    project.canvasWidth,
    project.canvasHeight,
  );
  const readiness = validateTemplateRenderReadiness(
    { ...project, canvasWidth: dims.width, canvasHeight: dims.height },
    settings,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      data-testid="ve-export-modal"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-4 py-3">
          <div className="flex items-center gap-2">
            <Film className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-bold text-zinc-100">Export &amp; Rendering Studio</h2>
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
              {project.name}
            </span>
          </div>
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            data-testid="ve-close-export-btn"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-4 border-b border-zinc-800 bg-zinc-900/60 text-xs font-semibold">
          {(
            [
              { id: "export", label: "Export", icon: Download },
              { id: "package", label: "Paket Format", icon: Package },
              { id: "queue", label: `Queue (${queue.length})`, icon: ListPlus },
              { id: "history", label: `Riwayat (${history.length})`, icon: History },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`ve-export-tab-${t.id}`}
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-1.5 py-2.5 transition ${
                  tab === t.id
                    ? "border-b-2 border-sky-500 bg-zinc-950 text-sky-400"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-4">
          {tab === "export" && (
            <>
              {/* Preset Export Platform & Saved Custom Presets */}
              <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900 p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-zinc-200">Preset Export Platform</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-zinc-400">
                      {dims.width}×{dims.height} · {targetAspect} · {settings.fps} FPS
                    </span>
                    <button
                      type="button"
                      data-testid="ve-save-custom-preset-btn"
                      onClick={() => {
                        setPresetError(null);
                        setShowSavePresetForm((v) => !v);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-sky-500/50 bg-sky-600/15 px-2 py-0.5 text-[10px] font-semibold text-sky-400 hover:bg-sky-600/25"
                    >
                      <BookmarkPlus className="h-3 w-3" /> Simpan Preset
                    </button>
                  </div>
                </div>

                {showSavePresetForm && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-sky-500/40 bg-zinc-950 p-2">
                    <input
                      type="text"
                      maxLength={40}
                      placeholder="Nama preset (mis. Reels HD 60fps)"
                      value={presetNameDraft}
                      data-testid="ve-custom-preset-name-input"
                      onChange={(e) => {
                        setPresetNameDraft(e.target.value);
                        if (presetError) setPresetError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveCustomPreset();
                        if (e.key === "Escape") setShowSavePresetForm(false);
                      }}
                      className="min-w-[180px] flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-100 outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      data-testid="ve-confirm-save-preset-btn"
                      onClick={handleSaveCustomPreset}
                      className="rounded bg-sky-600 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-sky-500"
                    >
                      Simpan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSavePresetForm(false);
                        setPresetError(null);
                      }}
                      className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] text-zinc-300 hover:bg-zinc-800"
                    >
                      Batal
                    </button>
                  </div>
                )}

                {presetError && (
                  <p className="text-[10px] font-medium text-rose-400" data-testid="ve-custom-preset-error">
                    {presetError}
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {TEMPLATE_EXPORT_PRESETS.map((preset) => {
                    const active = !activeCustomPresetId && presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`ve-export-preset-${preset.id}`}
                        onClick={() => applyExportPreset(preset.id)}
                        title={preset.description}
                        className={`rounded-lg border px-2.5 py-1 text-[10px] font-semibold transition ${
                          active
                            ? "border-sky-500 bg-sky-600 text-white"
                            : "border-zinc-700 bg-zinc-950 text-zinc-300 hover:bg-zinc-800"
                        }`}
                      >
                        {preset.label}
                        {preset.id !== "custom" && (
                          <span className="ml-1 opacity-75">{preset.aspectRatio}</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {customPresets.length > 0 && (
                  <div className="space-y-1.5 border-t border-zinc-800 pt-2" data-testid="ve-custom-presets-list">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-semibold text-zinc-400">
                        Preset Kustom Tersimpan ({customPresets.length})
                      </span>
                      {activeCustomPresetId && (
                        <button
                          type="button"
                          data-testid="ve-update-active-custom-preset-btn"
                          onClick={handleUpdateActiveCustomPreset}
                          className="font-semibold text-sky-400 hover:underline"
                        >
                          Perbarui dengan setelan saat ini
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {customPresets.map((cp) => {
                        const isActive = activeCustomPresetId === cp.id;
                        const isRenaming = renamingPresetId === cp.id;
                        if (isRenaming) {
                          return (
                            <div
                              key={cp.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-500/60 bg-zinc-950 px-1.5 py-0.5"
                            >
                              <input
                                type="text"
                                maxLength={40}
                                value={renameDraft}
                                data-testid={`ve-custom-preset-rename-input-${cp.id}`}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") handleConfirmRenamePreset(cp.id);
                                  if (e.key === "Escape") setRenamingPresetId(null);
                                }}
                                className="w-32 bg-transparent text-[10px] text-zinc-100 outline-none"
                              />
                              <button
                                type="button"
                                aria-label="Simpan nama preset"
                                onClick={() => handleConfirmRenamePreset(cp.id)}
                                className="rounded p-0.5 text-emerald-400 hover:bg-zinc-800"
                              >
                                <Check className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                aria-label="Batal ubah nama"
                                onClick={() => setRenamingPresetId(null)}
                                className="rounded p-0.5 text-zinc-400 hover:bg-zinc-800"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          );
                        }
                        return (
                          <div
                            key={cp.id}
                            data-testid={`ve-custom-preset-item-${cp.id}`}
                            className={`inline-flex items-center rounded-lg border text-[10px] transition ${
                              isActive
                                ? "border-sky-500 bg-sky-600 text-white"
                                : "border-zinc-700 bg-zinc-950 text-zinc-200"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => applyCustomPreset(cp)}
                              title={`${cp.aspectRatio} · ${cp.resolution} · ${cp.fps} FPS · ${cp.bitrateMbps} Mbps`}
                              className="px-2 py-1 font-semibold"
                            >
                              {cp.label}
                              <span className="ml-1 opacity-75">
                                {cp.aspectRatio} · {cp.fps}p
                              </span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Ubah nama preset ${cp.label}`}
                              onClick={() => {
                                setRenamingPresetId(cp.id);
                                setRenameDraft(cp.label);
                                setPresetError(null);
                              }}
                              className={`border-l px-1.5 py-1 hover:opacity-100 ${
                                isActive ? "border-sky-400/50 opacity-85" : "border-zinc-800 opacity-70"
                              }`}
                            >
                              <Pencil className="h-2.5 w-2.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Hapus preset ${cp.label}`}
                              onClick={() => handleDeleteCustomPreset(cp.id)}
                              className={`border-l px-1.5 py-1 hover:opacity-100 ${
                                isActive ? "border-sky-400/50 opacity-85" : "border-zinc-800 text-rose-400 opacity-80"
                              }`}
                            >
                              <Trash2 className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Honest Capability Badges */}
              {caps && (
                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  <span className={`rounded px-2 py-0.5 font-semibold ${caps.h264 ? "bg-emerald-950 text-emerald-300 ring-1 ring-emerald-700/50" : "bg-zinc-900 text-zinc-400"}`}>
                    H.264: {caps.h264 ? "Supported" : "Fallback WebM"}
                  </span>
                  <span className={`rounded px-2 py-0.5 font-semibold ${caps.h265 ? "bg-emerald-950 text-emerald-300 ring-1 ring-emerald-700/50" : "bg-zinc-900 text-zinc-400"}`}>
                    H.265: {caps.h265 ? "Supported" : "Unavailable"}
                  </span>
                  <span className={`rounded px-2 py-0.5 font-semibold ${caps.aac ? "bg-emerald-950 text-emerald-300 ring-1 ring-emerald-700/50" : "bg-zinc-900 text-zinc-400"}`}>
                    AAC: {caps.aac ? "Supported" : "Silent/Fallback"}
                  </span>
                  <span className="rounded bg-zinc-900 px-2 py-0.5 font-mono text-zinc-300">
                    Output: {dims.width}×{dims.height}
                  </span>
                  <span className="rounded bg-zinc-900 px-2 py-0.5 font-mono text-zinc-300">
                    Estimasi: ~{readiness.estimatedSizeMb} MB
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <label className="space-y-1 text-[11px]">
                  <span className="text-zinc-400">Format</span>
                  <select
                    value={settings.format}
                    data-testid="ve-export-format-select"
                    onChange={(e) => patchSettings({ format: e.target.value as EditorExportFormat })}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none"
                  >
                    <option value="mp4">MP4 Video</option>
                    <option value="mov">MOV (H.264 Compat.)</option>
                    <option value="audio">Audio Only (WAV)</option>
                    <option value="png">PNG Frame (Playhead)</option>
                    <option value="jpg">JPG Frame (Playhead)</option>
                  </select>
                </label>

                <label className="space-y-1 text-[11px]">
                  <span className="text-zinc-400">Video Codec</span>
                  <select
                    value={settings.videoCodec}
                    onChange={(e) => patchSettings({ videoCodec: e.target.value as EditorVideoCodec })}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none"
                  >
                    <option value="h264">H.264 (AVC)</option>
                    <option value="h265">H.265 (HEVC bila didukung)</option>
                  </select>
                </label>

                <label className="space-y-1 text-[11px]">
                  <span className="text-zinc-400">Resolusi</span>
                  <select
                    value={settings.resolution === "1440p" ? "2k" : settings.resolution}
                    data-testid="ve-export-resolution-select"
                    onChange={(e) => patchSettings({ resolution: e.target.value as EditorExportResolution })}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none"
                  >
                    <option value="480p">480p (SD)</option>
                    <option value="720p">720p (HD)</option>
                    <option value="1080p">1080p (Full HD)</option>
                    <option value="2k">2K (2560×1440 QHD)</option>
                    <option value="4k">4K (3840×2160 UHD)</option>
                  </select>
                </label>

                <label className="space-y-1 text-[11px]">
                  <span className="text-zinc-400">Frame Rate</span>
                  <select
                    value={settings.fps}
                    data-testid="ve-export-fps-select"
                    onChange={(e) => patchSettings({ fps: Number(e.target.value) as EditorExportFps })}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none"
                  >
                    <option value={24}>24 FPS</option>
                    <option value={25}>25 FPS</option>
                    <option value={30}>30 FPS</option>
                    <option value={50}>50 FPS</option>
                    <option value={60}>60 FPS</option>
                  </select>
                </label>

                <label className="space-y-1 text-[11px]">
                  <span className="text-zinc-400">Kualitas</span>
                  <select
                    value={settings.quality}
                    onChange={(e) => patchSettings({ quality: e.target.value as EditorExportQuality })}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none"
                  >
                    <option value="draft">Draft</option>
                    <option value="standard">Standard</option>
                    <option value="high">High</option>
                    <option value="ultra">Ultra</option>
                  </select>
                </label>

                <label className="space-y-1 text-[11px]">
                  <span className="text-zinc-400">Aspect Ratio Output</span>
                  <select
                    value={targetAspect}
                    data-testid="ve-export-aspect-select"
                    onChange={(e) => {
                      setPresetId("custom");
                      setTargetAspect(e.target.value as EditorAspectRatio);
                    }}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none"
                  >
                    <option value="16:9">16:9 (Landscape)</option>
                    <option value="9:16">9:16 (Vertical)</option>
                    <option value="1:1">1:1 (Square)</option>
                    <option value="4:5">4:5 (Feed Portrait)</option>
                    <option value="21:9">21:9 (Ultrawide)</option>
                  </select>
                </label>

                <label className="space-y-1 text-[11px]">
                  <span className="text-zinc-400">Bitrate Video (Mbps)</span>
                  <input
                    type="number"
                    min={1}
                    max={80}
                    step={0.5}
                    value={settings.bitrateMbps}
                    onChange={(e) => patchSettings({ bitrateMbps: Math.max(1, Number(e.target.value) || 10) })}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 font-mono text-zinc-100 outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-3 rounded-lg border border-zinc-800 bg-zinc-900/40 p-3">
                <label className="space-y-1 text-[11px]">
                  <span className="text-zinc-400">Audio Codec</span>
                  <select
                    value={settings.audioCodec}
                    onChange={(e) => patchSettings({ audioCodec: e.target.value as EditorAudioCodec })}
                    className="w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-100 outline-none"
                  >
                    <option value="aac">AAC</option>
                    <option value="opus">Opus</option>
                    <option value="wav">WAV PCM</option>
                  </select>
                </label>
                <label className="space-y-1 text-[11px]">
                  <span className="text-zinc-400">Audio Bitrate</span>
                  <select
                    value={settings.audioBitrateKbps}
                    onChange={(e) => patchSettings({ audioBitrateKbps: Number(e.target.value) })}
                    className="w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-100 outline-none"
                  >
                    <option value={128}>128 kbps</option>
                    <option value={192}>192 kbps</option>
                    <option value={256}>256 kbps</option>
                    <option value={320}>320 kbps</option>
                  </select>
                </label>
                <label className="space-y-1 text-[11px]">
                  <span className="text-zinc-400">Sample Rate</span>
                  <select
                    value={settings.audioSampleRate}
                    onChange={(e) => patchSettings({ audioSampleRate: Number(e.target.value) as 44100 | 48000 })}
                    className="w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-100 outline-none"
                  >
                    <option value={44100}>44.1 kHz</option>
                    <option value={48000}>48 kHz</option>
                  </select>
                </label>
              </div>

              {/* Range Selection */}
              <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900/40 p-3">
                <div className="flex items-center gap-4 text-xs">
                  <label className="flex items-center gap-1.5 text-zinc-200">
                    <input
                      type="radio"
                      checked={settings.rangeMode === "full"}
                      onChange={() => patchSettings({ rangeMode: "full" })}
                      className="accent-sky-500"
                    />
                    Full Timeline (0.00s – {totalDur.toFixed(2)}s)
                  </label>
                  <label className="flex items-center gap-1.5 text-zinc-200">
                    <input
                      type="radio"
                      checked={settings.rangeMode === "selected"}
                      onChange={() => patchSettings({ rangeMode: "selected" })}
                      className="accent-sky-500"
                    />
                    Selected Range
                  </label>
                </div>
                {settings.rangeMode === "selected" && (
                  <div className="grid grid-cols-2 gap-3 text-[11px]">
                    <label className="text-zinc-400">
                      Start (detik)
                      <input
                        type="number"
                        step={0.1}
                        min={0}
                        max={totalDur}
                        value={settings.rangeStartSec}
                        onChange={(e) => patchSettings({ rangeStartSec: Number(e.target.value) || 0 })}
                        className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1 font-mono text-zinc-100"
                      />
                    </label>
                    <label className="text-zinc-400">
                      End (detik)
                      <input
                        type="number"
                        step={0.1}
                        min={0.1}
                        max={totalDur}
                        value={settings.rangeEndSec}
                        onChange={(e) => patchSettings({ rangeEndSec: Number(e.target.value) || totalDur })}
                        className="mt-1 w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1 font-mono text-zinc-100"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Pre-Render Validation */}
              <div
                data-testid="ve-render-readiness"
                className="space-y-1.5 rounded-lg border border-zinc-800 bg-zinc-900 p-2.5 text-[11px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`flex items-center gap-1.5 font-semibold ${readiness.ready ? "text-emerald-400" : "text-rose-400"}`}>
                    {readiness.ready ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                    Validasi Pra-Render: {readiness.ready ? "Siap Ekspor" : "Perlu Perbaikan"}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">
                    {readiness.clipCount} klip · {readiness.audioClipCount} audio · {readiness.effectCount} efek · {readiness.keyframeCount} keyframe
                  </span>
                </div>
                {readiness.errors.length > 0 && (
                  <ul className="list-disc pl-4 text-[10px] text-rose-400">
                    {readiness.errors.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                )}
                {readiness.warnings.length > 0 && (
                  <ul className="list-disc pl-4 text-[10px] text-amber-300">
                    {readiness.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}

          {tab === "package" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-900/60 p-2.5 text-[11px]">
                <span className="text-zinc-300">
                  Ekspor multi-format (<strong>16:9</strong>, <strong>9:16</strong>, <strong>1:1</strong>, opsional{" "}
                  <strong>4:5</strong> &amp; <strong>21:9</strong>) ke ZIP
                </span>
                <select
                  value={settings.resolution === "1440p" ? "2k" : settings.resolution}
                  data-testid="ve-package-resolution-select"
                  onChange={(e) => patchSettings({ resolution: e.target.value as EditorExportResolution })}
                  className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] font-semibold text-zinc-100 outline-none"
                >
                  <option value="720p">720p (HD)</option>
                  <option value="1080p">1080p (Full HD)</option>
                  <option value="2k">2K (QHD)</option>
                  <option value="4k">4K (UHD)</option>
                </select>
              </div>
              {PACKAGE_ASPECT_RATIOS.map((ar) => {
                const comp = compositions[ar];
                const isOptional = ar === "4:5" || ar === "21:9";
                const arDims = resolveExportDimensions(
                  ar,
                  settings.resolution,
                  project.canvasWidth,
                  project.canvasHeight,
                );
                return (
                  <div
                    key={ar}
                    className={`rounded-lg border p-3 space-y-2 ${
                      selectedFormats[ar]
                        ? "border-sky-500/60 bg-zinc-900/60"
                        : "border-zinc-800 bg-zinc-900/20 opacity-75"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs font-bold text-zinc-100">
                        <input
                          type="checkbox"
                          checked={selectedFormats[ar]}
                          data-testid={`ve-package-format-${ar.replace(":", "x")}`}
                          onChange={(e) =>
                            setSelectedFormats((s) => ({ ...s, [ar]: e.target.checked }))
                          }
                          className="accent-sky-500"
                        />
                        <span>
                          Format {ar} · {PACKAGE_ASPECT_LABELS[ar]}
                        </span>
                        <span className="font-mono text-[10px] font-normal text-zinc-400">
                          {arDims.width}×{arDims.height}
                        </span>
                        {isOptional && (
                          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-zinc-300">
                            Opsional
                          </span>
                        )}
                      </label>
                      <select
                        value={comp.fitMode}
                        onChange={(e) =>
                          updateComposition(ar, { fitMode: e.target.value as "fit" | "fill" })
                        }
                        className="rounded border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[10px] text-zinc-200"
                      >
                        <option value="fit">Fit (Utuh)</option>
                        <option value="fill">Fill (Penuh)</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 text-[10px] sm:grid-cols-3">
                      <label className="text-zinc-400">
                        Zoom ({comp.zoom.toFixed(2)}×)
                        <input
                          type="range"
                          min={0.5}
                          max={2}
                          step={0.05}
                          value={comp.zoom}
                          onChange={(e) => updateComposition(ar, { zoom: Number(e.target.value) })}
                          className="mt-1 h-1 w-full accent-sky-500"
                        />
                      </label>
                      <label className="text-zinc-400">
                        Offset X ({comp.offsetX.toFixed(2)})
                        <input
                          type="range"
                          min={-0.4}
                          max={0.4}
                          step={0.02}
                          value={comp.offsetX}
                          onChange={(e) => updateComposition(ar, { offsetX: Number(e.target.value) })}
                          className="mt-1 h-1 w-full accent-sky-500"
                        />
                      </label>
                      <label className="text-zinc-400">
                        Offset Y ({comp.offsetY.toFixed(2)})
                        <input
                          type="range"
                          min={-0.4}
                          max={0.4}
                          step={0.02}
                          value={comp.offsetY}
                          onChange={(e) => updateComposition(ar, { offsetY: Number(e.target.value) })}
                          className="mt-1 h-1 w-full accent-sky-500"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === "queue" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleAddToQueue}
                  data-testid="ve-add-queue-btn"
                  className="flex items-center gap-1 rounded bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
                >
                  <ListPlus className="h-3.5 w-3.5" /> Tambah Setting Saat Ini
                </button>
                <button
                  type="button"
                  disabled={isExporting || !queue.some((q) => q.status === "queued")}
                  onClick={() => void handleRunQueue()}
                  data-testid="ve-run-queue-btn"
                  className="rounded bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-40"
                >
                  Jalankan Batch Export
                </button>
              </div>
              {queue.length === 0 ? (
                <p className="rounded border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
                  Export Queue masih kosong.
                </p>
              ) : (
                <div className="space-y-2">
                  {queue.map((job) => (
                    <div
                      key={job.id}
                      className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-900/50 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-zinc-100">{job.formatLabel}</p>
                        <p className="text-[10px] text-zinc-400">
                          {job.aspectRatio} • {job.status.toUpperCase()}
                          {job.sizeBytes ? ` • ${formatBytes(job.sizeBytes)}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setQueue((q) => q.filter((x) => x.id !== job.id))}
                        className="rounded p-1 text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "history" && (
            <div className="space-y-2">
              {history.length === 0 ? (
                <p className="rounded border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
                  Belum ada riwayat ekspor.
                </p>
              ) : (
                history.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-900/50 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      {h.status === "success" ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-amber-400" />
                      )}
                      <div>
                        <p className="font-semibold text-zinc-100">{h.fileName}</p>
                        <p className="text-[10px] text-zinc-400">
                          {h.formatLabel} • {h.aspectRatio} • {h.resolution} • {formatBytes(h.sizeBytes)}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] text-zinc-500">
                      {new Date(h.exportedAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Live Progress Bar */}
          {progress && (isExporting || progress.phase === "done") && (
            <div className="space-y-1.5 rounded-lg border border-zinc-800 bg-zinc-900/80 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-sky-300">
                  {progress.detail ||
                    (progress.phase === "done"
                      ? "Selesai"
                      : progress.phase === "rendering_audio"
                        ? "Merender audio mixdown..."
                        : progress.phase === "muxing"
                          ? "Menggabungkan file..."
                          : progress.phase === "paused"
                            ? "Dijeda"
                            : "Merender video...")}
                </span>
                <span className="font-mono text-zinc-200">
                  {progress.percent}%
                  {progress.etaSec > 0 ? ` • ETA ${progress.etaSec}s` : ""}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full bg-sky-500 transition-all duration-150"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between gap-2 border-t border-zinc-800 bg-zinc-900 px-4 py-3">
          {isExporting ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPaused((v) => !v)}
                className="flex items-center gap-1 rounded bg-amber-600 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-500"
              >
                {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                {isPaused ? "Resume" : "Pause"}
              </button>
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="flex items-center gap-1 rounded bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
              >
                <Square className="h-3.5 w-3.5" /> Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleAddToQueue}
              className="rounded border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
            >
              + Queue
            </button>
          )}

          <div className="flex items-center gap-2">
            {tab === "package" ? (
              <button
                type="button"
                disabled={isExporting || PACKAGE_ASPECT_RATIOS.filter((f) => selectedFormats[f]).length === 0}
                onClick={() => void handleRunThreeFormatPackage()}
                data-testid="ve-run-3format-export-btn"
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
              >
                <Package className="h-4 w-4" /> Export Paket ({PACKAGE_ASPECT_RATIOS.filter((f) => selectedFormats[f]).length} Format) (.zip)
              </button>
            ) : (
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleRunSingleExport()}
                data-testid="ve-start-export-btn"
                className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500 disabled:opacity-40"
              >
                <Download className="h-4 w-4" /> Export Sekarang
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
