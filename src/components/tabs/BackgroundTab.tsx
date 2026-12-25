import { useRef } from "react";
import { Film, Image as ImageIcon, Layers, Sliders, Trash2 } from "lucide-react";
import { BG_PRESETS } from "../../constants/presets";
import type { StudioState } from "../../types/studio";
import { CollapsibleSection } from "../CollapsibleSection";
import { SliderField } from "./VisualTab";

interface BackgroundTabProps {
  state: StudioState;
  bgImageName: string;
  bgVideoName: string;
  onUpdate: (patch: Partial<StudioState>) => void;
  onUploadImage: (file: File) => void;
  onUploadVideo: (file: File) => void;
  onClearMedia: () => void;
}

export function BackgroundTab({
  state,
  bgImageName,
  bgVideoName,
  onUpdate,
  onUploadImage,
  onUploadVideo,
  onClearMedia,
}: BackgroundTabProps) {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-3">
      {/* Custom Media Upload */}
      <CollapsibleSection
        title="Media Background"
        subtitle="Gambar atau video loop lokal"
        icon={<Film className="h-3.5 w-3.5" />}
        defaultOpen={true}
        bodyClassName="space-y-2.5"
      >
        <input
          ref={imageInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadImage(file);
            e.target.value = "";
          }}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept=".mp4,.webm,video/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadVideo(file);
            e.target.value = "";
          }}
        />

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-zinc-700/80 bg-zinc-950 px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-800"
          >
            <ImageIcon className="h-3.5 w-3.5 text-amber-400" />
            <span>Upload Gambar</span>
          </button>

          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-zinc-700/80 bg-zinc-950 px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-800"
          >
            <Film className="h-3.5 w-3.5 text-amber-400" />
            <span>Upload Video</span>
          </button>
        </div>

        {(bgImageName || bgVideoName) && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-zinc-800 bg-zinc-950/70 px-2.5 py-1.5 text-[11px] text-zinc-300">
            <span className="truncate">
              {state.bgPreset === "custom_video" ? bgVideoName : bgImageName}
            </span>
            <button
              type="button"
              aria-label="Hapus media background"
              onClick={onClearMedia}
              className="text-zinc-500 transition-colors hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </CollapsibleSection>

      {/* Preset Backgrounds (18 Cinematic Presets) */}
      <CollapsibleSection
        title="Preset Sinematik"
        subtitle={`${BG_PRESETS.filter((p) => p.kind === "photo").length} Foto · ${BG_PRESETS.filter((p) => p.kind === "gradient").length} Gradien`}
        icon={<Layers className="h-3.5 w-3.5" />}
        badge={
          <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono-num text-[10px] text-zinc-300">
            {BG_PRESETS.length}
          </span>
        }
        defaultOpen={true}
      >
        <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto pr-1">
          {BG_PRESETS.map((preset) => {
            const active = state.bgPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdate({ bgPreset: preset.id })}
                className={`group overflow-hidden rounded-lg border text-left transition-colors ${
                  active
                    ? "border-amber-500/80 bg-zinc-900"
                    : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-700"
                }`}
              >
                <div
                  className="relative h-14 w-full overflow-hidden"
                  style={{ background: preset.previewStyle }}
                >
                  {preset.imageUrl && (
                    <img
                      src={preset.imageUrl}
                      alt={preset.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover opacity-85 transition-opacity group-hover:opacity-100"
                    />
                  )}
                </div>
                <div
                  className={`truncate px-2 py-1.5 text-[11px] font-medium ${
                    active ? "text-amber-200" : "text-zinc-300"
                  }`}
                >
                  {preset.name}
                </div>
              </button>
            );
          })}
        </div>
      </CollapsibleSection>

      {/* Cinematic Overlay Controls */}
      <CollapsibleSection
        title="Overlay Sinematik"
        subtitle="Dimmer, mode terang, blur, vignette & grain"
        icon={<Sliders className="h-3.5 w-3.5" />}
        defaultOpen={true}
        bodyClassName="space-y-3.5"
      >
        <div
          data-testid="light-overlay-control"
          className={`space-y-2 rounded-md border p-2.5 ${
            state.themeMode === "light"
              ? "border-amber-500/45 bg-amber-500/[0.06]"
              : "border-zinc-800/80 bg-zinc-950/60"
          }`}
        >
          <SliderField
            label="Opasitas Warna Terang (Mode Terang)"
            valueLabel={
              (state.lightOverlayOpacity ?? 38) === 0
                ? "0% (Dihilangkan)"
                : `${Math.round(state.lightOverlayOpacity ?? 38)}%`
            }
            min={0}
            max={100}
            step={1}
            value={state.lightOverlayOpacity ?? 38}
            onChange={(v) => onUpdate({ lightOverlayOpacity: v })}
          />
          <div className="grid grid-cols-3 gap-1">
            {[
              { label: "Hilangkan (0%)", value: 0 },
              { label: "Sedang (38%)", value: 38 },
              { label: "Penuh (100%)", value: 100 },
            ].map((preset) => {
              const active = Math.round(state.lightOverlayOpacity ?? 38) === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  data-testid={`light-overlay-preset-${preset.value}`}
                  aria-pressed={active}
                  onClick={() => onUpdate({ lightOverlayOpacity: preset.value })}
                  className={`rounded border px-1.5 py-1 text-[10px] font-medium transition-colors ${
                    active
                      ? "border-amber-500/60 bg-amber-500/15 text-amber-200"
                      : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          {state.themeMode !== "light" && (
            <p className="text-[10px] leading-snug text-zinc-500">
              Berlaku saat tampilan video berada di mode Terang (Light).
            </p>
          )}
        </div>

        <SliderField
          label="Dimmer / Brightness"
          valueLabel={`${state.bgBrightness}%`}
          min={15}
          max={125}
          step={1}
          value={state.bgBrightness}
          onChange={(v) => onUpdate({ bgBrightness: v })}
        />

        <SliderField
          label="Blur Intensity"
          valueLabel={`${state.bgBlur} px`}
          min={0}
          max={20}
          step={0.5}
          value={state.bgBlur}
          onChange={(v) => onUpdate({ bgBlur: v })}
        />

        <SliderField
          label="Vignette (Tepi Gelap)"
          valueLabel={`${Math.round(state.vignette * 100)}%`}
          min={0}
          max={1}
          step={0.02}
          value={state.vignette}
          onChange={(v) => onUpdate({ vignette: v })}
        />

        <SliderField
          label="Film Grain"
          valueLabel={`${Math.round(state.filmGrain * 100)}%`}
          min={0}
          max={0.45}
          step={0.01}
          value={state.filmGrain}
          onChange={(v) => onUpdate({ filmGrain: v })}
        />

        <label className="flex items-center justify-between gap-2 pt-1 text-xs text-zinc-300">
          <div>
            <span className="block">Gerakan Latar Halus (Ken Burns)</span>
            <span className="block text-[10px] text-zinc-500">
              Zoom & geser sinematik perlahan
            </span>
          </div>
          <input
            type="checkbox"
            checked={state.bgMotion}
            onChange={(e) => onUpdate({ bgMotion: e.target.checked })}
            className="h-4 w-4 accent-amber-500"
          />
        </label>
      </CollapsibleSection>
    </div>
  );
}
