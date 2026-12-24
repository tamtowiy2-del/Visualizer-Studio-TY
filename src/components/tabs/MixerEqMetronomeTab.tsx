import { useRef, useState } from "react";
import {
  Activity,
  Gauge,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sliders,
  Volume2,
} from "lucide-react";
import {
  EQ_BAND_FREQUENCIES,
  EQ_BAND_LABELS,
  EQ_PRESETS_10,
  METRONOME_SOUNDS,
  METRONOME_SUBDIVISIONS,
  REVERB_ROOMS,
  TIME_SIGNATURES,
  buildEqCurvePath,
  clampBpm,
  computeTapTempoBpm,
  createDefaultBeatAccents,
  type MetronomeSound,
  type MetronomeSubdivision,
  type ReverbRoomType,
} from "../../audio/audioMath";
import type { AudioMeterLevels, StudioState } from "../../types/studio";
import { CollapsibleSection } from "../CollapsibleSection";
import { SliderField } from "./VisualTab";

interface MixerEqMetronomeTabProps {
  state: StudioState;
  meterLevels: AudioMeterLevels;
  volume: number;
  isMuted: boolean;
  isMetroPlaying: boolean;
  activeBeat: number;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleMetronome: () => void;
  onUpdate: (patch: Partial<StudioState>) => void;
}

type ConsoleSection = "mixer" | "eq" | "metronome";

export function MixerEqMetronomeTab({
  state,
  meterLevels,
  volume,
  isMuted,
  isMetroPlaying,
  activeBeat,
  onVolumeChange,
  onToggleMute,
  onToggleMetronome,
  onUpdate,
}: MixerEqMetronomeTabProps) {
  const [section, setSection] = useState<ConsoleSection>("mixer");
  const tapTimesRef = useRef<number[]>([]);

  const peakLPct = Math.round(Math.min(1, meterLevels.peakL ?? meterLevels.bass) * 100);
  const peakRPct = Math.round(Math.min(1, meterLevels.peakR ?? meterLevels.treble) * 100);
  const compGrDb = Math.min(0, meterLevels.compReductionDb ?? 0);
  const compGrPct = Math.min(100, Math.round((Math.abs(compGrDb) / 24) * 100));

  const timeSigDef =
    TIME_SIGNATURES.find((t) => t.label === state.metroTimeSig) ?? TIME_SIGNATURES[2];
  const accents =
    state.metroAccents.length === timeSigDef.beatsPerBar
      ? state.metroAccents
      : createDefaultBeatAccents(timeSigDef.beatsPerBar);

  const handleEqBandChange = (bandIndex: number, dbValue: number) => {
    const next = [...state.eqBands10] as StudioState["eqBands10"];
    next[bandIndex] = dbValue;
    onUpdate({ eqBands10: next });
  };

  const handleResetEq = () => {
    onUpdate({
      eqBands10: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      eqLowCutHz: 20,
      eqHighCutHz: 20000,
    });
  };

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    if (recent.length > 6) recent.shift();
    tapTimesRef.current = recent;
    const computed = computeTapTempoBpm(recent);
    if (computed !== null) {
      onUpdate({ metroBpm: computed });
    }
  };

  const handleCycleAccent = (beatIdx: number) => {
    const next = [...accents];
    // 2 (Strong) -> 1 (Normal) -> 0 (Mute) -> 2 (Strong)
    next[beatIdx] = next[beatIdx] === 2 ? 1 : next[beatIdx] === 1 ? 0 : 2;
    onUpdate({ metroAccents: next });
  };

  const handleResetMixer = () => {
    onUpdate({
      mixerBypassFx: false,
      mixerPreGainDb: 0,
      mixerPan: 0,
      mixerStereoWidth: 1,
      compEnabled: false,
      compThresholdDb: -18,
      compRatio: 3,
      compAttackSec: 0.015,
      compReleaseSec: 0.22,
      reverbEnabled: false,
      reverbRoom: "studio",
      reverbMix: 0.22,
      delayEnabled: false,
      delayTimeMs: 280,
      delayFeedback: 0.28,
      delayMix: 0.18,
    });
    onVolumeChange(0.85);
  };

  const eqCurvePath = buildEqCurvePath(state.eqBands10, 296, 72, 10, 10);

  return (
    <div className="space-y-4">
      {/* Sub-navigation: Mixer / Equalizer / Metronom */}
      <div
        role="group"
        aria-label="Submenu Audio Console"
        className="grid grid-cols-3 gap-1 rounded-md border border-zinc-800 bg-zinc-950 p-0.5"
      >
        <button
          type="button"
          aria-pressed={section === "mixer"}
          onClick={() => setSection("mixer")}
          className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-[11px] font-medium transition-colors ${
            section === "mixer"
              ? "bg-zinc-800 text-amber-200"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Sliders className="h-3 w-3" />
          <span>Mixer</span>
        </button>
        <button
          type="button"
          aria-pressed={section === "eq"}
          onClick={() => setSection("eq")}
          className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-[11px] font-medium transition-colors ${
            section === "eq"
              ? "bg-zinc-800 text-amber-200"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Activity className="h-3 w-3" />
          <span>EQ 10-Band</span>
        </button>
        <button
          type="button"
          aria-pressed={section === "metronome"}
          onClick={() => setSection("metronome")}
          className={`inline-flex items-center justify-center gap-1 rounded py-1.5 text-[11px] font-medium transition-colors ${
            section === "metronome"
              ? "bg-zinc-800 text-amber-200"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Gauge className="h-3 w-3" />
          <span>Metronom</span>
        </button>
      </div>

      {/* Live Stereo Peak Output Meter (Always Visible) */}
      <section className="space-y-2 rounded-lg border border-zinc-800/90 bg-zinc-950/70 p-2.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-semibold uppercase tracking-wider text-zinc-400">
            Output Stereo Peak
          </span>
          <label className="flex items-center gap-1.5 text-zinc-400">
            <input
              type="checkbox"
              checked={state.mixerBypassFx}
              onChange={(e) => onUpdate({ mixerBypassFx: e.target.checked })}
              className="h-3 w-3 accent-amber-500"
            />
            <span className={state.mixerBypassFx ? "text-amber-300" : ""}>Bypass FX</span>
          </label>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="w-3 font-mono-num text-[10px] text-zinc-500">L</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full rounded-full transition-[width] duration-75 ${
                  peakLPct > 90 ? "bg-red-500" : peakLPct > 72 ? "bg-amber-400" : "bg-emerald-400"
                }`}
                style={{ width: `${peakLPct}%` }}
              />
            </div>
            <span className="w-8 text-right font-mono-num text-[10px] text-zinc-400">{peakLPct}%</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 font-mono-num text-[10px] text-zinc-500">R</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800">
              <div
                className={`h-full rounded-full transition-[width] duration-75 ${
                  peakRPct > 90 ? "bg-red-500" : peakRPct > 72 ? "bg-amber-400" : "bg-emerald-400"
                }`}
                style={{ width: `${peakRPct}%` }}
              />
            </div>
            <span className="w-8 text-right font-mono-num text-[10px] text-zinc-400">{peakRPct}%</span>
          </div>
        </div>
      </section>

      {/* SECTION 1: AUDIO MIXER */}
      {section === "mixer" && (
        <div className="space-y-3">
          <CollapsibleSection
            title="Channel Strip & Master"
            subtitle="Volume, trim, pan & stereo width"
            icon={<Volume2 className="h-3.5 w-3.5" />}
            defaultOpen={true}
            rightSlot={
              <button
                type="button"
                onClick={handleResetMixer}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-zinc-400 hover:bg-zinc-800 hover:text-amber-200"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                <span>Reset</span>
              </button>
            }
            bodyClassName="space-y-3"
          >

            <SliderField
              label="Master Volume (Boost hingga 150%)"
              valueLabel={isMuted ? "Mute" : `${Math.round(volume * 100)}%`}
              min={0}
              max={1.5}
              step={0.01}
              value={isMuted ? 0 : volume}
              onChange={(v) => onVolumeChange(v)}
            />

            <button
              type="button"
              aria-pressed={isMuted}
              onClick={onToggleMute}
              className={`h-7 w-full rounded border text-[11px] font-medium transition-colors ${
                isMuted
                  ? "border-red-500/60 bg-red-500/15 text-red-200"
                  : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600"
              }`}
            >
              {isMuted ? "Suara Dibisukan — Klik untuk Aktifkan" : "Mute Master Output"}
            </button>

            <SliderField
              label="Pre-Gain (Input Trim)"
              valueLabel={`${state.mixerPreGainDb > 0 ? "+" : ""}${state.mixerPreGainDb.toFixed(1)} dB`}
              min={-12}
              max={12}
              step={0.5}
              value={state.mixerPreGainDb}
              onChange={(v) => onUpdate({ mixerPreGainDb: v })}
            />

            <div className="space-y-1">
              <SliderField
                label="Stereo Pan (L / R)"
                valueLabel={
                  Math.abs(state.mixerPan) < 0.03
                    ? "Center"
                    : state.mixerPan < 0
                      ? `L ${Math.round(Math.abs(state.mixerPan) * 100)}%`
                      : `R ${Math.round(state.mixerPan * 100)}%`
                }
                min={-1}
                max={1}
                step={0.02}
                value={state.mixerPan}
                onChange={(v) => onUpdate({ mixerPan: v })}
              />
            </div>

            <SliderField
              label="Lebar Stereo (Mono ↔ Stereo)"
              valueLabel={
                state.mixerStereoWidth <= 0.02
                  ? "Mono"
                  : `${Math.round(state.mixerStereoWidth * 100)}%`
              }
              min={0}
              max={1}
              step={0.02}
              value={state.mixerStereoWidth}
              onChange={(v) => onUpdate({ mixerStereoWidth: v })}
            />
          </CollapsibleSection>

          {/* Dynamics Compressor / Limiter */}
          <CollapsibleSection
            title="Compressor / Limiter"
            subtitle="Kontrol dinamika & peak audio"
            defaultOpen={state.compEnabled}
            rightSlot={
              <input
                type="checkbox"
                checked={state.compEnabled}
                onChange={(e) => onUpdate({ compEnabled: e.target.checked })}
                className="h-3.5 w-3.5 accent-amber-500"
              />
            }
            bodyClassName="space-y-2.5"
          >

            {state.compEnabled && (
              <div className="space-y-2.5 pt-1">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-zinc-400">
                    <span>Gain Reduction</span>
                    <span className="font-mono-num text-amber-300">{compGrDb.toFixed(1)} dB</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-[width] duration-75"
                      style={{ width: `${compGrPct}%` }}
                    />
                  </div>
                </div>

                <SliderField
                  label="Threshold"
                  valueLabel={`${state.compThresholdDb} dB`}
                  min={-48}
                  max={0}
                  step={1}
                  value={state.compThresholdDb}
                  onChange={(v) => onUpdate({ compThresholdDb: v })}
                />
                <SliderField
                  label="Ratio"
                  valueLabel={`${state.compRatio}:1`}
                  min={1}
                  max={20}
                  step={0.5}
                  value={state.compRatio}
                  onChange={(v) => onUpdate({ compRatio: v })}
                />
                <SliderField
                  label="Attack"
                  valueLabel={`${Math.round(state.compAttackSec * 1000)} ms`}
                  min={0.001}
                  max={0.25}
                  step={0.002}
                  value={state.compAttackSec}
                  onChange={(v) => onUpdate({ compAttackSec: v })}
                />
                <SliderField
                  label="Release"
                  valueLabel={`${Math.round(state.compReleaseSec * 1000)} ms`}
                  min={0.05}
                  max={1.0}
                  step={0.01}
                  value={state.compReleaseSec}
                  onChange={(v) => onUpdate({ compReleaseSec: v })}
                />
              </div>
            )}
          </CollapsibleSection>

          {/* Reverb / Ambience */}
          <CollapsibleSection
            title="Stereo Reverb / Ruang"
            subtitle="15 karakter ruang stereo akustik"
            badge={
              <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono-num text-[10px] text-amber-300">
                {REVERB_ROOMS.length}
              </span>
            }
            defaultOpen={state.reverbEnabled}
            rightSlot={
              <input
                type="checkbox"
                checked={state.reverbEnabled}
                onChange={(e) => onUpdate({ reverbEnabled: e.target.checked })}
                className="h-3.5 w-3.5 accent-amber-500"
              />
            }
            bodyClassName="space-y-2.5"
          >

            {state.reverbEnabled && (
              <div className="space-y-2.5 pt-1">
                <div
                  data-testid="reverb-rooms-grid"
                  className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3"
                >
                  {REVERB_ROOMS.map((room) => (
                    <button
                      key={room.id}
                      type="button"
                      title={`${room.label} (${room.decay.toFixed(2)}s)`}
                      aria-pressed={state.reverbRoom === room.id}
                      onClick={() => onUpdate({ reverbRoom: room.id as ReverbRoomType })}
                      className={`rounded border px-2 py-1.5 text-left text-[11px] font-medium transition-colors ${
                        state.reverbRoom === room.id
                          ? "border-amber-500/70 bg-amber-500/12 text-amber-200"
                          : "border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700"
                      }`}
                    >
                      <span className="block truncate">{room.label}</span>
                      <span className="block font-mono-num text-[9px] text-zinc-500">
                        {room.decay.toFixed(2)}s
                      </span>
                    </button>
                  ))}
                </div>
                <SliderField
                  label="Wet Mix"
                  valueLabel={`${Math.round(state.reverbMix * 100)}%`}
                  min={0}
                  max={0.85}
                  step={0.01}
                  value={state.reverbMix}
                  onChange={(v) => onUpdate({ reverbMix: v })}
                />
              </div>
            )}
          </CollapsibleSection>

          {/* Echo / Delay */}
          <CollapsibleSection
            title="Echo / Delay"
            subtitle="Pengulangan tempo & feedback"
            defaultOpen={state.delayEnabled}
            rightSlot={
              <input
                type="checkbox"
                checked={state.delayEnabled}
                onChange={(e) => onUpdate({ delayEnabled: e.target.checked })}
                className="h-3.5 w-3.5 accent-amber-500"
              />
            }
            bodyClassName="space-y-2.5"
          >

            {state.delayEnabled && (
              <div className="space-y-2.5 pt-1">
                <SliderField
                  label="Delay Time"
                  valueLabel={`${state.delayTimeMs} ms`}
                  min={40}
                  max={1000}
                  step={10}
                  value={state.delayTimeMs}
                  onChange={(v) => onUpdate({ delayTimeMs: v })}
                />
                <SliderField
                  label="Feedback"
                  valueLabel={`${Math.round(state.delayFeedback * 100)}%`}
                  min={0}
                  max={0.78}
                  step={0.01}
                  value={state.delayFeedback}
                  onChange={(v) => onUpdate({ delayFeedback: v })}
                />
                <SliderField
                  label="Wet Mix"
                  valueLabel={`${Math.round(state.delayMix * 100)}%`}
                  min={0}
                  max={0.75}
                  step={0.01}
                  value={state.delayMix}
                  onChange={(v) => onUpdate({ delayMix: v })}
                />
              </div>
            )}
          </CollapsibleSection>
        </div>
      )}

      {/* SECTION 2: 10-BAND GRAPHIC EQUALIZER */}
      {section === "eq" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
              <input
                type="checkbox"
                checked={state.eqEnabled}
                onChange={(e) => onUpdate({ eqEnabled: e.target.checked })}
                className="h-4 w-4 accent-amber-500"
              />
              <span>Aktifkan Equalizer 10-Band</span>
            </label>
            <button
              type="button"
              onClick={handleResetEq}
              className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-[10px] text-zinc-300 hover:border-zinc-600"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>Flat</span>
            </button>
          </div>

          {/* Live EQ Response Curve SVG */}
          <div className="rounded-lg border border-zinc-800/90 bg-zinc-950 p-2">
            <svg viewBox="0 0 296 72" className="h-[72px] w-full">
              <line x1="8" y1="36" x2="288" y2="36" stroke="#27272a" strokeDasharray="3 3" />
              <line x1="8" y1="10" x2="288" y2="10" stroke="#18181b" />
              <line x1="8" y1="62" x2="288" y2="62" stroke="#18181b" />
              <path
                d={eqCurvePath}
                fill="none"
                stroke={state.eqEnabled ? "#f59e0b" : "#52525b"}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
            <div className="mt-1 flex justify-between px-1 font-mono-num text-[9px] text-zinc-500">
              <span>+12 dB</span>
              <span>0 dB</span>
              <span>-12 dB</span>
            </div>
          </div>

          {/* 10 EQ Presets */}
          <div className="space-y-1.5">
            <span className="block text-[11px] text-zinc-400">Preset Equalizer (10)</span>
            <div className="grid grid-cols-2 gap-1.5">
              {EQ_PRESETS_10.map((preset) => {
                const active = preset.gains.every((g, i) => state.eqBands10[i] === g);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onUpdate({
                        eqEnabled: true,
                        eqBands10: [...preset.gains] as StudioState["eqBands10"],
                      })
                    }
                    className={`rounded border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                      active
                        ? "border-amber-500/70 bg-amber-500/12 text-amber-200"
                        : "border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 10 Parametric Band Sliders */}
          <div className="space-y-2 rounded-lg border border-zinc-800/80 bg-zinc-950/50 p-3">
            <span className="block text-[11px] font-medium text-zinc-300">
              Band Frekuensi (Hz)
            </span>
            <div className="space-y-2">
              {EQ_BAND_FREQUENCIES.map((freq, idx) => {
                const val = state.eqBands10[idx] ?? 0;
                return (
                  <div key={freq} className="flex items-center gap-2">
                    <span className="w-8 shrink-0 font-mono-num text-[10px] text-zinc-400">
                      {EQ_BAND_LABELS[idx]}
                    </span>
                    <input
                      type="range"
                      aria-label={`EQ ${EQ_BAND_LABELS[idx]} Hz`}
                      min={-12}
                      max={12}
                      step={0.5}
                      value={val}
                      onChange={(e) => handleEqBandChange(idx, Number(e.target.value))}
                      className="studio-slider flex-1"
                    />
                    <span
                      className={`w-11 shrink-0 text-right font-mono-num text-[10px] ${
                        val === 0 ? "text-zinc-500" : "text-amber-300"
                      }`}
                    >
                      {val > 0 ? `+${val.toFixed(1)}` : val.toFixed(1)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* High-Pass & Low-Pass Filters */}
          <CollapsibleSection
            title="Filter Frekuensi"
            subtitle="Low cut & high cut"
            defaultOpen={false}
            bodyClassName="space-y-2.5"
          >
            <SliderField
              label="Low Cut (High-Pass)"
              valueLabel={`${state.eqLowCutHz} Hz`}
              min={20}
              max={400}
              step={5}
              value={state.eqLowCutHz}
              onChange={(v) => onUpdate({ eqLowCutHz: v })}
            />
            <SliderField
              label="High Cut (Low-Pass)"
              valueLabel={
                state.eqHighCutHz >= 1000
                  ? `${(state.eqHighCutHz / 1000).toFixed(1)} kHz`
                  : `${state.eqHighCutHz} Hz`
              }
              min={2000}
              max={20000}
              step={200}
              value={state.eqHighCutHz}
              onChange={(v) => onUpdate({ eqHighCutHz: v })}
            />
          </CollapsibleSection>
        </div>
      )}

      {/* SECTION 3: STUDIO METRONOME */}
      {section === "metronome" && (
        <div className="space-y-4">
          {/* BPM Display & Controls */}
          <section className="space-y-3 rounded-lg border border-amber-500/30 bg-zinc-950/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-zinc-400">
                  Tempo Metronom
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span
                    data-testid="metronome-bpm-display"
                    className="font-mono-num text-3xl font-semibold text-amber-200"
                  >
                    {state.metroBpm}
                  </span>
                  <span className="text-xs text-zinc-400">BPM</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Kurangi BPM"
                  onClick={() => onUpdate({ metroBpm: clampBpm(state.metroBpm - 1) })}
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Tambah BPM"
                  onClick={() => onUpdate({ metroBpm: clampBpm(state.metroBpm + 1) })}
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <input
              type="range"
              aria-label="BPM Metronom"
              min={40}
              max={240}
              step={1}
              value={state.metroBpm}
              onChange={(e) => onUpdate({ metroBpm: clampBpm(Number(e.target.value)) })}
              className="studio-slider w-full"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onToggleMetronome}
                aria-pressed={isMetroPlaying}
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors ${
                  isMetroPlaying
                    ? "bg-red-500/85 text-white hover:bg-red-500"
                    : "bg-amber-600 text-zinc-950 hover:bg-amber-500"
                }`}
              >
                {isMetroPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5 fill-current" />
                    <span>Hentikan</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Mulai Klik</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleTapTempo}
                className="h-9 rounded-md border border-amber-500/40 bg-amber-500/10 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/20"
              >
                Tap Tempo
              </button>
            </div>
          </section>

          {/* Beat Accent Pattern Grid */}
          <section className="space-y-2.5 rounded-lg border border-zinc-800/80 bg-zinc-950/40 p-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-zinc-300">Pola Aksen Ketukan</span>
              <span className="text-[10px] text-zinc-500">Klik: Kuat / Biasa / Mute</span>
            </div>
            <div
              className={`grid gap-1.5 ${
                timeSigDef.beatsPerBar <= 6 ? "grid-cols-6" : "grid-cols-6"
              }`}
              style={{
                gridTemplateColumns: `repeat(${Math.min(6, timeSigDef.beatsPerBar)}, minmax(0, 1fr))`,
              }}
            >
              {accents.map((level, idx) => {
                const isNow = isMetroPlaying && activeBeat === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Ketukan ${idx + 1} ${level === 2 ? "aksen kuat" : level === 1 ? "biasa" : "mute"}`}
                    onClick={() => handleCycleAccent(idx)}
                    className={`flex h-10 flex-col items-center justify-center rounded-md border font-mono-num text-[11px] font-semibold transition-all ${
                      isNow
                        ? "scale-105 border-amber-300 bg-amber-500 text-zinc-950 shadow-md shadow-amber-500/40"
                        : level === 2
                          ? "border-amber-500/70 bg-amber-500/20 text-amber-200"
                          : level === 1
                            ? "border-zinc-700 bg-zinc-900 text-zinc-300"
                            : "border-zinc-800/70 bg-zinc-950 text-zinc-600 line-through"
                    }`}
                  >
                    <span>{idx + 1}</span>
                    <span className="text-[8px] font-normal">
                      {level === 2 ? "••" : level === 1 ? "•" : "—"}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Time Signature & Subdivision */}
          <CollapsibleSection
            title="Birama, Subdivisi & Suara"
            subtitle="Time signature, klik & count-in"
            defaultOpen={false}
            bodyClassName="space-y-3"
          >
            <div className="space-y-1.5">
              <span className="block text-[11px] text-zinc-400">Birama (Time Signature)</span>
              <div className="grid grid-cols-4 gap-1.5">
                {TIME_SIGNATURES.map((ts) => (
                  <button
                    key={ts.label}
                    type="button"
                    aria-pressed={state.metroTimeSig === ts.label}
                    onClick={() =>
                      onUpdate({
                        metroTimeSig: ts.label,
                        metroAccents: createDefaultBeatAccents(ts.beatsPerBar),
                      })
                    }
                    className={`rounded border py-1.5 font-mono-num text-[11px] font-medium transition-colors ${
                      state.metroTimeSig === ts.label
                        ? "border-amber-500/70 bg-amber-500/15 text-amber-200"
                        : "border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700"
                    }`}
                  >
                    {ts.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] text-zinc-400">Subdivisi Ketukan</span>
              <div className="grid grid-cols-4 gap-1.5">
                {METRONOME_SUBDIVISIONS.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    title={sub.label}
                    aria-pressed={state.metroSubdivision === sub.id}
                    onClick={() => onUpdate({ metroSubdivision: sub.id as MetronomeSubdivision })}
                    className={`rounded border py-1.5 font-mono-num text-[11px] font-medium transition-colors ${
                      state.metroSubdivision === sub.id
                        ? "border-amber-500/70 bg-amber-500/15 text-amber-200"
                        : "border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700"
                    }`}
                  >
                    {sub.short}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] text-zinc-400">Suara Metronom</span>
              <div className="grid grid-cols-2 gap-1.5">
                {METRONOME_SOUNDS.map((snd) => (
                  <button
                    key={snd.id}
                    type="button"
                    aria-pressed={state.metroSound === snd.id}
                    onClick={() => onUpdate({ metroSound: snd.id as MetronomeSound })}
                    className={`rounded border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                      state.metroSound === snd.id
                        ? "border-amber-500/70 bg-amber-500/15 text-amber-200"
                        : "border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700"
                    }`}
                  >
                    {snd.label}
                  </button>
                ))}
              </div>
            </div>

            <SliderField
              label="Volume Metronom"
              valueLabel={`${Math.round(state.metroVolume * 100)}%`}
              min={0}
              max={1}
              step={0.01}
              value={state.metroVolume}
              onChange={(v) => onUpdate({ metroVolume: v })}
            />

            <label className="block space-y-1">
              <span className="text-[11px] text-zinc-400">Count-In Sebelum Lagu Dimulai</span>
              <select
                value={state.metroCountInBars}
                onChange={(e) =>
                  onUpdate({ metroCountInBars: Number(e.target.value) as 0 | 1 | 2 })
                }
                className="h-8 w-full rounded border border-zinc-800 bg-zinc-950 px-2 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
              >
                <option value={0}>Mati (Langsung Putar)</option>
                <option value={1}>1 Bar Hitung Mundur</option>
                <option value={2}>2 Bar Hitung Mundur</option>
              </select>
            </label>

            <div className="space-y-2 border-t border-zinc-800/70 pt-2">
              <label className="flex items-center justify-between gap-2 text-xs text-zinc-300">
                <span>Sinkron Otomatis Saat Lagu Play</span>
                <input
                  type="checkbox"
                  checked={state.metroSyncPlayback}
                  onChange={(e) => onUpdate({ metroSyncPlayback: e.target.checked })}
                  className="h-4 w-4 accent-amber-500"
                />
              </label>

              <label className="flex items-center justify-between gap-2 text-xs text-zinc-300">
                <span>Ikutkan Klik ke Rekaman Video</span>
                <input
                  type="checkbox"
                  checked={state.metroIncludeInExport}
                  onChange={(e) => onUpdate({ metroIncludeInExport: e.target.checked })}
                  className="h-4 w-4 accent-amber-500"
                />
              </label>
            </div>
          </CollapsibleSection>
        </div>
      )}
    </div>
  );
}
