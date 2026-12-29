import { useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  AudioLines,
  Check,
  Copy,
  FileText,
  Film,
  FolderArchive,
  FolderOpen,
  Heart,
  Image as ImageIcon,
  Loader2,
  Music2,
  Pencil,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { AiSavedDraft, EmotionalProjectState } from "../../types/phase2";
import type { StudioState } from "../../types/studio";
import type { CloudProjectRecord } from "../../utils/cloudSync";
import { findAudioAssetReferences, inferProjectLastWorkspace } from "../../utils/packageValidation";
import type { ProjectMetaExtension } from "../../utils/phase3Storage";
import { formatAudioSize } from "../../utils/projectAudio";
import type { IntegratedProjectManifest } from "../../utils/studioProjectFoundation";
import { STUDIO_ROUTES, type StudioRouteId } from "../../utils/studioRoutes";
import { formatStorageBytes, type SavedLibraryProject } from "../../utils/studioStorage";
import { CloudSyncPanel } from "../CloudSyncPanel";

interface ProjectsPageProps {
  manifest: IntegratedProjectManifest;
  savedProjects: SavedLibraryProject[];
  cloudProjects: CloudProjectRecord[];
  projectMetaMap: Record<string, ProjectMetaExtension>;
  emotionalProjects: EmotionalProjectState[];
  aiDrafts: AiSavedDraft[];
  state: StudioState;
  rawLyricsText: string;
  audioName: string | null;
  audioSizeBytes: number;
  bgImageName: string | null;
  bgVideoName: string | null;
  logoName: string | null;
  includeAudioInProject: boolean;
  onToggleIncludeAudio: (include: boolean) => void;
  storageQuotaBytes: number | null;
  storageUsageBytes: number | null;
  cloudSyncStatus: "idle" | "syncing" | "synced" | "error";
  lastCloudSyncAt: number | null;
  lastCloudOrigin: string | null;
  cloudSyncError: string | null;
  onSyncCloudNow: () => Promise<void>;
  onSaveNamedProject: (name: string) => Promise<void>;
  onOpenLocalProject: (id: string) => Promise<void>;
  onRenameLocalProject: (id: string, newName: string) => Promise<void>;
  onDuplicateLocalProject: (id: string) => Promise<void>;
  onToggleArchiveProject: (id: string) => Promise<void>;
  onDeleteLocalProject: (id: string) => Promise<void>;
  onDeleteEmotionalProject?: (id: string) => Promise<void>;
  onDeleteAiDraft?: (id: string) => Promise<void>;
  onOpenCloudProject: (project: CloudProjectRecord) => void;
  onSaveJsonProject: () => void;
  onLoadJsonProject: (file: File) => void;
  onNavigate: (route: StudioRouteId) => void;
  onNotify: (msg: string) => void;
}

type ProjectFilter = "all" | "active" | "archived" | "local" | "cloud";

function formatShortDate(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return "—";
  return new Date(ms).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ProjectsPage({
  manifest,
  savedProjects,
  cloudProjects,
  projectMetaMap,
  emotionalProjects,
  aiDrafts,
  state,
  rawLyricsText,
  audioName,
  audioSizeBytes,
  bgImageName,
  bgVideoName,
  logoName,
  includeAudioInProject,
  onToggleIncludeAudio,
  storageQuotaBytes,
  storageUsageBytes,
  cloudSyncStatus,
  lastCloudSyncAt,
  lastCloudOrigin,
  cloudSyncError,
  onSyncCloudNow,
  onSaveNamedProject,
  onOpenLocalProject,
  onRenameLocalProject,
  onDuplicateLocalProject,
  onToggleArchiveProject,
  onDeleteLocalProject,
  onDeleteEmotionalProject,
  onDeleteAiDraft,
  onOpenCloudProject,
  onSaveJsonProject,
  onLoadJsonProject,
  onNavigate,
  onNotify,
}: ProjectsPageProps) {
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<ProjectFilter>("all");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{
    kind: "local" | "emotional" | "ai";
    id: string;
    name: string;
    sharedWarning?: string | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const remainingBytes =
    typeof storageQuotaBytes === "number" &&
    storageQuotaBytes > 0 &&
    typeof storageUsageBytes === "number" &&
    storageUsageBytes >= 0
      ? Math.max(0, storageQuotaBytes - storageUsageBytes)
      : null;

  const q = search.trim().toLowerCase();

  const filteredLocal =
    filter === "cloud"
      ? []
      : savedProjects.filter((p) => {
          const meta = projectMetaMap[p.id];
          const status = meta?.status ?? "active";
          if (filter === "active" && status !== "active") return false;
          if (filter === "archived" && status !== "archived") return false;
          if (!q) return true;
          return (
            p.name.toLowerCase().includes(q) ||
            (p.audioName ?? "").toLowerCase().includes(q) ||
            (p.state?.songTitle ?? "").toLowerCase().includes(q)
          );
        });

  const filteredCloud =
    filter === "local" || filter === "archived"
      ? []
      : cloudProjects.filter(
          (p) =>
            !q ||
            p.name.toLowerCase().includes(q) ||
            (p.audioName ?? "").toLowerCase().includes(q),
        );

  const filteredEmotional =
    filter === "cloud" || filter === "archived"
      ? []
      : emotionalProjects.filter(
          (p) =>
            !q ||
            p.name.toLowerCase().includes(q) ||
            p.mode.toLowerCase().includes(q),
        );

  const filteredAi =
    filter === "cloud" || filter === "archived"
      ? []
      : aiDrafts.filter(
          (d) =>
            !q ||
            d.title.toLowerCase().includes(q) ||
            d.input.songTitle.toLowerCase().includes(q),
        );

  const activeCount = savedProjects.filter(
    (p) => (projectMetaMap[p.id]?.status ?? "active") === "active",
  ).length;
  const archivedCount = savedProjects.length - activeCount;

  const handleSaveSubmit = async () => {
    setSaving(true);
    try {
      const label =
        newName.trim() ||
        manifest.projectTitle ||
        `Proyek ${new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`;
      await onSaveNamedProject(label);
      setNewName("");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRename = async (id: string) => {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenamingId(null);
      return;
    }
    await onRenameLocalProject(id, trimmed);
    setRenamingId(null);
    setRenameDraft("");
  };

  const requestDeleteLocal = (proj: SavedLibraryProject) => {
    const refInfo = findAudioAssetReferences(proj.audioAssetId, savedProjects);
    let sharedWarning: string | null = null;
    if (refInfo && refInfo.isSharedAcrossProjects) {
      const others = refInfo.referencingProjectNames.filter((n) => n !== proj.name);
      sharedWarning = `File audio "${proj.audioName ?? "bersama"}" juga digunakan oleh ${refInfo.sharedCount - 1} proyek lain (${others.slice(0, 2).join(", ")}${others.length > 2 ? ", ..." : ""}). Menghapus proyek ini TIDAK akan menghapus audio bersama tersebut.`;
    }
    setPendingDelete({
      kind: "local",
      id: proj.id,
      name: proj.name,
      sharedWarning,
    });
  };

  const handleExecuteDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.kind === "local") {
        await onDeleteLocalProject(pendingDelete.id);
      } else if (pendingDelete.kind === "emotional" && onDeleteEmotionalProject) {
        await onDeleteEmotionalProject(pendingDelete.id);
      } else if (pendingDelete.kind === "ai" && onDeleteAiDraft) {
        await onDeleteAiDraft(pendingDelete.id);
      }
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-8 pb-6">
      <div className="flex flex-col gap-4 border-b border-zinc-800/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-start gap-2 text-xs text-zinc-400">
            <FolderArchive className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span className="font-mono-num">
              {activeCount} aktif · {archivedCount} arsip · {cloudProjects.length} cloud ·{" "}
              {emotionalProjects.length} emotional · {aiDrafts.length} draft AI
            </span>
          </div>
          <h1 className="font-display-serif text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
            My Projects
          </h1>
          <p className="text-sm text-zinc-400">
            Kelola seluruh proyek lintas workspace: buka ulang dari ruang kerja terakhir, ganti nama, duplikat tanpa menggandakan audio, arsipkan, atau hapus dengan aman.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onLoadJsonProject(file);
                onNavigate("visualizer");
              }
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <FolderOpen className="h-3.5 w-3.5 text-amber-400" />
            <span>Impor .JSON</span>
          </button>
          <button
            type="button"
            onClick={onSaveJsonProject}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Save className="h-3.5 w-3.5 text-amber-400" />
            <span>Ekspor .JSON</span>
          </button>
        </div>
      </div>

      {/* Save Active Project Panel */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="space-y-4 rounded-xl border border-zinc-800/80 bg-[#101014] p-5 lg:col-span-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Simpan Proyek Aktif ke Pustaka
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Saat ini: <span className="text-zinc-200">{manifest.projectTitle}</span>
              <span aria-hidden="true"> · </span>
              <span className="font-mono-num">{manifest.aspectRatio}</span>
              <span aria-hidden="true"> · </span>
              <span className="font-mono-num">{manifest.lyricLineCount} baris lirik</span>
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              data-testid="projects-page-name-input"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleSaveSubmit();
              }}
              placeholder="Nama proyek (mis: Senja Akustik v1)..."
              className="h-9 w-full min-w-0 rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none sm:flex-1"
            />
            <button
              type="button"
              data-testid="projects-page-save-btn"
              disabled={saving}
              onClick={() => void handleSaveSubmit()}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-600 px-4 text-xs font-semibold text-zinc-950 hover:bg-amber-500 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>Simpan Proyek</span>
            </button>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 border-t border-zinc-800/70 pt-3.5">
            <input
              type="checkbox"
              checked={includeAudioInProject}
              onChange={(e) => onToggleIncludeAudio(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 accent-amber-500"
            />
            <div className="text-xs leading-snug text-zinc-400">
              <span className="font-medium text-zinc-200">Sertakan referensi audio bersama</span>
              {audioName && audioSizeBytes > 0 ? (
                <span>
                  {" "}
                  — <span className="font-mono-num">{formatAudioSize(audioSizeBytes)}</span> ({audioName})
                </span>
              ) : (
                <span> — otomatis dipakai ulang antarproyek tanpa duplikasi file fisik</span>
              )}
              {remainingBytes !== null && (
                <span className="block font-mono-num text-[11px] text-zinc-500">
                  Sisa ruang browser: ±{formatAudioSize(remainingBytes)}
                </span>
              )}
            </div>
          </label>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-[#101014] p-4 lg:col-span-2">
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
        </div>
      </section>

      {/* Search & Filter */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              aria-label="Cari proyek"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama proyek, lagu, atau audio..."
              className="h-9 w-full rounded-lg border border-zinc-800 bg-[#101014] pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div
            role="group"
            aria-label="Filter proyek"
            className="flex flex-wrap items-center gap-1 rounded-lg border border-zinc-800 bg-[#0d0d11] p-1"
          >
            {(
              [
                { id: "all", label: "Semua" },
                { id: "active", label: "Aktif" },
                { id: "archived", label: "Arsip" },
                { id: "local", label: "Lokal" },
                { id: "cloud", label: "Cloud" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={filter === opt.id}
                onClick={() => setFilter(opt.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  filter === opt.id
                    ? "bg-zinc-800 text-amber-200"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Main Studio Projects (Local + Cloud) */}
        {filteredLocal.length === 0 && filteredCloud.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 bg-[#101014] px-6 py-10 text-center">
            <p className="text-sm font-medium text-zinc-200">
              {q
                ? `Tidak ada proyek yang cocok dengan "${search}"`
                : filter === "archived"
                  ? "Belum ada proyek yang diarsipkan"
                  : "Belum ada proyek tersimpan"}
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Simpan proyek aktif di atas atau impor file .JSON untuk membukanya kembali kapan saja.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredLocal.map((proj) => {
              const meta = projectMetaMap[proj.id];
              const isArchived = meta?.status === "archived";
              const targetWorkspace = inferProjectLastWorkspace(meta?.lastWorkspace);
              const targetLabel = STUDIO_ROUTES[targetWorkspace].shortLabel;
              const sharedInfo = findAudioAssetReferences(proj.audioAssetId, savedProjects);
              const isRenaming = renamingId === proj.id;

              return (
                <article
                  key={`local-${proj.id}`}
                  data-testid={`project-row-${proj.id}`}
                  className={`flex flex-col justify-between gap-4 rounded-xl border p-4 transition-colors ${
                    isArchived
                      ? "border-zinc-800/60 bg-zinc-950/60 opacity-85"
                      : "border-zinc-800/80 bg-[#101014] hover:border-zinc-700"
                  }`}
                >
                  <div className="flex gap-3.5">
                    {/* Thumbnail */}
                    <div className="relative flex h-20 w-24 shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-950 to-amber-950/35 text-center">
                      {meta?.thumbnailDataUrl ? (
                        <img
                          src={meta.thumbnailDataUrl}
                          alt={proj.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <>
                          <AudioLines className="h-5 w-5 text-amber-400/80" />
                          <span className="mt-1 font-mono-num text-[10px] text-zinc-400">
                            {proj.state?.aspectRatio ?? "16:9"}
                          </span>
                        </>
                      )}
                      <span
                        className={`absolute bottom-1 left-1 rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                          isArchived
                            ? "bg-zinc-900/90 text-zinc-400"
                            : "bg-emerald-950/90 text-emerald-300"
                        }`}
                      >
                        {isArchived ? "Arsip" : "Aktif"}
                      </span>
                    </div>

                    {/* Metadata */}
                    <div className="min-w-0 flex-1 space-y-1">
                      {isRenaming ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            autoFocus
                            aria-label="Nama proyek baru"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void handleConfirmRename(proj.id);
                              if (e.key === "Escape") setRenamingId(null);
                            }}
                            className="h-7 min-w-0 flex-1 rounded border border-amber-500/60 bg-zinc-950 px-2 text-xs text-zinc-100 focus:outline-none"
                          />
                          <button
                            type="button"
                            aria-label="Simpan nama baru"
                            onClick={() => void handleConfirmRename(proj.id)}
                            className="flex h-7 w-7 items-center justify-center rounded bg-amber-600 text-zinc-950"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Batal ganti nama"
                            onClick={() => setRenamingId(null)}
                            className="flex h-7 w-7 items-center justify-center rounded border border-zinc-700 text-zinc-400"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <h3 className="truncate text-sm font-semibold text-zinc-100">
                          {proj.name}
                        </h3>
                      )}

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-400">
                        <span className="font-medium text-amber-300/90">
                          {meta?.projectType === "integrated"
                            ? "Terpadu"
                            : meta?.projectType === "emotional"
                              ? "Emotional"
                              : "Visualizer"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>Lokal</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{formatStorageBytes(proj.totalBytes)}</span>
                      </div>

                      <div className="space-y-0.5 text-[11px] text-zinc-500">
                        <div>Dibuat: {formatShortDate(proj.createdAt)}</div>
                        <div>Diubah: {formatShortDate(proj.updatedAt)}</div>
                      </div>
                    </div>
                  </div>

                  {/* Available Assets Summary */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-zinc-800/70 pt-2.5 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 ${
                        proj.hasAudio ? "text-emerald-300" : "text-zinc-500"
                      }`}
                    >
                      <Music2 className="h-3 w-3" />
                      {proj.hasAudio
                        ? sharedInfo?.isSharedAcrossProjects
                          ? `Audio (×${sharedInfo.sharedCount})`
                          : "Audio"
                        : "Tanpa Audio"}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        proj.hasBgImage ? "text-zinc-300" : "text-zinc-600"
                      }`}
                    >
                      <ImageIcon className="h-3 w-3" />
                      Gambar
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        proj.hasBgVideo ? "text-zinc-300" : "text-zinc-600"
                      }`}
                    >
                      <Film className="h-3 w-3" />
                      Video
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        proj.rawLyricsText?.trim() ? "text-zinc-300" : "text-zinc-600"
                      }`}
                    >
                      <FileText className="h-3 w-3" />
                      Lirik
                    </span>
                    <span className="ml-auto text-zinc-500">Terakhir: {targetLabel}</span>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      data-testid={`open-project-${proj.id}`}
                      onClick={() => {
                        void onOpenLocalProject(proj.id).then(() => onNavigate(targetWorkspace));
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md bg-amber-600 px-3 text-xs font-semibold text-zinc-950 hover:bg-amber-500"
                    >
                      <span>Buka</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        title="Ganti Nama"
                        aria-label={`Ganti nama proyek ${proj.name}`}
                        onClick={() => {
                          setRenamingId(proj.id);
                          setRenameDraft(proj.name);
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-600 hover:text-zinc-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Duplikat (audio dipakai ulang)"
                        aria-label={`Duplikat proyek ${proj.name}`}
                        onClick={() => void onDuplicateLocalProject(proj.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-600 hover:text-zinc-100"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title={isArchived ? "Pulihkan dari Arsip" : "Arsipkan Proyek"}
                        aria-label={
                          isArchived
                            ? `Pulihkan proyek ${proj.name}`
                            : `Arsipkan proyek ${proj.name}`
                        }
                        onClick={() => void onToggleArchiveProject(proj.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-amber-500/50 hover:text-amber-200"
                      >
                        {isArchived ? (
                          <ArchiveRestore className="h-3.5 w-3.5" />
                        ) : (
                          <Archive className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        title="Hapus Proyek"
                        aria-label={`Hapus proyek ${proj.name}`}
                        onClick={() => requestDeleteLocal(proj)}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-red-500/40 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}

            {filteredCloud.map((proj) => (
              <article
                key={`cloud-${proj.id}`}
                className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-800/80 bg-[#101014] p-4"
              >
                <div className="flex gap-3.5">
                  <div className="flex h-20 w-24 shrink-0 flex-col items-center justify-center rounded-lg border border-sky-500/25 bg-sky-950/20 text-center">
                    <AudioLines className="h-5 w-5 text-sky-400" />
                    <span className="mt-1 text-[10px] text-sky-300">Cloud</span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="truncate text-sm font-semibold text-zinc-100">{proj.name}</h3>
                    <div className="text-[11px] text-zinc-400">
                      Cloud Firebase · {proj.audioName ?? "Tanpa referensi audio"}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      Diubah: {formatShortDate(proj.updatedAtMs)}
                    </div>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenCloudProject(proj);
                      onNavigate("visualizer");
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:border-amber-500/60 hover:text-amber-200"
                  >
                    <span>Buka dari Cloud</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Emotional Content Creator Projects */}
      {filteredEmotional.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Heart className="h-4 w-4 text-amber-400" />
            <span>Proyek Emotional Content Creator ({filteredEmotional.length})</span>
          </h2>
          <div className="divide-y divide-zinc-800/80 overflow-hidden rounded-xl border border-zinc-800/80 bg-[#101014]">
            {filteredEmotional.map((ep) => (
              <div
                key={ep.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-zinc-100">{ep.name}</div>
                  <div className="text-xs text-zinc-400">
                    Mode {ep.mode.toUpperCase()} · {ep.aspectRatio} · {ep.resolution} · Diubah{" "}
                    {formatShortDate(ep.updatedAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate("emotional")}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-200 hover:border-amber-500/50"
                  >
                    <span>Buka di Creator</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  {onDeleteEmotionalProject && (
                    <button
                      type="button"
                      aria-label={`Hapus proyek emotional ${ep.name}`}
                      onClick={() =>
                        setPendingDelete({
                          kind: "emotional",
                          id: ep.id,
                          name: ep.name,
                        })
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-800 text-zinc-400 hover:border-red-500/40 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* AI Saved Drafts */}
      {filteredAi.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span>Draft AI Content Generator ({filteredAi.length})</span>
          </h2>
          <div className="divide-y divide-zinc-800/80 overflow-hidden rounded-xl border border-zinc-800/80 bg-[#101014]">
            {filteredAi.map((d) => (
              <div
                key={d.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-zinc-100">{d.title}</div>
                  <div className="text-xs text-zinc-400">
                    {d.input.targetPlatform} · {d.input.mood} · Diubah{" "}
                    {formatShortDate(d.updatedAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate("ai-generator")}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-200 hover:border-amber-500/50"
                  >
                    <span>Buka di AI Studio</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  {onDeleteAiDraft && (
                    <button
                      type="button"
                      aria-label={`Hapus draft AI ${d.title}`}
                      onClick={() =>
                        setPendingDelete({
                          kind: "ai",
                          id: d.id,
                          name: d.title,
                        })
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-800 text-zinc-400 hover:border-red-500/40 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Safe Delete Confirmation Modal (never uses window.confirm) */}
      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi hapus proyek"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md space-y-4 rounded-xl border border-zinc-700 bg-[#111116] p-5 shadow-2xl">
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-zinc-100">Hapus Proyek?</h2>
              <p className="text-xs leading-relaxed text-zinc-300">
                Apakah Anda yakin ingin menghapus <strong>"{pendingDelete.name}"</strong>? Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>
            {pendingDelete.sharedWarning && (
              <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
                {pendingDelete.sharedWarning}
              </div>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="h-9 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Batal
              </button>
              <button
                type="button"
                data-testid="confirm-delete-project-btn"
                disabled={deleting}
                onClick={() => void handleExecuteDelete()}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Ya, Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
