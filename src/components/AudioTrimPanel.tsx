import { useRef, useState } from "react";
import { ChevronDown, ChevronUp, Loader2, Play, RotateCcw, Scissors, Sparkles } from "lucide-react";
import {
  applyQuickClipLength,
  clampTrimEnd,
  clampTrimStart,
  formatTrimBadge,
  MAX_TRIM_FADE_SEC,
  resolveTrimRange,
} from "../utils/audioTrim";
import type { HighlightCandidate, HighlightWindowSec } from "../utils/autoHighlight";
import { formatTime } from "../utils/lrc";

export interface TrimPatch {
  trimEnabled?: boolean;
  trimStart?: number;
  trimEnd?: number;
  trimFadeInSec?: number;
  trimFadeOutSec?: number;
}

interface AudioTrimPanelProps {
  hasAudio: boolean;
  duration: number;
  currentTime: number;
  trimEnabled: boolean;
  trimStart: number;
  trimEnd: number;
  trimFadeInSec: number;
  trimFadeOutSec: number;
  onUpdateTrim: (patch: TrimPatch) => void;
  onPlayTrimPreview: () => void;
  onResetTrim: () => void;
  highlights?: HighlightCandidate[];
  highlightWindowSec?: HighlightWindowSec;
  isAnalyzingHighlights?: boolean;
  highlightError?: string | null;
  onSelectHighlightWindow?: (sec: HighlightWindowSec) => void;
  onRunAutoHighlight?: (windowSec?: HighlightWindowSec) => void;
  onApplyHighlight?: (candidate: HighlightCandidate) => void;
  onPreviewHighlight?: (candidate: HighlightCandidate) => void;
}

const QUICK_CLIP_LENGTHS = [15, 30, 60] as const;

export function AudioTrimPanel({
  hasAudio,
  duration,
  currentTime,
  trimEnabled,
  trimStart,
  trimEnd,
  trimFadeInSec,
  trimFadeOutSec,
  onUpdateTrim,
  onPlayTrimPreview,
  onResetTrim,
  highlights = [],
  highlightWindowSec = 30,
  isAnalyzingHighlights = false,
  highlightError = null,
  onSelectHighlightWindow,
  onRunAutoHighlight,
  onApplyHighlight,
  onPreviewHighlight,
}: AudioTrimPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [draftTrim, setDraftTrim] = useState<{ start: number; end: number } | null>(null);
  const trimRafRef = useRef<number>(0);
  const pendingTrimRef = useRef<{ start: number; end: number } | null>(null);

  const safeDuration = Math.max(0, duration);
  const range = resolveTrimRange(
    { trimEnabled, trimStart, trimEnd, trimFadeInSec, trimFadeOutSec },
    safeDuration,
  );
  const baseStart = draftTrim ? draftTrim.start : trimStart;
  const baseEnd = draftTrim ? draftTrim.end : trimEnd > 0 ? trimEnd : safeDuration;
  const sliderStart = clampTrimStart(baseStart, baseEnd, safeDuration);
  const sliderEnd = clampTrimEnd(baseEnd, sliderStart, safeDuration);

  const scheduleTrim = (start: number, end: number) => {
    const s = Number(start.toFixed(2));
    const e = Number(end.toFixed(2));
    setDraftTrim({ start: s, end: e });
    pendingTrimRef.current = { start: s, end: e };
    if (!trimRafRef.current) {
      trimRafRef.current = requestAnimationFrame(() => {
        trimRafRef.current = 0;
        const p = pendingTrimRef.current;
        if (p) {
          onUpdateTrim({ trimEnabled: true, trimStart: p.start, trimEnd: p.end });
          pendingTrimRef.current = null;
        }
      });
    }
  };

  const flushTrim = () => {
    if (trimRafRef.current) {
      cancelAnimationFrame(trimRafRef.current);
      trimRafRef.current = 0;
    }
    const p = pendingTrimRef.current;
    if (p) {
      onUpdateTrim({ trimEnabled: true, trimStart: p.start, trimEnd: p.end });
      pendingTrimRef.current = null;
    }
    setDraftTrim(null);
  };
  const startPct = safeDuration > 0 ? (sliderStart / safeDuration) * 100 : 0;
  const endPct = safeDuration > 0 ? (sliderEnd / safeDuration) * 100 : 100;
  const playheadPct =
    safeDuration > 0 ? Math.max(0, Math.min(100, (currentTime / safeDuration) * 100)) : 0;

  const handleToggleEnabled = (checked: boolean) => {
    if (checked && safeDuration > 0 && trimEnd <= 0) {
      onUpdateTrim({
        trimEnabled: true,
        trimStart: Math.max(0, Math.min(trimStart, safeDuration - 0.5)),
        trimEnd: Number(safeDuration.toFixed(2)),
      });
      setExpanded(true);
      return;
    }
    onUpdateTrim({ trimEnabled: checked });
    if (checked) setExpanded(true);
  };

  const handleQuickLength = (lengthSec: number) => {
    if (safeDuration <= 0) return;
    const baseStart = trimEnabled ? sliderStart : currentTime;
    const next = applyQuickClipLength(baseStart, lengthSec, safeDuration);
    onUpdateTrim({
      trimEnabled: true,
      trimStart: next.trimStart,
      trimEnd: next.trimEnd,
    });
  };

  const handleFullSong = () => {
    if (safeDuration <= 0) return;
    onUpdateTrim({
      trimEnabled: true,
      trimStart: 0,
      trimEnd: Number(safeDuration.toFixed(2)),
    });
  };

  return (
    <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60">
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-3 sm:py-2">
        <button
          type="button"
          disabled={!hasAudio}
          aria-expanded={expanded}
          aria-controls="audio-trim-controls"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-medium text-zinc-200 transition-colors hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Scissors className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="truncate">Potong Audio (Trim)</span>
          {hasAudio && range.isTrimmed && (
            <span className="font-mono-num shrink-0 rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
              {formatTrimBadge(range)}
            </span>
          )}
          {expanded ? (
            <ChevronUp className="ml-auto h-3.5 w-3.5 shrink-0 text-zinc-400" />
          ) : (
            <ChevronDown className="ml-auto h-3.5 w-3.5 shrink-0 text-zinc-400" />
          )}
        </button>

        {onRunAutoHighlight && (
          <button
            type="button"
            disabled={!hasAudio || isAnalyzingHighlights}
            aria-label="Cari highlight otomatis"
            title="Deteksi otomatis bagian reff / drop berenergi tinggi"
            onClick={() => {
              setExpanded(true);
              onRunAutoHighlight(highlightWindowSec);
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isAnalyzingHighlights ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Sparkles className="h-3 w-3" />
            )}
            <span>{isAnalyzingHighlights ? "Menganalisis..." : "Auto Highlight"}</span>
          </button>
        )}

        <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-zinc-400">
          <input
            type="checkbox"
            disabled={!hasAudio}
            aria-label="Aktifkan potong audio"
            checked={trimEnabled && hasAudio}
            onChange={(e) => handleToggleEnabled(e.target.checked)}
            className="h-3.5 w-3.5 accent-amber-500 disabled:opacity-40"
          />
          <span>Aktif</span>
        </label>
      </div>

      {expanded && hasAudio && safeDuration > 0 && (
        <div
          id="audio-trim-controls"
          className="studio-scroll max-h-[26dvh] space-y-3 overflow-y-auto overscroll-contain border-t border-zinc-800/70 px-3 py-2.5 lg:max-h-none lg:overflow-visible lg:py-3"
        >
          {/* Visual Timeline Segment Bar */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-zinc-400">
              <span>Segmen aktif (lirik .LRC tetap sinkron otomatis)</span>
              <span className="font-mono-num text-zinc-300">
                Durasi klip: {formatTime(sliderEnd - sliderStart)}
              </span>
            </div>
            <div className="relative h-6 overflow-hidden rounded border border-zinc-800 bg-zinc-900">
              {/* Highlighted active segment */}
              <div
                aria-hidden="true"
                className={`absolute inset-y-0 transition-colors ${
                  trimEnabled
                    ? "border-x-2 border-amber-400 bg-amber-500/25"
                    : "border-x border-zinc-600 bg-zinc-700/25"
                }`}
                style={{
                  left: `${startPct}%`,
                  width: `${Math.max(1, endPct - startPct)}%`,
                }}
              />
              {/* Auto highlight candidate markers */}
              {highlights.map((cand) => {
                const left = safeDuration > 0 ? (cand.startSec / safeDuration) * 100 : 0;
                const width =
                  safeDuration > 0
                    ? Math.max(1.5, ((cand.endSec - cand.startSec) / safeDuration) * 100)
                    : 0;
                return (
                  <div
                    key={cand.id}
                    aria-hidden="true"
                    title={`${cand.label} (${formatTime(cand.startSec)} – ${formatTime(cand.endSec)})`}
                    className="pointer-events-none absolute top-0 h-1.5 rounded-b-sm bg-emerald-400/80"
                    style={{ left: `${left}%`, width: `${width}%` }}
                  />
                );
              })}
              {/* Playhead marker */}
              <div
                aria-hidden="true"
                className="absolute inset-y-0 w-0.5 bg-zinc-100"
                style={{ left: `${playheadPct}%` }}
              />
            </div>
            <div className="flex justify-between font-mono-num text-[10px] text-zinc-500">
              <span>00:00</span>
              <span>{formatTime(safeDuration / 2)}</span>
              <span>{formatTime(safeDuration)}</span>
            </div>
          </div>

          {/* Start & End Controls */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Start Point */}
            <div className="space-y-1.5 rounded border border-zinc-800/80 bg-zinc-900/50 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="trim-start-slider"
                  className="text-[11px] font-medium text-zinc-300"
                >
                  Titik Awal
                </label>
                <span className="font-mono-num text-[11px] text-amber-300">
                  {formatTime(sliderStart)}
                </span>
              </div>
              <input
                id="trim-start-slider"
                type="range"
                min={0}
                max={safeDuration}
                step={0.1}
                value={sliderStart}
                onChange={(e) =>
                  scheduleTrim(
                    clampTrimStart(Number(e.target.value), sliderEnd, safeDuration),
                    sliderEnd,
                  )
                }
                onPointerUp={flushTrim}
                onPointerCancel={flushTrim}
                className="studio-slider"
              />
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTrim({
                      trimEnabled: true,
                      trimStart: Number(
                        clampTrimStart(sliderStart - 1, sliderEnd, safeDuration).toFixed(2),
                      ),
                      trimEnd: Number(sliderEnd.toFixed(2)),
                    })
                  }
                  className="rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 font-mono-num text-[10px] text-zinc-300 hover:border-amber-500/60"
                >
                  -1s
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTrim({
                      trimEnabled: true,
                      trimStart: Number(
                        clampTrimStart(sliderStart + 1, sliderEnd, safeDuration).toFixed(2),
                      ),
                      trimEnd: Number(sliderEnd.toFixed(2)),
                    })
                  }
                  className="rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 font-mono-num text-[10px] text-zinc-300 hover:border-amber-500/60"
                >
                  +1s
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTrim({
                      trimEnabled: true,
                      trimStart: Number(
                        clampTrimStart(currentTime, sliderEnd, safeDuration).toFixed(2),
                      ),
                      trimEnd: Number(sliderEnd.toFixed(2)),
                    })
                  }
                  className="ml-auto rounded border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[10px] text-zinc-200 hover:border-amber-500/60"
                >
                  Set Awal di Playhead
                </button>
              </div>
            </div>

            {/* End Point */}
            <div className="space-y-1.5 rounded border border-zinc-800/80 bg-zinc-900/50 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="trim-end-slider"
                  className="text-[11px] font-medium text-zinc-300"
                >
                  Titik Akhir
                </label>
                <span className="font-mono-num text-[11px] text-amber-300">
                  {formatTime(sliderEnd)}
                </span>
              </div>
              <input
                id="trim-end-slider"
                type="range"
                min={0}
                max={safeDuration}
                step={0.1}
                value={sliderEnd}
                onChange={(e) =>
                  scheduleTrim(
                    sliderStart,
                    clampTrimEnd(Number(e.target.value), sliderStart, safeDuration),
                  )
                }
                onPointerUp={flushTrim}
                onPointerCancel={flushTrim}
                className="studio-slider"
              />
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTrim({
                      trimEnabled: true,
                      trimStart: Number(sliderStart.toFixed(2)),
                      trimEnd: Number(
                        clampTrimEnd(sliderEnd - 1, sliderStart, safeDuration).toFixed(2),
                      ),
                    })
                  }
                  className="rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 font-mono-num text-[10px] text-zinc-300 hover:border-amber-500/60"
                >
                  -1s
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTrim({
                      trimEnabled: true,
                      trimStart: Number(sliderStart.toFixed(2)),
                      trimEnd: Number(
                        clampTrimEnd(sliderEnd + 1, sliderStart, safeDuration).toFixed(2),
                      ),
                    })
                  }
                  className="rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 font-mono-num text-[10px] text-zinc-300 hover:border-amber-500/60"
                >
                  +1s
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTrim({
                      trimEnabled: true,
                      trimStart: Number(sliderStart.toFixed(2)),
                      trimEnd: Number(
                        clampTrimEnd(currentTime, sliderStart, safeDuration).toFixed(2),
                      ),
                    })
                  }
                  className="ml-auto rounded border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[10px] text-zinc-200 hover:border-amber-500/60"
                >
                  Set Akhir di Playhead
                </button>
              </div>
            </div>
          </div>

          {/* Quick Clip Length Presets + Fade In/Out */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-zinc-300">
                Durasi Cepat
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_CLIP_LENGTHS.map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => handleQuickLength(len)}
                    className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:border-amber-500/70 hover:text-amber-300"
                  >
                    {len} dtk
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleFullSong}
                  className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:border-amber-500/70 hover:text-amber-300"
                >
                  Penuh
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-zinc-300">Fade In / Out</span>
                <span className="text-[10px] text-zinc-500">
                  Diterapkan saat Render Cepat
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[10px] text-zinc-400">
                  <span className="flex justify-between">
                    <span>Masuk</span>
                    <span className="font-mono-num text-zinc-200">
                      {trimFadeInSec.toFixed(1)}s
                    </span>
                  </span>
                  <input
                    type="range"
                    aria-label="Fade in audio"
                    min={0}
                    max={MAX_TRIM_FADE_SEC}
                    step={0.1}
                    value={trimFadeInSec}
                    onChange={(e) =>
                      onUpdateTrim({
                        trimEnabled: true,
                        trimFadeInSec: Number(e.target.value),
                      })
                    }
                    className="studio-slider"
                  />
                </label>
                <label className="space-y-1 text-[10px] text-zinc-400">
                  <span className="flex justify-between">
                    <span>Keluar</span>
                    <span className="font-mono-num text-zinc-200">
                      {trimFadeOutSec.toFixed(1)}s
                    </span>
                  </span>
                  <input
                    type="range"
                    aria-label="Fade out audio"
                    min={0}
                    max={MAX_TRIM_FADE_SEC}
                    step={0.1}
                    value={trimFadeOutSec}
                    onChange={(e) =>
                      onUpdateTrim({
                        trimEnabled: true,
                        trimFadeOutSec: Number(e.target.value),
                      })
                    }
                    className="studio-slider"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Auto Highlight Recommendations */}
          {onRunAutoHighlight && (
            <div className="space-y-2 rounded-md border border-zinc-800/80 bg-zinc-900/40 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-200">
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  <span>Auto Highlight (Rekomendasi Reff / Drop)</span>
                </div>
                <div className="flex items-center gap-1">
                  {QUICK_CLIP_LENGTHS.map((len) => (
                    <button
                      key={len}
                      type="button"
                      disabled={isAnalyzingHighlights}
                      aria-pressed={highlightWindowSec === len}
                      onClick={() => {
                        onSelectHighlightWindow?.(len);
                        if (highlights.length > 0) {
                          onRunAutoHighlight(len);
                        }
                      }}
                      className={`rounded border px-2 py-0.5 font-mono-num text-[10px] font-medium transition-colors disabled:opacity-50 ${
                        highlightWindowSec === len
                          ? "border-amber-500/70 bg-amber-500/15 text-amber-300"
                          : "border-zinc-700 bg-zinc-950 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                      }`}
                    >
                      {len}s
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={isAnalyzingHighlights}
                    onClick={() => onRunAutoHighlight(highlightWindowSec)}
                    className="ml-1 inline-flex items-center gap-1 rounded bg-amber-600 px-2.5 py-0.5 text-[10px] font-semibold transition-colors hover:bg-amber-500 disabled:opacity-50"
                  >
                    {isAnalyzingHighlights ? (
                      <>
                        <Loader2 className="h-2.5 w-2.5 animate-spin" />
                        <span>Analisis...</span>
                      </>
                    ) : (
                      <span>Cari</span>
                    )}
                  </button>
                </div>
              </div>

              {highlightError && (
                <p className="rounded border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200">
                  {highlightError}
                </p>
              )}

              {highlights.length > 0 ? (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  {highlights.map((cand) => {
                    const isSelected =
                      trimEnabled &&
                      Math.abs(sliderStart - cand.startSec) < 0.6 &&
                      Math.abs(sliderEnd - cand.endSec) < 0.6;
                    return (
                      <div
                        key={cand.id}
                        className={`flex flex-col gap-1.5 rounded border p-2 text-[11px] transition-colors ${
                          isSelected
                            ? "border-amber-500/70 bg-amber-500/10"
                            : "border-zinc-800 bg-zinc-950/70"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="truncate font-semibold text-zinc-200">
                            {cand.label}
                          </span>
                          <span className="font-mono-num shrink-0 text-[10px] text-emerald-300">
                            {cand.score}%
                          </span>
                        </div>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className="h-full bg-emerald-400"
                            style={{ width: `${cand.score}%` }}
                          />
                        </div>
                        <span className="font-mono-num text-[10px] text-zinc-400">
                          {formatTime(cand.startSec)} – {formatTime(cand.endSec)}
                        </span>
                        <div className="mt-auto flex items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => onApplyHighlight?.(cand)}
                            className="flex-1 rounded border border-amber-500/50 bg-amber-500/15 px-2 py-1 text-[10px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/25"
                          >
                            {isSelected ? "Dipakai" : "Pakai"}
                          </button>
                          <button
                            type="button"
                            aria-label={`Putar ${cand.label}`}
                            onClick={() => onPreviewHighlight?.(cand)}
                            className="inline-flex items-center justify-center rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] text-zinc-200 transition-colors hover:bg-zinc-800"
                          >
                            <Play className="h-2.5 w-2.5 fill-current" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                !isAnalyzingHighlights &&
                !highlightError && (
                  <p className="text-[10px] text-zinc-500">
                    Pilih durasi klip lalu klik Cari untuk mendeteksi bagian lagu paling kuat secara otomatis.
                  </p>
                )
              )}
            </div>
          )}

          {/* Actions Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/70 pt-2.5">
            <button
              type="button"
              onClick={onPlayTrimPreview}
              className="inline-flex items-center gap-1.5 rounded-md bg-amber-600 px-3 py-1.5 text-[11px] font-semibold transition-colors hover:bg-amber-500"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Putar dari Awal Klip</span>
            </button>

            <button
              type="button"
              onClick={onResetTrim}
              className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset Trim</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
