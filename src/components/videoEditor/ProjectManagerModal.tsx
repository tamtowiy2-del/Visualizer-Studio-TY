import React, { useEffect, useState } from "react";
import {
  Archive,
  Copy,
  FilePlus2,
  FolderOpen,
  History,
  RotateCcw,
  Save,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import {
  createDefaultVideoEditorProject,
  detectCanvasResolution,
  getCanvasSizeForAspect,
  type EditorAspectRatio,
  type EditorCanvasResolution,
  type EditorProjectSummary,
  type EditorProjectVersion,
  type VideoEditorProject,
} from "../../types/videoEditor";
import {
  clearAutoSaveSnapshot,
  collectProjectAssetsZip,
  deleteEditorProjectById,
  exportEditorProjectJson,
  listEditorProjects,
  listProjectVersions,
  loadAutoSaveSnapshot,
  loadEditorProjectById,
  saveEditorProjectToDb,
  saveProjectVersion,
} from "../../utils/videoEditorStorage";
import { triggerBlobDownload } from "../../utils/videoEditorExport";

interface ProjectManagerModalProps {
  project: VideoEditorProject;
  onClose: () => void;
  onLoadProject: (next: VideoEditorProject) => void;
  onUpdateProject: (updater: (p: VideoEditorProject) => VideoEditorProject) => void;
  onImportJsonClick: () => void;
  onNotify: (msg: string, type?: "info" | "success" | "warning" | "error") => void;
}

export const ProjectManagerModal: React.FC<ProjectManagerModalProps> = ({
  project,
  onClose,
  onLoadProject,
  onUpdateProject,
  onImportJsonClick,
  onNotify,
}) => {
  const [tab, setTab] = useState<"projects" | "versions" | "settings">("projects");
  const [projects, setProjects] = useState<EditorProjectSummary[]>([]);
  const [versions, setVersions] = useState<EditorProjectVersion[]>([]);
  const [search, setSearch] = useState("");
  const [saveAsName, setSaveAsName] = useState(`${project.name} (Salinan)`);
  const [versionLabel, setVersionLabel] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<{ project: VideoEditorProject; savedAt: number } | null>(null);
  const [collecting, setCollecting] = useState(false);

  const refresh = async () => {
    setProjects(await listEditorProjects());
    setVersions(await listProjectVersions(project.id));
    setRecovery(await loadAutoSaveSnapshot());
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);

  const handleSave = async () => {
    await saveEditorProjectToDb(project);
    await refresh();
    onNotify(`Proyek "${project.name}" disimpan.`, "success");
  };

  const handleSaveAs = async () => {
    const clean = saveAsName.trim() || `${project.name} (Baru)`;
    const copy: VideoEditorProject = {
      ...JSON.parse(JSON.stringify(project)),
      id: `ve_${Date.now().toString(36)}`,
      name: clean,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await saveEditorProjectToDb(copy);
    onLoadProject(copy);
    await refresh();
    onNotify(`Proyek baru "${clean}" dibuat.`, "success");
  };

  const handleDuplicate = async (id: string) => {
    const orig = await loadEditorProjectById(id);
    if (!orig) return;
    const copy: VideoEditorProject = {
      ...JSON.parse(JSON.stringify(orig)),
      id: `ve_${Date.now().toString(36)}`,
      name: `${orig.name} (Duplikat)`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await saveEditorProjectToDb(copy);
    await refresh();
    onNotify(`Duplikat "${copy.name}" disimpan.`, "success");
  };

  const handleOpen = async (id: string) => {
    const loaded = await loadEditorProjectById(id);
    if (!loaded) return;
    onLoadProject(loaded);
    onNotify(`Membuka proyek "${loaded.name}".`, "info");
    onClose();
  };

  const handleDelete = async (id: string) => {
    await deleteEditorProjectById(id);
    setConfirmDeleteId(null);
    await refresh();
    onNotify("Proyek dihapus dari penyimpanan.", "info");
  };

  const handleCreateVersion = async () => {
    const label = versionLabel.trim() || `Checkpoint ${versions.length + 1}`;
    const updated = await saveProjectVersion(project, label);
    setVersions(updated);
    setVersionLabel("");
    onNotify(`Versi "${label}" disimpan.`, "success");
  };

  const handleCollectAssets = async () => {
    setCollecting(true);
    try {
      const res = await collectProjectAssetsZip(project);
      triggerBlobDownload(res.blob, res.fileName);
      onNotify(
        `Koleksi selesai: ${res.collectedCount} media dikemas (${res.missingCount} tidak ditemukan).`,
        "success",
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal mengumpulkan aset.", "error");
    } finally {
      setCollecting(false);
    }
  };

  const filtered = projects.filter((p) =>
    p.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const missingAssetsCount = project.assets.filter((a) => a.missing).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      data-testid="ve-project-modal"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-4 py-3">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold text-white">Manajemen Proyek</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="ve-close-project-btn"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 border-b border-zinc-800 bg-zinc-900/60 text-xs font-semibold">
          {(
            [
              { id: "projects", label: `Proyek (${projects.length})`, icon: FolderOpen },
              { id: "versions", label: `Riwayat Versi (${versions.length})`, icon: History },
              { id: "settings", label: "Pengaturan & Media", icon: Settings },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`ve-proj-tab-${t.id}`}
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-1.5 py-2.5 transition ${
                  tab === t.id
                    ? "border-b-2 border-amber-500 bg-zinc-950 text-amber-400"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-4">
          {tab === "projects" && (
            <>
              {recovery && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-950/30 p-2.5 text-xs">
                  <div className="text-amber-200">
                    <strong>Pemulihan Auto-Save:</strong> &ldquo;{recovery.project.name}&rdquo; (
                    {new Date(recovery.savedAt).toLocaleTimeString()})
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        onLoadProject(recovery.project);
                        await clearAutoSaveSnapshot();
                        setRecovery(null);
                        onNotify("Proyek dipulihkan dari auto-save.", "success");
                      }}
                      className="rounded bg-amber-500 px-2 py-1 text-[10px] font-bold text-zinc-950"
                    >
                      Pulihkan
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await clearAutoSaveSnapshot();
                        setRecovery(null);
                      }}
                      className="rounded bg-zinc-800 px-2 py-1 text-[10px] text-zinc-300"
                    >
                      Abaikan
                    </button>
                  </div>
                </div>
              )}

              {/* Quick Actions */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  data-testid="ve-proj-save-btn"
                  className="flex items-center gap-1 rounded bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  <Save className="h-3.5 w-3.5" /> Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const fresh = createDefaultVideoEditorProject("Proyek Baru");
                    onLoadProject(fresh);
                    onNotify("Proyek baru dibuka.", "info");
                    onClose();
                  }}
                  className="flex items-center gap-1 rounded bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
                >
                  <FilePlus2 className="h-3.5 w-3.5" /> New
                </button>
                <button
                  type="button"
                  disabled={collecting}
                  onClick={() => void handleCollectAssets()}
                  data-testid="ve-collect-assets-btn"
                  className="flex items-center gap-1 rounded bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-40"
                >
                  <Archive className="h-3.5 w-3.5" /> {collecting ? "Mengemas..." : "Collect Assets (.zip)"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const json = exportEditorProjectJson(project);
                    triggerBlobDownload(
                      new Blob([json], { type: "application/json" }),
                      `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "backup"}.tyve.json`,
                    );
                    onNotify("Backup JSON diunduh.", "success");
                  }}
                  className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                >
                  Backup JSON
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onImportJsonClick();
                  }}
                  className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                >
                  Impor JSON
                </button>
              </div>

              {/* Save As */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={saveAsName}
                  onChange={(e) => setSaveAsName(e.target.value)}
                  placeholder="Nama proyek baru (Save As)..."
                  data-testid="ve-save-as-input"
                  className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveAs()}
                  data-testid="ve-save-as-btn"
                  className="rounded bg-amber-600 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-500"
                >
                  Save As
                </button>
              </div>

              {/* Search & List */}
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari proyek tersimpan..."
                className="w-full rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 outline-none"
              />

              <div className="space-y-2">
                {filtered.length === 0 ? (
                  <p className="rounded border border-dashed border-zinc-800 p-5 text-center text-xs text-zinc-500">
                    Belum ada proyek tersimpan. Klik Save untuk menyimpan proyek saat ini.
                  </p>
                ) : (
                  filtered.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                        item.id === project.id
                          ? "border-sky-500/70 bg-sky-950/20"
                          : "border-zinc-800 bg-zinc-900/50"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-zinc-100">
                          {item.name}
                          {item.id === project.id && (
                            <span className="ml-2 rounded bg-sky-600/30 px-1.5 py-0.5 text-[9px] text-sky-300">
                              AKTIF
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] text-zinc-400">
                          {item.aspectRatio} • {item.fps}fps • {item.clipCount} klip • {item.assetCount} media • {item.durationSec.toFixed(1)}s
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleOpen(item.id)}
                          className="rounded bg-zinc-800 px-2 py-1 text-[10px] font-semibold text-zinc-100 hover:bg-sky-600"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDuplicate(item.id)}
                          title="Duplicate"
                          className="rounded bg-zinc-800 p-1 text-zinc-300 hover:text-white"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        {confirmDeleteId === item.id ? (
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            className="rounded bg-rose-600 px-2 py-1 text-[10px] font-bold text-white"
                          >
                            Hapus?
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            title="Delete"
                            className="rounded bg-zinc-800 p-1 text-zinc-400 hover:text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {tab === "versions" && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={versionLabel}
                  onChange={(e) => setVersionLabel(e.target.value)}
                  placeholder="Label checkpoint versi..."
                  data-testid="ve-version-label-input"
                  className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateVersion()}
                  data-testid="ve-save-version-btn"
                  className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  Simpan Versi
                </button>
              </div>
              {versions.length === 0 ? (
                <p className="rounded border border-dashed border-zinc-800 p-5 text-center text-xs text-zinc-500">
                  Belum ada riwayat versi untuk proyek ini.
                </p>
              ) : (
                versions.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/50 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-zinc-100">{v.label}</p>
                      <p className="text-[10px] text-zinc-400">
                        {new Date(v.savedAt).toLocaleString()} • {v.clipCount} klip • {v.assetCount} media
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onLoadProject(JSON.parse(JSON.stringify(v.snapshot)));
                        onNotify(`Dipulihkan ke versi "${v.label}".`, "success");
                        onClose();
                      }}
                      className="flex items-center gap-1 rounded bg-amber-600 px-2.5 py-1 text-[10px] font-bold text-zinc-950 hover:bg-amber-500"
                    >
                      <RotateCcw className="h-3 w-3" /> Restore
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "settings" && (
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-zinc-400">Nama Proyek</span>
                <input
                  type="text"
                  value={project.name}
                  onChange={(e) => onUpdateProject((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none"
                />
              </label>
              <div className="space-y-1">
                <span className="text-zinc-400">Resolusi Video</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      ["720p", "720p (HD)"],
                      ["1080p", "1080p (FHD)"],
                      ["2k", "2K (QHD)"],
                      ["4k", "4K (UHD)"],
                    ] as Array<[EditorCanvasResolution, string]>
                  ).map(([id, label]) => {
                    const activeRes = detectCanvasResolution(project.canvasWidth, project.canvasHeight);
                    return (
                      <button
                        key={id}
                        type="button"
                        data-testid={`ve-proj-res-${id}`}
                        onClick={() => {
                          const ar = project.aspectRatio === "custom" ? "16:9" : project.aspectRatio;
                          const sz = getCanvasSizeForAspect(ar, id);
                          onUpdateProject((p) => ({
                            ...p,
                            aspectRatio: ar,
                            canvasWidth: sz.width,
                            canvasHeight: sz.height,
                          }));
                        }}
                        className={`rounded border py-1.5 text-[10px] font-semibold transition ${
                          activeRes === id
                            ? "border-amber-400 bg-amber-500 text-zinc-950"
                            : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <label className="space-y-1">
                  <span className="text-zinc-400">Rasio</span>
                  <select
                    value={project.aspectRatio}
                    onChange={(e) => {
                      const ar = e.target.value as EditorAspectRatio;
                      const res = detectCanvasResolution(project.canvasWidth, project.canvasHeight);
                      const sz = ar === "custom" ? { width: project.canvasWidth, height: project.canvasHeight } : getCanvasSizeForAspect(ar, res);
                      onUpdateProject((p) => ({
                        ...p,
                        aspectRatio: ar,
                        canvasWidth: sz.width,
                        canvasHeight: sz.height,
                      }));
                    }}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100"
                  >
                    <option value="16:9">16:9</option>
                    <option value="9:16">9:16</option>
                    <option value="1:1">1:1</option>
                    <option value="custom">Custom</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-400">Width</span>
                  <input
                    type="number"
                    min={320}
                    max={4096}
                    value={project.canvasWidth}
                    onChange={(e) => onUpdateProject((p) => ({ ...p, aspectRatio: "custom", canvasWidth: Math.max(320, Math.min(4096, Number(e.target.value) || 1920)) }))}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 font-mono text-zinc-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-zinc-400">Height</span>
                  <input
                    type="number"
                    min={320}
                    max={4096}
                    value={project.canvasHeight}
                    onChange={(e) => onUpdateProject((p) => ({ ...p, aspectRatio: "custom", canvasHeight: Math.max(320, Math.min(4096, Number(e.target.value) || 1080)) }))}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 font-mono text-zinc-100"
                  />
                </label>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3 space-y-1">
                <p className="font-semibold text-zinc-200">Status Media Proyek</p>
                <p className="text-[11px] text-zinc-400">
                  Total aset: <strong className="text-zinc-200">{project.assets.length}</strong> • Missing media:{" "}
                  <strong className={missingAssetsCount > 0 ? "text-amber-400" : "text-emerald-400"}>
                    {missingAssetsCount}
                  </strong>
                </p>
                {missingAssetsCount > 0 && (
                  <p className="text-[10px] text-amber-300">
                    Gunakan tombol Relink pada panel Media Library di sebelah kiri untuk menautkan ulang file yang hilang.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
