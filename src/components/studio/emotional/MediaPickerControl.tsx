import { useMemo, useRef, useState } from "react";
import { Film, Image as ImageIcon, Sparkles, Upload } from "lucide-react";
import type { EmotionalMediaRef } from "../../../types/phase2";
import { EMOTIONAL_BG_LIBRARY } from "../../../utils/emotionalEngine";

interface MediaPickerControlProps {
  label?: string;
  value: EmotionalMediaRef | null;
  projectImageName: string | null;
  projectVideoName: string | null;
  onSelect: (ref: EmotionalMediaRef) => void;
  onUploadFile: (file: File) => Promise<void>;
}

export function MediaPickerControl({
  label = "Media Latar",
  value,
  projectImageName,
  projectVideoName,
  onSelect,
  onUploadFile,
}: MediaPickerControlProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState<"all" | "animated" | "static">("all");

  const animatedCount = useMemo(
    () => EMOTIONAL_BG_LIBRARY.filter((i) => i.isAnimated).length,
    [],
  );
  const staticCount = EMOTIONAL_BG_LIBRARY.length - animatedCount;

  const visibleItems = useMemo(() => {
    if (filter === "animated") return EMOTIONAL_BG_LIBRARY.filter((i) => i.isAnimated);
    if (filter === "static") return EMOTIONAL_BG_LIBRARY.filter((i) => !i.isAnimated);
    return EMOTIONAL_BG_LIBRARY;
  }, [filter]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-zinc-300">{label}</span>
        {value && (
          <span className="max-w-[180px] truncate text-[10px] text-zinc-400">
            {value.source === "project"
              ? "Proyek · "
              : value.source === "upload"
                ? "Upload · "
                : value.isAnimatedBg
                  ? "Bergerak · "
                  : "Galeri · "}
            {value.name}
          </span>
        )}
      </div>

      {/* Existing Project Media & Upload Buttons */}
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {projectImageName && (
          <button
            type="button"
            onClick={() =>
              onSelect({
                id: "project-bg-image",
                source: "project",
                kind: "image",
                name: projectImageName,
              })
            }
            className={`flex h-7.5 items-center gap-1.5 truncate rounded-md border px-2 text-[11px] transition-colors ${
              value?.source === "project" && value.kind === "image"
                ? "border-amber-500/60 bg-amber-500/15 text-amber-200"
                : "border-zinc-700/80 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="truncate">Gambar Proyek</span>
          </button>
        )}

        {projectVideoName && (
          <button
            type="button"
            onClick={() =>
              onSelect({
                id: "project-bg-video",
                source: "project",
                kind: "video",
                name: projectVideoName,
              })
            }
            className={`flex h-7.5 items-center gap-1.5 truncate rounded-md border px-2 text-[11px] transition-colors ${
              value?.source === "project" && value.kind === "video"
                ? "border-amber-500/60 bg-amber-500/15 text-amber-200"
                : "border-zinc-700/80 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
            }`}
          >
            <Film className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="truncate">Video Proyek</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={`flex h-7.5 items-center justify-center gap-1.5 rounded-md border border-dashed border-zinc-600 bg-zinc-900/70 px-2 text-[11px] font-medium text-zinc-200 transition-colors hover:border-amber-500/60 hover:text-amber-200 ${
            !projectImageName && !projectVideoName ? "sm:col-span-2" : ""
          }`}
        >
          <Upload className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>Upload Gambar / Video</span>
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            void onUploadFile(file);
          }
          e.target.value = "";
        }}
      />

      {/* Built-in 40-item Background Library (20 animated: 10 photos + 10 gradients, 20 static) */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="text-[10px] font-medium text-zinc-400">
            Background Library ({EMOTIONAL_BG_LIBRARY.length} pilihan)
          </div>
          <div className="flex overflow-hidden rounded-md border border-zinc-800 bg-zinc-950 text-[10px]">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`px-2 py-0.5 transition-colors ${
                filter === "all" ? "bg-amber-600 text-zinc-950 font-semibold" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Semua ({EMOTIONAL_BG_LIBRARY.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("animated")}
              className={`px-2 py-0.5 transition-colors ${
                filter === "animated" ? "bg-amber-600 text-zinc-950 font-semibold" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Gerak ({animatedCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter("static")}
              className={`px-2 py-0.5 transition-colors ${
                filter === "static" ? "bg-amber-600 text-zinc-950 font-semibold" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Statis ({staticCount})
            </button>
          </div>
        </div>

        <div className="studio-scroll grid max-h-[168px] grid-cols-5 gap-1.5 overflow-y-auto pr-0.5">
          {visibleItems.map((item) => {
            const active =
              value?.source === "preset" &&
              (value.id === `preset-${item.id}` ||
                (Boolean(item.proceduralBgId) && value.proceduralBgId === item.proceduralBgId) ||
                (!item.proceduralBgId && !value.proceduralBgId && value.presetUrl === item.url));
            return (
              <button
                key={item.id}
                type="button"
                title={`${item.name} — ${item.mood}${item.isAnimated ? " (Bergerak)" : ""}`}
                onClick={() =>
                  onSelect({
                    id: `preset-${item.id}`,
                    source: "preset",
                    kind: item.isAnimated ? "video" : "image",
                    name: item.name,
                    presetUrl: item.url,
                    proceduralBgId: item.proceduralBgId,
                    isAnimatedBg: item.isAnimated,
                  })
                }
                className={`group relative aspect-[4/3] overflow-hidden rounded-md border transition-all ${
                  active
                    ? "border-amber-400 ring-1 ring-amber-400/60"
                    : "border-zinc-800 hover:border-zinc-500"
                }`}
              >
                {item.previewCss ? (
                  <div
                    className={`h-full w-full transition-transform duration-500 group-hover:scale-110 ${
                      item.isAnimated ? "animate-pulse" : ""
                    }`}
                    style={{ background: item.previewCss }}
                  />
                ) : (
                  <img
                    src={item.url}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-110 ${
                      item.isAnimated ? "scale-105" : ""
                    }`}
                  />
                )}

                {item.isAnimated && (
                  <span
                    aria-label="Latar bergerak"
                    className="absolute top-0.5 right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-sm bg-amber-500/90 text-zinc-950"
                  >
                    <Sparkles className="h-2.5 w-2.5" />
                  </span>
                )}

                <div className="absolute inset-x-0 bottom-0 truncate bg-black/70 px-1 py-0.5 text-[8px] leading-tight text-white">
                  {item.name}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
