import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  Film,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Link2,
  Lock,
  Magnet,
  MousePointer2,
  MoveHorizontal,
  Music,
  Plus,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Ungroup,
  Unlock,
  Unlink2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
  Group,
} from "lucide-react";
import type {
  EditorClip,
  EditorTrack,
  EditorTrackType,
  MediaAsset,
  TimelineMarker,
  TimelineToolMode,
  VideoEditorProject,
} from "../../types/videoEditor";
import {
  chooseRulerStep,
  formatRulerTime,
  snapToFrame,
} from "../../utils/timelineClock";
import {
  expandSelectionWithGroupsAndLinks,
  getSnapPoints,
  isTrackCompatibleWithClip,
  snapTimeToTargets,
} from "../../utils/videoEditorEngine";

const HEADER_WIDTH_PX = 212;
const RULER_HEIGHT_PX = 28;

const CLIP_COLORS: Record<EditorTrackType, string> = {
  video: "bg-sky-700/85 border-sky-400/70 text-sky-50",
  audio: "bg-emerald-700/85 border-emerald-400/70 text-emerald-50",
  image: "bg-amber-700/85 border-amber-400/70 text-amber-50",
  text: "bg-violet-700/85 border-violet-400/70 text-violet-50",
  overlay: "bg-cyan-700/85 border-cyan-400/70 text-cyan-50",
};

const WaveformStrip: React.FC<{
  peaks: number[];
  sourceIn: number;
  sourceOut: number;
  sourceDuration: number;
  reverse: boolean;
}> = ({ peaks, sourceIn, sourceOut, sourceDuration, reverse }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || peaks.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const safeDur = sourceDuration > 0 ? sourceDuration : Math.max(sourceOut, 1);
    const startIdx = Math.max(0, Math.floor((sourceIn / safeDur) * peaks.length));
    const endIdx = Math.max(startIdx + 1, Math.min(peaks.length, Math.ceil((sourceOut / safeDur) * peaks.length)));
    const slice = peaks.slice(startIdx, endIdx);
    const drawn = reverse ? slice.slice().reverse() : slice;
    if (drawn.length === 0) return;

    ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
    const mid = h / 2;
    const barW = Math.max(1, w / drawn.length);
    for (let i = 0; i < drawn.length; i++) {
      const amp = Math.max(0.06, drawn[i]) * (h * 0.86);
      ctx.fillRect(i * barW, mid - amp / 2, Math.max(1, barW - 0.6), amp);
    }
  }, [peaks, sourceIn, sourceOut, sourceDuration, reverse]);

  return (
    <canvas
      ref={canvasRef}
      width={280}
      height={32}
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] w-full opacity-75"
    />
  );
};

interface TimelinePanelProps {
  project: VideoEditorProject;
  playheadTime: number;
  totalDuration: number;
  pixelsPerSec: number;
  selectedClipIds: Set<string>;
  toolMode: TimelineToolMode;
  hasClipboard: boolean;
  onToolModeChange: (mode: TimelineToolMode) => void;
  onZoomChange: (pxPerSec: number) => void;
  onSeek: (timeSec: number, options?: { scrub?: boolean }) => void;
  onSelectClips: (ids: Set<string>) => void;
  onSplit: () => void;
  onDelete: (ripple: boolean) => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onLink: () => void;
  onUnlink: () => void;
  onAddTextClip: () => void;
  onAddMarker: () => void;
  onDeleteMarker: (markerId: string) => void;
  onToggleSnap: () => void;
  onToggleRippleEdit: () => void;
  onAddTrack: (type: EditorTrackType) => void;
  onAddParticleTrack?: () => void;
  onDeleteTrack: (trackId: string) => void;
  onRenameTrack: (trackId: string, name: string) => void;
  onReorderTrack: (trackId: string, dir: "up" | "down") => void;
  onMoveTrackToIndex?: (trackId: string, toIndex: number) => void;
  onToggleTrackFlag: (trackId: string, flag: "locked" | "hidden" | "muted" | "solo") => void;
  onDropAssetOnTrack: (assetId: string, trackId: string, timeSec: number) => void;
  onMoveClip: (clipId: string, newTrackId: string, newStartTime: number) => void;
  onTrimClip: (clipId: string, edge: "left" | "right", newTimeSec: number) => void;
  onSlipClip: (clipId: string, deltaSec: number) => void;
  onSlideClip: (clipId: string, deltaSec: number) => void;
  onMoveKeyframe: (clipId: string, keyframeId: string, nextLocalTimeSec: number) => void;
  onCommitHistory: () => void;
}

interface DragState {
  mode: "move" | "trim-left" | "trim-right" | "slip" | "slide" | "keyframe";
  clipId: string;
  keyframeId?: string;
  originKfTime?: number;
  originClientX: number;
  originClientY: number;
  originStartTime: number;
  originDuration: number;
  originTrackId: string;
  lastClientX: number;
}

interface TrackDragState {
  trackId: string;
  originClientY: number;
  startIndex: number;
  immediate: boolean;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({
  project,
  playheadTime,
  totalDuration,
  pixelsPerSec,
  selectedClipIds,
  toolMode,
  hasClipboard,
  onToolModeChange,
  onZoomChange,
  onSeek,
  onSelectClips,
  onSplit,
  onDelete,
  onDuplicate,
  onCopy,
  onPaste,
  onGroup,
  onUngroup,
  onLink,
  onUnlink,
  onAddTextClip,
  onAddMarker,
  onDeleteMarker,
  onToggleSnap,
  onToggleRippleEdit,
  onAddTrack,
  onAddParticleTrack,
  onDeleteTrack,
  onRenameTrack,
  onReorderTrack,
  onMoveTrackToIndex,
  onToggleTrackFlag,
  onDropAssetOnTrack,
  onMoveClip,
  onTrimClip,
  onSlipClip,
  onSlideClip,
  onMoveKeyframe,
  onCommitHistory,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const vertScrollRef = useRef<HTMLDivElement>(null);
  const trackHeadersRef = useRef<HTMLDivElement>(null);
  const lanesRef = useRef<HTMLDivElement>(null);
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [editingTrackName, setEditingTrackName] = useState("");
  const [addTrackOpen, setAddTrackOpen] = useState(false);
  const [snapGuideTime, setSnapGuideTime] = useState<number | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [hoverTargetTrackId, setHoverTargetTrackId] = useState<string | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [trackDrag, setTrackDrag] = useState<TrackDragState | null>(null);
  const [trackDragActive, setTrackDragActive] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [isCompact, setIsCompact] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth < 640 : false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(max-width: 639px)");
    const onChange = (e: MediaQueryListEvent) => setIsCompact(e.matches);
    setIsCompact(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const headerWidthPx = isCompact ? 126 : HEADER_WIDTH_PX;

  const sortedTracks = useMemo(
    () => [...project.tracks].sort((a, b) => a.order - b.order),
    [project.tracks],
  );

  const assetById = useMemo(() => {
    const map = new Map<string, MediaAsset>();
    for (const a of project.assets) map.set(a.id, a);
    return map;
  }, [project.assets]);

  // Keep fresh references so pointer drag listeners attach ONCE and run smoothly via rAF
  const liveRef = useRef({
    project,
    playheadTime,
    sortedTracks,
    pixelsPerSec,
    onSeek,
    onMoveClip,
    onTrimClip,
    onSlipClip,
    onSlideClip,
    onMoveKeyframe,
    onReorderTrack,
    onMoveTrackToIndex,
    onCommitHistory,
  });
  liveRef.current = {
    project,
    playheadTime,
    sortedTracks,
    pixelsPerSec,
    onSeek,
    onMoveClip,
    onTrimClip,
    onSlipClip,
    onSlideClip,
    onMoveKeyframe,
    onReorderTrack,
    onMoveTrackToIndex,
    onCommitHistory,
  };

  const timelineSpanSec = Math.max(30, totalDuration + 15);
  const timelineWidthPx = Math.max(900, Math.ceil(timelineSpanSec * pixelsPerSec));
  const rulerStep = useMemo(() => chooseRulerStep(pixelsPerSec), [pixelsPerSec]);

  const timeFromClientX = (clientX: number): number => {
    const el = scrollRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + el.scrollLeft;
    return Math.max(0, x / liveRef.current.pixelsPerSec);
  };

  // Smooth rAF-coalesced ruler scrubbing handler (attaches once per scrub gesture)
  useEffect(() => {
    if (!scrubbing) return;
    let rafId = 0;
    let pendingTime: number | null = null;
    let lastCommitted = -1;

    const flush = () => {
      rafId = 0;
      if (pendingTime === null) return;
      const t = pendingTime;
      pendingTime = null;
      lastCommitted = t;
      liveRef.current.onSeek(t, { scrub: true });
    };

    const onMove = (e: PointerEvent) => {
      const snapped = snapToFrame(timeFromClientX(e.clientX), liveRef.current.project.fps);
      pendingTime = snapped;
      if (!rafId) rafId = requestAnimationFrame(flush);
    };

    const onUp = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      const finalTime = pendingTime ?? (lastCommitted >= 0 ? lastCommitted : null);
      if (finalTime !== null) {
        liveRef.current.onSeek(finalTime);
      }
      setScrubbing(false);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [scrubbing]);

  // Smooth rAF-coalesced clip drag handler (move / trim / slip / slide / keyframe)
  // Attaches ONCE per drag gesture instead of re-binding listeners on every clip update!
  useEffect(() => {
    if (!dragState) return;
    let rafId = 0;
    let lastClientX = dragState.lastClientX;
    let latestEvent: PointerEvent | null = null;
    const activeDrag = dragState;

    const flush = () => {
      rafId = 0;
      const e = latestEvent;
      if (!e) return;
      latestEvent = null;

      const {
        project: proj,
        playheadTime: curPlayhead,
        sortedTracks: tracks,
        pixelsPerSec: pps,
        onMoveClip: moveClip,
        onTrimClip: trimClipFn,
        onSlipClip: slipClipFn,
        onSlideClip: slideClipFn,
        onMoveKeyframe: moveKfFn,
      } = liveRef.current;

      const dx = e.clientX - activeDrag.originClientX;
      const dt = dx / pps;
      const stepDx = e.clientX - lastClientX;
      const stepDt = stepDx / pps;
      const thresholdSec = 10 / pps;

      if (activeDrag.mode === "move") {
        const targets = getSnapPoints(
          proj.clips,
          proj.markers,
          curPlayhead,
          new Set([activeDrag.clipId]),
        );
        const rawStart = Math.max(0, activeDrag.originStartTime + dt);
        const snappedStart = snapTimeToTargets(
          rawStart,
          targets,
          thresholdSec,
          proj.fps,
          proj.snapEnabled,
        );
        setSnapGuideTime(snappedStart.snappedTo);

        let targetTrackId = activeDrag.originTrackId;
        const lanesEl = lanesRef.current;
        if (lanesEl) {
          const rect = lanesEl.getBoundingClientRect();
          const relY = e.clientY - rect.top;
          let acc = 0;
          const movingClip = proj.clips.find((c) => c.id === activeDrag.clipId);
          for (const tr of tracks) {
            if (relY >= acc && relY < acc + tr.heightPx) {
              if (movingClip && !tr.locked && isTrackCompatibleWithClip(tr.type, movingClip.kind)) {
                targetTrackId = tr.id;
              }
              break;
            }
            acc += tr.heightPx;
          }
        }
        setHoverTargetTrackId((prev) => (prev === targetTrackId ? prev : targetTrackId));
        moveClip(activeDrag.clipId, targetTrackId, snappedStart.time);
      } else if (activeDrag.mode === "trim-left" || activeDrag.mode === "trim-right") {
        const edge = activeDrag.mode === "trim-left" ? "left" : "right";
        const targets = getSnapPoints(
          proj.clips,
          proj.markers,
          curPlayhead,
          new Set([activeDrag.clipId]),
        );
        const rawEdgeTime =
          edge === "left"
            ? activeDrag.originStartTime + dt
            : activeDrag.originStartTime + activeDrag.originDuration + dt;
        const snapped = snapTimeToTargets(
          rawEdgeTime,
          targets,
          thresholdSec,
          proj.fps,
          proj.snapEnabled,
        );
        setSnapGuideTime(snapped.snappedTo);
        trimClipFn(activeDrag.clipId, edge, snapped.time);
      } else if (activeDrag.mode === "slip") {
        if (Math.abs(stepDt) > 0.002) {
          slipClipFn(activeDrag.clipId, stepDt);
          lastClientX = e.clientX;
        }
      } else if (activeDrag.mode === "slide") {
        if (Math.abs(stepDt) > 0.002) {
          slideClipFn(activeDrag.clipId, stepDt);
          lastClientX = e.clientX;
        }
      } else if (activeDrag.mode === "keyframe" && activeDrag.keyframeId) {
        const nextLocal = Math.max(
          0,
          Math.min(activeDrag.originDuration, (activeDrag.originKfTime ?? 0) + dt),
        );
        moveKfFn(activeDrag.clipId, activeDrag.keyframeId, nextLocal);
      }
    };

    const onMove = (e: PointerEvent) => {
      latestEvent = e;
      if (!rafId) rafId = requestAnimationFrame(flush);
    };

    const onUp = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (latestEvent) flush();
      setSnapGuideTime(null);
      setHoverTargetTrackId(null);
      setDragState(null);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [dragState]);

  // Smooth rAF-coalesced live track reorder drag (mouse + touch)
  useEffect(() => {
    if (!trackDrag) return;
    let rafId = 0;
    let latestY = trackDrag.originClientY;
    let started = trackDrag.immediate;
    let historyCommitted = false;
    let currentIndex = trackDrag.startIndex;

    if (started) {
      setTrackDragActive(true);
    }

    const flush = () => {
      rafId = 0;
      if (!started) {
        if (Math.abs(latestY - trackDrag.originClientY) < 5) return;
        started = true;
        setTrackDragActive(true);
      }

      const headersEl = trackHeadersRef.current;
      const scroller = vertScrollRef.current;
      if (scroller) {
        const sRect = scroller.getBoundingClientRect();
        if (latestY < sRect.top + 36) {
          scroller.scrollTop -= 8;
        } else if (latestY > sRect.bottom - 24) {
          scroller.scrollTop += 8;
        }
      }

      if (!headersEl) return;
      const hRect = headersEl.getBoundingClientRect();
      const relY = latestY - hRect.top;
      const tracks = liveRef.current.sortedTracks;
      if (tracks.length <= 1) return;

      let acc = 0;
      let targetIdx = tracks.length - 1;
      for (let i = 0; i < tracks.length; i++) {
        const mid = acc + tracks[i].heightPx / 2;
        if (relY < mid) {
          targetIdx = i;
          break;
        }
        acc += tracks[i].heightPx;
      }

      if (targetIdx !== currentIndex) {
        if (!historyCommitted) {
          historyCommitted = true;
          liveRef.current.onCommitHistory();
        }
        if (liveRef.current.onMoveTrackToIndex) {
          liveRef.current.onMoveTrackToIndex(trackDrag.trackId, targetIdx);
        } else {
          const dir = targetIdx < currentIndex ? "up" : "down";
          const steps = Math.abs(targetIdx - currentIndex);
          for (let s = 0; s < steps; s++) {
            liveRef.current.onReorderTrack(trackDrag.trackId, dir);
          }
        }
        currentIndex = targetIdx;
      }
    };

    const onMove = (e: PointerEvent) => {
      latestY = e.clientY;
      if (!rafId) rafId = requestAnimationFrame(flush);
    };

    const onUp = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (started) flush();
      setTrackDragActive(false);
      setTrackDrag(null);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [trackDrag]);

  const startClipDrag = (
    e: React.PointerEvent,
    clip: EditorClip,
    track: EditorTrack,
    mode: DragState["mode"],
  ) => {
    e.stopPropagation();
    if (track.locked) return;
    const isMulti = e.shiftKey || e.ctrlKey || e.metaKey;
    if (isMulti) {
      const next = new Set(selectedClipIds);
      if (next.has(clip.id)) next.delete(clip.id);
      else next.add(clip.id);
      onSelectClips(next);
      return;
    }
    const base = new Set<string>([clip.id]);
    const expanded = expandSelectionWithGroupsAndLinks(project.clips, base);
    onSelectClips(expanded);
    onCommitHistory();
    setDragState({
      mode,
      clipId: clip.id,
      originClientX: e.clientX,
      originClientY: e.clientY,
      originStartTime: clip.startTime,
      originDuration: clip.duration,
      originTrackId: clip.trackId,
      lastClientX: e.clientX,
    });
  };

  const trackIcon = (type: EditorTrackType) => {
    if (type === "video") return <Film className="h-3.5 w-3.5 text-sky-400" />;
    if (type === "audio") return <Music className="h-3.5 w-3.5 text-emerald-400" />;
    if (type === "image") return <ImageIcon className="h-3.5 w-3.5 text-amber-400" />;
    if (type === "text") return <Type className="h-3.5 w-3.5 text-violet-400" />;
    return <Layers className="h-3.5 w-3.5 text-cyan-400" />;
  };

  const majorTicks: number[] = [];
  for (let t = 0; t <= timelineSpanSec; t += rulerStep.majorSec) {
    majorTicks.push(Number(t.toFixed(2)));
  }

  const hasSelection = selectedClipIds.size > 0;
  const canGroupOrLink = selectedClipIds.size >= 2;

  return (
    <div
      className="flex h-full min-h-0 flex-col border-t border-zinc-800 bg-zinc-950 text-zinc-100 select-none"
      data-testid="ve-timeline-panel"
    >
      {/* Timeline Toolbar (single horizontally-scrollable row on mobile) */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto border-b border-zinc-800 bg-zinc-900/90 px-2 py-1 [scrollbar-width:none] sm:px-2.5 sm:py-1.5">
        <div className="flex shrink-0 items-center gap-1">
          {/* Tools */}
          <div className="mr-1 flex rounded border border-zinc-800 bg-zinc-950 p-0.5">
            {(
              [
                { id: "select", label: "Select", icon: MousePointer2 },
                { id: "slip", label: "Slip", icon: SlidersHorizontal },
                { id: "slide", label: "Slide", icon: MoveHorizontal },
              ] as const
            ).map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onToolModeChange(tool.id)}
                  title={`Mode ${tool.label}`}
                  data-testid={`ve-tool-${tool.id}`}
                  className={`flex items-center gap-1 rounded px-2 py-1 text-[10px] font-semibold transition ${
                    toolMode === tool.id
                      ? "bg-sky-600 text-white"
                      : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span className="hidden sm:inline">{tool.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onSplit}
            title="Split di Playhead (S / Ctrl+B)"
            data-testid="ve-split-btn"
            className="flex items-center gap-1 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-[10px] font-semibold text-zinc-200 hover:border-sky-500 hover:text-white"
          >
            <Scissors className="h-3 w-3 text-sky-400" />
            Split
          </button>
          <button
            type="button"
            disabled={!hasSelection}
            onClick={() => onDelete(false)}
            title="Hapus Klip (Delete)"
            data-testid="ve-delete-clip-btn"
            className="rounded border border-zinc-800 bg-zinc-950 p-1 text-zinc-300 hover:border-rose-500 hover:text-rose-400 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!hasSelection}
            onClick={() => onDelete(true)}
            title="Ripple Delete (Shift+Delete)"
            data-testid="ve-ripple-delete-btn"
            className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-[10px] font-semibold text-rose-300 hover:border-rose-500 disabled:opacity-40"
          >
            Ripple Del
          </button>
          <button
            type="button"
            disabled={!hasSelection}
            onClick={onDuplicate}
            title="Duplikasi (Ctrl+D)"
            data-testid="ve-duplicate-btn"
            className="rounded border border-zinc-800 bg-zinc-950 p-1 text-zinc-300 hover:text-white disabled:opacity-40"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!hasSelection}
            onClick={onCopy}
            title="Copy (Ctrl+C)"
            className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-[10px] text-zinc-300 hover:text-white disabled:opacity-40"
          >
            Copy
          </button>
          <button
            type="button"
            disabled={!hasClipboard}
            onClick={onPaste}
            title="Paste di Playhead (Ctrl+V)"
            className="rounded border border-zinc-800 bg-zinc-950 p-1 text-zinc-300 hover:text-white disabled:opacity-40"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
          </button>

          <div className="mx-0.5 h-4 w-px bg-zinc-800" />

          <button
            type="button"
            disabled={!canGroupOrLink}
            onClick={onGroup}
            title="Group klip terpilih"
            className="rounded border border-zinc-800 bg-zinc-950 p-1 text-zinc-300 hover:text-white disabled:opacity-40"
          >
            <Group className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!hasSelection}
            onClick={onUngroup}
            title="Ungroup"
            className="rounded border border-zinc-800 bg-zinc-950 p-1 text-zinc-300 hover:text-white disabled:opacity-40"
          >
            <Ungroup className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canGroupOrLink}
            onClick={onLink}
            title="Link klip terpilih"
            className="rounded border border-zinc-800 bg-zinc-950 p-1 text-zinc-300 hover:text-white disabled:opacity-40"
          >
            <Link2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!hasSelection}
            onClick={onUnlink}
            title="Unlink"
            className="rounded border border-zinc-800 bg-zinc-950 p-1 text-zinc-300 hover:text-white disabled:opacity-40"
          >
            <Unlink2 className="h-3.5 w-3.5" />
          </button>

          <div className="mx-0.5 h-4 w-px bg-zinc-800" />

          <button
            type="button"
            onClick={onAddTextClip}
            data-testid="ve-add-text-btn"
            className="flex items-center gap-1 rounded border border-violet-500/40 bg-violet-950/40 px-2 py-1 text-[10px] font-semibold text-violet-200 hover:bg-violet-900/50"
          >
            <Type className="h-3 w-3" />
            + Teks
          </button>
          <button
            type="button"
            onClick={onAddMarker}
            title="Tambah Marker (M)"
            className="rounded border border-zinc-800 bg-zinc-950 p-1 text-amber-400 hover:bg-zinc-800"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setAddTrackOpen(true)}
            data-testid="ve-add-track-btn"
            className="flex items-center gap-1 rounded border border-sky-500/50 bg-zinc-800 px-2 py-1 text-[10px] font-semibold text-zinc-100 hover:bg-zinc-700"
          >
            <Plus className="h-3 w-3 text-sky-400" />
            Track
          </button>
        </div>

        {/* Right Controls: Snap, Ripple, Zoom */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleSnap}
            title="Toggle Snap"
            data-testid="ve-snap-toggle"
            className={`flex items-center gap-1 rounded border px-1.5 py-1 text-[10px] font-semibold ${
              project.snapEnabled
                ? "border-sky-500/60 bg-sky-600/25 text-sky-300"
                : "border-zinc-800 bg-zinc-950 text-zinc-400"
            }`}
          >
            <Magnet className="h-3 w-3" />
            Snap
          </button>
          <button
            type="button"
            onClick={onToggleRippleEdit}
            title="Toggle Ripple Editing saat Trim"
            data-testid="ve-ripple-toggle"
            className={`rounded border px-1.5 py-1 text-[10px] font-semibold ${
              project.rippleEditEnabled
                ? "border-amber-500/60 bg-amber-600/25 text-amber-300"
                : "border-zinc-800 bg-zinc-950 text-zinc-400"
            }`}
          >
            Ripple
          </button>

          <div className="ml-1 flex items-center gap-1">
            <button
              type="button"
              onClick={() => onZoomChange(Math.max(12, pixelsPerSec * 0.78))}
              title="Zoom Out"
              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <input
              type="range"
              min={12}
              max={280}
              value={pixelsPerSec}
              onChange={(e) => onZoomChange(Number(e.target.value))}
              data-testid="ve-timeline-zoom"
              className="h-1 w-20 cursor-pointer accent-sky-500"
            />
            <button
              type="button"
              onClick={() => onZoomChange(Math.min(280, pixelsPerSec * 1.25))}
              title="Zoom In"
              className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Fixed Track Headers + Scrollable Ruler & Lanes */}
      <div
        ref={vertScrollRef}
        className="flex min-h-0 flex-1 overflow-y-auto overflow-x-hidden"
      >
        {/* Track Headers Column */}
        <div
          className="shrink-0 border-r border-zinc-800 bg-zinc-900/75"
          style={{ width: headerWidthPx }}
        >
          {/* Ruler Corner */}
          <div
            className="sticky top-0 z-20 flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-1.5 text-[9px] font-semibold text-zinc-400 sm:px-2.5 sm:text-[10px]"
            style={{ height: RULER_HEIGHT_PX }}
          >
            <span className="truncate">{isCompact ? `Trk ${sortedTracks.length}` : `Tracks (${sortedTracks.length})`}</span>
            <span className="hidden font-mono text-zinc-500 sm:inline">{Math.round(pixelsPerSec)}px/s</span>
          </div>

          <div ref={trackHeadersRef}>
            {sortedTracks.map((track, idx) => {
              const isSelectedTrack = selectedTrackId === track.id;
              const isDraggingThisTrack = trackDragActive && trackDrag?.trackId === track.id;
              return (
                <div
                  key={track.id}
                  style={{ height: track.heightPx }}
                  data-testid={`ve-track-header-${track.id}`}
                  onClick={() => setSelectedTrackId(track.id)}
                  onPointerDown={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest("button") || target.closest("input")) return;
                    setSelectedTrackId(track.id);
                    if (editingTrackId === track.id || sortedTracks.length <= 1) return;
                    setTrackDrag({
                      trackId: track.id,
                      originClientY: e.clientY,
                      startIndex: idx,
                      immediate: false,
                    });
                  }}
                  className={`flex flex-col justify-center gap-0.5 border-b border-zinc-800/80 px-1 py-0.5 transition-colors sm:px-1.5 ${
                    isDraggingThisTrack
                      ? "relative z-20 border-l-2 border-l-sky-400 bg-sky-950/70 ring-1 ring-inset ring-sky-400/80 shadow-lg cursor-grabbing"
                      : isSelectedTrack
                        ? "border-l-2 border-l-sky-400 bg-sky-950/30 cursor-grab"
                        : "hover:bg-zinc-800/45 cursor-grab"
                  }`}
                >
                  <div className="flex items-center justify-between gap-0.5">
                    <div className="flex min-w-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Geser urutan ${track.name}`}
                        title="Seret untuk memindahkan urutan track"
                        data-testid={`ve-track-drag-${track.id}`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          setSelectedTrackId(track.id);
                          if (sortedTracks.length <= 1) return;
                          e.currentTarget.setPointerCapture?.(e.pointerId);
                          setTrackDrag({
                            trackId: track.id,
                            originClientY: e.clientY,
                            startIndex: idx,
                            immediate: true,
                          });
                        }}
                        className="shrink-0 touch-none rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-sky-300 cursor-grab active:cursor-grabbing"
                      >
                        <GripVertical className="h-3.5 w-3.5" />
                      </button>
                      {trackIcon(track.type)}
                      {editingTrackId === track.id ? (
                        <input
                          type="text"
                          value={editingTrackName}
                          onChange={(e) => setEditingTrackName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              if (editingTrackName.trim()) {
                                onRenameTrack(track.id, editingTrackName.trim());
                              }
                              setEditingTrackId(null);
                            }
                            if (e.key === "Escape") setEditingTrackId(null);
                          }}
                          onBlur={() => {
                            if (editingTrackName.trim()) {
                              onRenameTrack(track.id, editingTrackName.trim());
                            }
                            setEditingTrackId(null);
                          }}
                          autoFocus
                          className="w-24 rounded border border-sky-500 bg-zinc-950 px-1 text-[11px] text-white outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          onDoubleClick={() => {
                            setEditingTrackId(track.id);
                            setEditingTrackName(track.name);
                          }}
                          title="Klik untuk pilih, seret untuk pindah, klik ganda untuk ganti nama"
                          className="truncate text-[10px] font-semibold text-zinc-200 hover:text-white sm:text-[11px]"
                        >
                          {track.name}
                        </button>
                      )}
                    </div>

                    <div className="hidden items-center gap-0.5 sm:flex">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          setSelectedTrackId(track.id);
                          onReorderTrack(track.id, "up");
                        }}
                        title="Naikkan track"
                        data-testid={`ve-track-up-${track.id}`}
                        className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-white disabled:opacity-25"
                      >
                        <ArrowUp className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sortedTracks.length - 1}
                        onClick={() => {
                          setSelectedTrackId(track.id);
                          onReorderTrack(track.id, "down");
                        }}
                        title="Turunkan track"
                        data-testid={`ve-track-down-${track.id}`}
                        className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-white disabled:opacity-25"
                      >
                        <ArrowDown className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTrack(track.id)}
                        title="Hapus track"
                        className="rounded p-0.5 text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  </div>

                  {/* Track Flags + compact mobile reorder arrows */}
                  <div className="flex items-center justify-between gap-0.5 pl-0.5 sm:pl-5">
                    <div className="flex items-center gap-0.5 sm:gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleTrackFlag(track.id, "locked")}
                        title="Lock Track"
                        data-testid={`ve-track-lock-${track.id}`}
                        className={`rounded p-0.5 ${
                          track.locked ? "bg-amber-600/30 text-amber-300" : "text-zinc-500 hover:text-zinc-200"
                        }`}
                      >
                        {track.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                      </button>
                      {track.type !== "audio" && (
                        <button
                          type="button"
                          onClick={() => onToggleTrackFlag(track.id, "hidden")}
                          title="Hide Track"
                          data-testid={`ve-track-hide-${track.id}`}
                          className={`rounded p-0.5 ${
                            track.hidden ? "bg-rose-600/30 text-rose-300" : "text-zinc-500 hover:text-zinc-200"
                          }`}
                        >
                          {track.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                        </button>
                      )}
                      {(track.type === "audio" || track.type === "video") && (
                        <button
                          type="button"
                          onClick={() => onToggleTrackFlag(track.id, "muted")}
                          title="Mute Track"
                          data-testid={`ve-track-mute-${track.id}`}
                          className={`rounded p-0.5 ${
                            track.muted ? "bg-rose-600/30 text-rose-300" : "text-zinc-500 hover:text-zinc-200"
                          }`}
                        >
                          {track.muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleTrackFlag(track.id, "solo")}
                        title="Solo Track"
                        data-testid={`ve-track-solo-${track.id}`}
                        className={`rounded px-1 text-[9px] font-bold ${
                          track.solo ? "bg-sky-600 text-white" : "bg-zinc-800 text-zinc-400 hover:text-white"
                        }`}
                      >
                        S
                      </button>
                    </div>

                    {isCompact && (
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            setSelectedTrackId(track.id);
                            onReorderTrack(track.id, "up");
                          }}
                          title="Naikkan track"
                          className="rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-25"
                        >
                          <ArrowUp className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sortedTracks.length - 1}
                          onClick={() => {
                            setSelectedTrackId(track.id);
                            onReorderTrack(track.id, "down");
                          }}
                          title="Turunkan track"
                          className="rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-25"
                        >
                          <ArrowDown className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Scrollable Time Ruler + Track Lanes */}
        <div
          ref={scrollRef}
          className="relative min-w-0 flex-1 overflow-x-auto overflow-y-visible bg-zinc-950"
        >
          <div className="relative" style={{ width: timelineWidthPx }}>
            {/* Time Ruler (touch-none for buttery drag scrubbing) */}
            <div
              className="sticky top-0 z-20 cursor-pointer border-b border-zinc-800 bg-zinc-900 touch-none"
              style={{ height: RULER_HEIGHT_PX }}
              data-testid="ve-time-ruler"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture?.(e.pointerId);
                setScrubbing(true);
                onSeek(snapToFrame(timeFromClientX(e.clientX), project.fps), { scrub: true });
              }}
            >
              {majorTicks.map((tick) => {
                const x = tick * pixelsPerSec;
                const minorStep = rulerStep.majorSec / rulerStep.minorDivisions;
                return (
                  <React.Fragment key={tick}>
                    <div
                      className="pointer-events-none absolute top-0 bottom-0 border-l border-zinc-700"
                      style={{ left: x }}
                    >
                      <span className="ml-1 font-mono text-[9px] text-zinc-400">
                        {formatRulerTime(tick)}
                      </span>
                    </div>
                    {Array.from({ length: rulerStep.minorDivisions - 1 }).map((_, idx) => (
                      <div
                        key={`${tick}_${idx}`}
                        className="pointer-events-none absolute bottom-0 h-2 border-l border-zinc-800"
                        style={{ left: x + minorStep * (idx + 1) * pixelsPerSec }}
                      />
                    ))}
                  </React.Fragment>
                );
              })}

              {/* Markers */}
              {project.markers.map((marker: TimelineMarker) => (
                <div
                  key={marker.id}
                  style={{ left: marker.timeSec * pixelsPerSec }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSeek(marker.timeSec);
                  }}
                  title={`${marker.label} (${formatRulerTime(marker.timeSec)})`}
                  className="group absolute top-0 z-30 flex -translate-x-1/2 cursor-pointer items-center gap-0.5 rounded-b bg-amber-500 px-1 py-0.5 text-[9px] font-bold text-zinc-950 shadow"
                >
                  <span className="max-w-[60px] truncate">{marker.label}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteMarker(marker.id);
                    }}
                    className="hidden group-hover:inline text-zinc-900"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Track Lanes */}
            <div
              ref={lanesRef}
              className="relative"
              onClick={() => onSelectClips(new Set())}
            >
              {sortedTracks.map((track) => {
                const trackClips = project.clips.filter((c) => c.trackId === track.id);
                return (
                  <div
                    key={track.id}
                    style={{ height: track.heightPx }}
                    data-testid={`ve-track-lane-${track.id}`}
                    onDragOver={(e) => {
                      if (e.dataTransfer.types.includes("application/x-tyve-asset")) {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "copy";
                      }
                    }}
                    onDrop={(e) => {
                      const raw = e.dataTransfer.getData("application/x-tyve-asset");
                      if (!raw) return;
                      e.preventDefault();
                      try {
                        const parsed = JSON.parse(raw) as { assetId?: string };
                        if (parsed.assetId) {
                          onDropAssetOnTrack(
                            parsed.assetId,
                            track.id,
                            snapToFrame(timeFromClientX(e.clientX), project.fps),
                          );
                        }
                      } catch {
                        // ignore invalid payload
                      }
                    }}
                    className={`relative border-b border-zinc-800/70 transition-colors ${
                      trackDragActive && trackDrag?.trackId === track.id
                        ? "bg-sky-950/35 ring-1 ring-inset ring-sky-400/50"
                        : hoverTargetTrackId === track.id
                          ? "bg-sky-950/25 ring-1 ring-inset ring-sky-500/40"
                          : selectedTrackId === track.id
                            ? "bg-sky-950/15"
                            : track.locked
                              ? "bg-zinc-900/50 opacity-75"
                              : track.hidden
                                ? "bg-zinc-950 opacity-50"
                                : "bg-zinc-950/60"
                    }`}
                  >
                    {trackClips.map((clip) => {
                      const selected = selectedClipIds.has(clip.id);
                      const asset = clip.assetId ? assetById.get(clip.assetId) : undefined;
                      const leftPx = clip.startTime * pixelsPerSec;
                      const widthPx = Math.max(12, clip.duration * pixelsPerSec);
                      const handleMode: DragState["mode"] =
                        toolMode === "slip" ? "slip" : toolMode === "slide" ? "slide" : "move";

                      return (
                        <div
                          key={clip.id}
                          style={{ left: leftPx, width: widthPx }}
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => {
                            setSelectedTrackId(track.id);
                            startClipDrag(e, clip, track, handleMode);
                          }}
                          data-testid={`ve-clip-${clip.id}`}
                          className={`absolute top-1 bottom-1 overflow-hidden rounded border touch-none transition-shadow ${
                            CLIP_COLORS[clip.kind]
                          } ${
                            selected
                              ? "z-10 ring-2 ring-white shadow-lg"
                              : "hover:brightness-110"
                          } ${
                            track.locked
                              ? "cursor-not-allowed"
                              : toolMode === "slip"
                                ? "cursor-ew-resize"
                                : "cursor-grab active:cursor-grabbing"
                          } ${asset?.missing ? "border-dashed border-amber-400" : ""}`}
                        >
                          {/* Audio Waveform */}
                          {asset?.waveformPeaks && asset.waveformPeaks.length > 0 && (
                            <WaveformStrip
                              peaks={asset.waveformPeaks}
                              sourceIn={clip.sourceIn}
                              sourceOut={clip.sourceOut}
                              sourceDuration={clip.sourceDuration}
                              reverse={clip.playback.reverse}
                            />
                          )}

                          {/* Clip Label & Badges */}
                          <div className="relative z-10 flex items-center justify-between gap-1 px-1.5 py-0.5 text-[10px] font-semibold">
                            <span className="truncate drop-shadow">
                              {asset?.missing ? `⚠ ${clip.label}` : clip.label}
                            </span>
                            <div className="flex shrink-0 items-center gap-0.5 text-[9px] opacity-90">
                              {clip.playback.reverse && (
                                <span className="rounded bg-black/40 px-1">REV</span>
                              )}
                              {clip.playback.freezeFrame && (
                                <span className="rounded bg-black/40 px-1">FRZ</span>
                              )}
                              {clip.groupId && (
                                <span className="rounded bg-black/40 px-1">G</span>
                              )}
                              {clip.linkId && (
                                <span className="rounded bg-black/40 px-1">L</span>
                              )}
                              {Math.abs(clip.playback.speed - 1) > 0.01 && (
                                <span className="rounded bg-black/40 px-1">
                                  {clip.playback.speed.toFixed(1)}×
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Keyframe Diamond Markers (Module 7) */}
                          {clip.keyframes && clip.keyframes.length > 0 && (
                            <div className="pointer-events-none absolute inset-x-0 bottom-0.5 z-20 h-3">
                              {clip.keyframes.map((kf) => {
                                const leftPct =
                                  clip.duration > 0
                                    ? Math.max(0, Math.min(100, (kf.timeSec / clip.duration) * 100))
                                    : 0;
                                return (
                                  <button
                                    key={kf.id}
                                    type="button"
                                    title={`${kf.property} @ ${kf.timeSec.toFixed(2)}s (${kf.easing})`}
                                    data-testid={`ve-kf-diamond-${kf.id}`}
                                    style={{ left: `${leftPct}%` }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSeek(clip.startTime + kf.timeSec);
                                    }}
                                    onPointerDown={(e) => {
                                      e.stopPropagation();
                                      if (track.locked) return;
                                      onSelectClips(new Set([clip.id]));
                                      onCommitHistory();
                                      onSeek(clip.startTime + kf.timeSec);
                                      setDragState({
                                        mode: "keyframe",
                                        clipId: clip.id,
                                        keyframeId: kf.id,
                                        originKfTime: kf.timeSec,
                                        originClientX: e.clientX,
                                        originClientY: e.clientY,
                                        originStartTime: clip.startTime,
                                        originDuration: clip.duration,
                                        originTrackId: clip.trackId,
                                        lastClientX: e.clientX,
                                      });
                                    }}
                                    className="pointer-events-auto absolute top-0.5 h-2 w-2 -translate-x-1/2 rotate-45 cursor-ew-resize border border-zinc-950 bg-amber-300 shadow hover:scale-125"
                                  />
                                );
                              })}
                            </div>
                          )}

                          {/* Left & Right Trim Handles (wider touch target on mobile) */}
                          {!track.locked && toolMode === "select" && (
                            <>
                              <div
                                onPointerDown={(e) => startClipDrag(e, clip, track, "trim-left")}
                                title="Trim Kiri"
                                data-testid={`ve-trim-left-${clip.id}`}
                                className="touch-none absolute top-0 bottom-0 left-0 z-20 w-3.5 cursor-ew-resize bg-white/20 hover:bg-sky-300/75 sm:w-2.5"
                              />
                              <div
                                onPointerDown={(e) => startClipDrag(e, clip, track, "trim-right")}
                                title="Trim Kanan"
                                data-testid={`ve-trim-right-${clip.id}`}
                                className="touch-none absolute top-0 right-0 bottom-0 z-20 w-3.5 cursor-ew-resize bg-white/20 hover:bg-sky-300/75 sm:w-2.5"
                              />
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {/* Snap Guide Line */}
              {snapGuideTime !== null && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-30 border-l-2 border-dashed border-amber-400"
                  style={{ left: snapGuideTime * pixelsPerSec }}
                />
              )}

              {/* Playhead Needle */}
              <div
                className="pointer-events-none absolute -top-7 bottom-0 z-30 w-0.5 bg-rose-500"
                style={{ left: playheadTime * pixelsPerSec }}
                data-testid="ve-playhead"
              >
                <div className="absolute -top-0.5 -left-1.5 h-3 w-3.5 rounded-b-sm bg-rose-500 shadow" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Centered Foreground Track Picker Modal */}
      {addTrackOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setAddTrackOpen(false)}
          data-testid="ve-add-track-modal"
        >
          <div
            className="w-full max-w-md rounded-xl border border-zinc-700 bg-zinc-900 p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-zinc-800 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-white">Tambah Track Baru</h3>
                <p className="text-[11px] text-zinc-400">
                  Pilih jenis layer yang ingin ditambahkan ke timeline.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddTrackOpen(false)}
                className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(
                [
                  { id: "video", label: "Video", desc: "Klip video utama / b-roll", color: "border-sky-500/40 hover:border-sky-400 hover:bg-sky-950/40" },
                  { id: "audio", label: "Audio", desc: "Musik, narasi, atau SFX", color: "border-emerald-500/40 hover:border-emerald-400 hover:bg-emerald-950/40" },
                  { id: "image", label: "Image", desc: "Foto, logo, atau grafis", color: "border-amber-500/40 hover:border-amber-400 hover:bg-amber-950/40" },
                  { id: "text", label: "Teks", desc: "Judul, lower third, ticker", color: "border-violet-500/40 hover:border-violet-400 hover:bg-violet-950/40" },
                  { id: "overlay", label: "Overlay", desc: "PiP, bingkai & komposit", color: "border-cyan-500/40 hover:border-cyan-400 hover:bg-cyan-950/40" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onAddTrack(item.id);
                    setAddTrackOpen(false);
                  }}
                  data-testid={`ve-add-track-${item.id}`}
                  className={`flex flex-col items-start gap-1 rounded-lg border bg-zinc-950 p-3 text-left transition ${item.color}`}
                >
                  <div className="flex items-center gap-2">
                    {trackIcon(item.id)}
                    <span className="text-xs font-bold text-white">{item.label}</span>
                  </div>
                  <span className="text-[10px] leading-snug text-zinc-400">{item.desc}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  if (onAddParticleTrack) onAddParticleTrack();
                  else onAddTrack("overlay");
                  setAddTrackOpen(false);
                }}
                data-testid="ve-add-track-particle"
                className="flex flex-col items-start gap-1 rounded-lg border border-pink-500/40 bg-zinc-950 p-3 text-left transition hover:border-pink-400 hover:bg-pink-950/40"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-pink-400" />
                  <span className="text-xs font-bold text-white">Partikel</span>
                </div>
                <span className="text-[10px] leading-snug text-zinc-400">
                  Layer efek 40 partikel
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
