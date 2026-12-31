import type {
  EditingElementCategoryId,
  EditingElementItem,
  LibraryTemplate,
  TemplateAspectRatio,
  TemplateCategoryId,
  TemplateFilterState,
  TemplateLibraryPersistedState,
  TemplateSortMode,
} from "../types/templateLibrary.ts";
import { getCategoryMeta, TEMPLATE_CATEGORIES } from "./templateLibraryCatalog.ts";

export function createDefaultFilterState(): TemplateFilterState {
  return {
    searchQuery: "",
    category: "all",
    subcategory: "all",
    aspectRatio: "all",
    duration: "all",
    mediaCount: "all",
    templateType: "all",
    favoritesOnly: false,
    sortBy: "popular",
  };
}

export function formatTemplateDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe < 60) return `${safe}d`;
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return s === 0 ? `${m}m` : `${m}m ${s}d`;
}

export function mergeCatalogWithPersisted(
  catalog: LibraryTemplate[],
  persisted: TemplateLibraryPersistedState,
): LibraryTemplate[] {
  const favSet = new Set(persisted.favoriteIds);
  const applyFlags = (tpl: LibraryTemplate): LibraryTemplate => ({
    ...tpl,
    isFavorite: favSet.has(tpl.id),
    usageCount: persisted.usageCounts[tpl.id] ?? tpl.usageCount,
  });
  return [
    ...persisted.userTemplates.map((t) => ({
      ...applyFlags(t),
      isUserCreated: true,
    })),
    ...catalog.map(applyFlags),
  ];
}

export function matchesDurationFilter(
  durationSec: number,
  filter: TemplateFilterState["duration"],
): boolean {
  if (filter === "all") return true;
  if (filter === "short") return durationSec <= 10;
  if (filter === "medium") return durationSec > 10 && durationSec <= 20;
  return durationSec > 20;
}

export function matchesMediaCountFilter(
  requiredMedia: number,
  filter: TemplateFilterState["mediaCount"],
): boolean {
  if (filter === "all") return true;
  if (filter === "none") return requiredMedia === 0;
  if (filter === "few") return requiredMedia >= 1 && requiredMedia <= 3;
  return requiredMedia >= 4;
}

export function sortTemplates(
  templates: LibraryTemplate[],
  sortBy: TemplateSortMode,
): LibraryTemplate[] {
  const copy = [...templates];
  switch (sortBy) {
    case "alphabetical":
      return copy.sort((a, b) => a.name.localeCompare(b.name, "id"));
    case "duration":
      return copy.sort((a, b) => a.duration - b.duration || a.name.localeCompare(b.name, "id"));
    case "newest":
      return copy.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    case "most_used":
      return copy.sort((a, b) => b.usageCount - a.usageCount || a.name.localeCompare(b.name, "id"));
    case "popular":
    default:
      return copy.sort((a, b) => {
        const scoreA = (a.basePopularityScore ?? 60) + Math.min(20, a.usageCount / 120);
        const scoreB = (b.basePopularityScore ?? 60) + Math.min(20, b.usageCount / 120);
        return scoreB - scoreA || b.usageCount - a.usageCount;
      });
  }
}

export function filterAndSortTemplates(
  templates: LibraryTemplate[],
  filters: TemplateFilterState,
): LibraryTemplate[] {
  const query = filters.searchQuery.trim().toLowerCase();
  const filtered = templates.filter((tpl) => {
    if (filters.category !== "all" && tpl.category !== filters.category) return false;
    if (filters.subcategory !== "all" && tpl.subcategory !== filters.subcategory) return false;
    if (filters.aspectRatio !== "all" && !tpl.aspectRatios.includes(filters.aspectRatio)) {
      return false;
    }
    if (!matchesDurationFilter(tpl.duration, filters.duration)) return false;
    if (!matchesMediaCountFilter(tpl.requiredMedia, filters.mediaCount)) return false;
    if (filters.templateType !== "all" && tpl.templateType !== filters.templateType) return false;
    if (filters.favoritesOnly && !tpl.isFavorite) return false;

    if (query) {
      const catMeta = getCategoryMeta(tpl.category);
      const haystack = [
        tpl.name,
        tpl.description,
        tpl.subcategory,
        catMeta.name,
        catMeta.shortName,
        ...tpl.tags,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  return sortTemplates(filtered, filters.sortBy);
}

export function filterEditingElements(
  elements: EditingElementItem[],
  category: EditingElementCategoryId | "all",
  searchQuery: string,
): EditingElementItem[] {
  const q = searchQuery.trim().toLowerCase();
  return elements.filter((el) => {
    if (category !== "all" && el.category !== category) return false;
    if (!q) return true;
    const hay = `${el.name} ${el.subcategory} ${el.shortInfo} ${el.badge ?? ""}`.toLowerCase();
    return hay.includes(q);
  });
}

export function selectFeaturedTemplates(templates: LibraryTemplate[]): LibraryTemplate[] {
  return templates.filter((t) => t.featured && !t.isUserCreated).slice(0, 4);
}

export function selectTrendingTemplates(templates: LibraryTemplate[]): LibraryTemplate[] {
  return sortTemplates(
    templates.filter((t) => t.trending && !t.isUserCreated),
    "most_used",
  ).slice(0, 6);
}

export function selectRecentlyAddedTemplates(templates: LibraryTemplate[]): LibraryTemplate[] {
  return sortTemplates(
    templates.filter((t) => !t.isUserCreated),
    "newest",
  ).slice(0, 6);
}

export function selectPopularTemplates(templates: LibraryTemplate[]): LibraryTemplate[] {
  return sortTemplates(
    templates.filter((t) => !t.isUserCreated),
    "popular",
  ).slice(0, 6);
}

export function toggleFavoriteId(favoriteIds: string[], templateId: string): string[] {
  if (favoriteIds.includes(templateId)) {
    return favoriteIds.filter((id) => id !== templateId);
  }
  return [...favoriteIds, templateId];
}

export function incrementUsageCount(
  usageCounts: Record<string, number>,
  template: LibraryTemplate,
): Record<string, number> {
  const current = usageCounts[template.id] ?? template.usageCount;
  return {
    ...usageCounts,
    [template.id]: current + 1,
  };
}

export interface UserTemplateDraftInput {
  name: string;
  category: TemplateCategoryId;
  subcategory: string;
  description: string;
  tags: string[];
  duration: number;
  aspectRatios: TemplateAspectRatio[];
  requiredMedia: number;
  templateType: LibraryTemplate["templateType"];
  thumbnail?: string;
  editorTemplateId?: string;
}

export function createUserTemplateRecord(
  input: UserTemplateDraftInput,
  nowIso = new Date().toISOString(),
  id = `user_tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
): LibraryTemplate {
  const catMeta = getCategoryMeta(input.category);
  return {
    id,
    name: input.name.trim() || "Draf Template Baru",
    category: input.category,
    subcategory: input.subcategory.trim() || catMeta.subcategories[0] || "Umum",
    description:
      input.description.trim() || "Draf template kustom milik pengguna yang siap digunakan di Video Editor.",
    thumbnail: input.thumbnail ?? "",
    previewAsset: null,
    tags: input.tags.map((t) => t.trim().toLowerCase()).filter(Boolean),
    duration: Math.max(1, Math.min(600, Math.round(input.duration) || 10)),
    aspectRatios: input.aspectRatios.length > 0 ? input.aspectRatios : ["16:9"],
    requiredMedia: Math.max(0, Math.min(50, Math.round(input.requiredMedia) || 0)),
    templateType: input.templateType,
    version: "1.0.0",
    createdAt: nowIso,
    updatedAt: nowIso,
    isFavorite: false,
    usageCount: 0,
    editorTemplateId: input.editorTemplateId,
    accentColor: catMeta.accentColor,
    previewGradient: ["#18181b", "#27272a"],
    isUserCreated: true,
  };
}

export function updateUserTemplateRecord(
  templates: LibraryTemplate[],
  id: string,
  patch: Partial<UserTemplateDraftInput>,
  nowIso = new Date().toISOString(),
): LibraryTemplate[] {
  return templates.map((t) => {
    if (t.id !== id) return t;
    const category = patch.category ?? t.category;
    const catMeta = getCategoryMeta(category);
    return {
      ...t,
      name: patch.name !== undefined ? patch.name.trim() || t.name : t.name,
      category,
      subcategory:
        patch.subcategory !== undefined
          ? patch.subcategory.trim() || catMeta.subcategories[0] || t.subcategory
          : t.subcategory,
      description: patch.description !== undefined ? patch.description.trim() : t.description,
      tags:
        patch.tags !== undefined
          ? patch.tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean)
          : t.tags,
      duration:
        patch.duration !== undefined
          ? Math.max(1, Math.min(600, Math.round(patch.duration) || t.duration))
          : t.duration,
      aspectRatios:
        patch.aspectRatios && patch.aspectRatios.length > 0
          ? patch.aspectRatios
          : t.aspectRatios,
      requiredMedia:
        patch.requiredMedia !== undefined
          ? Math.max(0, Math.min(50, Math.round(patch.requiredMedia) || 0))
          : t.requiredMedia,
      templateType: patch.templateType ?? t.templateType,
      accentColor: catMeta.accentColor,
      updatedAt: nowIso,
    };
  });
}

export function duplicateUserTemplateRecord(
  source: LibraryTemplate,
  nowIso = new Date().toISOString(),
  id = `user_tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
): LibraryTemplate {
  return {
    ...source,
    id,
    name: `${source.name} (Salinan)`,
    createdAt: nowIso,
    updatedAt: nowIso,
    isFavorite: false,
    usageCount: 0,
    featured: false,
    trending: false,
    isUserCreated: true,
  };
}

export function deleteUserTemplateRecord(
  templates: LibraryTemplate[],
  id: string,
): LibraryTemplate[] {
  return templates.filter((t) => t.id !== id);
}

export function countTemplatesByCategory(
  templates: LibraryTemplate[],
): Record<TemplateCategoryId, number> {
  const counts = {} as Record<TemplateCategoryId, number>;
  for (const cat of TEMPLATE_CATEGORIES) {
    counts[cat.id] = 0;
  }
  for (const tpl of templates) {
    counts[tpl.category] = (counts[tpl.category] ?? 0) + 1;
  }
  return counts;
}
