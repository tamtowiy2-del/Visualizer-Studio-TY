import { useMemo, useState } from "react";
import { Palette, RotateCcw, Sparkles, Sticker, Wand2, Film } from "lucide-react";
import type { EmotionalFxSettings, StickerPositionId } from "../../../types/phase2";
import {
  BG_COLOR_EFFECT_OPTIONS,
  EMOTIONAL_FILTER_OPTIONS,
  EMOTIONAL_PARTICLE_OPTIONS,
  EMOTIONAL_STICKER_OPTIONS,
  EMOTIONAL_VIDEO_EFFECT_OPTIONS,
  STICKER_POSITION_OPTIONS,
  resolveEmotionalFx,
} from "../../../utils/emotionalCatalog";

type FxTabId = "bgColor" | "particle" | "videoEffect" | "filter" | "sticker";

interface EmotionalFxPanelProps {
  fx?: EmotionalFxSettings;
  onChange: (next: EmotionalFxSettings) => void;
}

const TABS: Array<{ id: FxTabId; label: string; count: number; icon: typeof Palette }> = [
  { id: "bgColor", label: "Latar", count: BG_COLOR_EFFECT_OPTIONS.length, icon: Palette },
  { id: "particle", label: "Partikel", count: EMOTIONAL_PARTICLE_OPTIONS.length, icon: Sparkles },
  { id: "videoEffect", label: "Efek Video", count: EMOTIONAL_VIDEO_EFFECT_OPTIONS.length, icon: Film },
  { id: "filter", label: "Filter", count: EMOTIONAL_FILTER_OPTIONS.length, icon: Wand2 },
  { id: "sticker", label: "Stiker", count: EMOTIONAL_STICKER_OPTIONS.length, icon: Sticker },
];

export function EmotionalFxPanel({ fx: rawFx, onChange }: EmotionalFxPanelProps) {
  const fx = useMemo(() => resolveEmotionalFx(rawFx), [rawFx]);
  const [activeTab, setActiveTab] = useState<FxTabId>("bgColor");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();

  const update = (patch: Partial<EmotionalFxSettings>) => {
    onChange({ ...fx, ...patch });
  };

  const resetAll = () => {
    onChange({
      ...fx,
      bgColorEffect: "none",
      particle: "none",
      videoEffect: "none",
      filter: "none",
      sticker: "none",
    });
  };

  const activeCount = [
    fx.bgColorEffect !== "none",
    fx.particle !== "none",
    fx.videoEffect !== "none",
    fx.filter !== "none",
    fx.sticker !== "none",
  ].filter(Boolean).length;

  return (
    <section className="space-y-2.5 border-t border-zinc-800/80 pt-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-semibold text-zinc-200">
          Studio Efek & Elemen Visual
          {activeCount > 0 && (
            <span className="ml-1.5 font-mono-num text-[10px] text-amber-400">
              ({activeCount} aktif)
            </span>
          )}
        </div>
        {activeCount > 0 && (
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex h-6 items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 text-[10px] text-zinc-300 hover:border-amber-500/60"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Compact Tab Row */}
      <div className="grid grid-cols-5 gap-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setQuery("");
              }}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-md border px-1 py-1.5 text-[10px] transition-colors ${
                active
                  ? "border-amber-500/70 bg-amber-500/15 text-amber-200"
                  : "border-zinc-800 bg-zinc-950/80 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
              }`}
            >
              <Icon className="h-3 w-3 shrink-0" />
              <span className="truncate max-w-full leading-none">{tab.label}</span>
              <span className="font-mono-num text-[9px] leading-none opacity-75">{tab.count}</span>
            </button>
          );
        })}
      </div>

      {/* Search Box */}
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={`Cari di ${TABS.find((t) => t.id === activeTab)?.label ?? "efek"}...`}
        className="h-7.5 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
      />

      {/* Active Category Grid */}
      <div className="studio-scroll grid max-h-[156px] grid-cols-3 gap-1.5 overflow-y-auto pr-0.5">
        {activeTab === "bgColor" &&
          BG_COLOR_EFFECT_OPTIONS.filter((o) => !q || o.label.toLowerCase().includes(q)).map((opt) => {
            const selected = fx.bgColorEffect === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => update({ bgColorEffect: opt.id })}
                className={`flex items-center gap-1.5 rounded-md border px-1.5 py-1.5 text-left text-[10px] transition-colors ${
                  selected
                    ? "border-amber-400 bg-amber-500/15 text-amber-200"
                    : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-600"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 rounded-sm border border-white/15"
                  style={{ background: opt.preview }}
                />
                <span className="truncate">{opt.label}</span>
              </button>
            );
          })}

        {activeTab === "particle" &&
          EMOTIONAL_PARTICLE_OPTIONS.filter((o) => !q || o.label.toLowerCase().includes(q)).map((opt) => {
            const selected = fx.particle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => update({ particle: opt.id })}
                className={`truncate rounded-md border px-2 py-1.5 text-left text-[10px] transition-colors ${
                  selected
                    ? "border-amber-400 bg-amber-500/15 text-amber-200"
                    : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-600"
                }`}
              >
                {opt.label}
              </button>
            );
          })}

        {activeTab === "videoEffect" &&
          EMOTIONAL_VIDEO_EFFECT_OPTIONS.filter((o) => !q || o.label.toLowerCase().includes(q)).map((opt) => {
            const selected = fx.videoEffect === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => update({ videoEffect: opt.id })}
                className={`truncate rounded-md border px-2 py-1.5 text-left text-[10px] transition-colors ${
                  selected
                    ? "border-amber-400 bg-amber-500/15 text-amber-200"
                    : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-600"
                }`}
              >
                {opt.label}
              </button>
            );
          })}

        {activeTab === "filter" &&
          EMOTIONAL_FILTER_OPTIONS.filter((o) => !q || o.label.toLowerCase().includes(q)).map((opt) => {
            const selected = fx.filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => update({ filter: opt.id })}
                className={`flex items-center gap-1.5 rounded-md border px-1.5 py-1.5 text-left text-[10px] transition-colors ${
                  selected
                    ? "border-amber-400 bg-amber-500/15 text-amber-200"
                    : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-600"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 rounded-sm border border-white/15"
                  style={{ background: opt.preview }}
                />
                <span className="truncate">{opt.label}</span>
              </button>
            );
          })}

        {activeTab === "sticker" &&
          EMOTIONAL_STICKER_OPTIONS.filter((o) => !q || o.label.toLowerCase().includes(q)).map((opt) => {
            const selected = fx.sticker === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => update({ sticker: opt.id })}
                className={`truncate rounded-md border px-2 py-1.5 text-left text-[10px] transition-colors ${
                  selected
                    ? "border-amber-400 bg-amber-500/15 text-amber-200"
                    : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-600"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
      </div>

      {/* Contextual Sliders for Active Particle or Sticker */}
      {activeTab === "particle" && fx.particle !== "none" && (
        <label className="block space-y-0.5 text-[10px] text-zinc-400">
          <div className="flex justify-between">
            <span>Kepadatan Partikel</span>
            <span className="font-mono-num text-zinc-300">{Math.round(fx.particleIntensity * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.25}
            max={1.5}
            step={0.05}
            value={fx.particleIntensity}
            onChange={(e) => update({ particleIntensity: Number(e.target.value) })}
            className="w-full accent-amber-500"
          />
        </label>
      )}

      {activeTab === "sticker" && fx.sticker !== "none" && (
        <div className="grid grid-cols-2 gap-2 text-[10px] text-zinc-400">
          <label className="space-y-0.5">
            <span>Posisi Stiker</span>
            <select
              value={fx.stickerPosition}
              onChange={(e) => update({ stickerPosition: e.target.value as StickerPositionId })}
              className="h-7 w-full rounded border border-zinc-700 bg-zinc-950 px-1.5 text-[10px] text-zinc-100"
            >
              {STICKER_POSITION_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-0.5">
            <div className="flex justify-between">
              <span>Ukuran</span>
              <span className="font-mono-num text-zinc-300">{Math.round(fx.stickerScale * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.8}
              step={0.05}
              value={fx.stickerScale}
              onChange={(e) => update({ stickerScale: Number(e.target.value) })}
              className="mt-1.5 w-full accent-amber-500"
            />
          </label>
        </div>
      )}
    </section>
  );
}
