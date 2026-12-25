import { Palette, SlidersHorizontal, Sparkles, Waves, Zap } from "lucide-react";
import { PARTICLE_TYPES, QUICK_PRESETS, VISUALIZER_MODES } from "../../constants/presets";
import type { ColorMode, QuickPresetId, StudioState } from "../../types/studio";
import { CollapsibleSection } from "../CollapsibleSection";
import { PositionOffsetControls } from "../PositionOffsetControls";

interface VisualTabProps {
  state: StudioState;
  onUpdate: (patch: Partial<StudioState>) => void;
  onApplyPreset: (id: QuickPresetId) => void;
}

const COLOR_MODES: Array<{ id: ColorMode; label: string }> = [
  { id: "solid", label: "Solid" },
  { id: "gradient2", label: "2-Warna" },
  { id: "gradient3", label: "3-Warna" },
  { id: "rainbow", label: "Rainbow" },
];

export function VisualTab({ state, onUpdate, onApplyPreset }: VisualTabProps) {
  return (
    <div className="space-y-3">
      {/* 19 Quick Presets */}
      <CollapsibleSection
        title="Quick Presets"
        subtitle="19 gaya siap pakai lintas genre"
        icon={<Zap className="h-3.5 w-3.5" />}
        badge={
          <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono-num text-[10px] text-amber-300">
            {QUICK_PRESETS.length}
          </span>
        }
        defaultOpen={true}
      >
        <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {QUICK_PRESETS.map((preset) => {
            const active = state.activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => onApplyPreset(preset.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? "border-amber-500/70 bg-amber-500/10"
                    : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-700 hover:bg-zinc-900"
                }`}
              >
                <div className="min-w-0">
                  <div
                    className={`truncate text-xs font-semibold ${
                      active ? "text-amber-200" : "text-zinc-200"
                    }`}
                  >
                    {preset.name}
                  </div>
                  <div className="mt-0.5 truncate text-[10px] text-zinc-400">
                    {preset.description}
                  </div>
                </div>
                <div
                  aria-hidden="true"
                  className="h-4 w-9 shrink-0 rounded border border-zinc-700/80"
                  style={{
                    background: `linear-gradient(90deg, ${preset.swatch[0]}, ${preset.swatch[1]}, ${preset.swatch[2]})`,
                  }}
                />
              </button>
            );
          })}
        </div>
      </CollapsibleSection>

      {/* 20 Visualizer Modes including Jedag Jedug, Mandala, Mountain Scape & Geometric Lattice */}
      <CollapsibleSection
        title="Mode Visualizer"
        subtitle="20 mode termasuk Mandala, Aurora & Radar"
        icon={<Waves className="h-3.5 w-3.5" />}
        badge={
          <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono-num text-[10px] text-zinc-300">
            {VISUALIZER_MODES.length}
          </span>
        }
        defaultOpen={true}
      >
        <div className="grid max-h-64 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
          {VISUALIZER_MODES.map((mode) => {
            const active = state.visualizerMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                title={mode.subtitle}
                aria-pressed={active}
                onClick={() => onUpdate({ visualizerMode: mode.id })}
                className={`rounded-md border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? "border-amber-500/60 bg-zinc-800 text-amber-200"
                    : "border-zinc-800/80 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700"
                }`}
              >
                <div className="truncate text-[11px] font-medium">{mode.name}</div>
                <div className="truncate text-[10px] text-zinc-500">{mode.subtitle}</div>
              </button>
            );
          })}
        </div>
      </CollapsibleSection>

      {/* Independent Particle Animation Layer */}
      <CollapsibleSection
        title="Partikel Animasi"
        subtitle="20 animasi partikel reaktif"
        icon={<Sparkles className="h-3.5 w-3.5" />}
        badge={
          <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono-num text-[10px] text-amber-300">
            {PARTICLE_TYPES.filter((p) => p.id !== "none").length}
          </span>
        }
        defaultOpen={false}
        bodyClassName="space-y-3"
      >
        <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
          {PARTICLE_TYPES.map((pt) => {
            const active = state.particleType === pt.id;
            return (
              <button
                key={pt.id}
                type="button"
                title={pt.subtitle}
                aria-pressed={active}
                onClick={() => onUpdate({ particleType: pt.id })}
                className={`rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                  active
                    ? "border-amber-500/60 bg-amber-500/10 text-amber-200"
                    : "border-zinc-800/80 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700"
                }`}
              >
                <div className="truncate text-[11px] font-medium">{pt.label}</div>
                <div className="truncate text-[9px] text-zinc-500">{pt.subtitle}</div>
              </button>
            );
          })}
        </div>

        {state.particleType !== "none" && (
          <div className="space-y-3 pt-1">
            <label className="flex items-center justify-between gap-2 rounded-md border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-2 text-xs text-zinc-300">
              <div>
                <span className="block font-medium">Warna Partikel Ikuti Tema</span>
                <span className="block text-[10px] text-zinc-500">
                  Otomatis selaras dengan warna aksen studio
                </span>
              </div>
              <input
                type="checkbox"
                aria-label="Warna partikel ikuti warna tema"
                checked={Boolean(state.particleUseThemeColor)}
                onChange={(e) => onUpdate({ particleUseThemeColor: e.target.checked })}
                className="h-4 w-4 shrink-0 accent-amber-500"
              />
            </label>
            <SliderField
              label="Kepadatan Partikel"
              valueLabel={`${state.particleDensity}`}
              min={20}
              max={220}
              step={5}
              value={state.particleDensity}
              onChange={(v) => onUpdate({ particleDensity: v })}
            />
            <SliderField
              label="Kecepatan Partikel"
              valueLabel={`${state.particleSpeed.toFixed(2)}×`}
              min={0.2}
              max={2.4}
              step={0.05}
              value={state.particleSpeed}
              onChange={(v) => onUpdate({ particleSpeed: v })}
            />
          </div>
        )}
      </CollapsibleSection>

      {/* Color Scheme */}
      <CollapsibleSection
        title="Skema Warna Spektrum"
        subtitle="Solid, gradien & rainbow"
        icon={<Palette className="h-3.5 w-3.5" />}
        defaultOpen={false}
        bodyClassName="space-y-3"
      >
        <div className="grid grid-cols-4 gap-1 rounded-md border border-zinc-800 bg-zinc-950 p-0.5">
          {COLOR_MODES.map((cm) => {
            const active = state.colorMode === cm.id;
            return (
              <button
                key={cm.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdate({ colorMode: cm.id })}
                className={`rounded py-1.5 text-[11px] font-medium transition-colors ${
                  active ? "bg-zinc-800 text-amber-200" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {cm.label}
              </button>
            );
          })}
        </div>

        {state.colorMode !== "rainbow" && (
          <div className="grid grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="block text-[11px] text-zinc-400">Primer</span>
              <input
                type="color"
                value={state.colorPrimary}
                onChange={(e) => onUpdate({ colorPrimary: e.target.value })}
                className="h-8 w-full cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5"
              />
            </label>
            {(state.colorMode === "gradient2" || state.colorMode === "gradient3") && (
              <label className="space-y-1">
                <span className="block text-[11px] text-zinc-400">Sekunder</span>
                <input
                  type="color"
                  value={state.colorSecondary}
                  onChange={(e) => onUpdate({ colorSecondary: e.target.value })}
                  className="h-8 w-full cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5"
                />
              </label>
            )}
            {state.colorMode === "gradient3" && (
              <label className="space-y-1">
                <span className="block text-[11px] text-zinc-400">Tersier</span>
                <input
                  type="color"
                  value={state.colorTertiary}
                  onChange={(e) => onUpdate({ colorTertiary: e.target.value })}
                  className="h-8 w-full cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5"
                />
              </label>
            )}
          </div>
        )}
      </CollapsibleSection>

      {/* Geometry & Glow Sliders */}
      <CollapsibleSection
        title="Detail Spektrum"
        subtitle="Posisi, bloom, ketebalan & radius"
        icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
        defaultOpen={true}
        bodyClassName="space-y-3.5"
      >
        <PositionOffsetControls
          title="Posisi Spektrum"
          offsetX={state.visualizerOffsetX ?? 0}
          offsetY={state.visualizerOffsetY ?? 0}
          onChangeX={(v) => onUpdate({ visualizerOffsetX: v })}
          onChangeY={(v) => onUpdate({ visualizerOffsetY: v })}
          onReset={() => onUpdate({ visualizerOffsetX: 0, visualizerOffsetY: 0 })}
          testIdPrefix="visualizer"
          centerHint="0% menempatkan spektrum tepat di tengah bingkai video."
        />
        <SliderField
          label="Outer Glow / Bloom"
          valueLabel={`${Math.round(state.glowIntensity * 100)}%`}
          min={0}
          max={1}
          step={0.02}
          value={state.glowIntensity}
          onChange={(v) => onUpdate({ glowIntensity: v })}
        />

        <SliderField
          label="Ketebalan Garis / Batang"
          valueLabel={`${state.barThickness.toFixed(1)} px`}
          min={1}
          max={8}
          step={0.1}
          value={state.barThickness}
          onChange={(v) => onUpdate({ barThickness: v })}
        />

        {(state.visualizerMode === "radial" ||
          state.visualizerMode === "radial_dust" ||
          state.visualizerMode === "orbit_rings" ||
          state.visualizerMode === "pulse_sphere" ||
          state.visualizerMode === "prism_tunnel" ||
          state.visualizerMode === "kaleidoscope" ||
          state.visualizerMode === "jedag_jedug" ||
          state.visualizerMode === "vinyl") && (
          <SliderField
            label="Radius Lingkaran"
            valueLabel={`${Math.round(state.radialRadius * 100)}%`}
            min={0.65}
            max={1.3}
            step={0.01}
            value={state.radialRadius}
            onChange={(v) => onUpdate({ radialRadius: v })}
          />
        )}

        {state.visualizerMode === "bars" && (
          <label className="flex items-center justify-between gap-2 text-xs text-zinc-300">
            <span>Mode Cermin (Mirror)</span>
            <input
              type="checkbox"
              checked={state.mirrorBars}
              onChange={(e) => onUpdate({ mirrorBars: e.target.checked })}
              className="h-4 w-4 accent-amber-500"
            />
          </label>
        )}
      </CollapsibleSection>
    </div>
  );
}

interface SliderFieldProps {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}

export function SliderField({
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
}: SliderFieldProps) {
  return (
    <label className="block space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-zinc-300">{label}</span>
        <span className="font-mono-num text-[11px] text-zinc-400">{valueLabel}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider"
      />
    </label>
  );
}
