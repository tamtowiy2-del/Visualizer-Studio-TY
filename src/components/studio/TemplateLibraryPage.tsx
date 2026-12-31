import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  ChevronRight,
  FolderPlus,
  HardDrive,
  Heart,
  Layers,
  Palette,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Type,
  Upload,
  Volume2,
  Wand2,
  X,
} from "lucide-react";
import type {
  EditingElementCategoryId,
  LibraryTemplate,
  PendingEditorTemplateHandoff,
  TemplateAspectRatio,
  TemplateCategoryId,
  TemplateDurationFilter,
  TemplateFilterState,
  TemplateLibraryPersistedState,
  TemplateLibraryTab,
  TemplateMediaCountFilter,
  TemplateSortMode,
  TemplateType,
} from "../../types/templateLibrary";
import { getTemplateAssetUrl } from "../../utils/templateLibraryAssets";
import {
  EDITING_ELEMENT_CATEGORIES,
  EDITING_ELEMENTS_CATALOG,
  INITIAL_TEMPLATE_CATALOG,
  RECOMMENDED_COLLECTIONS,
  TEMPLATE_CATEGORIES,
} from "../../utils/templateLibraryCatalog";
import {
  countTemplatesByCategory,
  createDefaultFilterState,
  createUserTemplateRecord,
  deleteUserTemplateRecord,
  duplicateUserTemplateRecord,
  filterAndSortTemplates,
  filterEditingElements,
  formatTemplateDuration,
  incrementUsageCount,
  mergeCatalogWithPersisted,
  selectFeaturedTemplates,
  selectPopularTemplates,
  selectRecentlyAddedTemplates,
  selectTrendingTemplates,
  toggleFavoriteId,
  updateUserTemplateRecord,
  type UserTemplateDraftInput,
} from "../../utils/templateLibraryEngine";
import {
  loadTemplateLibraryState,
  saveTemplateLibraryState,
} from "../../utils/templateLibraryStorage";
import { TemplateCard } from "./templateLibrary/TemplateCard";
import { TemplatePreviewModal } from "./templateLibrary/TemplatePreviewModal";
import { MyTemplateModal } from "./templateLibrary/MyTemplateModal";
import { TemplateVersionModal } from "./templateLibrary/TemplateVersionModal";
import { CreateTemplateWizardModal } from "../videoEditor/CreateTemplateWizardModal";
import type { CreatorTemplateRecord } from "../../types/templateCreator";
import {
  buildDefaultElementRules,
  buildTemplateExportPackage,
  deleteCreatorTemplateRecord,
  duplicateVersionAsNewTemplate,
  getTemplateStorageUsageReport,
  instantiateImportedPackage,
  loadCreatorStore,
  loadCreatorTemplateRecord,
  mapEditorAspectToLibraryAspect,
  recoverCreatorStoreBackup,
  recoverTemplateLibraryBackup,
  restoreTemplateVersion,
  saveCreatorTemplateRecord,
  saveTemplateLibraryBackup,
  upsertCreatorRecord,
  validateAndParseTemplatePackage,
} from "../../utils/templateCreator";
import {
  analyzeTemplateStorageOptimization,
  pruneCreatorVersionHistory,
} from "../../utils/templateExportPresets";
import { resolveTemplateConfigForLibraryItem } from "../../utils/templateEngine";

interface TemplateLibraryPageProps {
  onUseTemplate: (handoff: PendingEditorTemplateHandoff) => void;
  onNotify?: (message: string, type?: "info" | "success" | "warning" | "error") => void;
}

const ELEMENT_ICONS: Record<EditingElementCategoryId, typeof Layers> = {
  transitions: Layers,
  effects: Wand2,
  text_typography: Type,
  filters_color: Palette,
  overlays: Sparkles,
  keyframe_motion: Play,
  audio_music: Volume2,
};

export function TemplateLibraryPage({ onUseTemplate, onNotify }: TemplateLibraryPageProps) {
  const [persisted, setPersisted] = useState<TemplateLibraryPersistedState>({
    version: 1,
    favoriteIds: [],
    usageCounts: {},
    userTemplates: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TemplateLibraryTab>("discover");
  const [filters, setFilters] = useState<TemplateFilterState>(createDefaultFilterState);
  const [showFilterBar, setShowFilterBar] = useState(false);

  const [activeElementCategory, setActiveElementCategory] = useState<
    EditingElementCategoryId | "all"
  >("all");
  const [elementSearch, setElementSearch] = useState("");

  const [mySearch, setMySearch] = useState("");
  const [myCategory, setMyCategory] = useState<TemplateCategoryId | "all">("all");
  const [mySort, setMySort] = useState<TemplateSortMode>("newest");
  const [favSearch, setFavSearch] = useState("");
  const [favSort, setFavSort] = useState<TemplateSortMode>("newest");

  const [previewTemplate, setPreviewTemplate] = useState<LibraryTemplate | null>(null);
  const [myModalOpen, setMyModalOpen] = useState(false);
  const [editingMyTemplate, setEditingMyTemplate] = useState<LibraryTemplate | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardEditingItem, setWizardEditingItem] = useState<LibraryTemplate | null>(null);
  const [wizardEditingRecord, setWizardEditingRecord] = useState<CreatorTemplateRecord | null>(null);
  const [versionModalTarget, setVersionModalTarget] = useState<{
    template: LibraryTemplate;
    record: CreatorTemplateRecord;
  } | null>(null);
  const [renameTarget, setRenameTarget] = useState<LibraryTemplate | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [storageTick, setStorageTick] = useState(0);
  const [showStorageOpt, setShowStorageOpt] = useState(false);
  const importPkgInputRef = useRef<HTMLInputElement>(null);

  const hydrateFromStorage = () => {
    setIsLoading(true);
    const { state, error } = loadTemplateLibraryState();
    setPersisted(state);
    setStorageError(error);
    window.setTimeout(() => setIsLoading(false), 120);
  };

  useEffect(() => {
    hydrateFromStorage();
  }, []);

  const persistNext = (next: TemplateLibraryPersistedState) => {
    saveTemplateLibraryBackup(persisted);
    setPersisted(next);
    const res = saveTemplateLibraryState(next);
    setStorageTick((t) => t + 1);
    if (!res.ok) {
      setStorageError(res.error);
      onNotify?.(res.error ?? "Gagal menyimpan data Template Library.", "error");
    }
  };

  const storageReport = useMemo(
    () => getTemplateStorageUsageReport(),
    [persisted, storageTick],
  );
  const storageOpt = useMemo(
    () => analyzeTemplateStorageOptimization(persisted.userTemplates, loadCreatorStore().records, 2),
    [persisted.userTemplates, storageTick],
  );

  const allTemplates = useMemo(
    () => mergeCatalogWithPersisted(INITIAL_TEMPLATE_CATALOG, persisted),
    [persisted],
  );

  // Keep preview modal synced when favorite/usage changes
  const syncedPreviewTemplate = useMemo(() => {
    if (!previewTemplate) return null;
    return allTemplates.find((t) => t.id === previewTemplate.id) ?? previewTemplate;
  }, [allTemplates, previewTemplate]);

  const categoryCounts = useMemo(
    () => countTemplatesByCategory(allTemplates),
    [allTemplates],
  );

  const featuredTemplates = useMemo(() => selectFeaturedTemplates(allTemplates), [allTemplates]);
  const trendingTemplates = useMemo(() => selectTrendingTemplates(allTemplates), [allTemplates]);
  const recentTemplates = useMemo(() => selectRecentlyAddedTemplates(allTemplates), [allTemplates]);
  const popularTemplates = useMemo(() => selectPopularTemplates(allTemplates), [allTemplates]);

  const filteredTemplates = useMemo(
    () => filterAndSortTemplates(allTemplates, filters),
    [allTemplates, filters],
  );

  const favoriteTemplates = useMemo(
    () =>
      filterAndSortTemplates(allTemplates, {
        ...createDefaultFilterState(),
        searchQuery: favSearch,
        sortBy: favSort,
        favoritesOnly: true,
      }),
    [allTemplates, favSearch, favSort],
  );

  const myTemplates = useMemo(() => {
    const owned = allTemplates.filter((t) => t.isUserCreated);
    return filterAndSortTemplates(owned, {
      ...createDefaultFilterState(),
      searchQuery: mySearch,
      category: myCategory,
      sortBy: mySort,
    });
  }, [allTemplates, mySearch, myCategory, mySort]);

  const filteredElements = useMemo(
    () => filterEditingElements(EDITING_ELEMENTS_CATALOG, activeElementCategory, elementSearch),
    [activeElementCategory, elementSearch],
  );

  const hasActiveFilter =
    Boolean(filters.searchQuery.trim()) ||
    filters.category !== "all" ||
    filters.subcategory !== "all" ||
    filters.aspectRatio !== "all" ||
    filters.duration !== "all" ||
    filters.mediaCount !== "all" ||
    filters.templateType !== "all" ||
    filters.favoritesOnly;

  const selectedCategoryMeta =
    filters.category === "all"
      ? null
      : TEMPLATE_CATEGORIES.find((c) => c.id === filters.category) ?? null;

  const handleToggleFavorite = (templateId: string) => {
    const nextFavs = toggleFavoriteId(persisted.favoriteIds, templateId);
    const added = nextFavs.includes(templateId);
    persistNext({ ...persisted, favoriteIds: nextFavs });
    onNotify?.(
      added ? "Template ditambahkan ke Favorit." : "Template dihapus dari Favorit.",
      "info",
    );
  };

  const handleUseTemplate = (template: LibraryTemplate) => {
    const nextUsage = incrementUsageCount(persisted.usageCounts, template);
    persistNext({ ...persisted, usageCounts: nextUsage });
    setPreviewTemplate(null);
    onUseTemplate({
      libraryTemplateId: template.id,
      name: template.name,
      category: template.category,
      editorTemplateId: template.editorTemplateId,
      aspectRatio: template.aspectRatios[0] ?? "16:9",
      duration: template.duration,
    });
  };

  const handleSaveUserTemplate = (input: UserTemplateDraftInput, editingId: string | null) => {
    if (editingId) {
      const nextUser = updateUserTemplateRecord(persisted.userTemplates, editingId, input);
      persistNext({ ...persisted, userTemplates: nextUser });
      onNotify?.(`Template "${input.name}" berhasil diperbarui.`, "success");
    } else {
      const record = createUserTemplateRecord(input);
      persistNext({ ...persisted, userTemplates: [record, ...persisted.userTemplates] });
      setActiveTab("my-templates");
      onNotify?.(`Draf "${record.name}" tersimpan di My Templates.`, "success");
    }
  };

  const handleDuplicateUserTemplate = (template: LibraryTemplate) => {
    const existingRecord = loadCreatorTemplateRecord(template.id);
    if (existingRecord) {
      const dup = duplicateVersionAsNewTemplate(existingRecord, template);
      saveCreatorTemplateRecord(dup.record);
      persistNext({ ...persisted, userTemplates: [dup.libraryItem, ...persisted.userTemplates] });
      onNotify?.(`Template "${dup.libraryItem.name}" berhasil diduplikasi.`, "success");
      return;
    }
    const copy = duplicateUserTemplateRecord(template);
    persistNext({ ...persisted, userTemplates: [copy, ...persisted.userTemplates] });
    onNotify?.(`Template "${copy.name}" dibuat.`, "success");
  };

  const handleDeleteUserTemplate = (template: LibraryTemplate) => {
    deleteCreatorTemplateRecord(template.id);
    const nextUser = deleteUserTemplateRecord(persisted.userTemplates, template.id);
    const nextFavs = persisted.favoriteIds.filter((id) => id !== template.id);
    persistNext({ ...persisted, userTemplates: nextUser, favoriteIds: nextFavs });
    onNotify?.(`Template "${template.name}" dihapus.`, "info");
  };

  const handleOpenWizardEdit = (template: LibraryTemplate) => {
    const existingRecord = loadCreatorTemplateRecord(template.id);
    setWizardEditingItem(template);
    setWizardEditingRecord(existingRecord);
    setWizardOpen(true);
  };

  const handleOpenVersions = (template: LibraryTemplate) => {
    let rec = loadCreatorTemplateRecord(template.id);
    if (!rec) {
      const cfg = resolveTemplateConfigForLibraryItem(template);
      const rules = buildDefaultElementRules(cfg);
      rec = upsertCreatorRecord(undefined, cfg, rules, {
        thumbnail: template.thumbnail,
        versionNote: "Snapshot awal dari template tersimpan",
      });
      saveCreatorTemplateRecord(rec);
    }
    setVersionModalTarget({ template, record: rec });
  };

  const handleExportTemplatePackage = (template: LibraryTemplate) => {
    const rec = loadCreatorTemplateRecord(template.id);
    const cfg = rec?.config ?? resolveTemplateConfigForLibraryItem(template);
    const rules = rec?.elementRules ?? buildDefaultElementRules(cfg);
    const pkg = buildTemplateExportPackage(template, cfg, rules, {
      thumbnailDataUrl: rec?.thumbnail ?? template.thumbnail,
      previewDurationSec: rec?.previewDurationSec ?? template.previewDurationSec ?? 6,
    });
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeSlug = template.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "template";
    a.href = url;
    a.download = `${safeSlug}.tytemplate.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(`Paket template "${template.name}" berhasil diekspor.`, "success");
  };

  const handleImportTemplatePackageFile = async (file: File) => {
    try {
      const text = await file.text();
      const validation = validateAndParseTemplatePackage(text);
      if (!validation.valid || !validation.packageData) {
        onNotify?.(validation.errors[0] ?? "File paket template tidak valid.", "error");
        return;
      }
      const { libraryItem, record } = instantiateImportedPackage(validation.packageData);
      saveCreatorTemplateRecord(record);
      persistNext({ ...persisted, userTemplates: [libraryItem, ...persisted.userTemplates] });
      setActiveTab("my-templates");
      const warnSuffix = validation.warnings.length > 0 ? ` (${validation.warnings[0]})` : "";
      onNotify?.(`Template "${libraryItem.name}" berhasil diimpor${warnSuffix}.`, "success");
    } catch {
      onNotify?.("Gagal membaca file paket template.", "error");
    }
  };

  const handleRecoverBackup = () => {
    const backup = recoverTemplateLibraryBackup();
    const cfgBackup = recoverCreatorStoreBackup();
    if (!backup && !cfgBackup.ok) {
      onNotify?.("Belum ada cadangan Template Library yang dapat dipulihkan.", "warning");
      return;
    }
    if (backup) {
      setPersisted(backup);
      saveTemplateLibraryState(backup);
    }
    setStorageTick((t) => t + 1);
    onNotify?.(
      `Data Template Library berhasil dipulihkan dari backup${cfgBackup.ok ? ` (${cfgBackup.count} konfigurasi)` : ""}.`,
      "success",
    );
  };

  const handleConfirmRename = () => {
    if (!renameTarget || !renameDraft.trim()) return;
    const trimmed = renameDraft.trim();
    const nextUser = updateUserTemplateRecord(persisted.userTemplates, renameTarget.id, {
      name: trimmed,
    });
    const existingRec = loadCreatorTemplateRecord(renameTarget.id);
    if (existingRec) {
      const updatedRec = {
        ...existingRec,
        updatedAt: new Date().toISOString(),
        config: { ...existingRec.config, name: trimmed },
      };
      saveCreatorTemplateRecord(updatedRec);
    }
    persistNext({ ...persisted, userTemplates: nextUser });
    onNotify?.(`Template diganti nama menjadi "${trimmed}".`, "success");
    setRenameTarget(null);
  };

  const handleSelectCategory = (catId: TemplateCategoryId | "all") => {
    setFilters((prev) => ({
      ...prev,
      category: catId,
      subcategory: "all",
    }));
    if (catId !== "all" && activeTab === "discover") {
      setActiveTab("all");
    }
  };

  const handleResetFilters = () => {
    setFilters(createDefaultFilterState());
  };

  const heroTemplate = featuredTemplates[0] ?? allTemplates[0];
  const showingFilteredCatalog = activeTab === "all" || (activeTab === "discover" && hasActiveFilter);

  return (
    <div
      data-testid="template-library-page"
      className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-5 sm:px-6 lg:px-8"
    >
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-zinc-800 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100 sm:text-3xl">
            Template Library
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            <span className="font-mono-num">{allTemplates.length}</span> template siap pakai
            <span className="mx-2 text-zinc-600">·</span>
            <span className="font-mono-num">{TEMPLATE_CATEGORIES.length}</span> kategori utama
            <span className="mx-2 text-zinc-600">·</span>
            <span className="font-mono-num">{EDITING_ELEMENTS_CATALOG.length}</span> editing elements
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingMyTemplate(null);
              setMyModalOpen(true);
            }}
            data-testid="tpl-create-draft-btn"
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
          >
            <FolderPlus className="h-4 w-4" />
            <span>Buat Draf Template</span>
          </button>
        </div>
      </header>

      {/* Error Banner */}
      {storageError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{storageError}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={hydrateFromStorage}
              className="cursor-pointer rounded-md border border-amber-400/40 px-2.5 py-1 font-medium hover:bg-amber-500/20"
            >
              Coba Lagi
            </button>
            <button
              type="button"
              onClick={() => setStorageError(null)}
              aria-label="Tutup peringatan"
              className="cursor-pointer rounded-md p-1 hover:bg-amber-500/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main View Tabs */}
      <nav
        aria-label="Navigasi Template Library"
        className="flex flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-zinc-800 pb-3"
      >
        {(
          [
            { id: "discover", label: "Jelajahi" },
            { id: "all", label: "Semua Template", count: allTemplates.length },
            { id: "elements", label: "Editing Elements", count: EDITING_ELEMENTS_CATALOG.length },
            { id: "favorites", label: "Favorit", count: persisted.favoriteIds.length },
            { id: "my-templates", label: "My Templates", count: persisted.userTemplates.length },
          ] as Array<{ id: TemplateLibraryTab; label: string; count?: number }>
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              data-testid={`tpl-tab-${tab.id}`}
              className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-3.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={`font-mono-num text-[11px] ${
                    active ? "text-zinc-700" : "text-zinc-500"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Search + Filter Bar for Template Views */}
      {activeTab !== "elements" && activeTab !== "my-templates" && activeTab !== "favorites" && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="search"
                value={filters.searchQuery}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, searchQuery: e.target.value }))
                }
                placeholder="Cari template berdasarkan nama, kategori, tag, atau deskripsi..."
                data-testid="tpl-search-input"
                className="h-10 w-full rounded-xl border border-zinc-800 bg-zinc-900 pr-9 pl-9 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
              />
              {filters.searchQuery && (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, searchQuery: "" }))}
                  aria-label="Hapus pencarian"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-zinc-500 hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowFilterBar((v) => !v)}
                data-testid="tpl-filter-toggle"
                className={`inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium transition-colors ${
                  showFilterBar || hasActiveFilter
                    ? "border-amber-500/60 bg-amber-500/15 text-amber-300"
                    : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:text-white"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Filter</span>
              </button>

              <select
                value={filters.sortBy}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    sortBy: e.target.value as TemplateSortMode,
                  }))
                }
                aria-label="Urutkan template"
                data-testid="tpl-sort-select"
                className="h-10 cursor-pointer rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 focus:border-amber-500 focus:outline-none"
              >
                <option value="popular">Urutkan: Populer</option>
                <option value="newest">Urutkan: Terbaru</option>
                <option value="most_used">Urutkan: Paling Banyak Dipakai</option>
                <option value="alphabetical">Urutkan: Alfabetis (A–Z)</option>
                <option value="duration">Urutkan: Durasi</option>
              </select>
            </div>
          </div>

          {showFilterBar && (
            <div
              data-testid="tpl-filter-panel"
              className="grid grid-cols-2 gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-3.5 sm:grid-cols-3 lg:grid-cols-6"
            >
              <label className="flex flex-col gap-1 text-[11px] font-medium text-zinc-400">
                <span>Rasio Video</span>
                <select
                  value={filters.aspectRatio}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      aspectRatio: e.target.value as TemplateAspectRatio | "all",
                    }))
                  }
                  data-testid="tpl-filter-ratio"
                  className="h-8 rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                >
                  <option value="all">Semua Rasio</option>
                  <option value="16:9">16:9</option>
                  <option value="9:16">9:16</option>
                  <option value="1:1">1:1</option>
                  <option value="4:5">4:5</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-[11px] font-medium text-zinc-400">
                <span>Durasi</span>
                <select
                  value={filters.duration}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      duration: e.target.value as TemplateDurationFilter,
                    }))
                  }
                  data-testid="tpl-filter-duration"
                  className="h-8 rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                >
                  <option value="all">Semua Durasi</option>
                  <option value="short">Singkat (≤ 10 dtk)</option>
                  <option value="medium">Sedang (11–20 dtk)</option>
                  <option value="long">Panjang (&gt; 20 dtk)</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-[11px] font-medium text-zinc-400">
                <span>Kategori</span>
                <select
                  value={filters.category}
                  onChange={(e) =>
                    handleSelectCategory(e.target.value as TemplateCategoryId | "all")
                  }
                  data-testid="tpl-filter-category"
                  className="h-8 rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                >
                  <option value="all">Semua Kategori</option>
                  {TEMPLATE_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-[11px] font-medium text-zinc-400">
                <span>Jumlah Media</span>
                <select
                  value={filters.mediaCount}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      mediaCount: e.target.value as TemplateMediaCountFilter,
                    }))
                  }
                  data-testid="tpl-filter-media"
                  className="h-8 rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                >
                  <option value="all">Semua</option>
                  <option value="none">Tanpa media (0)</option>
                  <option value="few">1–3 media</option>
                  <option value="many">4+ media</option>
                </select>
              </label>

              <label className="flex flex-col gap-1 text-[11px] font-medium text-zinc-400">
                <span>Jenis Template</span>
                <select
                  value={filters.templateType}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      templateType: e.target.value as TemplateType | "all",
                    }))
                  }
                  data-testid="tpl-filter-type"
                  className="h-8 rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
                >
                  <option value="all">Semua Jenis</option>
                  <option value="video">Video</option>
                  <option value="lyric">Lirik</option>
                  <option value="promo">Promo</option>
                  <option value="intro">Intro / Outro</option>
                  <option value="slideshow">Slideshow</option>
                  <option value="social">Sosial Media</option>
                </select>
              </label>

              <div className="flex flex-col justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, favoritesOnly: !prev.favoritesOnly }))
                  }
                  data-testid="tpl-filter-favonly"
                  className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-colors ${
                    filters.favoritesOnly
                      ? "border-rose-500/60 bg-rose-500/20 text-rose-300"
                      : "border-zinc-700 bg-zinc-950 text-zinc-300 hover:text-white"
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${filters.favoritesOnly ? "fill-current" : ""}`} />
                  <span>Favorit Saja</span>
                </button>
              </div>
            </div>
          )}

          {/* 10 Main Categories Navigation Bar */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => handleSelectCategory("all")}
              data-testid="tpl-cat-all"
              className={`h-8 shrink-0 cursor-pointer rounded-lg border px-3 text-xs font-semibold transition-colors ${
                filters.category === "all"
                  ? "border-amber-500 bg-amber-500 text-zinc-950"
                  : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100"
              }`}
            >
              Semua
            </button>
            {TEMPLATE_CATEGORIES.map((cat) => {
              const active = filters.category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.id)}
                  data-testid={`tpl-cat-${cat.id}`}
                  className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                    active
                      ? "border-amber-500 bg-amber-500 font-semibold text-zinc-950"
                      : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100"
                  }`}
                >
                  <span>{cat.name}</span>
                  <span className="font-mono-num text-[10px] opacity-70">
                    {categoryCounts[cat.id]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Subcategories */}
          {selectedCategoryMeta && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="mr-1 text-zinc-500">Subkategori:</span>
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, subcategory: "all" }))}
                className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
                  filters.subcategory === "all"
                    ? "bg-zinc-200 font-medium text-zinc-950"
                    : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                }`}
              >
                Semua
              </button>
              {selectedCategoryMeta.subcategories.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, subcategory: sub }))}
                  className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
                    filters.subcategory === sub
                      ? "bg-zinc-200 font-medium text-zinc-950"
                      : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Loading skeleton */}
      {isLoading ? (
        <div
          aria-label="Memuat Template Library"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900"
            >
              <div className="aspect-video w-full animate-pulse bg-zinc-800/70" />
              <div className="space-y-2 p-3.5">
                <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-800/70" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-800/50" />
                <div className="mt-2 h-8 w-full animate-pulse rounded-lg bg-zinc-800/50" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* === DISCOVER DASHBOARD === */}
          {activeTab === "discover" && !hasActiveFilter && (
            <div className="flex flex-col gap-9">
              {/* Featured Hero + Supporting Spotlight */}
              {heroTemplate && (
                <section aria-label="Featured Templates" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="relative min-h-[268px] overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 sm:min-h-[310px] lg:col-span-8">
                    <img
                      src={heroTemplate.thumbnail}
                      alt={heroTemplate.name}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/55 to-black/20" />
                    <div className="relative flex h-full min-h-[268px] flex-col justify-end gap-2.5 p-4 sm:min-h-[310px] sm:p-6">
                      <p className="text-xs font-medium tracking-wide text-amber-400">
                        Featured Template · {formatTemplateDuration(heroTemplate.duration)} ·{" "}
                        {heroTemplate.aspectRatios.join(" / ")}
                      </p>
                      <h2 className="max-w-xl text-2xl font-bold tracking-tight text-white sm:text-3xl">
                        {heroTemplate.name}
                      </h2>
                      <p className="max-w-lg text-sm leading-relaxed text-white/85">
                        {heroTemplate.description}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleUseTemplate(heroTemplate)}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-amber-500 px-4 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
                        >
                          <span>Use Template</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewTemplate(heroTemplate)}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/25 bg-black/50 px-4 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/75"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>Preview</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Secondary Featured list */}
                  <div className="flex flex-col gap-2.5 lg:col-span-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Pilihan Utama
                    </h3>
                    {featuredTemplates.slice(1, 4).map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setPreviewTemplate(tpl)}
                        className="group flex cursor-pointer items-center gap-3 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-left transition-colors hover:border-zinc-700"
                      >
                        <img
                          src={tpl.thumbnail}
                          alt={tpl.name}
                          referrerPolicy="no-referrer"
                          className="h-16 w-24 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-zinc-100 group-hover:text-amber-300">
                            {tpl.name}
                          </p>
                          <p className="mt-0.5 truncate font-mono-num text-xs text-zinc-400">
                            {formatTemplateDuration(tpl.duration)} · {tpl.aspectRatios.join(" / ")}
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600 group-hover:text-zinc-300" />
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Trending Templates */}
              <section className="flex flex-col gap-3.5">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-zinc-100">Trending Templates</h2>
                    <p className="text-xs text-zinc-400">Paling ramai dipakai minggu ini.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFilters({ ...createDefaultFilterState(), sortBy: "most_used" });
                      setActiveTab("all");
                    }}
                    className="cursor-pointer text-xs font-medium text-amber-400 hover:text-amber-300"
                  >
                    Lihat semua
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {trendingTemplates.map((tpl) => (
                    <TemplateCard
                      key={tpl.id}
                      template={tpl}
                      onPreview={setPreviewTemplate}
                      onUse={handleUseTemplate}
                      onToggleFavorite={handleToggleFavorite}
                    />
                  ))}
                </div>
              </section>

              {/* Recommended Collections (Static curated) */}
              <section className="flex flex-col gap-3.5">
                <div>
                  <h2 className="text-lg font-semibold text-zinc-100">Recommended Collections</h2>
                  <p className="text-xs text-zinc-400">
                    Koleksi kurasi statis studio berdasarkan kebutuhan produksi.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {RECOMMENDED_COLLECTIONS.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => {
                        setActiveTab("all");
                        setFilters({
                          ...createDefaultFilterState(),
                          searchQuery: col.title.split(" ")[1] ?? "",
                        });
                      }}
                      className="group relative flex aspect-[4/3] cursor-pointer flex-col justify-end overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-left transition-colors hover:border-zinc-600"
                    >
                      <img
                        src={getTemplateAssetUrl(col.coverImageKey)}
                        alt={col.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/15" />
                      <div className="relative">
                        <p className="font-mono-num text-[11px] font-medium text-amber-300">
                          {col.templateIds.length} template
                        </p>
                        <h3 className="mt-0.5 text-sm font-semibold text-white">{col.title}</h3>
                        <p className="mt-0.5 line-clamp-2 text-xs text-white/80">
                          {col.subtitle}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Recently Added */}
              <section className="flex flex-col gap-3.5">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-zinc-100">Recently Added</h2>
                    <p className="text-xs text-zinc-400">Template terbaru yang siap diedit.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFilters({ ...createDefaultFilterState(), sortBy: "newest" });
                      setActiveTab("all");
                    }}
                    className="cursor-pointer text-xs font-medium text-amber-400 hover:text-amber-300"
                  >
                    Lihat semua
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {recentTemplates.map((tpl) => (
                    <TemplateCard
                      key={tpl.id}
                      template={tpl}
                      onPreview={setPreviewTemplate}
                      onUse={handleUseTemplate}
                      onToggleFavorite={handleToggleFavorite}
                    />
                  ))}
                </div>
              </section>

              {/* Popular Templates */}
              <section className="flex flex-col gap-3.5">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-zinc-100">Popular Templates</h2>
                    <p className="text-xs text-zinc-400">Pilihan favorit dengan performa penggunaan tinggi.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFilters({ ...createDefaultFilterState(), sortBy: "popular" });
                      setActiveTab("all");
                    }}
                    className="cursor-pointer text-xs font-medium text-amber-400 hover:text-amber-300"
                  >
                    Lihat semua
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {popularTemplates.map((tpl) => (
                    <TemplateCard
                      key={tpl.id}
                      template={tpl}
                      onPreview={setPreviewTemplate}
                      onUse={handleUseTemplate}
                      onToggleFavorite={handleToggleFavorite}
                    />
                  ))}
                </div>
              </section>

              {/* 10 Category Directory Showcase */}
              <section className="flex flex-col gap-3.5">
                <div>
                  <h2 className="text-lg font-semibold text-zinc-100">Jelajahi 10 Kategori</h2>
                  <p className="text-xs text-zinc-400">
                    Pilih kategori untuk menelusuri seluruh subkategori dan koleksinya.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {TEMPLATE_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleSelectCategory(cat.id)}
                      className="group relative flex aspect-[16/10] cursor-pointer flex-col justify-end overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-left transition-colors hover:border-zinc-600"
                    >
                      <img
                        src={getTemplateAssetUrl(cat.coverImageKey)}
                        alt={cat.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 h-full w-full object-cover opacity-70 transition-transform duration-300 group-hover:scale-105 group-hover:opacity-85"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                      <div className="relative">
                        <p className="text-xs font-semibold text-white">{cat.name}</p>
                        <p className="font-mono-num text-[11px] text-white/80">
                          {categoryCounts[cat.id]} template
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Editing Elements preview teaser */}
              <section className="flex flex-col gap-3.5 border-t border-zinc-800 pt-7">
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-zinc-100">Editing Elements</h2>
                    <p className="text-xs text-zinc-400">
                      7 kategori elemen kreatif yang terhubung langsung ke Video Editor.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("elements")}
                    className="cursor-pointer text-xs font-medium text-amber-400 hover:text-amber-300"
                  >
                    Buka semua elemen
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                  {EDITING_ELEMENT_CATEGORIES.map((elCat) => {
                    const Icon = ELEMENT_ICONS[elCat.id];
                    const count = EDITING_ELEMENTS_CATALOG.filter(
                      (i) => i.category === elCat.id,
                    ).length;
                    return (
                      <button
                        key={elCat.id}
                        type="button"
                        onClick={() => {
                          setActiveElementCategory(elCat.id);
                          setActiveTab("elements");
                        }}
                        className="flex cursor-pointer flex-col gap-2 rounded-xl border border-zinc-800 bg-zinc-900 p-3.5 text-left transition-colors hover:border-zinc-600 hover:bg-zinc-900"
                      >
                        <Icon className="h-5 w-5" style={{ color: elCat.accentColor }} />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-zinc-100">
                            {elCat.name}
                          </p>
                          <p className="font-mono-num text-[11px] text-zinc-500">{count} item</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* === FILTERED / ALL TEMPLATES GRID === */}
          {showingFilteredCatalog && (
            <section className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-zinc-400">
                  Menampilkan{" "}
                  <span className="font-mono-num font-semibold text-zinc-100">
                    {filteredTemplates.length}
                  </span>{" "}
                  template
                  {selectedCategoryMeta ? ` di ${selectedCategoryMeta.name}` : ""}
                </p>
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    data-testid="tpl-reset-filters"
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset Filter</span>
                  </button>
                )}
              </div>

              {filteredTemplates.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-zinc-800 bg-zinc-900 px-6 py-16 text-center">
                  <Search className="h-7 w-7 text-zinc-500" />
                  <div>
                    <p className="text-sm font-semibold text-zinc-100">
                      Tidak ada template yang cocok
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      Ubah kata kunci pencarian atau reset filter untuk melihat seluruh katalog.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-1 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-100 px-4 text-xs font-semibold text-zinc-950 hover:bg-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset Filter</span>
                  </button>
                </div>
              ) : (
                <div
                  data-testid="tpl-results-grid"
                  className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                >
                  {filteredTemplates.map((tpl) => (
                    <TemplateCard
                      key={tpl.id}
                      template={tpl}
                      onPreview={setPreviewTemplate}
                      onUse={handleUseTemplate}
                      onToggleFavorite={handleToggleFavorite}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* === EDITING ELEMENTS (7 CATEGORIES) === */}
          {activeTab === "elements" && (
            <section data-testid="editing-elements-section" className="flex flex-col gap-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-zinc-100">Editing Elements</h2>
                  <p className="text-xs text-zinc-400">
                    Katalog 7 kategori elemen dari transisi, efek, teks, filter warna, overlay partikel, keyframe, hingga audio.
                  </p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="search"
                    value={elementSearch}
                    onChange={(e) => setElementSearch(e.target.value)}
                    placeholder="Cari elemen editing..."
                    data-testid="el-search-input"
                    className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-900 pr-3 pl-9 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setActiveElementCategory("all")}
                  data-testid="el-cat-all"
                  className={`h-8 shrink-0 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-colors ${
                    activeElementCategory === "all"
                      ? "border-amber-500 bg-amber-500 font-semibold text-zinc-950"
                      : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  Semua ({EDITING_ELEMENTS_CATALOG.length})
                </button>
                {EDITING_ELEMENT_CATEGORIES.map((cat) => {
                  const active = activeElementCategory === cat.id;
                  const count = EDITING_ELEMENTS_CATALOG.filter(
                    (i) => i.category === cat.id,
                  ).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveElementCategory(cat.id)}
                      data-testid={`el-cat-${cat.id}`}
                      className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                        active
                          ? "border-amber-500 bg-amber-500 font-semibold text-zinc-950"
                          : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-100"
                      }`}
                    >
                      <span>{cat.name}</span>
                      <span className="font-mono-num text-[10px] opacity-70">{count}</span>
                    </button>
                  );
                })}
              </div>

              {filteredElements.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900 px-6 py-12 text-center text-xs text-zinc-400">
                  Tidak ada elemen yang cocok dengan kata kunci &ldquo;{elementSearch}&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {filteredElements.map((el) => {
                    const catMeta = EDITING_ELEMENT_CATEGORIES.find(
                      (c) => c.id === el.category,
                    );
                    const Icon = ELEMENT_ICONS[el.category];
                    return (
                      <article
                        key={el.id}
                        className="flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900"
                      >
                        <div
                          className="relative flex h-24 items-center justify-center px-4"
                          style={{
                            background: `linear-gradient(135deg, ${el.previewGradient[0]}, ${el.previewGradient[1]})`,
                          }}
                        >
                          <Icon
                            className="h-7 w-7 opacity-90"
                            style={{ color: el.accentColor }}
                          />
                          {el.badge && (
                            <span className="absolute right-2.5 bottom-2 rounded bg-black/75 px-1.5 py-0.5 font-mono-num text-[10px] text-white">
                              {el.badge}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-1 flex-col gap-1 p-3">
                          <h3 className="truncate text-sm font-semibold text-zinc-100">
                            {el.name}
                          </h3>
                          <p className="text-[11px] text-zinc-400">
                            {catMeta?.name ?? el.category}
                            <span className="mx-1.5 text-zinc-600">·</span>
                            {el.subcategory}
                          </p>
                          <p className="mt-1 line-clamp-2 text-xs text-zinc-400">
                            {el.shortInfo}
                          </p>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* === FAVORITES === */}
          {activeTab === "favorites" && (
            <section data-testid="favorites-section" className="flex flex-col gap-4">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 sm:max-w-md">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="search"
                    value={favSearch}
                    onChange={(e) => setFavSearch(e.target.value)}
                    placeholder="Cari di Favorit..."
                    data-testid="fav-search-input"
                    className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-900 pr-3 pl-9 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <select
                  value={favSort}
                  onChange={(e) => setFavSort(e.target.value as TemplateSortMode)}
                  aria-label="Urutkan Favorit"
                  data-testid="fav-sort-select"
                  className="h-9 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs text-zinc-200 focus:border-amber-500 focus:outline-none"
                >
                  <option value="newest">Terbaru</option>
                  <option value="popular">Populer</option>
                  <option value="alphabetical">Alfabetis</option>
                  <option value="duration">Durasi</option>
                </select>
              </div>

              {favoriteTemplates.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-zinc-800 bg-zinc-900 px-6 py-16 text-center">
                  <Heart className="h-7 w-7 text-zinc-500" />
                  <div>
                    <p className="text-sm font-semibold text-zinc-100">
                      {favSearch ? "Tidak ada favorit yang cocok" : "Belum ada template favorit"}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      Klik ikon hati pada kartu template untuk menyimpannya di sini secara lokal.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFavSearch("");
                      setActiveTab("discover");
                    }}
                    className="mt-1 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-100 px-4 text-xs font-semibold text-zinc-950 hover:bg-white"
                  >
                    <span>Jelajahi Template</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {favoriteTemplates.map((tpl) => (
                    <TemplateCard
                      key={tpl.id}
                      template={tpl}
                      onPreview={setPreviewTemplate}
                      onUse={handleUseTemplate}
                      onToggleFavorite={handleToggleFavorite}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* === MY TEMPLATES === */}
          {activeTab === "my-templates" && (
            <section data-testid="my-templates-section" className="flex flex-col gap-4">
              <input
                ref={importPkgInputRef}
                type="file"
                accept=".json,.tytemplate.json,application/json"
                className="hidden"
                data-testid="my-tpl-import-input"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void handleImportTemplatePackageFile(f);
                }}
              />

              <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="search"
                      value={mySearch}
                      onChange={(e) => setMySearch(e.target.value)}
                      placeholder="Cari di My Templates..."
                      data-testid="my-tpl-search"
                      className="h-9 w-full rounded-lg border border-zinc-800 bg-zinc-900 pr-3 pl-9 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                  <select
                    value={myCategory}
                    onChange={(e) => setMyCategory(e.target.value as TemplateCategoryId | "all")}
                    aria-label="Filter kategori My Templates"
                    className="h-9 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs text-zinc-200 focus:border-amber-500 focus:outline-none"
                  >
                    <option value="all">Semua Kategori</option>
                    {TEMPLATE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shortName}
                      </option>
                    ))}
                  </select>
                  <select
                    value={mySort}
                    onChange={(e) => setMySort(e.target.value as TemplateSortMode)}
                    aria-label="Urutkan My Templates"
                    className="h-9 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs text-zinc-200 focus:border-amber-500 focus:outline-none"
                  >
                    <option value="newest">Terbaru</option>
                    <option value="alphabetical">Alfabetis</option>
                    <option value="duration">Durasi</option>
                    <option value="most_used">Paling Dipakai</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => importPkgInputRef.current?.click()}
                    data-testid="my-tpl-import-btn"
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                  >
                    <Upload className="h-3.5 w-3.5 text-sky-400" />
                    <span>Import Paket</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWizardEditingItem(null);
                      setWizardEditingRecord(null);
                      setWizardOpen(true);
                    }}
                    data-testid="my-tpl-new-btn"
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Create Template</span>
                  </button>
                </div>
              </div>

              {/* Storage Usage & Backup Bar */}
              <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-zinc-300">
                    <HardDrive className="h-3.5 w-3.5 text-sky-400" />
                    <span>
                      Penyimpanan Template:{" "}
                      <strong className="font-mono-num text-zinc-100">
                        {(storageReport.totalBytes / 1024).toFixed(1)} KB
                      </strong>{" "}
                      ({storageReport.usagePercent}%) · {storageReport.templateCount} konfigurasi ·{" "}
                      {storageReport.versionSnapshotCount} snapshot versi
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowStorageOpt((v) => !v)}
                      data-testid="my-tpl-storage-opt-btn"
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[10px] font-semibold text-zinc-200 hover:bg-zinc-700"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      <span>{showStorageOpt ? "Tutup Optimasi" : "Optimasi"}</span>
                    </button>
                    {storageReport.hasBackup && (
                      <button
                        type="button"
                        onClick={handleRecoverBackup}
                        data-testid="my-tpl-recover-btn"
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-[10px] font-semibold text-zinc-200 hover:bg-zinc-700"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Pulihkan Backup</span>
                      </button>
                    )}
                  </div>
                </div>

                {showStorageOpt && (
                  <div
                    data-testid="my-tpl-storage-opt-panel"
                    className="space-y-2 border-t border-zinc-800 pt-2.5"
                  >
                    <div className="grid grid-cols-2 gap-2 text-[10px] sm:grid-cols-4">
                      <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2">
                        <div className="text-zinc-400">Library</div>
                        <div className="font-mono-num font-bold text-zinc-100">
                          {(storageReport.libraryBytes / 1024).toFixed(1)} KB
                        </div>
                      </div>
                      <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2">
                        <div className="text-zinc-400">Konfigurasi</div>
                        <div className="font-mono-num font-bold text-zinc-100">
                          {(storageReport.creatorConfigBytes / 1024).toFixed(1)} KB
                        </div>
                      </div>
                      <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2">
                        <div className="text-zinc-400">Cadangan</div>
                        <div className="font-mono-num font-bold text-zinc-100">
                          {(storageReport.backupBytes / 1024).toFixed(1)} KB
                        </div>
                      </div>
                      <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2">
                        <div className="text-zinc-400">Grup Duplikat</div>
                        <div className="font-mono-num font-bold text-zinc-100">
                          {storageOpt.duplicateTemplateGroups.length}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-400">
                      <span>
                        {storageOpt.prunableSnapshotCount > 0
                          ? `${storageOpt.prunableSnapshotCount} snapshot versi lama dapat dirapikan (~${(storageOpt.estimatedReclaimableBytes / 1024).toFixed(1)} KB). File sumber tidak dihapus.`
                          : "Penyimpanan optimal — tidak ada snapshot versi lama berlebih."}
                      </span>
                      <button
                        type="button"
                        disabled={storageOpt.prunableSnapshotCount === 0}
                        data-testid="my-tpl-prune-btn"
                        onClick={() => {
                          const res = pruneCreatorVersionHistory(2);
                          setStorageTick((t) => t + 1);
                          onNotify?.(
                            res.prunedCount > 0
                              ? `${res.prunedCount} snapshot versi lama dirapikan (~${(res.freedBytes / 1024).toFixed(1)} KB dihemat).`
                              : "Tidak ada snapshot lama yang perlu dirapikan.",
                            "success",
                          );
                        }}
                        className="rounded border border-sky-500/40 bg-sky-600/20 px-2.5 py-1 font-semibold text-sky-300 hover:bg-sky-600/30 disabled:cursor-not-allowed disabled:border-zinc-700 disabled:bg-zinc-800/80 disabled:text-zinc-400 disabled:opacity-80"
                      >
                        Rapikan Snapshot Lama
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {myTemplates.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-zinc-800 bg-zinc-900 px-6 py-16 text-center">
                  <Bookmark className="h-7 w-7 text-zinc-500" />
                  <div>
                    <p className="text-sm font-semibold text-zinc-100">
                      {mySearch ? "Tidak ada template milik Anda yang cocok" : "Belum ada template buatan sendiri"}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      Gunakan Template Creator Wizard untuk membuat template dari proyek atau memodifikasi template bawaan.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setWizardEditingItem(null);
                      setWizardEditingRecord(null);
                      setWizardOpen(true);
                    }}
                    className="mt-1 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-amber-500 px-4 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                  >
                    <FolderPlus className="h-4 w-4" />
                    <span>Buat Template Pertama</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {myTemplates.map((tpl) => (
                    <TemplateCard
                      key={tpl.id}
                      template={tpl}
                      onPreview={setPreviewTemplate}
                      onUse={handleUseTemplate}
                      onToggleFavorite={handleToggleFavorite}
                      showManageActions
                      onEdit={handleOpenWizardEdit}
                      onRename={(item) => {
                        setRenameTarget(item);
                        setRenameDraft(item.name);
                      }}
                      onVersions={handleOpenVersions}
                      onExport={handleExportTemplatePackage}
                      onDuplicate={handleDuplicateUserTemplate}
                      onDelete={handleDeleteUserTemplate}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Preview Modal */}
      <TemplatePreviewModal
        template={syncedPreviewTemplate}
        onClose={() => setPreviewTemplate(null)}
        onUse={handleUseTemplate}
        onToggleFavorite={handleToggleFavorite}
      />

      {/* Legacy quick draft modal (kept intact) */}
      <MyTemplateModal
        isOpen={myModalOpen}
        editingTemplate={editingMyTemplate}
        onClose={() => {
          setMyModalOpen(false);
          setEditingMyTemplate(null);
        }}
        onSubmit={handleSaveUserTemplate}
      />

      {/* FASE 3 — TEMPLATE CREATOR WIZARD */}
      {wizardOpen && (
        <CreateTemplateWizardModal
          editingLibraryItem={wizardEditingItem}
          editingRecord={wizardEditingRecord}
          onClose={() => {
            setWizardOpen(false);
            setWizardEditingItem(null);
            setWizardEditingRecord(null);
          }}
          onSaved={(item) => {
            const exists = persisted.userTemplates.some((t) => t.id === item.id);
            const nextUser = exists
              ? persisted.userTemplates.map((t) => (t.id === item.id ? item : t))
              : [item, ...persisted.userTemplates];
            persistNext({ ...persisted, userTemplates: nextUser });
            setWizardOpen(false);
            setWizardEditingItem(null);
            setWizardEditingRecord(null);
            setActiveTab("my-templates");
          }}
          onNotify={onNotify}
        />
      )}

      {/* FASE 3 — VERSION HISTORY MODAL */}
      {versionModalTarget && (
        <TemplateVersionModal
          template={versionModalTarget.template}
          record={versionModalTarget.record}
          onClose={() => setVersionModalTarget(null)}
          onRestoreVersion={(targetVersion) => {
            const restored = restoreTemplateVersion(versionModalTarget.record, targetVersion);
            if (!restored) return;
            saveCreatorTemplateRecord(restored);
            const restoredRatios = Array.from(
              new Set(restored.config.supportedAspectRatios.map(mapEditorAspectToLibraryAspect)),
            );
            const updatedTemplate: LibraryTemplate = {
              ...versionModalTarget.template,
              name: restored.config.name || versionModalTarget.template.name,
              description: restored.config.description || versionModalTarget.template.description,
              duration: restored.config.defaultDurationSec,
              aspectRatios:
                restoredRatios.length > 0 ? restoredRatios : versionModalTarget.template.aspectRatios,
              requiredMedia: restored.config.requiredMedia.length,
              version: restored.version,
              updatedAt: restored.updatedAt,
              thumbnail: restored.thumbnail ?? versionModalTarget.template.thumbnail,
              hasCreatorConfig: true,
            };
            const nextUser = persisted.userTemplates.map((t) =>
              t.id === versionModalTarget.template.id ? updatedTemplate : t,
            );
            persistNext({ ...persisted, userTemplates: nextUser });
            setVersionModalTarget({ template: updatedTemplate, record: restored });
            onNotify?.(`Dipulihkan ke v${targetVersion} sebagai v${restored.version}.`, "success");
          }}
          onDuplicateVersion={(targetVersion) => {
            const dup = duplicateVersionAsNewTemplate(
              versionModalTarget.record,
              versionModalTarget.template,
              targetVersion,
            );
            saveCreatorTemplateRecord(dup.record);
            persistNext({ ...persisted, userTemplates: [dup.libraryItem, ...persisted.userTemplates] });
            setVersionModalTarget(null);
            onNotify?.(`Versi v${targetVersion} diduplikasi menjadi "${dup.libraryItem.name}".`, "success");
          }}
        />
      )}

      {/* FASE 3 — QUICK RENAME MODAL */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ganti Nama Template"
        >
          <div className="w-full max-w-sm space-y-3 rounded-xl border border-zinc-700 bg-zinc-900 p-4 shadow-2xl">
            <h3 className="text-sm font-bold text-zinc-100">Ganti Nama Template</h3>
            <input
              type="text"
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              autoFocus
              data-testid="rename-tpl-input"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmRename}
                data-testid="rename-tpl-save-btn"
                className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
