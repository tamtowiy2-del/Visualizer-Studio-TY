import type {
  LibraryTemplate,
  TemplateLibraryPersistedState,
} from "../types/templateLibrary.ts";

export const TEMPLATE_LIBRARY_STORAGE_KEY = "ty-template-library-v1";

export function createEmptyPersistedState(): TemplateLibraryPersistedState {
  return {
    version: 1,
    favoriteIds: [],
    usageCounts: {},
    userTemplates: [],
  };
}

function isValidPersistedTemplate(value: unknown): value is LibraryTemplate {
  if (!value || typeof value !== "object") return false;
  const t = value as Partial<LibraryTemplate>;
  return (
    typeof t.id === "string" &&
    typeof t.name === "string" &&
    typeof t.category === "string" &&
    typeof t.duration === "number" &&
    Array.isArray(t.aspectRatios) &&
    Array.isArray(t.tags)
  );
}

export function loadTemplateLibraryState(): {
  state: TemplateLibraryPersistedState;
  error: string | null;
} {
  if (typeof window === "undefined" || !window.localStorage) {
    return { state: createEmptyPersistedState(), error: null };
  }
  try {
    const raw = window.localStorage.getItem(TEMPLATE_LIBRARY_STORAGE_KEY);
    if (!raw) {
      return { state: createEmptyPersistedState(), error: null };
    }
    const parsed = JSON.parse(raw) as Partial<TemplateLibraryPersistedState>;
    const favoriteIds = Array.isArray(parsed.favoriteIds)
      ? parsed.favoriteIds.filter((id): id is string => typeof id === "string")
      : [];
    const usageCounts: Record<string, number> = {};
    if (parsed.usageCounts && typeof parsed.usageCounts === "object") {
      for (const [k, v] of Object.entries(parsed.usageCounts)) {
        if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
          usageCounts[k] = v;
        }
      }
    }
    const userTemplates = Array.isArray(parsed.userTemplates)
      ? parsed.userTemplates.filter(isValidPersistedTemplate)
      : [];
    return {
      state: {
        version: 1,
        favoriteIds: Array.from(new Set(favoriteIds)),
        usageCounts,
        userTemplates,
      },
      error: null,
    };
  } catch {
    return {
      state: createEmptyPersistedState(),
      error: "Data Template Library lokal tidak dapat dibaca. State kosong digunakan sementara.",
    };
  }
}

export function saveTemplateLibraryState(
  state: TemplateLibraryPersistedState,
): { ok: boolean; error: string | null } {
  if (typeof window === "undefined" || !window.localStorage) {
    return { ok: true, error: null };
  }
  try {
    window.localStorage.setItem(TEMPLATE_LIBRARY_STORAGE_KEY, JSON.stringify(state));
    return { ok: true, error: null };
  } catch {
    return {
      ok: false,
      error: "Gagal menyimpan perubahan Template Library ke penyimpanan lokal browser.",
    };
  }
}
