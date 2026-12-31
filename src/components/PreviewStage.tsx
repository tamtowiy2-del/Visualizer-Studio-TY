import { type DragEvent, type RefObject, useRef, useState } from "react";
import {
  Camera,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AspectRatio } from "../types/studio";
import { resolveTrimRange } from "../utils/audioTrim";
import type { HighlightCandidate, HighlightWindowSec } from "../utils/autoHighlight";
import { formatTime } from "../utils/lrc";
import type { MissingAudioNotice } from "../utils/projectAudio";
import { AudioTrimPanel, type TrimPatch } from "./AudioTrimPanel";
import { MissingAudioBanner } from "./MissingAudioBanner";

interface PreviewStageProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  aspectRatio: AspectRatio;
  resolutionLabel: string;
  fpsDisplay: number;
  audioName: string;
  hasAudio: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  playbackRate: number;
  onTogglePlay: () => void;
  onSkip: (deltaSeconds: number) => void;
  onSeek: (timeSeconds: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onPlaybackRateChange: (rate: number) => void;
  onSnapshot: () => void;
  onDropAudio: (file: File) => void;
  trimEnabled?: boolean;
  trimStart?: number;
  trimEnd?: number;
  trimFadeInSec?: number;
  trimFadeOutSec?: number;
  onUpdateTrim?: (patch: TrimPatch) => void;
  onPlayTrimPreview?: () => void;
  onResetTrim?: () => void;
  highlights?: HighlightCandidate[];
  highlightWindowSec?: HighlightWindowSec;
  isAnalyzingHighlights?: boolean;
  highlightError?: string | null;
  onSelectHighlightWindow?: (sec: HighlightWindowSec) => void;
  onRunAutoHighlight?: (windowSec?: HighlightWindowSec) => void;
  onApplyHighlight?: (candidate: HighlightCandidate) => void;
  onPreviewHighlight?: (candidate: HighlightCandidate) => void;
  missingAudioNotice?: MissingAudioNotice | null;
  onRelinkAudio?: (file: File) => void;
  onDismissMissingAudio?: () => void;
}

export function PreviewStage({
  canvasRef,
  aspectRatio,
  resolutionLabel,
  fpsDisplay,
  audioName,
  hasAudio,
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  playbackRate,
  onTogglePlay,
  onSkip,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onPlaybackRateChange,
  onSnapshot,
  onDropAudio,
  trimEnabled = false,
  trimStart = 0,
  trimEnd = 0,
  trimFadeInSec = 0,
  trimFadeOutSec = 0,
  onUpdateTrim,
  onPlayTrimPreview,
  onResetTrim,
  highlights,
  highlightWindowSec,
  isAnalyzingHighlights,
  highlightError,
  onSelectHighlightWindow,
  onRunAutoHighlight,
  onApplyHighlight,
  onPreviewHighlight,
  missingAudioNotice = null,
  onRelinkAudio,
  onDismissMissingAudio,
}: PreviewStageProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [scrubDraft, setScrubDraft] = useState<number | null>(null);
  const seekRafRef = useRef<number>(0);
  const pendingSeekRef = useRef<number | null>(null);

  const trimRange = resolveTrimRange(
    { trimEnabled, trimStart, trimEnd, trimFadeInSec, trimFadeOutSec },
    duration,
  );
  const hasVisibleTrimBar = hasAudio && trimEnabled && duration > 0;
  const trimBarLeftPct = hasVisibleTrimBar ? (trimRange.start / duration) * 100 : 0;
  const trimBarWidthPct = hasVisibleTrimBar
    ? Math.max(1, ((trimRange.end - trimRange.start) / duration) * 100)
    : 0;

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = Array.from(e.dataTransfer.files).find((f) =>
      f.type.startsWith("audio/") || /\.(mp3|wav|m4a|ogg|webm|flac)$/i.test(f.name)
    );
    if (file) {
      onDropAudio(file);
    }
  };

  const aspectClass =
    aspectRatio === "9:16"
      ? "aspect-[9/16] max-h-[25dvh] w-auto max-w-full sm:max-h-[30dvh] lg:max-h-[calc(100dvh-230px)]"
      : aspectRatio === "1:1"
        ? "aspect-square max-h-[24dvh] w-auto max-w-full sm:max-h-[28dvh] lg:max-h-[calc(100dvh-230px)]"
        : "aspect-[16/9] max-h-[24dvh] w-auto max-w-full sm:max-h-[28dvh] lg:max-h-none lg:w-full lg:max-w-[1120px]";

  return (
    <main
      className="studio-scroll flex shrink-0 flex-col bg-[#09090b] lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Subtle info strip above canvas (clean unboxed text metadata) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-900 px-3 py-1 text-[11px] text-zinc-400 sm:px-4 sm:py-1.5 sm:text-xs lg:py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium text-zinc-200">
            {hasAudio ? audioName : "Belum ada file audio dimuat"}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono-num text-[11px] text-zinc-400">
          <span>{resolutionLabel}</span>
          <span aria-hidden="true" className="text-zinc-600">·</span>
          <span>{fpsDisplay} FPS</span>
          <span aria-hidden="true" className="text-zinc-600">·</span>
          <button
            type="button"
            title="Simpan frame saat ini sebagai gambar PNG"
            onClick={onSnapshot}
            className="inline-flex items-center gap-1 text-zinc-400 transition-colors hover:text-amber-300"
          >
            <Camera className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Snapshot</span>
          </button>
        </div>
      </div>

      {missingAudioNotice && onRelinkAudio && onDismissMissingAudio && (
        <MissingAudioBanner
          notice={missingAudioNotice}
          onSelectAudioFile={onRelinkAudio}
          onDismiss={onDismissMissingAudio}
        />
      )}

      {/* Center Canvas Preview Frame */}
      <div className="studio-canvas-stage relative flex min-h-0 flex-none items-center justify-center overflow-hidden px-3 py-2 sm:px-4 sm:py-3 lg:min-h-[280px] lg:flex-1 lg:p-6">
        <div
          className={`studio-canvas-frame relative mx-auto flex items-center justify-center overflow-hidden rounded-lg border border-zinc-800/90 bg-black shadow-2xl shadow-black/70 ${aspectClass}`}
        >
          <canvas
            ref={canvasRef}
            data-testid="visualizer-canvas"
            className="block h-full w-full"
          />

          {!hasAudio && !isDragging && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-3 pb-3 sm:pb-4">
              <div className="studio-empty-hint flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-zinc-950/75 px-3.5 py-1.5 backdrop-blur-md shadow-lg">
                <Music2 className="studio-empty-icon h-3.5 w-3.5 shrink-0 text-amber-400" />
                <p className="studio-empty-title truncate text-[11px] font-medium text-zinc-100 sm:text-xs">
                  Tarik &amp; lepaskan audio atau klik Import Audio
                </p>
                <span className="studio-empty-sub hidden text-[10px] text-zinc-400 sm:inline">
                  · MP3, WAV, M4A, OGG, FLAC
                </span>
              </div>
            </div>
          )}

          {isDragging && (
            <div className="studio-drag-overlay pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-950/85 backdrop-blur-sm">
              <Upload className="h-8 w-8 text-amber-400" />
              <p className="text-sm font-medium text-zinc-100">
                Lepaskan file audio di sini
              </p>
              <p className="text-xs text-zinc-400">MP3, WAV, M4A, OGG, WebM</p>
            </div>
          )}
        </div>
      </div>

      {/* Playback Transport Bar */}
      <div className="border-t border-zinc-800/80 bg-[#0d0d11] px-2.5 py-1.5 sm:px-4 sm:py-2.5 lg:px-5 lg:py-3">
        <div className="mx-auto flex max-w-4xl flex-col gap-1.5 sm:gap-2.5">
          {/* Timeline Scrubber */}
          <div className="flex items-center gap-2 sm:gap-3">
            <span
              data-testid="time-current"
              className="w-10 shrink-0 text-right font-mono-num text-[11px] text-zinc-300 sm:w-11"
            >
              {formatTime(scrubDraft ?? currentTime)}
            </span>
            <div className="relative flex flex-1 items-center">
              {hasVisibleTrimBar && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute h-2 rounded-sm border-x border-amber-400/90 bg-amber-500/25"
                  style={{
                    left: `${trimBarLeftPct}%`,
                    width: `${trimBarWidthPct}%`,
                  }}
                />
              )}
              <input
                type="range"
                disabled={!hasAudio}
                aria-label="Posisi waktu lagu"
                min={0}
                max={Math.max(1, duration)}
                step={0.1}
                value={Math.min(scrubDraft ?? currentTime, Math.max(1, duration))}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setScrubDraft(val);
                  pendingSeekRef.current = val;
                  if (!seekRafRef.current) {
                    seekRafRef.current = requestAnimationFrame(() => {
                      seekRafRef.current = 0;
                      if (pendingSeekRef.current !== null) {
                        onSeek(pendingSeekRef.current);
                        pendingSeekRef.current = null;
                      }
                    });
                  }
                }}
                onPointerUp={() => {
                  if (seekRafRef.current) {
                    cancelAnimationFrame(seekRafRef.current);
                    seekRafRef.current = 0;
                  }
                  if (pendingSeekRef.current !== null) {
                    onSeek(pendingSeekRef.current);
                    pendingSeekRef.current = null;
                  }
                  setScrubDraft(null);
                }}
                onPointerCancel={() => {
                  if (seekRafRef.current) {
                    cancelAnimationFrame(seekRafRef.current);
                    seekRafRef.current = 0;
                  }
                  pendingSeekRef.current = null;
                  setScrubDraft(null);
                }}
                className="studio-slider relative z-10 flex-1 disabled:opacity-40"
              />
            </div>
            <span
              data-testid="time-duration"
              className="w-11 shrink-0 font-mono-num text-[11px] text-zinc-500"
            >
              {formatTime(duration)}
            </span>
          </div>

          {/* Buttons Row */}
          <div className="flex flex-nowrap items-center justify-between gap-1.5 sm:gap-3">
            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                disabled={!hasAudio}
                aria-label="Mundur 10 detik"
                onClick={() => onSkip(-10)}
                className="flex h-7.5 w-7.5 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:h-8 sm:w-8"
              >
                <SkipBack className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>

              <button
                type="button"
                disabled={!hasAudio}
                aria-label={isPlaying ? "Jeda pemutaran" : "Mulai pemutaran"}
                onClick={onTogglePlay}
                className="inline-flex h-7.5 items-center gap-1.5 rounded-md bg-zinc-100 px-3 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:h-9 sm:px-4"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5 fill-current" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>Play</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={!hasAudio}
                aria-label="Maju 10 detik"
                onClick={() => onSkip(10)}
                className="flex h-7.5 w-7.5 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:h-8 sm:w-8"
              >
                <SkipForward className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
            </div>

            {/* Speed & Volume Control */}
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
              <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-zinc-400">
                <span className="hidden sm:inline">Kecepatan</span>
                <select
                  aria-label="Kecepatan pemutaran"
                  value={playbackRate}
                  onChange={(e) => onPlaybackRateChange(Number(e.target.value))}
                  className="h-7 rounded border border-zinc-800 bg-zinc-950 px-1 font-mono-num text-[11px] text-zinc-200 focus:border-amber-500 focus:outline-none sm:px-1.5"
                >
                  <option value={0.5}>0.5×</option>
                  <option value={0.75}>0.75×</option>
                  <option value={1}>1.0×</option>
                  <option value={1.25}>1.25×</option>
                  <option value={1.5}>1.5×</option>
                </select>
              </label>

              <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                <button
                  type="button"
                  aria-label={isMuted ? "Nyalakan suara" : "Bisukan suara"}
                  onClick={onToggleMute}
                  className="flex h-7.5 w-7.5 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:h-8 sm:w-8"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  )}
                </button>
                <input
                  type="range"
                  aria-label="Volume audio"
                  min={0}
                  max={1.5}
                  step={0.01}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => onVolumeChange(Number(e.target.value))}
                  className="studio-slider w-16 sm:w-24"
                />
                <span className="hidden w-9 font-mono-num text-[11px] text-zinc-400 sm:inline">
                  {Math.round((isMuted ? 0 : volume) * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* Non-destructive Audio Trim Controls */}
          {onUpdateTrim && onPlayTrimPreview && onResetTrim && (
            <AudioTrimPanel
              hasAudio={hasAudio}
              duration={duration}
              currentTime={currentTime}
              trimEnabled={trimEnabled}
              trimStart={trimStart}
              trimEnd={trimEnd}
              trimFadeInSec={trimFadeInSec}
              trimFadeOutSec={trimFadeOutSec}
              onUpdateTrim={onUpdateTrim}
              onPlayTrimPreview={onPlayTrimPreview}
              onResetTrim={onResetTrim}
              highlights={highlights}
              highlightWindowSec={highlightWindowSec}
              isAnalyzingHighlights={isAnalyzingHighlights}
              highlightError={highlightError}
              onSelectHighlightWindow={onSelectHighlightWindow}
              onRunAutoHighlight={onRunAutoHighlight}
              onApplyHighlight={onApplyHighlight}
              onPreviewHighlight={onPreviewHighlight}
            />
          )}
        </div>
      </div>
    </main>
  );
}
