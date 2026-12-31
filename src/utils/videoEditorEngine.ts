import {
  createDefaultPlayback,
  createDefaultTextStyle,
  createDefaultTransform,
  type ClipEffect,
  type ClipTransform,
  type EditorClip,
  type EditorEffectType,
  type EditorTrack,
  type EditorTrackType,
  type EditorTransitionType,
  type MediaAsset,
  type TimelineMarker,
  type VideoEditorProject,
} from "../types/videoEditor.ts";
import { snapToFrame } from "./timelineClock.ts";

let seqCounter = 1;
export function generateEditorId(prefix: string): string {
  seqCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${seqCounter.toString(36)}`;
}

export const MIN_CLIP_DURATION_SEC = 1 / 30;

export interface EffectPresetDef {
  type: EditorEffectType;
  label: string;
  description: string;
  defaultIntensity: number;
  min: number;
  max: number;
  step: number;
  unit: string;
}

export const EDITOR_EFFECT_LIBRARY: EffectPresetDef[] = [
  { type: "brightness", label: "Brightness", description: "Atur kecerahan gambar/video", defaultIntensity: 1.2, min: 0.2, max: 2.2, step: 0.05, unit: "×" },
  { type: "contrast", label: "Contrast", description: "Tingkatkan kontras gelap-terang", defaultIntensity: 1.25, min: 0.3, max: 2.5, step: 0.05, unit: "×" },
  { type: "saturation", label: "Saturation", description: "Kekayaan warna visual", defaultIntensity: 1.35, min: 0, max: 2.5, step: 0.05, unit: "×" },
  { type: "blur", label: "Gaussian Blur", description: "Efek buram halus sinematik", defaultIntensity: 6, min: 0, max: 30, step: 1, unit: "px" },
  { type: "grayscale", label: "Black & White", description: "Ubah ke monokrom klasik", defaultIntensity: 1, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "sepia", label: "Vintage Sepia", description: "Nuansa film hangat klasik", defaultIntensity: 0.75, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "hue", label: "Hue Shift", description: "Geser spektrum warna", defaultIntensity: 35, min: -180, max: 180, step: 5, unit: "°" },
  { type: "warmth", label: "Warm Tone", description: "Sentuhan suhu hangat amber", defaultIntensity: 0.45, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "vignette", label: "Vignette", description: "Gelapkan tepi bingkai", defaultIntensity: 0.55, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "invert", label: "Invert Color", description: "Balikkan warna klip", defaultIntensity: 1, min: 0, max: 1, step: 0.05, unit: "" },
];

export interface TransitionPresetDef {
  type: EditorTransitionType;
  label: string;
  description: string;
  defaultDurationSec: number;
}

export const EDITOR_TRANSITION_LIBRARY: TransitionPresetDef[] = [
  { type: "none", label: "Cut (Tanpa Transisi)", description: "Potongan langsung frame-ke-frame", defaultDurationSec: 0 },
  { type: "fade", label: "Fade", description: "Muncul/menghilang halus ke hitam", defaultDurationSec: 0.6 },
  { type: "cross_dissolve", label: "Cross Dissolve", description: "Peleburan transparansi halus", defaultDurationSec: 0.8 },
  { type: "slide_left", label: "Slide Left", description: "Masuk/keluar geser ke kiri", defaultDurationSec: 0.6 },
  { type: "slide_right", label: "Slide Right", description: "Masuk/keluar geser ke kanan", defaultDurationSec: 0.6 },
  { type: "slide_up", label: "Slide Up", description: "Masuk/keluar geser ke atas", defaultDurationSec: 0.6 },
  { type: "slide_down", label: "Slide Down", description: "Masuk/keluar geser ke bawah", defaultDurationSec: 0.6 },
  { type: "zoom_in", label: "Zoom In", description: "Transisi perbesaran fokus", defaultDurationSec: 0.6 },
  { type: "zoom_out", label: "Zoom Out", description: "Transisi menjauh sinematik", defaultDurationSec: 0.6 },
  { type: "wipe_left", label: "Wipe Left", description: "Sapuan bingkai dari kanan ke kiri", defaultDurationSec: 0.6 },
];

export type PipPresetId = "top-left" | "top-right" | "bottom-left" | "bottom-right" | "center-card";

export function applyPipPreset(
  transform: ClipTransform,
  preset: PipPresetId,
  canvasWidth: number,
  canvasHeight: number,
): ClipTransform {
  const scale = preset === "center-card" ? 0.55 : 0.34;
  const marginX = canvasWidth * 0.04;
  const marginY = canvasHeight * 0.05;
  const halfW = (canvasWidth * scale) / 2;
  const halfH = (canvasHeight * scale) / 2;
  const x =
    preset === "center-card"
      ? 0
      : preset.endsWith("left")
        ? -(canvasWidth / 2 - halfW - marginX)
        : canvasWidth / 2 - halfW - marginX;
  const y =
    preset === "center-card"
      ? 0
      : preset.startsWith("top")
        ? -(canvasHeight / 2 - halfH - marginY)
        : canvasHeight / 2 - halfH - marginY;
  return {
    ...transform,
    fitMode: "custom",
    scaleX: scale,
    scaleY: scale,
    uniformScale: true,
    positionX: Math.round(x),
    positionY: Math.round(y),
  };
}

export function isTrackCompatibleWithClip(trackType: EditorTrackType, clipKind: EditorTrackType): boolean {
  if (trackType === clipKind) return true;
  if (trackType === "overlay" && (clipKind === "video" || clipKind === "image" || clipKind === "text")) {
    return true;
  }
  if (trackType === "video" && (clipKind === "image" || clipKind === "overlay")) {
    return true;
  }
  return false;
}

export function getProjectDuration(project: Pick<VideoEditorProject, "clips">): number {
  let maxEnd = 0;
  for (const clip of project.clips) {
    const end = clip.startTime + clip.duration;
    if (end > maxEnd) maxEnd = end;
  }
  return Math.max(0, maxEnd);
}

export function findPreferredTrackForKind(
  tracks: EditorTrack[],
  kind: EditorTrackType,
): EditorTrack | null {
  const sorted = [...tracks].sort((a, b) => a.order - b.order);
  return (
    sorted.find((t) => t.type === kind && !t.locked) ??
    sorted.find((t) => isTrackCompatibleWithClip(t.type, kind) && !t.locked) ??
    null
  );
}

export function createClipFromAsset(params: {
  asset: MediaAsset;
  trackId: string;
  startTime: number;
  fps: number;
  defaultImageDuration?: number;
}): EditorClip {
  const { asset, trackId, fps, defaultImageDuration = 5 } = params;
  const start = snapToFrame(Math.max(0, params.startTime), fps);
  const fullDur = asset.kind === "image" ? defaultImageDuration : Math.max(0.5, asset.durationSec || 5);
  return {
    id: generateEditorId("clip"),
    trackId,
    assetId: asset.id,
    kind: asset.kind,
    label: asset.name,
    startTime: start,
    duration: snapToFrame(fullDur, fps),
    sourceIn: 0,
    sourceOut: fullDur,
    sourceDuration: asset.kind === "image" ? 0 : fullDur,
    groupId: null,
    linkId: null,
    transform: createDefaultTransform("contain"),
    playback: createDefaultPlayback(),
    effects: [],
    transitionIn: { type: "none", durationSec: 0 },
    transitionOut: { type: "none", durationSec: 0 },
  };
}

export function createTextClip(params: {
  trackId: string;
  startTime: number;
  fps: number;
  content?: string;
  durationSec?: number;
}): EditorClip {
  const start = snapToFrame(Math.max(0, params.startTime), params.fps);
  const dur = snapToFrame(params.durationSec ?? 4, params.fps);
  const content = params.content ?? "Judul Baru";
  return {
    id: generateEditorId("clip"),
    trackId: params.trackId,
    assetId: null,
    kind: "text",
    label: content.slice(0, 28),
    startTime: start,
    duration: dur,
    sourceIn: 0,
    sourceOut: dur,
    sourceDuration: 0,
    groupId: null,
    linkId: null,
    transform: createDefaultTransform("custom"),
    playback: createDefaultPlayback(),
    effects: [],
    transitionIn: { type: "none", durationSec: 0 },
    transitionOut: { type: "none", durationSec: 0 },
    textStyle: createDefaultTextStyle(content),
  };
}

export function reindexTrackOrders(tracks: EditorTrack[]): EditorTrack[] {
  return tracks
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((t, idx) => ({ ...t, order: idx }));
}

export function addTrack(
  tracks: EditorTrack[],
  type: EditorTrackType,
  name?: string,
): { tracks: EditorTrack[]; track: EditorTrack } {
  const count = tracks.filter((t) => t.type === type).length + 1;
  const labelPrefix =
    type === "video"
      ? "Video"
      : type === "audio"
        ? "Audio"
        : type === "image"
          ? "Image"
          : type === "text"
            ? "Text"
            : "Overlay";
  const track: EditorTrack = {
    id: generateEditorId("trk"),
    name: name?.trim() || `${labelPrefix} ${count}`,
    type,
    order: type === "audio" ? tracks.length : 0,
    locked: false,
    hidden: false,
    muted: false,
    solo: false,
    heightPx: type === "video" ? 62 : type === "audio" ? 56 : 48,
  };
  const next =
    type === "audio"
      ? [...tracks, track]
      : [track, ...tracks.map((t) => ({ ...t, order: t.order + 1 }))];
  return { tracks: reindexTrackOrders(next), track };
}

export function deleteTrack(
  tracks: EditorTrack[],
  clips: EditorClip[],
  trackId: string,
): { tracks: EditorTrack[]; clips: EditorClip[] } {
  return {
    tracks: reindexTrackOrders(tracks.filter((t) => t.id !== trackId)),
    clips: clips.filter((c) => c.trackId !== trackId),
  };
}

export function reorderTrack(
  tracks: EditorTrack[],
  trackId: string,
  direction: "up" | "down",
): EditorTrack[] {
  const sorted = [...tracks].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex((t) => t.id === trackId);
  if (idx < 0) return tracks;
  const targetIdx = direction === "up" ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= sorted.length) return tracks;
  const tmp = sorted[idx];
  sorted[idx] = sorted[targetIdx];
  sorted[targetIdx] = tmp;
  return sorted.map((t, i) => ({ ...t, order: i }));
}

export function moveTrackToIndex(
  tracks: EditorTrack[],
  trackId: string,
  toIndex: number,
): EditorTrack[] {
  const sorted = [...tracks].sort((a, b) => a.order - b.order);
  const fromIdx = sorted.findIndex((t) => t.id === trackId);
  if (fromIdx < 0) return tracks;
  const clamped = Math.max(0, Math.min(sorted.length - 1, toIndex));
  if (fromIdx === clamped) return tracks;
  const [moved] = sorted.splice(fromIdx, 1);
  sorted.splice(clamped, 0, moved);
  return sorted.map((t, i) => ({ ...t, order: i }));
}

export function getSnapPoints(
  clips: EditorClip[],
  markers: TimelineMarker[],
  playheadTime: number,
  excludeClipIds: Set<string>,
): number[] {
  const pts: number[] = [0, playheadTime];
  for (const m of markers) pts.push(m.timeSec);
  for (const c of clips) {
    if (excludeClipIds.has(c.id)) continue;
    pts.push(c.startTime);
    pts.push(c.startTime + c.duration);
  }
  return pts;
}

export function snapTimeToTargets(
  timeSec: number,
  targets: number[],
  thresholdSec: number,
  fps: number,
  enabled: boolean,
): { time: number; snappedTo: number | null } {
  if (!enabled) return { time: Math.max(0, timeSec), snappedTo: null };
  let best: number | null = null;
  let bestDist = thresholdSec;
  for (const t of targets) {
    const d = Math.abs(timeSec - t);
    if (d <= bestDist) {
      bestDist = d;
      best = t;
    }
  }
  if (best !== null) {
    return { time: Math.max(0, best), snappedTo: best };
  }
  return { time: snapToFrame(Math.max(0, timeSec), fps), snappedTo: null };
}

/**
 * Splits a clip (and optionally linked clips at the same split point) cleanly at `splitTimeSec`.
 */
export function splitClipsAtTime(
  clips: EditorClip[],
  splitTimeSec: number,
  targetIds: Set<string>,
  fps: number,
): { clips: EditorClip[]; createdIds: string[] } {
  const minDur = Math.max(1 / Math.max(1, fps), MIN_CLIP_DURATION_SEC);
  const expandedIds = new Set<string>(targetIds);
  for (const c of clips) {
    if (targetIds.has(c.id) && c.linkId) {
      for (const other of clips) {
        if (other.linkId === c.linkId) expandedIds.add(other.id);
      }
    }
  }

  const next: EditorClip[] = [];
  const createdIds: string[] = [];

  for (const clip of clips) {
    const shouldSplit =
      expandedIds.size === 0
        ? splitTimeSec > clip.startTime + minDur && splitTimeSec < clip.startTime + clip.duration - minDur
        : expandedIds.has(clip.id) &&
          splitTimeSec > clip.startTime + minDur &&
          splitTimeSec < clip.startTime + clip.duration - minDur;

    if (!shouldSplit) {
      next.push(clip);
      continue;
    }

    const snappedSplit = snapToFrame(splitTimeSec, fps);
    const leftDur = Math.max(minDur, snappedSplit - clip.startTime);
    const rightDur = Math.max(minDur, clip.startTime + clip.duration - snappedSplit);
    const speed = clip.playback.speed || 1;
    const sourceDelta = leftDur * speed;

    const splitSourceTime = clip.playback.reverse
      ? Math.max(clip.sourceIn, clip.sourceOut - sourceDelta)
      : clip.sourceIn + sourceDelta;

    const rightId = generateEditorId("clip");
    createdIds.push(rightId);

    const leftClip: EditorClip = {
      ...clip,
      duration: leftDur,
      sourceIn: clip.playback.reverse ? splitSourceTime : clip.sourceIn,
      sourceOut: clip.playback.reverse ? clip.sourceOut : splitSourceTime,
      transitionOut: { type: "none", durationSec: 0 },
    };

    const rightClip: EditorClip = {
      ...clip,
      id: rightId,
      startTime: snappedSplit,
      duration: rightDur,
      sourceIn: clip.playback.reverse ? clip.sourceIn : splitSourceTime,
      sourceOut: clip.playback.reverse ? splitSourceTime : clip.sourceOut,
      transitionIn: { type: "none", durationSec: 0 },
      effects: clip.effects.map((e) => ({ ...e, id: generateEditorId("fx") })),
      transform: { ...clip.transform },
      playback: { ...clip.playback },
      textStyle: clip.textStyle ? { ...clip.textStyle } : undefined,
      linkId: clip.linkId ? `${clip.linkId}_r` : null,
    };

    next.push(leftClip, rightClip);
  }

  return { clips: next, createdIds };
}

/**
 * Non-destructive trim for left or right edge of a clip, with optional ripple shifting.
 */
export function trimClip(
  clips: EditorClip[],
  clipId: string,
  edge: "left" | "right",
  newTimeSec: number,
  fps: number,
  ripple: boolean,
): EditorClip[] {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return clips;
  const minDur = Math.max(1 / Math.max(1, fps), MIN_CLIP_DURATION_SEC);
  const speed = target.playback.speed || 1;
  const maxSourceDur = target.sourceDuration > 0 ? target.sourceDuration : Infinity;

  const originalEnd = target.startTime + target.duration;
  let deltaEnd = 0;

  const next = clips.map((c) => {
    if (c.id !== clipId) return c;
    if (edge === "left") {
      const clampedStart = snapToFrame(
        Math.max(0, Math.min(originalEnd - minDur, newTimeSec)),
        fps,
      );
      const deltaStart = clampedStart - target.startTime;
      const newSourceIn = Math.max(0, target.sourceIn + deltaStart * speed);
      const actualDeltaStart = (newSourceIn - target.sourceIn) / speed;
      const startTime = Math.max(0, target.startTime + actualDeltaStart);
      const duration = Math.max(minDur, originalEnd - startTime);
      return {
        ...c,
        startTime,
        duration,
        sourceIn: newSourceIn,
      };
    } else {
      const clampedEnd = snapToFrame(Math.max(target.startTime + minDur, newTimeSec), fps);
      const desiredDur = clampedEnd - target.startTime;
      const maxTimelineDur =
        maxSourceDur === Infinity
          ? desiredDur
          : Math.max(minDur, (maxSourceDur - target.sourceIn) / speed);
      const duration = Math.max(minDur, Math.min(desiredDur, maxTimelineDur));
      deltaEnd = target.startTime + duration - originalEnd;
      return {
        ...c,
        duration,
        sourceOut: target.sourceIn + duration * speed,
      };
    }
  });

  if (ripple && edge === "right" && Math.abs(deltaEnd) > 0.0001) {
    return next.map((c) => {
      if (c.id === clipId || c.trackId !== target.trackId) return c;
      if (c.startTime >= originalEnd - 0.001) {
        return { ...c, startTime: Math.max(0, snapToFrame(c.startTime + deltaEnd, fps)) };
      }
      return c;
    });
  }

  return next;
}

/**
 * Slip editing: shifts sourceIn/sourceOut inside the clip without changing startTime or duration.
 */
export function slipClip(
  clips: EditorClip[],
  clipId: string,
  deltaTimelineSec: number,
): EditorClip[] {
  return clips.map((c) => {
    if (c.id !== clipId) return c;
    if (c.sourceDuration <= 0) return c;
    const speed = c.playback.speed || 1;
    const span = Math.max(0, c.sourceOut - c.sourceIn);
    if (span >= c.sourceDuration) return c;
    const nextIn = Math.max(
      0,
      Math.min(c.sourceDuration - span, c.sourceIn + deltaTimelineSec * speed),
    );
    return {
      ...c,
      sourceIn: nextIn,
      sourceOut: nextIn + span,
    };
  });
}

/**
 * Slide editing: moves clip horizontally while trimming adjacent previous/next clips
 * on the same track to preserve total sequence span.
 */
export function slideClip(
  clips: EditorClip[],
  clipId: string,
  deltaSec: number,
  fps: number,
): EditorClip[] {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return clips;
  const minDur = Math.max(1 / Math.max(1, fps), MIN_CLIP_DURATION_SEC);

  const trackClips = clips
    .filter((c) => c.trackId === target.trackId)
    .sort((a, b) => a.startTime - b.startTime);
  const idx = trackClips.findIndex((c) => c.id === clipId);
  const prev = idx > 0 ? trackClips[idx - 1] : null;
  const nextClip = idx < trackClips.length - 1 ? trackClips[idx + 1] : null;

  let minDelta = -target.startTime;
  let maxDelta = Infinity;
  if (prev) {
    minDelta = Math.max(minDelta, -(prev.duration - minDur));
  }
  if (nextClip) {
    maxDelta = Math.min(maxDelta, nextClip.duration - minDur);
  }
  const applied = snapToFrame(
    target.startTime + Math.max(minDelta, Math.min(maxDelta, deltaSec)),
    fps,
  ) - target.startTime;

  if (Math.abs(applied) < 0.0001) return clips;

  return clips.map((c) => {
    if (c.id === target.id) {
      return { ...c, startTime: Math.max(0, target.startTime + applied) };
    }
    if (prev && c.id === prev.id) {
      const nextDur = Math.max(minDur, prev.duration + applied);
      const speed = prev.playback.speed || 1;
      return { ...prev, duration: nextDur, sourceOut: prev.sourceIn + nextDur * speed };
    }
    if (nextClip && c.id === nextClip.id) {
      const speed = nextClip.playback.speed || 1;
      const nextStart = Math.max(0, nextClip.startTime + applied);
      const nextDur = Math.max(minDur, nextClip.duration - applied);
      const nextSourceIn = Math.max(0, nextClip.sourceIn + applied * speed);
      return { ...nextClip, startTime: nextStart, duration: nextDur, sourceIn: nextSourceIn };
    }
    return c;
  });
}

/**
 * Deletes selected clips. When `ripple` is true, shifts later clips on affected tracks
 * left to close the removed gap cleanly.
 */
export function deleteClips(
  clips: EditorClip[],
  clipIds: Set<string>,
  ripple: boolean,
  fps: number,
): EditorClip[] {
  if (clipIds.size === 0) return clips;
  if (!ripple) {
    return clips.filter((c) => !clipIds.has(c.id));
  }

  // Compute removed spans per track and close gaps downstream
  const removedByTrack = new Map<string, Array<{ start: number; end: number }>>();
  for (const c of clips) {
    if (!clipIds.has(c.id)) continue;
    const list = removedByTrack.get(c.trackId) ?? [];
    list.push({ start: c.startTime, end: c.startTime + c.duration });
    removedByTrack.set(c.trackId, list);
  }

  return clips
    .filter((c) => !clipIds.has(c.id))
    .map((c) => {
      const removed = removedByTrack.get(c.trackId);
      if (!removed || removed.length === 0) return c;
      let shift = 0;
      for (const span of removed) {
        if (span.end <= c.startTime + 0.001) {
          shift += span.end - span.start;
        }
      }
      if (shift <= 0) return c;
      return {
        ...c,
        startTime: Math.max(0, snapToFrame(c.startTime - shift, fps)),
      };
    });
}

export function duplicateClips(
  clips: EditorClip[],
  clipIds: Set<string>,
  fps: number,
): { clips: EditorClip[]; createdIds: string[] } {
  const created: EditorClip[] = [];
  const createdIds: string[] = [];
  for (const c of clips) {
    if (!clipIds.has(c.id)) continue;
    const id = generateEditorId("clip");
    createdIds.push(id);
    created.push({
      ...c,
      id,
      startTime: snapToFrame(c.startTime + c.duration, fps),
      groupId: null,
      linkId: null,
      transform: { ...c.transform },
      playback: { ...c.playback },
      effects: c.effects.map((e) => ({ ...e, id: generateEditorId("fx") })),
      textStyle: c.textStyle ? { ...c.textStyle } : undefined,
    });
  }
  return { clips: [...clips, ...created], createdIds };
}

export function pasteClipsAtTime(
  clips: EditorClip[],
  clipboard: EditorClip[],
  playheadTime: number,
  fps: number,
): { clips: EditorClip[]; createdIds: string[] } {
  if (clipboard.length === 0) return { clips, createdIds: [] };
  const minStart = Math.min(...clipboard.map((c) => c.startTime));
  const offset = snapToFrame(Math.max(0, playheadTime), fps) - minStart;
  const createdIds: string[] = [];
  const groupMap = new Map<string, string>();
  const linkMap = new Map<string, string>();

  const pasted = clipboard.map((c) => {
    const id = generateEditorId("clip");
    createdIds.push(id);
    const nextGroup = c.groupId
      ? groupMap.get(c.groupId) ?? (() => {
          const g = generateEditorId("grp");
          groupMap.set(c.groupId!, g);
          return g;
        })()
      : null;
    const nextLink = c.linkId
      ? linkMap.get(c.linkId) ?? (() => {
          const l = generateEditorId("lnk");
          linkMap.set(c.linkId!, l);
          return l;
        })()
      : null;
    return {
      ...c,
      id,
      startTime: Math.max(0, snapToFrame(c.startTime + offset, fps)),
      groupId: nextGroup,
      linkId: nextLink,
      transform: { ...c.transform },
      playback: { ...c.playback },
      effects: c.effects.map((e) => ({ ...e, id: generateEditorId("fx") })),
      textStyle: c.textStyle ? { ...c.textStyle } : undefined,
    };
  });

  return { clips: [...clips, ...pasted], createdIds };
}

export function groupClips(clips: EditorClip[], clipIds: Set<string>): EditorClip[] {
  if (clipIds.size < 2) return clips;
  const groupId = generateEditorId("grp");
  return clips.map((c) => (clipIds.has(c.id) ? { ...c, groupId } : c));
}

export function ungroupClips(clips: EditorClip[], clipIds: Set<string>): EditorClip[] {
  const groupsToClear = new Set<string>();
  for (const c of clips) {
    if (clipIds.has(c.id) && c.groupId) groupsToClear.add(c.groupId);
  }
  return clips.map((c) =>
    clipIds.has(c.id) || (c.groupId && groupsToClear.has(c.groupId))
      ? { ...c, groupId: null }
      : c,
  );
}

export function linkClips(clips: EditorClip[], clipIds: Set<string>): EditorClip[] {
  if (clipIds.size < 2) return clips;
  const linkId = generateEditorId("lnk");
  return clips.map((c) => (clipIds.has(c.id) ? { ...c, linkId } : c));
}

export function unlinkClips(clips: EditorClip[], clipIds: Set<string>): EditorClip[] {
  const linksToClear = new Set<string>();
  for (const c of clips) {
    if (clipIds.has(c.id) && c.linkId) linksToClear.add(c.linkId);
  }
  return clips.map((c) =>
    clipIds.has(c.id) || (c.linkId && linksToClear.has(c.linkId))
      ? { ...c, linkId: null }
      : c,
  );
}

export function expandSelectionWithGroupsAndLinks(
  clips: EditorClip[],
  baseSelection: Set<string>,
): Set<string> {
  const expanded = new Set<string>(baseSelection);
  let changed = true;
  while (changed) {
    changed = false;
    const groups = new Set<string>();
    const links = new Set<string>();
    for (const c of clips) {
      if (expanded.has(c.id)) {
        if (c.groupId) groups.add(c.groupId);
        if (c.linkId) links.add(c.linkId);
      }
    }
    for (const c of clips) {
      if (!expanded.has(c.id)) {
        if ((c.groupId && groups.has(c.groupId)) || (c.linkId && links.has(c.linkId))) {
          expanded.add(c.id);
          changed = true;
        }
      }
    }
  }
  return expanded;
}

export function applySpeedToClip(clip: EditorClip, nextSpeed: number, fps: number): EditorClip {
  const speed = Math.max(0.25, Math.min(4, nextSpeed));
  const sourceSpan = Math.max(0.1, clip.sourceOut - clip.sourceIn);
  const nextDuration = Math.max(MIN_CLIP_DURATION_SEC, snapToFrame(sourceSpan / speed, fps));
  return {
    ...clip,
    duration: nextDuration,
    playback: {
      ...clip.playback,
      speed,
    },
  };
}

export function createEffectInstance(type: EditorEffectType): ClipEffect {
  const def = EDITOR_EFFECT_LIBRARY.find((e) => e.type === type);
  return {
    id: generateEditorId("fx"),
    type,
    label: def?.label ?? type,
    enabled: true,
    intensity: def?.defaultIntensity ?? 1,
  };
}

/**
 * Returns active visual clips ordered bottom-to-top so the preview renderer paints
 * lower tracks first and top tracks last, respecting track hidden & solo states.
 */
export function resolveActiveVisualLayers(
  tracks: EditorTrack[],
  clips: EditorClip[],
  timeSec: number,
): Array<{ track: EditorTrack; clip: EditorClip }> {
  const visualTracks = tracks.filter((t) => t.type !== "audio");
  const hasSolo = visualTracks.some((t) => t.solo);
  const visibleMap = new Map<string, EditorTrack>();
  for (const t of visualTracks) {
    if (t.hidden) continue;
    if (hasSolo && !t.solo) continue;
    visibleMap.set(t.id, t);
  }

  const active: Array<{ track: EditorTrack; clip: EditorClip }> = [];
  for (const clip of clips) {
    const track = visibleMap.get(clip.trackId);
    if (!track) continue;
    if (clip.kind === "audio") continue;
    if (timeSec >= clip.startTime && timeSec < clip.startTime + clip.duration) {
      active.push({ track, clip });
    }
  }
  // Larger order = background; smaller order = foreground
  active.sort((a, b) => b.track.order - a.track.order);
  return active;
}

/**
 * Returns active audio clips at `timeSec`, respecting track mute/solo & clip mute.
 */
export function resolveActiveAudioClips(
  tracks: EditorTrack[],
  clips: EditorClip[],
  timeSec: number,
): Array<{ track: EditorTrack; clip: EditorClip }> {
  const hasSolo = tracks.some((t) => t.solo);
  const audibleMap = new Map<string, EditorTrack>();
  for (const t of tracks) {
    if (t.type !== "audio" && t.type !== "video") continue;
    if (t.muted) continue;
    if (hasSolo && !t.solo) continue;
    audibleMap.set(t.id, t);
  }
  const active: Array<{ track: EditorTrack; clip: EditorClip }> = [];
  for (const clip of clips) {
    const track = audibleMap.get(clip.trackId);
    if (!track) continue;
    if (clip.kind !== "audio" && clip.kind !== "video") continue;
    if (clip.playback.muted || clip.playback.volume <= 0) continue;
    if (timeSec >= clip.startTime && timeSec < clip.startTime + clip.duration) {
      active.push({ track, clip });
    }
  }
  return active;
}
