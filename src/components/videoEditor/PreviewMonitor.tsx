import React, { useEffect, useRef, useState } from "react";
import {
  BookmarkPlus,
  Crosshair,
  Grid,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { ClipTransform, VideoEditorProject } from "../../types/videoEditor";
import {
  renderVideoEditorFrame,
  type EditorMediaElementEntry,
  type RenderedLayerBound,
} from "../../canvas/renderVideoEditor";
import { formatTimecode } from "../../utils/timelineClock";

interface PreviewMonitorProps {
  project: VideoEditorProject;
  playheadTime: number;
  totalDuration: number;
  isPlaying: boolean;
  masterVolume: number;
  selectedClipIds: Set<string>;
  mediaMapRef: React.MutableRefObject<Map<string, EditorMediaElementEntry>>;
  mediaVersion: number;
  onTogglePlay: () => void;
  onStop: () => void;
  onStepFrame: (delta: number) => void;
  onToggleLoop: () => void;
  onMasterVolumeChange: (vol: number) => void;
  onAddMarker: () => void;
  onSelectClip?: (clipId: string | null) => void;
  onTransformClip?: (clipId: string, patch: Partial<ClipTransform>) => void;
  onCommitHistory?: () => void;
}

function areLayerBoundsEqual(a: RenderedLayerBound[], b: RenderedLayerBound[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.clipId !== y.clipId ||
      x.kind !== y.kind ||
      Math.abs(x.cx - y.cx) > 0.25 ||
      Math.abs(x.cy - y.cy) > 0.25 ||
      Math.abs(x.boxW - y.boxW) > 0.25 ||
      Math.abs(x.boxH - y.boxH) > 0.25 ||
      Math.abs(x.scaleX - y.scaleX) > 0.001 ||
      Math.abs(x.scaleY - y.scaleY) > 0.001 ||
      Math.abs(x.rotationDeg - y.rotationDeg) > 0.05 ||
      Math.abs(x.anchorOffX - y.anchorOffX) > 0.25 ||
      Math.abs(x.anchorOffY - y.anchorOffY) > 0.25
    ) {
      return false;
    }
  }
  return true;
}

export const PreviewMonitor: React.FC<PreviewMonitorProps> = ({
  project,
  playheadTime,
  totalDuration,
  isPlaying,
  masterVolume,
  selectedClipIds,
  mediaMapRef,
  mediaVersion,
  onTogglePlay,
  onStop,
  onStepFrame,
  onToggleLoop,
  onMasterVolumeChange,
  onAddMarker,
  onSelectClip,
  onTransformClip,
  onCommitHistory,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const layerBoundsRef = useRef<RenderedLayerBound[]>([]);
  const [renderedBounds, setRenderedBounds] = useState<RenderedLayerBound[]>([]);
  const [showSafeGuides, setShowSafeGuides] = useState(false);
  const [showSelectionOverlay, setShowSelectionOverlay] = useState(true);
  const [isMonitorExpanded, setIsMonitorExpanded] = useState(false);
  const [dragHud, setDragHud] = useState<string | null>(null);
  const [previewQuality, setPreviewQuality] = useState<0.25 | 0.5 | 0.75 | 1>(() =>
    typeof window !== "undefined" && window.innerWidth < 768 ? 0.5 : 0.75,
  );

  const dragRef = useRef<{
    mode: "move" | "scale" | "rotate";
    clipId: string;
    startCanvasX: number;
    startCanvasY: number;
    centerX: number;
    centerY: number;
    startPosX: number;
    startPosY: number;
    startScaleX: number;
    startScaleY: number;
    uniformScale: boolean;
    startRotation: number;
    startDist: number;
    startAngleDeg: number;
  } | null>(null);

  const clientToCanvas = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const cw = project.canvasWidth;
    const ch = project.canvasHeight;
    const fill = project.canvasDisplay?.fitMode === "fill";
    const scale = fill
      ? Math.max(rect.width / cw, rect.height / ch)
      : Math.min(rect.width / cw, rect.height / ch);
    const ox = (rect.width - cw * scale) / 2;
    const oy = (rect.height - ch * scale) / 2;
    return {
      x: (clientX - rect.left - ox) / scale,
      y: (clientY - rect.top - oy) / scale,
    };
  };

  const hitTestBound = (px: number, py: number, b: RenderedLayerBound): boolean => {
    const rad = (-b.rotationDeg * Math.PI) / 180;
    const dx = px - b.cx;
    const dy = py - b.cy;
    const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
    const halfW = Math.max(24, (b.boxW * Math.abs(b.scaleX)) / 2);
    const halfH = Math.max(24, (b.boxH * Math.abs(b.scaleY)) / 2);
    const cxLocal = b.anchorOffX * Math.abs(b.scaleX);
    const cyLocal = b.anchorOffY * Math.abs(b.scaleY);
    return Math.abs(lx - cxLocal) <= halfW && Math.abs(ly - cyLocal) <= halfH;
  };

  // Sync backing resolution with project aspect ratio & quality scale
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Cap preview buffer when editing 2K/4K so real-time scrub stays smooth
    const maxLongSide = previewQuality === 1 ? 3840 : previewQuality === 0.75 ? 1920 : previewQuality === 0.5 ? 1280 : 720;
    const rawW = project.canvasWidth * previewQuality;
    const rawH = project.canvasHeight * previewQuality;
    const longSide = Math.max(rawW, rawH);
    const scale = longSide > maxLongSide ? maxLongSide / longSide : 1;
    const targetW = Math.max(320, Math.round(rawW * scale));
    const targetH = Math.max(320, Math.round(rawH * scale));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }, [project.canvasWidth, project.canvasHeight, previewQuality]);

  // Draw frame whenever timeline clock, project state, selection, or media changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bounds: RenderedLayerBound[] = [];
    renderVideoEditorFrame({
      ctx,
      project,
      timeSec: playheadTime,
      mediaMap: mediaMapRef.current,
      selectedClipIds,
      showSelectionOverlay: false,
      showSafeGuides,
      outLayerBounds: bounds,
    });
    layerBoundsRef.current = bounds;
    if (!isPlaying) {
      setRenderedBounds((prev) => (areLayerBoundsEqual(prev, bounds) ? prev : bounds));
    }
  }, [
    project,
    playheadTime,
    selectedClipIds,
    showSelectionOverlay,
    showSafeGuides,
    isPlaying,
    mediaVersion,
    previewQuality,
    mediaMapRef,
  ]);

  // Close monitor-expanded overlay with Escape
  useEffect(() => {
    if (!isMonitorExpanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsMonitorExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isMonitorExpanded]);

  const aspectRatioCss = `${project.canvasWidth} / ${project.canvasHeight}`;

  return (
    <div
      ref={stageRef}
      data-testid="ve-preview-monitor"
      className={`flex min-h-0 flex-1 flex-col bg-zinc-950 ${
        isMonitorExpanded ? "fixed inset-0 z-50" : "relative"
      }`}
    >
      {/* Monitor Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-zinc-800/80 bg-zinc-900/60 px-2 py-1 text-[11px] text-zinc-400 sm:px-3 sm:py-1.5">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <span className="hidden font-semibold text-zinc-200 sm:inline">Preview Monitor</span>
          <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
            {project.canvasWidth}×{project.canvasHeight}
          </span>
          <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
            {project.fps} FPS
          </span>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5">
          <select
            value={previewQuality}
            onChange={(e) => setPreviewQuality(Number(e.target.value) as 0.25 | 0.5 | 0.75 | 1)}
            title="Resolusi preview"
            className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-[10px] text-zinc-300 outline-none"
          >
            <option value={0.25}>¼ Res</option>
            <option value={0.5}>½ Res</option>
            <option value={0.75}>¾ Res</option>
            <option value={1}>Full</option>
          </select>
          <button
            type="button"
            onClick={() => setShowSelectionOverlay((v) => !v)}
            title="Tampilkan kotak transform"
            className={`rounded p-1 transition ${
              showSelectionOverlay
                ? "bg-sky-600/25 text-sky-300"
                : "text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowSafeGuides((v) => !v)}
            title="Tampilkan safe area guide"
            className={`rounded p-1 transition ${
              showSafeGuides
                ? "bg-sky-600/25 text-sky-300"
                : "text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsMonitorExpanded((v) => !v)}
            title={isMonitorExpanded ? "Tutup Preview Layar Penuh" : "Preview Layar Penuh"}
            data-testid="ve-fullscreen-preview-btn"
            className="rounded p-1 text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
          >
            {isMonitorExpanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Canvas Stage */}
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-zinc-950 p-3">
        <div
          className={`relative flex max-h-full max-w-full items-center justify-center overflow-hidden rounded border border-zinc-800 ${
            project.canvasDisplay?.fitMode === "fill" ? "h-full w-full" : ""
          }`}
          style={{
            aspectRatio: project.canvasDisplay?.fitMode === "fill" ? undefined : aspectRatioCss,
            width: "100%",
            height: project.canvasDisplay?.fitMode === "fill" ? "100%" : "auto",
            maxHeight: "100%",
            boxShadow: project.canvasDisplay?.shadowEnabled
              ? `0 0 ${project.canvasDisplay.shadowBlur || 32}px ${project.canvasDisplay.shadowColor || "#000000"}`
              : undefined,
          }}
        >
          <canvas
            ref={canvasRef}
            data-testid="ve-preview-canvas"
            className={`h-full w-full ${
              project.canvasBg?.type === "transparent" ? "bg-transparent" : "bg-black"
            } ${project.canvasDisplay?.fitMode === "fill" ? "object-cover" : "object-contain"}`}
          />

          {/* Interactive On-Canvas Direct Manipulation Gizmo */}
          {!isPlaying && onTransformClip && (
            <svg
              ref={svgRef}
              viewBox={`0 0 ${project.canvasWidth} ${project.canvasHeight}`}
              preserveAspectRatio={
                project.canvasDisplay?.fitMode === "fill" ? "xMidYMid slice" : "xMidYMid meet"
              }
              data-testid="ve-canvas-gizmo-layer"
              className="absolute inset-0 h-full w-full touch-none select-none"
              onPointerDown={(e) => {
                const pt = clientToCanvas(e.clientX, e.clientY);
                if (!pt) return;
                // Check topmost layer first
                const bounds = layerBoundsRef.current;
                let hit: RenderedLayerBound | null = null;
                for (let i = bounds.length - 1; i >= 0; i--) {
                  if (hitTestBound(pt.x, pt.y, bounds[i])) {
                    hit = bounds[i];
                    break;
                  }
                }
                if (!hit) {
                  onSelectClip?.(null);
                  return;
                }
                const clip = project.clips.find((c) => c.id === hit.clipId);
                if (!clip) return;
                const track = project.tracks.find((tr) => tr.id === clip.trackId);
                if (track?.locked) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture?.(e.pointerId);
                onSelectClip?.(clip.id);
                onCommitHistory?.();
                dragRef.current = {
                  mode: "move",
                  clipId: clip.id,
                  startCanvasX: pt.x,
                  startCanvasY: pt.y,
                  centerX: hit.cx,
                  centerY: hit.cy,
                  startPosX: clip.transform.positionX,
                  startPosY: clip.transform.positionY,
                  startScaleX: clip.transform.scaleX,
                  startScaleY: clip.transform.scaleY,
                  uniformScale: clip.transform.uniformScale,
                  startRotation: clip.transform.rotation,
                  startDist: 1,
                  startAngleDeg: 0,
                };
              }}
              onPointerMove={(e) => {
                const d = dragRef.current;
                if (!d) return;
                const pt = clientToCanvas(e.clientX, e.clientY);
                if (!pt) return;
                if (d.mode === "move") {
                  const nx = Math.round(d.startPosX + (pt.x - d.startCanvasX));
                  const ny = Math.round(d.startPosY + (pt.y - d.startCanvasY));
                  onTransformClip(d.clipId, { positionX: nx, positionY: ny });
                  setDragHud(`X: ${nx}px  •  Y: ${ny}px`);
                } else if (d.mode === "scale") {
                  const curDist = Math.max(8, Math.hypot(pt.x - d.centerX, pt.y - d.centerY));
                  const ratio = curDist / Math.max(8, d.startDist);
                  const nextSX = Number(Math.max(0.1, Math.min(3, d.startScaleX * ratio)).toFixed(2));
                  const nextSY = d.uniformScale
                    ? nextSX
                    : Number(Math.max(0.1, Math.min(3, d.startScaleY * ratio)).toFixed(2));
                  onTransformClip(d.clipId, { scaleX: nextSX, scaleY: nextSY, fitMode: "custom" });
                  setDragHud(`Skala: ${nextSX}×`);
                } else if (d.mode === "rotate") {
                  const curAngle = (Math.atan2(pt.y - d.centerY, pt.x - d.centerX) * 180) / Math.PI;
                  let nextRot = Math.round(d.startRotation + (curAngle - d.startAngleDeg));
                  while (nextRot > 180) nextRot -= 360;
                  while (nextRot < -180) nextRot += 360;
                  onTransformClip(d.clipId, { rotation: nextRot });
                  setDragHud(`Rotasi: ${nextRot}°`);
                }
              }}
              onPointerUp={() => {
                dragRef.current = null;
                setDragHud(null);
              }}
              onPointerCancel={() => {
                dragRef.current = null;
                setDragHud(null);
              }}
            >
              {showSelectionOverlay &&
                renderedBounds
                  .filter((b) => selectedClipIds.has(b.clipId))
                  .map((b) => {
                    const w = Math.max(40, b.boxW * Math.abs(b.scaleX));
                    const h = Math.max(40, b.boxH * Math.abs(b.scaleY));
                    const offX = b.anchorOffX * Math.abs(b.scaleX);
                    const offY = b.anchorOffY * Math.abs(b.scaleY);
                    const minDim = Math.min(project.canvasWidth, project.canvasHeight);
                    const handleR = Math.max(10, Math.round(minDim * 0.014));
                    const rotOffset = Math.max(36, Math.round(minDim * 0.05));
                    const strokeW = Math.max(2, Math.round(minDim * 0.0028));

                    const startHandleDrag = (
                      ev: React.PointerEvent,
                      mode: "scale" | "rotate",
                    ) => {
                      ev.stopPropagation();
                      const pt = clientToCanvas(ev.clientX, ev.clientY);
                      const clip = project.clips.find((c) => c.id === b.clipId);
                      if (!pt || !clip) return;
                      const track = project.tracks.find((tr) => tr.id === clip.trackId);
                      if (track?.locked) return;
                      ev.preventDefault();
                      svgRef.current?.setPointerCapture?.(ev.pointerId);
                      onCommitHistory?.();
                      dragRef.current = {
                        mode,
                        clipId: clip.id,
                        startCanvasX: pt.x,
                        startCanvasY: pt.y,
                        centerX: b.cx,
                        centerY: b.cy,
                        startPosX: clip.transform.positionX,
                        startPosY: clip.transform.positionY,
                        startScaleX: clip.transform.scaleX,
                        startScaleY: clip.transform.scaleY,
                        uniformScale: clip.transform.uniformScale,
                        startRotation: clip.transform.rotation,
                        startDist: Math.max(8, Math.hypot(pt.x - b.cx, pt.y - b.cy)),
                        startAngleDeg:
                          (Math.atan2(pt.y - b.cy, pt.x - b.cx) * 180) / Math.PI,
                      };
                    };

                    const corners = [
                      { k: "nw", x: offX - w / 2, y: offY - h / 2, cur: "nwse-resize" },
                      { k: "ne", x: offX + w / 2, y: offY - h / 2, cur: "nesw-resize" },
                      { k: "sw", x: offX - w / 2, y: offY + h / 2, cur: "nesw-resize" },
                      { k: "se", x: offX + w / 2, y: offY + h / 2, cur: "nwse-resize" },
                    ];

                    return (
                      <g
                        key={b.clipId}
                        transform={`translate(${b.cx} ${b.cy}) rotate(${b.rotationDeg})`}
                      >
                        <rect
                          x={offX - w / 2}
                          y={offY - h / 2}
                          width={w}
                          height={h}
                          fill="rgba(56, 189, 248, 0.04)"
                          stroke="#38bdf8"
                          strokeWidth={strokeW}
                          strokeDasharray={`${strokeW * 4} ${strokeW * 2}`}
                          style={{ cursor: "move" }}
                        />
                        {/* Rotation stem & knob */}
                        <line
                          x1={offX}
                          y1={offY - h / 2}
                          x2={offX}
                          y2={offY - h / 2 - rotOffset}
                          stroke="#f59e0b"
                          strokeWidth={strokeW}
                        />
                        <circle
                          cx={offX}
                          cy={offY - h / 2 - rotOffset}
                          r={handleR * 1.05}
                          fill="#f59e0b"
                          stroke="#09090b"
                          strokeWidth={strokeW}
                          style={{ cursor: "grab" }}
                          data-testid="ve-gizmo-rotate"
                          onPointerDown={(ev) => startHandleDrag(ev, "rotate")}
                        />
                        {/* 4 Corner resize handles */}
                        {corners.map((cn) => (
                          <rect
                            key={cn.k}
                            x={cn.x - handleR}
                            y={cn.y - handleR}
                            width={handleR * 2}
                            height={handleR * 2}
                            rx={Math.round(handleR * 0.35)}
                            fill="#38bdf8"
                            stroke="#09090b"
                            strokeWidth={strokeW}
                            style={{ cursor: cn.cur }}
                            data-testid={`ve-gizmo-scale-${cn.k}`}
                            onPointerDown={(ev) => startHandleDrag(ev, "scale")}
                          />
                        ))}
                      </g>
                    );
                  })}
            </svg>
          )}

          {dragHud && (
            <div className="pointer-events-none absolute top-2 left-1/2 z-20 -translate-x-1/2 rounded-full bg-zinc-950/90 px-2.5 py-0.5 font-mono text-[10px] font-bold text-sky-300 ring-1 ring-sky-500/50 shadow">
              {dragHud}
            </div>
          )}
        </div>
      </div>

      {/* Playback Controls Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-1.5 border-t border-zinc-800 bg-zinc-900/90 px-2 py-1.5 sm:gap-2 sm:px-3 sm:py-2"
        data-testid="ve-playback-controls"
      >
        {/* Timecode */}
        <div className="flex items-center gap-1 font-mono text-[10px] sm:gap-1.5 sm:text-xs">
          <span
            className="rounded bg-zinc-950 px-2 py-1 font-bold tracking-wider text-sky-400 ring-1 ring-zinc-800"
            data-testid="ve-timecode-current"
          >
            {formatTimecode(playheadTime, project.fps)}
          </span>
          <span className="text-zinc-600">/</span>
          <span
            className="text-zinc-400"
            data-testid="ve-timecode-total"
          >
            {formatTimecode(totalDuration, project.fps)}
          </span>
        </div>

        {/* Transport Buttons */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            title="Frame Sebelumnya (←)"
            data-testid="ve-prev-frame-btn"
            className="rounded-md border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-200 transition hover:bg-zinc-800 hover:text-white"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onStop}
            title="Stop (kembali ke awal)"
            data-testid="ve-stop-btn"
            className="rounded-md border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-200 transition hover:bg-zinc-800 hover:text-white"
          >
            <Square className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            title={isPlaying ? "Pause (Spasi)" : "Play (Spasi)"}
            data-testid="ve-play-pause-btn"
            className="flex h-8 w-10 items-center justify-center rounded-md bg-sky-600 text-white transition hover:bg-sky-500"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(1)}
            title="Frame Berikutnya (→)"
            data-testid="ve-next-frame-btn"
            className="rounded-md border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-200 transition hover:bg-zinc-800 hover:text-white"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            title="Loop Playback"
            data-testid="ve-loop-btn"
            className={`ml-1 rounded-md border p-1.5 transition ${
              project.loopPlayback
                ? "border-sky-500/60 bg-sky-600/25 text-sky-300"
                : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white"
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onAddMarker}
            title="Tambah Marker di Playhead (M)"
            data-testid="ve-quick-marker-btn"
            className="rounded-md border border-zinc-800 bg-zinc-950 p-1.5 text-amber-400 transition hover:bg-zinc-800"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Master Volume */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onMasterVolumeChange(masterVolume > 0 ? 0 : 1)}
            className="text-zinc-400 hover:text-white"
            title="Mute Master"
          >
            {masterVolume <= 0 ? (
              <VolumeX className="h-4 w-4 text-rose-400" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={masterVolume}
            onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
            className="h-1 w-20 cursor-pointer accent-sky-500"
          />
        </div>
      </div>
    </div>
  );
};
