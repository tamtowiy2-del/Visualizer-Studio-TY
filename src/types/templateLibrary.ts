export type TemplateCategoryId =
  | "trending_viral"
  | "cinematic"
  | "romantic_aesthetic"
  | "music_lyrics"
  | "business_product"
  | "social_content"
  | "event_celebration"
  | "gaming"
  | "travel_lifestyle"
  | "intro_typography";

export type EditingElementCategoryId =
  | "transitions"
  | "effects"
  | "text_typography"
  | "filters_color"
  | "overlays"
  | "keyframe_motion"
  | "audio_music";

export type TemplateType =
  | "video"
  | "lyric"
  | "promo"
  | "intro"
  | "slideshow"
  | "social";

export type TemplateAspectRatio = "16:9" | "9:16" | "1:1" | "4:5";

export type TemplateDurationFilter = "all" | "short" | "medium" | "long";

export type TemplateMediaCountFilter = "all" | "none" | "few" | "many";

export type TemplateSortMode =
  | "popular"
  | "newest"
  | "most_used"
  | "alphabetical"
  | "duration";

export type TemplateLibraryTab =
  | "discover"
  | "all"
  | "elements"
  | "favorites"
  | "my-templates";

export interface TemplateCategoryMeta {
  id: TemplateCategoryId;
  name: string;
  shortName: string;
  description: string;
  subcategories: string[];
  accentColor: string;
  coverImageKey: string;
}

export interface EditingElementCategoryMeta {
  id: EditingElementCategoryId;
  name: string;
  description: string;
  accentColor: string;
}

export interface TemplateCollection {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  coverImageKey: string;
  templateIds: string[];
  accentColor: string;
}

export interface LibraryTemplateAssetMeta {
  id: string;
  label: string;
  role: "background" | "audio" | "visual";
  url: string;
  mimeType: string;
}

/**
 * Standardized catalog record separating template metadata/config
 * from reusable asset references and user-persisted flags.
 */
export interface LibraryTemplate {
  id: string;
  name: string;
  category: TemplateCategoryId;
  subcategory: string;
  description: string;
  thumbnail: string;
  previewAsset: string | null;
  tags: string[];
  duration: number;
  aspectRatios: TemplateAspectRatio[];
  requiredMedia: number;
  templateType: TemplateType;
  version: string;
  createdAt: string;
  updatedAt: string;
  isFavorite: boolean;
  usageCount: number;
  /** Optional link to an executable VideoTemplatePreset inside videoEditorTemplates.ts */
  editorTemplateId?: string;
  /** Static curation flags for dashboard sections */
  featured?: boolean;
  trending?: boolean;
  basePopularityScore?: number;
  accentColor?: string;
  previewGradient?: [string, string];
  isUserCreated?: boolean;
  hasAudioCue?: boolean;
  hasCreatorConfig?: boolean;
  previewDurationSec?: number;
}

export interface EditingElementItem {
  id: string;
  name: string;
  category: EditingElementCategoryId;
  subcategory: string;
  shortInfo: string;
  badge?: string;
  accentColor: string;
  previewGradient: [string, string];
  sourceKey?: string;
}

export interface TemplateFilterState {
  searchQuery: string;
  category: TemplateCategoryId | "all";
  subcategory: string | "all";
  aspectRatio: TemplateAspectRatio | "all";
  duration: TemplateDurationFilter;
  mediaCount: TemplateMediaCountFilter;
  templateType: TemplateType | "all";
  favoritesOnly: boolean;
  sortBy: TemplateSortMode;
}

export interface TemplateLibraryPersistedState {
  version: number;
  favoriteIds: string[];
  usageCounts: Record<string, number>;
  userTemplates: LibraryTemplate[];
}

export interface PendingEditorTemplateHandoff {
  libraryTemplateId: string;
  name: string;
  category: TemplateCategoryId;
  editorTemplateId?: string;
  aspectRatio: TemplateAspectRatio;
  duration: number;
}
