import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StudioAudioEngine } from "./audio/audioEngine";
import { VisualizerRenderer } from "./canvas/renderVisualizer";
import { ControlSidebar } from "./components/ControlSidebar";
import { ExportModal } from "./components/ExportModal";
import { FullscreenGate } from "./components/FullscreenGate";
import { GuideModal } from "./components/GuideModal";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { OpeningAnimation } from "./components/OpeningAnimation";
import { PreviewStage } from "./components/PreviewStage";
import { TopBar } from "./components/TopBar";
import {
  DEFAULT_LOGO_URL,
  DEFAULT_STUDIO_STATE,
  QUICK_PRESETS,
} from "./constants/presets";
import { applyStudioTheme, THEME_ACCENTS } from "./constants/themes";
import { fixRecordedVideoDuration } from "./utils/videoDurationFix";
import {
  exportVideoFastBackground,
  isFastWebCodecsSupported,
  type FastExportProgress,
} from "./utils/fastVideoExport";
import {
  clearAllStudioStorage,
  deleteMediaBlob,
  deleteNamedLibraryProject,
  listNamedLibraryProjects,
  loadMediaBlob,
  loadNamedLibraryProject,
  loadProjectSnapshot,
  saveMediaBlob,
  saveNamedLibraryProject,
  saveProjectSnapshot,
  type SavedLibraryProject,
} from "./utils/studioStorage";
import { formatTime } from "./utils/lrc";
import type {
  AudioMeterLevels,
  ExportSettings,
  LyricLine,
  QuickPresetId,
  SidebarTab,
  StudioState,
} from "./types/studio";
import {
  findActiveLyricIndex,
  hasLrcTimestamps,
  parseLrc,
  plainTextToDraftLyrics,
  serializeLrc,
  setLineTimeExact,
  shiftAllLyrics,
  shiftLineTime,
  stripToPlainText,
  updateLyricLineText,
} from "./utils/lrc";
import {
  getExportAudioBitrate,
  getExportBitrate,
  getExportDimensions,
} from "./utils/visualizerMath";

const STORAGE_KEY = "ty-visualizer-studio-v2";

function sanitizeStudioState(raw: unknown): StudioState {
  if (!raw || typeof raw !== "object") return DEFAULT_STUDIO_STATE;
  const parsed = raw as Partial<StudioState>;
  return {
    ...DEFAULT_STUDIO_STATE,
    ...parsed,
    // Guard against stale blob/custom media presets on fresh reload
    bgPreset:
      parsed.bgPreset === "custom_image" || parsed.bgPreset === "custom_video"
        ? DEFAULT_STUDIO_STATE.bgPreset
        : (parsed.bgPreset ?? DEFAULT_STUDIO_STATE.bgPreset),
    // Upgrade legacy default artist name automatically
    artistName:
      parsed.artistName === "Aruna Akustik"
        ? "TY MUSIC STUDIO"
        : (parsed.artistName ?? DEFAULT_STUDIO_STATE.artistName),
    // Ensure array shapes for 10-band EQ and metronome accents stay valid
    eqBands10:
      Array.isArray(parsed.eqBands10) && parsed.eqBands10.length === 10
        ? (parsed.eqBands10.map((v) =>
            typeof v === "number" && Number.isFinite(v) ? v : 0
          ) as [number, number, number, number, number, number, number, number, number, number])
        : DEFAULT_STUDIO_STATE.eqBands10,
    metroAccents:
      Array.isArray(parsed.metroAccents) && parsed.metroAccents.length >= 1
        ? parsed.metroAccents.map((v) => (typeof v === "number" && Number.isFinite(v) ? v : 1))
        : DEFAULT_STUDIO_STATE.metroAccents,
    themeMode:
      parsed.themeMode === "light" || parsed.themeMode === "dark"
        ? parsed.themeMode
        : DEFAULT_STUDIO_STATE.themeMode,
    themeAccent: THEME_ACCENTS.some((t) => t.id === parsed.themeAccent)
      ? (parsed.themeAccent as StudioState["themeAccent"])
      : DEFAULT_STUDIO_STATE.themeAccent,
    bgBeatMotion: parsed.bgBeatMotion ?? DEFAULT_STUDIO_STATE.bgBeatMotion,
    logoBeatMotion: parsed.logoBeatMotion ?? DEFAULT_STUDIO_STATE.logoBeatMotion,
    beatMotionIntensity:
      typeof parsed.beatMotionIntensity === "number" && Number.isFinite(parsed.beatMotionIntensity)
        ? parsed.beatMotionIntensity
        : DEFAULT_STUDIO_STATE.beatMotionIntensity,
    beatSensitivity:
      typeof parsed.beatSensitivity === "number" && Number.isFinite(parsed.beatSensitivity)
        ? parsed.beatSensitivity
        : DEFAULT_STUDIO_STATE.beatSensitivity,
    showCenterEmblem:
      typeof parsed.showCenterEmblem === "boolean"
        ? parsed.showCenterEmblem
        : DEFAULT_STUDIO_STATE.showCenterEmblem,
    showSocialBadges:
      typeof parsed.showSocialBadges === "boolean"
        ? parsed.showSocialBadges
        : DEFAULT_STUDIO_STATE.showSocialBadges,
    socialInstagram: typeof parsed.socialInstagram === "string" ? parsed.socialInstagram : "",
    socialTiktok: typeof parsed.socialTiktok === "string" ? parsed.socialTiktok : "",
    socialFacebook: typeof parsed.socialFacebook === "string" ? parsed.socialFacebook : "",
    socialYoutube: typeof parsed.socialYoutube === "string" ? parsed.socialYoutube : "",
    socialBadgeLayout:
      parsed.socialBadgeLayout === "row" || parsed.socialBadgeLayout === "stack"
        ? parsed.socialBadgeLayout
        : DEFAULT_STUDIO_STATE.socialBadgeLayout,
    socialBadgeSize:
      typeof parsed.socialBadgeSize === "number" && Number.isFinite(parsed.socialBadgeSize)
        ? parsed.socialBadgeSize
        : DEFAULT_STUDIO_STATE.socialBadgeSize,
    particleUseThemeColor:
      typeof parsed.particleUseThemeColor === "boolean"
        ? parsed.particleUseThemeColor
        : DEFAULT_STUDIO_STATE.particleUseThemeColor,
    lyricBackdropTheme:
      parsed.lyricBackdropTheme === "light" || parsed.lyricBackdropTheme === "dark"
        ? parsed.lyricBackdropTheme
        : DEFAULT_STUDIO_STATE.lyricBackdropTheme,
    lyricSize:
      typeof parsed.lyricSize === "number" && Number.isFinite(parsed.lyricSize)
        ? Math.max(18, Math.min(75, parsed.lyricSize))
        : DEFAULT_STUDIO_STATE.lyricSize,
  };
}

function loadSavedState(): StudioState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STUDIO_STATE;
    return sanitizeStudioState(JSON.parse(raw));
  } catch {
    return DEFAULT_STUDIO_STATE;
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Gagal membaca file audio."));
    reader.readAsDataURL(file);
  });
}

function chooseSupportedVideoFormat(): { mimeType: string; ext: "mp4" | "webm"; isNativeMp4: boolean } {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return { mimeType: "", ext: "mp4", isNativeMp4: false };
  }
  const mp4Candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4;codecs=h264,aac",
    "video/mp4;codecs=avc1.42E01E",
    "video/mp4",
  ];
  for (const mime of mp4Candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return { mimeType: mime, ext: "mp4", isNativeMp4: true };
    }
  }
  const webmCandidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  for (const mime of webmCandidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return { mimeType: mime, ext: "webm", isNativeMp4: false };
    }
  }
  return { mimeType: "", ext: "webm", isNativeMp4: false };
}

export default function App() {
  const [state, setState] = useState<StudioState>(() => loadSavedState());
  const [activeTab, setActiveTab] = useState<SidebarTab>("visual");

  // Media names & state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioName, setAudioName] = useState<string>("");
  const [bgImageName, setBgImageName] = useState<string>("");
  const [bgVideoName, setBgVideoName] = useState<string>("");
  const [logoName, setLogoName] = useState<string>("");

  // Playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolume] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [fpsDisplay, setFpsDisplay] = useState<number>(60);
  const [meterLevels, setMeterLevels] = useState<AudioMeterLevels>({
    bass: 0,
    vocal: 0,
    treble: 0,
    peakL: 0,
    peakR: 0,
    compReductionDb: 0,
  });

  // Metronome runtime state
  const [isMetroPlaying, setIsMetroPlaying] = useState<boolean>(false);
  const [activeBeat, setActiveBeat] = useState<number>(-1);

  // Mandatory Fullscreen state
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== "undefined" ? Boolean(document.fullscreenElement) : false
  );
  const [fsDismissed, setFsDismissed] = useState<boolean>(false);
  const [fsFallbackAllowed, setFsFallbackAllowed] = useState<boolean>(false);
  const [showOpening, setShowOpening] = useState<boolean>(true);
  const [openingKey, setOpeningKey] = useState<number>(0);
  const [openingSoundFile, setOpeningSoundFile] = useState<File | null>(null);
  const [openingSoundName, setOpeningSoundName] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);

  // Lyrics state
  const [rawLyricsText, setRawLyricsText] = useState<string>("");
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);

  // AI Sync state
  const [aiStatus, setAiStatus] = useState<
    "idle" | "converting" | "analyzing" | "success" | "error"
  >("idle");
  const [aiMessage, setAiMessage] = useState<string | null>(null);

  // Export Video state
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [exportMinimized, setExportMinimized] = useState<boolean>(false);
  const [exportSettings, setExportSettings] = useState<ExportSettings>({
    resolution: "1080p",
    fps: 60,
    speedMode: "fast",
  });
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [fastExportProgress, setFastExportProgress] = useState<FastExportProgress | null>(null);
  const [recordingElapsed, setRecordingElapsed] = useState<number>(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadBlob, setDownloadBlob] = useState<Blob | null>(null);
  const [recordedDuration, setRecordedDuration] = useState<number>(0);
  const [downloadFilename, setDownloadFilename] = useState<string>("ty-visualizer.mp4");
  const [exportError, setExportError] = useState<string | null>(null);
  const videoFormatSupport = useMemo(() => chooseSupportedVideoFormat(), []);
  const fastExportSupported = useMemo(() => isFastWebCodecsSupported(), []);

  // Persistent IndexedDB Save Status & Named Library
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [savedProjects, setSavedProjects] = useState<SavedLibraryProject[]>([]);

  // Toast notice
  const [toast, setToast] = useState<string | null>(null);

  // Imperative refs for smooth 60fps canvas loop
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioEngineRef = useRef<StudioAudioEngine | null>(null);
  const rendererRef = useRef<VisualizerRenderer | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const logoImageRef = useRef<HTMLImageElement | null>(null);
  const defaultLogoImageRef = useRef<HTMLImageElement | null>(null);
  const bgImageFileRef = useRef<File | null>(null);
  const bgVideoFileRef = useRef<File | null>(null);
  const logoFileRef = useRef<File | null>(null);
  const audioFileRef = useRef<File | null>(null);
  const hasHydratedRef = useRef<boolean>(false);
  const fastExportAbortRef = useRef<AbortController | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  const stateRef = useRef<StudioState>(state);
  const showOpeningRef = useRef<boolean>(showOpening);
  const lyricsRef = useRef<LyricLine[]>(lyrics);
  const isRecordingRef = useRef<boolean>(false);
  const exportSettingsRef = useRef<ExportSettings>(exportSettings);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const recordSongStartTimeRef = useRef<number>(0);
  const isCountingInRef = useRef<boolean>(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    showOpeningRef.current = showOpening;
  }, [showOpening]);

  useEffect(() => {
    lyricsRef.current = lyrics;
  }, [lyrics]);

  useEffect(() => {
    exportSettingsRef.current = exportSettings;
  }, [exportSettings]);

  useEffect(() => {
    audioFileRef.current = audioFile;
  }, [audioFile]);

  // Apply light/dark theme mode + 14-color accent palette across studio CSS tokens
  useEffect(() => {
    applyStudioTheme(state.themeMode, state.themeAccent);
  }, [state.themeMode, state.themeAccent]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  // Track & clean object URLs on unmount
  const registerUrl = (url: string) => {
    objectUrlsRef.current.push(url);
    return url;
  };

  useEffect(() => {
    const engine = new StudioAudioEngine();
    audioEngineRef.current = engine;
    rendererRef.current = new VisualizerRenderer();

    // Preload uploaded metallic TY monogram logo as default canvas logo/emblem
    const defLogo = new Image();
    defLogo.crossOrigin = "anonymous";
    defLogo.src = DEFAULT_LOGO_URL;
    defaultLogoImageRef.current = defLogo;

    const unsubscribeBeat = engine.onMetronomeBeat((beatIndex) => {
      setActiveBeat(beatIndex);
    });

    return () => {
      unsubscribeBeat();
      engine.dispose();
      bgVideoRef.current?.pause();
      for (const u of objectUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
    };
  }, []);

  // Mandatory auto-fullscreen attempt on app open + live listener
  // Skips gate automatically when already running as an installed standalone PWA or on iOS without Fullscreen API
  useEffect(() => {
    const isStandaloneApp =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

    const rootEl = document.documentElement;
    const supportsFullscreen = typeof rootEl.requestFullscreen === "function";

    if (isStandaloneApp || !supportsFullscreen) {
      setFsFallbackAllowed(true);
      setFsDismissed(true);
    }

    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (active) {
        setFsDismissed(true);
      } else if (!isStandaloneApp && supportsFullscreen) {
        setFsDismissed(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);

    if (!isStandaloneApp && !document.fullscreenElement && supportsFullscreen) {
      rootEl
        .requestFullscreen()
        .then(() => {
          setIsFullscreen(true);
          setFsDismissed(true);
        })
        .catch(() => {
          setFsFallbackAllowed(true);
        });
    }

    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
    };
  }, []);

  // Keep analyser settings synced
  useEffect(() => {
    audioEngineRef.current?.setFftSize(state.fftSize);
  }, [state.fftSize]);

  useEffect(() => {
    audioEngineRef.current?.setSmoothing(state.smoothing);
  }, [state.smoothing]);

  useEffect(() => {
    audioEngineRef.current?.setVolume(isMuted ? 0 : volume);
  }, [volume, isMuted]);

  useEffect(() => {
    audioEngineRef.current?.setPlaybackRate(playbackRate);
  }, [playbackRate]);

  // Keep Mixer, 10-Band EQ, Compressor, Reverb & Delay DSP synced
  useEffect(() => {
    audioEngineRef.current?.setMixerConfig({
      bypassFx: state.mixerBypassFx,
      preGainDb: state.mixerPreGainDb,
      pan: state.mixerPan,
      stereoWidth: state.mixerStereoWidth,
      eqEnabled: state.eqEnabled,
      eqBands10: state.eqBands10,
      lowCutHz: state.eqLowCutHz,
      highCutHz: state.eqHighCutHz,
      compEnabled: state.compEnabled,
      compThresholdDb: state.compThresholdDb,
      compRatio: state.compRatio,
      compAttackSec: state.compAttackSec,
      compReleaseSec: state.compReleaseSec,
      reverbEnabled: state.reverbEnabled,
      reverbRoom: state.reverbRoom,
      reverbMix: state.reverbMix,
      delayEnabled: state.delayEnabled,
      delayTimeMs: state.delayTimeMs,
      delayFeedback: state.delayFeedback,
      delayMix: state.delayMix,
    });
  }, [
    state.mixerBypassFx,
    state.mixerPreGainDb,
    state.mixerPan,
    state.mixerStereoWidth,
    state.eqEnabled,
    state.eqBands10,
    state.eqLowCutHz,
    state.eqHighCutHz,
    state.compEnabled,
    state.compThresholdDb,
    state.compRatio,
    state.compAttackSec,
    state.compReleaseSec,
    state.reverbEnabled,
    state.reverbRoom,
    state.reverbMix,
    state.delayEnabled,
    state.delayTimeMs,
    state.delayFeedback,
    state.delayMix,
  ]);

  // Keep Web Audio Metronome synced
  useEffect(() => {
    audioEngineRef.current?.setMetronomeConfig({
      bpm: state.metroBpm,
      timeSig: state.metroTimeSig,
      subdivision: state.metroSubdivision,
      sound: state.metroSound,
      volume: state.metroVolume,
      accents: state.metroAccents,
      includeInExport: state.metroIncludeInExport,
    });
  }, [
    state.metroBpm,
    state.metroTimeSig,
    state.metroSubdivision,
    state.metroSound,
    state.metroVolume,
    state.metroAccents,
    state.metroIncludeInExport,
  ]);

  // Persist user settings smoothly in localStorage (fast fallback) + IndexedDB auto-save
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota failures
    }
  }, [state]);

  // Debounced IndexedDB session auto-save (guarded by hasHydratedRef so mount never wipes saved data)
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    setSaveStatus("saving");
    const timer = window.setTimeout(() => {
      void saveProjectSnapshot({
        state,
        audioName: audioName || null,
        bgImageName: bgImageName || null,
        bgVideoName: bgVideoName || null,
        logoName: logoName || null,
        mediaKeys: {
          audio: Boolean(audioFileRef.current),
          bgImage: Boolean(bgImageFileRef.current),
          bgVideo: Boolean(bgVideoFileRef.current),
          logo: Boolean(logoFileRef.current),
        },
      })
        .then((ts) => {
          setLastSavedAt(ts);
          setSaveStatus("saved");
        })
        .catch(() => {
          setSaveStatus("error");
        });
    }, 420);
    return () => window.clearTimeout(timer);
  }, [state, lyrics, rawLyricsText, audioName, bgImageName, bgVideoName, logoName]);

  // Main Canvas Render Loop
  useEffect(() => {
    let rafId = 0;
    const startTs = performance.now();
    let fpsFrames = 0;
    let fpsLastTs = startTs;
    let uiLastTs = startTs;

    let renderedInitialFrame = false;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (document.hidden && !isRecordingRef.current) return;
      if (showOpeningRef.current && renderedInitialFrame && !isRecordingRef.current) return;
      const canvas = canvasRef.current;
      const engine = audioEngineRef.current;
      const renderer = rendererRef.current;
      if (!canvas || !engine || !renderer) return;
      renderedInitialFrame = true;

      const s = stateRef.current;
      const dims = getExportDimensions(
        s.aspectRatio,
        isRecordingRef.current ? exportSettingsRef.current.resolution : "720p"
      );

      if (canvas.width !== dims.width || canvas.height !== dims.height) {
        canvas.width = dims.width;
        canvas.height = dims.height;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const { freq, time } = engine.getAnalysisData();
      const playing = engine.isPlaying();
      const songTime = engine.getCurrentTime();

      renderer.render({
        ctx,
        width: canvas.width,
        height: canvas.height,
        timeSec: songTime,
        elapsedSec: (now - startTs) / 1000,
        isPlaying: playing,
        freqData: freq,
        timeData: time,
        state: s,
        lyrics: lyricsRef.current,
        bgImageEl: bgImageRef.current,
        bgVideoEl: bgVideoRef.current,
        logoImageEl: logoImageRef.current ?? defaultLogoImageRef.current,
      });

      fpsFrames += 1;
      if (now - fpsLastTs >= 600) {
        const measured = Math.round((fpsFrames * 1000) / (now - fpsLastTs));
        setFpsDisplay(Math.max(1, Math.min(120, measured)));
        fpsFrames = 0;
        fpsLastTs = now;
      }

      // Throttle UI time + audio meter updates to ~10 Hz to avoid unnecessary React re-renders
      if (now - uiLastTs >= 100) {
        setCurrentTime(songTime);
        setDuration(engine.getDuration());
        setIsPlaying(playing);
        setMeterLevels({
          ...renderer.getMeterLevels(),
          ...engine.getStereoMeters(),
        });
        if (isRecordingRef.current) {
          setRecordingElapsed((now - recordStartRef.current) / 1000);
        }
        uiLastTs = now;
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const updateState = useCallback((patch: Partial<StudioState>) => {
    setState((prev) => ({
      ...prev,
      ...patch,
      activePreset: patch.activePreset ?? "custom",
    }));
  }, []);

  const handleApplyPreset = useCallback(
    (presetId: QuickPresetId) => {
      const preset = QUICK_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      setState((prev) => ({
        ...prev,
        ...preset.config,
        activePreset: presetId,
      }));
      showToast(`Preset "${preset.name}" diterapkan`);
    },
    [showToast]
  );

  const handleReset = useCallback(() => {
    setState(DEFAULT_STUDIO_STATE);
    showToast("Pengaturan dikembalikan ke standar Melancholic Slow Rock");
  }, [showToast]);

  const attachAudioFile = useCallback((file: File, options?: { keepTitle?: boolean; silent?: boolean }) => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    const url = registerUrl(URL.createObjectURL(file));
    const el = engine.loadAudioUrl(url);
    el.onloadedmetadata = () => {
      if (Number.isFinite(el.duration)) setDuration(el.duration);
    };
    el.onended = () => {
      setIsPlaying(false);
      if (stateRef.current.metroSyncPlayback) {
        engine.stopMetronome();
        setIsMetroPlaying(false);
        setActiveBeat(-1);
      }
      if (isRecordingRef.current) {
        const recorder = mediaRecorderRef.current;
        if (recorder && recorder.state === "recording") {
          try {
            recorder.requestData();
          } catch {
            // ignore if browser already finalizing
          }
          recorder.stop();
        }
      }
    };

    const cleanTitle = file.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim();
    audioFileRef.current = file;
    setAudioFile(file);
    setAudioName(file.name);
    setCurrentTime(0);
    setIsPlaying(false);
    setAiStatus("idle");
    setAiMessage(null);
    if (!options?.keepTitle && cleanTitle) {
      setState((prev) => ({ ...prev, songTitle: cleanTitle }));
    }
    if (!options?.silent) {
      showToast(`Audio dimuat: ${file.name}`);
    }
  }, [showToast]);

  const handleImportAudio = useCallback(
    (file: File) => {
      attachAudioFile(file);
      void saveMediaBlob("audio", file, file.name).catch(() => {});
    },
    [attachAudioFile]
  );

  const handleImportLyrics = useCallback(
    async (file: File) => {
      const text = await file.text();
      if (hasLrcTimestamps(text)) {
        const parsed = parseLrc(text);
        setLyrics(parsed);
        setRawLyricsText(serializeLrc(parsed));
        showToast(`${parsed.length} baris lirik .LRC dimuat`);
      } else {
        const draft = plainTextToDraftLyrics(text, 5);
        setLyrics(draft);
        setRawLyricsText(serializeLrc(draft));
        showToast("Lirik teks dimuat per baris. Gunakan AI Sync atau Tap to Sync.");
      }
      setActiveTab("lyrics");
    },
    [showToast]
  );

  const handleApplyRawLyrics = useCallback(() => {
    const trimmed = rawLyricsText.trim();
    if (!trimmed) {
      setLyrics([]);
      showToast("Daftar lirik dikosongkan");
      return;
    }
    if (hasLrcTimestamps(trimmed)) {
      const parsed = parseLrc(trimmed);
      setLyrics(parsed);
      setRawLyricsText(serializeLrc(parsed));
      showToast(`${parsed.length} baris lirik LRC diperbarui`);
    } else {
      const draft = plainTextToDraftLyrics(trimmed, 5);
      setLyrics(draft);
      setRawLyricsText(serializeLrc(draft));
      showToast(`${draft.length} baris lirik dikonversi ke draf timestamp`);
    }
  }, [rawLyricsText, showToast]);

  const attachBgImage = useCallback((file: File, silent = false) => {
    const url = registerUrl(URL.createObjectURL(file));
    const img = new Image();
    img.onload = () => {
      bgImageRef.current = img;
      bgImageFileRef.current = file;
      setBgImageName(file.name);
      if (!silent) {
        setState((prev) => ({ ...prev, bgPreset: "custom_image" }));
        showToast(`Background gambar dimuat: ${file.name}`);
      }
    };
    img.src = url;
  }, [showToast]);

  const handleUploadBgImage = useCallback(
    (file: File) => {
      attachBgImage(file, false);
      void saveMediaBlob("bgImage", file, file.name).catch(() => {});
    },
    [attachBgImage]
  );

  const attachBgVideo = useCallback((file: File, silent = false) => {
    const url = registerUrl(URL.createObjectURL(file));
    const video = document.createElement("video");
    video.src = url;
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    video.onloadeddata = () => {
      bgVideoRef.current = video;
      bgVideoFileRef.current = file;
      void video.play().catch(() => {});
      setBgVideoName(file.name);
      if (!silent) {
        setState((prev) => ({ ...prev, bgPreset: "custom_video" }));
        showToast(`Background video dimuat: ${file.name}`);
      }
    };
    video.load();
  }, [showToast]);

  const handleUploadBgVideo = useCallback(
    (file: File) => {
      attachBgVideo(file, false);
      void saveMediaBlob("bgVideo", file, file.name).catch(() => {});
    },
    [attachBgVideo]
  );

  const handleClearBgMedia = useCallback(() => {
    bgVideoRef.current?.pause();
    bgVideoRef.current = null;
    bgImageRef.current = null;
    bgImageFileRef.current = null;
    bgVideoFileRef.current = null;
    setBgImageName("");
    setBgVideoName("");
    void deleteMediaBlob("bgImage");
    void deleteMediaBlob("bgVideo");
    setState((prev) => ({ ...prev, bgPreset: "dusk_gradient" }));
  }, []);

  const attachLogo = useCallback((file: File, silent = false) => {
    const url = registerUrl(URL.createObjectURL(file));
    const img = new Image();
    img.onload = () => {
      logoImageRef.current = img;
      logoFileRef.current = file;
      setLogoName(file.name);
      if (!silent) showToast(`Logo dimuat: ${file.name}`);
    };
    img.src = url;
  }, [showToast]);

  const handleUploadLogo = useCallback(
    (file: File) => {
      attachLogo(file, false);
      void saveMediaBlob("logo", file, file.name).catch(() => {});
    },
    [attachLogo]
  );

  const handleClearLogo = useCallback(() => {
    logoImageRef.current = null;
    logoFileRef.current = null;
    setLogoName("");
    void deleteMediaBlob("logo");
  }, []);

  const handleImportOpeningSound = useCallback((file: File) => {
    setOpeningSoundFile(file);
    setOpeningSoundName(file.name);
    void saveMediaBlob("openingSound", file, file.name).catch(() => {});
    showToast(`Suara opening disimpan: ${file.name}`);
  }, [showToast]);

  const handleClearOpeningSound = useCallback(() => {
    setOpeningSoundFile(null);
    setOpeningSoundName(null);
    void deleteMediaBlob("openingSound");
    showToast("Suara opening dikembalikan ke bawaan studio");
  }, [showToast]);

  const handleReplayOpening = useCallback(() => {
    setOpeningKey((k) => k + 1);
    setShowOpening(true);
  }, []);

  // Hydrate previously edited state, lyrics & uploaded files from IndexedDB once on mount
  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      try {
        const [snapshot, projects, savedOpeningSound] = await Promise.all([
          loadProjectSnapshot(),
          listNamedLibraryProjects(),
          loadMediaBlob("openingSound"),
        ]);
        if (cancelled) return;
        setSavedProjects(projects);
        if (savedOpeningSound) {
          setOpeningSoundFile(savedOpeningSound);
          setOpeningSoundName(savedOpeningSound.name);
        }

        if (snapshot) {
          setLastSavedAt(snapshot.updatedAt);
          setSaveStatus("saved");
          if (snapshot.state) {
            setState(sanitizeStudioState(snapshot.state));
          }

          const [savedAudio, savedBgImg, savedBgVid, savedLogo] = await Promise.all([
            snapshot.mediaKeys?.audio ? loadMediaBlob("audio") : Promise.resolve(null),
            snapshot.mediaKeys?.bgImage ? loadMediaBlob("bgImage") : Promise.resolve(null),
            snapshot.mediaKeys?.bgVideo ? loadMediaBlob("bgVideo") : Promise.resolve(null),
            snapshot.mediaKeys?.logo ? loadMediaBlob("logo") : Promise.resolve(null),
          ]);
          if (cancelled) return;

          if (savedAudio) attachAudioFile(savedAudio, { keepTitle: true, silent: true });
          if (savedBgImg) attachBgImage(savedBgImg, true);
          if (savedBgVid) attachBgVideo(savedBgVid, true);
          if (savedLogo) attachLogo(savedLogo, true);

          if (savedAudio || savedBgImg || savedBgVid || savedLogo) {
            showToast("Sesi & file editan sebelumnya dipulihkan otomatis");
          }
        }

        // Also restore saved lyrics from localStorage fallback if present
        const savedLyricsRaw = window.localStorage.getItem(`${STORAGE_KEY}-lyrics`);
        if (savedLyricsRaw && savedLyricsRaw.trim()) {
          setRawLyricsText(savedLyricsRaw);
          setLyrics(
            hasLrcTimestamps(savedLyricsRaw)
              ? parseLrc(savedLyricsRaw)
              : plainTextToDraftLyrics(savedLyricsRaw, 5)
          );
        }
      } catch {
        // ignore hydration errors
      } finally {
        hasHydratedRef.current = true;
      }
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [attachAudioFile, attachBgImage, attachBgVideo, attachLogo, showToast]);

  useEffect(() => {
    if (!hasHydratedRef.current) return;
    try {
      window.localStorage.setItem(`${STORAGE_KEY}-lyrics`, rawLyricsText);
    } catch {
      // ignore
    }
  }, [rawLyricsText]);

  // Playback handlers
  const handleTogglePlay = useCallback(async () => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    if (!engine.hasAudio()) {
      showToast("Import file audio terlebih dahulu");
      return;
    }
    if (engine.isPlaying()) {
      engine.pause();
      setIsPlaying(false);
      if (stateRef.current.metroSyncPlayback) {
        engine.stopMetronome();
        setIsMetroPlaying(false);
        setActiveBeat(-1);
      }
    } else {
      if (isCountingInRef.current) return;
      const countInBars = stateRef.current.metroCountInBars;
      if (countInBars > 0 && engine.getCurrentTime() < 0.25) {
        isCountingInRef.current = true;
        showToast(`Count-in ${countInBars} bar...`);
        await engine.playCountIn(countInBars);
        isCountingInRef.current = false;
      }
      await engine.play();
      setIsPlaying(true);
      if (stateRef.current.metroSyncPlayback && !engine.isMetronomeRunning()) {
        await engine.startMetronome();
        setIsMetroPlaying(true);
      }
    }
  }, [showToast]);

  const handleToggleMetronome = useCallback(async () => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    if (engine.isMetronomeRunning()) {
      engine.stopMetronome();
      setIsMetroPlaying(false);
      setActiveBeat(-1);
    } else {
      await engine.startMetronome();
      setIsMetroPlaying(true);
    }
  }, []);

  const handleEnterFullscreen = useCallback(() => {
    const rootEl = document.documentElement;
    if (typeof rootEl.requestFullscreen !== "function") {
      setFsFallbackAllowed(true);
      setFsDismissed(true);
      return;
    }
    rootEl
      .requestFullscreen()
      .then(() => {
        setIsFullscreen(true);
        setFsDismissed(true);
      })
      .catch(() => {
        setFsFallbackAllowed(true);
        showToast("Browser membatasi mode layar penuh — Anda dapat melanjutkan di jendela ini");
      });
  }, [showToast]);

  const handleToggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      handleEnterFullscreen();
    }
  }, [handleEnterFullscreen]);

  const handleSkip = useCallback((delta: number) => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    const next = engine.getCurrentTime() + delta;
    engine.seek(next);
    setCurrentTime(engine.getCurrentTime());
  }, []);

  const handleSeek = useCallback((timeSec: number) => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    engine.seek(timeSec);
    setCurrentTime(engine.getCurrentTime());
  }, []);

  // Lyric Fine-Tuning handlers
  const handleShiftLine = useCallback((id: string, delta: number) => {
    setLyrics((prev) => {
      const updated = shiftLineTime(prev, id, delta);
      setRawLyricsText(serializeLrc(updated));
      return updated;
    });
  }, []);

  const handleTapSyncLine = useCallback((id: string) => {
    const nowTime = audioEngineRef.current?.getCurrentTime() ?? 0;
    setLyrics((prev) => {
      const updated = setLineTimeExact(prev, id, nowTime);
      setRawLyricsText(serializeLrc(updated));
      return updated;
    });
  }, []);

  const handleDeleteLine = useCallback((id: string) => {
    setLyrics((prev) => {
      const updated = prev.filter((line) => line.id !== id);
      setRawLyricsText(serializeLrc(updated));
      return updated;
    });
  }, []);

  const handleEditLineText = useCallback((id: string, nextText: string) => {
    setLyrics((prev) => {
      const updated = updateLyricLineText(prev, id, nextText);
      setRawLyricsText(serializeLrc(updated));
      return updated;
    });
  }, []);

  const handleGlobalOffset = useCallback(
    (offset: number) => {
      setLyrics((prev) => {
        const updated = shiftAllLyrics(prev, offset);
        setRawLyricsText(serializeLrc(updated));
        return updated;
      });
      showToast(`Semua timestamp digeser ${offset > 0 ? "+" : ""}${offset.toFixed(1)}s`);
    },
    [showToast]
  );

  const handleDownloadLrc = useCallback(() => {
    if (lyrics.length === 0) return;
    const content = serializeLrc(lyrics);
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const safeName = (state.songTitle || "lyrics").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeName}.lrc`;
    a.click();
    URL.revokeObjectURL(url);
  }, [lyrics, state.songTitle]);

  // Studio PNG Snapshot Capture
  const handleSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const slug = (stateRef.current.songTitle || "ty-visualizer")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-snapshot.png`;
    a.click();
    showToast("Snapshot PNG berhasil disimpan");
  }, [showToast]);

  // Save / Load Studio Project JSON
  const handleSaveProject = useCallback(() => {
    const payload = {
      version: 2,
      savedAt: new Date().toISOString(),
      state,
      rawLyricsText,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const slug = (state.songTitle || "ty-project").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Proyek studio (.json) berhasil disimpan");
  }, [state, rawLyricsText, showToast]);

  const handleSaveNamedProject = useCallback(
    async (name: string) => {
      try {
        await saveNamedLibraryProject({
          name,
          state: stateRef.current,
          files: {
            audio: audioFileRef.current,
            bgImage: bgImageFileRef.current,
            bgVideo: bgVideoFileRef.current,
            logo: logoFileRef.current,
          },
        });
        const list = await listNamedLibraryProjects();
        setSavedProjects(list);
        showToast(`Proyek "${name}" tersimpan di browser`);
      } catch {
        showToast("Gagal menyimpan proyek ke penyimpanan browser");
      }
    },
    [showToast]
  );

  const handleOpenNamedProject = useCallback(
    async (id: string) => {
      try {
        const loaded = await loadNamedLibraryProject(id);
        if (!loaded) {
          showToast("Proyek tidak ditemukan");
          return;
        }
        setState((prev) => ({ ...prev, ...loaded.summary.state }));
        if (loaded.files.audio) {
          attachAudioFile(loaded.files.audio, { keepTitle: true, silent: true });
          void saveMediaBlob("audio", loaded.files.audio, loaded.files.audio.name).catch(() => {});
        }
        if (loaded.files.bgImage) {
          attachBgImage(loaded.files.bgImage, true);
          void saveMediaBlob("bgImage", loaded.files.bgImage, loaded.files.bgImage.name).catch(() => {});
        }
        if (loaded.files.bgVideo) {
          attachBgVideo(loaded.files.bgVideo, true);
          void saveMediaBlob("bgVideo", loaded.files.bgVideo, loaded.files.bgVideo.name).catch(() => {});
        }
        if (loaded.files.logo) {
          attachLogo(loaded.files.logo, true);
          void saveMediaBlob("logo", loaded.files.logo, loaded.files.logo.name).catch(() => {});
        }
        showToast(`Proyek "${loaded.summary.name}" dibuka`);
      } catch {
        showToast("Gagal membuka proyek");
      }
    },
    [attachAudioFile, attachBgImage, attachBgVideo, attachLogo, showToast]
  );

  const handleDeleteNamedProject = useCallback(
    async (id: string) => {
      await deleteNamedLibraryProject(id);
      const list = await listNamedLibraryProjects();
      setSavedProjects(list);
      showToast("Proyek dihapus dari penyimpanan browser");
    },
    [showToast]
  );

  const handleClearBrowserData = useCallback(async () => {
    await clearAllStudioStorage();
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(`${STORAGE_KEY}-lyrics`);
    setSavedProjects([]);
    setLastSavedAt(null);
    setSaveStatus("idle");
    handleClearBgMedia();
    handleClearLogo();
    setState(DEFAULT_STUDIO_STATE);
    setLyrics([]);
    setRawLyricsText("");
    showToast("Semua data tersimpan di browser telah dibersihkan");
  }, [handleClearBgMedia, handleClearLogo, showToast]);

  const handleLoadProject = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as {
          state?: Partial<StudioState>;
          rawLyricsText?: string;
        };
        if (parsed.state && typeof parsed.state === "object") {
          setState((prev) => ({
            ...prev,
            ...parsed.state,
            bgPreset:
              parsed.state?.bgPreset === "custom_image" ||
              parsed.state?.bgPreset === "custom_video"
                ? prev.bgPreset
                : (parsed.state?.bgPreset ?? prev.bgPreset),
          }));
        }
        if (typeof parsed.rawLyricsText === "string") {
          setRawLyricsText(parsed.rawLyricsText);
          setLyrics(
            hasLrcTimestamps(parsed.rawLyricsText)
              ? parseLrc(parsed.rawLyricsText)
              : plainTextToDraftLyrics(parsed.rawLyricsText, 5)
          );
        }
        showToast(`Proyek dimuat: ${file.name}`);
      } catch {
        showToast("File proyek tidak valid");
      }
    },
    [showToast]
  );

  // Studio Keyboard Shortcuts (Space play/pause, Arrows seek, M mute, T tap-sync)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      if (ev.code === "Space") {
        ev.preventDefault();
        void handleTogglePlay();
      } else if (ev.code === "ArrowLeft") {
        ev.preventDefault();
        handleSkip(-5);
      } else if (ev.code === "ArrowRight") {
        ev.preventDefault();
        handleSkip(5);
      } else if (ev.key.toLowerCase() === "m") {
        setIsMuted((m) => !m);
      } else if (ev.key.toLowerCase() === "f") {
        handleToggleFullscreen();
      } else if (ev.key.toLowerCase() === "t") {
        const list = lyricsRef.current;
        if (list.length === 0) return;
        const nowTime = audioEngineRef.current?.getCurrentTime() ?? 0;
        const active = findActiveLyricIndex(list, nowTime);
        const targetIdx = Math.min(list.length - 1, active + 1);
        handleTapSyncLine(list[targetIdx].id);
        showToast(`Tap Sync baris #${targetIdx + 1}`);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleTogglePlay, handleSkip, handleTapSyncLine, handleToggleFullscreen, showToast]);

  // AI Auto-Sync & Transcription via secure backend route
  const handleRunAiSync = useCallback(
    async (mode: "transcribe" | "guided", wordLevel = true) => {
      if (!audioFile) {
        setAiStatus("error");
        setAiMessage(
          "Belum ada file audio yang diunggah. Klik 'Import Audio' di bar atas terlebih dahulu."
        );
        return;
      }

      if (audioFile.size > 14 * 1024 * 1024) {
        setAiStatus("error");
        setAiMessage(
          "Ukuran file audio melebihi 14 MB. Gunakan file MP3/M4A yang lebih ringkas."
        );
        return;
      }

      const plainLyrics = stripToPlainText(rawLyricsText);
      if (mode === "guided" && !plainLyrics) {
        setAiStatus("error");
        setAiMessage("Tempelkan teks lirik Anda di kotak editor terlebih dahulu untuk mode Guided Sync.");
        return;
      }

      try {
        setAiStatus("converting");
        setAiMessage("Mengonversi audio...");
        const audioBase64 = await fileToBase64(audioFile);

        setAiStatus("analyzing");
        setAiMessage(
          wordLevel
            ? "Menganalisis vokal per kata dengan Gemini AI..."
            : "Menganalisis vokal dengan Gemini AI..."
        );
        const response = await fetch("/api/lyrics/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audioBase64,
            mimeType: audioFile.type || "",
            fileName: audioFile.name,
            mode,
            wordLevel,
            lyricsText: mode === "guided" ? plainLyrics : undefined,
            duration: audioEngineRef.current?.getDuration() ?? undefined,
          }),
        });

        const payload = (await response.json()) as {
          lrc?: string;
          lineCount?: number;
          hasWordTags?: boolean;
          proofreadApplied?: boolean;
          error?: string;
        };

        if (!response.ok || !payload.lrc) {
          setAiStatus("error");
          setAiMessage(payload.error || "Gagal menyinkronkan lirik dengan Gemini AI.");
          return;
        }

        const parsed = parseLrc(payload.lrc);
        setLyrics(parsed);
        setRawLyricsText(serializeLrc(parsed));
        setAiStatus("success");
        const proofreadNote = payload.proofreadApplied ? " & koreksi ejaan" : "";
        setAiMessage(
          payload.hasWordTags
            ? `Sinkronisasi per kata${proofreadNote} selesai! ${parsed.length} baris kalimat utuh tersusun rapi.`
            : `Sinkronisasi${proofreadNote} selesai! ${parsed.length} baris kalimat utuh tersusun rapi.`
        );
      } catch (err) {
        setAiStatus("error");
        setAiMessage(
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan jaringan saat menghubungi Gemini AI."
        );
      }
    },
    [audioFile, rawLyricsText]
  );

  const triggerDownload = useCallback((url: string, filename: string) => {
    try {
      const autoLink = document.createElement("a");
      autoLink.href = url;
      autoLink.download = filename;
      autoLink.style.display = "none";
      document.body.appendChild(autoLink);
      autoLink.click();
      document.body.removeChild(autoLink);
    } catch {
      // Manual download link stays available inside ExportModal
    }
  }, []);

  const startRealtimeRecorder = useCallback(async () => {
    const canvas = canvasRef.current;
    const engine = audioEngineRef.current;
    if (!canvas || !engine) return;

    if (typeof MediaRecorder === "undefined" || !canvas.captureStream) {
      setExportError("Browser Anda belum mendukung perekaman video secara langsung.");
      return;
    }

    try {
      const format = videoFormatSupport;
      const canvasStream = canvas.captureStream(exportSettings.fps);
      const audioStream = engine.getRecordAudioStream();
      const combinedTracks = [
        ...canvasStream.getVideoTracks(),
        ...(audioStream ? audioStream.getAudioTracks() : []),
      ];
      const combinedStream = new MediaStream(combinedTracks);

      const recorder = format.mimeType
        ? new MediaRecorder(combinedStream, {
            mimeType: format.mimeType,
            videoBitsPerSecond: getExportBitrate(exportSettings.resolution),
            audioBitsPerSecond: getExportAudioBitrate(exportSettings.resolution),
          })
        : new MediaRecorder(combinedStream);

      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        isRecordingRef.current = false;
        setIsRecording(false);
        setFastExportProgress(null);
        setExportMinimized(false);
        setExportOpen(true);
        const wallElapsedMs = Math.max(0, performance.now() - recordStartRef.current);
        const songElapsedSec = Math.max(
          0,
          (audioEngineRef.current?.getCurrentTime() ?? 0) - recordSongStartTimeRef.current
        );
        const durationMs = Math.max(wallElapsedMs, songElapsedSec * 1000);
        const blobType = format.ext === "mp4" ? "video/mp4" : "video/webm";
        const rawBlob = new Blob(recordedChunksRef.current, { type: blobType });
        const fixedBlob = await fixRecordedVideoDuration(rawBlob, format.ext, durationMs);
        const url = registerUrl(URL.createObjectURL(fixedBlob));
        const slug = (stateRef.current.songTitle || "visualizer")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-");
        const finalFilename = `${slug}-${exportSettingsRef.current.resolution}.${format.ext}`;
        setDownloadBlob(fixedBlob);
        setRecordedDuration(durationMs / 1000);
        setDownloadUrl(url);
        setDownloadFilename(finalFilename);
        triggerDownload(url, finalFilename);
        showToast(`Rekaman selesai & video ${format.ext.toUpperCase()} otomatis diunduh`);
      };

      engine.seek(0);
      isRecordingRef.current = true;
      recordStartRef.current = performance.now();
      recordSongStartTimeRef.current = 0;
      setDownloadBlob(null);
      setRecordedDuration(0);
      setRecordingElapsed(0);
      setFastExportProgress(null);
      setIsRecording(true);
      mediaRecorderRef.current = recorder;
      recorder.start(250);
      await engine.play();
      setIsPlaying(true);
    } catch (err) {
      isRecordingRef.current = false;
      setIsRecording(false);
      setExportError(
        err instanceof Error ? err.message : "Gagal memulai perekaman video."
      );
    }
  }, [exportSettings, showToast, triggerDownload, videoFormatSupport]);

  // Fast Background WebCodecs Export with seamless MediaRecorder fallback
  const handleStartRecording = useCallback(async () => {
    setExportError(null);
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
      setDownloadUrl(null);
    }

    const wantFast = (exportSettings.speedMode ?? "fast") === "fast";
    const activeAudio = audioFileRef.current;

    if (wantFast && activeAudio && fastExportSupported) {
      const dims = getExportDimensions(stateRef.current.aspectRatio, exportSettings.resolution);
      const abort = new AbortController();
      fastExportAbortRef.current = abort;
      isRecordingRef.current = true;
      setDownloadBlob(null);
      setRecordedDuration(0);
      setRecordingElapsed(0);
      setIsRecording(true);
      setFastExportProgress({
        phase: "preparing",
        percent: 2,
        renderedFrames: 0,
        totalFrames: 1,
        elapsedSec: 0,
        etaSec: 0,
        speedMultiplier: 0,
        containerLabel: "MP4",
      });

      try {
        const result = await exportVideoFastBackground({
          audioFile: activeAudio,
          width: dims.width,
          height: dims.height,
          fps: exportSettings.fps,
          state: stateRef.current,
          lyrics: lyricsRef.current,
          rendererFactory: () => new VisualizerRenderer(),
          bgImageEl: bgImageRef.current,
          bgVideoEl: bgVideoRef.current,
          logoImageEl: logoImageRef.current ?? defaultLogoImageRef.current,
          presetBgImages: new Map(),
          signal: abort.signal,
          onProgress: (p) => {
            setFastExportProgress(p);
            setRecordingElapsed(p.elapsedSec);
          },
        });

        const url = registerUrl(URL.createObjectURL(result.blob));
        const slug = (stateRef.current.songTitle || "visualizer")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-");
        const finalFilename = `${slug}-${exportSettings.resolution}.${result.extension}`;
        setDownloadBlob(result.blob);
        setRecordedDuration(result.durationSec);
        setDownloadUrl(url);
        setDownloadFilename(finalFilename);
        setExportMinimized(false);
        setExportOpen(true);
        triggerDownload(url, finalFilename);
        showToast(
          `Render cepat selesai dalam ${result.elapsedSec.toFixed(1)} dtk & otomatis diunduh`
        );
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          showToast("Render cepat dibatalkan");
          return;
        }
        // Fallback smoothly to real-time MediaRecorder when WebCodecs codec/queue is unavailable
        if (err instanceof Error && err.message === "WEBCODECS_UNSUPPORTED") {
          showToast("Beralih otomatis ke perekaman real-time...");
          isRecordingRef.current = false;
          setIsRecording(false);
          setFastExportProgress(null);
          await startRealtimeRecorder();
          return;
        }
        setExportError(err instanceof Error ? err.message : "Render cepat gagal.");
      } finally {
        fastExportAbortRef.current = null;
        if (mediaRecorderRef.current?.state !== "recording") {
          isRecordingRef.current = false;
          setIsRecording(false);
          setFastExportProgress(null);
        }
      }
      return;
    }

    await startRealtimeRecorder();
  }, [
    downloadUrl,
    exportSettings,
    fastExportSupported,
    showToast,
    startRealtimeRecorder,
    triggerDownload,
  ]);

  const handleStopRecording = useCallback(() => {
    if (fastExportAbortRef.current) {
      fastExportAbortRef.current.abort();
      fastExportAbortRef.current = null;
      return;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === "recording") {
      try {
        recorder.requestData();
      } catch {
        // ignore if already draining
      }
      recorder.stop();
    }
    audioEngineRef.current?.pause();
    if (stateRef.current.metroSyncPlayback) {
      audioEngineRef.current?.stopMetronome();
      setIsMetroPlaying(false);
      setActiveBeat(-1);
    }
    setIsPlaying(false);
  }, []);

  const resolutionLabel = useMemo(() => {
    const d = getExportDimensions(state.aspectRatio, exportSettings.resolution);
    return `${d.width}×${d.height}`;
  }, [state.aspectRatio, exportSettings.resolution]);

  return (
    <div className="studio-app-shell flex h-[100dvh] flex-col overflow-hidden bg-[#09090b] text-zinc-100">
      <TopBar
        aspectRatio={state.aspectRatio}
        isFullscreen={isFullscreen}
        themeMode={state.themeMode}
        themeAccent={state.themeAccent}
        saveStatus={saveStatus}
        lastSavedAt={lastSavedAt}
        savedProjects={savedProjects}
        openingSoundName={openingSoundName}
        onAspectRatioChange={(ratio) => updateState({ aspectRatio: ratio })}
        onThemeModeChange={(mode) => updateState({ themeMode: mode })}
        onThemeAccentChange={(accent) => updateState({ themeAccent: accent })}
        onImportAudio={handleImportAudio}
        onImportLyrics={handleImportLyrics}
        onImportOpeningSound={handleImportOpeningSound}
        onClearOpeningSound={handleClearOpeningSound}
        onReplayOpening={handleReplayOpening}
        onSaveProject={handleSaveProject}
        onLoadProject={(f) => void handleLoadProject(f)}
        onSaveNamedProject={handleSaveNamedProject}
        onOpenNamedProject={handleOpenNamedProject}
        onDeleteNamedProject={handleDeleteNamedProject}
        onClearBrowserData={handleClearBrowserData}
        onToggleFullscreen={handleToggleFullscreen}
        onOpenGuide={() => setGuideOpen(true)}
        onOpenExport={() => {
          setExportMinimized(false);
          setExportOpen(true);
        }}
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain lg:flex-row lg:overflow-hidden">
        <PreviewStage
          canvasRef={canvasRef}
          aspectRatio={state.aspectRatio}
          resolutionLabel={resolutionLabel}
          fpsDisplay={fpsDisplay}
          audioName={audioName}
          hasAudio={Boolean(audioFile)}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          volume={volume}
          isMuted={isMuted}
          playbackRate={playbackRate}
          onTogglePlay={() => void handleTogglePlay()}
          onSkip={handleSkip}
          onSeek={handleSeek}
          onVolumeChange={(v) => {
            setVolume(v);
            if (v > 0 && isMuted) setIsMuted(false);
          }}
          onToggleMute={() => setIsMuted((m) => !m)}
          onPlaybackRateChange={setPlaybackRate}
          onSnapshot={handleSnapshot}
          onDropAudio={handleImportAudio}
        />

        <ControlSidebar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          state={state}
          bgImageName={bgImageName}
          bgVideoName={bgVideoName}
          logoName={logoName}
          lyrics={lyrics}
          rawLyricsText={rawLyricsText}
          currentTime={currentTime}
          meterLevels={meterLevels}
          hasUploadedAudio={Boolean(audioFile)}
          aiStatus={aiStatus}
          aiMessage={aiMessage}
          onUpdate={updateState}
          onApplyPreset={handleApplyPreset}
          onReset={handleReset}
          onUploadBgImage={handleUploadBgImage}
          onUploadBgVideo={handleUploadBgVideo}
          onClearBgMedia={handleClearBgMedia}
          onUploadLogo={handleUploadLogo}
          onClearLogo={handleClearLogo}
          onRawLyricsChange={setRawLyricsText}
          onApplyRawLyrics={handleApplyRawLyrics}
          onShiftLine={handleShiftLine}
          onTapSyncLine={handleTapSyncLine}
          onDeleteLine={handleDeleteLine}
          onEditLineText={handleEditLineText}
          onGlobalOffset={handleGlobalOffset}
          onSeekToLine={handleSeek}
          onDownloadLrc={handleDownloadLrc}
          onRunAiSync={(mode, wordLevel) => void handleRunAiSync(mode, wordLevel)}
          volume={volume}
          isMuted={isMuted}
          isMetroPlaying={isMetroPlaying}
          activeBeat={activeBeat}
          onVolumeChange={(v) => {
            setVolume(v);
            if (v > 0 && isMuted) setIsMuted(false);
          }}
          onToggleMute={() => setIsMuted((m) => !m)}
          onToggleMetronome={() => void handleToggleMetronome()}
        />
      </div>

      <ExportModal
        isOpen={exportOpen && !exportMinimized}
        onClose={() => setExportOpen(false)}
        onMinimize={() => setExportMinimized(true)}
        aspectRatio={state.aspectRatio}
        settings={exportSettings}
        onChangeSettings={setExportSettings}
        supportsNativeMp4={videoFormatSupport.isNativeMp4}
        supportsFastExport={fastExportSupported}
        isRecording={isRecording}
        fastExportProgress={fastExportProgress}
        recordingElapsed={recordingElapsed}
        targetDuration={duration}
        recordedDuration={recordedDuration}
        songTitle={state.songTitle}
        artistName={state.artistName}
        downloadUrl={downloadUrl}
        downloadBlob={downloadBlob}
        downloadFilename={downloadFilename}
        exportError={exportError}
        onStartRecording={() => void handleStartRecording()}
        onStopRecording={handleStopRecording}
      />

      {/* Floating Minimized Background Export Progress Pill */}
      {isRecording && exportMinimized && (
        <button
          type="button"
          data-testid="minimized-export-pill"
          onClick={() => {
            setExportMinimized(false);
            setExportOpen(true);
          }}
          className="fixed bottom-4 right-4 z-40 flex items-center gap-3 rounded-xl border border-amber-500/50 bg-[#121217]/95 px-3.5 py-2.5 text-left shadow-2xl backdrop-blur hover:border-amber-400"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
              <span>
                {fastExportProgress
                  ? `Merender ${Math.round(fastExportProgress.percent)}% (${fastExportProgress.speedMultiplier.toFixed(1)}×)`
                  : `Merekam ${formatTime(recordingElapsed)}`}
              </span>
            </div>
            <div className="mt-1 h-1 w-36 overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-amber-500 transition-[width] duration-150"
                style={{
                  width: `${
                    fastExportProgress
                      ? fastExportProgress.percent
                      : duration > 0
                        ? Math.min(100, (recordingElapsed / duration) * 100)
                        : 10
                  }%`,
                }}
              />
            </div>
          </div>
          <span className="rounded bg-zinc-800 px-2 py-1 text-[10px] font-medium text-zinc-200">
            Buka
          </span>
        </button>
      )}

      <GuideModal isOpen={guideOpen} onClose={() => setGuideOpen(false)} />

      {showOpening && (
        <OpeningAnimation
          key={openingKey}
          customSoundFile={openingSoundFile}
          onComplete={() => setShowOpening(false)}
        />
      )}

      {!showOpening && !isFullscreen && !fsDismissed && (
        <FullscreenGate
          onEnterFullscreen={handleEnterFullscreen}
          fallbackAllowed={fsFallbackAllowed}
          onContinueWithoutFullscreen={() => setFsDismissed(true)}
        />
      )}

      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          className="pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-md border border-zinc-700 bg-zinc-900/95 px-4 py-2 text-xs font-medium text-zinc-100 shadow-xl backdrop-blur"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
