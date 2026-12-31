import React from "react";
import { Gauge, Plus, Trash2 } from "lucide-react";
import type {
  EditorClip,
  SpeedInterpolationMode,
  SpeedRampPreset,
} from "../../types/videoEditor";
import {
  INTERPOLATION_MODE_OPTIONS,
  SPEED_RAMP_PRESETS,
  applySpeedRampToClip,
  evaluateSpeedAtNormalizedTime,
  sortRampPoints,
} from "../../utils/speedRampEngine";

interface SpeedRampSectionProps {
  clip: EditorClip;
  fps: number;
  onReplaceClip: (nextClip: EditorClip) => void;
}

export const SpeedRampSection: React.FC<SpeedRampSectionProps> = ({
  clip,
  fps,
  onReplaceClip,
}) => {
  const pb = clip.playback;
  const points = sortRampPoints(pb.speedRampPoints);
  const activePreset = pb.speedRampPreset ?? "normal";

  // Build SVG path for speed ramp curve
  const W = 260;
  const H = 64;
  const SAMPLES = 40;
  const pathParts: string[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES;
    const spd = evaluateSpeedAtNormalizedTime(points, t, pb.speed);
    const x = t * W;
    const y = H - Math.max(4, Math.min(H - 4, (spd / 4) * (H - 8) + 4));
    pathParts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  const curveD = pathParts.join(" ");

  const updatePoints = (nextPts: typeof points, preset: SpeedRampPreset = "custom") => {
    onReplaceClip(applySpeedRampToClip(clip, preset, nextPts, fps));
  };

  return (
    <div
      className="space-y-2 rounded border border-zinc-800 bg-zinc-950/60 p-2"
      data-testid="ve-speed-ramp-section"
    >
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1 text-[10px] font-bold uppercase text-amber-300">
          <Gauge className="h-3 w-3" /> Speed Ramp & Time Remap
        </span>
        <span className="font-mono text-[9px] text-zinc-400">
          {clip.duration.toFixed(2)}s
        </span>
      </div>

      {/* Presets */}
      <div className="grid grid-cols-4 gap-1">
        {SPEED_RAMP_PRESETS.slice(0, 8).map((p) => {
          const shortLabels: Record<SpeedRampPreset, string> = {
            normal: "Normal",
            slow_mo: "Slow",
            fast_mo: "Fast",
            montage: "Montage",
            hero_slow: "Hero",
            ramp_up: "Ramp ↑",
            ramp_down: "Ramp ↓",
            custom: "Custom",
          };
          return (
            <button
              key={p.id}
              type="button"
              data-testid={`ve-ramp-preset-${p.id}`}
              onClick={() => updatePoints(p.points, p.id)}
              className={`truncate rounded px-1 py-1 text-[9px] font-semibold transition ${
                activePreset === p.id
                  ? "bg-amber-600 text-zinc-950"
                  : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              {shortLabels[p.id] ?? p.label}
            </button>
          );
        })}
      </div>

      {/* Live SVG Curve Visualization */}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-16 w-full rounded border border-zinc-800 bg-zinc-950"
      >
        <line x1={0} y1={H - (1 / 4) * (H - 8) - 4} x2={W} y2={H - (1 / 4) * (H - 8) - 4} stroke="#27272a" strokeDasharray="3,3" />
        <line x1={0} y1={H - (2 / 4) * (H - 8) - 4} x2={W} y2={H - (2 / 4) * (H - 8) - 4} stroke="#27272a" strokeDasharray="3,3" />
        <path d={curveD} fill="none" stroke="#f59e0b" strokeWidth={2} />
        {points.map((pt, idx) => {
          const cx = pt.t * W;
          const cy = H - Math.max(4, Math.min(H - 4, (pt.speed / 4) * (H - 8) + 4));
          return <circle key={idx} cx={cx} cy={cy} r={4} fill="#fbbf24" stroke="#09090b" strokeWidth={1.5} />;
        })}
      </svg>

      {/* Editable Curve Nodes */}
      <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
        {points.map((pt, idx) => (
          <div key={idx} className="grid grid-cols-[1fr_1fr_auto] items-center gap-1 text-[9px]">
            <label className="flex items-center gap-1 text-zinc-400">
              <span>t</span>
              <input
                type="number"
                step={0.05}
                min={0}
                max={1}
                value={Number(pt.t.toFixed(2))}
                onChange={(e) => {
                  const copy = [...points];
                  copy[idx] = { ...copy[idx], t: Number(e.target.value) };
                  updatePoints(copy);
                }}
                className="w-full rounded border border-zinc-800 bg-zinc-900 px-1 py-0.5 font-mono text-zinc-100"
              />
            </label>
            <label className="flex items-center gap-1 text-zinc-400">
              <span>×</span>
              <input
                type="number"
                step={0.1}
                min={0.1}
                max={6}
                value={Number(pt.speed.toFixed(2))}
                onChange={(e) => {
                  const copy = [...points];
                  copy[idx] = { ...copy[idx], speed: Number(e.target.value) };
                  updatePoints(copy);
                }}
                className="w-full rounded border border-zinc-800 bg-zinc-900 px-1 py-0.5 font-mono text-amber-300"
              />
            </label>
            <button
              type="button"
              disabled={points.length <= 2}
              onClick={() => updatePoints(points.filter((_, i) => i !== idx))}
              className="rounded p-0.5 text-zinc-500 hover:text-rose-400 disabled:opacity-25"
            >
              <Trash2 className="h-2.5 w-2.5" />
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => updatePoints([...points, { t: 0.5, speed: 1.5 }])}
        className="flex w-full items-center justify-center gap-1 rounded bg-zinc-800 py-1 text-[9px] font-semibold text-zinc-200 hover:bg-zinc-700"
      >
        <Plus className="h-2.5 w-2.5" /> Tambah Titik Curve
      </button>

      {/* Interpolation & Sync */}
      <div className="space-y-1.5 border-t border-zinc-800 pt-1.5">
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <span className="text-zinc-400">Frame Mode</span>
          <select
            value={pb.frameInterpolation ?? "sampling"}
            data-testid="ve-frame-interp-select"
            onChange={(e) =>
              onReplaceClip({
                ...clip,
                playback: {
                  ...pb,
                  frameInterpolation: e.target.value as SpeedInterpolationMode,
                },
              })
            }
            className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[9px] text-zinc-100 outline-none"
          >
            {INTERPOLATION_MODE_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-1 text-[10px] text-zinc-300">
            <input
              type="checkbox"
              checked={Boolean(pb.loop)}
              data-testid="ve-clip-loop-toggle"
              onChange={(e) =>
                onReplaceClip({ ...clip, playback: { ...pb, loop: e.target.checked } })
              }
              className="accent-sky-500"
            />
            Loop Klip
          </label>
          <label className="flex items-center gap-1 text-[10px] text-zinc-300">
            <input
              type="checkbox"
              checked={Boolean(pb.timeRemapEnabled)}
              onChange={(e) =>
                onReplaceClip({ ...clip, playback: { ...pb, timeRemapEnabled: e.target.checked } })
              }
              className="accent-amber-500"
            />
            Time Remap
          </label>
        </div>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[9px]">
            <span className="text-zinc-400">A/V Audio Sync Offset</span>
            <span className="font-mono text-zinc-200">
              {(pb.audioSyncOffsetSec ?? 0).toFixed(2)}s
            </span>
          </div>
          <input
            type="range"
            min={-5}
            max={5}
            step={0.05}
            value={pb.audioSyncOffsetSec ?? 0}
            data-testid="ve-av-sync-slider"
            onChange={(e) =>
              onReplaceClip({
                ...clip,
                playback: { ...pb, audioSyncOffsetSec: Number(e.target.value) },
              })
            }
            className="h-1 w-full cursor-pointer accent-sky-500"
          />
        </label>
      </div>
    </div>
  );
};
