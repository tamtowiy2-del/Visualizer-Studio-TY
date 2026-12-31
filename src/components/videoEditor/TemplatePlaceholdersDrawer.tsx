import React, { useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Film,
  Image as ImageIcon,
  Layers,
  Lock,
  Music,
  Plus,
  Replace,
  Trash2,
  Type,
  Upload,
  X,
} from "lucide-react";
import type {
  TemplateAspectRatio,
  TemplatePlaceholderGroup,
  TemplatePlaceholderRole,
} from "../../types/templateEngine";
import type { EditorClip, MediaAsset, VideoEditorProject } from "../../types/videoEditor";
import {
  ALL_TEMPLATE_ASPECT_RATIOS,
  PLACEHOLDER_ROLE_LABELS,
} from "../../utils/templateEngine";

interface TemplatePlaceholdersDrawerProps {
  project: VideoEditorProject;
  onClose: () => void;
  onSelectClip: (clipId: string) => void;
  onUploadAndReplace: (placeholderId: string, file: File) => Promise<void>;
  onUploadAndReplaceAll: (files: File[]) => Promise<void>;
  onReplaceWithAsset: (placeholderId: string, asset: MediaAsset) => void;
  onRemoveMedia: (placeholderId: string) => void;
  onAddSlot: (role: TemplatePlaceholderRole) => void;
  onReorderSlots: (orderedPlaceholderIds: string[]) => void;
  onUpdateText: (placeholderId: string, content: string) => void;
  onUpdateTransform: (
    placeholderId: string,
    patch: {
      duration?: number;
      positionX?: number;
      positionY?: number;
      scaleX?: number;
      scaleY?: number;
      rotation?: number;
      cropTop?: number;
      cropRight?: number;
      cropBottom?: number;
      cropLeft?: number;
    },
  ) => void;
  onConvertAspectRatio: (aspect: TemplateAspectRatio) => void;
}

const ALL_ROLES = Object.keys(PLACEHOLDER_ROLE_LABELS) as TemplatePlaceholderRole[];

const GROUP_META: Record<
  TemplatePlaceholderGroup,
  { label: string; icon: React.ReactNode; badgeClass: string }
> = {
  video: {
    label: "Video Placeholders",
    icon: <Film className="h-3.5 w-3.5 text-sky-400" />,
    badgeClass: "text-sky-300",
  },
  image: {
    label: "Image Placeholders",
    icon: <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />,
    badgeClass: "text-emerald-300",
  },
  audio: {
    label: "Audio Placeholders",
    icon: <Music className="h-3.5 w-3.5 text-teal-400" />,
    badgeClass: "text-teal-300",
  },
  text: {
    label: "Text Placeholders",
    icon: <Type className="h-3.5 w-3.5 text-amber-400" />,
    badgeClass: "text-amber-300",
  },
};

const GROUPS: TemplatePlaceholderGroup[] = ["video", "image", "audio", "text"];

export const TemplatePlaceholdersDrawer: React.FC<TemplatePlaceholdersDrawerProps> = ({
  project,
  onClose,
  onSelectClip,
  onUploadAndReplace,
  onUploadAndReplaceAll,
  onReplaceWithAsset,
  onRemoveMedia,
  onAddSlot,
  onReorderSlots,
  onUpdateText,
  onUpdateTransform,
  onConvertAspectRatio,
}) => {
  const replaceAllInputRef = useRef<HTMLInputElement>(null);
  const perSlotInputRef = useRef<HTMLInputElement>(null);
  const activeSlotIdRef = useRef<string | null>(null);
  const [newRole, setNewRole] = useState<TemplatePlaceholderRole>("b_roll");
  const [expandedSlotId, setExpandedSlotId] = useState<string | null>(null);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);

  const allPlaceholderClips = useMemo(() => {
    return project.clips
      .filter((c) => Boolean(c.templatePlaceholder))
      .sort((a, b) => a.startTime - b.startTime);
  }, [project.clips]);

  const hiddenCount = useMemo(
    () => allPlaceholderClips.filter((c) => c.templatePlaceholder?.accessMode === "hidden").length,
    [allPlaceholderClips],
  );

  const placeholderClips = useMemo(
    () => allPlaceholderClips.filter((c) => c.templatePlaceholder?.accessMode !== "hidden"),
    [allPlaceholderClips],
  );

  const mediaOrderIds = useMemo(
    () =>
      placeholderClips
        .filter((c) => c.templatePlaceholder && c.templatePlaceholder.group !== "text")
        .map((c) => c.templatePlaceholder!.placeholderId),
    [placeholderClips],
  );

  const grouped = useMemo(() => {
    const map: Record<TemplatePlaceholderGroup, EditorClip[]> = {
      video: [],
      image: [],
      audio: [],
      text: [],
    };
    for (const c of placeholderClips) {
      const grp = c.templatePlaceholder!.group;
      map[grp].push(c);
    }
    return map;
  }, [placeholderClips]);

  const unfilledRequiredCount = placeholderClips.filter(
    (c) => c.templatePlaceholder?.required && !c.templatePlaceholder.filled,
  ).length;

  const moveMediaSlot = (placeholderId: string, dir: -1 | 1) => {
    const idx = mediaOrderIds.indexOf(placeholderId);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= mediaOrderIds.length) return;
    const copy = [...mediaOrderIds];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    onReorderSlots(copy);
  };

  const compatibleAssetsFor = (group: TemplatePlaceholderGroup): MediaAsset[] => {
    return project.assets.filter((a) => {
      if (a.missing) return false;
      if (group === "audio") return a.kind === "audio";
      if (group === "image") return a.kind === "image" || a.kind === "video";
      if (group === "video") return a.kind === "video" || a.kind === "image";
      return false;
    });
  };

  return (
    <div
      className="fixed inset-y-0 right-0 z-[80] flex w-full max-w-[400px] flex-col border-l border-zinc-700 bg-zinc-900 shadow-2xl"
      data-testid="template-placeholders-drawer"
      role="dialog"
      aria-label="Slot Template Dinamis"
    >
      <input
        ref={replaceAllInputRef}
        type="file"
        multiple
        accept="video/*,image/*,audio/*"
        className="hidden"
        onChange={async (e) => {
          const list = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = "";
          if (list.length === 0) return;
          setBusyMessage(`Mengganti ${list.length} media...`);
          try {
            await onUploadAndReplaceAll(list);
          } finally {
            setBusyMessage(null);
          }
        }}
      />
      <input
        ref={perSlotInputRef}
        type="file"
        accept="video/*,image/*,audio/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          const phId = activeSlotIdRef.current;
          e.target.value = "";
          if (!file || !phId) return;
          setBusyMessage(`Memuat "${file.name}"...`);
          try {
            await onUploadAndReplace(phId, file);
          } finally {
            setBusyMessage(null);
          }
        }}
      />

      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 shrink-0 text-sky-400" />
            <h2 className="truncate text-xs font-bold text-zinc-100">
              {project.appliedTemplateMeta?.name ?? "Slot Template Dinamis"}
            </h2>
          </div>
          <p className="mt-0.5 text-[10px] text-zinc-400">
            {placeholderClips.length} slot
            {hiddenCount > 0 ? ` (${hiddenCount} tersembunyi)` : ""} ·{" "}
            {unfilledRequiredCount > 0 ? (
              <span className="font-semibold text-amber-400">
                {unfilledRequiredCount} wajib belum terisi
              </span>
            ) : (
              <span className="text-emerald-400">Semua slot wajib siap</span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          data-testid="tpl-drawer-close-btn"
          className="rounded border border-zinc-700 bg-zinc-900 p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          aria-label="Tutup panel slot template"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Quick Actions: Replace All + Aspect Ratio Convert */}
      <div className="space-y-2 border-b border-zinc-800 bg-zinc-950 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => replaceAllInputRef.current?.click()}
            data-testid="tpl-replace-all-btn"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-sky-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-sky-500"
          >
            <Upload className="h-3.5 w-3.5" />
            Replace All Media
          </button>
        </div>

        <div>
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
            Konversi Rasio Aspek Cerdas
          </div>
          <div className="grid grid-cols-5 gap-1">
            {ALL_TEMPLATE_ASPECT_RATIOS.map((ratio) => {
              const active = project.aspectRatio === ratio;
              return (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => onConvertAspectRatio(ratio)}
                  data-testid={`tpl-aspect-${ratio}`}
                  className={`rounded border px-1 py-1 text-[10px] font-bold transition ${
                    active
                      ? "border-sky-500 bg-sky-600 text-white"
                      : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
                  }`}
                >
                  {ratio}
                </button>
              );
            })}
          </div>
        </div>

        {/* Add new placeholder slot */}
        <div className="flex items-center gap-1.5">
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as TemplatePlaceholderRole)}
            data-testid="tpl-add-role-select"
            className="min-w-0 flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200 outline-none"
          >
            {ALL_ROLES.map((r) => (
              <option key={r} value={r}>
                {PLACEHOLDER_ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onAddSlot(newRole)}
            data-testid="tpl-add-slot-btn"
            className="flex shrink-0 items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Media
          </button>
        </div>

        {busyMessage && (
          <div className="rounded bg-sky-950 px-2 py-1 text-[11px] font-medium text-sky-300">
            {busyMessage}
          </div>
        )}
      </div>

      {/* Placeholder Groups */}
      <div className="flex-1 space-y-4 overflow-y-auto px-3.5 py-3">
        {placeholderClips.length === 0 ? (
          <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-center text-xs text-zinc-400">
            Proyek ini belum memiliki slot placeholder template. Gunakan tombol{" "}
            <span className="font-semibold text-zinc-200">Add Media</span> di atas untuk menambah
            slot atau pilih template dari Pustaka Template.
          </div>
        ) : (
          GROUPS.map((group) => {
            const items = grouped[group];
            if (items.length === 0) return null;
            const meta = GROUP_META[group];
            return (
              <section key={group} className="space-y-2">
                <div className="flex items-center gap-1.5 border-b border-zinc-800 pb-1 text-[11px] font-bold uppercase tracking-wide text-zinc-300">
                  {meta.icon}
                  <span>{meta.label}</span>
                  <span className="ml-auto text-[10px] text-zinc-500">{items.length}</span>
                </div>

                {items.map((clip) => {
                  const ph = clip.templatePlaceholder!;
                  const isLocked = ph.accessMode === "locked";
                  const isText = ph.group === "text";
                  const isExpanded = expandedSlotId === ph.placeholderId;
                  const compatAssets = isText ? [] : compatibleAssetsFor(ph.group);
                  const mediaIdx = mediaOrderIds.indexOf(ph.placeholderId);
                  const assignedAsset = clip.assetId
                    ? project.assets.find((a) => a.id === clip.assetId)
                    : undefined;

                  return (
                    <div
                      key={ph.placeholderId}
                      data-testid={`tpl-slot-${ph.placeholderId}`}
                      className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950 p-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectClip(clip.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`text-xs font-bold ${meta.badgeClass}`}>
                              {ph.label}
                            </span>
                            {ph.required && (
                              <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                                Wajib
                              </span>
                            )}
                            {isLocked && (
                              <span
                                data-testid={`tpl-locked-badge-${ph.placeholderId}`}
                                className="inline-flex items-center gap-0.5 rounded bg-zinc-800 px-1 py-0.5 text-[9px] font-bold uppercase text-zinc-300"
                              >
                                <Lock className="h-2.5 w-2.5" />
                                Locked
                              </span>
                            )}
                            {ph.filled ? (
                              <span className="rounded bg-emerald-500/20 px-1 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                                Terisi
                              </span>
                            ) : (
                              <span className="rounded bg-zinc-800 px-1 py-0.5 text-[9px] font-semibold uppercase text-zinc-400">
                                Kosong
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-[10px] text-zinc-400">
                            {isText
                              ? `${clip.startTime.toFixed(1)}d · ${clip.duration.toFixed(1)}d`
                              : assignedAsset
                                ? `${assignedAsset.name} (${clip.duration.toFixed(1)}d)`
                                : `Belum diisi · ${clip.duration.toFixed(1)}d · Animasi & efek siap`}
                          </p>
                        </button>

                        {!isText && (
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              disabled={isLocked || mediaIdx <= 0}
                              onClick={() => moveMediaSlot(ph.placeholderId, -1)}
                              title={isLocked ? "Slot dikunci" : "Geser urutan ke atas"}
                              className="rounded border border-zinc-800 bg-zinc-900 p-1 text-zinc-400 hover:text-white disabled:opacity-30"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={isLocked || mediaIdx < 0 || mediaIdx >= mediaOrderIds.length - 1}
                              onClick={() => moveMediaSlot(ph.placeholderId, 1)}
                              title={isLocked ? "Slot dikunci" : "Geser urutan ke bawah"}
                              className="rounded border border-zinc-800 bg-zinc-900 p-1 text-zinc-400 hover:text-white disabled:opacity-30"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>

                      {isLocked ? (
                        <p className="rounded border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-[10px] text-zinc-400">
                          Elemen ini dikunci oleh pembuat template dan tidak dapat diubah.
                        </p>
                      ) : isText ? (
                        <textarea
                          rows={2}
                          value={clip.textStyle?.content ?? ""}
                          onChange={(e) => onUpdateText(ph.placeholderId, e.target.value)}
                          data-testid={`tpl-text-input-${ph.placeholderId}`}
                          className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-100 outline-none focus:border-sky-500"
                          placeholder={`Masukkan ${ph.label}`}
                        />
                      ) : (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                activeSlotIdRef.current = ph.placeholderId;
                                perSlotInputRef.current?.click();
                              }}
                              data-testid={`tpl-replace-btn-${ph.placeholderId}`}
                              className="flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-[10px] font-semibold text-zinc-100 transition hover:bg-sky-600 hover:text-white"
                            >
                              <Replace className="h-3 w-3" />
                              Replace Media
                            </button>
                            {ph.filled && (
                              <button
                                type="button"
                                onClick={() => onRemoveMedia(ph.placeholderId)}
                                data-testid={`tpl-remove-btn-${ph.placeholderId}`}
                                className="flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-[10px] font-semibold text-red-300 transition hover:bg-red-950"
                              >
                                <Trash2 className="h-3 w-3" />
                                Remove
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSlotId(isExpanded ? null : ph.placeholderId)
                              }
                              className="ml-auto rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-[10px] font-semibold text-zinc-300 hover:text-white"
                            >
                              {isExpanded ? "Tutup" : "Atur"}
                            </button>
                          </div>

                          {compatAssets.length > 0 && (
                            <select
                              value={clip.assetId ?? ""}
                              onChange={(e) => {
                                const found = compatAssets.find((a) => a.id === e.target.value);
                                if (found) onReplaceWithAsset(ph.placeholderId, found);
                              }}
                              className="w-full rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-[10px] text-zinc-200 outline-none"
                            >
                              <option value="">Pilih dari Media Library...</option>
                              {compatAssets.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.name} ({a.kind})
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}

                      {/* Transform / Duration / Crop quick controls */}
                      {!isLocked && (isExpanded || isText) && (
                        <div className="grid grid-cols-3 gap-1.5 border-t border-zinc-800 pt-2 text-[10px]">
                          <label className="space-y-0.5">
                            <span className="text-zinc-400">Durasi (d)</span>
                            <input
                              type="number"
                              step={0.5}
                              min={0.5}
                              max={600}
                              value={Number(clip.duration.toFixed(1))}
                              onChange={(e) =>
                                onUpdateTransform(ph.placeholderId, {
                                  duration: Number(e.target.value) || clip.duration,
                                })
                              }
                              className="w-full rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-zinc-100 outline-none"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="text-zinc-400">Pos X</span>
                            <input
                              type="number"
                              value={Math.round(clip.transform.positionX)}
                              onChange={(e) =>
                                onUpdateTransform(ph.placeholderId, {
                                  positionX: Number(e.target.value) || 0,
                                })
                              }
                              className="w-full rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-zinc-100 outline-none"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="text-zinc-400">Pos Y</span>
                            <input
                              type="number"
                              value={Math.round(clip.transform.positionY)}
                              onChange={(e) =>
                                onUpdateTransform(ph.placeholderId, {
                                  positionY: Number(e.target.value) || 0,
                                })
                              }
                              className="w-full rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-zinc-100 outline-none"
                            />
                          </label>
                          {!isText && (
                            <>
                              <label className="space-y-0.5">
                                <span className="text-zinc-400">Scale</span>
                                <input
                                  type="number"
                                  step={0.05}
                                  min={0.1}
                                  max={4}
                                  value={Number(clip.transform.scaleX.toFixed(2))}
                                  onChange={(e) => {
                                    const val = Number(e.target.value) || 1;
                                    onUpdateTransform(ph.placeholderId, {
                                      scaleX: val,
                                      scaleY: val,
                                    });
                                  }}
                                  className="w-full rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-zinc-100 outline-none"
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span className="text-zinc-400">Rotasi (°)</span>
                                <input
                                  type="number"
                                  value={Math.round(clip.transform.rotation)}
                                  onChange={(e) =>
                                    onUpdateTransform(ph.placeholderId, {
                                      rotation: Number(e.target.value) || 0,
                                    })
                                  }
                                  className="w-full rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-zinc-100 outline-none"
                                />
                              </label>
                              <label className="space-y-0.5">
                                <span className="text-zinc-400">Crop (%)</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={45}
                                  value={Math.round(clip.transform.cropTop)}
                                  onChange={(e) => {
                                    const v = Number(e.target.value) || 0;
                                    onUpdateTransform(ph.placeholderId, {
                                      cropTop: v,
                                      cropRight: v,
                                      cropBottom: v,
                                      cropLeft: v,
                                    });
                                  }}
                                  className="w-full rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-zinc-100 outline-none"
                                />
                              </label>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            );
          })
        )}
      </div>
    </div>
  );
};
