import { useEffect, useState, type ReactNode } from "react";
import {
  AudioLines,
  Clapperboard,
  FolderArchive,
  FolderOpen,
  Heart,
  HelpCircle,
  LayoutGrid,
  LayoutTemplate,
  Maximize2,
  Menu,
  Package,
  Settings,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { DEFAULT_LOGO_URL } from "../../constants/presets";
import type { ThemeAccentId, ThemeMode } from "../../types/studio";
import type { IntegratedProjectManifest } from "../../utils/studioProjectFoundation";
import {
  BRAND_NAME,
  LIBRARY_MENU_ORDER,
  STUDIO_ROUTES,
  WORKSPACE_ORDER,
  type StudioRouteId,
} from "../../utils/studioRoutes";
import { PWAInstallButton } from "../PWAInstallButton";
import { ThemePopover } from "../ThemePopover";

interface StudioShellProps {
  activeRoute: StudioRouteId;
  onNavigate: (route: StudioRouteId) => void;
  manifest: IntegratedProjectManifest;
  themeMode: ThemeMode;
  themeAccent: ThemeAccentId;
  onThemeModeChange: (mode: ThemeMode) => void;
  onThemeAccentChange: (accent: ThemeAccentId) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  openingSoundEnabled: boolean;
  onToggleOpeningSound: () => void;
  savedProjectsCount: number;
  saveStatus?: "idle" | "saving" | "saved" | "error";
  exportStatusLabel?: string | null;
  savedProjects?: Array<{ id: string; name: string }>;
  onSelectProject?: (id: string) => void;
  children: ReactNode;
}

const ROUTE_ICONS: Record<StudioRouteId, typeof LayoutGrid> = {
  dashboard: LayoutGrid,
  visualizer: AudioLines,
  "video-editor": Clapperboard,
  emotional: Heart,
  "ai-generator": Sparkles,
  "content-package": Package,
  projects: FolderArchive,
  templates: LayoutTemplate,
  "media-library": FolderOpen,
  settings: Settings,
  help: HelpCircle,
};

export function StudioShell({
  activeRoute,
  onNavigate,
  manifest,
  themeMode,
  themeAccent,
  onThemeModeChange,
  onThemeAccentChange,
  isFullscreen,
  onToggleFullscreen,
  openingSoundEnabled,
  onToggleOpeningSound,
  savedProjectsCount,
  saveStatus = "saved",
  exportStatusLabel = null,
  savedProjects = [],
  onSelectProject,
  children,
}: StudioShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [activeRoute]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

  const currentMeta = STUDIO_ROUTES[activeRoute];

  const renderNavContent = () => (
    <div className="flex h-full flex-col">
      {/* Brand Identity */}
      <div className="flex shrink-0 items-center justify-between border-b border-zinc-800/80 px-4 py-4">
        <button
          type="button"
          onClick={() => onNavigate("dashboard")}
          className="flex min-w-0 items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-lg"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-amber-500/40 bg-white shadow-sm">
            <img
              src={DEFAULT_LOGO_URL}
              alt={BRAND_NAME}
              className="h-full w-full object-contain p-1"
            />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold tracking-wide text-zinc-100">
              {BRAND_NAME}
            </div>
            <div className="truncate text-[11px] text-zinc-400">
              Creative Suite
            </div>
          </div>
        </button>
        <button
          type="button"
          aria-label="Tutup menu navigasi"
          onClick={() => setMobileMenuOpen(false)}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-100 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Sections */}
      <nav aria-label="Navigasi utama studio" className="studio-scroll flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <button
            type="button"
            data-testid="nav-dashboard"
            aria-current={activeRoute === "dashboard" ? "page" : undefined}
            onClick={() => onNavigate("dashboard")}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              activeRoute === "dashboard"
                ? "bg-amber-600/15 text-amber-300 ring-1 ring-amber-500/30"
                : "text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100"
            }`}
          >
            <LayoutGrid className="h-4 w-4 shrink-0" />
            <span className="truncate">Dashboard</span>
          </button>
        </div>

        <div className="space-y-1">
          <div className="px-3 pb-1 text-[11px] font-medium text-zinc-500">
            Workspaces
          </div>
          {WORKSPACE_ORDER.map((routeId) => {
            const meta = STUDIO_ROUTES[routeId];
            const Icon = ROUTE_ICONS[routeId];
            const active = activeRoute === routeId;
            return (
              <button
                key={routeId}
                type="button"
                data-testid={`nav-${routeId}`}
                aria-current={active ? "page" : undefined}
                onClick={() => onNavigate(routeId)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  active
                    ? "bg-amber-600/15 text-amber-300 ring-1 ring-amber-500/30"
                    : "text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{meta.label}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="space-y-1 border-t border-zinc-800/70 pt-4">
          <div className="px-3 pb-1 text-[11px] font-medium text-zinc-500">
            Studio Library
          </div>
          {LIBRARY_MENU_ORDER.map((routeId) => {
            const meta = STUDIO_ROUTES[routeId];
            const Icon = ROUTE_ICONS[routeId];
            const active = activeRoute === routeId;
            return (
              <button
                key={routeId}
                type="button"
                data-testid={`nav-${routeId}`}
                aria-current={active ? "page" : undefined}
                onClick={() => onNavigate(routeId)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  active
                    ? "bg-amber-600/15 text-amber-300 ring-1 ring-amber-500/30"
                    : "text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{meta.label}</span>
                </span>
                {routeId === "projects" && savedProjectsCount > 0 && (
                  <span className="font-mono-num shrink-0 text-[11px] text-zinc-400">
                    {savedProjectsCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Active Project Footer Card */}
      <div className="shrink-0 border-t border-zinc-800/80 p-3">
        <div className="rounded-lg border border-zinc-800/90 bg-zinc-950/60 p-3">
          <div className="text-[11px] font-medium text-zinc-400">
            Proyek Aktif
          </div>
          <div className="mt-1 truncate text-xs font-semibold text-zinc-100">
            {manifest.projectTitle}
          </div>
          <div className="mt-0.5 truncate text-[11px] text-zinc-500">
            {manifest.sharedAssets.audio.available
              ? manifest.sharedAssets.audio.filename
              : "Belum ada audio aktif"}
          </div>
          <button
            type="button"
            onClick={() => onNavigate("visualizer")}
            className="mt-2.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md bg-amber-600 px-3 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <AudioLines className="h-3.5 w-3.5" />
            <span>Lanjutkan Visualizer</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="studio-app-shell flex h-[100dvh] w-full overflow-hidden bg-[#09090b] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-[268px] shrink-0 border-r border-zinc-800/80 bg-[#0d0d11] lg:flex lg:flex-col">
        {renderNavContent()}
      </aside>

      {/* Mobile / Tablet Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi TY MUSIC STUDIO"
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-[272px] max-w-[85vw] flex-col border-r border-zinc-800 bg-[#0d0d11] shadow-2xl">
            {renderNavContent()}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Header */}
        <header className="studio-topbar sticky top-0 z-30 flex shrink-0 items-center justify-between gap-2 border-b border-zinc-800/80 bg-[#0d0d11] px-2.5 py-2 sm:gap-3 sm:px-6 sm:py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              data-testid="mobile-menu-btn"
              aria-label="Buka menu navigasi"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-zinc-600 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => onNavigate("dashboard")}
                className="hidden whitespace-nowrap font-medium text-zinc-400 transition-colors hover:text-zinc-100 sm:inline"
              >
                {BRAND_NAME}
              </button>
              <span aria-hidden="true" className="hidden text-zinc-600 sm:inline">
                /
              </span>
              <span className="hidden truncate font-semibold text-zinc-100 sm:inline">
                {currentMeta.label}
              </span>
              <span className="truncate font-semibold text-zinc-100 sm:hidden">
                {activeRoute === "dashboard" ? BRAND_NAME : currentMeta.label}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {savedProjects.length > 0 && onSelectProject && (
              <select
                aria-label="Pilih proyek tersimpan"
                defaultValue=""
                onChange={(e) => {
                  const id = e.target.value;
                  if (id) onSelectProject(id);
                  e.target.value = "";
                }}
                className="hidden h-8 max-w-[160px] rounded-md border border-zinc-800 bg-zinc-900 px-2 text-[11px] text-zinc-200 focus:border-amber-500 focus:outline-none md:block"
              >
                <option value="">Beralih Proyek...</option>
                {savedProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            <span
              title="Status penyimpanan otomatis"
              className="hidden items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900/70 px-2 py-1 text-[11px] text-zinc-400 lg:inline-flex"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  saveStatus === "saving"
                    ? "animate-pulse bg-amber-400"
                    : saveStatus === "error"
                      ? "bg-red-400"
                      : "bg-emerald-400"
                }`}
              />
              <span>
                {saveStatus === "saving"
                  ? "Menyimpan..."
                  : saveStatus === "error"
                    ? "Gagal simpan"
                    : "Tersimpan"}
              </span>
            </span>

            {exportStatusLabel && (
              <button
                type="button"
                onClick={() => onNavigate("content-package")}
                className="hidden rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20 xl:inline-flex"
              >
                {exportStatusLabel}
              </button>
            )}

            <ThemePopover
              themeMode={themeMode}
              themeAccent={themeAccent}
              onChangeMode={onThemeModeChange}
              onChangeAccent={onThemeAccentChange}
            />

            <PWAInstallButton />

            <button
              type="button"
              title={isFullscreen ? "Mode Layar Penuh Wajib Aktif" : "Aktifkan Layar Penuh (F)"}
              aria-label={isFullscreen ? "Mode layar penuh wajib aktif" : "Aktifkan layar penuh"}
              onClick={onToggleFullscreen}
              className="flex h-7.5 w-7.5 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 transition-colors hover:border-zinc-600 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:h-8.5 sm:w-8.5"
            >
              {isFullscreen ? (
                <Maximize2 className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              data-testid="opening-sound-toggle-btn"
              aria-pressed={openingSoundEnabled}
              aria-label={openingSoundEnabled ? "Matikan musik opening" : "Aktifkan musik opening"}
              title={
                openingSoundEnabled
                  ? "Musik Opening: AKTIF (tersimpan permanen)"
                  : "Musik Opening: MATI (tersimpan permanen)"
              }
              onClick={onToggleOpeningSound}
              className={`inline-flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:h-8.5 sm:w-auto sm:gap-1.5 sm:px-2.5 ${
                openingSoundEnabled
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                  : "border-zinc-700/80 bg-zinc-900 text-zinc-500 hover:text-zinc-300"
              }`}
            >
              {openingSoundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <VolumeX className="h-3.5 w-3.5 text-zinc-500" />
              )}
              <span className="hidden text-xs font-medium xl:inline">
                {openingSoundEnabled ? "Opening ON" : "Opening OFF"}
              </span>
            </button>
          </div>
        </header>

        {/* Scrollable Content Viewport (locked inner scroll on mobile for Emotional Creator) */}
        <main
          className={
            activeRoute === "emotional"
              ? "flex min-h-0 flex-1 flex-col overflow-hidden px-2 py-2 sm:px-4 sm:py-3 xl:block xl:overflow-y-auto xl:studio-scroll xl:px-6 xl:py-5"
              : "studio-scroll min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-6 sm:py-5 lg:px-8 lg:py-7"
          }
        >
          <div
            className={
              activeRoute === "emotional"
                ? "mx-auto flex h-full min-h-0 w-full max-w-6xl flex-col xl:block xl:h-auto"
                : "mx-auto w-full max-w-6xl"
            }
          >
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
