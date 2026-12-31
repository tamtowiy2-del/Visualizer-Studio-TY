import React from "react";
import { Frame, X } from "lucide-react";
import {
  createDefaultCanvasBackground,
  createDefaultCanvasDisplay,
  detectCanvasResolution,
  getCanvasSizeForAspect,
  type CanvasBackgroundAnimation,
  type CanvasBackgroundSettings,
  type CanvasBackgroundType,
  type CanvasDisplaySettings,
  type EditorAspectRatio,
  type EditorCanvasResolution,
  type MediaAsset,
  type VideoEditorProject,
} from "../../types/videoEditor";

interface CanvasBackgroundPanelProps {
  project: VideoEditorProject;
  assets: MediaAsset[];
  onClose: () => void;
  onUpdateProject: (updater: (p: VideoEditorProject) => VideoEditorProject) => void;
}

function BgSlider({
  label,
  value,
  min,
  max,
  step = 0.05,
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
      <div className="flex justify-between text-[10px]">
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
        className="h-1 w-full cursor-pointer accent-violet-500"
      />
    </label>
  );
}

export const CanvasBackgroundPanel: React.FC<CanvasBackgroundPanelProps> = ({
  project,
  assets,
  onClose,
  onUpdateProject,
}) => {
  const bg = project.canvasBg ?? createDefaultCanvasBackground(project.backgroundColor);
  const cd = project.canvasDisplay ?? createDefaultCanvasDisplay();
  const visualAssets = assets.filter((a) => a.kind === "image" || a.kind === "video");

  const patchBg = (partial: Partial<CanvasBackgroundSettings>) =>
    onUpdateProject((p) => {
      const curr = p.canvasBg ?? createDefaultCanvasBackground(p.backgroundColor);
      const next = { ...curr, ...partial };
      return {
        ...p,
        backgroundColor: next.color,
        canvasBg: next,
      };
    });

  const patchCd = (partial: Partial<CanvasDisplaySettings>) =>
    onUpdateProject((p) => ({
      ...p,
      canvasDisplay: { ...(p.canvasDisplay ?? createDefaultCanvasDisplay()), ...partial },
    }));

  const activeResolution = detectCanvasResolution(project.canvasWidth, project.canvasHeight);

  const setAspect = (aspect: EditorAspectRatio) => {
    if (aspect === "custom") {
      onUpdateProject((p) => ({ ...p, aspectRatio: "custom" }));
      return;
    }
    const sz = getCanvasSizeForAspect(aspect, activeResolution);
    onUpdateProject((p) => ({
      ...p,
      aspectRatio: aspect,
      canvasWidth: sz.width,
      canvasHeight: sz.height,
    }));
  };

  const setResolution = (res: EditorCanvasResolution) => {
    const ar = project.aspectRatio === "custom" ? "16:9" : project.aspectRatio;
    const sz = getCanvasSizeForAspect(ar, res);
    onUpdateProject((p) => ({
      ...p,
      aspectRatio: ar,
      canvasWidth: sz.width,
      canvasHeight: sz.height,
    }));
  };

  return (
    <div
      className="fixed inset-x-2 top-14 z-40 max-h-[78dvh] overflow-y-auto rounded-lg border border-zinc-700 bg-zinc-950/98 shadow-2xl backdrop-blur-md sm:inset-x-auto sm:right-3 sm:w-80"
      data-testid="ve-canvas-bg-panel"
    >
      <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-3 py-2">
        <span className="flex items-center gap-1.5 text-xs font-bold text-zinc-100">
          <Frame className="h-3.5 w-3.5 text-violet-400" />
          Background & Canvas
        </span>
        <button
          type="button"
          onClick={onClose}
          data-testid="ve-close-canvas-btn"
          className="rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-3 p-3">
        {/* Background Section */}
        <div className="space-y-2">
          <p className="text-[10px] font-bold uppercase text-violet-300">Background</p>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                ["solid", "Solid"],
                ["gradient", "Gradient"],
                ["image", "Image"],
                ["video", "Video"],
                ["blurred", "Blurred"],
                ["transparent", "Transp."],
              ] as Array<[CanvasBackgroundType, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                data-testid={`ve-bg-type-${id}`}
                onClick={() => patchBg({ type: id })}
                className={`rounded py-1 text-[10px] font-semibold transition ${
                  bg.type === id
                    ? "bg-violet-600 text-white"
                    : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {bg.type === "solid" && (
            <label className="flex items-center justify-between text-[10px] text-zinc-300">
              <span>Warna Solid</span>
              <input
                type="color"
                value={bg.color}
                onChange={(e) => patchBg({ color: e.target.value })}
                className="h-6 w-12 cursor-pointer rounded border border-zinc-700 bg-transparent p-0"
              />
            </label>
          )}

          {bg.type === "gradient" && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center justify-between rounded bg-zinc-900 px-2 py-1 text-[10px] text-zinc-300">
                  <span>Warna A</span>
                  <input
                    type="color"
                    value={bg.gradientColorA}
                    onChange={(e) => patchBg({ gradientColorA: e.target.value })}
                    className="h-5 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                </label>
                <label className="flex items-center justify-between rounded bg-zinc-900 px-2 py-1 text-[10px] text-zinc-300">
                  <span>Warna B</span>
                  <input
                    type="color"
                    value={bg.gradientColorB}
                    onChange={(e) => patchBg({ gradientColorB: e.target.value })}
                    className="h-5 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                </label>
              </div>
              <BgSlider label="Gradient Angle" value={bg.gradientAngle} min={0} max={360} step={5} suffix="°" onChange={(v) => patchBg({ gradientAngle: v })} />
            </div>
          )}

          {(bg.type === "image" || bg.type === "video" || bg.type === "blurred") && (
            <div className="space-y-1.5">
              <label className="flex items-center justify-between gap-2 text-[10px]">
                <span className="text-zinc-400">Sumber Media</span>
                <select
                  value={bg.assetId ?? ""}
                  onChange={(e) => patchBg({ assetId: e.target.value || null })}
                  className="max-w-[160px] rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-100 outline-none"
                >
                  <option value="">Otomatis (Layer Bawah)</option>
                  {visualAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <BgSlider label="Scale" value={bg.scale} min={0.5} max={2.5} step={0.05} suffix="×" onChange={(v) => patchBg({ scale: v })} />
                <BgSlider label="Blur" value={bg.blur} min={0} max={60} step={1} suffix="px" onChange={(v) => patchBg({ blur: v })} />
                <BgSlider label="Pos X" value={bg.posX} min={-0.5} max={0.5} step={0.02} onChange={(v) => patchBg({ posX: v })} />
                <BgSlider label="Pos Y" value={bg.posY} min={-0.5} max={0.5} step={0.02} onChange={(v) => patchBg({ posY: v })} />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <BgSlider label="Opacity" value={bg.opacity} min={0} max={1} step={0.02} onChange={(v) => patchBg({ opacity: v })} />
            <BgSlider label="Anim Durasi" value={bg.durationSec} min={2} max={30} step={1} suffix="s" onChange={(v) => patchBg({ durationSec: v })} />
          </div>

          <label className="flex items-center justify-between gap-2 text-[10px]">
            <span className="text-zinc-400">Animasi Background</span>
            <select
              value={bg.animation}
              onChange={(e) => patchBg({ animation: e.target.value as CanvasBackgroundAnimation })}
              className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-100 outline-none"
            >
              <option value="none">Tanpa Animasi</option>
              <option value="slow_zoom">Slow Zoom</option>
              <option value="pan_drift">Pan Drift</option>
              <option value="gradient_shift">Gradient Shift</option>
              <option value="pulse">Pulse</option>
            </select>
          </label>
        </div>

        {/* Canvas Section */}
        <div className="space-y-2 border-t border-zinc-800 pt-2.5">
          <p className="text-[10px] font-bold uppercase text-sky-300">Canvas & Guides</p>
          <div className="grid grid-cols-4 gap-1">
            {(["16:9", "9:16", "1:1", "custom"] as EditorAspectRatio[]).map((ar) => (
              <button
                key={ar}
                type="button"
                data-testid={`ve-canvas-aspect-${ar}`}
                onClick={() => setAspect(ar)}
                className={`rounded py-1 text-[10px] font-semibold ${
                  project.aspectRatio === ar
                    ? "bg-sky-600 text-white"
                    : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                }`}
              >
                {ar === "custom" ? "Custom" : ar}
              </button>
            ))}
          </div>

          {/* Video Resolution Presets (including 2K & 4K) */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-zinc-400">Resolusi Video</span>
              <span className="font-mono text-zinc-300">
                {project.canvasWidth}×{project.canvasHeight}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ["720p", "720p"],
                  ["1080p", "1080p"],
                  ["2k", "2K"],
                  ["4k", "4K"],
                ] as Array<[EditorCanvasResolution, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`ve-canvas-res-${id}`}
                  onClick={() => setResolution(id)}
                  className={`rounded py-1 text-[10px] font-semibold transition ${
                    activeResolution === id
                      ? "bg-amber-500 text-zinc-950"
                      : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-[10px] text-zinc-400">
              Width (px)
              <input
                type="number"
                min={320}
                max={4096}
                value={project.canvasWidth}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    aspectRatio: "custom",
                    canvasWidth: Math.max(320, Math.min(4096, Number(e.target.value) || 1920)),
                  }))
                }
                className="mt-0.5 w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-[10px] text-zinc-100"
              />
            </label>
            <label className="text-[10px] text-zinc-400">
              Height (px)
              <input
                type="number"
                min={320}
                max={4096}
                value={project.canvasHeight}
                onChange={(e) =>
                  onUpdateProject((p) => ({
                    ...p,
                    aspectRatio: "custom",
                    canvasHeight: Math.max(320, Math.min(4096, Number(e.target.value) || 1080)),
                  }))
                }
                className="mt-0.5 w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-[10px] text-zinc-100"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 items-center">
            <BgSlider label="Canvas Border" value={cd.borderWidth} min={0} max={40} step={1} suffix="px" onChange={(v) => patchCd({ borderWidth: v })} />
            <label className="flex items-center justify-between text-[10px] text-zinc-400">
              <span>Warna Border</span>
              <input
                type="color"
                value={cd.borderColor}
                onChange={(e) => patchCd({ borderColor: e.target.value })}
                className="h-5 w-8 cursor-pointer rounded border border-zinc-700 bg-transparent p-0"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[10px]">
            <label className="flex items-center gap-1.5 text-zinc-300">
              <input type="checkbox" checked={cd.safeArea} data-testid="ve-guide-safe" onChange={(e) => patchCd({ safeArea: e.target.checked })} className="accent-sky-500" />
              Safe Area
            </label>
            <label className="flex items-center gap-1.5 text-zinc-300">
              <input type="checkbox" checked={cd.centerGuides} data-testid="ve-guide-center" onChange={(e) => patchCd({ centerGuides: e.target.checked })} className="accent-amber-500" />
              Center Guides
            </label>
            <label className="flex items-center gap-1.5 text-zinc-300">
              <input type="checkbox" checked={cd.gridGuides} data-testid="ve-guide-grid" onChange={(e) => patchCd({ gridGuides: e.target.checked })} className="accent-sky-500" />
              Grid Guides
            </label>
            <label className="flex items-center gap-1.5 text-zinc-300">
              <input type="checkbox" checked={cd.shadowEnabled} onChange={(e) => patchCd({ shadowEnabled: e.target.checked })} className="accent-violet-500" />
              Canvas Shadow
            </label>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => patchCd({ fitMode: "fit" })}
              className={`rounded py-1 text-[10px] font-semibold ${
                cd.fitMode === "fit" ? "bg-sky-600 text-white" : "bg-zinc-900 text-zinc-300"
              }`}
            >
              Canvas Fit
            </button>
            <button
              type="button"
              onClick={() => patchCd({ fitMode: "fill" })}
              className={`rounded py-1 text-[10px] font-semibold ${
                cd.fitMode === "fill" ? "bg-sky-600 text-white" : "bg-zinc-900 text-zinc-300"
              }`}
            >
              Canvas Fill
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
