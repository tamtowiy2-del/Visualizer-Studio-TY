export const BRAND_NAME = "TY MUSIC STUDIO";
export const BRAND_SHORT_NAME = "TY Music";
export const BRAND_TAGLINE = "Create Music. Tell Stories. Inspire Emotions.";

export type StudioRouteId =
  | "dashboard"
  | "visualizer"
  | "video-editor"
  | "emotional"
  | "ai-generator"
  | "content-package"
  | "projects"
  | "templates"
  | "media-library"
  | "settings"
  | "help";

export type WorkspaceRouteId =
  | "visualizer"
  | "video-editor"
  | "emotional"
  | "ai-generator"
  | "content-package";

export interface RouteMeta {
  id: StudioRouteId;
  label: string;
  shortLabel: string;
  hash: string;
  section: "main" | "workspace" | "library";
  description: string;
  phase: 1 | 2;
}

export const STUDIO_ROUTES: Record<StudioRouteId, RouteMeta> = {
  dashboard: {
    id: "dashboard",
    label: "Dashboard",
    shortLabel: "Dashboard",
    hash: "#/dashboard",
    section: "main",
    description: "Pusat navigasi seluruh workspace, proyek aktif, dan ringkasan aset studio.",
    phase: 1,
  },
  visualizer: {
    id: "visualizer",
    label: "Music Visualizer",
    shortLabel: "Visualizer",
    hash: "#/visualizer",
    section: "workspace",
    description:
      "Studio visualisasi audio, spektrum reaktif, lirik karaoke, trim audio, dan ekspor MP4 hingga 4K.",
    phase: 1,
  },
  "video-editor": {
    id: "video-editor",
    label: "Video Editor Mode",
    shortLabel: "Video Editor",
    hash: "#/video-editor",
    section: "workspace",
    description:
      "Editor video multi-track profesional dengan media library, transform, efek, transisi, dan timeline presisi frame.",
    phase: 1,
  },
  emotional: {
    id: "emotional",
    label: "Emotional Content Creator",
    shortLabel: "Emotional",
    hash: "#/emotional",
    section: "workspace",
    description:
      "Rancang narasi emosional, kutipan lirik, dan komposisi cerita musik untuk konten pendek.",
    phase: 2,
  },
  "ai-generator": {
    id: "ai-generator",
    label: "AI Content Generator",
    shortLabel: "AI Studio",
    hash: "#/ai-generator",
    section: "workspace",
    description:
      "Susun judul, deskripsi, caption, hook cerita, dan ide visual berbasis tema lagu secara otomatis.",
    phase: 2,
  },
  "content-package": {
    id: "content-package",
    label: "Content Package Manager",
    shortLabel: "Packages",
    hash: "#/content-package",
    section: "workspace",
    description:
      "Kelola paket rilis lintas format: video multi-rasio, audio master, cover art, lirik, dan promosi.",
    phase: 1,
  },
  projects: {
    id: "projects",
    label: "My Projects",
    shortLabel: "Projects",
    hash: "#/projects",
    section: "library",
    description: "Kelola proyek lokal browser, proyek sinkronisasi Cloud Firebase, dan file .JSON.",
    phase: 1,
  },
  templates: {
    id: "templates",
    label: "Template Library",
    shortLabel: "Templates",
    hash: "#/templates",
    section: "library",
    description: "Jelajahi katalog template video, 10 kategori utama, 7 kategori elemen editing, favorit, dan template saya.",
    phase: 1,
  },
  "media-library": {
    id: "media-library",
    label: "Media Library",
    shortLabel: "Media",
    hash: "#/media-library",
    section: "library",
    description: "Tinjau seluruh aset proyek aktif: audio, video, gambar latar, logo, lirik, dan hasil render.",
    phase: 1,
  },
  settings: {
    id: "settings",
    label: "Settings",
    shortLabel: "Settings",
    hash: "#/settings",
    section: "library",
    description: "Tema, warna aksen, sinkronisasi cloud, suara opening, fullscreen, dan penyimpanan lokal.",
    phase: 1,
  },
  help: {
    id: "help",
    label: "Help",
    shortLabel: "Help",
    hash: "#/help",
    section: "library",
    description: "Panduan lengkap penggunaan TY MUSIC STUDIO, alur kerja, dan pintasan keyboard.",
    phase: 1,
  },
};

export const WORKSPACE_ORDER: WorkspaceRouteId[] = [
  "visualizer",
  "video-editor",
  "emotional",
  "ai-generator",
  "content-package",
];

export const LIBRARY_MENU_ORDER: StudioRouteId[] = [
  "projects",
  "templates",
  "media-library",
  "settings",
  "help",
];

const VALID_ROUTE_SET = new Set<string>(Object.keys(STUDIO_ROUTES));

export function isStudioRouteId(value: string): value is StudioRouteId {
  return VALID_ROUTE_SET.has(value);
}

export function isWorkspaceRoute(route: StudioRouteId): route is WorkspaceRouteId {
  return (WORKSPACE_ORDER as string[]).includes(route);
}

export function parseRouteFromHash(hash: string): StudioRouteId {
  const cleaned = hash.replace(/^#\/?/, "").split("?")[0].trim().toLowerCase();
  if (!cleaned || cleaned === "home") return "dashboard";
  if (cleaned === "package" || cleaned === "packages" || cleaned === "content-package-manager") {
    return "content-package";
  }
  if (cleaned === "editor" || cleaned === "videoeditor") return "video-editor";
  if (cleaned === "ai" || cleaned === "ai-content") return "ai-generator";
  if (cleaned === "emotional-content") return "emotional";
  if (cleaned === "media") return "media-library";
  if (cleaned === "template" || cleaned === "template-library") return "templates";
  if (cleaned === "guide") return "help";
  if (isStudioRouteId(cleaned)) return cleaned;
  return "dashboard";
}

export function routeToHash(route: StudioRouteId): string {
  return STUDIO_ROUTES[route].hash;
}

export function buildDocumentTitle(route: StudioRouteId): string {
  if (route === "dashboard") return BRAND_NAME;
  return `${STUDIO_ROUTES[route].label} — ${BRAND_NAME}`;
}
