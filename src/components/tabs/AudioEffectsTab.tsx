import { Activity, AudioWaveform, Disc3 } from "lucide-react";
import { BG_BEAT_MOTIONS, FFT_SIZES, LOGO_BEAT_MOTIONS } from "../../constants/presets";
import type { AudioMeterLevels, FftSizeOption, StudioState } from "../../types/studio";
import { CollapsibleSection } from "../CollapsibleSection";
import { SliderField } from "./VisualTab";

interface AudioEffectsTabProps {
  state: StudioState;
  meterLevels: AudioMeterLevels;
  onUpdate: (patch: Partial<StudioState>) => void;
}

export function AudioEffectsTab({ state, meterLevels, onUpdate }: AudioEffectsTabProps) {
  const bassPct = Math.round(meterLevels.bass * 100);
  const vocalPct = Math.round(meterLevels.vocal * 100);
  const treblePct = Math.round(meterLevels.treble * 100);

  return (
    <div className="space-y-3">
      {/* Real-Time Frequency Meter */}
      <CollapsibleSection
        title="Monitor Frekuensi"
        subtitle="Pantauan bass, vokal & treble real-time"
        icon={<Activity className="h-3.5 w-3.5" />}
        defaultOpen={true}
        bodyClassName="space-y-2.5"
      >
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-zinc-400">Bass</span>
            <span className="font-mono-num text-zinc-300">{bassPct}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-amber-500 transition-[width] duration-75"
              style={{ width: `${bassPct}%` }}
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-zinc-400">Vokal (Mid)</span>
            <span className="font-mono-num text-zinc-300">{vocalPct}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-emerald-400 transition-[width] duration-75"
              style={{ width: `${vocalPct}%` }}
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-zinc-400">Treble</span>
            <span className="font-mono-num text-zinc-300">{treblePct}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-sky-400 transition-[width] duration-75"
              style={{ width: `${treblePct}%` }}
            />
          </div>
        </div>

        <p className="rounded-md border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-2 text-[10px] leading-relaxed text-zinc-400">
          Pengaturan <span className="font-medium text-amber-200">Audio Mixer, EQ 10-Band, Compressor, Reverb, Delay & Metronom</span> tersedia lengkap di tab <span className="font-medium text-zinc-200">Mixer</span>.
        </p>
      </CollapsibleSection>

      {/* Drum-Bass Beat Motion & Sensitivity */}
      <CollapsibleSection
        title="Gerak Drum Bass & Bit Musik"
        subtitle="Kick, snare & respon Jedag Jedug"
        icon={<Disc3 className="h-3.5 w-3.5" />}
        variant="accent"
        defaultOpen={true}
        bodyClassName="space-y-3.5"
      >
        <p className="text-[11px] leading-relaxed text-zinc-400">
          Background, logo & visualizer otomatis mendeteksi hentakan kick dan snare agar bergerak presisi mengikuti bit musik.
        </p>

        <SliderField
          label="Sensitivitas Bit Musik"
          valueLabel={`${Math.round((state.beatSensitivity ?? 1.15) * 100)}%`}
          min={0.5}
          max={2.5}
          step={0.05}
          value={state.beatSensitivity ?? 1.15}
          onChange={(v) => onUpdate({ beatSensitivity: v })}
        />

        {/* Background Beat Motion (15) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-300">
              Gerakan Background
            </span>
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono-num text-[10px] text-amber-300">
              {BG_BEAT_MOTIONS.length}
            </span>
          </div>
          <div
            data-testid="bg-beat-motions-grid"
            className="grid max-h-52 grid-cols-3 gap-1.5 overflow-y-auto pr-1"
          >
            {BG_BEAT_MOTIONS.map((opt) => {
              const active = state.bgBeatMotion === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onUpdate({
                      bgBeatMotion: opt.id,
                      bassPulseBackground: opt.id !== "none",
                    })
                  }
                  className={`min-h-8 rounded-md border px-1.5 py-1 text-[10px] font-medium leading-tight transition-colors ${
                    active
                      ? "border-amber-500/70 bg-amber-500/10 text-amber-200"
                      : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Logo Beat Motion (15) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-zinc-300">
              Gerakan Logo / Emblem
            </span>
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono-num text-[10px] text-amber-300">
              {LOGO_BEAT_MOTIONS.length}
            </span>
          </div>
          <div
            data-testid="logo-beat-motions-grid"
            className="grid max-h-52 grid-cols-3 gap-1.5 overflow-y-auto pr-1"
          >
            {LOGO_BEAT_MOTIONS.map((opt) => {
              const active = state.logoBeatMotion === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onUpdate({
                      logoBeatMotion: opt.id,
                      bassPulseLogo: opt.id !== "none",
                    })
                  }
                  className={`min-h-8 rounded-md border px-1.5 py-1 text-[10px] font-medium leading-tight transition-colors ${
                    active
                      ? "border-amber-500/70 bg-amber-500/10 text-amber-200"
                      : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex items-center justify-between gap-2 text-xs text-zinc-300">
          <span>Pendaran Tepi Kanvas</span>
          <input
            type="checkbox"
            checked={state.bassPulseEdge}
            onChange={(e) => onUpdate({ bassPulseEdge: e.target.checked })}
            className="h-4 w-4 accent-amber-500"
          />
        </label>

        <SliderField
          label="Intensitas Gerakan Drum Bass"
          valueLabel={`${Math.round(state.beatMotionIntensity * 100)}%`}
          min={0.2}
          max={2.0}
          step={0.05}
          value={state.beatMotionIntensity}
          onChange={(v) => onUpdate({ beatMotionIntensity: v })}
        />

        <SliderField
          label="Intensitas Zoom Pulse"
          valueLabel={`1.00 – ${(1 + state.bassPulseStrength).toFixed(2)}×`}
          min={0}
          max={0.12}
          step={0.005}
          value={state.bassPulseStrength}
          onChange={(v) => onUpdate({ bassPulseStrength: v })}
        />
      </CollapsibleSection>

      {/* AnalyserNode Settings */}
      <CollapsibleSection
        title="Web Audio Analyser"
        subtitle="FFT size, smoothing & gain pita"
        icon={<AudioWaveform className="h-3.5 w-3.5" />}
        defaultOpen={false}
        bodyClassName="space-y-3.5"
      >
        <div className="space-y-1.5">
          <span className="block text-[11px] text-zinc-400">FFT Size (Resolusi Frekuensi)</span>
          <div className="grid grid-cols-3 gap-1.5">
            {FFT_SIZES.map((size) => {
              const active = state.fftSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdate({ fftSize: size as FftSizeOption })}
                  className={`h-8 rounded-md border font-mono-num text-xs font-medium transition-colors ${
                    active
                      ? "border-amber-500/70 bg-amber-500/10 text-amber-200"
                      : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700"
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-zinc-500">
            Nilai 512 ideal untuk balada lambat yang mengalir; 256 lebih responsif untuk Jedag Jedug.
          </p>
        </div>

        <SliderField
          label="Smoothing Time Constant"
          valueLabel={state.smoothing.toFixed(2)}
          min={0}
          max={0.95}
          step={0.01}
          value={state.smoothing}
          onChange={(v) => onUpdate({ smoothing: v })}
        />

        <SliderField
          label="Sensitivitas Bass (Frekuensi Rendah)"
          valueLabel={`${state.bassSensitivity.toFixed(2)}×`}
          min={0.4}
          max={2.2}
          step={0.05}
          value={state.bassSensitivity}
          onChange={(v) => onUpdate({ bassSensitivity: v })}
        />

        <SliderField
          label="Sensitivitas Treble (Frekuensi Tinggi)"
          valueLabel={`${state.trebleSensitivity.toFixed(2)}×`}
          min={0.4}
          max={2.2}
          step={0.05}
          value={state.trebleSensitivity}
          onChange={(v) => onUpdate({ trebleSensitivity: v })}
        />
      </CollapsibleSection>
    </div>
  );
}
