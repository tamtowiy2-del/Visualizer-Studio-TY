import {
  ArrowRight,
  AudioLines,
  Clapperboard,
  FolderOpen,
  Heart,
  Package,
  Save,
  Sparkles,
} from "lucide-react";
import {
  CONCERT_CROWD_BG_URL,
  COSMIC_NEBULA_BG_URL,
  DEFAULT_LOGO_URL,
  RAINY_WINDOW_BG_URL,
  STAGE_SPOTLIGHT_BG_URL,
  STUDIO_BOKEH_BG_URL,
} from "../../constants/presets";
import type { CloudProjectRecord } from "../../utils/cloudSync";
import { formatTime } from "../../utils/lrc";
import type { IntegratedProjectManifest } from "../../utils/studioProjectFoundation";
import {
  BRAND_NAME,
  BRAND_TAGLINE,
  type StudioRouteId,
  type WorkspaceRouteId,
} from "../../utils/studioRoutes";
import { formatStorageBytes, type SavedLibraryProject } from "../../utils/studioStorage";

interface DashboardPageProps {
  manifest: IntegratedProjectManifest;
  savedProjects: SavedLibraryProject[];
  cloudProjects: CloudProjectRecord[];
  onNavigate: (route: StudioRouteId) => void;
  onOpenLocalProject: (id: string) => Promise<void>;
  onOpenCloudProject: (project: CloudProjectRecord) => void;
  onQuickSaveProject: () => void;
}

interface WorkspaceCardDef {
  id: WorkspaceRouteId;
  index: string;
  title: string;
  description: string;
  statusText: string;
  ctaLabel: string;
  imageUrl: string;
  icon: typeof AudioLines;
}

const WORKSPACE_CARDS: WorkspaceCardDef[] = [
  {
    id: "visualizer",
    index: "01",
    title: "Music Visualizer",
    description:
      "Upload audio, atur 20 mode spektrum & partikel, lirik karaoke AI, potong durasi, dan ekspor video 9:16, 16:9, atau 1:1 hingga 4K.",
    statusText: "Tersedia Penuh",
    ctaLabel: "Masuk Visualizer",
    imageUrl: STAGE_SPOTLIGHT_BG_URL,
    icon: AudioLines,
  },
  {
    id: "video-editor",
    index: "02",
    title: "Video Editor Mode",
    description:
      "Editor video multi-track profesional dengan Media Library, Timeline presisi frame, keyframe, masking, color grading, audio mixer, export video & paket 3 format, serta manajemen proyek.",
    statusText: "Tersedia Penuh",
    ctaLabel: "Buka Video Editor",
    imageUrl: STUDIO_BOKEH_BG_URL,
    icon: Clapperboard,
  },
  {
    id: "emotional",
    index: "03",
    title: "Emotional Content Creator",
    description:
      "Rancang cerita emosional, kutipan lirik mendalam, dan konsep visual untuk membangun koneksi dengan pendengar.",
    statusText: "Tersedia Penuh",
    ctaLabel: "Buka Creator",
    imageUrl: RAINY_WINDOW_BG_URL,
    icon: Heart,
  },
  {
    id: "ai-generator",
    index: "04",
    title: "AI Content Generator",
    description:
      "Buat ide judul, deskripsi YouTube, caption media sosial, hook cerita, dan rekomendasi tagar dari metadata lagu.",
    statusText: "Tersedia Penuh",
    ctaLabel: "Buka AI Studio",
    imageUrl: COSMIC_NEBULA_BG_URL,
    icon: Sparkles,
  },
  {
    id: "content-package",
    index: "05",
    title: "Content Package Manager",
    description:
      "Satukan video musik, video emotional, audio, cover art, lirik, materi promosi, dan storyboard dalam Smart Export .ZIP terverifikasi.",
    statusText: "Tersedia Penuh",
    ctaLabel: "Kelola Paket",
    imageUrl: CONCERT_CROWD_BG_URL,
    icon: Package,
  },
];

export function DashboardPage({
  manifest,
  savedProjects,
  cloudProjects,
  onNavigate,
  onOpenLocalProject,
  onOpenCloudProject,
  onQuickSaveProject,
}: DashboardPageProps) {
  const recentLocal = savedProjects.slice(0, 4);
  const recentCloud = cloudProjects
    .filter((cp) => !savedProjects.some((lp) => lp.id === cp.id))
    .slice(0, 3);
  const hasAnyProjects = recentLocal.length > 0 || recentCloud.length > 0;

  return (
    <div className="space-y-5 pb-4 sm:space-y-7 sm:pb-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-zinc-800/80 bg-[#0d0d11]">
        <img
          src={STUDIO_BOKEH_BG_URL}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#09090b]/95 via-[#09090b]/82 to-[#09090b]/55"
        />

        <div className="relative z-10 flex flex-col gap-4 p-4 sm:gap-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between lg:p-10">
          <div className="max-w-2xl space-y-2.5 sm:space-y-3">
            <div className="flex items-center gap-3 sm:gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/25 bg-white shadow-md sm:h-14 sm:w-14">
                <img
                  src={DEFAULT_LOGO_URL}
                  alt={BRAND_NAME}
                  className="h-full w-full object-contain p-1"
                />
              </div>
              <div className="min-w-0">
                <span className="block text-xl font-bold leading-none tracking-[0.12em] text-amber-300 sm:text-2xl lg:text-[1.75rem]">
                  {BRAND_NAME}
                </span>
                <span className="mt-1 block text-[11px] font-medium tracking-wide text-white/65 sm:text-xs">
                  Creative Production Suite
                </span>
              </div>
            </div>

            <h1 className="font-display-serif text-2xl font-semibold tracking-tight text-white [text-wrap:balance] sm:text-4xl lg:text-[2.5rem] lg:leading-[1.12]">
              {BRAND_TAGLINE}
            </h1>

            <p className="max-w-xl text-xs leading-relaxed text-white/80 sm:text-sm">
              Pusat produksi konten musik terintegrasi. Buka proyek lama Anda, lanjutkan editing di Music Visualizer, atau siapkan paket rilis lintas platform dari satu ruang kerja.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 lg:shrink-0">
            <button
              type="button"
              data-testid="hero-open-visualizer-btn"
              onClick={() => onNavigate("visualizer")}
              className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-amber-600 px-5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <AudioLines className="h-4 w-4" />
              <span>Buka Music Visualizer</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("projects")}
              className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-white/25 bg-black/45 px-4 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <FolderOpen className="h-4 w-4" />
              <span>My Projects</span>
            </button>
          </div>
        </div>
      </section>

      {/* Active Project Strip */}
      <section
        aria-label="Proyek aktif saat ini"
        className="flex flex-col gap-4 rounded-xl border border-zinc-800/80 bg-[#101014] px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400">
            <span>Proyek Aktif</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{manifest.aspectRatio}</span>
            {manifest.durationSec > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{formatTime(manifest.durationSec)}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{manifest.lyricLineCount} baris lirik</span>
          </div>
          <h2 className="truncate text-base font-semibold text-zinc-100">
            {manifest.projectTitle}
          </h2>
          <p className="truncate text-xs text-zinc-400">
            {manifest.artistName}
            <span aria-hidden="true"> · </span>
            {manifest.sharedAssets.audio.available
              ? manifest.sharedAssets.audio.filename
              : "Belum ada file audio dimuat"}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onQuickSaveProject}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <Save className="h-3.5 w-3.5 text-amber-400" />
            <span>Simpan .JSON</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate("visualizer")}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-zinc-100 px-3.5 text-xs font-semibold text-zinc-900 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <span>Lanjutkan</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Four Workspaces Grid */}
      <section aria-labelledby="workspaces-heading" className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="workspaces-heading"
              className="text-lg font-semibold tracking-tight text-zinc-100"
            >
              Workspaces
            </h2>
            <p className="text-xs text-zinc-400">
              Pilih ruang kerja sesuai tahap produksi lagu dan konten Anda.
            </p>
          </div>
          <span className="font-mono-num text-xs text-zinc-500">
            5 ruang kerja terintegrasi
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {WORKSPACE_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.id}
                data-testid={`workspace-card-${card.id}`}
                className="group relative flex min-h-[228px] flex-col justify-between overflow-hidden rounded-xl border border-zinc-800/80 bg-[#101014] p-5 transition-colors hover:border-amber-500/45 sm:p-6"
              >
                <img
                  src={card.imageUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover opacity-30 transition-transform duration-500 group-hover:scale-[1.03]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#09090b]/95 via-[#09090b]/82 to-[#09090b]/60"
                />

                <div className="relative z-10 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-white/75">
                    <span className="inline-flex items-center gap-2 font-mono-num">
                      <Icon className="h-4 w-4 text-amber-400" />
                      <span>{card.index}</span>
                    </span>
                    <span className="text-[11px] text-white/70">{card.statusText}</span>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-lg font-semibold tracking-tight text-white">
                      {card.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-white/75 sm:text-[13px]">
                      {card.description}
                    </p>
                  </div>
                </div>

                <div className="relative z-10 pt-5">
                  <button
                    type="button"
                    data-testid={`enter-workspace-${card.id}`}
                    onClick={() => onNavigate(card.id)}
                    className={`inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg px-4 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      card.id === "visualizer"
                        ? "bg-amber-600 text-zinc-950 hover:bg-amber-500"
                        : "border border-white/20 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20"
                    }`}
                  >
                    <span>{card.ctaLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Recent Projects */}
      <section aria-labelledby="recent-projects-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800/80 pb-3">
          <div>
            <h2
              id="recent-projects-heading"
              className="text-base font-semibold text-zinc-100"
            >
              Proyek Tersimpan Terbaru
            </h2>
            <p className="text-xs text-zinc-400">
              Seluruh proyek lama tetap kompatibel dan dapat langsung dibuka kembali.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("projects")}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium text-amber-400 transition-colors hover:text-amber-300"
          >
            <span>Lihat semua</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {!hasAnyProjects ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-[#101014] px-6 py-10 text-center">
            <p className="text-sm font-medium text-zinc-200">
              Belum ada proyek tersimpan di pustaka
            </p>
            <p className="mt-1 max-w-md text-xs text-zinc-400">
              Mulai buat visualisasi lagu pertama Anda atau simpan sesi aktif melalui halaman My Projects.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate("visualizer")}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-zinc-950 hover:bg-amber-500"
              >
                <AudioLines className="h-3.5 w-3.5" />
                <span>Mulai di Visualizer</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate("projects")}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-4 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                <span>Buka My Projects</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/80 overflow-hidden rounded-xl border border-zinc-800/80 bg-[#101014]">
            {recentLocal.map((proj) => (
              <div
                key={`local-${proj.id}`}
                className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-zinc-900/50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-zinc-100">
                    {proj.name}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-zinc-400">
                    <span>Lokal Browser</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{formatStorageBytes(proj.totalBytes)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {new Date(proj.updatedAt).toLocaleDateString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void onOpenLocalProject(proj.id).then(() => onNavigate("visualizer"));
                  }}
                  className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 self-start whitespace-nowrap rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-amber-500/60 hover:text-amber-200 sm:self-auto"
                >
                  <span>Buka</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}

            {recentCloud.map((proj) => (
              <div
                key={`cloud-${proj.id}`}
                className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-zinc-900/50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-zinc-100">
                    {proj.name}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-zinc-400">
                    <span>Cloud Firebase</span>
                    <span aria-hidden="true">·</span>
                    <span>{proj.audioName ?? "Tanpa referensi audio"}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {new Date(proj.updatedAtMs).toLocaleDateString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onOpenCloudProject(proj);
                    onNavigate("visualizer");
                  }}
                  className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 self-start whitespace-nowrap rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-amber-500/60 hover:text-amber-200 sm:self-auto"
                >
                  <span>Buka</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
