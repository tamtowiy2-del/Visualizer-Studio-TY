import React, { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Crop,
  Diamond,
  Eye,
  EyeOff,
  FlipHorizontal,
  FlipVertical,
  Frame,
  Link2,
  Maximize,
  Minimize,
  Plus,
  RotateCcw,
  Sliders,
  Snowflake,
  Sparkles,
  Trash2,
  Type,
  Unlink2,
} from "lucide-react";
import {
  createDefaultImageStyle,
  createDefaultTransform,
  type ClipEffect,
  type ClipTextStyle,
  type ClipTransform,
  type ColorGradePreset,
  type ColorGradingSettings,
  type EditorClip,
  type EditorTransitionType,
  type ImageMaskShape,
  type ImageStyleSettings,
  type Keyframe,
  type KeyframeEasing,
  type KeyframeProperty,
  type TextAnimationPreset,
  type TransitionDirection,
  type VideoEditorProject,
} from "../../types/videoEditor";
import {
  applyPipPreset,
  applySpeedToClip,
  type PipPresetId,
} from "../../utils/videoEditorEngine";
import {
  deleteKeyframe,
  KEYFRAME_EASING_OPTIONS,
  KEYFRAME_PROPERTIES,
  moveKeyframe,
  pasteKeyframesAtTime,
  upsertKeyframe,
} from "../../utils/keyframeEngine";
import {
  buildAutoKaraokeWords,
  FONT_FAMILY_OPTIONS,
  IMAGE_MASK_SHAPES,
  PHASE2_TRANSITION_LIBRARY,
  PHASE2_VIDEO_EFFECT_LIBRARY,
  TEXT_ANIMATION_PRESETS,
} from "../../utils/videoEditorPhase2";
import {
  findParticlePreset,
  PARTICLE_CATEGORIES,
  VIDEO_EDITOR_PARTICLE_PRESETS,
} from "../../utils/videoEditorParticles";
import { resolveClipSourceTime } from "../../utils/timelineClock";
import { ColorGradingSection } from "./ColorGradingSection";
import { MaskingCompositingSection } from "./MaskingCompositingSection";
import { SpeedRampSection } from "./SpeedRampSection";

interface InspectorPanelProps {
  project: VideoEditorProject;
  selectedClip: EditorClip | null;
  playheadTime: number;
  keyframeClipboard: Keyframe[];
  onCopyKeyframes: (kfs: Keyframe[]) => void;
  onUpdateClip: (clipId: string, updater: (clip: EditorClip) => EditorClip) => void;
  onUpdateProject: (updater: (project: VideoEditorProject) => VideoEditorProject) => void;
  onSaveColorPreset: (preset: ColorGradePreset) => void;
  onDuplicateClip: () => void;
  onDeleteClip: () => void;
  onNotify?: (msg: string) => void;
}

const NumRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  testId?: string;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step = 1, suffix = "", testId, onChange }) => {
  const decimals = step < 0.05 ? 2 : step < 1 ? 2 : 1;
  const formatted = String(Number(value.toFixed(decimals)));
  const [draft, setDraft] = useState<string>(formatted);
  const [focused, setFocused] = useState(false);

  const commitValue = (raw: string) => {
    const parsed = Number(raw.replace(",", "."));
    if (!Number.isFinite(parsed)) {
      setDraft(formatted);
      return;
    }
    const clamped = Math.max(min, Math.min(max, parsed));
    onChange(clamped);
    setDraft(String(Number(clamped.toFixed(decimals))));
  };

  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between gap-1 text-[10px]">
        <span className="truncate text-zinc-400">{label}</span>
        <div className="flex shrink-0 items-center gap-0.5">
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={focused ? draft : formatted}
            data-testid={testId ? `${testId}-input` : undefined}
            aria-label={`${label}${suffix ? ` (${suffix})` : ""}`}
            onFocus={() => {
              setFocused(true);
              setDraft(formatted);
            }}
            onChange={(e) => {
              const next = e.target.value;
              setDraft(next);
              const parsed = Number(next.replace(",", "."));
              if (next.trim() !== "" && Number.isFinite(parsed)) {
                onChange(Math.max(min, Math.min(max, parsed)));
              }
            }}
            onBlur={() => {
              setFocused(false);
              commitValue(draft);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commitValue(draft);
                (e.target as HTMLInputElement).blur();
              } else if (e.key === "Escape") {
                setFocused(false);
                setDraft(formatted);
                (e.target as HTMLInputElement).blur();
              }
            }}
            className="w-[54px] rounded border border-zinc-700/80 bg-zinc-950 px-1 py-0.5 text-right font-mono text-[10px] text-zinc-100 outline-none focus:border-sky-500 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          {suffix && <span className="font-mono text-[9px] text-zinc-500">{suffix}</span>}
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Math.max(min, Math.min(max, value))}
        data-testid={testId}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1 w-full cursor-pointer accent-sky-500"
      />
    </div>
  );
};

const CollapsibleSection: React.FC<{
  title: string;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  badge?: string | number;
  testId?: string;
  children: React.ReactNode;
}> = ({ title, icon, defaultOpen = false, badge, testId, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section
      className="overflow-hidden rounded-md border border-zinc-800 bg-zinc-900/40"
      data-testid={testId}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-2.5 py-2 text-left transition hover:bg-zinc-800/60"
      >
        <span className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-200 uppercase">
          {icon}
          {title}
          {badge !== undefined && (
            <span className="rounded bg-zinc-800 px-1 py-0.5 font-mono text-[9px] text-sky-300">
              {badge}
            </span>
          )}
        </span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
        )}
      </button>
      {open && <div className="space-y-2.5 border-t border-zinc-800/80 p-2.5">{children}</div>}
    </section>
  );
};

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  project,
  selectedClip,
  playheadTime,
  keyframeClipboard,
  onCopyKeyframes,
  onUpdateClip,
  onUpdateProject,
  onSaveColorPreset,
  onDuplicateClip,
  onDeleteClip,
  onNotify,
}) => {
  const [kfProp, setKfProp] = useState<KeyframeProperty>("opacity");
  const [kfEasing, setKfEasing] = useState<KeyframeEasing>("ease_in_out");
  const [kfBezier, setKfBezier] = useState<[number, number, number, number]>([0.22, 1, 0.36, 1]);

  if (!selectedClip) {
    return (
      <div
        className="flex h-full flex-col bg-zinc-950 text-zinc-100 select-none"
        data-testid="ve-inspector-panel"
      >
        <div className="flex items-center gap-2 border-b border-zinc-800 bg-zinc-900/70 px-3 py-2.5">
          <Sliders className="h-3.5 w-3.5 text-sky-400" />
          <span className="text-xs font-semibold">Properties Inspector</span>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
          <p className="rounded-md border border-zinc-800 bg-zinc-900/50 p-2.5 text-[11px] text-zinc-400">
            Pilih klip di timeline atau ketuk langsung elemen di layar preview untuk mengatur
            posisi/skala/rotasi (ketik atau geser), 40 Partikel, 50 Font, Image Style, Mask,
            Ken Burns, Karaoke, Keyframes, Color Grading, 35 Efek Video, dan 35 Transisi.
          </p>
          <div className="space-y-2.5 rounded-md border border-zinc-800 bg-zinc-900/40 p-2.5">
            <h4 className="text-[11px] font-bold tracking-wide text-zinc-300 uppercase">
              Kanvas Proyek
            </h4>
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Warna Latar</span>
              <input
                type="color"
                value={project.backgroundColor}
                onChange={(e) =>
                  onUpdateProject((p) => ({ ...p, backgroundColor: e.target.value }))
                }
                className="h-6 w-10 cursor-pointer rounded border border-zinc-700 bg-transparent"
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Resolusi</span>
              <span className="font-mono text-zinc-200">
                {project.canvasWidth}×{project.canvasHeight}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Frame Rate</span>
              <span className="font-mono text-sky-300">{project.fps} FPS</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const t = selectedClip.transform;
  const pb = selectedClip.playback;
  const imgStyle = selectedClip.imageStyle ?? createDefaultImageStyle();
  const isVisual = selectedClip.kind !== "audio";
  const isAudioCapable = selectedClip.kind === "audio" || selectedClip.kind === "video";
  const localTimeSec = Math.max(
    0,
    Math.min(selectedClip.duration, playheadTime - selectedClip.startTime),
  );
  const clipKeyframes = selectedClip.keyframes ?? [];

  const updateTransform = (patch: Partial<ClipTransform>) => {
    onUpdateClip(selectedClip.id, (clip) => ({
      ...clip,
      transform: { ...clip.transform, ...patch },
    }));
  };

  const updateImageStyle = (patch: Partial<ImageStyleSettings>) => {
    onUpdateClip(selectedClip.id, (clip) => ({
      ...clip,
      imageStyle: { ...(clip.imageStyle ?? createDefaultImageStyle()), ...patch },
    }));
  };

  const updateText = (patch: Partial<ClipTextStyle>) => {
    onUpdateClip(selectedClip.id, (clip) => {
      if (!clip.textStyle) return clip;
      const nextText = { ...clip.textStyle, ...patch };
      return {
        ...clip,
        label: nextText.content.slice(0, 28) || "Teks",
        textStyle: nextText,
      };
    });
  };

  const updateColorGrade = (next: ColorGradingSettings) => {
    onUpdateClip(selectedClip.id, (clip) => ({
      ...clip,
      colorGrade: next,
    }));
  };

  const updateEffect = (effectId: string, patch: Partial<ClipEffect>) => {
    onUpdateClip(selectedClip.id, (clip) => ({
      ...clip,
      effects: clip.effects.map((fx) => (fx.id === effectId ? { ...fx, ...patch } : fx)),
    }));
  };

  const removeEffect = (effectId: string) => {
    onUpdateClip(selectedClip.id, (clip) => ({
      ...clip,
      effects: clip.effects.filter((fx) => fx.id !== effectId),
    }));
  };

  const applyPip = (preset: PipPresetId) => {
    onUpdateClip(selectedClip.id, (clip) => ({
      ...clip,
      transform: applyPipPreset(
        clip.transform,
        preset,
        project.canvasWidth,
        project.canvasHeight,
      ),
    }));
  };

  const readCurrentValueForKfProp = (prop: KeyframeProperty): number => {
    switch (prop) {
      case "positionX": return t.positionX;
      case "positionY": return t.positionY;
      case "scaleX": return t.scaleX;
      case "scaleY": return t.scaleY;
      case "rotation": return t.rotation;
      case "opacity": return t.opacity;
      case "volume": return pb.volume;
      case "blur": return 6;
      case "brightness": return selectedClip.colorGrade?.brightness ?? 0;
      case "contrast": return selectedClip.colorGrade?.contrast ?? 0;
      case "saturation": return selectedClip.colorGrade?.saturation ?? 0;
      case "effectIntensity": return selectedClip.effects[0]?.intensity ?? 1;
      case "maskScale": return imgStyle.maskScale;
      case "maskFeather": return imgStyle.maskFeather;
      case "maskOffsetX": return imgStyle.maskOffsetX;
      case "maskOffsetY": return imgStyle.maskOffsetY;
      default: return 0;
    }
  };

  const handleAddKeyframe = (prop: KeyframeProperty = kfProp, customValue?: number) => {
    const val = customValue ?? readCurrentValueForKfProp(prop);
    onUpdateClip(selectedClip.id, (clip) => ({
      ...clip,
      keyframes: upsertKeyframe(clip.keyframes, {
        property: prop,
        timeSec: localTimeSec,
        value: val,
        easing: kfEasing,
        bezier: kfEasing === "cubic_bezier" || kfEasing === "custom" ? kfBezier : undefined,
      }),
    }));
    onNotify?.(`Keyframe ${prop} ditambah pada ${localTimeSec.toFixed(2)}s`);
  };

  const freezeAtCurrentPlayhead = () => {
    const srcTime = resolveClipSourceTime({
      timelineTimeSec: playheadTime,
      startTime: selectedClip.startTime,
      duration: selectedClip.duration,
      sourceIn: selectedClip.sourceIn,
      sourceOut: selectedClip.sourceOut,
      speed: pb.speed,
      reverse: pb.reverse,
      freezeFrame: false,
      freezeAtSec: pb.freezeAtSec,
    });
    onUpdateClip(selectedClip.id, (clip) => ({
      ...clip,
      playback: { ...clip.playback, freezeFrame: true, freezeAtSec: Number(srcTime.toFixed(2)) },
    }));
  };

  return (
    <div
      className="flex h-full flex-col bg-zinc-950 text-zinc-100 select-none"
      data-testid="ve-inspector-panel"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900/70 px-3 py-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Sliders className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span className="truncate text-xs font-semibold">{selectedClip.label}</span>
          </div>
          <p className="mt-0.5 font-mono text-[10px] text-zinc-400 uppercase">
            {selectedClip.kind} • {selectedClip.startTime.toFixed(2)}s —{" "}
            {(selectedClip.startTime + selectedClip.duration).toFixed(2)}s
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onDuplicateClip}
            title="Duplikasi Klip"
            className="rounded bg-zinc-800 p-1 text-zinc-300 hover:text-white"
          >
            <Copy className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onDeleteClip}
            title="Hapus Klip"
            className="rounded bg-zinc-800 p-1 text-zinc-300 hover:text-rose-400"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
        {/* MODULE 6 — TEXT & TYPOGRAPHY + KARAOKE */}
        {selectedClip.kind === "text" && selectedClip.textStyle && (
          <CollapsibleSection
            title="Teks & Tipografi"
            icon={<Type className="h-3.5 w-3.5 text-violet-400" />}
            defaultOpen
            testId="ve-text-section"
          >
            <textarea
              value={selectedClip.textStyle.content}
              onChange={(e) => {
                const next = e.target.value;
                updateText({
                  content: next,
                  ...(selectedClip.textStyle?.karaokeEnabled
                    ? { karaokeWords: buildAutoKaraokeWords(next, selectedClip.duration) }
                    : {}),
                });
              }}
              rows={2}
              data-testid="ve-text-content-input"
              className="w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs text-white outline-none focus:border-sky-500"
            />

            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <label className="space-y-0.5">
                <span className="text-zinc-400">Font Family</span>
                <select
                  value={selectedClip.textStyle.fontFamily}
                  onChange={(e) => updateText({ fontFamily: e.target.value })}
                  className="w-full rounded border border-zinc-700 bg-zinc-950 px-1 py-1 text-zinc-100 outline-none"
                >
                  {FONT_FAMILY_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-0.5">
                <span className="text-zinc-400">Weight</span>
                <select
                  value={selectedClip.textStyle.fontWeight}
                  onChange={(e) =>
                    updateText({
                      fontWeight: e.target.value as ClipTextStyle["fontWeight"],
                    })
                  }
                  className="w-full rounded border border-zinc-700 bg-zinc-950 px-1 py-1 text-zinc-100 outline-none"
                >
                  <option value="400">Regular</option>
                  <option value="600">Semibold</option>
                  <option value="700">Bold</option>
                  <option value="800">ExtraBold</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <NumRow
                label="Ukuran Font"
                value={selectedClip.textStyle.fontSize}
                min={16}
                max={180}
                suffix="px"
                onChange={(v) => updateText({ fontSize: v })}
              />
              <NumRow
                label="Letter Spacing"
                value={selectedClip.textStyle.letterSpacing ?? 0}
                min={-4}
                max={24}
                step={0.5}
                suffix="px"
                onChange={(v) => updateText({ letterSpacing: v })}
              />
              <NumRow
                label="Line Spacing"
                value={selectedClip.textStyle.lineHeight ?? 1.24}
                min={0.9}
                max={2.4}
                step={0.05}
                suffix="×"
                onChange={(v) => updateText({ lineHeight: v })}
              />
              <NumRow
                label="Outline"
                value={selectedClip.textStyle.strokeWidth}
                min={0}
                max={12}
                suffix="px"
                onChange={(v) => updateText({ strokeWidth: v })}
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-[10px]">
              <label className="flex items-center justify-between rounded bg-zinc-950 px-1.5 py-1">
                <span className="text-zinc-400">Teks</span>
                <input
                  type="color"
                  value={selectedClip.textStyle.color}
                  onChange={(e) => updateText({ color: e.target.value })}
                  className="h-4 w-5 cursor-pointer bg-transparent"
                />
              </label>
              <label className="flex items-center justify-between rounded bg-zinc-950 px-1.5 py-1">
                <span className="text-zinc-400">Stroke</span>
                <input
                  type="color"
                  value={selectedClip.textStyle.strokeColor}
                  onChange={(e) => updateText({ strokeColor: e.target.value })}
                  className="h-4 w-5 cursor-pointer bg-transparent"
                />
              </label>
              <label className="flex items-center justify-between rounded bg-zinc-950 px-1.5 py-1">
                <span className="text-zinc-400">Latar</span>
                <input
                  type="color"
                  value={selectedClip.textStyle.backgroundColor}
                  onChange={(e) => updateText({ backgroundColor: e.target.value })}
                  className="h-4 w-5 cursor-pointer bg-transparent"
                />
              </label>
            </div>

            {/* Gradient */}
            <div className="rounded border border-zinc-800 bg-zinc-950/60 p-2 space-y-1.5">
              <label className="flex items-center justify-between text-[10px] font-semibold text-zinc-200">
                <span>Gradient Teks</span>
                <input
                  type="checkbox"
                  checked={Boolean(selectedClip.textStyle.gradientEnabled)}
                  onChange={(e) => updateText({ gradientEnabled: e.target.checked })}
                  data-testid="ve-text-gradient-toggle"
                  className="accent-violet-500"
                />
              </label>
              {selectedClip.textStyle.gradientEnabled && (
                <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                  <input
                    type="color"
                    value={selectedClip.textStyle.gradientColorA ?? "#38bdf8"}
                    onChange={(e) => updateText({ gradientColorA: e.target.value })}
                    className="h-5 w-full cursor-pointer rounded bg-transparent"
                  />
                  <input
                    type="color"
                    value={selectedClip.textStyle.gradientColorB ?? "#f59e0b"}
                    onChange={(e) => updateText({ gradientColorB: e.target.value })}
                    className="h-5 w-full cursor-pointer rounded bg-transparent"
                  />
                  <NumRow
                    label="Sudut"
                    value={selectedClip.textStyle.gradientAngle ?? 90}
                    min={0}
                    max={360}
                    step={5}
                    suffix="°"
                    onChange={(v) => updateText({ gradientAngle: v })}
                  />
                </div>
              )}
            </div>

            <NumRow
              label="Opasitas Latar"
              value={selectedClip.textStyle.backgroundOpacity}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) => updateText({ backgroundOpacity: v })}
            />

            <div className="flex gap-1">
              {(["left", "center", "right"] as const).map((al) => (
                <button
                  key={al}
                  type="button"
                  onClick={() => updateText({ align: al })}
                  className={`flex-1 rounded py-1 text-[10px] font-semibold uppercase ${
                    selectedClip.textStyle?.align === al
                      ? "bg-sky-600 text-white"
                      : "bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {al}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2 text-[11px] text-zinc-300">
              <input
                type="checkbox"
                checked={selectedClip.textStyle.shadow}
                onChange={(e) => updateText({ shadow: e.target.checked })}
                className="accent-sky-500"
              />
              Drop Shadow
            </label>

            {/* Text Animation Preset */}
            <div className="grid grid-cols-2 gap-1.5 border-t border-zinc-800 pt-2 text-[10px]">
              <label className="space-y-0.5">
                <span className="text-zinc-400">Animasi Teks</span>
                <select
                  value={selectedClip.textStyle.animationPreset ?? "none"}
                  onChange={(e) =>
                    updateText({ animationPreset: e.target.value as TextAnimationPreset })
                  }
                  data-testid="ve-text-anim-select"
                  className="w-full rounded border border-zinc-700 bg-zinc-950 px-1 py-1 text-zinc-100 outline-none"
                >
                  {TEXT_ANIMATION_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              <NumRow
                label="Durasi Animasi"
                value={selectedClip.textStyle.animationDurationSec ?? 0.7}
                min={0.2}
                max={3}
                step={0.1}
                suffix="s"
                onChange={(v) => updateText({ animationDurationSec: v })}
              />
            </div>

            <NumRow
              label="Kecepatan Ticker Berita (0 = statis)"
              value={selectedClip.textStyle.tickerSpeed ?? 0}
              min={0}
              max={420}
              step={10}
              suffix="px/s"
              testId="ve-text-ticker-speed"
              onChange={(v) => updateText({ tickerSpeed: v })}
            />

            {/* Word-by-Word Karaoke Highlighting */}
            <div className="space-y-1.5 rounded border border-amber-500/35 bg-amber-950/15 p-2">
              <label className="flex items-center justify-between text-[10px] font-bold text-amber-300">
                <span>Karaoke Per-Kata</span>
                <input
                  type="checkbox"
                  checked={Boolean(selectedClip.textStyle.karaokeEnabled)}
                  data-testid="ve-karaoke-toggle"
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    updateText({
                      karaokeEnabled: enabled,
                      karaokeWords:
                        enabled && (!selectedClip.textStyle?.karaokeWords?.length)
                          ? buildAutoKaraokeWords(
                              selectedClip.textStyle?.content ?? "",
                              selectedClip.duration,
                            )
                          : selectedClip.textStyle?.karaokeWords,
                    });
                  }}
                  className="accent-amber-500"
                />
              </label>

              {selectedClip.textStyle.karaokeEnabled && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                    <label className="flex items-center justify-between rounded bg-zinc-950 px-1.5 py-1">
                      <span className="text-zinc-400">Kata Aktif</span>
                      <input
                        type="color"
                        value={selectedClip.textStyle.karaokeHighlightColor ?? "#09090b"}
                        onChange={(e) => updateText({ karaokeHighlightColor: e.target.value })}
                        className="h-4 w-5 bg-transparent"
                      />
                    </label>
                    <label className="flex items-center justify-between rounded bg-zinc-950 px-1.5 py-1">
                      <span className="text-zinc-400">Latar Aktif</span>
                      <input
                        type="color"
                        value={selectedClip.textStyle.karaokeHighlightBg ?? "#fbbf24"}
                        onChange={(e) => updateText({ karaokeHighlightBg: e.target.value })}
                        className="h-4 w-5 bg-transparent"
                      />
                    </label>
                  </div>
                  <NumRow
                    label="Offset Timing"
                    value={selectedClip.textStyle.karaokeOffsetSec ?? 0}
                    min={-2}
                    max={2}
                    step={0.05}
                    suffix="s"
                    onChange={(v) => updateText({ karaokeOffsetSec: v })}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateText({
                        karaokeWords: buildAutoKaraokeWords(
                          selectedClip.textStyle?.content ?? "",
                          selectedClip.duration,
                        ),
                      })
                    }
                    className="w-full rounded bg-zinc-900 py-1 text-[10px] font-semibold text-amber-300 hover:bg-zinc-800"
                  >
                    Sinkron Otomatis Waktu Kata
                  </button>
                  {(selectedClip.textStyle.karaokeWords ?? []).length > 0 && (
                    <div className="max-h-28 space-y-1 overflow-y-auto pr-1">
                      {(selectedClip.textStyle.karaokeWords ?? []).map((kw, idx) => (
                        <div key={`${kw.word}_${idx}`} className="flex items-center gap-1 text-[9px]">
                          <span className="w-16 truncate font-semibold text-zinc-200">{kw.word}</span>
                          <input
                            type="number"
                            step={0.1}
                            value={kw.startSec}
                            onChange={(e) => {
                              const words = [...(selectedClip.textStyle?.karaokeWords ?? [])];
                              words[idx] = { ...kw, startSec: Number(e.target.value) };
                              updateText({ karaokeWords: words });
                            }}
                            className="w-12 rounded border border-zinc-800 bg-zinc-950 px-1 py-0.5 font-mono text-zinc-200"
                          />
                          <span className="text-zinc-500">–</span>
                          <input
                            type="number"
                            step={0.1}
                            value={kw.endSec}
                            onChange={(e) => {
                              const words = [...(selectedClip.textStyle?.karaokeWords ?? [])];
                              words[idx] = { ...kw, endSec: Number(e.target.value) };
                              updateText({ karaokeWords: words });
                            }}
                            className="w-12 rounded border border-zinc-800 bg-zinc-950 px-1 py-0.5 font-mono text-zinc-200"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </CollapsibleSection>
        )}

        {/* PARTICLE OVERLAY SETTINGS (40 Presets) */}
        {selectedClip.particle && (
          <CollapsibleSection
            title="Pengaturan Partikel"
            icon={<Sparkles className="h-3.5 w-3.5 text-cyan-400" />}
            defaultOpen
            badge="40"
            testId="ve-particle-section"
          >
            <label className="block space-y-0.5 text-[10px]">
              <span className="text-zinc-400">Jenis Partikel (40 pilihan)</span>
              <select
                value={selectedClip.particle.presetId}
                data-testid="ve-particle-preset-select"
                onChange={(e) => {
                  const preset = findParticlePreset(e.target.value);
                  onUpdateClip(selectedClip.id, (clip) => ({
                    ...clip,
                    label: `Partikel: ${preset.label}`,
                    particle: {
                      presetId: preset.id,
                      density: preset.defaultDensity,
                      speed: preset.defaultSpeed,
                      size: preset.defaultSize,
                      color: preset.color,
                      colorSecondary: preset.colorSecondary,
                      opacity: preset.defaultOpacity,
                    },
                  }));
                }}
                className="w-full rounded border border-zinc-700 bg-zinc-950 px-1.5 py-1 text-[11px] text-zinc-100 outline-none focus:border-cyan-500"
              >
                {PARTICLE_CATEGORIES.map((cat) => (
                  <optgroup key={cat} label={cat}>
                    {VIDEO_EDITOR_PARTICLE_PRESETS.filter((p) => p.category === cat).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <NumRow
                label="Kepadatan"
                value={selectedClip.particle.density}
                min={10}
                max={200}
                step={5}
                testId="ve-particle-density"
                onChange={(v) =>
                  onUpdateClip(selectedClip.id, (clip) =>
                    clip.particle ? { ...clip, particle: { ...clip.particle, density: v } } : clip,
                  )
                }
              />
              <NumRow
                label="Kecepatan"
                value={selectedClip.particle.speed}
                min={0.2}
                max={3}
                step={0.1}
                suffix="×"
                testId="ve-particle-speed"
                onChange={(v) =>
                  onUpdateClip(selectedClip.id, (clip) =>
                    clip.particle ? { ...clip, particle: { ...clip.particle, speed: v } } : clip,
                  )
                }
              />
              <NumRow
                label="Ukuran"
                value={selectedClip.particle.size}
                min={0.4}
                max={3}
                step={0.1}
                suffix="×"
                testId="ve-particle-size"
                onChange={(v) =>
                  onUpdateClip(selectedClip.id, (clip) =>
                    clip.particle ? { ...clip, particle: { ...clip.particle, size: v } } : clip,
                  )
                }
              />
              <NumRow
                label="Opasitas"
                value={selectedClip.particle.opacity}
                min={0.05}
                max={1}
                step={0.05}
                testId="ve-particle-opacity"
                onChange={(v) =>
                  onUpdateClip(selectedClip.id, (clip) =>
                    clip.particle ? { ...clip, particle: { ...clip.particle, opacity: v } } : clip,
                  )
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <label className="flex items-center justify-between rounded bg-zinc-950 px-2 py-1">
                <span className="text-zinc-400">Warna Utama</span>
                <input
                  type="color"
                  value={selectedClip.particle.color}
                  onChange={(e) =>
                    onUpdateClip(selectedClip.id, (clip) =>
                      clip.particle
                        ? { ...clip, particle: { ...clip.particle, color: e.target.value } }
                        : clip,
                    )
                  }
                  className="h-4 w-6 cursor-pointer bg-transparent"
                />
              </label>
              <label className="flex items-center justify-between rounded bg-zinc-950 px-2 py-1">
                <span className="text-zinc-400">Warna Sekunder</span>
                <input
                  type="color"
                  value={selectedClip.particle.colorSecondary ?? selectedClip.particle.color}
                  onChange={(e) =>
                    onUpdateClip(selectedClip.id, (clip) =>
                      clip.particle
                        ? { ...clip, particle: { ...clip.particle, colorSecondary: e.target.value } }
                        : clip,
                    )
                  }
                  className="h-4 w-6 cursor-pointer bg-transparent"
                />
              </label>
            </div>
          </CollapsibleSection>
        )}

        {/* TRANSFORM & DURATION */}
        {isVisual && (
          <CollapsibleSection
            title="Transform & Durasi"
            icon={<Sliders className="h-3.5 w-3.5 text-sky-400" />}
            defaultOpen
            testId="ve-transform-section"
          >
            <div className="flex items-center justify-between gap-2">
              <label className="flex flex-1 items-center justify-between text-[10px] text-zinc-400">
                <span>Durasi Klip (detik)</span>
                <input
                  type="number"
                  min={0.2}
                  step={0.1}
                  value={Number(selectedClip.duration.toFixed(2))}
                  onChange={(e) => {
                    const nextDur = Math.max(0.2, Number(e.target.value) || selectedClip.duration);
                    onUpdateClip(selectedClip.id, (c) => ({
                      ...c,
                      duration: nextDur,
                      sourceOut: c.sourceDuration > 0 ? Math.min(c.sourceDuration, c.sourceIn + nextDur * (c.playback.speed || 1)) : nextDur,
                    }));
                  }}
                  className="w-16 rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] text-white"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  onUpdateClip(selectedClip.id, (clip) => ({
                    ...clip,
                    transform: createDefaultTransform("contain"),
                  }))
                }
                data-testid="ve-reset-transform-btn"
                className="flex items-center gap-1 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300 hover:text-white"
              >
                <RotateCcw className="h-2.5 w-2.5" /> Reset
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <NumRow label="Pos X" value={t.positionX} min={-project.canvasWidth} max={project.canvasWidth} suffix="px" testId="ve-pos-x" onChange={(v) => updateTransform({ positionX: v })} />
              <NumRow label="Pos Y" value={t.positionY} min={-project.canvasHeight} max={project.canvasHeight} suffix="px" testId="ve-pos-y" onChange={(v) => updateTransform({ positionY: v })} />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-zinc-400">Skala X / Y</span>
                <button
                  type="button"
                  onClick={() => updateTransform({ uniformScale: !t.uniformScale })}
                  className="flex items-center gap-1 text-sky-400"
                >
                  {t.uniformScale ? <><Link2 className="h-3 w-3" /> Uniform</> : <><Unlink2 className="h-3 w-3 text-zinc-400" /> Bebas</>}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <NumRow
                  label="Scale X"
                  value={t.scaleX}
                  min={0.1}
                  max={3}
                  step={0.05}
                  suffix="×"
                  testId="ve-scale-x"
                  onChange={(v) =>
                    updateTransform(
                      t.uniformScale
                        ? { scaleX: v, scaleY: v, fitMode: "custom" }
                        : { scaleX: v, fitMode: "custom" },
                    )
                  }
                />
                <NumRow
                  label="Scale Y"
                  value={t.scaleY}
                  min={0.1}
                  max={3}
                  step={0.05}
                  suffix="×"
                  testId="ve-scale-y"
                  onChange={(v) =>
                    updateTransform(
                      t.uniformScale
                        ? { scaleX: v, scaleY: v, fitMode: "custom" }
                        : { scaleY: v, fitMode: "custom" },
                    )
                  }
                />
              </div>
            </div>

            <NumRow label="Rotation" value={t.rotation} min={-180} max={180} suffix="°" testId="ve-rotation" onChange={(v) => updateTransform({ rotation: v })} />
            <div className="grid grid-cols-2 gap-2">
              <NumRow label="Anchor X" value={t.anchorX} min={0} max={1} step={0.05} onChange={(v) => updateTransform({ anchorX: v })} />
              <NumRow label="Anchor Y" value={t.anchorY} min={0} max={1} step={0.05} onChange={(v) => updateTransform({ anchorY: v })} />
            </div>
            <NumRow label="Opacity" value={t.opacity} min={0} max={1} step={0.05} testId="ve-opacity" onChange={(v) => updateTransform({ opacity: v })} />

            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" onClick={() => updateTransform({ fitMode: "contain", scaleX: 1, scaleY: 1, positionX: 0, positionY: 0 })} data-testid="ve-fit-btn" className="flex items-center justify-center gap-1 rounded bg-zinc-800 py-1 text-[10px] font-semibold hover:bg-zinc-700"><Minimize className="h-3 w-3" /> Fit Canvas</button>
              <button type="button" onClick={() => updateTransform({ fitMode: "cover", scaleX: 1, scaleY: 1, positionX: 0, positionY: 0 })} data-testid="ve-fill-btn" className="flex items-center justify-center gap-1 rounded bg-zinc-800 py-1 text-[10px] font-semibold hover:bg-zinc-700"><Maximize className="h-3 w-3" /> Fill Canvas</button>
              <button type="button" onClick={() => updateTransform({ flipH: !t.flipH })} data-testid="ve-flip-h-btn" className={`flex items-center justify-center gap-1 rounded py-1 text-[10px] font-semibold ${t.flipH ? "bg-sky-600 text-white" : "bg-zinc-800 hover:bg-zinc-700"}`}><FlipHorizontal className="h-3 w-3" /> Flip H</button>
              <button type="button" onClick={() => updateTransform({ flipV: !t.flipV })} data-testid="ve-flip-v-btn" className={`flex items-center justify-center gap-1 rounded py-1 text-[10px] font-semibold ${t.flipV ? "bg-sky-600 text-white" : "bg-zinc-800 hover:bg-zinc-700"}`}><FlipVertical className="h-3 w-3" /> Flip V</button>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-semibold text-zinc-400">Picture-in-Picture (PiP)</span>
              <div className="grid grid-cols-5 gap-1">
                {([{ id: "top-left", label: "TL" }, { id: "top-right", label: "TR" }, { id: "bottom-left", label: "BL" }, { id: "bottom-right", label: "BR" }, { id: "center-card", label: "Mid" }] as const).map((p) => (
                  <button key={p.id} type="button" onClick={() => applyPip(p.id)} data-testid={`ve-pip-${p.id}`} className="rounded border border-zinc-800 bg-zinc-950 py-1 text-[10px] font-semibold text-zinc-300 hover:border-sky-500 hover:text-sky-300">
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </CollapsibleSection>
        )}

        {/* MODULE 5 — IMAGE EDITING (Border, Shadow, Corner Radius, Mask, Ken Burns) */}
        {isVisual && selectedClip.kind !== "text" && (
          <CollapsibleSection
            title="Image Style, Mask & Ken Burns"
            icon={<Frame className="h-3.5 w-3.5 text-emerald-400" />}
            defaultOpen={selectedClip.kind === "image"}
            testId="ve-image-style-section"
          >
            <div className="grid grid-cols-2 gap-2">
              <NumRow label="Corner Radius" value={imgStyle.cornerRadius} min={0} max={240} suffix="px" testId="ve-corner-radius" onChange={(v) => updateImageStyle({ cornerRadius: v })} />
              <NumRow label="Border Width" value={imgStyle.borderWidth} min={0} max={40} suffix="px" testId="ve-border-width" onChange={(v) => updateImageStyle({ borderWidth: v })} />
            </div>
            {imgStyle.borderWidth > 0 && (
              <label className="flex items-center justify-between text-[10px] text-zinc-400">
                <span>Warna Border</span>
                <input type="color" value={imgStyle.borderColor} onChange={(e) => updateImageStyle({ borderColor: e.target.value })} className="h-5 w-8 bg-transparent" />
              </label>
            )}

            {/* Shadow */}
            <div className="space-y-1.5 rounded bg-zinc-950/60 p-2">
              <label className="flex items-center justify-between text-[10px] font-semibold text-zinc-300">
                <span>Drop Shadow</span>
                <input type="checkbox" checked={imgStyle.shadowEnabled} onChange={(e) => updateImageStyle({ shadowEnabled: e.target.checked })} data-testid="ve-shadow-toggle" className="accent-emerald-500" />
              </label>
              {imgStyle.shadowEnabled && (
                <div className="grid grid-cols-2 gap-2">
                  <NumRow label="Blur" value={imgStyle.shadowBlur} min={0} max={80} suffix="px" onChange={(v) => updateImageStyle({ shadowBlur: v })} />
                  <NumRow label="Offset Y" value={imgStyle.shadowOffsetY} min={-60} max={60} suffix="px" onChange={(v) => updateImageStyle({ shadowOffsetY: v })} />
                  <NumRow label="Offset X" value={imgStyle.shadowOffsetX} min={-60} max={60} suffix="px" onChange={(v) => updateImageStyle({ shadowOffsetX: v })} />
                  <label className="flex items-center justify-between text-[10px] text-zinc-400">
                    <span>Warna</span>
                    <input type="color" value={imgStyle.shadowColor} onChange={(e) => updateImageStyle({ shadowColor: e.target.value })} className="h-4 w-6 bg-transparent" />
                  </label>
                </div>
              )}
            </div>

            {/* Image Mask */}
            <div className="space-y-1.5 rounded bg-zinc-950/60 p-2">
              <label className="flex items-center justify-between text-[10px] font-semibold text-zinc-300">
                <span>Image Mask</span>
                <select
                  value={imgStyle.maskShape}
                  onChange={(e) => updateImageStyle({ maskShape: e.target.value as ImageMaskShape })}
                  data-testid="ve-mask-select"
                  className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-100 outline-none"
                >
                  {IMAGE_MASK_SHAPES.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </label>
              {imgStyle.maskShape !== "none" && (
                <div className="grid grid-cols-2 gap-2">
                  <NumRow label="Scale" value={imgStyle.maskScale} min={0.3} max={1.6} step={0.05} suffix="×" onChange={(v) => updateImageStyle({ maskScale: v })} />
                  <NumRow label="Feather" value={imgStyle.maskFeather} min={0} max={100} suffix="px" onChange={(v) => updateImageStyle({ maskFeather: v })} />
                  <NumRow label="Offset X" value={imgStyle.maskOffsetX} min={-0.5} max={0.5} step={0.02} onChange={(v) => updateImageStyle({ maskOffsetX: v })} />
                  <NumRow label="Offset Y" value={imgStyle.maskOffsetY} min={-0.5} max={0.5} step={0.02} onChange={(v) => updateImageStyle({ maskOffsetY: v })} />
                </div>
              )}
            </div>

            {/* Ken Burns Animation */}
            <div className="space-y-1.5 rounded border border-emerald-500/30 bg-emerald-950/15 p-2">
              <label className="flex items-center justify-between text-[10px] font-bold text-emerald-300">
                <span>Ken Burns Animation</span>
                <input type="checkbox" checked={imgStyle.kenBurnsEnabled} onChange={(e) => updateImageStyle({ kenBurnsEnabled: e.target.checked })} data-testid="ve-kenburns-toggle" className="accent-emerald-500" />
              </label>
              {imgStyle.kenBurnsEnabled && (
                <div className="grid grid-cols-2 gap-2">
                  <NumRow label="Start Scale" value={imgStyle.kenBurnsStartScale} min={0.6} max={2} step={0.05} suffix="×" onChange={(v) => updateImageStyle({ kenBurnsStartScale: v })} />
                  <NumRow label="End Scale" value={imgStyle.kenBurnsEndScale} min={0.6} max={2.2} step={0.05} suffix="×" onChange={(v) => updateImageStyle({ kenBurnsEndScale: v })} />
                  <NumRow label="End Pan X" value={imgStyle.kenBurnsEndX} min={-300} max={300} suffix="px" onChange={(v) => updateImageStyle({ kenBurnsEndX: v })} />
                  <NumRow label="End Pan Y" value={imgStyle.kenBurnsEndY} min={-300} max={300} suffix="px" onChange={(v) => updateImageStyle({ kenBurnsEndY: v })} />
                </div>
              )}
            </div>
          </CollapsibleSection>
        )}

        {/* CROP */}
        {isVisual && selectedClip.kind !== "text" && (
          <CollapsibleSection title="Crop (%)" icon={<Crop className="h-3.5 w-3.5 text-zinc-300" />}>
            <div className="grid grid-cols-2 gap-2">
              <NumRow label="Atas" value={t.cropTop} min={0} max={45} suffix="%" onChange={(v) => updateTransform({ cropTop: v })} />
              <NumRow label="Bawah" value={t.cropBottom} min={0} max={45} suffix="%" onChange={(v) => updateTransform({ cropBottom: v })} />
              <NumRow label="Kiri" value={t.cropLeft} min={0} max={45} suffix="%" onChange={(v) => updateTransform({ cropLeft: v })} />
              <NumRow label="Kanan" value={t.cropRight} min={0} max={45} suffix="%" onChange={(v) => updateTransform({ cropRight: v })} />
            </div>
          </CollapsibleSection>
        )}

        {/* MODULE 7 — UNIVERSAL KEYFRAME ANIMATION */}
        <CollapsibleSection
          title="Keyframes"
          icon={<Diamond className="h-3.5 w-3.5 text-amber-300" />}
          badge={clipKeyframes.length}
          testId="ve-keyframes-section"
        >
          <div className="grid grid-cols-2 gap-1.5 text-[10px]">
            <label className="space-y-0.5">
              <span className="text-zinc-400">Properti</span>
              <select
                value={kfProp}
                onChange={(e) => setKfProp(e.target.value as KeyframeProperty)}
                data-testid="ve-kf-prop-select"
                className="w-full rounded border border-zinc-700 bg-zinc-950 px-1 py-1 text-zinc-100 outline-none"
              >
                {KEYFRAME_PROPERTIES.map((p) => (
                  <option key={p.property} value={p.property}>{p.label}</option>
                ))}
              </select>
            </label>
            <label className="space-y-0.5">
              <span className="text-zinc-400">Easing</span>
              <select
                value={kfEasing}
                onChange={(e) => {
                  const next = e.target.value as KeyframeEasing;
                  setKfEasing(next);
                  const found = KEYFRAME_EASING_OPTIONS.find((o) => o.id === next);
                  if (found) setKfBezier(found.defaultBezier);
                }}
                data-testid="ve-kf-easing-select"
                className="w-full rounded border border-zinc-700 bg-zinc-950 px-1 py-1 text-zinc-100 outline-none"
              >
                {KEYFRAME_EASING_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
          </div>

          {(kfEasing === "cubic_bezier" || kfEasing === "custom") && (
            <div className="grid grid-cols-4 gap-1 rounded bg-zinc-950 p-1.5 text-[9px]">
              {(["x1", "y1", "x2", "y2"] as const).map((lbl, idx) => (
                <label key={lbl} className="space-y-0.5 text-center text-zinc-400">
                  <span>{lbl}</span>
                  <input
                    type="number"
                    step={0.05}
                    value={kfBezier[idx]}
                    onChange={(e) => {
                      const next: [number, number, number, number] = [...kfBezier];
                      next[idx] = Number(e.target.value);
                      setKfBezier(next);
                    }}
                    className="w-full rounded border border-zinc-800 bg-zinc-900 px-1 py-0.5 text-center font-mono text-zinc-100"
                  />
                </label>
              ))}
            </div>
          )}

          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => handleAddKeyframe(kfProp)}
              data-testid="ve-add-keyframe-btn"
              className="flex flex-1 items-center justify-center gap-1 rounded bg-amber-600 px-2 py-1 text-[10px] font-bold text-zinc-950 hover:bg-amber-500"
            >
              <Plus className="h-3 w-3" /> Add ({localTimeSec.toFixed(2)}s)
            </button>
            <button
              type="button"
              disabled={clipKeyframes.length === 0}
              onClick={() => onCopyKeyframes(clipKeyframes)}
              title="Copy semua keyframe klip"
              className="rounded border border-zinc-700 bg-zinc-950 p-1 text-zinc-300 hover:text-white disabled:opacity-40"
            >
              <Copy className="h-3 w-3" />
            </button>
            <button
              type="button"
              disabled={keyframeClipboard.length === 0}
              onClick={() =>
                onUpdateClip(selectedClip.id, (clip) => ({
                  ...clip,
                  keyframes: pasteKeyframesAtTime(
                    clip.keyframes,
                    keyframeClipboard,
                    localTimeSec,
                    clip.duration,
                  ),
                }))
              }
              title="Paste keyframe di playhead"
              className="rounded border border-zinc-700 bg-zinc-950 p-1 text-zinc-300 hover:text-white disabled:opacity-40"
            >
              <ClipboardPaste className="h-3 w-3" />
            </button>
          </div>

          {clipKeyframes.length > 0 && (
            <div className="max-h-36 space-y-1 overflow-y-auto pr-0.5">
              {clipKeyframes.map((kf) => (
                <div
                  key={kf.id}
                  className="flex items-center justify-between gap-1 rounded border border-zinc-800 bg-zinc-950/70 px-1.5 py-1 text-[10px]"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-amber-300">{kf.property}</span>
                    <span className="ml-1 font-mono text-zinc-400">
                      ={Number(kf.value.toFixed(2))}
                    </span>
                  </div>
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    max={selectedClip.duration}
                    value={Number(kf.timeSec.toFixed(2))}
                    onChange={(e) =>
                      onUpdateClip(selectedClip.id, (clip) => ({
                        ...clip,
                        keyframes: moveKeyframe(clip.keyframes, kf.id, Number(e.target.value), clip.duration),
                      }))
                    }
                    className="w-12 rounded border border-zinc-800 bg-zinc-900 px-1 py-0.5 font-mono text-[9px] text-zinc-200"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateClip(selectedClip.id, (clip) => ({
                        ...clip,
                        keyframes: deleteKeyframe(clip.keyframes, kf.id),
                      }))
                    }
                    className="text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </CollapsibleSection>

        {/* MODULE 11 — MASKING & COMPOSITING */}
        {isVisual && (
          <MaskingCompositingSection
            mask={selectedClip.mask}
            compositing={selectedClip.compositing}
            onChangeMask={(nextMask) =>
              onUpdateClip(selectedClip.id, (clip) => ({ ...clip, mask: nextMask }))
            }
            onChangeCompositing={(nextComp) =>
              onUpdateClip(selectedClip.id, (clip) => ({ ...clip, compositing: nextComp }))
            }
            onAddMaskKeyframe={(prop, val) => handleAddKeyframe(prop, val)}
          />
        )}

        {/* MODULE 8 — COLOR CORRECTION & GRADING */}
        {isVisual && selectedClip.kind !== "text" && (
          <ColorGradingSection
            value={selectedClip.colorGrade}
            savedPresets={project.savedColorPresets ?? []}
            onChange={updateColorGrade}
            onSavePreset={onSaveColorPreset}
            onNotify={onNotify}
          />
        )}

        {/* PLAYBACK / SPEED / REVERSE / FREEZE / AUDIO */}
        <CollapsibleSection title="Kecepatan & Playback" testId="ve-playback-section">
          <NumRow label="Speed" value={pb.speed} min={0.25} max={4} step={0.05} suffix="×" testId="ve-speed-slider" onChange={(v) => onUpdateClip(selectedClip.id, (clip) => applySpeedToClip(clip, v, project.fps))} />
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" onClick={() => onUpdateClip(selectedClip.id, (clip) => ({ ...clip, playback: { ...clip.playback, reverse: !clip.playback.reverse } }))} data-testid="ve-reverse-btn" className={`rounded py-1 text-[10px] font-semibold ${pb.reverse ? "bg-amber-600 text-white" : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"}`}>
              Reverse {pb.reverse ? "ON" : "OFF"}
            </button>
            <button type="button" onClick={() => onUpdateClip(selectedClip.id, (clip) => ({ ...clip, playback: { ...clip.playback, freezeFrame: !clip.playback.freezeFrame } }))} data-testid="ve-freeze-btn" className={`flex items-center justify-center gap-1 rounded py-1 text-[10px] font-semibold ${pb.freezeFrame ? "bg-cyan-600 text-white" : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"}`}>
              <Snowflake className="h-3 w-3" /> Freeze {pb.freezeFrame ? "ON" : "OFF"}
            </button>
          </div>
          {pb.freezeFrame && (
            <button type="button" onClick={freezeAtCurrentPlayhead} className="w-full rounded border border-cyan-500/40 bg-cyan-950/30 py-1 text-[10px] font-medium text-cyan-300">
              Bekukan di Playhead ({pb.freezeAtSec.toFixed(2)}s)
            </button>
          )}
          <SpeedRampSection
            clip={selectedClip}
            fps={project.fps}
            onReplaceClip={(nextClip) => onUpdateClip(selectedClip.id, () => nextClip)}
          />
          {isAudioCapable && (
            <div className="space-y-2 border-t border-zinc-800 pt-2">
              <div className="flex items-end gap-1">
                <div className="flex-1">
                  <NumRow label="Volume Klip" value={pb.volume} min={0} max={2} step={0.05} suffix="×" onChange={(v) => onUpdateClip(selectedClip.id, (clip) => ({ ...clip, playback: { ...clip.playback, volume: v } }))} />
                </div>
                <button
                  type="button"
                  title="Tambah Keyframe Volume"
                  onClick={() => handleAddKeyframe("volume", pb.volume)}
                  className="mb-0.5 rounded bg-zinc-800 p-1 text-amber-300 hover:bg-zinc-700"
                >
                  <Diamond className="h-3 w-3" />
                </button>
              </div>
              <label className="flex items-center gap-2 text-[11px] text-zinc-300">
                <input type="checkbox" checked={pb.muted} onChange={(e) => onUpdateClip(selectedClip.id, (clip) => ({ ...clip, playback: { ...clip.playback, muted: e.target.checked } }))} className="accent-sky-500" />
                Mute audio klip ini
              </label>
              <div className="grid grid-cols-2 gap-2">
                <NumRow label="Fade In" value={pb.fadeInSec} min={0} max={Math.max(1, selectedClip.duration / 2)} step={0.1} suffix="s" onChange={(v) => onUpdateClip(selectedClip.id, (clip) => ({ ...clip, playback: { ...clip.playback, fadeInSec: v } }))} />
                <NumRow label="Fade Out" value={pb.fadeOutSec} min={0} max={Math.max(1, selectedClip.duration / 2)} step={0.1} suffix="s" onChange={(v) => onUpdateClip(selectedClip.id, (clip) => ({ ...clip, playback: { ...clip.playback, fadeOutSec: v } }))} />
              </div>
            </div>
          )}
        </CollapsibleSection>

        {/* MODULE 9 — EFFECTS STACK (35 Video Effects) */}
        {isVisual && (
          <CollapsibleSection
            title="Efek Aktif"
            icon={<Sparkles className="h-3.5 w-3.5 text-sky-400" />}
            badge={selectedClip.effects.length}
            defaultOpen={selectedClip.effects.length > 0}
            testId="ve-effects-stack-section"
          >
            {selectedClip.effects.length === 0 ? (
              <p className="text-[10px] text-zinc-500">
                Tambahkan dari tab Efek (35 efek video tersedia).
              </p>
            ) : (
              <div className="space-y-2">
                {selectedClip.effects.map((fx) => {
                  const def = PHASE2_VIDEO_EFFECT_LIBRARY.find((d) => d.type === fx.type);
                  return (
                    <div key={fx.id} className="space-y-1.5 rounded border border-zinc-800 bg-zinc-950/70 p-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-zinc-200">{fx.label}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title="Keyframe Effect Intensity"
                            onClick={() => handleAddKeyframe("effectIntensity", fx.intensity)}
                            className="text-amber-400 hover:text-amber-300"
                          >
                            <Diamond className="h-3 w-3" />
                          </button>
                          <button type="button" onClick={() => updateEffect(fx.id, { enabled: !fx.enabled })} className="text-zinc-400 hover:text-white">
                            {fx.enabled ? <Eye className="h-3 w-3 text-sky-400" /> : <EyeOff className="h-3 w-3" />}
                          </button>
                          <button type="button" onClick={() => removeEffect(fx.id)} className="text-zinc-400 hover:text-rose-400">
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <NumRow
                        label="Intensitas"
                        value={fx.intensity}
                        min={def?.min ?? 0}
                        max={def?.max ?? 2}
                        step={def?.step ?? 0.05}
                        suffix={def?.unit ?? ""}
                        onChange={(v) => updateEffect(fx.id, { intensity: v })}
                      />
                      {def?.paramLabel && (
                        <NumRow
                          label={def.paramLabel}
                          value={fx.param ?? def.defaultParam ?? 0}
                          min={def.paramMin ?? 0}
                          max={def.paramMax ?? 100}
                          step={def.paramStep ?? 1}
                          onChange={(v) => updateEffect(fx.id, { param: v })}
                        />
                      )}
                      <div className="grid grid-cols-2 gap-1.5 text-[9px]">
                        <label className="flex items-center justify-between text-zinc-400">
                          <span>Mulai</span>
                          <input
                            type="number"
                            step={0.1}
                            min={0}
                            max={selectedClip.duration}
                            value={fx.startOffsetSec ?? 0}
                            onChange={(e) => updateEffect(fx.id, { startOffsetSec: Math.max(0, Number(e.target.value)) })}
                            className="w-12 rounded border border-zinc-800 bg-zinc-900 px-1 py-0.5 font-mono text-zinc-200"
                          />
                        </label>
                        <label className="flex items-center justify-between text-zinc-400">
                          <span>Durasi</span>
                          <input
                            type="number"
                            step={0.1}
                            min={0}
                            max={selectedClip.duration}
                            value={fx.durationSec ?? 0}
                            title="0 = sepanjang klip"
                            onChange={(e) => updateEffect(fx.id, { durationSec: Math.max(0, Number(e.target.value)) })}
                            className="w-12 rounded border border-zinc-800 bg-zinc-900 px-1 py-0.5 font-mono text-zinc-200"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CollapsibleSection>
        )}

        {/* MODULE 10 — TRANSITIONS */}
        {isVisual && (
          <CollapsibleSection title="Transisi" testId="ve-transitions-section">
            {(["in", "out"] as const).map((dir) => {
              const tr = dir === "in" ? selectedClip.transitionIn : selectedClip.transitionOut;
              const field = dir === "in" ? "transitionIn" : "transitionOut";
              return (
                <div key={dir} className="space-y-1.5 rounded bg-zinc-950/60 p-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-zinc-300">
                      {dir === "in" ? "Masuk (In)" : "Keluar (Out)"}
                    </span>
                    <select
                      value={tr.type}
                      onChange={(e) => {
                        const type = e.target.value as EditorTransitionType;
                        const def = PHASE2_TRANSITION_LIBRARY.find((d) => d.type === type);
                        onUpdateClip(selectedClip.id, (clip) => ({
                          ...clip,
                          [field]: {
                            ...clip[field],
                            type,
                            durationSec:
                              type === "none" ? 0 : tr.durationSec || def?.defaultDurationSec || 0.6,
                          },
                        }));
                      }}
                      className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-200 outline-none"
                    >
                      {PHASE2_TRANSITION_LIBRARY.map((opt) => (
                        <option key={opt.type} value={opt.type}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  {tr.type !== "none" && (
                    <>
                      <NumRow label="Durasi" value={tr.durationSec} min={0.1} max={Math.max(0.5, selectedClip.duration / 2)} step={0.1} suffix="s" onChange={(v) => onUpdateClip(selectedClip.id, (clip) => ({ ...clip, [field]: { ...clip[field], durationSec: v } }))} />
                      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                        <label className="space-y-0.5">
                          <span className="text-zinc-400">Arah</span>
                          <select
                            value={tr.direction ?? "left"}
                            onChange={(e) => onUpdateClip(selectedClip.id, (clip) => ({ ...clip, [field]: { ...clip[field], direction: e.target.value as TransitionDirection } }))}
                            className="w-full rounded border border-zinc-800 bg-zinc-900 px-1 py-0.5 text-zinc-200"
                          >
                            <option value="left">Kiri</option>
                            <option value="right">Kanan</option>
                            <option value="up">Atas</option>
                            <option value="down">Bawah</option>
                            <option value="in">Masuk</option>
                            <option value="out">Keluar</option>
                          </select>
                        </label>
                        <NumRow label="Intensitas" value={tr.intensity ?? 1} min={0.2} max={1.5} step={0.1} onChange={(v) => onUpdateClip(selectedClip.id, (clip) => ({ ...clip, [field]: { ...clip[field], intensity: v } }))} />
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </CollapsibleSection>
        )}
      </div>
    </div>
  );
};
