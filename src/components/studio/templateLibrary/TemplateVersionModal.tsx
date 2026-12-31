import React from "react";
import { Clock, Copy, History, RotateCcw, X } from "lucide-react";
import type { CreatorTemplateRecord } from "../../../types/templateCreator";
import type { LibraryTemplate } from "../../../types/templateLibrary";

interface TemplateVersionModalProps {
  template: LibraryTemplate;
  record: CreatorTemplateRecord;
  onClose: () => void;
  onRestoreVersion: (version: string) => void;
  onDuplicateVersion: (version: string) => void;
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export const TemplateVersionModal: React.FC<TemplateVersionModalProps> = ({
  template,
  record,
  onClose,
  onRestoreVersion,
  onDuplicateVersion,
}) => {
  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-3 sm:p-5"
      data-testid="template-version-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`Riwayat Versi ${template.name}`}
    >
      <div className="flex max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 shrink-0 text-amber-400" />
              <h2 className="truncate text-sm font-bold text-zinc-100">
                Riwayat Versi — {template.name}
              </h2>
            </div>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              Dibuat: {formatDateTime(record.createdAt)} · Diubah: {formatDateTime(record.updatedAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Tutup riwayat versi"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {record.versions.map((snap, idx) => {
            const isCurrent = idx === 0;
            return (
              <div
                key={`${snap.version}-${snap.savedAt}`}
                data-testid={`version-item-${snap.version}`}
                className={`rounded-xl border p-3 text-xs ${
                  isCurrent
                    ? "border-amber-500/60 bg-zinc-950"
                    : "border-zinc-800 bg-zinc-950"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono-num text-[11px] font-bold text-amber-300">
                      v{snap.version}
                    </span>
                    <span className="font-semibold text-zinc-100">{snap.label}</span>
                    {isCurrent && (
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                        Aktif
                      </span>
                    )}
                  </div>
                  <span className="flex items-center gap-1 text-[10px] text-zinc-400">
                    <Clock className="h-3 w-3" />
                    {formatDateTime(snap.savedAt)}
                  </span>
                </div>
                {snap.note && <p className="mt-1.5 text-[11px] text-zinc-300">{snap.note}</p>}
                <p className="mt-1 text-[10px] text-zinc-500">
                  {snap.config.tracks.length} track · {snap.config.clips.length} klip ·{" "}
                  {snap.config.defaultDurationSec}d · {snap.config.defaultAspectRatio}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => onDuplicateVersion(snap.version)}
                    data-testid={`version-dup-${snap.version}`}
                    className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800"
                  >
                    <Copy className="h-3 w-3" />
                    Duplikasi Versi
                  </button>
                  {!isCurrent && (
                    <button
                      type="button"
                      onClick={() => onRestoreVersion(snap.version)}
                      data-testid={`version-restore-${snap.version}`}
                      className="inline-flex items-center gap-1 rounded bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-500"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Pulihkan
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end border-t border-zinc-800 bg-zinc-950 px-4 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
