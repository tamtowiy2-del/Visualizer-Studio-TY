import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FilePlus2,
  Film,
  Image as ImageIcon,
  Layers,
  Music,
  ShieldAlert,
  Type,
  X,
} from "lucide-react";
import type {
  TemplateApplyOptions,
  TemplateAspectRatio,
  TemplateEngineConfig,
} from "../../types/templateEngine";
import type { VideoEditorProject } from "../../types/videoEditor";
import {
  ALL_TEMPLATE_ASPECT_RATIOS,
  checkTemplateCompatibility,
  validateTemplateConfig,
} from "../../utils/templateEngine";

interface ApplyTemplateModalProps {
  config: TemplateEngineConfig;
  currentProject: VideoEditorProject;
  onConfirm: (config: TemplateEngineConfig, options: TemplateApplyOptions) => void;
  onCancel: () => void;
}

const ASPECT_LABELS: Record<TemplateAspectRatio, string> = {
  "16:9": "16:9 Landscape",
  "9:16": "9:16 Reels / TikTok",
  "1:1": "1:1 Feed",
  "4:5": "4:5 Portrait",
  "21:9": "21:9 Ultrawide",
};

export const ApplyTemplateModal: React.FC<ApplyTemplateModalProps> = ({
  config,
  currentProject,
  onConfirm,
  onCancel,
}) => {
  const validation = useMemo(() => validateTemplateConfig(config), [config]);
  const compatibility = useMemo(
    () => checkTemplateCompatibility(currentProject, config),
    [currentProject, config],
  );

  const [targetAspect, setTargetAspect] = useState<TemplateAspectRatio>(config.defaultAspectRatio);
  const [preserveExistingAudio, setPreserveExistingAudio] = useState<boolean>(
    compatibility.existingAudioCount > 0,
  );
  const [customProjectName, setCustomProjectName] = useState<string>(config.name);
  const [confirmOverwrite, setConfirmOverwrite] = useState<boolean>(!compatibility.hasExistingWork);

  const groupIcon = (group: "video" | "image" | "audio" | "text") => {
    if (group === "video") return <Film className="h-3.5 w-3.5 text-sky-400" />;
    if (group === "image") return <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />;
    if (group === "audio") return <Music className="h-3.5 w-3.5 text-teal-400" />;
    return <Type className="h-3.5 w-3.5 text-amber-400" />;
  };

  const canApplyCurrent = validation.valid && (!compatibility.hasExistingWork || confirmOverwrite);

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-3 sm:p-5"
      data-testid="apply-template-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`Terapkan Template ${config.name}`}
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800 bg-zinc-950 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Layers className="h-4 w-4 shrink-0 text-sky-400" />
              <h2 className="truncate text-sm font-bold text-zinc-100 sm:text-base">{config.name}</h2>
              <span className="rounded bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-300">
                {config.category} · v{config.version}
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              {config.description || "Konfigurasi template siap dirakit ke timeline utama Video Editor."}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            data-testid="apply-tpl-close-btn"
            className="rounded-md border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Tutup dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {/* Validation status */}
          {!validation.valid ? (
            <div
              className="rounded-lg border border-red-500/60 bg-red-950 p-3 text-xs text-red-200"
              data-testid="apply-tpl-validation-error"
            >
              <div className="flex items-center gap-2 font-bold text-red-300">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                Konfigurasi Template Tidak Valid — Penerapan Diblokir
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[11px]">
                {validation.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] text-red-300">
                Pilih template lain yang valid atau perbaiki konfigurasi template sebelum menerapkannya.
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-600/40 bg-zinc-950 px-3 py-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-emerald-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Validasi Berhasil — {config.tracks.length} Track, {config.clips.length} Klip,{" "}
                {config.defaultDurationSec}d ({config.fps} FPS)
              </div>
              <span className="text-[11px] text-zinc-400">
                {config.audioConfig.beatMarkers.length} Beat Marker
              </span>
            </div>
          )}

          {validation.warnings.length > 0 && (
            <div className="rounded-lg border border-amber-500/40 bg-zinc-950 p-3 text-[11px] text-amber-300">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Catatan Konfigurasi
              </div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-zinc-300">
                {validation.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Compatibility warning when active project has work */}
          {compatibility.hasExistingWork && (
            <div className="rounded-lg border border-amber-500/50 bg-zinc-950 p-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-amber-400">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Proyek Aktif Memiliki Konten ({compatibility.existingClipCount} Klip,{" "}
                {compatibility.existingAssetCount} Media)
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[11px] text-zinc-300">
                {compatibility.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
              <label className="mt-2.5 flex cursor-pointer items-center gap-2 rounded border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-[11px] text-zinc-200">
                <input
                  type="checkbox"
                  checked={confirmOverwrite}
                  onChange={(e) => setConfirmOverwrite(e.target.checked)}
                  data-testid="apply-tpl-confirm-overwrite"
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                Saya memahami menerapkan ke proyek aktif akan mengganti susunan track saat ini (bisa di-Undo).
              </label>
            </div>
          )}

          {/* Options row: Aspect Ratio + Custom Name */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                Rasio Aspek Target
              </span>
              <select
                value={targetAspect}
                onChange={(e) => setTargetAspect(e.target.value as TemplateAspectRatio)}
                data-testid="apply-tpl-aspect-select"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-100 outline-none focus:border-sky-500"
              >
                {ALL_TEMPLATE_ASPECT_RATIOS.map((ratio) => (
                  <option key={ratio} value={ratio}>
                    {ASPECT_LABELS[ratio]}
                    {ratio === config.defaultAspectRatio ? " (Default)" : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                Nama Proyek Baru
              </span>
              <input
                type="text"
                value={customProjectName}
                onChange={(e) => setCustomProjectName(e.target.value)}
                data-testid="apply-tpl-project-name"
                placeholder={config.name}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-500"
              />
            </label>
          </div>

          {/* Audio preservation toggle */}
          {compatibility.existingAudioCount > 0 && (
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-teal-500/40 bg-zinc-950 px-3 py-2.5 text-xs">
              <span className="flex items-center gap-2 text-zinc-200">
                <Music className="h-4 w-4 text-teal-400" />
                Pertahankan {compatibility.existingAudioCount} klip audio yang ada (khusus Apply to Current Project)
              </span>
              <input
                type="checkbox"
                checked={preserveExistingAudio}
                onChange={(e) => setPreserveExistingAudio(e.target.checked)}
                data-testid="apply-tpl-preserve-audio"
                className="h-4 w-4 accent-teal-500"
              />
            </label>
          )}

          {/* Required & Optional placeholders summary */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
              <span>Slot Media &amp; Teks Template</span>
              <span>
                {config.requiredMedia.length} Wajib · {config.optionalMedia.length} Opsional
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {config.placeholders.slice(0, 10).map((ph) => (
                <div
                  key={ph.id}
                  className="flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs"
                >
                  {groupIcon(ph.group)}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-semibold text-zinc-200">{ph.label}</span>
                      {ph.required && (
                        <span className="shrink-0 rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                          Wajib
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[10px] text-zinc-500">
                      {ph.group === "text" && ph.defaultText
                        ? `"${ph.defaultText}"`
                        : `${ph.defaultDurationSec.toFixed(1)}d · ${ph.description}`}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            {config.placeholders.length > 10 && (
              <p className="text-[11px] text-zinc-500">
                +{config.placeholders.length - 10} slot tambahan dapat diedit lewat panel Slot Template setelah diterapkan.
              </p>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-800 bg-zinc-950 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onCancel}
            data-testid="apply-tpl-cancel-btn"
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={!canApplyCurrent}
            onClick={() =>
              onConfirm(config, {
                mode: "apply_current",
                targetAspectRatio: targetAspect,
                preserveExistingAudio,
                customProjectName: currentProject.name,
              })
            }
            data-testid="apply-tpl-current-btn"
            className="rounded-lg border border-sky-500 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-sky-400 transition hover:bg-sky-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            Apply to Current Project
          </button>

          <button
            type="button"
            disabled={!validation.valid}
            onClick={() =>
              onConfirm(config, {
                mode: "create_new",
                targetAspectRatio: targetAspect,
                preserveExistingAudio: false,
                customProjectName: customProjectName.trim() || config.name,
              })
            }
            data-testid="apply-tpl-create-new-btn"
            className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            Create New Project
          </button>
        </div>
      </div>
    </div>
  );
};
