import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { formatTime } from "../../../utils/lrc";

interface AudioTrimPreviewProps {
  audioFile: File | null;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  onChangeTrim: (startSec: number, endSec: number) => void;
}

const BAR_COUNT = 96;

export function AudioTrimPreview({
  audioFile,
  durationSec,
  trimStartSec,
  trimEndSec,
  onChangeTrim,
}: AudioTrimPreviewProps) {
  const [peaks, setPeaks] = useState<number[]>(() => Array(BAR_COUNT).fill(0.32));
  const [decoding, setDecoding] = useState(false);
  const [previewMode, setPreviewMode] = useState<"full" | "trim" | null>(null);
  const [cursorSec, setCursorSec] = useState(0);

  const auditionElRef = useRef<HTMLAudioElement | null>(null);
  const auditionUrlRef = useRef<string | null>(null);
  const rafRef = useRef<number>(0);
  const waveScrubRef = useRef<boolean>(false);
  const trimRafRef = useRef<number>(0);
  const pendingTrimRef = useRef<{ start: number; end: number } | null>(null);
  const [draftTrim, setDraftTrim] = useState<{ start: number; end: number } | null>(null);

  const safeDur = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  const rawStart = draftTrim ? draftTrim.start : trimStartSec || 0;
  const rawEnd = draftTrim ? draftTrim.end : trimEndSec;
  const effectiveStart = Math.max(0, Math.min(Math.max(0, safeDur - 0.5), rawStart));
  const effectiveEnd =
    rawEnd > effectiveStart
      ? Math.min(safeDur > 0 ? safeDur : rawEnd, rawEnd)
      : safeDur;

  const scheduleTrimCommit = (start: number, end: number) => {
    const s = Number(start.toFixed(1));
    const e = Number(Math.min(safeDur, end).toFixed(1));
    setDraftTrim({ start: s, end: e });
    pendingTrimRef.current = { start: s, end: e };
    if (!trimRafRef.current) {
      trimRafRef.current = requestAnimationFrame(() => {
        trimRafRef.current = 0;
        const p = pendingTrimRef.current;
        if (p) {
          onChangeTrim(p.start, p.end);
          pendingTrimRef.current = null;
        }
      });
    }
  };

  const flushTrimCommit = () => {
    if (trimRafRef.current) {
      cancelAnimationFrame(trimRafRef.current);
      trimRafRef.current = 0;
    }
    const p = pendingTrimRef.current;
    if (p) {
      onChangeTrim(p.start, p.end);
      pendingTrimRef.current = null;
    }
    setDraftTrim(null);
  };

  // Decode waveform peaks from the active audio file
  useEffect(() => {
    if (!audioFile) {
      setPeaks(Array(BAR_COUNT).fill(0.28));
      return;
    }
    let cancelled = false;
    setDecoding(true);
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      setDecoding(false);
      return;
    }
    const ctx = new AudioCtx();
    audioFile
      .arrayBuffer()
      .then((buf) => ctx.decodeAudioData(buf.slice(0)))
      .then((decoded) => {
        if (cancelled) return;
        const ch = decoded.getChannelData(0);
        const step = Math.max(1, Math.floor(ch.length / BAR_COUNT));
        const next: number[] = [];
        let maxPeak = 0.01;
        for (let i = 0; i < BAR_COUNT; i += 1) {
          const start = i * step;
          const end = Math.min(ch.length, start + step);
          let peak = 0;
          for (let j = start; j < end; j += Math.max(1, Math.floor(step / 18))) {
            const v = Math.abs(ch[j]);
            if (v > peak) peak = v;
          }
          next.push(peak);
          if (peak > maxPeak) maxPeak = peak;
        }
        setPeaks(next.map((p) => Math.max(0.12, p / maxPeak)));
      })
      .catch(() => {
        if (!cancelled) {
          setPeaks(
            Array.from({ length: BAR_COUNT }, (_, i) =>
              0.24 + 0.52 * Math.abs(Math.sin(i * 0.37) * Math.cos(i * 0.13)),
            ),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setDecoding(false);
        void ctx.close().catch(() => undefined);
      });

    return () => {
      cancelled = true;
    };
  }, [audioFile]);

  // Attach object URL to dedicated audition player
  useEffect(() => {
    if (auditionUrlRef.current) {
      URL.revokeObjectURL(auditionUrlRef.current);
      auditionUrlRef.current = null;
    }
    const el = auditionElRef.current;
    if (!el || !audioFile) {
      setPreviewMode(null);
      return;
    }
    const url = URL.createObjectURL(audioFile);
    auditionUrlRef.current = url;
    el.src = url;
    el.load();
    return () => {
      el.pause();
      cancelAnimationFrame(rafRef.current);
    };
  }, [audioFile]);

  // Stop audition playback cleanly at clip end (or full end)
  useEffect(() => {
    const el = auditionElRef.current;
    if (!el || !previewMode) {
      cancelAnimationFrame(rafRef.current);
      el?.pause();
      return;
    }
    const startAt = previewMode === "trim" ? effectiveStart : cursorSec < safeDur - 0.3 ? cursorSec : 0;
    const stopAt = previewMode === "trim" ? Math.max(effectiveStart + 0.5, effectiveEnd) : safeDur;
    try {
      el.currentTime = Math.max(0, startAt);
    } catch {
      // ignore before metadata ready
    }
    void el.play().catch(() => setPreviewMode(null));

    const tick = () => {
      const t = el.currentTime;
      setCursorSec(t);
      if (stopAt > 0 && t >= stopAt) {
        el.pause();
        setPreviewMode(null);
        return;
      }
      if (el.ended) {
        setPreviewMode(null);
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafRef.current);
      el.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewMode]);

  const handleBarSeek = (ratio: number) => {
    if (safeDur <= 0) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    const sec = clamped * safeDur;
    setCursorSec(sec);
    if (auditionElRef.current) {
      try {
        auditionElRef.current.currentTime = sec;
      } catch {
        // ignore
      }
    }
  };

  if (!audioFile || safeDur <= 0) return null;

  const startPct = (effectiveStart / safeDur) * 100;
  const endPct = (Math.min(safeDur, effectiveEnd) / safeDur) * 100;
  const cursorPct = (Math.max(0, Math.min(safeDur, cursorSec)) / safeDur) * 100;
  const clipLen = Math.max(0, effectiveEnd - effectiveStart);

  return (
    <div className="space-y-2 rounded-lg border border-zinc-800/90 bg-zinc-950/75 p-2.5">
      <audio ref={auditionElRef} className="hidden" preload="metadata" />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="font-medium text-zinc-200">Pratinjau Audio Utuh</span>
          <span className="font-mono-num text-amber-300">
            {formatTime(effectiveStart)} – {formatTime(effectiveEnd)} ({clipLen.toFixed(1)} dtk)
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPreviewMode((m) => (m === "full" ? null : "full"))}
            className={`inline-flex h-6.5 items-center gap-1 rounded border px-2 text-[10px] font-medium transition-colors ${
              previewMode === "full"
                ? "border-amber-500 bg-amber-500/20 text-amber-200"
                : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
            }`}
          >
            {previewMode === "full" ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span>Putar Utuh</span>
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode((m) => (m === "trim" ? null : "trim"))}
            className={`inline-flex h-6.5 items-center gap-1 rounded border px-2 text-[10px] font-medium transition-colors ${
              previewMode === "trim"
                ? "border-amber-500 bg-amber-500/20 text-amber-200"
                : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
            }`}
          >
            {previewMode === "trim" ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span>Putar Trim</span>
          </button>
        </div>
      </div>

      {/* Interactive Full-Duration Waveform with Smooth Pointer Scrubbing */}
      <div
        role="slider"
        tabIndex={0}
        aria-label="Timeline pratinjau audio utuh"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeDur)}
        aria-valuenow={Math.round(cursorSec)}
        onPointerDown={(e) => {
          waveScrubRef.current = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          const rect = e.currentTarget.getBoundingClientRect();
          handleBarSeek((e.clientX - rect.left) / Math.max(1, rect.width));
        }}
        onPointerMove={(e) => {
          if (!waveScrubRef.current) return;
          const rect = e.currentTarget.getBoundingClientRect();
          handleBarSeek((e.clientX - rect.left) / Math.max(1, rect.width));
        }}
        onPointerUp={() => {
          waveScrubRef.current = false;
        }}
        onPointerCancel={() => {
          waveScrubRef.current = false;
        }}
        className="touch-none relative flex h-14 w-full cursor-pointer items-center gap-[1.5px] overflow-hidden rounded-md border border-zinc-800 bg-[#09090c] px-1 select-none"
      >
        {/* Active Trim Highlight Window */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 border-x-2 border-amber-400 bg-amber-500/15"
          style={{ left: `${startPct}%`, width: `${Math.max(1, endPct - startPct)}%` }}
        />

        {peaks.map((amp, i) => {
          const pct = (i / BAR_COUNT) * 100;
          const inWindow = pct >= startPct && pct <= endPct;
          return (
            <div
              key={i}
              className={`relative z-10 flex-1 rounded-full transition-colors ${
                inWindow ? "bg-amber-400/90" : "bg-zinc-700/65"
              }`}
              style={{ height: `${Math.max(12, Math.round(amp * 86))}%` }}
            />
          );
        })}

        {/* Live Playhead */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 z-20 w-[2px] bg-white shadow"
          style={{ left: `${cursorPct}%` }}
        />

        {decoding && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/50 text-[10px] text-zinc-300">
            Memuat gelombang audio...
          </div>
        )}
      </div>

      {/* Dual Range Sliders for Easy Manual Touch Trim */}
      <div className="grid grid-cols-2 gap-2.5 text-[10px] text-zinc-400">
        <label className="space-y-0.5">
          <div className="flex justify-between">
            <span>Geser Mulai</span>
            <span className="font-mono-num text-zinc-300">{formatTime(effectiveStart)}</span>
          </div>
          <input
            type="range"
            aria-label="Geser titik mulai trim"
            min={0}
            max={Math.max(0.5, safeDur - 0.5)}
            step={0.1}
            value={effectiveStart}
            onChange={(e) => {
              const nextStart = Number(e.target.value);
              const nextEnd = Math.max(nextStart + 0.5, effectiveEnd);
              scheduleTrimCommit(nextStart, nextEnd);
              setCursorSec(nextStart);
            }}
            onPointerUp={flushTrimCommit}
            onPointerCancel={flushTrimCommit}
            className="studio-slider mt-1"
          />
        </label>

        <label className="space-y-0.5">
          <div className="flex justify-between">
            <span>Geser Akhir</span>
            <span className="font-mono-num text-zinc-300">{formatTime(effectiveEnd)}</span>
          </div>
          <input
            type="range"
            aria-label="Geser titik akhir trim"
            min={0.5}
            max={safeDur}
            step={0.1}
            value={Math.min(safeDur, effectiveEnd)}
            onChange={(e) => {
              const nextEnd = Number(e.target.value);
              const nextStart = Math.min(effectiveStart, Math.max(0, nextEnd - 0.5));
              scheduleTrimCommit(nextStart, nextEnd);
            }}
            onPointerUp={flushTrimCommit}
            onPointerCancel={flushTrimCommit}
            className="studio-slider mt-1"
          />
        </label>
      </div>

      <div className="flex items-center justify-between font-mono-num text-[10px] text-zinc-500">
        <span>00:00</span>
        <span>Durasi utuh: {formatTime(safeDur)}</span>
      </div>
    </div>
  );
}
