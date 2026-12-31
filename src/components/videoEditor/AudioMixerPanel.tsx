import React, { useState } from "react";
import { Sliders, Volume2, VolumeX, X } from "lucide-react";
import {
  createDefaultTrackAudioProcessing,
  createDefaultTrackMixer,
  type EditorTrack,
  type TrackAudioProcessing,
  type TrackMixerSettings,
} from "../../types/videoEditor";

interface MeterData {
  rms: number;
  peak: number;
  peakDb: number;
  clipping: boolean;
}

interface AudioMixerPanelProps {
  tracks: EditorTrack[];
  masterVolume: number;
  masterProcessing: TrackAudioProcessing;
  meters: {
    tracks: Record<string, MeterData>;
    master: MeterData;
  };
  onClose: () => void;
  onUpdateTrack: (trackId: string, updater: (t: EditorTrack) => EditorTrack) => void;
  onMasterVolumeChange: (v: number) => void;
  onMasterProcessingChange: (p: TrackAudioProcessing) => void;
}

function MeterBar({ meter }: { meter: MeterData }) {
  const pct = Math.max(0, Math.min(100, meter.peak * 100));
  const color =
    meter.clipping || pct > 90
      ? "bg-rose-500"
      : pct > 70
        ? "bg-amber-400"
        : "bg-emerald-400";
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="relative h-24 w-3 overflow-hidden rounded bg-zinc-950 ring-1 ring-zinc-800">
        <div
          className={`absolute bottom-0 left-0 right-0 transition-all duration-75 ${color}`}
          style={{ height: `${pct}%` }}
        />
      </div>
      <span className="font-mono text-[8px] text-zinc-400">
        {meter.peakDb <= -90 ? "-∞" : `${meter.peakDb.toFixed(0)}`}
      </span>
    </div>
  );
}

function DspSlider({
  label,
  value,
  min,
  max,
  step = 0.5,
  suffix = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block space-y-0.5">
      <div className="flex justify-between text-[9px]">
        <span className="text-zinc-400">{label}</span>
        <span className="font-mono text-zinc-200">
          {step >= 1 ? Math.round(value) : value.toFixed(2)}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 w-full cursor-pointer accent-emerald-500"
      />
    </label>
  );
}

export const AudioMixerPanel: React.FC<AudioMixerPanelProps> = ({
  tracks,
  masterVolume,
  masterProcessing,
  meters,
  onClose,
  onUpdateTrack,
  onMasterVolumeChange,
  onMasterProcessingChange,
}) => {
  const audioCapable = tracks.filter((t) => t.type === "audio" || t.type === "video");
  const [selectedId, setSelectedId] = useState<string>("master");

  const activeTrack = audioCapable.find((t) => t.id === selectedId);
  const activeProc = activeTrack
    ? (activeTrack.mixer?.processing ?? createDefaultTrackAudioProcessing())
    : masterProcessing;

  const patchTrackMixer = (trackId: string, partial: Partial<TrackMixerSettings>) => {
    onUpdateTrack(trackId, (t) => {
      const m = t.mixer ?? createDefaultTrackMixer();
      return { ...t, mixer: { ...m, ...partial } };
    });
  };

  const patchActiveProcessing = (partial: Partial<TrackAudioProcessing>) => {
    if (activeTrack) {
      const m = activeTrack.mixer ?? createDefaultTrackMixer();
      patchTrackMixer(activeTrack.id, { processing: { ...m.processing, ...partial } });
    } else {
      onMasterProcessingChange({ ...masterProcessing, ...partial });
    }
  };

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 max-h-[74dvh] overflow-y-auto border-t border-zinc-700 bg-zinc-950/98 shadow-2xl backdrop-blur-md"
      data-testid="ve-audio-mixer-panel"
    >
      <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-3 py-1.5">
        <div className="flex items-center gap-2 text-xs font-bold text-zinc-100">
          <Sliders className="h-3.5 w-3.5 text-emerald-400" />
          Audio Mixer & DSP Console
        </div>
        <button
          type="button"
          onClick={onClose}
          data-testid="ve-close-mixer-btn"
          className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 p-3 lg:grid-cols-[minmax(360px,1fr)_minmax(440px,1.15fr)]">
        {/* Channel Strips */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {audioCapable.map((track) => {
            const mixer = track.mixer ?? createDefaultTrackMixer();
            const meter = meters.tracks[track.id] ?? { rms: 0, peak: 0, peakDb: -96, clipping: false };
            const isSel = selectedId === track.id;
            return (
              <div
                key={track.id}
                onClick={() => setSelectedId(track.id)}
                data-testid={`ve-mixer-strip-${track.id}`}
                className={`flex w-36 shrink-0 cursor-pointer flex-col gap-1.5 rounded-lg border p-2 transition ${
                  isSel
                    ? "border-emerald-500/80 bg-zinc-900"
                    : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="truncate text-[10px] font-bold text-zinc-200">{track.name}</span>
                  <div className="flex gap-0.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateTrack(track.id, (t) => ({ ...t, muted: !t.muted }));
                      }}
                      className={`rounded px-1 text-[9px] font-bold ${
                        track.muted ? "bg-rose-600 text-white" : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateTrack(track.id, (t) => ({ ...t, solo: !t.solo }));
                      }}
                      className={`rounded px-1 text-[9px] font-bold ${
                        track.solo ? "bg-amber-500 text-zinc-950" : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      S
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <MeterBar meter={meter} />
                  <div className="flex-1 space-y-1.5">
                    <DspSlider label="Vol" value={mixer.volume} min={0} max={2} step={0.05} suffix="×" onChange={(v) => patchTrackMixer(track.id, { volume: v })} />
                    <DspSlider label="Gain" value={mixer.gainDb} min={-18} max={18} step={0.5} suffix="dB" onChange={(v) => patchTrackMixer(track.id, { gainDb: v })} />
                    <DspSlider label="Pan" value={mixer.pan} min={-1} max={1} step={0.05} onChange={(v) => patchTrackMixer(track.id, { pan: v })} />
                    <DspSlider label="Bal" value={mixer.balance} min={-1} max={1} step={0.05} onChange={(v) => patchTrackMixer(track.id, { balance: v })} />
                  </div>
                </div>
              </div>
            );
          })}

          {/* Master Bus Strip */}
          <div
            onClick={() => setSelectedId("master")}
            data-testid="ve-mixer-strip-master"
            className={`flex w-40 shrink-0 cursor-pointer flex-col gap-1.5 rounded-lg border p-2 transition ${
              selectedId === "master"
                ? "border-sky-500 bg-zinc-900"
                : "border-zinc-700 bg-zinc-900/70"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-sky-400 uppercase">Master</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMasterVolumeChange(masterVolume > 0 ? 0 : 1);
                }}
                className="text-zinc-400 hover:text-white"
              >
                {masterVolume <= 0 ? (
                  <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-sky-400" />
                )}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <MeterBar meter={meters.master} />
              <div className="flex-1 space-y-2">
                <DspSlider label="Master Vol" value={masterVolume} min={0} max={2} step={0.05} suffix="×" onChange={onMasterVolumeChange} />
                <div className="rounded bg-zinc-950 p-1.5 text-[9px] text-zinc-400 space-y-0.5">
                  <div>Comp: {masterProcessing.compressorEnabled ? "ON" : "OFF"}</div>
                  <div>Limiter: {masterProcessing.limiterEnabled ? "ON" : "OFF"}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* DSP Rack for Selected Track / Master */}
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-2.5 space-y-2">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-1">
            <span className="text-[10px] font-bold uppercase text-emerald-300">
              DSP: {activeTrack ? activeTrack.name : "Master Bus"}
            </span>
            <button
              type="button"
              onClick={() => patchActiveProcessing(createDefaultTrackAudioProcessing())}
              className="rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] text-zinc-300 hover:bg-zinc-700"
            >
              Reset
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 sm:gap-1.5">
            <DspSlider label="Bass" value={activeProc.bass} min={-12} max={12} step={1} suffix="dB" onChange={(v) => patchActiveProcessing({ bass: v })} />
            <DspSlider label="Low" value={activeProc.eqLow} min={-12} max={12} step={1} suffix="dB" onChange={(v) => patchActiveProcessing({ eqLow: v })} />
            <DspSlider label="Mid" value={activeProc.eqMid} min={-12} max={12} step={1} suffix="dB" onChange={(v) => patchActiveProcessing({ eqMid: v })} />
            <DspSlider label="High" value={activeProc.eqHigh} min={-12} max={12} step={1} suffix="dB" onChange={(v) => patchActiveProcessing({ eqHigh: v })} />
            <DspSlider label="Treble" value={activeProc.treble} min={-12} max={12} step={1} suffix="dB" onChange={(v) => patchActiveProcessing({ treble: v })} />
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-zinc-800 pt-1.5">
            <div className="space-y-1">
              <label className="flex items-center gap-1 text-[9px] font-semibold text-zinc-200">
                <input
                  type="checkbox"
                  checked={activeProc.compressorEnabled}
                  data-testid="ve-dsp-comp-toggle"
                  onChange={(e) => patchActiveProcessing({ compressorEnabled: e.target.checked })}
                  className="accent-emerald-500"
                />
                Compressor
              </label>
              <DspSlider label="Thresh" value={activeProc.compressorThreshold} min={-60} max={0} step={1} suffix="dB" onChange={(v) => patchActiveProcessing({ compressorThreshold: v })} />
              <DspSlider label="Ratio" value={activeProc.compressorRatio} min={1} max={20} step={1} suffix=":1" onChange={(v) => patchActiveProcessing({ compressorRatio: v })} />
            </div>
            <div className="space-y-1">
              <label className="flex items-center gap-1 text-[9px] font-semibold text-zinc-200">
                <input
                  type="checkbox"
                  checked={activeProc.limiterEnabled}
                  onChange={(e) => patchActiveProcessing({ limiterEnabled: e.target.checked })}
                  className="accent-emerald-500"
                />
                Limiter
              </label>
              <DspSlider label="Ceiling" value={activeProc.limiterThreshold} min={-24} max={0} step={0.5} suffix="dB" onChange={(v) => patchActiveProcessing({ limiterThreshold: v })} />
              <label className="flex items-center gap-1 text-[9px] font-semibold text-amber-300">
                <input
                  type="checkbox"
                  checked={activeProc.duckingEnabled}
                  onChange={(e) => patchActiveProcessing({ duckingEnabled: e.target.checked })}
                  className="accent-amber-500"
                />
                Audio Ducking
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-zinc-800 pt-1.5 sm:grid-cols-3 sm:gap-1.5">
            <DspSlider label="Reverb" value={activeProc.reverbMix} min={0} max={1} step={0.05} onChange={(v) => patchActiveProcessing({ reverbMix: v })} />
            <DspSlider label="Echo Mix" value={activeProc.echoMix} min={0} max={1} step={0.05} onChange={(v) => patchActiveProcessing({ echoMix: v })} />
            <DspSlider label="Delay (s)" value={activeProc.delayTimeSec} min={0.05} max={1.2} step={0.05} suffix="s" onChange={(v) => patchActiveProcessing({ delayTimeSec: v })} />
            <DspSlider label="Feedback" value={activeProc.delayFeedback} min={0} max={0.85} step={0.05} onChange={(v) => patchActiveProcessing({ delayFeedback: v })} />
            <DspSlider label="Gate (dB)" value={activeProc.noiseGateThreshold} min={-80} max={-10} step={1} onChange={(v) => patchActiveProcessing({ noiseGateThreshold: v })} />
            <DspSlider label="Noise Red." value={activeProc.noiseReduction} min={0} max={1} step={0.05} onChange={(v) => patchActiveProcessing({ noiseReduction: v })} />
          </div>
        </div>
      </div>
    </div>
  );
};
