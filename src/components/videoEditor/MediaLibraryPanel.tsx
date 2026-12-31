import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Copy,
  Eye,
  Film,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Link2,
  Music,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from "lucide-react";
import type {
  EditorEffectType,
  EditorTransitionType,
  MediaAsset,
  MediaFilterKind,
  MediaFolder,
  MediaSortKey,
  TransitionDirection,
} from "../../types/videoEditor";
import {
  PHASE2_TRANSITION_LIBRARY,
  PHASE2_VIDEO_EFFECT_LIBRARY,
  TEXT_TEMPLATES,
  type TextTemplatePreset,
} from "../../utils/videoEditorPhase2";
import {
  PARTICLE_CATEGORIES,
  VIDEO_EDITOR_PARTICLE_PRESETS,
  type ParticleCategory,
  type ParticlePresetDef,
} from "../../utils/videoEditorParticles";
import {
  VIDEO_EDITOR_TEMPLATES,
  VIDEO_TEMPLATE_CATEGORIES,
  type VideoTemplateCategory,
  type VideoTemplatePreset,
} from "../../utils/videoEditorTemplates";
import { filterAndSortMediaAssets, formatFileSize } from "../../utils/videoEditorMedia";
import { formatRulerTime } from "../../utils/timelineClock";
import { Clapperboard, Flame, Newspaper } from "lucide-react";

export type LeftSidebarTab =
  | "media"
  | "video_templates"
  | "particles"
  | "templates"
  | "effects"
  | "transitions";

interface MediaLibraryPanelProps {
  activeTab: LeftSidebarTab;
  onTabChange: (tab: LeftSidebarTab) => void;
  assets: MediaAsset[];
  folders: MediaFolder[];
  assetObjectUrls: Map<string, string>;
  usedAssetIds: Set<string>;
  hasSelectedVisualClip: boolean;
  canImportFromVisualizer: boolean;
  onImportFiles: (files: File[], folderId: string | null) => void;
  onImportFromVisualizer: () => void;
  onAddAssetToTimeline: (asset: MediaAsset) => void;
  onAddTextTemplate: (template: TextTemplatePreset) => void;
  onApplyVideoTemplate?: (template: VideoTemplatePreset) => void;
  onAddParticlePreset?: (preset: ParticlePresetDef) => void;
  onRenameAsset: (assetId: string, name: string) => void;
  onDuplicateAsset: (assetId: string) => void;
  onDeleteAsset: (assetId: string) => void;
  onReplaceOrRelinkAsset: (assetId: string, file: File) => void;
  onMoveAssetToFolder: (assetId: string, folderId: string | null) => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onApplyEffect: (type: EditorEffectType) => void;
  onApplyTransition: (
    target: "in" | "out",
    type: EditorTransitionType,
    direction: TransitionDirection,
    intensity: number,
  ) => void;
  onPreviewTransition: (
    target: "in" | "out",
    type: EditorTransitionType,
    direction: TransitionDirection,
    intensity: number,
  ) => void;
}

export const MediaLibraryPanel: React.FC<MediaLibraryPanelProps> = ({
  activeTab,
  onTabChange,
  assets,
  folders,
  assetObjectUrls,
  usedAssetIds,
  hasSelectedVisualClip,
  canImportFromVisualizer,
  onImportFiles,
  onImportFromVisualizer,
  onAddAssetToTimeline,
  onAddTextTemplate,
  onApplyVideoTemplate,
  onAddParticlePreset,
  onRenameAsset,
  onDuplicateAsset,
  onDeleteAsset,
  onReplaceOrRelinkAsset,
  onMoveAssetToFolder,
  onCreateFolder,
  onDeleteFolder,
  onApplyEffect,
  onApplyTransition,
  onPreviewTransition,
}) => {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<MediaFilterKind>("all");
  const [folderId, setFolderId] = useState<string | null | "all">("all");
  const [sortBy, setSortBy] = useState<MediaSortKey>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [isDragOver, setIsDragOver] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);
  const [relinkTargetId, setRelinkTargetId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [transitionTarget, setTransitionTarget] = useState<"in" | "out">("in");
  const [transitionDir, setTransitionDir] = useState<TransitionDirection>("left");
  const [transitionIntensity, setTransitionIntensity] = useState(1);
  const [tplCategory, setTplCategory] = useState<VideoTemplateCategory | "Semua">("Semua");
  const [particleCategory, setParticleCategory] = useState<ParticleCategory | "Semua">("Semua");
  const [effectSearch, setEffectSearch] = useState("");
  const [transitionSearch, setTransitionSearch] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const relinkInputRef = useRef<HTMLInputElement>(null);

  const filteredAssets = useMemo(
    () =>
      filterAndSortMediaAssets({
        assets,
        search,
        filter,
        folderId,
        sortBy,
        sortDir,
      }),
    [assets, search, filter, folderId, sortBy, sortDir],
  );

  const missingCount = useMemo(() => assets.filter((a) => a.missing).length, [assets]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      onImportFiles(files, folderId === "all" ? null : folderId);
    }
  };

  const commitFolder = () => {
    const trimmed = newFolderName.trim();
    if (trimmed) onCreateFolder(trimmed);
    setNewFolderName("");
    setCreatingFolder(false);
  };

  const commitRename = () => {
    if (editingAssetId && editingName.trim()) {
      onRenameAsset(editingAssetId, editingName.trim());
    }
    setEditingAssetId(null);
    setEditingName("");
  };

  const triggerRelink = (assetId: string) => {
    setRelinkTargetId(assetId);
    relinkInputRef.current?.click();
  };

  const renderAssetIcon = (kind: MediaAsset["kind"]) => {
    if (kind === "video") return <Film className="h-4 w-4 text-sky-400" />;
    if (kind === "audio") return <Music className="h-4 w-4 text-emerald-400" />;
    return <ImageIcon className="h-4 w-4 text-amber-400" />;
  };

  return (
    <div
      className="flex h-full flex-col bg-zinc-950 text-zinc-100 select-none"
      data-testid="ve-left-panel"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*,audio/*,image/*,.mp4,.webm,.mov,.mkv,.m4v,.3gp,.avi,.mp3,.wav,.m4a,.aac,.ogg,.flac,.opus,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.heif,.svg"
        className="hidden"
        data-testid="ve-media-file-input"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) {
            onImportFiles(files, folderId === "all" ? null : folderId);
          }
          e.target.value = "";
        }}
      />
      <input
        ref={relinkInputRef}
        type="file"
        accept="video/*,audio/*,image/*,.mp4,.webm,.mov,.mkv,.m4v,.3gp,.avi,.mp3,.wav,.m4a,.aac,.ogg,.flac,.opus,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.heif,.svg"
        className="hidden"
        data-testid="ve-relink-file-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && relinkTargetId) {
            onReplaceOrRelinkAsset(relinkTargetId, file);
          }
          setRelinkTargetId(null);
          e.target.value = "";
        }}
      />

      {/* Sidebar Tabs (6 compact tabs) */}
      <div className="grid grid-cols-6 border-b border-zinc-800 bg-zinc-900/70">
        {(
          [
            { id: "media", label: "Media", icon: Folder },
            { id: "video_templates", label: "Tmpl", icon: Clapperboard },
            { id: "particles", label: "Part.", icon: Flame },
            { id: "templates", label: "Teks", icon: Type },
            { id: "effects", label: "Efek", icon: Sparkles },
            { id: "transitions", label: "Trans.", icon: Layers },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              data-testid={`ve-tab-${tab.id}`}
              className={`flex flex-col items-center justify-center gap-0.5 border-b-2 px-0.5 py-2 text-[9px] font-semibold transition ${
                active
                  ? "border-sky-500 bg-zinc-900 text-sky-400"
                  : "border-transparent text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* MEDIA TAB */}
      {activeTab === "media" && (
        <div
          className={`flex min-h-0 flex-1 flex-col ${isDragOver ? "ring-2 ring-inset ring-sky-500" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
        >
          <div className="space-y-2 border-b border-zinc-800 p-2.5">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                data-testid="ve-import-media-btn"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500"
              >
                <Upload className="h-3.5 w-3.5" />
                Import Media
              </button>
              <button
                type="button"
                onClick={() => setCreatingFolder((v) => !v)}
                title="Buat Folder"
                data-testid="ve-create-folder-btn"
                className="flex items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-300 transition hover:border-zinc-600 hover:text-white"
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            </div>

            {canImportFromVisualizer && (
              <button
                type="button"
                onClick={onImportFromVisualizer}
                data-testid="ve-import-visualizer-btn"
                className="flex w-full items-center justify-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-medium text-sky-300 transition hover:bg-zinc-800"
              >
                <Link2 className="h-3 w-3" />
                Ambil Aset dari Visualizer
              </button>
            )}

            {creatingFolder && (
              <div className="flex gap-1">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitFolder();
                    if (e.key === "Escape") setCreatingFolder(false);
                  }}
                  placeholder="Nama folder baru..."
                  autoFocus
                  data-testid="ve-folder-name-input"
                  className="min-w-0 flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-100 outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={commitFolder}
                  data-testid="ve-folder-save-btn"
                  className="rounded bg-sky-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-sky-500"
                >
                  OK
                </button>
              </div>
            )}

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari media..."
                data-testid="ve-media-search"
                className="w-full rounded-md border border-zinc-800 bg-zinc-900 py-1.5 pr-7 pl-7 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-sky-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="flex gap-1.5">
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value as MediaFilterKind)}
                data-testid="ve-media-filter"
                className="min-w-0 flex-1 rounded border border-zinc-800 bg-zinc-900 px-1.5 py-1 text-[11px] text-zinc-200 outline-none focus:border-sky-500"
              >
                <option value="all">Semua ({assets.length})</option>
                <option value="video">Video</option>
                <option value="audio">Audio</option>
                <option value="image">Gambar</option>
                <option value="missing">Hilang ({missingCount})</option>
              </select>
              <select
                value={`${sortBy}:${sortDir}`}
                onChange={(e) => {
                  const [k, d] = e.target.value.split(":") as [MediaSortKey, "asc" | "desc"];
                  setSortBy(k);
                  setSortDir(d);
                }}
                data-testid="ve-media-sort"
                className="min-w-0 flex-1 rounded border border-zinc-800 bg-zinc-900 px-1.5 py-1 text-[11px] text-zinc-200 outline-none focus:border-sky-500"
              >
                <option value="createdAt:desc">Terbaru</option>
                <option value="name:asc">Nama A–Z</option>
                <option value="name:desc">Nama Z–A</option>
                <option value="duration:desc">Durasi Terpanjang</option>
                <option value="size:desc">Ukuran Terbesar</option>
                <option value="kind:asc">Tipe</option>
              </select>
            </div>

            {folders.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                <button
                  type="button"
                  onClick={() => setFolderId("all")}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                    folderId === "all"
                      ? "bg-sky-600/30 text-sky-300 ring-1 ring-sky-500/60"
                      : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() => setFolderId(null)}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                    folderId === null
                      ? "bg-sky-600/30 text-sky-300 ring-1 ring-sky-500/60"
                      : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  Root
                </button>
                {folders.map((f) => (
                  <div
                    key={f.id}
                    className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      folderId === f.id
                        ? "bg-sky-600/30 text-sky-300 ring-1 ring-sky-500/60"
                        : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    <button type="button" onClick={() => setFolderId(f.id)}>
                      {f.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (folderId === f.id) setFolderId("all");
                        onDeleteFolder(f.id);
                      }}
                      title="Hapus folder"
                      className="text-zinc-500 hover:text-rose-400"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2 space-y-2">
            {filteredAssets.length === 0 ? (
              <div
                className="flex h-full min-h-[160px] flex-col items-center justify-center rounded-lg border border-dashed border-zinc-800 bg-zinc-900/30 p-4 text-center"
                data-testid="ve-media-empty"
              >
                <Upload className="mb-2 h-6 w-6 text-zinc-500" />
                <p className="text-xs font-medium text-zinc-300">
                  {assets.length === 0 ? "Tarik & lepas media ke sini" : "Tidak ada media cocok"}
                </p>
                <p className="mt-1 text-[11px] text-zinc-500">
                  Mendukung Video, Audio, dan Gambar (multi-file).
                </p>
              </div>
            ) : (
              filteredAssets.map((asset) => {
                const isUsed = usedAssetIds.has(asset.id);
                const isEditing = editingAssetId === asset.id;
                const isConfirmDelete = confirmDeleteId === asset.id;
                return (
                  <div
                    key={asset.id}
                    draggable={!asset.missing}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        "application/x-tyve-asset",
                        JSON.stringify({ assetId: asset.id }),
                      );
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    data-testid={`ve-asset-card-${asset.id}`}
                    className={`group rounded-md border p-1.5 transition ${
                      asset.missing
                        ? "border-amber-500/60 bg-amber-950/20"
                        : "border-zinc-800 bg-zinc-900/70 hover:border-zinc-600"
                    }`}
                  >
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewAsset(asset)}
                        title="Pratinjau media"
                        className="relative flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded bg-zinc-950 ring-1 ring-zinc-800"
                      >
                        {asset.thumbnailUrl && !asset.missing ? (
                          <img
                            src={asset.thumbnailUrl}
                            alt={asset.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          renderAssetIcon(asset.kind)
                        )}
                        {asset.durationSec > 0 && (
                          <span className="absolute right-0.5 bottom-0.5 rounded bg-black/80 px-1 text-[9px] font-mono text-zinc-100">
                            {formatRulerTime(asset.durationSec)}
                          </span>
                        )}
                        {asset.missing && (
                          <span className="absolute inset-0 flex items-center justify-center bg-amber-950/75 text-amber-300">
                            <AlertTriangle className="h-4 w-4" />
                          </span>
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitRename();
                              if (e.key === "Escape") setEditingAssetId(null);
                            }}
                            onBlur={commitRename}
                            autoFocus
                            className="w-full rounded border border-sky-500 bg-zinc-950 px-1 py-0.5 text-[11px] text-white outline-none"
                          />
                        ) : (
                          <p
                            className="truncate text-xs font-medium text-zinc-100"
                            title={asset.originalName}
                          >
                            {asset.name}
                          </p>
                        )}
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10px] text-zinc-400">
                          <span className="uppercase">{asset.kind}</span>
                          <span>•</span>
                          <span>{formatFileSize(asset.sizeBytes)}</span>
                          {asset.width > 0 && asset.height > 0 && (
                            <>
                              <span>•</span>
                              <span>
                                {asset.width}×{asset.height}
                              </span>
                            </>
                          )}
                        </div>
                        {asset.missing && (
                          <p className="mt-0.5 text-[10px] font-semibold text-amber-400">
                            Media hilang — klik Relink
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-1.5 flex items-center justify-between gap-1 border-t border-zinc-800/80 pt-1">
                      <button
                        type="button"
                        onClick={() => onAddAssetToTimeline(asset)}
                        data-testid={`ve-add-to-timeline-${asset.id}`}
                        className="flex items-center gap-1 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300 transition hover:bg-sky-600 hover:text-white"
                      >
                        <Plus className="h-3 w-3" />
                        Timeline
                      </button>

                      <div className="flex items-center gap-0.5">
                        {folders.length > 0 && (
                          <select
                            value={asset.folderId ?? ""}
                            onChange={(e) =>
                              onMoveAssetToFolder(asset.id, e.target.value || null)
                            }
                            title="Pindah ke folder"
                            className="max-w-[66px] rounded bg-zinc-950 px-1 py-0.5 text-[9px] text-zinc-400 outline-none"
                          >
                            <option value="">Root</option>
                            {folders.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() => setPreviewAsset(asset)}
                          title="Pratinjau"
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                        >
                          <Eye className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAssetId(asset.id);
                            setEditingName(asset.name);
                          }}
                          title="Ganti nama"
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateAsset(asset.id)}
                          title="Duplikasi"
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerRelink(asset.id)}
                          title={asset.missing ? "Relink media hilang" : "Ganti file media"}
                          className={`rounded p-1 hover:bg-zinc-800 ${
                            asset.missing
                              ? "text-amber-400 hover:text-amber-300"
                              : "text-zinc-400 hover:text-white"
                          }`}
                        >
                          <RefreshCw className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isUsed && !isConfirmDelete) {
                              setConfirmDeleteId(asset.id);
                              return;
                            }
                            setConfirmDeleteId(null);
                            onDeleteAsset(asset.id);
                          }}
                          title={isUsed ? "Dipakai di timeline — klik lagi untuk hapus" : "Hapus"}
                          className={`rounded p-1 hover:bg-zinc-800 ${
                            isConfirmDelete
                              ? "bg-rose-600/30 text-rose-300"
                              : "text-zinc-400 hover:text-rose-400"
                          }`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {isConfirmDelete && (
                      <div className="mt-1 flex items-center justify-between rounded bg-rose-950/50 px-1.5 py-1 text-[10px] text-rose-200">
                        <span>Dipakai di timeline. Hapus?</span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteAsset(asset.id);
                            }}
                            className="rounded bg-rose-600 px-1.5 py-0.5 font-semibold text-white"
                          >
                            Ya
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-200"
                          >
                            Batal
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 25 VIDEO TEMPLATES TAB (incl. Berita) */}
      {activeTab === "video_templates" && (
        <div
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
          data-testid="ve-video-templates-panel"
        >
          <div className="shrink-0 space-y-1.5 border-b border-zinc-800 p-2">
            <p className="text-[10px] text-zinc-400">
              <strong className="text-sky-300">{VIDEO_EDITOR_TEMPLATES.length} Template Video</strong> siap pakai (termasuk Berita & Ticker). Klik untuk menerapkan ke proyek.
            </p>
            <div className="flex flex-wrap gap-1">
              {(["Semua", ...VIDEO_TEMPLATE_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setTplCategory(cat)}
                  className={`rounded px-1.5 py-0.5 text-[9px] font-semibold transition ${
                    tplCategory === cat
                      ? "bg-sky-600 text-white"
                      : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
            {VIDEO_EDITOR_TEMPLATES.filter(
              (t) => tplCategory === "Semua" || t.category === tplCategory,
            ).map((tpl) => {
              const isNews = tpl.category === "Berita";
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onApplyVideoTemplate?.(tpl)}
                  data-testid={`ve-video-template-${tpl.id}`}
                  className={`flex w-full flex-col items-start gap-1 rounded-md border p-2 text-left transition ${
                    isNews
                      ? "border-rose-500/45 bg-rose-950/20 hover:border-rose-400 hover:bg-rose-950/35"
                      : "border-zinc-800 bg-zinc-900/70 hover:border-sky-500/60 hover:bg-zinc-800/80"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1.5">
                    <span className="flex min-w-0 items-center gap-1.5 text-xs font-bold text-white">
                      {isNews && <Newspaper className="h-3.5 w-3.5 shrink-0 text-rose-400" />}
                      <span className="truncate">{tpl.name}</span>
                    </span>
                    <span
                      className="h-3 w-6 shrink-0 rounded border border-white/20"
                      style={{
                        background: `linear-gradient(135deg, ${tpl.bgColorA}, ${tpl.bgColorB})`,
                      }}
                    />
                  </div>
                  <p className="line-clamp-2 text-[10px] text-zinc-400">{tpl.description}</p>
                  <div className="flex flex-wrap items-center gap-1 text-[9px] text-zinc-400">
                    <span className={`rounded px-1 py-0.5 font-semibold ${isNews ? "bg-rose-900/60 text-rose-200" : "bg-zinc-800 text-sky-300"}`}>
                      {tpl.category}
                    </span>
                    <span className="rounded bg-zinc-950 px-1 py-0.5 font-mono">{tpl.aspectRatio}</span>
                    <span className="rounded bg-zinc-950 px-1 py-0.5 font-mono">{tpl.durationSec}s</span>
                    <span className="rounded bg-zinc-950 px-1 py-0.5">{tpl.layers.length} layer</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 40 PARTICLE PRESETS TAB */}
      {activeTab === "particles" && (
        <div
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
          data-testid="ve-particles-panel"
        >
          <div className="shrink-0 space-y-1.5 border-b border-zinc-800 p-2">
            <p className="text-[10px] text-zinc-400">
              <strong className="text-pink-300">{VIDEO_EDITOR_PARTICLE_PRESETS.length} Partikel</strong> animasi deterministik (sinkron dengan hasil export). Klik untuk menambahkan.
            </p>
            <div className="flex flex-wrap gap-1">
              {(["Semua", ...PARTICLE_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setParticleCategory(cat)}
                  className={`rounded px-1.5 py-0.5 text-[9px] font-semibold transition ${
                    particleCategory === cat
                      ? "bg-pink-600 text-white"
                      : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            <div className="grid grid-cols-2 gap-1.5">
              {VIDEO_EDITOR_PARTICLE_PRESETS.filter(
                (p) => particleCategory === "Semua" || p.category === particleCategory,
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onAddParticlePreset?.(preset)}
                  data-testid={`ve-particle-${preset.id}`}
                  className="flex flex-col items-start gap-1 rounded-md border border-zinc-800 bg-zinc-900/70 p-2 text-left transition hover:border-pink-500/60 hover:bg-zinc-800/80"
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full ring-1 ring-white/25"
                      style={{
                        background: `radial-gradient(circle, ${preset.color}, ${preset.colorSecondary ?? "#09090b"})`,
                      }}
                    />
                    <span className="truncate text-[8px] font-semibold uppercase text-zinc-500">
                      {preset.category}
                    </span>
                  </div>
                  <span className="line-clamp-1 text-[11px] font-semibold text-zinc-100">
                    {preset.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TEXT TEMPLATES TAB (Module 6) */}
      {activeTab === "templates" && (
        <div
          className="min-h-0 flex-1 overflow-y-auto p-2.5 space-y-2"
          data-testid="ve-templates-list"
        >
          <p className="text-[11px] text-zinc-400">
            Pilih template Title, Subtitle, Lower Third, Credits, atau Lirik Karaoke untuk ditambahkan ke timeline.
          </p>
          <div className="space-y-1.5">
            {TEXT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onAddTextTemplate(tpl)}
                data-testid={`ve-template-${tpl.id}`}
                className="flex w-full flex-col items-start rounded-md border border-zinc-800 bg-zinc-900/70 p-2.5 text-left transition hover:border-violet-500/60 hover:bg-zinc-800/80"
              >
                <div className="flex w-full items-center justify-between text-xs font-semibold text-zinc-100">
                  <span>{tpl.name}</span>
                  <span className="rounded bg-violet-950 px-1.5 py-0.5 text-[9px] uppercase text-violet-300">
                    {tpl.category.replace("_", " ")}
                  </span>
                </div>
                <span className="mt-1 line-clamp-2 text-[11px] text-zinc-400">
                  {tpl.previewText.replace(/\n/g, " • ")}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 35 VIDEO EFFECTS TAB (Module 9) */}
      {activeTab === "effects" && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-testid="ve-effects-list">
          <div className="shrink-0 space-y-1.5 border-b border-zinc-800 p-2">
            <p className="text-[10px] text-zinc-400">
              {hasSelectedVisualClip
                ? `${PHASE2_VIDEO_EFFECT_LIBRARY.length} efek video tersedia. Klik untuk menambahkan.`
                : "Pilih klip video/gambar/teks terlebih dahulu."}
            </p>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2 h-3 w-3 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={effectSearch}
                onChange={(e) => setEffectSearch(e.target.value)}
                placeholder="Cari dari 35 efek..."
                className="w-full rounded border border-zinc-800 bg-zinc-900 py-1 pr-2 pl-6 text-[11px] text-zinc-100 placeholder-zinc-500 outline-none focus:border-sky-500"
              />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            <div className="grid grid-cols-1 gap-1.5">
              {PHASE2_VIDEO_EFFECT_LIBRARY.filter((fx) => {
                const q = effectSearch.trim().toLowerCase();
                return !q || fx.label.toLowerCase().includes(q) || fx.description.toLowerCase().includes(q);
              }).map((fx) => (
                <button
                  key={fx.type}
                  type="button"
                  disabled={!hasSelectedVisualClip}
                  onClick={() => onApplyEffect(fx.type)}
                  data-testid={`ve-effect-${fx.type}`}
                  className="flex flex-col items-start rounded-md border border-zinc-800 bg-zinc-900/70 px-2.5 py-2 text-left transition hover:border-sky-500/60 hover:bg-zinc-800/80 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span className="flex w-full items-center justify-between text-xs font-semibold text-zinc-100">
                    <span>{fx.label}</span>
                    <Plus className="h-3.5 w-3.5 text-sky-400" />
                  </span>
                  <span className="mt-0.5 text-[10px] text-zinc-400">{fx.description}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 15 TRANSITIONS TAB (Module 10) */}
      {activeTab === "transitions" && (
        <div className="min-h-0 flex-1 overflow-y-auto p-2.5 space-y-2" data-testid="ve-transitions-list">
          <div className="flex rounded-md border border-zinc-800 bg-zinc-900 p-0.5">
            <button
              type="button"
              onClick={() => setTransitionTarget("in")}
              className={`flex-1 rounded py-1 text-[11px] font-semibold transition ${
                transitionTarget === "in"
                  ? "bg-sky-600 text-white"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Masuk (In)
            </button>
            <button
              type="button"
              onClick={() => setTransitionTarget("out")}
              className={`flex-1 rounded py-1 text-[11px] font-semibold transition ${
                transitionTarget === "out"
                  ? "bg-sky-600 text-white"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Keluar (Out)
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 rounded-md border border-zinc-800 bg-zinc-900/50 p-2 text-[10px]">
            <label className="space-y-0.5">
              <span className="text-zinc-400">Arah</span>
              <select
                value={transitionDir}
                onChange={(e) => setTransitionDir(e.target.value as TransitionDirection)}
                className="w-full rounded border border-zinc-700 bg-zinc-950 px-1 py-0.5 text-zinc-200 outline-none"
              >
                <option value="left">Kiri</option>
                <option value="right">Kanan</option>
                <option value="up">Atas</option>
                <option value="down">Bawah</option>
                <option value="in">Masuk</option>
                <option value="out">Keluar</option>
              </select>
            </label>
            <label className="space-y-0.5">
              <span className="flex justify-between text-zinc-400">
                <span>Intensitas</span>
                <span className="font-mono text-zinc-200">{transitionIntensity.toFixed(1)}</span>
              </span>
              <input
                type="range"
                min={0.2}
                max={1.5}
                step={0.1}
                value={transitionIntensity}
                onChange={(e) => setTransitionIntensity(Number(e.target.value))}
                className="mt-1 h-1 w-full accent-amber-500"
              />
            </label>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2 h-3 w-3 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={transitionSearch}
              onChange={(e) => setTransitionSearch(e.target.value)}
              placeholder={`Cari dari ${PHASE2_TRANSITION_LIBRARY.length - 1} transisi...`}
              className="w-full rounded border border-zinc-800 bg-zinc-900 py-1 pr-2 pl-6 text-[11px] text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            {PHASE2_TRANSITION_LIBRARY.filter((tr) => {
              const q = transitionSearch.trim().toLowerCase();
              return !q || tr.label.toLowerCase().includes(q) || tr.description.toLowerCase().includes(q);
            }).map((tr) => (
              <div
                key={tr.type}
                className="flex items-center justify-between gap-1 rounded-md border border-zinc-800 bg-zinc-900/70 px-2 py-1.5"
              >
                <button
                  type="button"
                  disabled={!hasSelectedVisualClip}
                  onClick={() =>
                    onApplyTransition(
                      transitionTarget,
                      tr.type,
                      transitionDir,
                      transitionIntensity,
                    )
                  }
                  data-testid={`ve-transition-${tr.type}`}
                  className="min-w-0 flex-1 text-left disabled:opacity-45"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-zinc-100 hover:text-amber-300">
                    <span className="truncate">{tr.label}</span>
                    {tr.defaultDurationSec > 0 && (
                      <span className="ml-1 font-mono text-[9px] text-zinc-500">
                        {tr.defaultDurationSec}s
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[10px] text-zinc-400">{tr.description}</p>
                </button>
                {tr.type !== "none" && (
                  <button
                    type="button"
                    disabled={!hasSelectedVisualClip}
                    onClick={() =>
                      onPreviewTransition(
                        transitionTarget,
                        tr.type,
                        transitionDir,
                        transitionIntensity,
                      )
                    }
                    title="Preview Transisi"
                    className="rounded border border-zinc-700 bg-zinc-950 p-1 text-amber-400 hover:bg-zinc-800 disabled:opacity-40"
                  >
                    <Play className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Media Preview Modal */}
      {previewAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewAsset(null)}
          data-testid="ve-media-preview-modal"
        >
          <div
            className="w-full max-w-lg rounded-lg border border-zinc-700 bg-zinc-900 p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-white">{previewAsset.name}</h3>
                <p className="text-[11px] text-zinc-400">
                  {previewAsset.originalName} • {formatFileSize(previewAsset.sizeBytes)}
                  {previewAsset.width > 0 ? ` • ${previewAsset.width}×${previewAsset.height}` : ""}
                  {previewAsset.durationSec > 0
                    ? ` • ${formatRulerTime(previewAsset.durationSec)}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex min-h-[220px] items-center justify-center overflow-hidden rounded bg-zinc-950 p-2">
              {previewAsset.missing ? (
                <div className="text-center text-amber-400">
                  <AlertTriangle className="mx-auto mb-2 h-8 w-8" />
                  <p className="text-xs font-semibold">File media tidak ditemukan.</p>
                </div>
              ) : previewAsset.kind === "image" ? (
                <img
                  src={assetObjectUrls.get(previewAsset.id) ?? previewAsset.thumbnailUrl}
                  alt={previewAsset.name}
                  className="max-h-[340px] max-w-full rounded object-contain"
                />
              ) : previewAsset.kind === "video" ? (
                <video
                  src={assetObjectUrls.get(previewAsset.id)}
                  controls
                  className="max-h-[340px] max-w-full rounded"
                />
              ) : (
                <div className="w-full space-y-3 p-4">
                  <Music className="mx-auto h-10 w-10 text-emerald-400" />
                  <audio
                    src={assetObjectUrls.get(previewAsset.id)}
                    controls
                    className="w-full"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
