import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Film,
  Image as ImageIcon,
  Layers,
  Lock,
  Save,
  Sliders,
  Sparkles,
  Upload,
  Video,
  X,
} from "lucide-react";
import type {
  CreatorTemplateRecord,
  ElementAccessMode,
  TemplateElementRule,
} from "../../types/templateCreator";
import type {
  TemplateAspectRatio as EngineAspectRatio,
  TemplateEngineConfig,
  TemplateKeyframePresetId,
} from "../../types/templateEngine";
import type {
  LibraryTemplate,
  TemplateAspectRatio as LibraryAspectRatio,
  TemplateCategoryId,
  TemplateType,
} from "../../types/templateLibrary";
import type {
  EditorCanvasResolution,
  EditorProjectSummary,
  EditorTransitionType,
  VideoEditorProject,
} from "../../types/videoEditor";
import {
  applyElementRulesToConfig,
  buildDefaultElementRules,
  checkProjectForTemplateExport,
  ELEMENT_ACCESS_LABELS,
  extractTemplateConfigFromProject,
  mapEditorAspectToLibraryAspect,
  upsertCreatorRecord,
} from "../../utils/templateCreator";
import {
  ALL_TEMPLATE_ASPECT_RATIOS,
  resolveTemplateConfigForLibraryItem,
  TEMPLATE_KEYFRAME_PRESET_LIST,
} from "../../utils/templateEngine";
import { INITIAL_TEMPLATE_CATALOG, TEMPLATE_CATEGORIES } from "../../utils/templateLibraryCatalog";
import { loadTemplateLibraryState, saveTemplateLibraryState } from "../../utils/templateLibraryStorage";
import { saveCreatorTemplateRecord } from "../../utils/templateCreator";
import {
  captureCanvasThumbnail,
  importAndCropThumbnailFile,
  recordCanvasPreviewSnippet,
  renderProceduralTemplateThumbnail,
  type ThumbnailCropOptions,
} from "../../utils/templateThumbnail";
import { listEditorProjects, loadEditorProjectById } from "../../utils/videoEditorStorage";
import { FONT_FAMILY_OPTIONS } from "../../utils/videoEditorPhase2";

type WizardSource = "active_project" | "saved_project" | "builtin_template";

interface CreateTemplateWizardModalProps {
  /** Optional currently open Video Editor project */
  activeProject?: VideoEditorProject | null;
  /** Optional getter for the active Video Editor preview canvas (for non-AI capture/WebM preview) */
  getPreviewCanvas?: () => HTMLCanvasElement | null;
  /** Optional existing user template to edit inside the Wizard */
  editingLibraryItem?: LibraryTemplate | null;
  editingRecord?: CreatorTemplateRecord | null;
  onClose: () => void;
  onSaved: (item: LibraryTemplate, record: CreatorTemplateRecord) => void;
  onNotify?: (message: string, type?: "info" | "success" | "warning" | "error") => void;
}

const STEPS = [
  { id: 0, label: "Sumber" },
  { id: 1, label: "Metadata" },
  { id: 2, label: "Elemen" },
  { id: 3, label: "Kustomisasi" },
  { id: 4, label: "Thumbnail" },
] as const;

const ACCESS_MODES: ElementAccessMode[] = ["editable", "replaceable", "locked", "hidden"];

const RESOLUTIONS: EditorCanvasResolution[] = ["720p", "1080p", "2k", "4k"];
const FPS_OPTIONS = [24, 25, 30, 60];
const TEMPLATE_TYPES: Array<{ id: TemplateType; label: string }> = [
  { id: "video", label: "Video" },
  { id: "lyric", label: "Lirik" },
  { id: "promo", label: "Promo" },
  { id: "intro", label: "Intro / Outro" },
  { id: "slideshow", label: "Slideshow" },
  { id: "social", label: "Sosial Media" },
];

const QUICK_TRANSITIONS: EditorTransitionType[] = [
  "none",
  "fade",
  "cross_dissolve",
  "zoom_in",
  "slide",
  "wipe",
  "blur",
  "glitch",
  "flash",
];

export const CreateTemplateWizardModal: React.FC<CreateTemplateWizardModalProps> = ({
  activeProject = null,
  getPreviewCanvas,
  editingLibraryItem = null,
  editingRecord = null,
  onClose,
  onSaved,
  onNotify,
}) => {
  const isEditing = Boolean(editingLibraryItem);
  const [step, setStep] = useState<number>(isEditing ? 1 : 0);
  const [dirty, setDirty] = useState<boolean>(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState<boolean>(false);

  // Source state
  const [source, setSource] = useState<WizardSource>(
    activeProject ? "active_project" : "builtin_template",
  );
  const [savedProjects, setSavedProjects] = useState<EditorProjectSummary[]>([]);
  const [selectedSavedId, setSelectedSavedId] = useState<string>("");
  const [selectedBuiltinId, setSelectedBuiltinId] = useState<string>(
    INITIAL_TEMPLATE_CATALOG[0]?.id ?? "",
  );
  const [loadedSourceProject, setLoadedSourceProject] = useState<VideoEditorProject | null>(
    activeProject,
  );

  // Metadata state
  const [name, setName] = useState<string>(editingLibraryItem?.name ?? activeProject?.name ?? "");
  const [description, setDescription] = useState<string>(editingLibraryItem?.description ?? "");
  const [category, setCategory] = useState<TemplateCategoryId>(
    editingLibraryItem?.category ?? "social_content",
  );
  const [subcategory, setSubcategory] = useState<string>(
    editingLibraryItem?.subcategory ??
      TEMPLATE_CATEGORIES.find((c) => c.id === "social_content")?.subcategories[0] ??
      "Umum",
  );
  const [tagsText, setTagsText] = useState<string>(editingLibraryItem?.tags.join(", ") ?? "");
  const [templateType, setTemplateType] = useState<TemplateType>(
    editingLibraryItem?.templateType ?? "video",
  );
  const [defaultDurationSec, setDefaultDurationSec] = useState<number>(
    editingRecord?.config.defaultDurationSec ?? editingLibraryItem?.duration ?? 10,
  );
  const [supportedRatios, setSupportedRatios] = useState<EngineAspectRatio[]>(
    editingRecord?.config.supportedAspectRatios ??
      (activeProject && activeProject.aspectRatio !== "custom"
        ? [activeProject.aspectRatio]
        : ["16:9", "9:16"]),
  );
  const [resolution, setResolution] = useState<EditorCanvasResolution>(
    editingRecord?.config.resolution ?? "1080p",
  );
  const [fps, setFps] = useState<number>(
    editingRecord?.config.fps ?? activeProject?.fps ?? 30,
  );
  const [requiredMediaCount, setRequiredMediaCount] = useState<number>(
    editingRecord?.config.requiredMedia.length ?? editingLibraryItem?.requiredMedia ?? 1,
  );
  const [optionalMediaCount, setOptionalMediaCount] = useState<number>(
    editingRecord?.config.optionalMedia.length ?? 2,
  );
  const [versionNote, setVersionNote] = useState<string>("");
  const [validationError, setValidationError] = useState<string | null>(null);

  // Working config & per-element access rules
  const [workingConfig, setWorkingConfig] = useState<TemplateEngineConfig>(() => {
    if (editingRecord?.config) return editingRecord.config;
    if (editingLibraryItem) return resolveTemplateConfigForLibraryItem(editingLibraryItem);
    if (activeProject) {
      return extractTemplateConfigFromProject(activeProject, {
        id: `user_tpl_preview`,
        name: activeProject.name,
        category: "social_content",
        description: "",
      });
    }
    return resolveTemplateConfigForLibraryItem(INITIAL_TEMPLATE_CATALOG[0]);
  });
  const [elementRules, setElementRules] = useState<TemplateElementRule[]>(() =>
    editingRecord?.elementRules?.length
      ? editingRecord.elementRules
      : buildDefaultElementRules(workingConfig),
  );

  // Thumbnail & preview state
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState<string>(
    editingRecord?.thumbnail ?? editingLibraryItem?.thumbnail ?? "",
  );
  const [crop, setCrop] = useState<ThumbnailCropOptions>({ zoom: 1, offsetX: 0, offsetY: 0 });
  const [previewDurationSec, setPreviewDurationSec] = useState<number>(
    editingRecord?.previewDurationSec ?? editingLibraryItem?.previewDurationSec ?? 5,
  );
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(
    editingRecord?.previewVideoUrl ?? null,
  );
  const [recordingPreview, setRecordingPreview] = useState<boolean>(false);
  const thumbInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void listEditorProjects()
      .then((list) => {
        setSavedProjects(list);
        if (list[0]) setSelectedSavedId(list[0].id);
      })
      .catch(() => {});
  }, []);

  const catMeta = useMemo(
    () => TEMPLATE_CATEGORIES.find((c) => c.id === category) ?? TEMPLATE_CATEGORIES[0],
    [category],
  );

  const sourceCompat = useMemo(() => {
    if (source === "builtin_template") {
      return {
        compatible: true,
        clipCount: workingConfig.clips.length,
        trackCount: workingConfig.tracks.length,
        assetCount: workingConfig.placeholders.filter((p) => p.group !== "text").length,
        missingAssetCount: 0,
        audioClipCount: workingConfig.clips.filter((c) => c.kind === "audio").length,
        durationSec: workingConfig.defaultDurationSec,
        warnings: [] as string[],
        errors: [] as string[],
      };
    }
    return loadedSourceProject
      ? checkProjectForTemplateExport(loadedSourceProject)
      : checkProjectForTemplateExport({} as VideoEditorProject);
  }, [source, loadedSourceProject, workingConfig]);

  const applySourceToWorking = async (
    nextSource: WizardSource,
    savedId = selectedSavedId,
    builtinId = selectedBuiltinId,
  ) => {
    setSource(nextSource);
    setDirty(true);
    if (nextSource === "active_project" && activeProject) {
      setLoadedSourceProject(activeProject);
      const cfg = extractTemplateConfigFromProject(activeProject, {
        id: editingLibraryItem?.id ?? "user_tpl_draft",
        name: name || activeProject.name,
        category,
        description,
      });
      setWorkingConfig(cfg);
      setElementRules(buildDefaultElementRules(cfg));
      setDefaultDurationSec(cfg.defaultDurationSec);
      setFps(cfg.fps);
      setResolution(cfg.resolution);
      setSupportedRatios(cfg.supportedAspectRatios);
      setRequiredMediaCount(cfg.requiredMedia.length);
      setOptionalMediaCount(cfg.optionalMedia.length);
      if (!name) setName(`${activeProject.name} Template`);
    } else if (nextSource === "saved_project" && savedId) {
      const proj = await loadEditorProjectById(savedId).catch(() => null);
      if (proj) {
        setLoadedSourceProject(proj);
        const cfg = extractTemplateConfigFromProject(proj, {
          id: editingLibraryItem?.id ?? "user_tpl_draft",
          name: name || proj.name,
          category,
          description,
        });
        setWorkingConfig(cfg);
        setElementRules(buildDefaultElementRules(cfg));
        setDefaultDurationSec(cfg.defaultDurationSec);
        setFps(cfg.fps);
        setResolution(cfg.resolution);
        setSupportedRatios(cfg.supportedAspectRatios);
        setRequiredMediaCount(cfg.requiredMedia.length);
        setOptionalMediaCount(cfg.optionalMedia.length);
        setName(`${proj.name} Template`);
      }
    } else if (nextSource === "builtin_template") {
      const item =
        INITIAL_TEMPLATE_CATALOG.find((t) => t.id === builtinId) ?? INITIAL_TEMPLATE_CATALOG[0];
      const cfg = resolveTemplateConfigForLibraryItem(item);
      setWorkingConfig(cfg);
      setElementRules(buildDefaultElementRules(cfg));
      setDefaultDurationSec(cfg.defaultDurationSec);
      setFps(cfg.fps);
      setResolution(cfg.resolution);
      setSupportedRatios(cfg.supportedAspectRatios);
      setRequiredMediaCount(cfg.requiredMedia.length);
      setOptionalMediaCount(cfg.optionalMedia.length);
      if (!isEditing) {
        setName(`${item.name} Custom`);
        setDescription(item.description);
        setCategory(item.category);
        setSubcategory(item.subcategory);
        setTagsText(item.tags.join(", "));
      }
    }
  };

  // First text & music & video references for Step 4 quick customization
  const primaryTextClip = workingConfig.clips.find((c) => c.kind === "text");
  const primaryMusicClip = workingConfig.clips.find((c) => c.kind === "audio");
  const primaryMediaClip = workingConfig.clips.find((c) => c.kind === "video" || c.kind === "image");
  const primaryOverlayClip = workingConfig.clips.find((c) => c.kind === "overlay" && c.particle);

  const patchClip = (clipId: string, updater: (c: TemplateEngineConfig["clips"][number]) => TemplateEngineConfig["clips"][number]) => {
    setDirty(true);
    setWorkingConfig((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => (c.id === clipId ? updater(c) : c)),
    }));
  };

  const toggleRatio = (ratio: EngineAspectRatio) => {
    setDirty(true);
    setSupportedRatios((prev) =>
      prev.includes(ratio) ? (prev.length === 1 ? prev : prev.filter((r) => r !== ratio)) : [...prev, ratio],
    );
  };

  const handleRequestClose = () => {
    if (dirty && !showUnsavedConfirm) {
      setShowUnsavedConfirm(true);
      return;
    }
    onClose();
  };

  const handleCapturePreviewThumb = () => {
    const canvas = getPreviewCanvas?.() ?? null;
    const captured = captureCanvasThumbnail(canvas, crop);
    if (captured) {
      setThumbnailDataUrl(captured);
      setDirty(true);
      onNotify?.("Thumbnail berhasil diambil dari preview Video Editor.", "success");
    } else {
      const generated = renderProceduralTemplateThumbnail(
        {
          ...workingConfig,
          name: name.trim() || workingConfig.name,
          category: catMeta.name,
          defaultDurationSec: Math.max(2, Math.round(defaultDurationSec) || 10),
          defaultAspectRatio: supportedRatios[0] ?? workingConfig.defaultAspectRatio,
        },
        crop,
      );
      setThumbnailDataUrl(generated);
      setDirty(true);
      onNotify?.("Thumbnail dibuat dari render engine template.", "info");
    }
  };

  const handleRenderProceduralThumb = () => {
    const generated = renderProceduralTemplateThumbnail(
      {
        ...workingConfig,
        name: name.trim() || workingConfig.name,
        category: catMeta.name,
        defaultDurationSec: Math.max(2, Math.round(defaultDurationSec) || 10),
        defaultAspectRatio: supportedRatios[0] ?? workingConfig.defaultAspectRatio,
      },
      crop,
    );
    if (generated) {
      setThumbnailDataUrl(generated);
      setDirty(true);
      onNotify?.("Thumbnail berhasil dirender dari konfigurasi template.", "success");
    }
  };

  const handleImportThumbFile = async (file: File) => {
    try {
      const dataUrl = await importAndCropThumbnailFile(file, crop);
      setThumbnailDataUrl(dataUrl);
      setDirty(true);
      onNotify?.("Thumbnail kustom berhasil diimpor.", "success");
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : "Gagal memuat gambar thumbnail.", "error");
    }
  };

  const handleGeneratePreviewVideo = async () => {
    const canvas = getPreviewCanvas?.() ?? null;
    if (!canvas) {
      onNotify?.("Buka Video Editor untuk merekam video preview langsung dari canvas.", "warning");
      return;
    }
    setRecordingPreview(true);
    try {
      const result = await recordCanvasPreviewSnippet(canvas, previewDurationSec);
      if (result) {
        setPreviewVideoUrl(result.url);
        setDirty(true);
        onNotify?.(`Video preview ${previewDurationSec}d selesai dirender.`, "success");
      } else {
        onNotify?.("Browser tidak mendukung perekaman WebM dari canvas ini.", "warning");
      }
    } finally {
      setRecordingPreview(false);
    }
  };

  const handleSave = () => {
    const cleanName = name.trim();
    if (!cleanName) {
      setValidationError("Nama template wajib diisi sebelum menyimpan.");
      setStep(1);
      return;
    }
    if (!sourceCompat.compatible && source !== "builtin_template") {
      setValidationError("Sumber proyek belum kompatibel untuk dijadikan template.");
      setStep(0);
      return;
    }

    const nowIso = new Date().toISOString();
    const targetId =
      editingLibraryItem?.id ??
      `user_tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    const finalThumb =
      thumbnailDataUrl ||
      renderProceduralTemplateThumbnail(
        {
          ...workingConfig,
          id: targetId,
          name: cleanName,
          category: catMeta.name,
          defaultDurationSec,
          defaultAspectRatio: supportedRatios[0] ?? "16:9",
        },
        crop,
      );

    const finalConfig: TemplateEngineConfig = applyElementRulesToConfig(
      {
        ...workingConfig,
        id: targetId,
        version: isEditing ? (editingRecord?.version ?? workingConfig.version ?? "1.0.0") : "1.0.0",
        name: cleanName,
        description: description.trim() || `Template kustom ${cleanName}.`,
        category: catMeta.name,
        supportedAspectRatios: supportedRatios,
        defaultAspectRatio: supportedRatios[0] ?? "16:9",
        resolution,
        fps,
        defaultDurationSec: Math.max(2, Math.round(defaultDurationSec) || 10),
        sourceLibraryTemplateId: targetId,
      },
      elementRules,
    );

    const record = upsertCreatorRecord(editingRecord ?? undefined, finalConfig, elementRules, {
      thumbnail: finalThumb,
      previewDurationSec,
      previewVideoUrl,
      versionNote: versionNote.trim() || (isEditing ? "Pembaruan Template" : "Template Baru"),
      bump: "minor",
      nowIso,
    });

    const saveCfgRes = saveCreatorTemplateRecord(record);
    if (!saveCfgRes.ok) {
      setValidationError(saveCfgRes.error ?? "Gagal menyimpan konfigurasi template.");
      onNotify?.(saveCfgRes.error ?? "Gagal menyimpan konfigurasi template.", "error");
      return;
    }

    const libRatios = Array.from(
      new Set<LibraryAspectRatio>(supportedRatios.map(mapEditorAspectToLibraryAspect)),
    );
    const libItem: LibraryTemplate = {
      id: targetId,
      name: cleanName,
      category,
      subcategory: subcategory.trim() || catMeta.subcategories[0] || "Umum",
      description: finalConfig.description,
      thumbnail: finalThumb,
      previewAsset: null,
      tags: tagsText
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
      duration: finalConfig.defaultDurationSec,
      aspectRatios: libRatios.length > 0 ? libRatios : ["16:9"],
      requiredMedia: Math.max(0, finalConfig.requiredMedia.length || requiredMediaCount),
      templateType,
      version: record.version,
      createdAt: editingLibraryItem?.createdAt ?? nowIso,
      updatedAt: nowIso,
      isFavorite: editingLibraryItem?.isFavorite ?? false,
      usageCount: editingLibraryItem?.usageCount ?? 0,
      accentColor: catMeta.accentColor,
      previewGradient: [
        finalConfig.canvasBg?.gradientColorA ?? "#09090b",
        finalConfig.canvasBg?.gradientColorB ?? "#1e293b",
      ],
      isUserCreated: true,
      hasCreatorConfig: true,
      previewDurationSec,
    };

    // Persist directly to Template Library store as well so Video Editor creations immediately appear in My Templates
    const { state } = loadTemplateLibraryState();
    const exists = state.userTemplates.some((t) => t.id === targetId);
    const nextUserTemplates = exists
      ? state.userTemplates.map((t) => (t.id === targetId ? libItem : t))
      : [libItem, ...state.userTemplates];
    saveTemplateLibraryState({ ...state, userTemplates: nextUserTemplates });

    setDirty(false);
    onSaved(libItem, record);
    onNotify?.(
      isEditing
        ? `Template "${cleanName}" diperbarui ke v${record.version}.`
        : `Template "${cleanName}" disimpan ke My Templates (v${record.version}).`,
      "success",
    );
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-2 sm:p-5"
      data-testid="create-template-wizard"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? "Edit Template" : "Template Creator Wizard"}
    >
      <input
        ref={thumbInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void handleImportThumbFile(f);
        }}
      />

      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-950 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
              <h2 className="truncate text-sm font-bold text-zinc-100 sm:text-base">
                {isEditing ? `Edit Template: ${editingLibraryItem?.name}` : "Template Creator Wizard"}
              </h2>
              {isEditing && editingRecord && (
                <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-amber-300">
                  v{editingRecord.version}
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-400">
              Buat, kunci elemen, kustomisasi, dan simpan template pribadi tanpa merusak proyek lama.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRequestClose}
            data-testid="creator-close-btn"
            className="rounded-md border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Tutup Template Creator"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Stepper */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-zinc-800 bg-zinc-950 px-4 py-2">
          {STEPS.map((s) => {
            const active = step === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                data-testid={`creator-step-${s.id}`}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? "border-amber-500 bg-amber-500 text-zinc-950"
                    : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                }`}
              >
                <span className="font-mono-num">{s.id + 1}</span>
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* Unsaved changes warning */}
        {showUnsavedConfirm && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/50 bg-zinc-950 px-4 py-2 text-xs text-amber-300">
            <span className="flex items-center gap-1.5 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Ada perubahan yang belum disimpan. Yakin ingin menutup?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowUnsavedConfirm(false)}
                className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-200"
              >
                Lanjut Edit
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white"
              >
                Buang Perubahan
              </button>
            </div>
          </div>
        )}

        {validationError && (
          <div className="border-b border-rose-500/40 bg-zinc-950 px-4 py-2 text-xs font-medium text-rose-400">
            {validationError}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {/* STEP 1: Source & Compatibility */}
          {step === 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {[
                  {
                    id: "active_project" as WizardSource,
                    title: "Proyek Aktif",
                    desc: activeProject
                      ? `${activeProject.name} (${activeProject.clips.length} klip)`
                      : "Buka Video Editor untuk memakai proyek aktif",
                    disabled: !activeProject,
                    icon: Film,
                  },
                  {
                    id: "saved_project" as WizardSource,
                    title: "Proyek Tersimpan",
                    desc: `${savedProjects.length} proyek tersimpan di IndexedDB`,
                    disabled: savedProjects.length === 0,
                    icon: Layers,
                  },
                  {
                    id: "builtin_template" as WizardSource,
                    title: "Template Bawaan",
                    desc: `Modifikasi dari ${INITIAL_TEMPLATE_CATALOG.length} katalog`,
                    disabled: false,
                    icon: Sparkles,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = source === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={opt.disabled}
                      onClick={() => void applySourceToWorking(opt.id)}
                      className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition disabled:opacity-40 ${
                        active
                          ? "border-amber-500 bg-zinc-950 text-zinc-100"
                          : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700"
                      }`}
                    >
                      <Icon className={`h-4 w-4 ${active ? "text-amber-400" : "text-zinc-400"}`} />
                      <span className="text-xs font-bold">{opt.title}</span>
                      <span className="text-[11px] text-zinc-400">{opt.desc}</span>
                    </button>
                  );
                })}
              </div>

              {source === "saved_project" && savedProjects.length > 0 && (
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-zinc-300">Pilih Proyek Tersimpan</span>
                  <select
                    value={selectedSavedId}
                    onChange={(e) => {
                      setSelectedSavedId(e.target.value);
                      void applySourceToWorking("saved_project", e.target.value);
                    }}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none"
                  >
                    {savedProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.clipCount} klip ({p.aspectRatio})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {source === "builtin_template" && (
                <label className="block space-y-1 text-xs">
                  <span className="font-semibold text-zinc-300">Pilih Template Dasar</span>
                  <select
                    value={selectedBuiltinId}
                    onChange={(e) => {
                      setSelectedBuiltinId(e.target.value);
                      void applySourceToWorking("builtin_template", selectedSavedId, e.target.value);
                    }}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none"
                  >
                    {INITIAL_TEMPLATE_CATALOG.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.duration}d · {t.aspectRatios[0]})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {/* Compatibility Report */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 text-xs">
                <div className="flex items-center gap-2 font-bold text-emerald-400">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Pemeriksaan Kompatibilitas</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                  <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-2">
                    <div className="text-zinc-400">Track</div>
                    <div className="font-mono-num font-bold text-zinc-100">
                      {sourceCompat.trackCount}
                    </div>
                  </div>
                  <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-2">
                    <div className="text-zinc-400">Klip</div>
                    <div className="font-mono-num font-bold text-zinc-100">
                      {sourceCompat.clipCount}
                    </div>
                  </div>
                  <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-2">
                    <div className="text-zinc-400">Audio</div>
                    <div className="font-mono-num font-bold text-zinc-100">
                      {sourceCompat.audioClipCount}
                    </div>
                  </div>
                  <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-2">
                    <div className="text-zinc-400">Durasi</div>
                    <div className="font-mono-num font-bold text-zinc-100">
                      {sourceCompat.durationSec}d
                    </div>
                  </div>
                </div>
                {sourceCompat.warnings.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-[11px] text-amber-300">
                    {sourceCompat.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: Metadata Editor */}
          {step === 1 && (
            <div className="space-y-3.5 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-zinc-300">Nama Template *</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setValidationError(null);
                    setDirty(true);
                  }}
                  data-testid="creator-name-input"
                  placeholder="Contoh: Reel Promo Akhir Pekan"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-zinc-300">Deskripsi</span>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Jelaskan kegunaan dan gaya visual template..."
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-zinc-300">Kategori</span>
                  <select
                    value={category}
                    onChange={(e) => {
                      const nextCat = e.target.value as TemplateCategoryId;
                      setCategory(nextCat);
                      const meta = TEMPLATE_CATEGORIES.find((c) => c.id === nextCat);
                      if (meta) setSubcategory(meta.subcategories[0]);
                      setDirty(true);
                    }}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100 outline-none"
                  >
                    {TEMPLATE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-zinc-300">Subkategori</span>
                  <select
                    value={subcategory}
                    onChange={(e) => {
                      setSubcategory(e.target.value);
                      setDirty(true);
                    }}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100 outline-none"
                  >
                    {catMeta.subcategories.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-zinc-300">Jenis</span>
                  <select
                    value={templateType}
                    onChange={(e) => {
                      setTemplateType(e.target.value as TemplateType);
                      setDirty(true);
                    }}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100 outline-none"
                  >
                    {TEMPLATE_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                <label className="block space-y-1">
                  <span className="font-semibold text-zinc-300">Durasi (d)</span>
                  <input
                    type="number"
                    min={2}
                    max={600}
                    value={defaultDurationSec}
                    onChange={(e) => {
                      setDefaultDurationSec(Number(e.target.value) || 10);
                      setDirty(true);
                    }}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono-num text-xs text-zinc-100 outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-zinc-300">Resolusi</span>
                  <select
                    value={resolution}
                    onChange={(e) => {
                      setResolution(e.target.value as EditorCanvasResolution);
                      setDirty(true);
                    }}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-100 outline-none"
                  >
                    {RESOLUTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-zinc-300">FPS</span>
                  <select
                    value={fps}
                    onChange={(e) => {
                      setFps(Number(e.target.value) || 30);
                      setDirty(true);
                    }}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 font-mono-num text-xs text-zinc-100 outline-none"
                  >
                    {FPS_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {f} FPS
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-zinc-300">Media Wajib</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={requiredMediaCount}
                    onChange={(e) => {
                      setRequiredMediaCount(Number(e.target.value) || 0);
                      setDirty(true);
                    }}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono-num text-xs text-zinc-100 outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-zinc-300">Opsional</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={optionalMediaCount}
                    onChange={(e) => {
                      setOptionalMediaCount(Number(e.target.value) || 0);
                      setDirty(true);
                    }}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono-num text-xs text-zinc-100 outline-none"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="font-semibold text-zinc-300">Rasio Aspek yang Didukung</span>
                <div className="flex flex-wrap gap-2">
                  {ALL_TEMPLATE_ASPECT_RATIOS.map((ratio) => {
                    const active = supportedRatios.includes(ratio);
                    return (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => toggleRatio(ratio)}
                        className={`rounded-lg border px-3 py-1 font-mono-num text-xs font-semibold transition ${
                          active
                            ? "border-amber-500 bg-amber-500 text-zinc-950"
                            : "border-zinc-700 bg-zinc-950 text-zinc-300 hover:bg-zinc-800"
                        }`}
                      >
                        {ratio}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="font-semibold text-zinc-300">Tag (pisahkan dengan koma)</span>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => {
                      setTagsText(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="promo, reels, cepat, modern"
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-zinc-300">Catatan Versi</span>
                  <input
                    type="text"
                    value={versionNote}
                    onChange={(e) => setVersionNote(e.target.value)}
                    placeholder="Contoh: Tambah lower-third baru"
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none"
                  />
                </label>
              </div>
            </div>
          )}

          {/* STEP 3: Per-Element Access Control */}
          {step === 2 && (
            <div className="space-y-3">
              <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-300">
                <div className="flex items-center gap-1.5 font-semibold text-amber-400">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Atur Izin Akses Per Elemen</span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400">
                  <strong>Editable</strong>: teks/warna bebas diedit ·{" "}
                  <strong>Replaceable</strong>: media dapat diganti ·{" "}
                  <strong>Locked</strong>: terkunci untuk pengguna ·{" "}
                  <strong>Hidden</strong>: disembunyikan dari daftar ganti media.
                </p>
              </div>

              <div className="space-y-2">
                {elementRules.map((rule) => (
                  <div
                    key={rule.elementId}
                    data-testid={`creator-rule-${rule.elementId}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-zinc-100">{rule.label}</p>
                      <p className="text-[10px] uppercase tracking-wide text-zinc-500">
                        {rule.elementKind.replace("_", " ")}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {ACCESS_MODES.map((mode) => {
                        const active = rule.accessMode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => {
                              setDirty(true);
                              setElementRules((prev) =>
                                prev.map((r) =>
                                  r.elementId === rule.elementId ? { ...r, accessMode: mode } : r,
                                ),
                              );
                            }}
                            data-testid={`creator-rule-${rule.elementId}-${mode}`}
                            className={`rounded border px-2 py-1 text-[10px] font-semibold transition ${
                              active
                                ? mode === "locked"
                                  ? "border-rose-500 bg-rose-600 text-white"
                                  : mode === "hidden"
                                    ? "border-zinc-500 bg-zinc-700 text-white"
                                    : "border-sky-500 bg-sky-600 text-white"
                                : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                            }`}
                          >
                            {ELEMENT_ACCESS_LABELS[mode]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 4: Quick Customization */}
          {step === 3 && (
            <div className="space-y-4 text-xs">
              <div className="flex items-center gap-2 text-amber-400">
                <Sliders className="h-4 w-4" />
                <span className="font-bold">Kustomisasi Visual, Audio &amp; Animasi</span>
              </div>

              {/* Background Gradient */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3 sm:grid-cols-3">
                <label className="space-y-1">
                  <span className="font-semibold text-zinc-300">Background Warna A</span>
                  <input
                    type="color"
                    value={workingConfig.canvasBg?.gradientColorA ?? workingConfig.canvasBg?.color ?? "#09090b"}
                    onChange={(e) => {
                      setDirty(true);
                      setWorkingConfig((prev) => ({
                        ...prev,
                        canvasBg: { ...prev.canvasBg, type: "gradient", gradientColorA: e.target.value, color: e.target.value },
                      }));
                    }}
                    className="h-8 w-full cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-zinc-300">Background Warna B</span>
                  <input
                    type="color"
                    value={workingConfig.canvasBg?.gradientColorB ?? "#1e293b"}
                    onChange={(e) => {
                      setDirty(true);
                      setWorkingConfig((prev) => ({
                        ...prev,
                        canvasBg: { ...prev.canvasBg, type: "gradient", gradientColorB: e.target.value },
                      }));
                    }}
                    className="h-8 w-full cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-zinc-300">Opasitas Overlay</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={primaryOverlayClip?.particle?.opacity ?? 0.5}
                    disabled={!primaryOverlayClip}
                    onChange={(e) => {
                      if (!primaryOverlayClip) return;
                      patchClip(primaryOverlayClip.id, (c) => ({
                        ...c,
                        particle: c.particle ? { ...c.particle, opacity: Number(e.target.value) } : undefined,
                      }));
                    }}
                    className="w-full accent-amber-500"
                  />
                </label>
              </div>

              {/* Typography */}
              {primaryTextClip && (
                <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                  <div className="font-semibold text-zinc-200">Tipografi Utama</div>
                  <input
                    type="text"
                    value={primaryTextClip.textStyle?.content ?? ""}
                    onChange={(e) =>
                      patchClip(primaryTextClip.id, (c) => ({
                        ...c,
                        label: e.target.value.slice(0, 26) || c.label,
                        textStyle: { ...c.textStyle, content: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100 outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <label className="space-y-1">
                      <span className="text-[11px] text-zinc-400">Font</span>
                      <select
                        value={primaryTextClip.textStyle?.fontFamily ?? ""}
                        onChange={(e) =>
                          patchClip(primaryTextClip.id, (c) => ({
                            ...c,
                            textStyle: { ...c.textStyle, fontFamily: e.target.value },
                          }))
                        }
                        className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-100 outline-none"
                      >
                        {FONT_FAMILY_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-zinc-400">Ukuran Teks</span>
                      <input
                        type="number"
                        min={16}
                        max={180}
                        value={primaryTextClip.textStyle?.fontSize ?? 48}
                        onChange={(e) =>
                          patchClip(primaryTextClip.id, (c) => ({
                            ...c,
                            textStyle: { ...c.textStyle, fontSize: Number(e.target.value) || 48 },
                          }))
                        }
                        className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono-num text-[11px] text-zinc-100 outline-none"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-zinc-400">Warna Teks</span>
                      <input
                        type="color"
                        value={primaryTextClip.textStyle?.color ?? "#ffffff"}
                        onChange={(e) =>
                          patchClip(primaryTextClip.id, (c) => ({
                            ...c,
                            textStyle: { ...c.textStyle, color: e.target.value },
                          }))
                        }
                        className="h-7 w-full cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-zinc-400">Posisi Y (%)</span>
                      <input
                        type="number"
                        min={-45}
                        max={45}
                        value={Math.round((primaryTextClip.posYNorm ?? 0) * 100)}
                        onChange={(e) =>
                          patchClip(primaryTextClip.id, (c) => ({
                            ...c,
                            posYNorm: (Number(e.target.value) || 0) / 100,
                          }))
                        }
                        className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono-num text-[11px] text-zinc-100 outline-none"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Transition, Keyframe & Audio */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3 sm:grid-cols-3">
                <label className="space-y-1">
                  <span className="font-semibold text-zinc-300">Transisi Masuk</span>
                  <select
                    value={primaryMediaClip?.transitionIn?.type ?? "none"}
                    disabled={!primaryMediaClip}
                    onChange={(e) => {
                      if (!primaryMediaClip) return;
                      patchClip(primaryMediaClip.id, (c) => ({
                        ...c,
                        transitionIn: {
                          type: e.target.value as EditorTransitionType,
                          durationSec: 0.5,
                          intensity: 1,
                        },
                      }));
                    }}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-[11px] text-zinc-100 outline-none"
                  >
                    {QUICK_TRANSITIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-zinc-300">Preset Keyframe</span>
                  <select
                    value={primaryMediaClip?.keyframePreset ?? "slow_zoom_in"}
                    disabled={!primaryMediaClip}
                    onChange={(e) => {
                      if (!primaryMediaClip) return;
                      patchClip(primaryMediaClip.id, (c) => ({
                        ...c,
                        keyframePreset: e.target.value as TemplateKeyframePresetId,
                      }));
                    }}
                    className="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-[11px] text-zinc-100 outline-none"
                  >
                    {TEMPLATE_KEYFRAME_PRESET_LIST.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold text-zinc-300">
                    Volume Musik ({Math.round((primaryMusicClip?.volume ?? workingConfig.audioConfig.defaultMusicVolume) * 100)}%)
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={primaryMusicClip?.volume ?? workingConfig.audioConfig.defaultMusicVolume}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setDirty(true);
                      setWorkingConfig((prev) => ({
                        ...prev,
                        audioConfig: { ...prev.audioConfig, defaultMusicVolume: val },
                        clips: primaryMusicClip
                          ? prev.clips.map((c) => (c.id === primaryMusicClip.id ? { ...c, volume: val } : c))
                          : prev.clips,
                      }));
                    }}
                    className="w-full accent-teal-500"
                  />
                </label>
              </div>
            </div>
          )}

          {/* STEP 5: Non-AI Thumbnail & Preview Generator */}
          {step === 4 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2.5">
                <div className="overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950">
                  {thumbnailDataUrl ? (
                    <img
                      src={thumbnailDataUrl}
                      alt="Preview thumbnail template"
                      className="aspect-video w-full object-cover"
                    />
                  ) : (
                    <div
                      className="flex aspect-video w-full flex-col items-center justify-center gap-1.5 text-zinc-400"
                      style={{
                        background: `linear-gradient(135deg, ${workingConfig.canvasBg?.gradientColorA ?? "#18181b"}, ${workingConfig.canvasBg?.gradientColorB ?? "#27272a"})`,
                      }}
                    >
                      <ImageIcon className="h-6 w-6 text-white/80" />
                      <span className="text-[11px] font-medium text-white/85">
                        Belum ada thumbnail
                      </span>
                    </div>
                  )}
                </div>

                {previewVideoUrl && (
                  <video
                    src={previewVideoUrl}
                    controls
                    muted
                    className="aspect-video w-full rounded-xl border border-zinc-700 bg-black"
                  />
                )}
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCapturePreviewThumb}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Capture Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => thumbInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Import Thumbnail
                  </button>
                  <button
                    type="button"
                    onClick={handleRenderProceduralThumb}
                    data-testid="creator-render-thumb-btn"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                    Render dari Engine
                  </button>
                </div>

                {/* Crop controls */}
                <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                  <div className="font-semibold text-zinc-300">Crop Thumbnail</div>
                  <label className="block space-y-0.5 text-[11px]">
                    <span className="text-zinc-400">Zoom ({crop.zoom.toFixed(2)}×)</span>
                    <input
                      type="range"
                      min={1}
                      max={2.2}
                      step={0.05}
                      value={crop.zoom}
                      onChange={(e) => setCrop((c) => ({ ...c, zoom: Number(e.target.value) }))}
                      className="w-full accent-amber-500"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-0.5 text-[11px]">
                      <span className="text-zinc-400">Geser X</span>
                      <input
                        type="range"
                        min={-0.5}
                        max={0.5}
                        step={0.05}
                        value={crop.offsetX}
                        onChange={(e) => setCrop((c) => ({ ...c, offsetX: Number(e.target.value) }))}
                        className="w-full accent-amber-500"
                      />
                    </label>
                    <label className="block space-y-0.5 text-[11px]">
                      <span className="text-zinc-400">Geser Y</span>
                      <input
                        type="range"
                        min={-0.5}
                        max={0.5}
                        step={0.05}
                        value={crop.offsetY}
                        onChange={(e) => setCrop((c) => ({ ...c, offsetY: Number(e.target.value) }))}
                        className="w-full accent-amber-500"
                      />
                    </label>
                  </div>
                </div>

                {/* Preview Video Generator */}
                <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-300">Durasi Preview Video</span>
                    <input
                      type="number"
                      min={2}
                      max={10}
                      value={previewDurationSec}
                      onChange={(e) => {
                        setPreviewDurationSec(Math.max(2, Math.min(10, Number(e.target.value) || 5)));
                        setDirty(true);
                      }}
                      className="w-16 rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 font-mono-num text-[11px] text-zinc-100"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={recordingPreview || !getPreviewCanvas}
                    onClick={() => void handleGeneratePreviewVideo()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-40"
                  >
                    <Video className="h-3.5 w-3.5" />
                    {recordingPreview
                      ? "Merekam preview..."
                      : "Generate Preview Video (Non-AI)"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-zinc-800 bg-zinc-950 px-4 py-3">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Sebelumnya
          </button>

          <div className="flex items-center gap-2">
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                data-testid="creator-next-btn"
                className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
              >
                Lanjut
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSave}
                data-testid="creator-save-btn"
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-400"
              >
                <Save className="h-3.5 w-3.5" />
                {isEditing ? "Simpan Versi Baru" : "Simpan Template"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
