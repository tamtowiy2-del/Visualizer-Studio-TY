import React, { useState } from "react";
import { ChevronDown, ChevronRight, Diamond, Layers, Scissors, Sparkles } from "lucide-react";
import {
  createDefaultCompositingSettings,
  createDefaultMaskSettings,
  type AdvancedMaskShape,
  type BlendMode,
  type CompositingSettings,
  type KeyframeProperty,
  type MaskSettings,
} from "../../types/videoEditor";
import {
  BLEND_MODE_OPTIONS,
  MASK_SHAPE_OPTIONS,
  formatPolygonPointsText,
  parsePolygonPointsText,
} from "../../utils/compositingEngine";

interface MaskingCompositingSectionProps {
  mask?: MaskSettings;
  compositing?: CompositingSettings;
  onChangeMask: (next: MaskSettings) => void;
  onChangeCompositing: (next: CompositingSettings) => void;
  onAddMaskKeyframe: (prop: KeyframeProperty, value: number) => void;
}

function MiniSlider({
  label,
  value,
  min,
  max,
  step = 0.01,
  suffix = "",
  testId,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  testId?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block space-y-0.5">
      <div className="flex items-center justify-between text-[10px]">
        <span className="text-zinc-400">{label}</span>
        <span className="font-mono text-zinc-200">
          {Number.isInteger(step) ? Math.round(value) : value.toFixed(2)}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        data-testid={testId}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 w-full cursor-pointer accent-cyan-500"
      />
    </label>
  );
}

export const MaskingCompositingSection: React.FC<MaskingCompositingSectionProps> = ({
  mask: rawMask,
  compositing: rawComp,
  onChangeMask,
  onChangeCompositing,
  onAddMaskKeyframe,
}) => {
  const [maskOpen, setMaskOpen] = useState(false);
  const [compOpen, setCompOpen] = useState(false);
  const mask = rawMask ?? createDefaultMaskSettings();
  const comp = rawComp ?? createDefaultCompositingSettings();
  const [polyDraft, setPolyDraft] = useState(
    formatPolygonPointsText(mask.shape === "freeform" ? mask.freeformPoints : mask.polygonPoints),
  );

  const patchMask = (partial: Partial<MaskSettings>) => onChangeMask({ ...mask, ...partial });
  const patchComp = (partial: Partial<CompositingSettings>) =>
    onChangeCompositing({ ...comp, ...partial });

  return (
    <div className="space-y-2">
      {/* MODULE 11A: ADVANCED MASKING */}
      <div
        className="rounded-md border border-zinc-800 bg-zinc-900/40"
        data-testid="ve-adv-mask-section"
      >
        <button
          type="button"
          onClick={() => setMaskOpen((v) => !v)}
          data-testid="ve-adv-mask-toggle"
          className="flex w-full items-center justify-between px-2.5 py-2 text-[11px] font-bold uppercase text-zinc-200 hover:bg-zinc-800/40"
        >
          <span className="flex items-center gap-1.5">
            {maskOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <Scissors className="h-3.5 w-3.5 text-cyan-400" />
            Masking
          </span>
          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] font-semibold text-cyan-300">
            {mask.shape === "none" ? "OFF" : mask.shape}
          </span>
        </button>

        {maskOpen && (
          <div className="space-y-2 border-t border-zinc-800/80 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-zinc-400">Bentuk Mask</span>
              <select
                value={mask.shape}
                data-testid="ve-adv-mask-shape"
                onChange={(e) => {
                  const nextShape = e.target.value as AdvancedMaskShape;
                  patchMask({ shape: nextShape });
                  if (nextShape === "polygon") {
                    setPolyDraft(formatPolygonPointsText(mask.polygonPoints));
                  } else if (nextShape === "freeform") {
                    setPolyDraft(formatPolygonPointsText(mask.freeformPoints));
                  }
                }}
                className="rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 text-[10px] text-zinc-100 outline-none"
              >
                {MASK_SHAPE_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            {mask.shape !== "none" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <MiniSlider label="Pos X" value={mask.x} min={-0.5} max={0.5} step={0.02} testId="ve-adv-mask-x" onChange={(v) => patchMask({ x: v })} />
                  <MiniSlider label="Pos Y" value={mask.y} min={-0.5} max={0.5} step={0.02} testId="ve-adv-mask-y" onChange={(v) => patchMask({ y: v })} />
                  <MiniSlider label="Width" value={mask.width} min={0.1} max={1.5} step={0.02} testId="ve-adv-mask-w" onChange={(v) => patchMask({ width: v })} />
                  <MiniSlider label="Height" value={mask.height} min={0.1} max={1.5} step={0.02} testId="ve-adv-mask-h" onChange={(v) => patchMask({ height: v })} />
                  <MiniSlider label="Rotation" value={mask.rotation} min={-180} max={180} step={1} suffix="°" onChange={(v) => patchMask({ rotation: v })} />
                  <MiniSlider label="Feather" value={mask.feather} min={0} max={100} step={1} suffix="px" onChange={(v) => patchMask({ feather: v })} />
                  <MiniSlider label="Expansion" value={mask.expansion} min={-100} max={100} step={1} suffix="px" onChange={(v) => patchMask({ expansion: v })} />
                  <MiniSlider label="Opacity" value={mask.opacity} min={0} max={1} step={0.02} onChange={(v) => patchMask({ opacity: v })} />
                </div>

                {mask.shape === "linear" && (
                  <MiniSlider
                    label="Linear Angle"
                    value={mask.linearAngle ?? 0}
                    min={-180}
                    max={180}
                    step={1}
                    suffix="°"
                    onChange={(v) => patchMask({ linearAngle: v })}
                  />
                )}

                {(mask.shape === "polygon" || mask.shape === "freeform") && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-zinc-400">
                        Titik {mask.shape === "polygon" ? "Polygon" : "Freeform"} (-0.5..0.5)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const pts = parsePolygonPointsText(polyDraft);
                          if (pts.length >= 3) {
                            patchMask(
                              mask.shape === "polygon"
                                ? { polygonPoints: pts }
                                : { freeformPoints: pts },
                            );
                          }
                        }}
                        className="rounded bg-cyan-700 px-1.5 py-0.5 text-[9px] font-bold text-white hover:bg-cyan-600"
                      >
                        Terapkan
                      </button>
                    </div>
                    <textarea
                      value={polyDraft}
                      onChange={(e) => setPolyDraft(e.target.value)}
                      rows={2}
                      placeholder="0, -0.45; 0.42, 0; -0.42, 0.35"
                      className="w-full rounded border border-zinc-700 bg-zinc-950 p-1.5 font-mono text-[9px] text-zinc-200 outline-none"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <label className="flex items-center gap-1.5 text-[10px] text-zinc-300">
                    <input
                      type="checkbox"
                      checked={mask.invert}
                      data-testid="ve-adv-mask-invert"
                      onChange={(e) => patchMask({ invert: e.target.checked })}
                      className="accent-cyan-500"
                    />
                    Invert Mask
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      onAddMaskKeyframe("maskWidth", mask.width);
                      onAddMaskKeyframe("maskHeight", mask.height);
                    }}
                    data-testid="ve-adv-mask-kf-btn"
                    className="flex items-center gap-1 rounded bg-amber-600/20 px-2 py-1 text-[9px] font-semibold text-amber-300 hover:bg-amber-600/35"
                  >
                    <Diamond className="h-2.5 w-2.5" /> Keyframe Mask
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* MODULE 11B: COMPOSITING, BLEND MODES, CHROMA KEY & LUMA KEY */}
      <div
        className="rounded-md border border-zinc-800 bg-zinc-900/40"
        data-testid="ve-compositing-section"
      >
        <button
          type="button"
          onClick={() => setCompOpen((v) => !v)}
          data-testid="ve-compositing-toggle"
          className="flex w-full items-center justify-between px-2.5 py-2 text-[11px] font-bold uppercase text-zinc-200 hover:bg-zinc-800/40"
        >
          <span className="flex items-center gap-1.5">
            {compOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <Layers className="h-3.5 w-3.5 text-emerald-400" />
            Compositing & Keying
          </span>
          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
            {comp.blendMode}
          </span>
        </button>

        {compOpen && (
          <div className="space-y-2.5 border-t border-zinc-800/80 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-zinc-400">Blend Mode</span>
              <select
                value={comp.blendMode}
                data-testid="ve-blend-mode-select"
                onChange={(e) => patchComp({ blendMode: e.target.value as BlendMode })}
                className="rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 text-[10px] text-zinc-100 outline-none"
              >
                {BLEND_MODE_OPTIONS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>

            <MiniSlider
              label="Alpha Channel"
              value={comp.alphaChannel}
              min={0}
              max={1}
              step={0.02}
              testId="ve-alpha-channel"
              onChange={(v) => patchComp({ alphaChannel: v })}
            />

            {/* Chroma Key / Green Screen */}
            <div className="space-y-1.5 rounded border border-zinc-800/80 bg-zinc-950/60 p-2">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-300">
                  <input
                    type="checkbox"
                    checked={comp.chromaKey.enabled}
                    data-testid="ve-chroma-key-toggle"
                    onChange={(e) =>
                      patchComp({
                        chromaKey: { ...comp.chromaKey, enabled: e.target.checked },
                      })
                    }
                    className="accent-emerald-500"
                  />
                  Chroma Key / Green Screen
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Green Screen"
                    onClick={() =>
                      patchComp({
                        chromaKey: { ...comp.chromaKey, enabled: true, color: "#00ff00" },
                      })
                    }
                    className="h-3.5 w-3.5 rounded-full border border-zinc-600 bg-green-500"
                  />
                  <button
                    type="button"
                    title="Blue Screen"
                    onClick={() =>
                      patchComp({
                        chromaKey: { ...comp.chromaKey, enabled: true, color: "#0044ff" },
                      })
                    }
                    className="h-3.5 w-3.5 rounded-full border border-zinc-600 bg-blue-600"
                  />
                  <input
                    type="color"
                    value={comp.chromaKey.color}
                    onChange={(e) =>
                      patchComp({ chromaKey: { ...comp.chromaKey, color: e.target.value } })
                    }
                    className="h-4 w-5 cursor-pointer rounded border border-zinc-700 bg-transparent p-0"
                  />
                </div>
              </div>
              {comp.chromaKey.enabled && (
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <MiniSlider
                    label="Similarity"
                    value={comp.chromaKey.similarity}
                    min={0.05}
                    max={0.9}
                    step={0.02}
                    onChange={(v) =>
                      patchComp({ chromaKey: { ...comp.chromaKey, similarity: v } })
                    }
                  />
                  <MiniSlider
                    label="Smoothness"
                    value={comp.chromaKey.smoothness}
                    min={0.02}
                    max={0.6}
                    step={0.02}
                    onChange={(v) =>
                      patchComp({ chromaKey: { ...comp.chromaKey, smoothness: v } })
                    }
                  />
                  <div className="col-span-2">
                    <MiniSlider
                      label="Spill Suppression"
                      value={comp.chromaKey.spillSuppression}
                      min={0}
                      max={1}
                      step={0.05}
                      onChange={(v) =>
                        patchComp({ chromaKey: { ...comp.chromaKey, spillSuppression: v } })
                      }
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Luma Key */}
            <div className="space-y-1.5 rounded border border-zinc-800/80 bg-zinc-950/60 p-2">
              <label className="flex items-center gap-1.5 text-[10px] font-semibold text-zinc-200">
                <input
                  type="checkbox"
                  checked={comp.lumaKey.enabled}
                  data-testid="ve-luma-key-toggle"
                  onChange={(e) =>
                    patchComp({ lumaKey: { ...comp.lumaKey, enabled: e.target.checked } })
                  }
                  className="accent-sky-500"
                />
                Luma Key
              </label>
              {comp.lumaKey.enabled && (
                <div className="space-y-1 pt-1">
                  <div className="grid grid-cols-2 gap-1.5">
                    <MiniSlider
                      label="Threshold"
                      value={comp.lumaKey.threshold}
                      min={0}
                      max={1}
                      step={0.02}
                      onChange={(v) => patchComp({ lumaKey: { ...comp.lumaKey, threshold: v } })}
                    />
                    <MiniSlider
                      label="Softness"
                      value={comp.lumaKey.softness}
                      min={0.01}
                      max={0.5}
                      step={0.02}
                      onChange={(v) => patchComp({ lumaKey: { ...comp.lumaKey, softness: v } })}
                    />
                  </div>
                  <label className="flex items-center gap-1.5 text-[10px] text-zinc-400">
                    <input
                      type="checkbox"
                      checked={comp.lumaKey.invert}
                      onChange={(e) =>
                        patchComp({ lumaKey: { ...comp.lumaKey, invert: e.target.checked } })
                      }
                      className="accent-sky-500"
                    />
                    Invert Luma
                  </label>
                </div>
              )}
            </div>

            {/* Drop Shadow & Glow */}
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-1.5 text-[10px] text-zinc-300">
                <input
                  type="checkbox"
                  checked={comp.dropShadowEnabled}
                  data-testid="ve-layer-shadow-toggle"
                  onChange={(e) => patchComp({ dropShadowEnabled: e.target.checked })}
                  className="accent-sky-500"
                />
                Drop Shadow
              </label>
              <label className="flex items-center gap-1.5 text-[10px] text-sky-300">
                <input
                  type="checkbox"
                  checked={comp.glowEnabled}
                  data-testid="ve-layer-glow-toggle"
                  onChange={(e) => patchComp({ glowEnabled: e.target.checked })}
                  className="accent-sky-500"
                />
                <Sparkles className="h-3 w-3" /> Glow
              </label>
            </div>
            {comp.glowEnabled && (
              <div className="grid grid-cols-3 gap-1.5 items-center">
                <input
                  type="color"
                  value={comp.glowColor}
                  onChange={(e) => patchComp({ glowColor: e.target.value })}
                  className="h-6 w-full cursor-pointer rounded border border-zinc-700 bg-transparent p-0"
                />
                <MiniSlider
                  label="Blur"
                  value={comp.glowBlur}
                  min={4}
                  max={80}
                  step={1}
                  onChange={(v) => patchComp({ glowBlur: v })}
                />
                <MiniSlider
                  label="Power"
                  value={comp.glowIntensity}
                  min={0.1}
                  max={1}
                  step={0.05}
                  onChange={(v) => patchComp({ glowIntensity: v })}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
