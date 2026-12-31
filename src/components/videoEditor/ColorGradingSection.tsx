import React, { useRef, useState } from "react";
import { Palette, RotateCcw, Save, SplitSquareHorizontal, Upload } from "lucide-react";
import {
  createDefaultColorGrading,
  type ColorGradePreset,
  type ColorGradingSettings,
  type RGBTriple,
} from "../../types/videoEditor";
import {
  BUILTIN_COLOR_PRESETS,
  createPresetFromColorGrade,
  parseCubeLut,
} from "../../utils/colorGradingEngine";

interface ColorGradingSectionProps {
  value: ColorGradingSettings | undefined;
  savedPresets: ColorGradePreset[];
  onChange: (next: ColorGradingSettings) => void;
  onSavePreset: (preset: ColorGradePreset) => void;
  onNotify?: (msg: string) => void;
}

const GradeSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  testId?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step = 1, testId, onChange }) => (
  <div className="space-y-0.5">
    <div className="flex justify-between text-[10px]">
      <span className="text-zinc-400">{label}</span>
      <span className="font-mono text-zinc-200">{Number(value.toFixed(step < 0.1 ? 2 : 0))}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      data-testid={testId}
      onChange={(e) => onChange(Number(e.target.value))}
      className="h-1 w-full cursor-pointer accent-amber-500"
    />
  </div>
);

const ColorWheel: React.FC<{
  label: string;
  triple: RGBTriple;
  onChange: (next: RGBTriple) => void;
}> = ({ label, triple, onChange }) => {
  const [r, g, b] = triple;
  const updateChannel = (idx: 0 | 1 | 2, val: number) => {
    const next: RGBTriple = [r, g, b];
    next[idx] = val;
    onChange(next);
  };
  return (
    <div className="rounded border border-zinc-800 bg-zinc-950/70 p-1.5 space-y-1">
      <div className="flex items-center justify-between text-[10px] font-semibold text-zinc-300">
        <span>{label}</span>
        <span
          className="h-2.5 w-2.5 rounded-full ring-1 ring-white/25"
          style={{
            backgroundColor: `rgb(${Math.round(128 + r * 240)}, ${Math.round(128 + g * 240)}, ${Math.round(128 + b * 240)})`,
          }}
        />
      </div>
      <div className="grid grid-cols-3 gap-1">
        <label className="text-[9px] text-rose-400">
          R
          <input
            type="range"
            min={-0.5}
            max={0.5}
            step={0.02}
            value={r}
            onChange={(e) => updateChannel(0, Number(e.target.value))}
            className="h-1 w-full accent-rose-500"
          />
        </label>
        <label className="text-[9px] text-emerald-400">
          G
          <input
            type="range"
            min={-0.5}
            max={0.5}
            step={0.02}
            value={g}
            onChange={(e) => updateChannel(1, Number(e.target.value))}
            className="h-1 w-full accent-emerald-500"
          />
        </label>
        <label className="text-[9px] text-sky-400">
          B
          <input
            type="range"
            min={-0.5}
            max={0.5}
            step={0.02}
            value={b}
            onChange={(e) => updateChannel(2, Number(e.target.value))}
            className="h-1 w-full accent-sky-500"
          />
        </label>
      </div>
    </div>
  );
};

export const ColorGradingSection: React.FC<ColorGradingSectionProps> = ({
  value,
  savedPresets,
  onChange,
  onSavePreset,
  onNotify,
}) => {
  const grade = value ?? createDefaultColorGrading();
  const [subTab, setSubTab] = useState<"basic" | "curves" | "wheels" | "presets">("basic");
  const [presetName, setPresetName] = useState("");
  const lutInputRef = useRef<HTMLInputElement>(null);

  const patch = (next: Partial<ColorGradingSettings>) => {
    onChange({ ...grade, ...next, enabled: true });
  };

  const handleLutUpload = async (file: File) => {
    try {
      const txt = await file.text();
      const parsed = parseCubeLut(txt, file.name.replace(/\.cube$/i, ""));
      if (!parsed) {
        onNotify?.("File LUT .cube tidak valid.");
        return;
      }
      patch({
        lutName: parsed.lutName,
        lutSize: parsed.lutSize,
        lutData: parsed.lutData,
      });
      onNotify?.(`LUT "${parsed.lutName}" dimuat.`);
    } catch {
      onNotify?.("Gagal membaca file LUT.");
    }
  };

  const allPresets = [...BUILTIN_COLOR_PRESETS, ...savedPresets];

  return (
    <section
      className="space-y-2 rounded-md border border-zinc-800 bg-zinc-900/40 p-2.5"
      data-testid="ve-color-grading-section"
    >
      <input
        ref={lutInputRef}
        type="file"
        accept=".cube,.txt"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleLutUpload(f);
          e.target.value = "";
        }}
      />

      <div className="flex items-center justify-between gap-1">
        <h4 className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-200 uppercase">
          <Palette className="h-3.5 w-3.5 text-amber-400" />
          Color Grading
        </h4>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChange({ ...grade, enabled: !grade.enabled })}
            data-testid="ve-grade-toggle"
            className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
              grade.enabled ? "bg-amber-600 text-zinc-950" : "bg-zinc-800 text-zinc-400"
            }`}
          >
            {grade.enabled ? "ON" : "OFF"}
          </button>
          <button
            type="button"
            onClick={() => onChange(createDefaultColorGrading())}
            title="Reset Color Grading"
            className="rounded bg-zinc-800 p-1 text-zinc-300 hover:text-white"
          >
            <RotateCcw className="h-2.5 w-2.5" />
          </button>
        </div>
      </div>

      {/* Before / After Preview Toggle */}
      <div className="space-y-1">
        <button
          type="button"
          onClick={() =>
            onChange({
              ...grade,
              enabled: true,
              beforeAfterEnabled: !grade.beforeAfterEnabled,
            })
          }
          data-testid="ve-before-after-btn"
          className={`flex w-full items-center justify-center gap-1.5 rounded py-1 text-[10px] font-semibold transition ${
            grade.beforeAfterEnabled
              ? "bg-amber-600/30 text-amber-300 ring-1 ring-amber-500/60"
              : "bg-zinc-950 text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <SplitSquareHorizontal className="h-3 w-3" />
          Before / After Split {grade.beforeAfterEnabled ? "ON" : "OFF"}
        </button>
        {grade.beforeAfterEnabled && (
          <GradeSlider
            label="Posisi Divider"
            value={grade.beforeAfterSplit}
            min={0.1}
            max={0.9}
            step={0.02}
            onChange={(v) => patch({ beforeAfterSplit: v })}
          />
        )}
      </div>

      {/* Sub Tabs */}
      <div className="grid grid-cols-4 gap-0.5 rounded bg-zinc-950 p-0.5 text-[10px] font-semibold">
        {(
          [
            { id: "basic", label: "Basic" },
            { id: "curves", label: "Curves" },
            { id: "wheels", label: "Wheels" },
            { id: "presets", label: "LUT/Preset" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`rounded py-1 transition ${
              subTab === t.id ? "bg-amber-600 text-zinc-950" : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === "basic" && (
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-2">
            <GradeSlider label="Brightness" value={grade.brightness} min={-100} max={100} testId="ve-grade-brightness" onChange={(v) => patch({ brightness: v })} />
            <GradeSlider label="Exposure" value={grade.exposure} min={-2} max={2} step={0.05} onChange={(v) => patch({ exposure: v })} />
            <GradeSlider label="Contrast" value={grade.contrast} min={-100} max={100} onChange={(v) => patch({ contrast: v })} />
            <GradeSlider label="Saturation" value={grade.saturation} min={-100} max={100} onChange={(v) => patch({ saturation: v })} />
            <GradeSlider label="Temperature" value={grade.temperature} min={-100} max={100} testId="ve-grade-temp" onChange={(v) => patch({ temperature: v })} />
            <GradeSlider label="Tint" value={grade.tint} min={-100} max={100} onChange={(v) => patch({ tint: v })} />
            <GradeSlider label="Highlights" value={grade.highlights} min={-100} max={100} onChange={(v) => patch({ highlights: v })} />
            <GradeSlider label="Shadows" value={grade.shadows} min={-100} max={100} onChange={(v) => patch({ shadows: v })} />
            <GradeSlider label="Whites" value={grade.whites} min={-100} max={100} onChange={(v) => patch({ whites: v })} />
            <GradeSlider label="Blacks" value={grade.blacks} min={-100} max={100} onChange={(v) => patch({ blacks: v })} />
          </div>
          <div className="border-t border-zinc-800 pt-1.5 space-y-1.5">
            <p className="text-[10px] font-semibold text-zinc-400">HSL & Detail</p>
            <div className="grid grid-cols-3 gap-1.5">
              <GradeSlider label="Hue" value={grade.hslHue} min={-180} max={180} onChange={(v) => patch({ hslHue: v })} />
              <GradeSlider label="Sat" value={grade.hslSaturation} min={-100} max={100} onChange={(v) => patch({ hslSaturation: v })} />
              <GradeSlider label="Lum" value={grade.hslLuminance} min={-100} max={100} onChange={(v) => patch({ hslLuminance: v })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <GradeSlider label="Vignette" value={grade.vignette} min={0} max={1} step={0.05} onChange={(v) => patch({ vignette: v })} />
              <GradeSlider label="Sharpen" value={grade.sharpen} min={0} max={1} step={0.05} onChange={(v) => patch({ sharpen: v })} />
              <GradeSlider label="Grain" value={grade.grain} min={0} max={1} step={0.05} onChange={(v) => patch({ grain: v })} />
              <GradeSlider label="Dehaze" value={grade.dehaze} min={-1} max={1} step={0.05} onChange={(v) => patch({ dehaze: v })} />
            </div>
          </div>
        </div>
      )}

      {subTab === "curves" && (
        <div className="space-y-2">
          {(
            [
              { key: "curveMaster", label: "Master Curve", color: "text-zinc-200" },
              { key: "curveRed", label: "Red Curve", color: "text-rose-400" },
              { key: "curveGreen", label: "Green Curve", color: "text-emerald-400" },
              { key: "curveBlue", label: "Blue Curve", color: "text-sky-400" },
            ] as const
          ).map((c) => {
            const triple = grade[c.key];
            return (
              <div key={c.key} className="rounded border border-zinc-800 bg-zinc-950/70 p-1.5 space-y-1">
                <span className={`text-[10px] font-semibold ${c.color}`}>{c.label}</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["Shadow", "Mid", "High"] as const).map((pt, idx) => (
                    <GradeSlider
                      key={pt}
                      label={pt}
                      value={triple[idx]}
                      min={-1}
                      max={1}
                      step={0.05}
                      onChange={(v) => {
                        const next: RGBTriple = [triple[0], triple[1], triple[2]];
                        next[idx] = v;
                        patch({ [c.key]: next });
                      }}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subTab === "wheels" && (
        <div className="space-y-1.5">
          <ColorWheel label="Lift (Shadows)" triple={grade.lift} onChange={(next) => patch({ lift: next })} />
          <ColorWheel label="Gamma (Midtones)" triple={grade.gamma} onChange={(next) => patch({ gamma: next })} />
          <ColorWheel label="Gain (Highlights)" triple={grade.gain} onChange={(next) => patch({ gain: next })} />
        </div>
      )}

      {subTab === "presets" && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => lutInputRef.current?.click()}
              className="flex flex-1 items-center justify-center gap-1 rounded border border-zinc-700 bg-zinc-950 py-1 text-[10px] font-semibold text-sky-300 hover:bg-zinc-800"
            >
              <Upload className="h-3 w-3" />
              Import .cube LUT
            </button>
            {grade.lutName && (
              <button
                type="button"
                onClick={() => patch({ lutName: undefined, lutSize: undefined, lutData: undefined })}
                className="rounded bg-zinc-800 px-2 py-1 text-[10px] text-rose-300 hover:text-rose-200"
              >
                Hapus
              </button>
            )}
          </div>
          {grade.lutName && (
            <p className="truncate text-[10px] text-emerald-400">LUT aktif: {grade.lutName}</p>
          )}

          {/* Save Preset */}
          <div className="flex gap-1">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Nama preset baru..."
              data-testid="ve-grade-preset-name"
              className="min-w-0 flex-1 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-[10px] text-white outline-none focus:border-amber-500"
            />
            <button
              type="button"
              onClick={() => {
                const preset = createPresetFromColorGrade(presetName || "Preset Kustom", grade);
                onSavePreset(preset);
                setPresetName("");
                onNotify?.(`Preset "${preset.name}" disimpan.`);
              }}
              data-testid="ve-grade-save-preset-btn"
              className="flex items-center gap-1 rounded bg-amber-600 px-2 py-1 text-[10px] font-bold text-zinc-950 hover:bg-amber-500"
            >
              <Save className="h-3 w-3" />
              Simpan
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1">
            {allPresets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  onChange({
                    ...createDefaultColorGrading(),
                    ...p.settings,
                    beforeAfterEnabled: grade.beforeAfterEnabled,
                    beforeAfterSplit: grade.beforeAfterSplit,
                    enabled: true,
                  })
                }
                data-testid={`ve-grade-preset-${p.id}`}
                className="truncate rounded border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-left text-[10px] font-medium text-zinc-200 hover:border-amber-500/60 hover:text-amber-300"
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
