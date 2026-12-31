import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Clapperboard,
  Download,
  FilePlus2,
  Film,
  FolderOpen,
  Frame,
  Home,
  Layers,
  PanelBottomClose,
  PanelBottomOpen,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  Sliders,
  Sparkles,
  Undo2,
  Upload,
  Waves,
  X,
} from "lucide-react";
import { AudioMixerPanel } from "../videoEditor/AudioMixerPanel";
import { CanvasBackgroundPanel } from "../videoEditor/CanvasBackgroundPanel";
import { ExportModal } from "../videoEditor/ExportModal";
import { ProjectManagerModal } from "../videoEditor/ProjectManagerModal";
import { VideoEditorGuideModal } from "../videoEditor/VideoEditorGuideModal";
import { ApplyTemplateModal } from "../videoEditor/ApplyTemplateModal";
import { TemplatePlaceholdersDrawer } from "../videoEditor/TemplatePlaceholdersDrawer";
import { CreateTemplateWizardModal } from "../videoEditor/CreateTemplateWizardModal";
import {
  createDefaultTrackAudioProcessing,
  createDefaultImageStyle,
  createDefaultTextStyle,
  createDefaultVideoEditorProject,
  DEFAULT_PANEL_LAYOUT,
  detectCanvasResolution,
  getCanvasSizeForAspect,
  type ClipTransform,
  type ColorGradePreset,
  type EditorAspectRatio,
  type EditorCanvasResolution,
  type EditorClip,
  type EditorEffectType,
  type EditorPanelLayout,
  type EditorTrackType,
  type EditorTransitionType,
  type Keyframe,
  type MediaAsset,
  type TimelineToolMode,
  type TransitionDirection,
  type VideoEditorProject,
} from "../../types/videoEditor";
import { moveKeyframe } from "../../utils/keyframeEngine";
import {
  buildAutoKaraokeWords,
  PHASE2_TRANSITION_LIBRARY,
  PHASE2_VIDEO_EFFECT_LIBRARY,
  type TextTemplatePreset,
} from "../../utils/videoEditorPhase2";
import {
  createParticleClip,
  VIDEO_EDITOR_PARTICLE_PRESETS,
  type ParticlePresetDef,
} from "../../utils/videoEditorParticles";
import type { VideoTemplatePreset } from "../../utils/videoEditorTemplates";
import type { PendingEditorTemplateHandoff } from "../../types/templateLibrary";
import type {
  TemplateApplyOptions,
  TemplateAspectRatio,
  TemplateEngineConfig,
  TemplatePlaceholderRole,
} from "../../types/templateEngine";
import {
  addPlaceholderSlot,
  applyTemplateConfigToProject,
  buildEngineConfigFromVideoPreset,
  convertProjectAspectRatio,
  removePlaceholderMedia,
  reorderMediaPlaceholders,
  replaceAllPlaceholderMedia,
  replacePlaceholderMedia,
  resolveTemplateConfigFromHandoff,
  updatePlaceholderTransform,
  updateTextPlaceholderValue,
} from "../../utils/templateEngine";
import {
  addTrack,
  createClipFromAsset,
  createTextClip,
  deleteClips,
  deleteTrack,
  duplicateClips,
  findPreferredTrackForKind,
  generateEditorId,
  getProjectDuration,
  groupClips,
  isTrackCompatibleWithClip,
  linkClips,
  moveTrackToIndex,
  pasteClipsAtTime,
  reorderTrack,
  slideClip,
  slipClip,
  splitClipsAtTime,
  trimClip,
  ungroupClips,
  unlinkClips,
} from "../../utils/videoEditorEngine";
import { createMediaAssetFromFile } from "../../utils/videoEditorMedia";
import {
  deleteEditorMediaBlob,
  exportEditorProjectJson,
  loadEditorMediaBlob,
  loadEditorProjectFromDb,
  parseEditorProjectJson,
  saveAutoSaveSnapshot,
  saveEditorMediaBlob,
  saveEditorProjectToDb,
} from "../../utils/videoEditorStorage";
import { clampTime, stepFrame } from "../../utils/timelineClock";
import {
  syncVideoElementsToTimeline,
  type EditorMediaElementEntry,
} from "../../canvas/renderVideoEditor";
import { VideoEditorAudioMixer } from "../../audio/videoEditorAudio";
import type { StudioRouteId } from "../../utils/studioRoutes";
import { MediaLibraryPanel, type LeftSidebarTab } from "../videoEditor/MediaLibraryPanel";
import { PreviewMonitor } from "../videoEditor/PreviewMonitor";
import { InspectorPanel } from "../videoEditor/InspectorPanel";
import { TimelinePanel } from "../videoEditor/TimelinePanel";

interface VideoEditorWorkspaceProps {
  onNavigate: (route: StudioRouteId) => void;
  onNotify?: (message: string, type?: "info" | "success" | "warning" | "error") => void;
  pendingTemplate?: PendingEditorTemplateHandoff | null;
  onConsumePendingTemplate?: () => void;
  visualizerFiles?: {
    audioFile?: File | null;
    bgImageFile?: File | null;
    bgVideoFile?: File | null;
    logoFile?: File | null;
  };
}

const MAX_HISTORY = 40;

export const VideoEditorWorkspace: React.FC<VideoEditorWorkspaceProps> = ({
  onNavigate,
  onNotify,
  pendingTemplate = null,
  onConsumePendingTemplate,
  visualizerFiles,
}) => {
  const [project, setProject] = useState<VideoEditorProject>(() =>
    createDefaultVideoEditorProject("Proyek Video Editor"),
  );
  const [hydrated, setHydrated] = useState(false);
  const [playheadTime, setPlayheadTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [masterVolume, setMasterVolume] = useState(1);
  const [selectedClipIds, setSelectedClipIds] = useState<Set<string>>(() => new Set());
  const [toolMode, setToolMode] = useState<TimelineToolMode>("select");
  const [pixelsPerSec, setPixelsPerSec] = useState(60);
  const [leftTab, setLeftTab] = useState<LeftSidebarTab>("media");
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false,
  );
  const [layout, setLayout] = useState<EditorPanelLayout>(() => {
    const mobile = typeof window !== "undefined" ? window.innerWidth < 768 : false;
    return mobile
      ? { ...DEFAULT_PANEL_LAYOUT, leftCollapsed: true, rightCollapsed: true, timelineHeight: 240 }
      : DEFAULT_PANEL_LAYOUT;
  });
  const [clipboard, setClipboard] = useState<EditorClip[]>([]);
  const [keyframeClipboard, setKeyframeClipboard] = useState<Keyframe[]>([]);
  const [historyPast, setHistoryPast] = useState<VideoEditorProject[]>([]);
  const [historyFuture, setHistoryFuture] = useState<VideoEditorProject[]>([]);
  const [mediaVersion, setMediaVersion] = useState(0);
  const [videoReadyVersion, setVideoReadyVersion] = useState(0);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [resizing, setResizing] = useState<"left" | "right" | "timeline" | null>(null);
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);
  const [mixerOpen, setMixerOpen] = useState(false);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [projectMgrOpen, setProjectMgrOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [applyModalConfig, setApplyModalConfig] = useState<TemplateEngineConfig | null>(null);
  const [placeholdersOpen, setPlaceholdersOpen] = useState(false);
  const [createTemplateOpen, setCreateTemplateOpen] = useState(false);
  const [meterReadings, setMeterReadings] = useState<{
    tracks: Record<string, { rms: number; peak: number; peakDb: number; clipping: boolean }>;
    master: { rms: number; peak: number; peakDb: number; clipping: boolean };
  }>({
    tracks: {},
    master: { rms: 0, peak: 0, peakDb: -96, clipping: false },
  });

  const importProjectInputRef = useRef<HTMLInputElement>(null);
  const mediaMapRef = useRef<Map<string, EditorMediaElementEntry>>(new Map());
  const objectUrlsRef = useRef<Map<string, string>>(new Map());
  const audioMixerRef = useRef<VideoEditorAudioMixer | null>(null);
  const projectRef = useRef(project);
  const playheadRef = useRef(playheadTime);
  const isPlayingRef = useRef(isPlaying);
  const masterVolumeRef = useRef(masterVolume);
  const rafRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number>(0);
  const lastHeavySeekTsRef = useRef<number>(0);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = (e: MediaQueryListEvent) => {
      setIsMobile(e.matches);
      if (e.matches) {
        setLayout((l) => ({ ...l, leftCollapsed: true, rightCollapsed: true }));
      }
    };
    setIsMobile(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  projectRef.current = project;
  playheadRef.current = playheadTime;
  isPlayingRef.current = isPlaying;
  masterVolumeRef.current = masterVolume;

  const notify = useCallback(
    (msg: string, type: "info" | "success" | "warning" | "error" = "info") => {
      onNotify?.(msg, type);
    },
    [onNotify],
  );

  // Initialize audio mixer
  useEffect(() => {
    const mixer = new VideoEditorAudioMixer();
    audioMixerRef.current = mixer;
    return () => {
      mixer.dispose();
      audioMixerRef.current = null;
      for (const url of objectUrlsRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      objectUrlsRef.current.clear();
      mediaMapRef.current.clear();
    };
  }, []);

  // Poll live audio peak meters only when Mixer drawer is visible & playing
  useEffect(() => {
    if (!mixerOpen || !isPlaying) {
      setMeterReadings({
        tracks: {},
        master: { rms: 0, peak: 0, peakDb: -96, clipping: false },
      });
      return;
    }
    const timer = window.setInterval(() => {
      if (audioMixerRef.current) {
        setMeterReadings(audioMixerRef.current.getMeterReadings());
      }
    }, 80);
    return () => window.clearInterval(timer);
  }, [mixerOpen, isPlaying]);

  const registerAssetMedia = useCallback(async (asset: MediaAsset, blob: Blob) => {
    // Cleanup prior URL if replacing/relinking
    const prevUrl = objectUrlsRef.current.get(asset.id);
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    const url = URL.createObjectURL(blob);
    objectUrlsRef.current.set(asset.id, url);

    if (asset.kind === "image") {
      const img = new Image();
      const entry: EditorMediaElementEntry = { kind: "image", element: img, ready: false };
      mediaMapRef.current.set(asset.id, entry);
      img.onload = () => {
        entry.ready = true;
        setMediaVersion((v) => v + 1);
      };
      img.onerror = () => {
        entry.ready = false;
        setMediaVersion((v) => v + 1);
      };
      img.src = url;
    } else if (asset.kind === "video") {
      const video = document.createElement("video");
      video.playsInline = true;
      video.muted = true;
      video.preload = "auto";
      const entry: EditorMediaElementEntry = { kind: "video", element: video, ready: false };
      mediaMapRef.current.set(asset.id, entry);
      video.onloadeddata = () => {
        entry.ready = true;
        setMediaVersion((v) => v + 1);
        setVideoReadyVersion((v) => v + 1);
      };
      video.onseeked = () => {
        setMediaVersion((v) => v + 1);
      };
      video.src = url;
      void audioMixerRef.current?.loadAudioBlob(asset.id, blob);
    } else {
      await audioMixerRef.current?.loadAudioBlob(asset.id, blob);
    }
    setMediaVersion((v) => v + 1);
  }, []);

  // Load persisted project from isolated IndexedDB on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const saved = await loadEditorProjectFromDb();
        if (cancelled) return;
        if (saved && saved.version === 1) {
          const verifiedAssets: MediaAsset[] = [];
          for (const asset of saved.assets) {
            if (!asset.blobKey) {
              verifiedAssets.push({ ...asset, missing: true });
              continue;
            }
            const record = await loadEditorMediaBlob(asset.blobKey).catch(() => null);
            if (cancelled) return;
            if (record?.blob) {
              verifiedAssets.push({ ...asset, missing: false });
              void registerAssetMedia({ ...asset, missing: false }, record.blob);
            } else {
              verifiedAssets.push({ ...asset, missing: true });
            }
          }
          setProject({ ...saved, assets: verifiedAssets });
        }
      } catch {
        // fallback cleanly to default blank project
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [registerAssetMedia]);

  // Debounced autosave to isolated IndexedDB
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      void saveEditorProjectToDb(project).catch(() => {});
    }, 600);
    return () => window.clearTimeout(timer);
  }, [project, hydrated]);

  // Periodic Auto-Save recovery snapshot for ProjectManagerModal
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      void saveAutoSaveSnapshot(project).catch(() => {});
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [project, hydrated]);

  const handleLoadProject = useCallback(
    async (next: VideoEditorProject) => {
      setIsPlaying(false);
      setPlayheadTime(0);
      playheadRef.current = 0;
      setSelectedClipIds(new Set());
      setHistoryPast([]);
      setHistoryFuture([]);
      if (typeof next.masterVolume === "number") {
        setMasterVolume(next.masterVolume);
      }
      // Clear previous object URLs and media element map before rehydrating
      for (const url of objectUrlsRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      objectUrlsRef.current.clear();
      mediaMapRef.current.clear();
      audioMixerRef.current?.resyncAfterSeek();

      const verifiedAssets: MediaAsset[] = [];
      for (const asset of next.assets) {
        if (!asset.blobKey) {
          verifiedAssets.push({ ...asset, missing: true });
          continue;
        }
        const record = await loadEditorMediaBlob(asset.blobKey).catch(() => null);
        if (record?.blob) {
          const verified = { ...asset, missing: false };
          verifiedAssets.push(verified);
          void registerAssetMedia(verified, record.blob);
        } else {
          verifiedAssets.push({ ...asset, missing: true });
        }
      }
      const nextHydrated: VideoEditorProject = { ...next, assets: verifiedAssets };
      setProject(nextHydrated);
      setMediaVersion((v) => v + 1);
      setVideoReadyVersion((v) => v + 1);
      await saveEditorProjectToDb(nextHydrated).catch(() => {});
    },
    [registerAssetMedia],
  );

  // History helpers
  const pushHistorySnapshot = useCallback((snapshot?: VideoEditorProject) => {
    const snap = snapshot ?? projectRef.current;
    setHistoryPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), snap]);
    setHistoryFuture([]);
  }, []);

  const mutateProject = useCallback(
    (updater: (prev: VideoEditorProject) => VideoEditorProject, recordHistory = true) => {
      if (recordHistory) {
        setHistoryPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), projectRef.current]);
        setHistoryFuture([]);
      }
      setProject((prev) => ({ ...updater(prev), updatedAt: Date.now() }));
    },
    [],
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setHistoryFuture((f) => [projectRef.current, ...f.slice(0, MAX_HISTORY - 1)]);
      setProject(last);
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistoryFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setHistoryPast((p) => [...p.slice(-(MAX_HISTORY - 1)), projectRef.current]);
      setProject(next);
      return prev.slice(1);
    });
  }, []);

  const totalDuration = useMemo(() => Math.max(0, getProjectDuration(project)), [project]);

  const seekTo = useCallback((nextTime: number, options?: { scrub?: boolean }) => {
    const maxBound = Math.max(30, getProjectDuration(projectRef.current) + 10);
    const clamped = clampTime(nextTime, 0, maxBound);
    playheadRef.current = clamped;
    setPlayheadTime(clamped);

    const now = performance.now();
    // During active scrubbing, throttle heavy video/audio seeks (~65ms) so playhead & canvas glide smoothly
    if (options?.scrub && now - lastHeavySeekTsRef.current < 65) return;
    lastHeavySeekTsRef.current = now;

    audioMixerRef.current?.resyncAfterSeek();
    syncVideoElementsToTimeline({
      project: projectRef.current,
      timeSec: clamped,
      isPlaying: isPlayingRef.current,
      mediaMap: mediaMapRef.current,
    });
  }, []);

  // Centralized timeline clock loop
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      audioMixerRef.current?.stopAll();
      syncVideoElementsToTimeline({
        project: projectRef.current,
        timeSec: playheadRef.current,
        isPlaying: false,
        mediaMap: mediaMapRef.current,
      });
      return;
    }

    lastFrameTsRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastFrameTsRef.current) / 1000));
      lastFrameTsRef.current = now;

      const proj = projectRef.current;
      const dur = getProjectDuration(proj);
      let nextTime = playheadRef.current + dt;

      if (dur > 0 && nextTime >= dur) {
        if (proj.loopPlayback) {
          nextTime = 0;
          audioMixerRef.current?.resyncAfterSeek();
        } else {
          nextTime = dur;
          playheadRef.current = nextTime;
          setPlayheadTime(nextTime);
          setIsPlaying(false);
          return;
        }
      }

      playheadRef.current = nextTime;
      setPlayheadTime(nextTime);

      syncVideoElementsToTimeline({
        project: proj,
        timeSec: nextTime,
        isPlaying: true,
        mediaMap: mediaMapRef.current,
      });
      audioMixerRef.current?.syncPlayback({
        isPlaying: true,
        timelineTimeSec: nextTime,
        tracks: proj.tracks,
        clips: proj.clips,
        masterVolume: masterVolumeRef.current,
        masterProcessing: proj.masterProcessing,
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying]);

  // Keep video preview synced when paused & project changes
  useEffect(() => {
    if (!isPlaying) {
      syncVideoElementsToTimeline({
        project,
        timeSec: playheadTime,
        isPlaying: false,
        mediaMap: mediaMapRef.current,
      });
    }
  }, [project, playheadTime, isPlaying, videoReadyVersion]);

  // Resizable panel splitters
  useEffect(() => {
    if (!resizing) return;
    const onMove = (e: PointerEvent) => {
      if (resizing === "left") {
        setLayout((prev) => ({
          ...prev,
          leftWidth: Math.max(220, Math.min(460, e.clientX)),
        }));
      } else if (resizing === "right") {
        setLayout((prev) => ({
          ...prev,
          rightWidth: Math.max(240, Math.min(460, window.innerWidth - e.clientX)),
        }));
      } else if (resizing === "timeline") {
        setLayout((prev) => ({
          ...prev,
          timelineHeight: Math.max(170, Math.min(Math.round(window.innerHeight * 0.6), window.innerHeight - e.clientY)),
        }));
      }
    };
    const onUp = () => setResizing(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [resizing]);

  // --- Media actions ---
  const handleImportFiles = useCallback(
    async (files: File[], folderId: string | null) => {
      let imported = 0;
      let unsupported = 0;
      let failed = 0;
      let storageLimited = false;
      for (const file of files) {
        try {
          const res = await createMediaAssetFromFile(file, folderId);
          if (!res) {
            unsupported += 1;
            continue;
          }
          if (res.asset.blobKey) {
            try {
              await saveEditorMediaBlob(res.asset.blobKey, res.file, res.file.name);
            } catch {
              storageLimited = true;
            }
          }
          await registerAssetMedia(res.asset, res.file);
          mutateProject((prev) => ({ ...prev, assets: [res.asset, ...prev.assets] }));
          imported += 1;
        } catch {
          failed += 1;
        }
      }
      if (imported > 0) {
        const extra = storageLimited
          ? " (dimuat ke sesi aktif; ruang penyimpanan browser terbatas)"
          : failed > 0
            ? ` (${failed} file gagal dibaca)`
            : "";
        notify(`${imported} media berhasil diimpor${extra}.`, storageLimited ? "warning" : "success");
      } else if (failed > 0) {
        notify(`${failed} file gagal dibaca dari penyimpanan perangkat.`, "error");
      } else if (unsupported > 0) {
        notify("Format file tidak didukung. Pilih Video, Audio, atau Gambar.", "warning");
      }
    },
    [mutateProject, notify, registerAssetMedia],
  );

  const canImportFromVisualizer = Boolean(
    visualizerFiles?.audioFile ||
      visualizerFiles?.bgImageFile ||
      visualizerFiles?.bgVideoFile ||
      visualizerFiles?.logoFile,
  );

  const handleImportFromVisualizer = useCallback(async () => {
    const candidates: File[] = [];
    if (visualizerFiles?.audioFile) candidates.push(visualizerFiles.audioFile);
    if (visualizerFiles?.bgVideoFile) candidates.push(visualizerFiles.bgVideoFile);
    if (visualizerFiles?.bgImageFile) candidates.push(visualizerFiles.bgImageFile);
    if (visualizerFiles?.logoFile) candidates.push(visualizerFiles.logoFile);
    if (candidates.length === 0) return;
    await handleImportFiles(candidates, null);
  }, [visualizerFiles, handleImportFiles]);

  const handleReplaceOrRelinkAsset = useCallback(
    async (assetId: string, file: File) => {
      const target = projectRef.current.assets.find((a) => a.id === assetId);
      if (!target) return;
      const res = await createMediaAssetFromFile(file, target.folderId, file.name);
      if (!res) {
        notify("File pengganti tidak valid.", "error");
        return;
      }
      const nextBlobKey = target.blobKey ?? `blob_${assetId}`;
      await saveEditorMediaBlob(nextBlobKey, file, file.name).catch(() => {});
      const updatedAsset: MediaAsset = {
        ...target,
        originalName: file.name,
        mimeType: res.asset.mimeType,
        sizeBytes: res.asset.sizeBytes,
        durationSec: res.asset.durationSec || target.durationSec,
        width: res.asset.width || target.width,
        height: res.asset.height || target.height,
        thumbnailUrl: res.asset.thumbnailUrl ?? target.thumbnailUrl,
        waveformPeaks: res.asset.waveformPeaks ?? target.waveformPeaks,
        blobKey: nextBlobKey,
        missing: false,
      };
      await registerAssetMedia(updatedAsset, file);
      mutateProject((prev) => ({
        ...prev,
        assets: prev.assets.map((a) => (a.id === assetId ? updatedAsset : a)),
      }));
      notify(`Media "${updatedAsset.name}" berhasil ditautkan ulang.`, "success");
    },
    [mutateProject, notify, registerAssetMedia],
  );

  const handleAddAssetToTimeline = useCallback(
    (asset: MediaAsset, targetTrackId?: string, atTimeSec?: number) => {
      const prev = projectRef.current;
      let tracks = prev.tracks;
      let track = targetTrackId
        ? tracks.find((t) => t.id === targetTrackId)
        : findPreferredTrackForKind(tracks, asset.kind);

      if (track && !isTrackCompatibleWithClip(track.type, asset.kind)) {
        track = findPreferredTrackForKind(tracks, asset.kind);
      }
      if (!track || track.locked) {
        const added = addTrack(tracks, asset.kind);
        tracks = added.tracks;
        track = added.track;
      }
      const startAt = atTimeSec ?? playheadRef.current;
      // Avoid stacking two clips on top of each other on the same lane when clicking + Timeline
      if (!targetTrackId && track) {
        const overlaps = (trkId: string) =>
          prev.clips.some(
            (c) => c.trackId === trkId && startAt >= c.startTime - 0.05 && startAt < c.startTime + c.duration,
          );
        if (overlaps(track.id)) {
          const freeTrack = tracks
            .slice()
            .sort((a, b) => {
              const aIsOverlay = a.type === "overlay" ? 1 : 0;
              const bIsOverlay = b.type === "overlay" ? 1 : 0;
              if (aIsOverlay !== bIsOverlay) return aIsOverlay - bIsOverlay;
              return b.order - a.order;
            })
            .find((t) => !t.locked && isTrackCompatibleWithClip(t.type, asset.kind) && !overlaps(t.id));
          if (freeTrack) {
            track = freeTrack;
          } else {
            const added = addTrack(tracks, asset.kind);
            tracks = added.tracks;
            track = added.track;
          }
        }
      }
      const clip = createClipFromAsset({
        asset,
        trackId: track.id,
        startTime: startAt,
        fps: prev.fps,
      });
      mutateProject((p) => ({
        ...p,
        tracks,
        clips: [...p.clips, clip],
      }));
      setSelectedClipIds(new Set([clip.id]));
    },
    [mutateProject],
  );

  const handleAddTextClip = useCallback(() => {
    const prev = projectRef.current;
    let tracks = prev.tracks;
    let track = findPreferredTrackForKind(tracks, "text");
    if (!track || track.locked) {
      const added = addTrack(tracks, "text");
      tracks = added.tracks;
      track = added.track;
    }
    const clip = createTextClip({
      trackId: track.id,
      startTime: playheadRef.current,
      fps: prev.fps,
      content: "Judul Baru",
    });
    mutateProject((p) => ({ ...p, tracks, clips: [...p.clips, clip] }));
    setSelectedClipIds(new Set([clip.id]));
  }, [mutateProject]);

  // --- Timeline & Clip actions ---
  const handleSplit = useCallback(() => {
    const prev = projectRef.current;
    const res = splitClipsAtTime(prev.clips, playheadRef.current, selectedClipIds, prev.fps);
    if (res.createdIds.length > 0) {
      mutateProject((p) => ({ ...p, clips: res.clips }));
      setSelectedClipIds(new Set(res.createdIds));
      notify(`Split berhasil (${res.createdIds.length} klip baru).`, "info");
    }
  }, [mutateProject, selectedClipIds, notify]);

  const handleDeleteSelected = useCallback(
    (ripple: boolean) => {
      if (selectedClipIds.size === 0) return;
      mutateProject((prev) => ({
        ...prev,
        clips: deleteClips(prev.clips, selectedClipIds, ripple, prev.fps),
      }));
      setSelectedClipIds(new Set());
    },
    [mutateProject, selectedClipIds],
  );

  const handleDuplicate = useCallback(() => {
    if (selectedClipIds.size === 0) return;
    const prev = projectRef.current;
    const res = duplicateClips(prev.clips, selectedClipIds, prev.fps);
    mutateProject((p) => ({ ...p, clips: res.clips }));
    setSelectedClipIds(new Set(res.createdIds));
  }, [mutateProject, selectedClipIds]);

  const handleCopy = useCallback(() => {
    const copied = projectRef.current.clips.filter((c) => selectedClipIds.has(c.id));
    if (copied.length > 0) {
      setClipboard(copied);
      notify(`${copied.length} klip disalin.`, "info");
    }
  }, [selectedClipIds, notify]);

  const handlePaste = useCallback(() => {
    if (clipboard.length === 0) return;
    const prev = projectRef.current;
    const res = pasteClipsAtTime(prev.clips, clipboard, playheadRef.current, prev.fps);
    mutateProject((p) => ({ ...p, clips: res.clips }));
    setSelectedClipIds(new Set(res.createdIds));
  }, [clipboard, mutateProject]);

  const handleAddMarker = useCallback(() => {
    mutateProject((prev) => ({
      ...prev,
      markers: [
        ...prev.markers,
        {
          id: generateEditorId("mkr"),
          timeSec: playheadRef.current,
          label: `M${prev.markers.length + 1}`,
          color: "#f59e0b",
        },
      ],
    }));
  }, [mutateProject]);

  // Scoped keyboard shortcuts for Video Editor
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIsPlaying(false);
        seekTo(
          stepFrame(
            playheadRef.current,
            e.shiftKey ? -10 : -1,
            projectRef.current.fps,
            Math.max(30, getProjectDuration(projectRef.current) + 10),
          ),
        );
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setIsPlaying(false);
        seekTo(
          stepFrame(
            playheadRef.current,
            e.shiftKey ? 10 : 1,
            projectRef.current.fps,
            Math.max(30, getProjectDuration(projectRef.current) + 10),
          ),
        );
      } else if (e.key === "Home") {
        e.preventDefault();
        seekTo(0);
      } else if (e.key === "End") {
        e.preventDefault();
        seekTo(getProjectDuration(projectRef.current));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        handleSplit();
      } else if (e.key.toLowerCase() === "s" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleSplit();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
        handleCopy();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") {
        handlePaste();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        handleDuplicate();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        handleDeleteSelected(e.shiftKey);
      } else if (e.key.toLowerCase() === "m") {
        handleAddMarker();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    seekTo,
    handleUndo,
    handleRedo,
    handleSplit,
    handleCopy,
    handlePaste,
    handleDuplicate,
    handleDeleteSelected,
    handleAddMarker,
  ]);

  // Project JSON Export/Import
  const handleExportJson = () => {
    const json = exportEditorProjectJson(project);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name.replace(/[^a-z0-9-_]+/gi, "_").toLowerCase() || "project"}.tyve.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Proyek Video Editor diekspor ke JSON.", "success");
  };

  const handleImportJsonFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseEditorProjectJson(text);
      if (!parsed) {
        notify("File proyek Video Editor tidak valid.", "error");
        return;
      }
      // Attempt to resolve any blobs already in IndexedDB
      const restored = await Promise.all(
        parsed.assets.map(async (asset) => {
          if (!asset.blobKey) return asset;
          const rec = await loadEditorMediaBlob(asset.blobKey).catch(() => null);
          if (rec?.blob) {
            void registerAssetMedia({ ...asset, missing: false }, rec.blob);
            return { ...asset, missing: false };
          }
          return { ...asset, missing: true };
        }),
      );
      pushHistorySnapshot();
      setProject({ ...parsed, assets: restored });
      setSelectedClipIds(new Set());
      setPlayheadTime(0);
      notify("Proyek dimuat. Media yang tidak ada bisa di-Relink.", "success");
    } catch {
      notify("Gagal membaca file proyek JSON.", "error");
    }
  };

  const selectedClip = useMemo(() => {
    if (selectedClipIds.size === 0) return null;
    const firstId = Array.from(selectedClipIds)[0];
    return project.clips.find((c) => c.id === firstId) ?? null;
  }, [project.clips, selectedClipIds]);

  const usedAssetIds = useMemo(() => {
    const s = new Set<string>();
    for (const c of project.clips) {
      if (c.assetId) s.add(c.assetId);
    }
    return s;
  }, [project.clips]);

  const hasSelectedVisualClip = Boolean(selectedClip && selectedClip.kind !== "audio");

  const handleAddTextTemplate = (template: TextTemplatePreset) => {
    const prev = projectRef.current;
    let tracks = prev.tracks;
    let track = findPreferredTrackForKind(tracks, "text");
    if (!track || track.locked) {
      const added = addTrack(tracks, "text");
      tracks = added.tracks;
      track = added.track;
    }
    const baseClip = createTextClip({
      trackId: track.id,
      startTime: playheadRef.current,
      fps: prev.fps,
      content: template.previewText,
      durationSec: template.durationSec,
    });
    const textStyle = {
      ...createDefaultTextStyle(template.previewText),
      ...template.style,
      templateCategory: template.category,
      karaokeWords: template.style.karaokeEnabled
        ? buildAutoKaraokeWords(template.previewText, template.durationSec)
        : [],
    };
    const clip: EditorClip = {
      ...baseClip,
      label: template.name,
      transform: {
        ...baseClip.transform,
        positionY: Math.round(prev.canvasHeight * template.positionYNorm),
      },
      textStyle,
    };
    mutateProject((p) => ({ ...p, tracks, clips: [...p.clips, clip] }));
    setSelectedClipIds(new Set([clip.id]));
    notify(`Template "${template.name}" ditambahkan.`, "info");
  };

  const handleApplyEffect = (type: EditorEffectType) => {
    if (!selectedClip || selectedClip.kind === "audio") return;
    const def = PHASE2_VIDEO_EFFECT_LIBRARY.find((d) => d.type === type);
    const fx = {
      id: generateEditorId("fx"),
      type,
      label: def?.label ?? type,
      enabled: true,
      intensity: def?.defaultIntensity ?? 0.6,
      param: def?.defaultParam,
      startOffsetSec: 0,
      durationSec: 0,
    };
    mutateProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) =>
        c.id === selectedClip.id ? { ...c, effects: [...c.effects, fx] } : c,
      ),
    }));
    notify(`Efek ${fx.label} ditambahkan.`, "info");
  };

  const handleApplyTransition = (
    target: "in" | "out",
    type: EditorTransitionType,
    direction: TransitionDirection,
    intensity: number,
  ) => {
    if (!selectedClip || selectedClip.kind === "audio") return;
    const def = PHASE2_TRANSITION_LIBRARY.find((d) => d.type === type);
    const field = target === "in" ? "transitionIn" : "transitionOut";
    mutateProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) =>
        c.id === selectedClip.id
          ? {
              ...c,
              [field]: {
                type,
                durationSec: def?.defaultDurationSec ?? 0.6,
                direction,
                intensity,
              },
            }
          : c,
      ),
    }));
    notify(`Transisi ${def?.label ?? type} diterapkan.`, "info");
  };

  const handlePreviewTransition = (
    target: "in" | "out",
    type: EditorTransitionType,
    direction: TransitionDirection,
    intensity: number,
  ) => {
    if (!selectedClip || selectedClip.kind === "audio") return;
    handleApplyTransition(target, type, direction, intensity);
    const def = PHASE2_TRANSITION_LIBRARY.find((d) => d.type === type);
    const dur = def?.defaultDurationSec ?? 0.6;
    const previewStart =
      target === "in"
        ? selectedClip.startTime
        : Math.max(selectedClip.startTime, selectedClip.startTime + selectedClip.duration - dur);
    seekTo(previewStart);
    setIsPlaying(true);
  };

  const handleSaveColorPreset = (preset: ColorGradePreset) => {
    mutateProject((prev) => ({
      ...prev,
      savedColorPresets: [...(prev.savedColorPresets ?? []), preset],
    }));
  };

  const importSingleFileAsAsset = useCallback(
    async (file: File): Promise<MediaAsset | null> => {
      try {
        const res = await createMediaAssetFromFile(file, null);
        if (!res) return null;
        if (res.asset.blobKey) {
          await saveEditorMediaBlob(res.asset.blobKey, res.file, res.file.name).catch(() => {});
        }
        await registerAssetMedia(res.asset, res.file);
        return res.asset;
      } catch {
        return null;
      }
    },
    [registerAssetMedia],
  );

  const handleApplyVideoTemplate = useCallback(
    (template: VideoTemplatePreset) => {
      const cfg = buildEngineConfigFromVideoPreset(template, 1, template.id);
      setIsPlaying(false);
      setApplyModalConfig(cfg);
    },
    [],
  );

  const handleConfirmApplyTemplate = useCallback(
    async (config: TemplateEngineConfig, options: TemplateApplyOptions) => {
      const current = projectRef.current;
      const result = applyTemplateConfigToProject(current, config, options);
      if (!result.validation.valid) {
        notify(result.validation.errors[0] ?? "Konfigurasi template tidak valid.", "error");
        return;
      }

      if (options.mode === "create_new") {
        // Persist existing project before switching to the new template project
        if (current.clips.length > 0 || current.assets.length > 0) {
          await saveEditorProjectToDb(current).catch(() => {});
        }
        for (const url of objectUrlsRef.current.values()) {
          URL.revokeObjectURL(url);
        }
        objectUrlsRef.current.clear();
        mediaMapRef.current.clear();
        audioMixerRef.current?.resyncAfterSeek();
        setHistoryPast([]);
        setHistoryFuture([]);
        await saveEditorProjectToDb(result.project).catch(() => {});
      } else {
        pushHistorySnapshot(current);
      }

      setIsPlaying(false);
      setPlayheadTime(0);
      playheadRef.current = 0;
      setProject(result.project);
      const firstText = result.project.clips.find((c) => c.kind === "text");
      const firstClip = firstText ?? result.project.clips[0];
      setSelectedClipIds(firstClip ? new Set([firstClip.id]) : new Set());
      setApplyModalConfig(null);
      if (isMobile) setLayout((l) => ({ ...l, leftCollapsed: true }));
      notify(
        options.mode === "create_new"
          ? `Proyek baru "${result.project.name}" dibuat dari template (${result.project.clips.length} klip).`
          : `Template "${config.name}" diterapkan ke proyek aktif (${result.project.clips.length} klip).`,
        "success",
      );
    },
    [pushHistorySnapshot, isMobile, notify],
  );

  // Consume template selected from the Template Library route once storage has hydrated.
  // Always open ApplyTemplateModal first so the active project is never silently overwritten.
  useEffect(() => {
    if (!hydrated || !pendingTemplate) return;
    const cfg = resolveTemplateConfigFromHandoff(pendingTemplate);
    setIsPlaying(false);
    setApplyModalConfig(cfg);
    onConsumePendingTemplate?.();
  }, [hydrated, pendingTemplate, onConsumePendingTemplate]);

  const unfilledRequiredSlotCount = useMemo(
    () =>
      project.clips.filter(
        (c) => c.templatePlaceholder?.required && !c.templatePlaceholder.filled,
      ).length,
    [project.clips],
  );
  const totalPlaceholderCount = useMemo(
    () => project.clips.filter((c) => Boolean(c.templatePlaceholder)).length,
    [project.clips],
  );

  const handleUploadAndReplacePlaceholder = useCallback(
    async (placeholderId: string, file: File) => {
      const asset = await importSingleFileAsAsset(file);
      if (!asset) {
        notify(`Format file "${file.name}" tidak didukung atau gagal dibaca.`, "error");
        return;
      }
      mutateProject((prev) => {
        const withAsset = { ...prev, assets: [asset, ...prev.assets] };
        return replacePlaceholderMedia(withAsset, placeholderId, asset);
      });
      notify(`Media "${asset.name}" dipasang ke slot template.`, "success");
    },
    [importSingleFileAsAsset, mutateProject, notify],
  );

  const handleUploadAndReplaceAllPlaceholders = useCallback(
    async (files: File[]) => {
      const created: MediaAsset[] = [];
      for (const f of files) {
        const asset = await importSingleFileAsAsset(f);
        if (asset) created.push(asset);
      }
      if (created.length === 0) {
        notify("Tidak ada file media valid yang dapat dimuat.", "warning");
        return;
      }
      let matched = 0;
      mutateProject((prev) => {
        const withAssets = { ...prev, assets: [...created, ...prev.assets] };
        const res = replaceAllPlaceholderMedia(withAssets, created);
        matched = res.matchedCount;
        return res.project;
      });
      notify(`${matched} slot media berhasil diganti dari ${created.length} file.`, "success");
    },
    [importSingleFileAsAsset, mutateProject, notify],
  );

  const handleConvertAspectRatio = useCallback(
    (aspect: EditorAspectRatio) => {
      const res = detectCanvasResolution(
        projectRef.current.canvasWidth,
        projectRef.current.canvasHeight,
      );
      mutateProject((p) => convertProjectAspectRatio(p, aspect, res));
      notify(`Rasio aspek dikonversi cerdas ke ${aspect}.`, "info");
    },
    [mutateProject, notify],
  );

  const handleAddParticlePreset = useCallback(
    (preset: ParticlePresetDef) => {
      const prev = projectRef.current;
      let tracks = prev.tracks;
      let overlayTrack = tracks.find((t) => t.type === "overlay" && !t.locked);
      if (!overlayTrack) {
        const added = addTrack(tracks, "overlay");
        tracks = added.tracks;
        overlayTrack = added.track;
      }
      const clip = createParticleClip({
        id: generateEditorId("clip"),
        trackId: overlayTrack.id,
        preset,
        startTime: playheadRef.current,
        durationSec: 8,
      });
      mutateProject((p) => ({ ...p, tracks, clips: [...p.clips, clip] }));
      setSelectedClipIds(new Set([clip.id]));
      if (isMobile) setLayout((l) => ({ ...l, leftCollapsed: true }));
      notify(`Partikel "${preset.label}" ditambahkan.`, "success");
    },
    [mutateProject, isMobile, notify],
  );

  const handleAddParticleTrack = useCallback(() => {
    const prev = projectRef.current;
    const added = addTrack(prev.tracks, "overlay");
    const defaultPreset = VIDEO_EDITOR_PARTICLE_PRESETS[0];
    const clip = createParticleClip({
      id: generateEditorId("clip"),
      trackId: added.track.id,
      preset: defaultPreset,
      startTime: playheadRef.current,
      durationSec: 8,
    });
    mutateProject((p) => ({ ...p, tracks: added.tracks, clips: [...p.clips, clip] }));
    setSelectedClipIds(new Set([clip.id]));
    setLeftTab("particles");
    if (isMobile) setLayout((l) => ({ ...l, leftCollapsed: false, rightCollapsed: true }));
    notify("Track Partikel ditambahkan — pilih dari 40 jenis partikel.", "success");
  }, [mutateProject, isMobile, notify]);

  const handleCanvasTransformChange = useCallback(
    (clipId: string, patch: Partial<ClipTransform>) => {
      mutateProject(
        (p) => ({
          ...p,
          clips: p.clips.map((c) =>
            c.id === clipId ? { ...c, transform: { ...c.transform, ...patch } } : c,
          ),
        }),
        false,
      );
    },
    [mutateProject],
  );

  // Ensure imageStyle exists when adding assets to timeline for smooth Phase 2 editing
  const ensureImageStyle = (c: EditorClip): EditorClip =>
    c.kind !== "audio" && c.kind !== "text" && !c.imageStyle
      ? { ...c, imageStyle: createDefaultImageStyle() }
      : c;
  void ensureImageStyle;

  return (
    <div
      className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100"
      data-testid="video-editor-workspace"
    >
      <input
        ref={importProjectInputRef}
        type="file"
        accept=".json,.tyve.json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportJsonFile(f);
          e.target.value = "";
        }}
      />

      {/* TOP TOOLBAR */}
      <header className="relative z-40 flex shrink-0 flex-wrap items-center justify-between gap-x-1.5 gap-y-1 border-b border-zinc-800 bg-zinc-900 px-2 py-1.5 md:h-12 md:flex-nowrap md:gap-2 md:overflow-x-auto md:px-3 md:py-0 md:[scrollbar-width:none]">
        {/* Left: Mode Navigation & Project Name */}
        <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => onNavigate("dashboard")}
            title="Kembali ke Dashboard"
            data-testid="ve-nav-dashboard"
            className="flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 hover:text-white"
          >
            <Home className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Dashboard</span>
          </button>

          {/* Mode Switcher: Visualizer Mode ↔ Video Editor Mode */}
          <div className="flex rounded-md border border-zinc-700 bg-zinc-950 p-0.5">
            <button
              type="button"
              onClick={() => onNavigate("visualizer")}
              data-testid="ve-switch-visualizer"
              className="flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
            >
              <Waves className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Visualizer</span>
            </button>
            <button
              type="button"
              data-testid="ve-switch-editor-active"
              className="flex items-center gap-1 rounded bg-sky-600 px-2 py-1 text-[11px] font-semibold text-white"
            >
              <Clapperboard className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Video Editor</span>
            </button>
          </div>

          <div className="mx-1 hidden h-5 w-px bg-zinc-800 lg:block" />

          {editingTitle ? (
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (titleDraft.trim()) {
                    mutateProject((p) => ({ ...p, name: titleDraft.trim() }));
                  }
                  setEditingTitle(false);
                }
                if (e.key === "Escape") setEditingTitle(false);
              }}
              onBlur={() => {
                if (titleDraft.trim()) {
                  mutateProject((p) => ({ ...p, name: titleDraft.trim() }));
                }
                setEditingTitle(false);
              }}
              autoFocus
              className="w-40 rounded border border-sky-500 bg-zinc-950 px-2 py-0.5 text-xs font-semibold text-white outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setTitleDraft(project.name);
                setEditingTitle(true);
              }}
              title="Klik untuk ganti nama proyek"
              className="hidden max-w-[200px] truncate rounded px-1.5 py-0.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 md:inline-block"
            >
              {project.name}
            </button>
          )}
        </div>

        {/* Center/Right: Undo/Redo, Format, Save/Load, Panel Toggles */}
        <div className="flex flex-wrap items-center gap-1 md:flex-nowrap md:gap-1.5">
          <button
            type="button"
            disabled={historyPast.length === 0}
            onClick={handleUndo}
            title="Undo (Ctrl+Z)"
            data-testid="ve-undo-btn"
            className="rounded border border-zinc-800 bg-zinc-950 p-1 text-zinc-300 hover:text-white disabled:opacity-35 md:p-1.5"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={historyFuture.length === 0}
            onClick={handleRedo}
            title="Redo (Ctrl+Y)"
            data-testid="ve-redo-btn"
            className="rounded border border-zinc-800 bg-zinc-950 p-1 text-zinc-300 hover:text-white disabled:opacity-35 md:p-1.5"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          <select
            value={project.aspectRatio}
            onChange={(e) => {
              const aspect = e.target.value as EditorAspectRatio;
              handleConvertAspectRatio(aspect);
            }}
            data-testid="ve-aspect-select"
            className="shrink-0 rounded border border-zinc-700 bg-zinc-950 px-1.5 py-1 text-[11px] font-medium text-zinc-200 outline-none"
          >
            <option value="16:9">16:9</option>
            <option value="9:16">9:16</option>
            <option value="1:1">1:1</option>
            <option value="4:5">4:5</option>
            <option value="21:9">21:9</option>
            <option value="custom">Custom</option>
          </select>

          <select
            value={detectCanvasResolution(project.canvasWidth, project.canvasHeight)}
            onChange={(e) => {
              const res = e.target.value as EditorCanvasResolution;
              const aspect = project.aspectRatio === "custom" ? "16:9" : project.aspectRatio;
              const size = getCanvasSizeForAspect(aspect, res);
              mutateProject((p) => ({
                ...p,
                aspectRatio: aspect,
                canvasWidth: size.width,
                canvasHeight: size.height,
              }));
              notify(`Resolusi proyek diubah ke ${res.toUpperCase()} (${size.width}×${size.height})`, "info");
            }}
            data-testid="ve-resolution-select"
            title="Resolusi Video (720p / 1080p / 2K / 4K)"
            className="shrink-0 rounded border border-amber-500/45 bg-zinc-950 px-1.5 py-1 text-[11px] font-semibold text-amber-300 outline-none"
          >
            <option value="720p">720p</option>
            <option value="1080p">1080p</option>
            <option value="2k">2K</option>
            <option value="4k">4K</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setMixerOpen((v) => !v);
              if (canvasOpen) setCanvasOpen(false);
            }}
            data-testid="ve-toggle-mixer-btn"
            title="Audio Mixer & DSP Console"
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold transition ${
              mixerOpen
                ? "border-emerald-500 bg-emerald-600/25 text-emerald-300"
                : "border-zinc-700 bg-zinc-950 text-zinc-300 hover:text-white"
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Mixer</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCanvasOpen((v) => !v);
              if (mixerOpen) setMixerOpen(false);
            }}
            data-testid="ve-toggle-canvas-btn"
            title="Background & Canvas"
            className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold transition ${
              canvasOpen
                ? "border-violet-500 bg-violet-600/25 text-violet-300"
                : "border-zinc-700 bg-zinc-950 text-zinc-300 hover:text-white"
            }`}
          >
            <Frame className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Canvas</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPlaceholdersOpen((v) => !v);
              if (mixerOpen) setMixerOpen(false);
              if (canvasOpen) setCanvasOpen(false);
            }}
            data-testid="ve-open-placeholders-btn"
            title="Slot Media & Teks Template Dinamis"
            className={`relative flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold transition ${
              placeholdersOpen
                ? "border-sky-500 bg-sky-600/25 text-sky-300"
                : "border-zinc-700 bg-zinc-950 text-zinc-300 hover:text-white"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Slot</span>
            {(unfilledRequiredSlotCount > 0 || totalPlaceholderCount > 0) && (
              <span
                className={`rounded px-1 text-[9px] font-bold ${
                  unfilledRequiredSlotCount > 0
                    ? "bg-amber-500 text-zinc-950"
                    : "bg-zinc-800 text-zinc-300"
                }`}
              >
                {unfilledRequiredSlotCount > 0 ? unfilledRequiredSlotCount : totalPlaceholderCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setCreateTemplateOpen(true);
            }}
            data-testid="ve-create-template-btn"
            title="Simpan Proyek sebagai Template Pribadi"
            className="flex items-center gap-1 rounded border border-amber-500/45 bg-zinc-950 px-2 py-1 text-[11px] font-semibold text-amber-400 transition hover:bg-zinc-800"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Template</span>
          </button>

          <button
            type="button"
            onClick={() => setProjectMgrOpen(true)}
            data-testid="ve-open-projects-btn"
            title="Manajemen Proyek, Versi & Backup"
            className="flex items-center gap-1 rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] font-semibold text-zinc-200 transition hover:bg-zinc-800 hover:text-white"
          >
            <FolderOpen className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden lg:inline">Proyek</span>
          </button>

          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            data-testid="ve-open-guide-btn"
            title="Panduan Lengkap Penggunaan Video Editor"
            className="flex items-center gap-1 rounded border border-sky-500/45 bg-sky-950/40 px-2 py-1 text-[11px] font-semibold text-sky-300 transition hover:bg-sky-900/60 hover:text-white"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Panduan</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setExportOpen(true);
            }}
            data-testid="ve-open-export-btn"
            title="Export Video, Audio, Frame & Paket 3 Format"
            className="flex items-center gap-1 rounded bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-sky-500"
          >
            <Film className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>

          <select
            value={project.fps}
            onChange={(e) =>
              mutateProject((p) => ({ ...p, fps: Number(e.target.value) || 30 }))
            }
            data-testid="ve-fps-select"
            className="rounded border border-zinc-700 bg-zinc-950 px-1.5 py-1 text-[11px] font-medium text-zinc-200 outline-none"
          >
            <option value={24}>24 fps</option>
            <option value={30}>30 fps</option>
            <option value={60}>60 fps</option>
          </select>

          <button
            type="button"
            onClick={() => importProjectInputRef.current?.click()}
            title="Impor Proyek JSON"
            className="hidden rounded border border-zinc-700 bg-zinc-950 p-1.5 text-zinc-300 hover:text-white sm:inline-flex"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            title="Ekspor Proyek JSON"
            data-testid="ve-export-json-btn"
            className="hidden rounded border border-zinc-700 bg-zinc-950 p-1.5 text-zinc-300 hover:text-white sm:inline-flex"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          {confirmNewOpen ? (
            <div className="flex items-center gap-1 rounded border border-amber-500/50 bg-amber-950/50 px-1.5 py-0.5 text-[10px]">
              <span className="text-amber-200">Reset?</span>
              <button
                type="button"
                onClick={() => {
                  pushHistorySnapshot();
                  setIsPlaying(false);
                  setPlayheadTime(0);
                  setSelectedClipIds(new Set());
                  setProject(createDefaultVideoEditorProject("Proyek Baru"));
                  setConfirmNewOpen(false);
                  notify("Proyek baru dibuat.", "info");
                }}
                className="rounded bg-amber-600 px-1.5 py-0.5 font-semibold text-white"
              >
                Ya
              </button>
              <button
                type="button"
                onClick={() => setConfirmNewOpen(false)}
                className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-200"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmNewOpen(true)}
              title="Proyek Baru"
              className="hidden rounded border border-zinc-700 bg-zinc-950 p-1.5 text-zinc-300 hover:text-white md:inline-flex"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
            </button>
          )}

          <div className="mx-0.5 hidden h-5 w-px bg-zinc-800 sm:block" />

          {/* Collapsible Panel Toggles */}
          <button
            type="button"
            onClick={() =>
              setLayout((l) => ({
                ...l,
                leftCollapsed: !l.leftCollapsed,
                rightCollapsed: isMobile && l.leftCollapsed ? true : l.rightCollapsed,
              }))
            }
            title="Toggle Media Panel"
            data-testid="ve-toggle-left-panel"
            className={`rounded p-1.5 hover:bg-zinc-800 hover:text-white ${
              !layout.leftCollapsed && isMobile ? "bg-sky-600/25 text-sky-300" : "text-zinc-400"
            }`}
          >
            {layout.leftCollapsed ? (
              <PanelLeftOpen className="h-3.5 w-3.5" />
            ) : (
              <PanelLeftClose className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setLayout((l) => ({ ...l, timelineCollapsed: !l.timelineCollapsed }))}
            title="Toggle Timeline Panel"
            data-testid="ve-toggle-timeline-panel"
            className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            {layout.timelineCollapsed ? (
              <PanelBottomOpen className="h-3.5 w-3.5" />
            ) : (
              <PanelBottomClose className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() =>
              setLayout((l) => ({
                ...l,
                rightCollapsed: !l.rightCollapsed,
                leftCollapsed: isMobile && l.rightCollapsed ? true : l.leftCollapsed,
              }))
            }
            title="Toggle Inspector Panel"
            data-testid="ve-toggle-right-panel"
            className={`rounded p-1.5 hover:bg-zinc-800 hover:text-white ${
              !layout.rightCollapsed && isMobile ? "bg-sky-600/25 text-sky-300" : "text-zinc-400"
            }`}
          >
            {layout.rightCollapsed ? (
              <PanelRightOpen className="h-3.5 w-3.5" />
            ) : (
              <PanelRightClose className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </header>

      {/* MIDDLE WORKSPACE: Left Sidebar | Preview Monitor | Right Inspector */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {!layout.leftCollapsed && (
          <>
            {isMobile && (
              <div
                onClick={() => setLayout((l) => ({ ...l, leftCollapsed: true }))}
                className="absolute inset-0 z-30 bg-black/60 backdrop-blur-[1px]"
                data-testid="ve-mobile-left-backdrop"
              />
            )}
            <div
              className={
                isMobile
                  ? "absolute inset-y-0 left-0 z-40 flex w-[86vw] max-w-xs flex-col overflow-hidden border-r border-zinc-700 bg-zinc-950 shadow-2xl"
                  : "shrink-0 overflow-hidden border-r border-zinc-800"
              }
              style={isMobile ? undefined : { width: layout.leftWidth }}
            >
              {isMobile && (
                <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold">
                  <span>Media & Efek</span>
                  <button
                    type="button"
                    onClick={() => setLayout((l) => ({ ...l, leftCollapsed: true }))}
                    className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              <MediaLibraryPanel
                activeTab={leftTab}
                onTabChange={setLeftTab}
                assets={project.assets}
                folders={project.folders}
                assetObjectUrls={objectUrlsRef.current}
                usedAssetIds={usedAssetIds}
                hasSelectedVisualClip={hasSelectedVisualClip}
                canImportFromVisualizer={canImportFromVisualizer}
                onImportFiles={(files, fId) => void handleImportFiles(files, fId)}
                onImportFromVisualizer={() => void handleImportFromVisualizer()}
                onAddAssetToTimeline={(asset) => handleAddAssetToTimeline(asset)}
                onAddTextTemplate={handleAddTextTemplate}
                onApplyVideoTemplate={handleApplyVideoTemplate}
                onAddParticlePreset={handleAddParticlePreset}
                onRenameAsset={(assetId, name) =>
                  mutateProject((p) => ({
                    ...p,
                    assets: p.assets.map((a) => (a.id === assetId ? { ...a, name } : a)),
                  }))
                }
                onDuplicateAsset={(assetId) => {
                  const orig = projectRef.current.assets.find((a) => a.id === assetId);
                  if (!orig) return;
                  const copy: MediaAsset = {
                    ...orig,
                    id: generateEditorId("asset"),
                    name: `${orig.name} (Salinan)`,
                    createdAt: Date.now(),
                  };
                  mutateProject((p) => ({ ...p, assets: [copy, ...p.assets] }));
                  // Copy blob reference to active media map
                  const existingEntry = mediaMapRef.current.get(assetId);
                  if (existingEntry) mediaMapRef.current.set(copy.id, existingEntry);
                  const existingUrl = objectUrlsRef.current.get(assetId);
                  if (existingUrl) objectUrlsRef.current.set(copy.id, existingUrl);
                }}
                onDeleteAsset={(assetId) => {
                  const target = projectRef.current.assets.find((a) => a.id === assetId);
                  const stillShared = projectRef.current.assets.some(
                    (a) => a.id !== assetId && a.blobKey === target?.blobKey,
                  );
                  if (target?.blobKey && !stillShared) {
                    void deleteEditorMediaBlob(target.blobKey).catch(() => {});
                  }
                  const url = objectUrlsRef.current.get(assetId);
                  if (url && !stillShared) URL.revokeObjectURL(url);
                  objectUrlsRef.current.delete(assetId);
                  mediaMapRef.current.delete(assetId);
                  audioMixerRef.current?.removeAsset(assetId);
                  mutateProject((p) => ({
                    ...p,
                    assets: p.assets.filter((a) => a.id !== assetId),
                    clips: p.clips.filter((c) => c.assetId !== assetId),
                  }));
                  setMediaVersion((v) => v + 1);
                }}
                onReplaceOrRelinkAsset={(assetId, file) =>
                  void handleReplaceOrRelinkAsset(assetId, file)
                }
                onMoveAssetToFolder={(assetId, fId) =>
                  mutateProject((p) => ({
                    ...p,
                    assets: p.assets.map((a) =>
                      a.id === assetId ? { ...a, folderId: fId } : a,
                    ),
                  }))
                }
                onCreateFolder={(name) =>
                  mutateProject((p) => ({
                    ...p,
                    folders: [
                      ...p.folders,
                      { id: generateEditorId("fld"), name, createdAt: Date.now() },
                    ],
                  }))
                }
                onDeleteFolder={(fId) =>
                  mutateProject((p) => ({
                    ...p,
                    folders: p.folders.filter((f) => f.id !== fId),
                    assets: p.assets.map((a) =>
                      a.folderId === fId ? { ...a, folderId: null } : a,
                    ),
                  }))
                }
                onApplyEffect={handleApplyEffect}
                onApplyTransition={handleApplyTransition}
                onPreviewTransition={handlePreviewTransition}
              />
            </div>

            {/* Left Splitter (desktop only) */}
            {!isMobile && (
              <div
                onPointerDown={() => setResizing("left")}
                title="Ubah lebar panel kiri"
                className="w-1 shrink-0 cursor-col-resize bg-zinc-900 transition hover:bg-sky-500/70"
              />
            )}
          </>
        )}

        {/* Center Preview Monitor */}
        <PreviewMonitor
          project={project}
          playheadTime={playheadTime}
          totalDuration={totalDuration}
          isPlaying={isPlaying}
          masterVolume={masterVolume}
          selectedClipIds={selectedClipIds}
          mediaMapRef={mediaMapRef}
          mediaVersion={mediaVersion}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onStop={() => {
            setIsPlaying(false);
            seekTo(0);
          }}
          onStepFrame={(delta) => {
            setIsPlaying(false);
            seekTo(
              stepFrame(
                playheadRef.current,
                delta,
                project.fps,
                Math.max(30, totalDuration + 10),
              ),
            );
          }}
          onToggleLoop={() =>
            mutateProject((p) => ({ ...p, loopPlayback: !p.loopPlayback }), false)
          }
          onMasterVolumeChange={setMasterVolume}
          onAddMarker={handleAddMarker}
          onSelectClip={(clipId) =>
            setSelectedClipIds((prev) => {
              if (!clipId) return prev.size === 0 ? prev : new Set();
              if (prev.size === 1 && prev.has(clipId)) return prev;
              return new Set([clipId]);
            })
          }
          onTransformClip={handleCanvasTransformChange}
          onCommitHistory={() => pushHistorySnapshot()}
        />

        {!layout.rightCollapsed && (
          <>
            {isMobile ? (
              <div
                onClick={() => setLayout((l) => ({ ...l, rightCollapsed: true }))}
                className="absolute inset-0 z-30 bg-black/60 backdrop-blur-[1px]"
                data-testid="ve-mobile-right-backdrop"
              />
            ) : (
              <div
                onPointerDown={() => setResizing("right")}
                title="Ubah lebar panel kanan"
                className="w-1 shrink-0 cursor-col-resize bg-zinc-900 transition hover:bg-sky-500/70"
              />
            )}

            <div
              className={
                isMobile
                  ? "absolute inset-y-0 right-0 z-40 flex w-[86vw] max-w-xs flex-col overflow-hidden border-l border-zinc-700 bg-zinc-950 shadow-2xl"
                  : "shrink-0 overflow-hidden border-l border-zinc-800"
              }
              style={isMobile ? undefined : { width: layout.rightWidth }}
            >
              {isMobile && (
                <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold">
                  <span>Inspector</span>
                  <button
                    type="button"
                    onClick={() => setLayout((l) => ({ ...l, rightCollapsed: true }))}
                    className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              <InspectorPanel
                project={project}
                selectedClip={selectedClip}
                playheadTime={playheadTime}
                keyframeClipboard={keyframeClipboard}
                onCopyKeyframes={(kfs) => {
                  setKeyframeClipboard(kfs);
                  notify(`${kfs.length} keyframe disalin.`, "info");
                }}
                onUpdateClip={(clipId, updater) =>
                  mutateProject((p) => ({
                    ...p,
                    clips: p.clips.map((c) => (c.id === clipId ? updater(c) : c)),
                  }))
                }
                onUpdateProject={(updater) => mutateProject(updater)}
                onSaveColorPreset={handleSaveColorPreset}
                onDuplicateClip={handleDuplicate}
                onDeleteClip={() => handleDeleteSelected(false)}
                onNotify={(m) => notify(m, "info")}
              />
            </div>
          </>
        )}
      </div>

      {/* BOTTOM MULTI-TRACK TIMELINE */}
      {!layout.timelineCollapsed && (
        <>
          <div
            onPointerDown={() => setResizing("timeline")}
            title="Ubah tinggi timeline"
            className="h-1 shrink-0 cursor-row-resize bg-zinc-900 transition hover:bg-sky-500/70"
          />
          <div
            data-testid="ve-timeline-container"
            className="shrink-0 overflow-hidden"
            style={{
              height: isMobile ? "clamp(195px, 39dvh, 270px)" : layout.timelineHeight,
            }}
          >
            <TimelinePanel
              project={project}
              playheadTime={playheadTime}
              totalDuration={totalDuration}
              pixelsPerSec={pixelsPerSec}
              selectedClipIds={selectedClipIds}
              toolMode={toolMode}
              hasClipboard={clipboard.length > 0}
              onToolModeChange={setToolMode}
              onZoomChange={setPixelsPerSec}
              onSeek={seekTo}
              onSelectClips={setSelectedClipIds}
              onSplit={handleSplit}
              onDelete={handleDeleteSelected}
              onDuplicate={handleDuplicate}
              onCopy={handleCopy}
              onPaste={handlePaste}
              onGroup={() =>
                mutateProject((p) => ({ ...p, clips: groupClips(p.clips, selectedClipIds) }))
              }
              onUngroup={() =>
                mutateProject((p) => ({ ...p, clips: ungroupClips(p.clips, selectedClipIds) }))
              }
              onLink={() =>
                mutateProject((p) => ({ ...p, clips: linkClips(p.clips, selectedClipIds) }))
              }
              onUnlink={() =>
                mutateProject((p) => ({ ...p, clips: unlinkClips(p.clips, selectedClipIds) }))
              }
              onAddTextClip={handleAddTextClip}
              onAddMarker={handleAddMarker}
              onDeleteMarker={(id) =>
                mutateProject((p) => ({
                  ...p,
                  markers: p.markers.filter((m) => m.id !== id),
                }))
              }
              onToggleSnap={() =>
                mutateProject((p) => ({ ...p, snapEnabled: !p.snapEnabled }), false)
              }
              onToggleRippleEdit={() =>
                mutateProject((p) => ({ ...p, rippleEditEnabled: !p.rippleEditEnabled }), false)
              }
              onAddTrack={(type: EditorTrackType) =>
                mutateProject((p) => {
                  const res = addTrack(p.tracks, type);
                  return { ...p, tracks: res.tracks };
                })
              }
              onAddParticleTrack={handleAddParticleTrack}
              onDeleteTrack={(trackId) =>
                mutateProject((p) => {
                  if (p.tracks.length <= 1) return p;
                  const res = deleteTrack(p.tracks, p.clips, trackId);
                  return { ...p, tracks: res.tracks, clips: res.clips };
                })
              }
              onRenameTrack={(trackId, name) =>
                mutateProject((p) => ({
                  ...p,
                  tracks: p.tracks.map((t) => (t.id === trackId ? { ...t, name } : t)),
                }))
              }
              onReorderTrack={(trackId, dir) =>
                mutateProject((p) => ({ ...p, tracks: reorderTrack(p.tracks, trackId, dir) }))
              }
              onMoveTrackToIndex={(trackId, toIndex) =>
                mutateProject(
                  (p) => ({ ...p, tracks: moveTrackToIndex(p.tracks, trackId, toIndex) }),
                  false,
                )
              }
              onToggleTrackFlag={(trackId, flag) =>
                mutateProject((p) => ({
                  ...p,
                  tracks: p.tracks.map((t) =>
                    t.id === trackId ? { ...t, [flag]: !t[flag] } : t,
                  ),
                }))
              }
              onDropAssetOnTrack={(assetId, trackId, timeSec) => {
                const asset = projectRef.current.assets.find((a) => a.id === assetId);
                if (asset) handleAddAssetToTimeline(asset, trackId, timeSec);
              }}
              onMoveClip={(clipId, newTrackId, newStartTime) =>
                mutateProject(
                  (p) => ({
                    ...p,
                    clips: p.clips.map((c) =>
                      c.id === clipId
                        ? { ...c, trackId: newTrackId, startTime: Math.max(0, newStartTime) }
                        : c,
                    ),
                  }),
                  false,
                )
              }
              onTrimClip={(clipId, edge, newTimeSec) =>
                mutateProject(
                  (p) => ({
                    ...p,
                    clips: trimClip(
                      p.clips,
                      clipId,
                      edge,
                      newTimeSec,
                      p.fps,
                      p.rippleEditEnabled,
                    ),
                  }),
                  false,
                )
              }
              onSlipClip={(clipId, deltaSec) =>
                mutateProject((p) => ({ ...p, clips: slipClip(p.clips, clipId, deltaSec) }), false)
              }
              onSlideClip={(clipId, deltaSec) =>
                mutateProject(
                  (p) => ({ ...p, clips: slideClip(p.clips, clipId, deltaSec, p.fps) }),
                  false,
                )
              }
              onMoveKeyframe={(clipId, keyframeId, nextLocalTimeSec) =>
                mutateProject(
                  (p) => ({
                    ...p,
                    clips: p.clips.map((c) =>
                      c.id === clipId
                        ? {
                            ...c,
                            keyframes: moveKeyframe(c.keyframes, keyframeId, nextLocalTimeSec, c.duration),
                          }
                        : c,
                    ),
                  }),
                  false,
                )
              }
              onCommitHistory={() => pushHistorySnapshot()}
            />
          </div>
        </>
      )}

      {/* PHASE 3 — AUDIO MIXER & DSP DRAWER */}
      {mixerOpen && (
        <AudioMixerPanel
          tracks={project.tracks}
          masterVolume={masterVolume}
          masterProcessing={project.masterProcessing ?? createDefaultTrackAudioProcessing()}
          meters={meterReadings}
          onClose={() => setMixerOpen(false)}
          onUpdateTrack={(trackId, updater) =>
            mutateProject((p) => ({
              ...p,
              tracks: p.tracks.map((t) => (t.id === trackId ? updater(t) : t)),
            }))
          }
          onMasterVolumeChange={(v) => {
            setMasterVolume(v);
            mutateProject((p) => ({ ...p, masterVolume: v }), false);
          }}
          onMasterProcessingChange={(proc) =>
            mutateProject((p) => ({ ...p, masterProcessing: proc }), false)
          }
        />
      )}

      {/* PHASE 3 — BACKGROUND & CANVAS PANEL */}
      {canvasOpen && (
        <CanvasBackgroundPanel
          project={project}
          assets={project.assets}
          onClose={() => setCanvasOpen(false)}
          onUpdateProject={(updater) => mutateProject(updater)}
        />
      )}

      {/* PHASE 4 — EXPORT & RENDERING MODAL */}
      {exportOpen && (
        <ExportModal
          project={project}
          playheadTime={playheadTime}
          mediaMapRef={mediaMapRef}
          onClose={() => setExportOpen(false)}
          onUpdateProject={(updater) => mutateProject(updater)}
          onNotify={notify}
        />
      )}

      {/* PHASE 4 — PROJECT MANAGEMENT MODAL */}
      {projectMgrOpen && (
        <ProjectManagerModal
          project={project}
          onClose={() => setProjectMgrOpen(false)}
          onLoadProject={(next) => void handleLoadProject(next)}
          onUpdateProject={(updater) => mutateProject(updater)}
          onImportJsonClick={() => importProjectInputRef.current?.click()}
          onNotify={notify}
        />
      )}

      {/* COMPLETE VIDEO EDITOR USER GUIDE MODAL */}
      {guideOpen && <VideoEditorGuideModal onClose={() => setGuideOpen(false)} />}

      {/* TEMPLATE ENGINE — APPLY TEMPLATE WORKFLOW MODAL */}
      {applyModalConfig && (
        <ApplyTemplateModal
          config={applyModalConfig}
          currentProject={project}
          onConfirm={(cfg, opts) => void handleConfirmApplyTemplate(cfg, opts)}
          onCancel={() => setApplyModalConfig(null)}
        />
      )}

      {/* TEMPLATE ENGINE — DYNAMIC PLACEHOLDERS DRAWER */}
      {placeholdersOpen && (
        <TemplatePlaceholdersDrawer
          project={project}
          onClose={() => setPlaceholdersOpen(false)}
          onSelectClip={(clipId) => {
            setSelectedClipIds(new Set([clipId]));
            const target = projectRef.current.clips.find((c) => c.id === clipId);
            if (target) seekTo(target.startTime);
          }}
          onUploadAndReplace={handleUploadAndReplacePlaceholder}
          onUploadAndReplaceAll={handleUploadAndReplaceAllPlaceholders}
          onReplaceWithAsset={(placeholderId, asset) => {
            mutateProject((p) => replacePlaceholderMedia(p, placeholderId, asset));
            notify(`Slot diganti dengan "${asset.name}".`, "success");
          }}
          onRemoveMedia={(placeholderId) => {
            mutateProject((p) => removePlaceholderMedia(p, placeholderId));
            notify("Media slot dikosongkan (animasi & efek tetap tersimpan).", "info");
          }}
          onAddSlot={(role: TemplatePlaceholderRole) => {
            mutateProject((p) => addPlaceholderSlot(p, role));
            notify("Slot placeholder baru ditambahkan ke timeline.", "success");
          }}
          onReorderSlots={(orderedIds) => {
            mutateProject((p) => reorderMediaPlaceholders(p, orderedIds));
          }}
          onUpdateText={(placeholderId, content) => {
            mutateProject((p) => updateTextPlaceholderValue(p, placeholderId, content), false);
          }}
          onUpdateTransform={(placeholderId, patch) => {
            mutateProject((p) => updatePlaceholderTransform(p, placeholderId, patch), false);
          }}
          onConvertAspectRatio={(aspect: TemplateAspectRatio) => handleConvertAspectRatio(aspect)}
        />
      )}

      {/* FASE 3 — TEMPLATE CREATOR WIZARD */}
      {createTemplateOpen && (
        <CreateTemplateWizardModal
          activeProject={project}
          getPreviewCanvas={() =>
            document.querySelector<HTMLCanvasElement>('[data-testid="video-editor-workspace"] canvas')
          }
          onClose={() => setCreateTemplateOpen(false)}
          onSaved={() => setCreateTemplateOpen(false)}
          onNotify={notify}
        />
      )}
    </div>
  );
};
