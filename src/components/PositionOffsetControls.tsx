import { Crosshair } from "lucide-react";

interface PositionOffsetControlsProps {
  title: string;
  offsetX: number;
  offsetY: number;
  onChangeX: (value: number) => void;
  onChangeY: (value: number) => void;
  onReset: () => void;
  min?: number;
  max?: number;
  step?: number;
  testIdPrefix?: string;
  /** Optional hint explaining what 0% represents when not anchored to canvas center. */
  centerHint?: string;
}

export function PositionOffsetControls({
  title,
  offsetX,
  offsetY,
  onChangeX,
  onChangeY,
  onReset,
  min = -50,
  max = 50,
  step = 1,
  testIdPrefix,
  centerHint,
}: PositionOffsetControlsProps) {
  const safeX = Number.isFinite(offsetX) ? offsetX : 0;
  const safeY = Number.isFinite(offsetY) ? offsetY : 0;
  const isCenterH = Math.abs(safeX) < 0.01;
  const isCenterV = Math.abs(safeY) < 0.01;
  const isCenterBoth = isCenterH && isCenterV;

  const formatSigned = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v)}%`;

  return (
    <div
      data-testid={testIdPrefix ? `${testIdPrefix}-position-controls` : undefined}
      className="space-y-2.5 rounded-md border border-zinc-800/90 bg-zinc-950/60 p-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-zinc-200">{title}</span>
          {isCenterBoth ? (
            <span
              data-testid={testIdPrefix ? `${testIdPrefix}-center-badge` : undefined}
              className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300"
            >
              <Crosshair className="h-2.5 w-2.5" />
              Tengah H &amp; V
            </span>
          ) : isCenterH ? (
            <span
              data-testid={testIdPrefix ? `${testIdPrefix}-center-badge` : undefined}
              className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/12 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300"
            >
              Tengah H
            </span>
          ) : isCenterV ? (
            <span
              data-testid={testIdPrefix ? `${testIdPrefix}-center-badge` : undefined}
              className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/12 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300"
            >
              Tengah V
            </span>
          ) : null}
        </div>
        <button
          type="button"
          disabled={isCenterBoth}
          onClick={onReset}
          data-testid={testIdPrefix ? `${testIdPrefix}-center-reset` : undefined}
          className="inline-flex items-center gap-1 rounded border border-zinc-700/80 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300 transition-colors hover:border-amber-500/60 hover:text-amber-200 disabled:cursor-default disabled:opacity-40"
        >
          <Crosshair className="h-2.5 w-2.5" />
          Pusatkan
        </button>
      </div>

      {centerHint && (
        <p className="text-[10px] leading-snug text-zinc-500">{centerHint}</p>
      )}

      {/* Horizontal (X) */}
      <label className="block space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="flex items-center gap-1.5 text-zinc-300">
            <span>Horizontal (X)</span>
            {isCenterH && (
              <span className="rounded bg-emerald-500/15 px-1 py-px text-[9px] font-semibold text-emerald-300">
                Tengah
              </span>
            )}
          </span>
          <span
            className={`font-mono-num text-[10px] ${
              isCenterH ? "text-emerald-300" : "text-zinc-400"
            }`}
          >
            {formatSigned(safeX)}
          </span>
        </div>
        <div className="relative flex items-center">
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-1/2 top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors ${
              isCenterH ? "bg-emerald-400" : "bg-zinc-600/80"
            }`}
          />
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={safeX}
            aria-label={`${title} Horizontal`}
            data-testid={testIdPrefix ? `${testIdPrefix}-offset-x` : undefined}
            onChange={(e) => onChangeX(Number(e.target.value))}
            className="studio-slider relative z-10"
          />
        </div>
      </label>

      {/* Vertical (Y) */}
      <label className="block space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="flex items-center gap-1.5 text-zinc-300">
            <span>Vertikal (Y)</span>
            {isCenterV && (
              <span className="rounded bg-emerald-500/15 px-1 py-px text-[9px] font-semibold text-emerald-300">
                Tengah
              </span>
            )}
          </span>
          <span
            className={`font-mono-num text-[10px] ${
              isCenterV ? "text-emerald-300" : "text-zinc-400"
            }`}
          >
            {formatSigned(safeY)}
          </span>
        </div>
        <div className="relative flex items-center">
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-1/2 top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors ${
              isCenterV ? "bg-emerald-400" : "bg-zinc-600/80"
            }`}
          />
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={safeY}
            aria-label={`${title} Vertikal`}
            data-testid={testIdPrefix ? `${testIdPrefix}-offset-y` : undefined}
            onChange={(e) => onChangeY(Number(e.target.value))}
            className="studio-slider relative z-10"
          />
        </div>
      </label>
    </div>
  );
}
