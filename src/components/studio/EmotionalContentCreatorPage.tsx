import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Film,
  FolderOpen,
  Heart,
  Layers,
  Loader2,
  Music2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { drawEmotionalFrame, type DrawableMedia } from "../../canvas/renderEmotional";
import { FONT_OPTIONS } from "../../constants/presets";
import type {
  AiHandoffPayload,
  CachedEmotionalRender,
  ColorPresetId,
  EmotionalFxSettings,
  EmotionalMediaRef,
  EmotionalMode,
  EmotionalProjectState,
  EmotionalScene,
  SceneTransitionType,
  TextAnimationType,
} from "../../types/phase2";
import type { AspectRatio, ExportResolution, FontOption, LyricLine } from "../../types/studio";
import { resolveEmotionalFx } from "../../utils/emotionalCatalog";
import {
  COLOR_PRESET_META,
  EMOTIONAL_BG_LIBRARY,
  TEXT_ANIMATION_OPTIONS,
  TRANSITION_OPTIONS,
  computeEmotionalFadeGain,
  computeEmotionalRenderSignature,
  computeSceneTimeline,
  createDefaultEmotionalProject,
  createSceneId,
  extractProjectSubtitleLines,
  getEmotionalProjectDuration,
  resolveEmotionalAudioWindow,
  syncProjectSubtitlesToScenes,
} from "../../utils/emotionalEngine";
import {
  exportEmotionalVideo,
  getEmotionalExportCapabilities,
  triggerFileDownload,
  type EmotionalExportMode,
  type EmotionalExportProgress,
} from "../../utils/emotionalExport";
import { formatTime } from "../../utils/lrc";
import {
  deleteEmotionalProject,
  listEmotionalProjects,
  loadActiveEmotionalState,
  loadPhase2MediaBlob,
  saveActiveEmotionalState,
  saveEmotionalProject,
  savePhase2MediaBlob,
} from "../../utils/phase2Storage";
import type { StudioRouteId } from "../../utils/studioRoutes";
import { AudioTrimPreview } from "./emotional/AudioTrimPreview";
import { EmotionalExportModal } from "./emotional/EmotionalExportModal";
import { EmotionalFxPanel } from "./emotional/EmotionalFxPanel";
import { MediaPickerControl } from "./emotional/MediaPickerControl";

interface EmotionalContentCreatorPageProps {
  songTitle: string;
  artistName: string;
  projectAudioFile: File | null;
  projectAudioName: string | null;
  projectAudioDurationSec: number;
  projectBgImageEl: HTMLImageElement | null;
  projectBgImageName: string | null;
  projectBgVideoEl: HTMLVideoElement | null;
  projectBgVideoName: string | null;
  projectLyrics?: LyricLine[];
  projectRawLyrics?: string;
  pendingAiHandoff: AiHandoffPayload | null;
  onConsumeAiHandoff: () => void;
  onRenderCached?: (render: CachedEmotionalRender, mode: EmotionalMode) => void;
  onProjectChange?: (project: EmotionalProjectState) => void;
  onNavigate: (route: StudioRouteId) => void;
  onNotify: (msg: string) => void;
}

const MODE_TABS: Array<{ id: EmotionalMode; label: string; shortLabel: string; icon: typeof Heart }> = [
  { id: "quote", label: "Emotional Quote Video", shortLabel: "Quote", icon: Heart },
  { id: "story", label: "Emotional Story Video", shortLabel: "Story", icon: Layers },
  { id: "mood", label: "Music Mood Video", shortLabel: "Mood", icon: Film },
];

export function EmotionalContentCreatorPage({
  songTitle,
  artistName,
  projectAudioFile,
  projectAudioName,
  projectAudioDurationSec,
  projectBgImageEl,
  projectBgImageName,
  projectBgVideoEl,
  projectBgVideoName,
  projectLyrics,
  projectRawLyrics,
  pendingAiHandoff,
  onConsumeAiHandoff,
  onRenderCached,
  onProjectChange,
  onNavigate,
  onNotify,
}: EmotionalContentCreatorPageProps) {
  const [project, setProject] = useState<EmotionalProjectState>(() =>
    createDefaultEmotionalProject(
      songTitle,
      artistName,
      projectAudioName ?? "",
      projectAudioDurationSec,
    ),
  );
  const [hydrated, setHydrated] = useState(false);
  const [savedProjects, setSavedProjects] = useState<EmotionalProjectState[]>([]);
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);
  const [selectedSceneId, setSelectedSceneId] = useState<string>("scene-1");

  // Audio playback state
  const [uploadedAudioFile, setUploadedAudioFile] = useState<File | null>(null);
  const [uploadedAudioDuration, setUploadedAudioDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  // Export & cache state
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportMode, setExportMode] = useState<EmotionalExportMode>("auto");
  const [activeRunMode, setActiveRunMode] = useState<EmotionalExportMode>("auto");
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<EmotionalExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [renderCache, setRenderCache] = useState<Record<string, CachedEmotionalRender>>({});
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadInfo, setDownloadInfo] = useState<CachedEmotionalRender | null>(null);
  const exportCapabilities = useMemo(() => getEmotionalExportCapabilities(), []);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioUploadInputRef = useRef<HTMLInputElement | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const stopEarlyAbortRef = useRef<AbortController | null>(null);
  const playRafRef = useRef<number>(0);
  const playStartWallRef = useRef<number>(0);
  const playStartTimeRef = useRef<number>(0);

  // Media element cache (preset images + uploaded images/videos)
  const mediaCacheRef = useRef<Map<string, DrawableMedia>>(new Map());
  const loadingMediaKeysRef = useRef<Set<string>>(new Set());
  const objectUrlsRef = useRef<string[]>([]);
  const [mediaVersion, setMediaVersion] = useState(0);
  const autoSyncedOnceRef = useRef(false);

  const fx = useMemo(() => resolveEmotionalFx(project.fx), [project.fx]);
  const projectSubtitleLines = useMemo(
    () => extractProjectSubtitleLines(projectLyrics, projectRawLyrics),
    [projectLyrics, projectRawLyrics],
  );
  const hasProjectSubtitles = projectSubtitleLines.length > 0;

  const updateFx = useCallback((nextFx: EmotionalFxSettings) => {
    setProject((p) => ({ ...p, fx: nextFx, updatedAt: Date.now() }));
  }, []);

  const activeAudioFile =
    project.audio.source === "project"
      ? projectAudioFile
      : project.audio.source === "upload"
        ? uploadedAudioFile
        : null;

  const activeAudioDuration =
    project.audio.source === "project"
      ? projectAudioDurationSec
      : project.audio.source === "upload"
        ? uploadedAudioDuration
        : 0;

  const visualDuration = useMemo(() => getEmotionalProjectDuration(project), [project]);
  const storyTimeline = useMemo(() => computeSceneTimeline(project.story.scenes), [project.story.scenes]);

  const audioWindow = useMemo(
    () =>
      resolveEmotionalAudioWindow(
        activeAudioDuration,
        project.audio.trimStartSec,
        project.audio.trimEndSec,
        visualDuration,
      ),
    [activeAudioDuration, project.audio.trimStartSec, project.audio.trimEndSec, visualDuration],
  );

  const audioSigKey = activeAudioFile
    ? `${activeAudioFile.name}:${activeAudioFile.size}`
    : project.audio.name || "none";

  const currentSignature = useMemo(
    () => computeEmotionalRenderSignature(project, audioSigKey),
    [project, audioSigKey],
  );
  const cachedMatch = renderCache[project.aspectRatio];
  const hasValidCachedRender = Boolean(cachedMatch && cachedMatch.signature === currentSignature);

  // Load persisted active project + saved projects list on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [active, list] = await Promise.all([
        loadActiveEmotionalState(),
        listEmotionalProjects(),
      ]);
      if (cancelled) return;
      if (active) {
        setProject(active);
        if (active.story.scenes[0]) {
          setSelectedSceneId(active.story.scenes[0].id);
        }
        if (active.audio.source === "upload" && active.audio.storedKey) {
          const restoredAudio = await loadPhase2MediaBlob(active.audio.storedKey);
          if (!cancelled && restoredAudio) {
            setUploadedAudioFile(restoredAudio);
          }
        }
      }
      setSavedProjects(list);
      setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-save active emotional state (debounced)
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      void saveActiveEmotionalState(project);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [project, hydrated]);

  // Apply AI Content Generator handoff immediately
  useEffect(() => {
    if (!hydrated || !pendingAiHandoff) return;
    const h = pendingAiHandoff;
    setProject((prev) => {
      const next: EmotionalProjectState = {
        ...prev,
        mode: h.targetMode,
        sourceAiLabel: h.label,
        updatedAt: Date.now(),
      };
      if (
        typeof h.recommendedStartSec === "number" &&
        typeof h.recommendedEndSec === "number" &&
        h.recommendedEndSec > h.recommendedStartSec
      ) {
        next.audio = {
          ...prev.audio,
          trimStartSec: h.recommendedStartSec,
          trimEndSec: h.recommendedEndSec,
        };
      }
      if (h.targetMode === "quote") {
        next.quote = {
          ...prev.quote,
          headline: h.headline ?? prev.quote.headline,
          quoteText: h.quoteText ?? prev.quote.quoteText,
          authorLabel: h.authorLabel ?? prev.quote.authorLabel,
          colorPreset: h.suggestedColorPreset ?? prev.quote.colorPreset,
        };
      } else if (h.targetMode === "story" && h.storyboard && h.storyboard.length > 0) {
        const scenes: EmotionalScene[] = h.storyboard.map((sb, idx) => {
          const libPick = EMOTIONAL_BG_LIBRARY[idx % EMOTIONAL_BG_LIBRARY.length];
          return {
            id: createSceneId(`ai-scene-${idx + 1}`),
            title: sb.sceneTitle || `Scene ${idx + 1}`,
            durationSec: Math.max(2, Math.min(20, sb.durationSec || 5)),
            overlayText: sb.overlayText || "",
            subtitle: sb.subtitle || sb.visualDirection || "",
            transition: idx === 0 ? "fade" : idx % 2 === 1 ? "crossfade" : "zoom_fade",
            textAnimation: idx % 2 === 0 ? "fade" : "slide_up",
            media: {
              id: `preset-${libPick.id}`,
              source: "preset",
              kind: "image",
              name: libPick.name,
              presetUrl: libPick.url,
            },
            bgBlur: 1,
            bgBrightness: 70,
            colorPreset: h.suggestedColorPreset ?? "warm_cinema",
          };
        });
        next.story = { ...prev.story, scenes };
        if (scenes[0]) setSelectedSceneId(scenes[0].id);
      } else if (h.targetMode === "mood") {
        next.mood = {
          ...prev.mood,
          titleText: h.moodTitle ?? prev.mood.titleText,
          subtitleText: h.moodSubtitle ?? prev.mood.subtitleText,
          colorPreset: h.suggestedColorPreset ?? prev.mood.colorPreset,
        };
      }
      return next;
    });
    setCurrentTime(0);
    setIsPlaying(false);
    onNotify(`Konten dikirim dari AI: ${h.label}`);
    onConsumeAiHandoff();
  }, [hydrated, pendingAiHandoff, onConsumeAiHandoff, onNotify]);

  // Preload photographic preset background library images once (skip procedural backgrounds)
  useEffect(() => {
    for (const item of EMOTIONAL_BG_LIBRARY) {
      if (item.url.startsWith("proc:")) continue;
      if (mediaCacheRef.current.has(item.url)) continue;
      const img = new Image();
      img.onload = () => {
        mediaCacheRef.current.set(item.url, img);
        setMediaVersion((v) => v + 1);
      };
      img.src = item.url;
    }
  }, []);

  // Automatically sync Story scene subtitles from saved project lyrics once hydrated (when enabled)
  useEffect(() => {
    if (!hydrated || autoSyncedOnceRef.current) return;
    if (!hasProjectSubtitles || !fx.syncProjectSubtitles) return;
    autoSyncedOnceRef.current = true;
    setProject((prev) => ({
      ...prev,
      story: {
        ...prev.story,
        scenes: syncProjectSubtitlesToScenes(
          prev.story.scenes,
          projectLyrics,
          projectRawLyrics,
          prev.audio.trimStartSec,
        ),
      },
    }));
  }, [hydrated, hasProjectSubtitles, fx.syncProjectSubtitles, projectLyrics, projectRawLyrics]);


  // Load any referenced uploaded media blobs from phase2Storage
  const ensureUploadedMediaLoaded = useCallback((ref: EmotionalMediaRef | null | undefined) => {
    if (!ref || ref.source !== "upload" || !ref.storedKey) return;
    const key = ref.storedKey;
    if (mediaCacheRef.current.has(key) || loadingMediaKeysRef.current.has(key)) return;
    loadingMediaKeysRef.current.add(key);
    void loadPhase2MediaBlob(key)
      .then((file) => {
        if (!file) return;
        const url = URL.createObjectURL(file);
        objectUrlsRef.current.push(url);
        if (ref.kind === "video") {
          const video = document.createElement("video");
          video.muted = true;
          video.loop = true;
          video.playsInline = true;
          video.onloadeddata = () => {
            mediaCacheRef.current.set(key, video);
            setMediaVersion((v) => v + 1);
          };
          video.src = url;
        } else {
          const img = new Image();
          img.onload = () => {
            mediaCacheRef.current.set(key, img);
            setMediaVersion((v) => v + 1);
          };
          img.src = url;
        }
      })
      .catch(() => {
        loadingMediaKeysRef.current.delete(key);
      });
  }, []);

  useEffect(() => {
    ensureUploadedMediaLoaded(project.quote.media);
    ensureUploadedMediaLoaded(project.mood.media);
    for (const scene of project.story.scenes) {
      ensureUploadedMediaLoaded(scene.media);
    }
  }, [project.quote.media, project.mood.media, project.story.scenes, ensureUploadedMediaLoaded]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      for (const u of objectUrlsRef.current) URL.revokeObjectURL(u);
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      exportAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const prev = downloadUrl;
    return () => {
      if (prev) URL.revokeObjectURL(prev);
    };
  }, [downloadUrl]);

  // Wire active audio file into hidden HTMLAudioElement for live synced preview
  useEffect(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    const audioEl = audioElRef.current;
    if (!audioEl) return;
    if (!activeAudioFile) {
      audioEl.pause();
      audioEl.removeAttribute("src");
      audioEl.load();
      return;
    }
    const url = URL.createObjectURL(activeAudioFile);
    audioUrlRef.current = url;
    audioEl.src = url;
    audioEl.load();
    audioEl.onloadedmetadata = () => {
      if (project.audio.source === "upload" && Number.isFinite(audioEl.duration)) {
        setUploadedAudioDuration(audioEl.duration);
      }
    };
  }, [activeAudioFile, project.audio.source]);

  const resolveMediaElement = useCallback(
    (ref: EmotionalMediaRef | null | undefined): DrawableMedia | null => {
      if (!ref) return null;
      if (ref.source === "project") {
        return ref.kind === "video" ? projectBgVideoEl : projectBgImageEl;
      }
      if (ref.source === "preset" && ref.presetUrl) {
        return mediaCacheRef.current.get(ref.presetUrl) ?? null;
      }
      if (ref.source === "upload" && ref.storedKey) {
        return mediaCacheRef.current.get(ref.storedKey) ?? null;
      }
      return null;
    },
    [projectBgImageEl, projectBgVideoEl],
  );

  // Preview Canvas Dimensions (crisp logical canvas matching selected ratio)
  const previewDims = useMemo(() => {
    if (project.aspectRatio === "9:16") return { width: 540, height: 960 };
    if (project.aspectRatio === "1:1") return { width: 720, height: 720 };
    return { width: 960, height: 540 };
  }, [project.aspectRatio]);

  // Smooth direct-to-canvas idle tick (zero React state churn!) when paused on animated FX
  const activeMediaRef =
    project.mode === "quote"
      ? project.quote.media
      : project.mode === "mood"
        ? project.mood.media
        : (project.story.scenes.find((s) => s.id === selectedSceneId)?.media ??
            project.story.scenes[0]?.media ??
            null);
  const needsLiveIdleLoop =
    !isPlaying &&
    !isExporting &&
    !exportModalOpen &&
    (Boolean(activeMediaRef?.isAnimatedBg) ||
      fx.particle !== "none" ||
      fx.videoEffect !== "none" ||
      fx.sticker === "vinyl_disc" ||
      fx.sticker === "now_playing" ||
      fx.sticker === "sound_wave" ||
      fx.sticker === "rec_badge");

  useEffect(() => {
    if (!needsLiveIdleLoop) return;
    let rafId = 0;
    let lastDraw = 0;
    const start = performance.now();
    const tick = (now: number) => {
      if (now - lastDraw >= 80) {
        lastDraw = now;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (ctx) {
          const base =
            currentTime >= 0.05
              ? currentTime
              : project.mode === "quote"
                ? Math.min(Math.max(0, project.quote.durationSec - 0.1), Math.max(project.quote.textStartSec + 0.9, 1.0))
                : project.mode === "story"
                  ? Math.min(Math.max(0, (project.story.scenes[0]?.durationSec ?? 5) * 0.45), 1.4)
                  : Math.min(Math.max(0, project.mood.durationSec - 0.1), Math.max(project.mood.textStartSec + 0.9, 1.1));
          const elapsed = ((now - start) / 1000) % 12;
          drawEmotionalFrame(ctx, {
            width: previewDims.width,
            height: previewDims.height,
            timeSec: base + elapsed,
            project,
            resolveMediaElement,
            projectLyrics,
            projectRawLyrics,
          });
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    needsLiveIdleLoop,
    currentTime,
    project,
    previewDims,
    resolveMediaElement,
    projectLyrics,
    projectRawLyrics,
  ]);

  // Draw current frame whenever state/time/loaded media changes
  // When paused right at 0s, show a settled preview frame (past initial fade-in) so edits are immediately visible.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let sampleTime = currentTime;
    if (!isPlaying && currentTime < 0.05) {
      sampleTime =
        project.mode === "quote"
          ? Math.min(
              Math.max(0, project.quote.durationSec - 0.1),
              Math.max(project.quote.textStartSec + 0.9, 1.0),
            )
          : project.mode === "story"
            ? Math.min(Math.max(0, (project.story.scenes[0]?.durationSec ?? 5) * 0.45), 1.4)
            : Math.min(
                Math.max(0, project.mood.durationSec - 0.1),
                Math.max(project.mood.textStartSec + 0.9, 1.1),
              );
    }

    drawEmotionalFrame(ctx, {
      width: previewDims.width,
      height: previewDims.height,
      timeSec: sampleTime,
      project,
      resolveMediaElement,
      projectLyrics,
      projectRawLyrics,
    });
  }, [
    project,
    currentTime,
    isPlaying,
    previewDims,
    resolveMediaElement,
    mediaVersion,
    projectLyrics,
    projectRawLyrics,
  ]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying) {
      cancelAnimationFrame(playRafRef.current);
      audioElRef.current?.pause();
      return;
    }

    const audioEl = audioElRef.current;
    playStartWallRef.current = performance.now();
    playStartTimeRef.current = currentTime >= visualDuration ? 0 : currentTime;

    if (audioEl && activeAudioFile) {
      const targetAudioTime = audioWindow.startSec + playStartTimeRef.current;
      if (Number.isFinite(targetAudioTime)) {
        try {
          audioEl.currentTime = Math.min(
            Math.max(0, targetAudioTime),
            Math.max(0, (audioEl.duration || targetAudioTime) - 0.1),
          );
        } catch {
          // ignore seek error before metadata ready
        }
      }
      audioEl.volume = Math.max(
        0,
        Math.min(
          1,
          project.audio.volume *
            computeEmotionalFadeGain(
              playStartTimeRef.current,
              visualDuration,
              project.audio.fadeInSec,
              project.audio.fadeOutSec,
            ),
        ),
      );
      void audioEl.play().catch(() => undefined);
    }

    const tick = () => {
      const elapsed = (performance.now() - playStartWallRef.current) / 1000;
      const next = playStartTimeRef.current + elapsed;

      if (audioEl && activeAudioFile) {
        const gain = computeEmotionalFadeGain(
          next,
          visualDuration,
          project.audio.fadeInSec,
          project.audio.fadeOutSec,
        );
        audioEl.volume = Math.max(0, Math.min(1, project.audio.volume * gain));
      }

      if (next >= visualDuration) {
        setCurrentTime(visualDuration);
        setIsPlaying(false);
        return;
      }
      setCurrentTime(next);
      playRafRef.current = requestAnimationFrame(tick);
    };
    playRafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(playRafRef.current);
      audioEl?.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, visualDuration, activeAudioFile, audioWindow.startSec]);

  const handleSeek = (val: number) => {
    const clamped = Math.max(0, Math.min(visualDuration, val));
    setCurrentTime(clamped);
    if (isPlaying && audioElRef.current && activeAudioFile) {
      try {
        audioElRef.current.currentTime = audioWindow.startSec + clamped;
      } catch {
        // ignore
      }
    }
  };

  const handleUploadMedia = async (
    file: File,
    onDone: (ref: EmotionalMediaRef) => void,
  ) => {
    const kind: "image" | "video" = file.type.startsWith("video/") ? "video" : "image";
    const key = await savePhase2MediaBlob(file);
    const url = URL.createObjectURL(file);
    objectUrlsRef.current.push(url);

    if (kind === "video") {
      const video = document.createElement("video");
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.onloadeddata = () => {
        mediaCacheRef.current.set(key, video);
        setMediaVersion((v) => v + 1);
      };
      video.src = url;
    } else {
      const img = new Image();
      img.onload = () => {
        mediaCacheRef.current.set(key, img);
        setMediaVersion((v) => v + 1);
      };
      img.src = url;
    }

    onDone({
      id: `upload-${key}`,
      source: "upload",
      kind,
      name: file.name,
      storedKey: key,
    });
    onNotify(`Media "${file.name}" dimuat dan disimpan.`);
  };

  const handleUploadAudio = async (file: File) => {
    const storedKey = await savePhase2MediaBlob(file);
    setUploadedAudioFile(file);
    // Probe duration immediately so Export / Trim preview works even before audio element settles
    const probeUrl = URL.createObjectURL(file);
    const probe = new Audio();
    probe.preload = "metadata";
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        setUploadedAudioDuration(probe.duration);
      }
      URL.revokeObjectURL(probeUrl);
    };
    probe.onerror = () => URL.revokeObjectURL(probeUrl);
    probe.src = probeUrl;

    setProject((prev) => ({
      ...prev,
      audio: {
        ...prev.audio,
        source: "upload",
        name: file.name,
        storedKey,
        trimStartSec: 0,
        trimEndSec: 0,
      },
    }));
    onNotify(`Audio "${file.name}" dimuat untuk Emotional Content Creator.`);
  };

  const handleUseProjectAudio = () => {
    if (!projectAudioFile) {
      onNotify("Belum ada audio aktif di Music Visualizer. Upload audio baru atau buka Music Visualizer.");
      return;
    }
    setProject((prev) => ({
      ...prev,
      audio: {
        ...prev.audio,
        source: "project",
        name: projectAudioName ?? projectAudioFile.name,
        storedKey: undefined,
        trimStartSec: 0,
        trimEndSec: Math.min(projectAudioDurationSec || visualDuration, visualDuration),
      },
    }));
    onNotify(`Menggunakan audio proyek aktif: ${projectAudioName ?? projectAudioFile.name}`);
  };

  const handleSaveProject = async () => {
    const saved = await saveEmotionalProject(project);
    setProject(saved);
    const list = await listEmotionalProjects();
    setSavedProjects(list);
    onNotify(`Proyek "${saved.name}" tersimpan.`);
  };

  const handleLoadProject = async (target: EmotionalProjectState) => {
    setProject(target);
    if (target.story.scenes[0]) setSelectedSceneId(target.story.scenes[0].id);
    if (target.audio.source === "upload" && target.audio.storedKey) {
      const f = await loadPhase2MediaBlob(target.audio.storedKey);
      if (f) setUploadedAudioFile(f);
    }
    setShowSavedDrawer(false);
    setCurrentTime(0);
    setIsPlaying(false);
    onNotify(`Proyek "${target.name}" dibuka.`);
  };

  const handleDeleteSavedProject = async (id: string) => {
    await deleteEmotionalProject(id);
    const list = await listEmotionalProjects();
    setSavedProjects(list);
    onNotify("Proyek dihapus dari penyimpanan.");
  };

  const handleOpenExportModal = () => {
    setExportError(null);
    if (hasValidCachedRender && cachedMatch && (!downloadInfo || downloadInfo.signature !== cachedMatch.signature)) {
      const url = URL.createObjectURL(cachedMatch.blob);
      setDownloadUrl(url);
      setDownloadInfo(cachedMatch);
      onRenderCached?.(cachedMatch, project.mode);
    }
    setExportModalOpen(true);
  };

  const handleRunExport = async (mode: EmotionalExportMode, forceRerender = false) => {
    if (isExporting) return;
    setExportError(null);

    // Reuse cached render if still valid and not forcing re-render
    if (!forceRerender && hasValidCachedRender && cachedMatch) {
      const url = URL.createObjectURL(cachedMatch.blob);
      setDownloadUrl(url);
      setDownloadInfo(cachedMatch);
      onRenderCached?.(cachedMatch, project.mode);
      triggerFileDownload(url, cachedMatch.filename);
      onNotify(`Menggunakan hasil render ${project.aspectRatio} yang masih valid (tanpa render ulang).`);
      return;
    }

    setIsPlaying(false);
    setActiveRunMode(mode);
    setIsExporting(true);
    setExportProgress({
      phase: "preparing",
      percent: 1,
      engineLabel: mode === "record" ? "Rekam Real-Time" : "WebCodecs MP4",
      elapsedSec: 0,
      durationSec: visualDuration,
    });

    const abort = new AbortController();
    const stopEarly = new AbortController();
    exportAbortRef.current = abort;
    stopEarlyAbortRef.current = stopEarly;

    try {
      const result = await exportEmotionalVideo({
        project,
        audioFile: activeAudioFile,
        audioDurationSec: activeAudioDuration,
        resolveMediaElement,
        projectLyrics,
        projectRawLyrics,
        mode,
        signal: abort.signal,
        stopEarlySignal: stopEarly.signal,
        onProgress: setExportProgress,
      });
      const cached: CachedEmotionalRender = {
        ...result,
        signature: currentSignature,
        aspectRatio: project.aspectRatio,
        createdAt: Date.now(),
      };
      setRenderCache((prev) => ({ ...prev, [project.aspectRatio]: cached }));
      onRenderCached?.(cached, project.mode);
      onProjectChange?.(project);
      const url = URL.createObjectURL(result.blob);
      setDownloadUrl(url);
      setDownloadInfo(cached);
      triggerFileDownload(url, result.filename);
      onNotify(`Video ${project.aspectRatio} selesai (${result.filename}) & otomatis diunduh.`);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setExportError("Ekspor / perekaman dibatalkan.");
      } else {
        setExportError(
          err instanceof Error
            ? err.message
            : "Gagal mengekspor video. Coba gunakan Rekam Video (Real-Time) atau resolusi 720p.",
        );
      }
    } finally {
      exportAbortRef.current = null;
      stopEarlyAbortRef.current = null;
      setIsExporting(false);
    }
  };

  // Story Scene helpers
  const activeScene =
    project.story.scenes.find((s) => s.id === selectedSceneId) ?? project.story.scenes[0] ?? null;

  const updateScene = (sceneId: string, patch: Partial<EmotionalScene>) => {
    setProject((prev) => ({
      ...prev,
      story: {
        ...prev.story,
        scenes: prev.story.scenes.map((sc) => (sc.id === sceneId ? { ...sc, ...patch } : sc)),
      },
    }));
  };

  const handleAddScene = () => {
    const libPick = EMOTIONAL_BG_LIBRARY[project.story.scenes.length % EMOTIONAL_BG_LIBRARY.length];
    const newScene: EmotionalScene = {
      id: createSceneId(),
      title: `Scene ${project.story.scenes.length + 1}`,
      durationSec: 5,
      overlayText: "Tulis kalimat cerita baru di sini...",
      subtitle: "",
      transition: "crossfade",
      textAnimation: "fade",
      media: {
        id: `preset-${libPick.id}`,
        source: "preset",
        kind: "image",
        name: libPick.name,
        presetUrl: libPick.url,
      },
      bgBlur: 1,
      bgBrightness: 70,
      colorPreset: "warm_cinema",
    };
    setProject((prev) => ({
      ...prev,
      story: { ...prev.story, scenes: [...prev.story.scenes, newScene] },
    }));
    setSelectedSceneId(newScene.id);
  };

  const handleDuplicateScene = (scene: EmotionalScene) => {
    const copy: EmotionalScene = {
      ...scene,
      id: createSceneId(),
      title: `${scene.title} (Salinan)`,
    };
    setProject((prev) => ({
      ...prev,
      story: { ...prev.story, scenes: [...prev.story.scenes, copy] },
    }));
    setSelectedSceneId(copy.id);
  };

  const handleDeleteScene = (sceneId: string) => {
    if (project.story.scenes.length <= 1) {
      onNotify("Story minimal memiliki 1 scene.");
      return;
    }
    setProject((prev) => {
      const remaining = prev.story.scenes.filter((s) => s.id !== sceneId);
      if (selectedSceneId === sceneId && remaining[0]) setSelectedSceneId(remaining[0].id);
      return { ...prev, story: { ...prev.story, scenes: remaining } };
    });
  };

  const handleMoveScene = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= project.story.scenes.length) return;
    setProject((prev) => {
      const arr = [...prev.story.scenes];
      const [item] = arr.splice(index, 1);
      arr.splice(target, 0, item);
      return { ...prev, story: { ...prev.story, scenes: arr } };
    });
  };

  const handleSyncSubtitlesNow = () => {
    if (!hasProjectSubtitles) {
      onNotify("Proyek aktif belum memiliki lirik tersimpan. Isi lirik di Music Visualizer terlebih dahulu.");
      return;
    }
    setProject((prev) => ({
      ...prev,
      fx: { ...resolveEmotionalFx(prev.fx), syncProjectSubtitles: true },
      story: {
        ...prev.story,
        scenes: syncProjectSubtitlesToScenes(
          prev.story.scenes,
          projectLyrics,
          projectRawLyrics,
          prev.audio.trimStartSec,
        ),
      },
    }));
    onNotify(`Subtitle disinkronkan dari proyek (${projectSubtitleLines.length} baris lirik).`);
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden xl:block xl:h-auto xl:space-y-4 xl:overflow-visible xl:pb-8">
      <audio ref={audioElRef} className="hidden" preload="metadata" />
      <input
        ref={audioUploadInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadAudio(f);
          e.target.value = "";
        }}
      />

      {/* Top Header (fixed on mobile, compact 2-row budget) */}
      <div className="shrink-0 space-y-2 border-b border-zinc-800/80 pb-2 xl:space-y-3 xl:pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onNavigate("dashboard")}
              aria-label="Kembali ke Dashboard"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-800 bg-zinc-900 text-zinc-300 hover:text-zinc-100 xl:h-auto xl:w-auto xl:gap-1 xl:border-0 xl:bg-transparent xl:px-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden text-xs xl:inline">Dashboard</span>
            </button>
            <input
              type="text"
              aria-label="Nama proyek emotional"
              value={project.name}
              onChange={(e) => setProject((p) => ({ ...p, name: e.target.value }))}
              className="min-w-0 flex-1 truncate rounded-md border border-transparent bg-transparent px-1 py-0.5 text-sm font-semibold text-zinc-100 hover:border-zinc-700 focus:border-amber-500 focus:bg-zinc-900 focus:outline-none sm:text-base xl:text-xl"
            />
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onNavigate("ai-generator")}
              title="AI Generator"
              aria-label="AI Generator"
              className="hidden h-8 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs font-medium text-zinc-200 hover:border-amber-500/60 hover:text-amber-200 sm:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden lg:inline">AI Generator</span>
            </button>

            <button
              type="button"
              data-testid="emo-open-saved-btn"
              onClick={() => setShowSavedDrawer((v) => !v)}
              title={`Tersimpan (${savedProjects.length})`}
              aria-label={`Tersimpan (${savedProjects.length})`}
              className="inline-flex h-7.5 items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800 xl:h-8.5 xl:px-3 xl:text-xs"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span className="font-mono-num">{savedProjects.length}</span>
              <span className="hidden xl:inline">Tersimpan</span>
            </button>

            <button
              type="button"
              data-testid="emo-save-project-btn"
              onClick={() => void handleSaveProject()}
              title="Simpan"
              aria-label="Simpan proyek"
              className="inline-flex h-7.5 items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 text-[11px] font-medium text-zinc-200 hover:border-amber-500/60 hover:text-amber-200 xl:h-8.5 xl:px-3 xl:text-xs"
            >
              <Save className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden sm:inline">Simpan</span>
            </button>

            <button
              type="button"
              data-testid="emo-export-video-btn"
              onClick={handleOpenExportModal}
              className="inline-flex h-7.5 items-center gap-1 rounded-md bg-amber-600 px-2.5 text-[11px] font-semibold text-zinc-950 transition-colors hover:bg-amber-500 xl:h-8.5 xl:px-3.5 xl:text-xs"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>
                {isExporting
                  ? `${exportProgress?.percent ?? 0}%`
                  : hasValidCachedRender
                    ? `Unduh`
                    : `Export`}
              </span>
            </button>
          </div>
        </div>

        {/* Mode Switcher + Format Controls (Fits cleanly inside 390px mobile row with zero clipping) */}
        <div className="flex items-center justify-between gap-1 sm:gap-2">
          <div className="flex shrink-0 items-center gap-1">
            {MODE_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = project.mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`emo-mode-${tab.id}`}
                  onClick={() => {
                    setProject((p) => ({ ...p, mode: tab.id }));
                    setCurrentTime(0);
                    setIsPlaying(false);
                  }}
                  className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[10px] font-medium whitespace-nowrap transition-colors sm:px-2.5 sm:text-[11px] xl:h-8.5 xl:px-3 xl:text-xs ${
                    active
                      ? "border-amber-500/60 bg-amber-500/15 text-amber-200"
                      : "border-zinc-800 bg-[#101014] text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                  }`}
                >
                  <Icon className="hidden h-3 w-3 shrink-0 sm:inline" />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <div className="flex overflow-hidden rounded-md border border-zinc-800 bg-[#101014]">
              {(["9:16", "1:1", "16:9"] as AspectRatio[]).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  data-testid={`emo-ratio-${ratio.replace(":", "x")}`}
                  onClick={() => setProject((p) => ({ ...p, aspectRatio: ratio }))}
                  className={`px-1.5 py-1 font-mono-num text-[10px] font-medium transition-colors sm:px-2 xl:px-2.5 xl:py-1.5 xl:text-[11px] ${
                    project.aspectRatio === ratio
                      ? "bg-amber-600 text-zinc-950"
                      : "text-zinc-400 hover:text-zinc-100"
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>

            <select
              aria-label="Resolusi ekspor"
              value={project.resolution}
              onChange={(e) =>
                setProject((p) => ({ ...p, resolution: e.target.value as ExportResolution }))
              }
              className="h-7 rounded-md border border-zinc-800 bg-[#101014] px-1 text-[10px] text-zinc-200 sm:px-2 xl:h-8 xl:text-[11px]"
            >
              <option value="720p">720p</option>
              <option value="1080p">1080p</option>
            </select>
          </div>
        </div>
      </div>

      {/* AI Handoff Banner */}
      {project.sourceAiLabel && (
        <div className="flex shrink-0 items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="truncate">
              Diterima dari AI Content Generator: <strong>{project.sourceAiLabel}</strong> — Anda bebas mengedit seluruh teks, media, dan durasi.
            </span>
          </div>
          <button
            type="button"
            aria-label="Tutup banner AI"
            onClick={() => setProject((p) => ({ ...p, sourceAiLabel: null }))}
            className="shrink-0 rounded p-1 hover:bg-amber-500/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Saved Projects Drawer (capped height so mobile scroll-lock stays intact) */}
      {showSavedDrawer && (
        <section className="shrink-0 max-h-[38dvh] overflow-y-auto rounded-xl border border-zinc-800 bg-[#101014] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-zinc-200">Proyek Emotional Tersimpan</h2>
            <button
              type="button"
              onClick={() => setShowSavedDrawer(false)}
              className="text-xs text-zinc-400 hover:text-zinc-100"
            >
              Tutup
            </button>
          </div>
          {savedProjects.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Belum ada proyek tersimpan. Klik tombol <strong>Simpan</strong> untuk menyimpan progres saat ini.
            </p>
          ) : (
            <div className="divide-y divide-zinc-800/70">
              {savedProjects.map((sp) => (
                <div key={sp.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-zinc-100">{sp.name}</div>
                    <div className="text-[11px] text-zinc-500">
                      Mode {sp.mode} · {sp.aspectRatio} ·{" "}
                      {new Date(sp.updatedAt).toLocaleDateString("id-ID")}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleLoadProject(sp)}
                      className="h-7 rounded border border-zinc-700 bg-zinc-900 px-2.5 text-[11px] font-medium text-zinc-200 hover:border-amber-500/60"
                    >
                      Buka
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus ${sp.name}`}
                      onClick={() => void handleDeleteSavedProject(sp.id)}
                      className="flex h-7 w-7 items-center justify-center rounded border border-zinc-800 text-zinc-400 hover:border-red-500/50 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Compact inline status strip when export modal is closed */}
      {!exportModalOpen && (isExporting || (downloadUrl && downloadInfo)) && (
        <div className="flex shrink-0 items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-[#101014] px-3 py-1.5 text-[11px]">
          <span className="truncate text-zinc-200">
            {isExporting
              ? `Memproses video (${exportProgress?.engineLabel ?? ""}) ${exportProgress?.percent ?? 0}%`
              : `Video siap: ${downloadInfo?.filename}`}
          </span>
          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="shrink-0 font-semibold text-amber-300 hover:underline"
          >
            Buka
          </button>
        </div>
      )}

      {/* Main Split Workspace:
          On mobile/tablet (< xl): preview + transport stay FIXED at top, and ONLY Audio & Trimming .. FX scroll!
          On desktop (xl+): classic 2-column split workspace. */}
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden xl:grid xl:grid-cols-[minmax(0,1fr)_420px] xl:gap-5 xl:overflow-visible">
        {/* Left: Live Canvas Preview + Transport (FIXED on mobile!) */}
        <div className="shrink-0 xl:space-y-4">
          <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-800/80 bg-[#07070a] p-2.5 sm:p-3 xl:p-6">
            <div className="flex h-[30dvh] w-full items-center justify-center xl:h-auto">
              <div
                className="relative h-full max-w-full overflow-hidden rounded-lg border border-zinc-800 shadow-2xl xl:h-auto"
                style={{
                  maxWidth:
                    project.aspectRatio === "9:16"
                      ? "300px"
                      : project.aspectRatio === "1:1"
                        ? "420px"
                        : "680px",
                  aspectRatio:
                    project.aspectRatio === "9:16"
                      ? "9 / 16"
                      : project.aspectRatio === "1:1"
                        ? "1 / 1"
                        : "16 / 9",
                }}
              >
                <canvas
                  ref={canvasRef}
                  width={previewDims.width}
                  height={previewDims.height}
                  className="block h-full w-full"
                />
              </div>
            </div>

            {/* Transport Controls */}
            <div className="mt-2 flex w-full max-w-[680px] items-center gap-2 xl:mt-4 xl:gap-3">
              <button
                type="button"
                aria-label={isPlaying ? "Jeda preview" : "Putar preview"}
                onClick={() => {
                  if (currentTime >= visualDuration) setCurrentTime(0);
                  setIsPlaying((p) => !p);
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-600 text-zinc-950 hover:bg-amber-500 xl:h-9 xl:w-9"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5 xl:h-4 xl:w-4" /> : <Play className="h-3.5 w-3.5 ml-0.5 xl:h-4 xl:w-4" />}
              </button>
              <span className="font-mono-num w-10 text-right text-[11px] text-zinc-300 xl:w-11 xl:text-xs">
                {formatTime(currentTime)}
              </span>
              <input
                type="range"
                aria-label="Timeline preview"
                min={0}
                max={visualDuration}
                step={0.05}
                value={Math.min(visualDuration, currentTime)}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="flex-1 accent-amber-500"
              />
              <span className="font-mono-num w-10 text-[11px] text-zinc-400 xl:w-11 xl:text-xs">
                {formatTime(visualDuration)}
              </span>
            </div>
          </div>
        </div>

        {/* Scrollable Lower Region on Mobile (Audio & Trimming .. Story Timeline .. Mode Editor .. Efek Latar & Warna .. FX Studio) */}
        <div
          data-testid="emo-mobile-scroll-region"
          className="studio-scroll min-h-0 flex-1 space-y-3 overflow-y-auto pb-8 pr-0.5 xl:col-start-2 xl:row-start-1 xl:max-h-[calc(100dvh-180px)] xl:space-y-4 xl:pb-4"
        >

          {/* Story Timeline Strip (only in Story mode) */}
          {project.mode === "story" && (
            <section className="rounded-xl border border-zinc-800/80 bg-[#101014] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-zinc-200">
                  Scene Timeline ·{" "}
                  <span className="font-mono-num text-amber-400">
                    {storyTimeline.segments.length} scene ({storyTimeline.totalDurationSec.toFixed(1)} dtk)
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="emo-add-scene-btn"
                  onClick={handleAddScene}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-amber-500/50 bg-amber-500/15 px-2.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah Scene</span>
                </button>
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                {storyTimeline.segments.map((seg) => {
                  const isActive = seg.scene.id === selectedSceneId;
                  return (
                    <button
                      key={seg.scene.id}
                      type="button"
                      onClick={() => {
                        setSelectedSceneId(seg.scene.id);
                        handleSeek(seg.startSec + 0.2);
                      }}
                      className={`group flex min-w-[148px] shrink-0 flex-col rounded-lg border p-2.5 text-left transition-colors ${
                        isActive
                          ? "border-amber-500 bg-amber-500/10"
                          : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-600"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-400 font-mono-num">
                        <span>#{seg.index + 1}</span>
                        <span>
                          {seg.startSec.toFixed(0)}s–{seg.endSec.toFixed(0)}s
                        </span>
                      </div>
                      <div className="mt-1 truncate text-xs font-medium text-zinc-100">
                        {seg.scene.title || `Scene ${seg.index + 1}`}
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-zinc-500">
                        {seg.durationSec} dtk · {seg.scene.transition}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Shared Audio & Trim Controls */}
          <section className="rounded-xl border border-zinc-800/80 bg-[#101014] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                <Music2 className="h-4 w-4 text-amber-400" />
                <span>Audio & Trimming</span>
                {project.audio.name && (
                  <span className="max-w-[200px] truncate font-normal text-zinc-400">
                    · {project.audio.name}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  data-testid="emo-use-project-audio-btn"
                  onClick={handleUseProjectAudio}
                  className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] transition-colors ${
                    project.audio.source === "project" && projectAudioFile
                      ? "border-amber-500/60 bg-amber-500/15 text-amber-200"
                      : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
                  }`}
                >
                  <span>Pakai Audio Proyek</span>
                </button>
                <button
                  type="button"
                  onClick={() => audioUploadInputRef.current?.click()}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-[11px] text-zinc-300 hover:border-zinc-500"
                >
                  <Upload className="h-3 w-3" />
                  <span>Upload Audio Baru</span>
                </button>
              </div>
            </div>

            {!activeAudioFile ? (
              <p className="text-xs text-zinc-500">
                Belum ada audio terhubung. Pilih <strong>Pakai Audio Proyek</strong> jika lagu sudah dimuat di Music Visualizer, atau unggah file audio baru.
              </p>
            ) : (
              <div className="space-y-3">
                <AudioTrimPreview
                  audioFile={activeAudioFile}
                  durationSec={activeAudioDuration}
                  trimStartSec={project.audio.trimStartSec}
                  trimEndSec={project.audio.trimEndSec}
                  onChangeTrim={(startSec, endSec) =>
                    setProject((p) => ({
                      ...p,
                      audio: { ...p.audio, trimStartSec: startSec, trimEndSec: endSec },
                    }))
                  }
                />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <label className="space-y-1 text-[11px] text-zinc-400">
                  <span>Trim Mulai (dtk)</span>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, activeAudioDuration - 1)}
                    step={0.5}
                    value={project.audio.trimStartSec}
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        audio: { ...p.audio, trimStartSec: Math.max(0, Number(e.target.value) || 0) },
                      }))
                    }
                    className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 px-2 font-mono-num text-xs text-zinc-100"
                  />
                </label>

                <label className="space-y-1 text-[11px] text-zinc-400">
                  <span>Trim Akhir (dtk)</span>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, activeAudioDuration)}
                    step={0.5}
                    value={project.audio.trimEndSec}
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        audio: { ...p.audio, trimEndSec: Math.max(0, Number(e.target.value) || 0) },
                      }))
                    }
                    className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 px-2 font-mono-num text-xs text-zinc-100"
                  />
                </label>

                <label className="space-y-1 text-[11px] text-zinc-400">
                  <span>Fade In (dtk)</span>
                  <input
                    type="number"
                    min={0}
                    max={6}
                    step={0.2}
                    value={project.audio.fadeInSec}
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        audio: { ...p.audio, fadeInSec: Math.max(0, Math.min(6, Number(e.target.value) || 0)) },
                      }))
                    }
                    className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 px-2 font-mono-num text-xs text-zinc-100"
                  />
                </label>

                <label className="space-y-1 text-[11px] text-zinc-400">
                  <span>Fade Out (dtk)</span>
                  <input
                    type="number"
                    min={0}
                    max={6}
                    step={0.2}
                    value={project.audio.fadeOutSec}
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        audio: { ...p.audio, fadeOutSec: Math.max(0, Math.min(6, Number(e.target.value) || 0)) },
                      }))
                    }
                    className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 px-2 font-mono-num text-xs text-zinc-100"
                  />
                </label>

                <label className="col-span-2 space-y-1 text-[11px] text-zinc-400 sm:col-span-1">
                  <span className="flex items-center gap-1">
                    <Volume2 className="h-3 w-3" />
                    Volume {Math.round(project.audio.volume * 100)}%
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={project.audio.volume}
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        audio: { ...p.audio, volume: Number(e.target.value) },
                      }))
                    }
                    className="mt-2 w-full accent-amber-500"
                  />
                </label>
              </div>
              </div>
            )}
          </section>

          {/* Auto Subtitle Sync Strip (Compact single-row on mobile) */}
          <section className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-[#101014] px-3 py-2 text-[11px]">
            <label className="flex min-w-0 items-center gap-1.5 text-zinc-200">
              <input
                type="checkbox"
                checked={fx.syncProjectSubtitles}
                onChange={(e) => updateFx({ ...fx, syncProjectSubtitles: e.target.checked })}
                className="shrink-0 accent-amber-500"
              />
              <span className="truncate">
                Subtitle Proyek{" "}
                <span className="font-mono-num text-zinc-400">
                  ({hasProjectSubtitles ? `${projectSubtitleLines.length}` : "0"})
                </span>
              </span>
            </label>
            <button
              type="button"
              onClick={handleSyncSubtitlesNow}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 text-[10px] font-medium whitespace-nowrap text-amber-200 hover:bg-amber-500/20"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Sinkronkan</span>
            </button>
          </section>

          {/* Mode-Specific Inspector Card */}
          <aside className="space-y-3.5 rounded-xl border border-zinc-800/80 bg-[#101014] p-3.5 xl:p-4">
          {/* QUOTE MODE EDITOR */}
          {project.mode === "quote" && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-zinc-100">Editor Quote Emosional</h2>

              <MediaPickerControl
                value={project.quote.media}
                projectImageName={projectBgImageName}
                projectVideoName={projectBgVideoName}
                onSelect={(media) => setProject((p) => ({ ...p, quote: { ...p.quote, media } }))}
                onUploadFile={(f) =>
                  handleUploadMedia(f, (media) =>
                    setProject((p) => ({ ...p, quote: { ...p.quote, media } })),
                  )
                }
              />

              <div className="space-y-2 border-t border-zinc-800/70 pt-3">
                <label className="block space-y-1 text-[11px] text-zinc-400">
                  <span>Headline / Hook Pembuka</span>
                  <input
                    type="text"
                    value={project.quote.headline}
                    onChange={(e) =>
                      setProject((p) => ({ ...p, quote: { ...p.quote, headline: e.target.value } }))
                    }
                    className="h-8.5 w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                  />
                </label>

                <label className="block space-y-1 text-[11px] text-zinc-400">
                  <span>Kutipan Emosional</span>
                  <textarea
                    rows={3}
                    value={project.quote.quoteText}
                    onChange={(e) =>
                      setProject((p) => ({ ...p, quote: { ...p.quote, quoteText: e.target.value } }))
                    }
                    className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100"
                  />
                </label>

                <label className="block space-y-1 text-[11px] text-zinc-400">
                  <span>Label Penulis / Judul Lagu</span>
                  <input
                    type="text"
                    value={project.quote.authorLabel}
                    onChange={(e) =>
                      setProject((p) => ({ ...p, quote: { ...p.quote, authorLabel: e.target.value } }))
                    }
                    className="h-8.5 w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5 border-t border-zinc-800/70 pt-3">
                <label className="col-span-2 space-y-1 text-[11px] text-zinc-400">
                  <span>Font</span>
                  <select
                    value={project.quote.font}
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        quote: { ...p.quote, font: e.target.value as FontOption },
                      }))
                    }
                    className="h-8 w-full rounded-md border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-[11px] text-zinc-400">
                  <span>Animasi Teks</span>
                  <select
                    value={project.quote.textAnimation}
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        quote: { ...p.quote, textAnimation: e.target.value as TextAnimationType },
                      }))
                    }
                    className="h-8 w-full rounded-md border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100"
                  >
                    {TEXT_ANIMATION_OPTIONS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-[11px] text-zinc-400">
                  <span>Perataan</span>
                  <select
                    value={project.quote.textAlign}
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        quote: { ...p.quote, textAlign: e.target.value as "left" | "center" | "right" },
                      }))
                    }
                    className="h-8 w-full rounded-md border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100"
                  >
                    <option value="center">Tengah</option>
                    <option value="left">Kiri</option>
                    <option value="right">Kanan</option>
                  </select>
                </label>

                <label className="space-y-1 text-[11px] text-zinc-400">
                  <span>Ukuran ({project.quote.fontSize}px)</span>
                  <input
                    type="range"
                    min={28}
                    max={92}
                    value={project.quote.fontSize}
                    onChange={(e) =>
                      setProject((p) => ({ ...p, quote: { ...p.quote, fontSize: Number(e.target.value) } }))
                    }
                    className="w-full accent-amber-500"
                  />
                </label>

                <label className="space-y-1 text-[11px] text-zinc-400">
                  <span>Durasi Video ({project.quote.durationSec} dtk)</span>
                  <input
                    type="range"
                    min={5}
                    max={60}
                    value={project.quote.durationSec}
                    onChange={(e) => {
                      const d = Number(e.target.value);
                      setProject((p) => ({
                        ...p,
                        quote: { ...p.quote, durationSec: d, textEndSec: Math.min(d, Math.max(2, p.quote.textEndSec)) },
                      }));
                    }}
                    className="w-full accent-amber-500"
                  />
                </label>

                <label className="space-y-1 text-[11px] text-zinc-400">
                  <span>Teks Mulai (dtk)</span>
                  <input
                    type="number"
                    min={0}
                    max={project.quote.durationSec}
                    step={0.2}
                    value={project.quote.textStartSec}
                    onChange={(e) =>
                      setProject((p) => ({ ...p, quote: { ...p.quote, textStartSec: Number(e.target.value) || 0 } }))
                    }
                    className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 px-2 font-mono-num text-xs text-zinc-100"
                  />
                </label>

                <label className="space-y-1 text-[11px] text-zinc-400">
                  <span>Teks Selesai (dtk)</span>
                  <input
                    type="number"
                    min={1}
                    max={project.quote.durationSec}
                    step={0.2}
                    value={project.quote.textEndSec}
                    onChange={(e) =>
                      setProject((p) => ({ ...p, quote: { ...p.quote, textEndSec: Number(e.target.value) || 1 } }))
                    }
                    className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 px-2 font-mono-num text-xs text-zinc-100"
                  />
                </label>

                <label className="space-y-1 text-[11px] text-zinc-400">
                  <span>Posisi Vertikal ({project.quote.textPositionY}%)</span>
                  <input
                    type="range"
                    min={18}
                    max={82}
                    value={project.quote.textPositionY}
                    onChange={(e) =>
                      setProject((p) => ({ ...p, quote: { ...p.quote, textPositionY: Number(e.target.value) } }))
                    }
                    className="w-full accent-amber-500"
                  />
                </label>

                <label className="space-y-1 text-[11px] text-zinc-400">
                  <span>Posisi Horizontal ({project.quote.textPositionX}%)</span>
                  <input
                    type="range"
                    min={25}
                    max={75}
                    value={project.quote.textPositionX}
                    onChange={(e) =>
                      setProject((p) => ({ ...p, quote: { ...p.quote, textPositionX: Number(e.target.value) } }))
                    }
                    className="w-full accent-amber-500"
                  />
                </label>

                <label className="flex items-center gap-2 text-[11px] text-zinc-300">
                  <input
                    type="color"
                    value={project.quote.textColor}
                    onChange={(e) =>
                      setProject((p) => ({ ...p, quote: { ...p.quote, textColor: e.target.value } }))
                    }
                    className="h-7 w-7 rounded border border-zinc-700 bg-transparent"
                  />
                  <span>Warna Teks</span>
                </label>

                <label className="flex items-center gap-2 text-[11px] text-zinc-300">
                  <input
                    type="color"
                    value={project.quote.accentColor}
                    onChange={(e) =>
                      setProject((p) => ({ ...p, quote: { ...p.quote, accentColor: e.target.value } }))
                    }
                    className="h-7 w-7 rounded border border-zinc-700 bg-transparent"
                  />
                  <span>Warna Aksen</span>
                </label>
              </div>

              <div className="space-y-2 border-t border-zinc-800/70 pt-3">
                <div className="text-[11px] font-medium text-zinc-300">Efek Latar & Warna</div>
                <select
                  aria-label="Preset warna quote"
                  value={project.quote.colorPreset}
                  onChange={(e) =>
                    setProject((p) => ({
                      ...p,
                      quote: { ...p.quote, colorPreset: e.target.value as ColorPresetId },
                    }))
                  }
                  className="h-8 w-full rounded-md border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100"
                >
                  {COLOR_PRESET_META.map((cp) => (
                    <option key={cp.id} value={cp.id}>
                      {cp.label}
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Blur ({project.quote.bgBlur}px)</span>
                    <input
                      type="range"
                      min={0}
                      max={18}
                      value={project.quote.bgBlur}
                      onChange={(e) =>
                        setProject((p) => ({ ...p, quote: { ...p.quote, bgBlur: Number(e.target.value) } }))
                      }
                      className="w-full accent-amber-500"
                    />
                  </label>
                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Cahaya ({project.quote.bgBrightness}%)</span>
                    <input
                      type="range"
                      min={25}
                      max={130}
                      value={project.quote.bgBrightness}
                      onChange={(e) =>
                        setProject((p) => ({ ...p, quote: { ...p.quote, bgBrightness: Number(e.target.value) } }))
                      }
                      className="w-full accent-amber-500"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-[11px] text-zinc-300">
                    <input
                      type="checkbox"
                      checked={project.quote.italic}
                      onChange={(e) =>
                        setProject((p) => ({ ...p, quote: { ...p.quote, italic: e.target.checked } }))
                      }
                      className="accent-amber-500"
                    />
                    <span>Miring (Italic)</span>
                  </label>
                  <label className="flex items-center gap-2 text-[11px] text-zinc-300">
                    <input
                      type="checkbox"
                      checked={project.quote.kenBurns}
                      onChange={(e) =>
                        setProject((p) => ({ ...p, quote: { ...p.quote, kenBurns: e.target.checked } }))
                      }
                      className="accent-amber-500"
                    />
                    <span>Gerak Sinema</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* STORY MODE EDITOR */}
          {project.mode === "story" && activeScene && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-100">
                  Editor Scene ({project.story.scenes.findIndex((s) => s.id === activeScene.id) + 1}/
                  {project.story.scenes.length})
                </h2>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Geser scene ke kiri"
                    onClick={() =>
                      handleMoveScene(
                        project.story.scenes.findIndex((s) => s.id === activeScene.id),
                        -1,
                      )
                    }
                    className="flex h-7 w-7 items-center justify-center rounded border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Geser scene ke kanan"
                    onClick={() =>
                      handleMoveScene(
                        project.story.scenes.findIndex((s) => s.id === activeScene.id),
                        1,
                      )
                    }
                    className="flex h-7 w-7 items-center justify-center rounded border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Duplikasi scene"
                    onClick={() => handleDuplicateScene(activeScene)}
                    className="flex h-7 w-7 items-center justify-center rounded border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Hapus scene"
                    onClick={() => handleDeleteScene(activeScene.id)}
                    className="flex h-7 w-7 items-center justify-center rounded border border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-red-500/60 hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <MediaPickerControl
                label="Media Scene Ini"
                value={activeScene.media}
                projectImageName={projectBgImageName}
                projectVideoName={projectBgVideoName}
                onSelect={(media) => updateScene(activeScene.id, { media })}
                onUploadFile={(f) =>
                  handleUploadMedia(f, (media) => updateScene(activeScene.id, { media }))
                }
              />

              <div className="space-y-2 border-t border-zinc-800/70 pt-3">
                <label className="block space-y-1 text-[11px] text-zinc-400">
                  <span>Judul Scene</span>
                  <input
                    type="text"
                    value={activeScene.title}
                    onChange={(e) => updateScene(activeScene.id, { title: e.target.value })}
                    className="h-8.5 w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                  />
                </label>

                <label className="block space-y-1 text-[11px] text-zinc-400">
                  <span>Text Overlay Utama</span>
                  <textarea
                    rows={2}
                    value={activeScene.overlayText}
                    onChange={(e) => updateScene(activeScene.id, { overlayText: e.target.value })}
                    className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100"
                  />
                </label>

                <label className="block space-y-1 text-[11px] text-zinc-400">
                  <span>Subtitle</span>
                  <textarea
                    rows={2}
                    value={activeScene.subtitle}
                    onChange={(e) => updateScene(activeScene.id, { subtitle: e.target.value })}
                    className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Durasi Scene ({activeScene.durationSec} dtk)</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      step={0.5}
                      value={activeScene.durationSec}
                      onChange={(e) =>
                        updateScene(activeScene.id, {
                          durationSec: Math.max(1, Math.min(30, Number(e.target.value) || 4)),
                        })
                      }
                      className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 px-2 font-mono-num text-xs text-zinc-100"
                    />
                  </label>

                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Transisi Masuk</span>
                    <select
                      value={activeScene.transition}
                      onChange={(e) =>
                        updateScene(activeScene.id, {
                          transition: e.target.value as SceneTransitionType,
                        })
                      }
                      className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100"
                    >
                      {TRANSITION_OPTIONS.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Animasi Teks</span>
                    <select
                      value={activeScene.textAnimation}
                      onChange={(e) =>
                        updateScene(activeScene.id, {
                          textAnimation: e.target.value as TextAnimationType,
                        })
                      }
                      className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100"
                    >
                      {TEXT_ANIMATION_OPTIONS.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Color Grade</span>
                    <select
                      value={activeScene.colorPreset}
                      onChange={(e) =>
                        updateScene(activeScene.id, {
                          colorPreset: e.target.value as ColorPresetId,
                        })
                      }
                      className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100"
                    >
                      {COLOR_PRESET_META.map((cp) => (
                        <option key={cp.id} value={cp.id}>
                          {cp.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="flex items-center gap-2 pt-1 text-[11px] text-zinc-300">
                  <input
                    type="checkbox"
                    checked={project.story.showSceneTitles}
                    onChange={(e) =>
                      setProject((p) => ({
                        ...p,
                        story: { ...p.story, showSceneTitles: e.target.checked },
                      }))
                    }
                    className="accent-amber-500"
                  />
                  <span>Tampilkan judul scene di sudut kiri atas</span>
                </label>
              </div>
            </div>
          )}

          {/* MOOD MODE EDITOR */}
          {project.mode === "mood" && (
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-zinc-100">Editor Music Mood Video</h2>

              <MediaPickerControl
                value={project.mood.media}
                projectImageName={projectBgImageName}
                projectVideoName={projectBgVideoName}
                onSelect={(media) => setProject((p) => ({ ...p, mood: { ...p.mood, media } }))}
                onUploadFile={(f) =>
                  handleUploadMedia(f, (media) =>
                    setProject((p) => ({ ...p, mood: { ...p.mood, media } })),
                  )
                }
              />

              <div className="space-y-2 border-t border-zinc-800/70 pt-3">
                <label className="block space-y-1 text-[11px] text-zinc-400">
                  <span>Judul Mood / Lagu</span>
                  <input
                    type="text"
                    value={project.mood.titleText}
                    onChange={(e) =>
                      setProject((p) => ({ ...p, mood: { ...p.mood, titleText: e.target.value } }))
                    }
                    className="h-8.5 w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                  />
                </label>

                <label className="block space-y-1 text-[11px] text-zinc-400">
                  <span>Subjudul Suasana</span>
                  <input
                    type="text"
                    value={project.mood.subtitleText}
                    onChange={(e) =>
                      setProject((p) => ({ ...p, mood: { ...p.mood, subtitleText: e.target.value } }))
                    }
                    className="h-8.5 w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Color Grading</span>
                    <select
                      value={project.mood.colorPreset}
                      onChange={(e) =>
                        setProject((p) => ({
                          ...p,
                          mood: { ...p.mood, colorPreset: e.target.value as ColorPresetId },
                        }))
                      }
                      className="h-8 w-full rounded border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100"
                    >
                      {COLOR_PRESET_META.map((cp) => (
                        <option key={cp.id} value={cp.id}>
                          {cp.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Durasi ({project.mood.durationSec} dtk)</span>
                    <input
                      type="range"
                      min={5}
                      max={60}
                      value={project.mood.durationSec}
                      onChange={(e) => {
                        const d = Number(e.target.value);
                        setProject((p) => ({
                          ...p,
                          mood: { ...p.mood, durationSec: d, textEndSec: Math.min(d, Math.max(2, p.mood.textEndSec)) },
                        }));
                      }}
                      className="mt-2 w-full accent-amber-500"
                    />
                  </label>

                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Brightness ({project.mood.brightness}%)</span>
                    <input
                      type="range"
                      min={30}
                      max={140}
                      value={project.mood.brightness}
                      onChange={(e) =>
                        setProject((p) => ({ ...p, mood: { ...p.mood, brightness: Number(e.target.value) } }))
                      }
                      className="w-full accent-amber-500"
                    />
                  </label>

                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Contrast ({project.mood.contrast}%)</span>
                    <input
                      type="range"
                      min={60}
                      max={160}
                      value={project.mood.contrast}
                      onChange={(e) =>
                        setProject((p) => ({ ...p, mood: { ...p.mood, contrast: Number(e.target.value) } }))
                      }
                      className="w-full accent-amber-500"
                    />
                  </label>

                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Saturation ({project.mood.saturation}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={180}
                      value={project.mood.saturation}
                      onChange={(e) =>
                        setProject((p) => ({ ...p, mood: { ...p.mood, saturation: Number(e.target.value) } }))
                      }
                      className="w-full accent-amber-500"
                    />
                  </label>

                  <label className="space-y-1 text-[11px] text-zinc-400">
                    <span>Blur ({project.mood.bgBlur}px)</span>
                    <input
                      type="range"
                      min={0}
                      max={18}
                      value={project.mood.bgBlur}
                      onChange={(e) =>
                        setProject((p) => ({ ...p, mood: { ...p.mood, bgBlur: Number(e.target.value) } }))
                      }
                      className="w-full accent-amber-500"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-2 pt-2 text-[11px] text-zinc-300">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={project.mood.letterbox}
                      onChange={(e) =>
                        setProject((p) => ({ ...p, mood: { ...p.mood, letterbox: e.target.checked } }))
                      }
                      className="accent-amber-500"
                    />
                    <span>Letterbox Sinema</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={project.mood.lightLeak}
                      onChange={(e) =>
                        setProject((p) => ({ ...p, mood: { ...p.mood, lightLeak: e.target.checked } }))
                      }
                      className="accent-amber-500"
                    />
                    <span>Light Leak Hangat</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={project.mood.slowZoom}
                      onChange={(e) =>
                        setProject((p) => ({ ...p, mood: { ...p.mood, slowZoom: e.target.checked } }))
                      }
                      className="accent-amber-500"
                    />
                    <span>Slow Zoom</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Shared FX Studio Panel (20 Bg Color, 30 Particles, 30 Video Effects, 30 Filters, 30 Stickers) */}
          <EmotionalFxPanel fx={fx} onChange={updateFx} />
        </aside>
        </div>
      </div>

      {/* Export & Real-Time Record Modal (mirrors Music Visualizer workflow) */}
      <EmotionalExportModal
        open={exportModalOpen}
        project={project}
        exportMode={exportMode}
        onChangeMode={setExportMode}
        capabilities={exportCapabilities}
        visualDuration={visualDuration}
        hasAudio={Boolean(activeAudioFile)}
        audioName={project.audio.name || activeAudioFile?.name || null}
        isExporting={isExporting}
        activeRunMode={activeRunMode}
        exportProgress={exportProgress}
        exportError={exportError}
        downloadUrl={downloadUrl}
        downloadInfo={downloadInfo}
        hasValidCachedRender={hasValidCachedRender}
        onStartExport={(mode, force) => void handleRunExport(mode, force)}
        onStopEarly={() => stopEarlyAbortRef.current?.abort()}
        onCancel={() => exportAbortRef.current?.abort()}
        onClose={() => setExportModalOpen(false)}
      />
    </div>
  );
}
