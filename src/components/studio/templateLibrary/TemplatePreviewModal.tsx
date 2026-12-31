import { useEffect, useMemo, useRef, useState } from "react";
import {
  Film,
  Heart,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { LibraryTemplate } from "../../../types/templateLibrary";
import { getCategoryMeta } from "../../../utils/templateLibraryCatalog";
import { formatTemplateDuration } from "../../../utils/templateLibraryEngine";
import { VIDEO_EDITOR_TEMPLATES } from "../../../utils/videoEditorTemplates";

interface TemplatePreviewModalProps {
  template: LibraryTemplate | null;
  onClose: () => void;
  onUse: (template: LibraryTemplate) => void;
  onToggleFavorite: (templateId: string) => void;
}

const TEMPLATE_TYPE_LABELS: Record<LibraryTemplate["templateType"], string> = {
  video: "Video",
  lyric: "Lirik",
  promo: "Promo",
  intro: "Intro / Outro",
  slideshow: "Slideshow",
  social: "Sosial Media",
};

export function TemplatePreviewModal({
  template,
  onClose,
  onUse,
  onToggleFavorite,
}: TemplatePreviewModalProps) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentSec, setCurrentSec] = useState(0);
  const [volume, setVolume] = useState(80);
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [imgError, setImgError] = useState(false);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);

  const linkedPreset = useMemo(() => {
    if (!template?.editorTemplateId) return null;
    return VIDEO_EDITOR_TEMPLATES.find((p) => p.id === template.editorTemplateId) ?? null;
  }, [template]);

  useEffect(() => {
    if (!template) return;
    setCurrentSec(0);
    setIsPlaying(true);
    setImgError(false);
  }, [template?.id]);

  useEffect(() => {
    if (!template || !isPlaying) return;
    let raf = 0;
    let last = performance.now();
    const duration = Math.max(1, template.duration);

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setCurrentSec((prev) => {
        const next = prev + dt;
        return next >= duration ? 0 : next;
      });
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [template, isPlaying]);

  useEffect(() => {
    if (!template) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.fullscreenElement) {
        onClose();
      } else if (e.key === " " && document.activeElement?.tagName !== "BUTTON") {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [template, onClose]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(document.fullscreenElement === previewContainerRef.current);
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  if (!template) return null;

  const categoryMeta = getCategoryMeta(template.category);
  const progressPct = Math.min(100, (currentSec / Math.max(1, template.duration)) * 100);
  const kenBurnsScale = 1 + (progressPct / 100) * 0.08;
  const activeLayers = linkedPreset
    ? linkedPreset.layers.filter(
        (l) => currentSec >= l.startSec && currentSec <= l.startSec + l.durationSec,
      )
    : [];
  const hasValidImage = Boolean(template.thumbnail) && !imgError;
  const gradA = template.previewGradient?.[0] ?? "#09090b";
  const gradB = template.previewGradient?.[1] ?? "#27272a";

  const handleToggleFullscreen = async () => {
    const el = previewContainerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (typeof el.requestFullscreen === "function") {
        await el.requestFullscreen();
      } else {
        setIsFullscreen((v) => !v);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau ${template.name}`}
      data-testid="template-preview-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#0d0d11] shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-zinc-100">
              {template.name}
            </h2>
            <p className="truncate text-xs text-zinc-400">
              {categoryMeta.name} · {template.subcategory}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(template.id)}
              aria-label={template.isFavorite ? "Hapus dari favorit" : "Simpan ke favorit"}
              aria-pressed={template.isFavorite}
              className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
                template.isFavorite
                  ? "border-rose-500/60 bg-rose-500/15 text-rose-400"
                  : "border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white"
              }`}
            >
              <Heart className={`h-4 w-4 ${template.isFavorite ? "fill-current" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau"
              data-testid="template-preview-close"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-300 transition-colors hover:bg-zinc-700 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-0 overflow-y-auto lg:grid-cols-12">
          {/* Preview stage */}
          <div className="flex flex-col bg-zinc-950 lg:col-span-7">
            <div
              ref={previewContainerRef}
              className={`relative flex w-full flex-col justify-between overflow-hidden bg-black ${
                isFullscreen ? "h-screen" : "aspect-video"
              }`}
            >
              {hasValidImage ? (
                <img
                  src={template.thumbnail}
                  alt={template.name}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover transition-transform duration-150 ease-linear"
                  style={{ transform: `scale(${kenBurnsScale.toFixed(4)})` }}
                />
              ) : (
                <div
                  className="flex h-full w-full flex-col items-center justify-center gap-2 text-zinc-300"
                  style={{ background: `linear-gradient(135deg, ${gradA}, ${gradB})` }}
                >
                  <Film className="h-9 w-9 opacity-80" />
                  <span className="text-sm font-medium">{template.name}</span>
                </div>
              )}

              {/* Live layer overlay preview when linked to a real VideoEditorTemplate */}
              <div className="pointer-events-none absolute inset-0 bg-black/30">
                {activeLayers.length > 0 ? (
                  activeLayers.slice(0, 3).map((layer, i) => {
                    const topPct = Math.max(
                      12,
                      Math.min(82, 50 + (layer.posYNorm ?? 0) * 80),
                    );
                    const leftPct = Math.max(
                      10,
                      Math.min(90, 50 + (layer.posXNorm ?? 0) * 70),
                    );
                    return (
                      <div
                        key={`${layer.content}-${i}`}
                        className="absolute max-w-[82%] -translate-x-1/2 -translate-y-1/2 truncate rounded px-2.5 py-1 text-center font-bold tracking-wide text-white shadow-lg"
                        style={{
                          top: `${topPct}%`,
                          left: `${leftPct}%`,
                          fontSize: `${Math.max(11, Math.min(22, (layer.fontSizeScale ?? 0.05) * 280))}px`,
                          backgroundColor:
                            (layer.backgroundOpacity ?? 0) > 0.1
                              ? layer.backgroundColor ?? "rgba(0,0,0,0.65)"
                              : "transparent",
                          color: layer.color ?? "#ffffff",
                        }}
                      >
                        {layer.content.replace(/\n/g, " · ")}
                      </div>
                    );
                  })
                ) : (
                  <div className="flex h-full items-center justify-center px-6 text-center">
                    <div className="rounded-lg bg-black/60 px-4 py-2 backdrop-blur-sm">
                      <p className="text-sm font-semibold text-white">{template.name}</p>
                      <p className="mt-0.5 text-[11px] text-white/80">
                        Pratinjau visual lokal (thumbnail & simulasi durasi)
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Control overlay */}
              <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pt-6 pb-2.5">
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, template.duration)}
                  step={0.1}
                  value={currentSec}
                  onChange={(e) => setCurrentSec(Number(e.target.value))}
                  aria-label="Posisi waktu pratinjau"
                  className="h-1 w-full cursor-pointer accent-amber-500"
                />
                <div className="flex items-center justify-between gap-2 text-white">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPlaying((p) => !p)}
                      aria-label={isPlaying ? "Jeda pratinjau" : "Putar pratinjau"}
                      data-testid="template-preview-playtoggle"
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-white/15 transition-colors hover:bg-white/25"
                    >
                      {isPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="ml-0.5 h-4 w-4 fill-current" />
                      )}
                    </button>
                    <span className="font-mono-num text-xs text-white/90">
                      {currentSec.toFixed(1)}d / {formatTemplateDuration(template.duration)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      aria-label={muted ? "Aktifkan suara" : "Bisukan suara"}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-white/10 transition-colors hover:bg-white/20"
                    >
                      {muted || volume === 0 ? (
                        <VolumeX className="h-4 w-4" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={muted ? 0 : volume}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setVolume(v);
                        if (v > 0 && muted) setMuted(false);
                      }}
                      aria-label="Volume pratinjau"
                      className="hidden h-1 w-20 cursor-pointer accent-amber-500 sm:block"
                    />
                    <button
                      type="button"
                      onClick={() => void handleToggleFullscreen()}
                      aria-label={isFullscreen ? "Keluar layar penuh" : "Layar penuh"}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-white/10 transition-colors hover:bg-white/20"
                    >
                      {isFullscreen ? (
                        <Minimize2 className="h-4 w-4" />
                      ) : (
                        <Maximize2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-zinc-800 px-4 py-2.5 text-[11px] text-zinc-400">
              {linkedPreset
                ? `Terhubung langsung ke preset Video Editor (${linkedPreset.layers.length} layer teks & partikel). Audio ditambahkan di timeline saat template dipakai.`
                : "Pratinjau menampilkan thumbnail lokal dan simulasi durasi. Struktur layer otomatis siap diedit di Video Editor pada fase integrasi lanjutan."}
            </div>
          </div>

          {/* Info column */}
          <div className="flex flex-col gap-4 border-t border-zinc-800 p-4 sm:p-5 lg:col-span-5 lg:border-t-0 lg:border-l">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Informasi Template
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">
                {template.description}
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-zinc-800 py-3.5 text-xs">
              <div>
                <dt className="text-zinc-500">Kategori</dt>
                <dd className="mt-0.5 font-medium text-zinc-100">{categoryMeta.name}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Jenis</dt>
                <dd className="mt-0.5 font-medium text-zinc-100">
                  {TEMPLATE_TYPE_LABELS[template.templateType]}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Durasi</dt>
                <dd className="mt-0.5 font-mono-num font-medium text-zinc-100">
                  {formatTemplateDuration(template.duration)}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Rasio Video</dt>
                <dd className="mt-0.5 font-mono-num font-medium text-zinc-100">
                  {template.aspectRatios.join(", ")}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Kebutuhan Media</dt>
                <dd className="mt-0.5 font-mono-num font-medium text-zinc-100">
                  {template.requiredMedia === 0
                    ? "Tidak wajib media"
                    : `${template.requiredMedia} slot foto/video`}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Digunakan</dt>
                <dd className="mt-0.5 font-mono-num font-medium text-zinc-100">
                  {template.usageCount.toLocaleString("id-ID")} kali
                </dd>
              </div>
            </dl>

            {template.tags.length > 0 && (
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Tag
                </h4>
                <p className="mt-1 text-xs text-zinc-400">
                  {template.tags.map((t) => `#${t}`).join("  ")}
                </p>
              </div>
            )}

            <div className="mt-auto flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => onUse(template)}
                data-testid="template-preview-use"
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-xl bg-amber-500 px-4 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/70"
              >
                Use Template
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 w-full cursor-pointer items-center justify-center rounded-xl border border-zinc-700 bg-zinc-800/70 px-4 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-700"
              >
                Kembali ke Katalog
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
