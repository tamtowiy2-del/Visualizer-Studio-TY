import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StudioAudioEngine } from "./audio/audioEngine";
import { VisualizerRenderer } from "./canvas/renderVisualizer";
import { ContentPackageModal } from "./components/ContentPackageModal";
import { ControlSidebar } from "./components/ControlSidebar";
import { ExportModal } from "./components/ExportModal";
import { FullscreenGate } from "./components/FullscreenGate";
import { GuideModal } from "./components/GuideModal";
import {
  addFullscreenChangeListener,
  isFullscreenActive,
  requestAppFullscreen,
  supportsFullscreenApi,
} from "./utils/fullscreen";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { OpeningAnimation } from "./components/OpeningAnimation";
import { PreviewStage } from "./components/PreviewStage";
import { TopBar } from "./components/TopBar";
import { ContentPackagePage } from "./components/studio/ContentPackagePage";
import { DashboardPage } from "./components/studio/DashboardPage";
import { HelpPage } from "./components/studio/HelpPage";
import { MediaLibraryPage } from "./components/studio/MediaLibraryPage";
import { ProjectsPage } from "./components/studio/ProjectsPage";
import { SettingsPage } from "./components/studio/SettingsPage";
import { StudioShell } from "./components/studio/StudioShell";
import { TemplateLibraryPage } from "./components/studio/TemplateLibraryPage";
import { AiContentGeneratorPage } from "./components/studio/AiContentGeneratorPage";
import { EmotionalContentCreatorPage } from "./components/studio/EmotionalContentCreatorPage";
import { VideoEditorWorkspace } from "./components/studio/VideoEditorWorkspace";
import type { PendingEditorTemplateHandoff } from "./types/templateLibrary";
import type {
  AiContentResult,
  AiHandoffPayload,
  AiSavedDraft,
  CachedEmotionalRender,
  EmotionalMode,
  EmotionalProjectState,
} from "./types/phase2";
import {
  deleteAiDraft,
  deleteEmotionalProject,
  listAiDrafts,
  listEmotionalProjects,
  loadActiveEmotionalState,
} from "./utils/phase2Storage";
import {
  deleteExportHistoryItem,
  deleteProjectMetaExtension,
  listExportHistory,
  listProjectMetaExtensions,
  recordExportHistory,
  saveProjectMetaExtension,
  type ExportHistoryRecord,
  type ProjectMetaExtension,
} from "./utils/phase3Storage";
import { buildActiveProjectManifest } from "./utils/studioProjectFoundation";
import {
  buildDocumentTitle,
  parseRouteFromHash,
  routeToHash,
  type StudioRouteId,
} from "./utils/studioRoutes";
import {
  BG_PRESETS,
  DEFAULT_LOGO_URL,
  DEFAULT_STUDIO_STATE,
  QUICK_PRESETS,
} from "./constants/presets";
import { resolveSyncedBgPreset, shouldPreserveCustomBgOnPreset } from "./utils/bgGuard";
import {
  cloneEditSnapshot,
  computeEditSnapshotSignature,
  createEditHistory,
  recordEditHistory,
  redoEditHistory,
  undoEditHistory,
  type EditHistory,
  type EditSnapshot,
} from "./utils/editHistory";
import { applyStudioTheme, THEME_ACCENTS } from "./constants/themes";
import { fixRecordedVideoDuration } from "./utils/videoDurationFix";
import {
  exportVideoFastBackground,
  isFastWebCodecsSupported,
  type FastExportProgress,
} from "./utils/fastVideoExport";
import {
  checkAudioAssetExists,
  clearAllStudioStorage,
  deleteBrandingPreset,
  deleteMediaBlob,
  deleteNamedLibraryProject,
  duplicateNamedLibraryProject,
  getBrowserStorageEstimate,
  listBrandingPresets,
  listNamedLibraryProjects,
  loadBrandingPreset,
  loadMediaBlob,
  loadNamedLibraryProject,
  loadProjectSnapshot,
  renameNamedLibraryProject,
  saveBrandingPreset,
  saveMediaBlob,
  saveNamedLibraryProject,
  saveProjectSnapshot,
  type SavedBrandingPreset,
  type SavedLibraryProject,
} from "./utils/studioStorage";
import {
  buildMissingAudioNotice,
  buildProjectAudioMeta,
  dataUrlToAudioFile,
  evaluateAudioStorageFit,
  fileToAudioDataUrl,
  formatAudioSize,
  parseProjectAudioPayload,
  type MissingAudioNotice,
  type StudioProjectFilePayload,
} from "./utils/projectAudio";
import { applyBrandingConfig, extractBrandingConfig } from "./utils/brandingPresets";
import { useFirebaseAuth } from "./contexts/FirebaseContext";
import {
  computeSessionSyncHash,
  createSyncClientId,
  deleteCloudBrandingPreset,
  deleteCloudProject,
  detectSourceOrigin,
  saveCloudBrandingPreset,
  saveCloudProject,
  saveCloudSession,
  subscribeCloudBrandingPresets,
  subscribeCloudProjects,
  subscribeCloudSession,
  type CloudBrandingPresetRecord,
  type CloudProjectRecord,
} from "./utils/cloudSync";
import { formatTime } from "./utils/lrc";
import { MAX_TRIM_FADE_SEC, resolveTrimRange } from "./utils/audioTrim";
import {
  analyzeAudioFileHighlights,
  type EnergyEnvelope,
  type HighlightCandidate,
  type HighlightWindowSec,
} from "./utils/autoHighlight";
import {
  buildBatchExportItems,
  computeOverallBatchPercent,
  formatBatchFilename,
  orderRatiosCanonical,
  type BatchExportItem,
} from "./utils/batchExport";
import type {
  AspectRatio,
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
  plainLyricsToUnassignedLines,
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
import { TAB_RESET_LABELS, resetTabState } from "./utils/tabReset";
import {
  computeProjectRenderSignature,
  type RenderedVideoArtifact,
} from "./utils/contentPackage";

const STORAGE_KEY = "ty-visualizer-studio-v2";

function sanitizeStudioState(
  raw: unknown,
  options?: {
    keepCustomBgImage?: boolean;
    keepCustomBgVideo?: boolean;
    preserveCustomMedia?: boolean;
    fallbackBgPreset?: StudioState["bgPreset"];
  },
): StudioState {
  if (!raw || typeof raw !== "object") return DEFAULT_STUDIO_STATE;
  const parsed = raw as Partial<StudioState>;
  const fallbackBg = options?.fallbackBgPreset ?? DEFAULT_STUDIO_STATE.bgPreset;
  let nextBgPreset = parsed.bgPreset ?? fallbackBg;
  if (!options?.preserveCustomMedia) {
    if (parsed.bgPreset === "custom_image" && !options?.keepCustomBgImage) {
      nextBgPreset = fallbackBg;
    } else if (parsed.bgPreset === "custom_video" && !options?.keepCustomBgVideo) {
      nextBgPreset = fallbackBg;
    }
  }
  return {
    ...DEFAULT_STUDIO_STATE,
    ...parsed,
    // Preserve custom media preset whenever the backing image/video is actually available
    bgPreset: nextBgPreset,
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
    trimEnabled:
      typeof parsed.trimEnabled === "boolean"
        ? parsed.trimEnabled
        : DEFAULT_STUDIO_STATE.trimEnabled,
    trimStart:
      typeof parsed.trimStart === "number" && Number.isFinite(parsed.trimStart)
        ? Math.max(0, parsed.trimStart)
        : DEFAULT_STUDIO_STATE.trimStart,
    trimEnd:
      typeof parsed.trimEnd === "number" && Number.isFinite(parsed.trimEnd)
        ? Math.max(0, parsed.trimEnd)
        : DEFAULT_STUDIO_STATE.trimEnd,
    trimFadeInSec:
      typeof parsed.trimFadeInSec === "number" && Number.isFinite(parsed.trimFadeInSec)
        ? Math.max(0, Math.min(MAX_TRIM_FADE_SEC, parsed.trimFadeInSec))
        : DEFAULT_STUDIO_STATE.trimFadeInSec,
    trimFadeOutSec:
      typeof parsed.trimFadeOutSec === "number" && Number.isFinite(parsed.trimFadeOutSec)
        ? Math.max(0, Math.min(MAX_TRIM_FADE_SEC, parsed.trimFadeOutSec))
        : DEFAULT_STUDIO_STATE.trimFadeOutSec,
    visualizerOffsetX:
      typeof parsed.visualizerOffsetX === "number" && Number.isFinite(parsed.visualizerOffsetX)
        ? Math.max(-50, Math.min(50, parsed.visualizerOffsetX))
        : 0,
    visualizerOffsetY:
      typeof parsed.visualizerOffsetY === "number" && Number.isFinite(parsed.visualizerOffsetY)
        ? Math.max(-50, Math.min(50, parsed.visualizerOffsetY))
        : 0,
    logoOffsetX:
      typeof parsed.logoOffsetX === "number" && Number.isFinite(parsed.logoOffsetX)
        ? Math.max(-50, Math.min(50, parsed.logoOffsetX))
        : 0,
    logoOffsetY:
      typeof parsed.logoOffsetY === "number" && Number.isFinite(parsed.logoOffsetY)
        ? Math.max(-50, Math.min(50, parsed.logoOffsetY))
        : 0,
    socialBadgeOffsetX:
      typeof parsed.socialBadgeOffsetX === "number" && Number.isFinite(parsed.socialBadgeOffsetX)
        ? Math.max(-50, Math.min(50, parsed.socialBadgeOffsetX))
        : 0,
    socialBadgeOffsetY:
      typeof parsed.socialBadgeOffsetY === "number" && Number.isFinite(parsed.socialBadgeOffsetY)
        ? Math.max(-50, Math.min(50, parsed.socialBadgeOffsetY))
        : 0,
    lightOverlayOpacity:
      typeof parsed.lightOverlayOpacity === "number" && Number.isFinite(parsed.lightOverlayOpacity)
        ? Math.max(0, Math.min(100, parsed.lightOverlayOpacity))
        : DEFAULT_STUDIO_STATE.lightOverlayOpacity,
  };
}

function loadSavedState(): StudioState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STUDIO_STATE;
    return sanitizeStudioState(JSON.parse(raw), { preserveCustomMedia: true });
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
    return { mimeType: "", ext: "webm", isNativeMp4: false };
  }
  const safeCheck = (mime: string) => {
    try {
      return MediaRecorder.isTypeSupported(mime);
    } catch {
      return false;
    }
  };
  const mp4Candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4;codecs=h264,aac",
  ];
  for (const mime of mp4Candidates) {
    if (safeCheck(mime)) {
      return { mimeType: mime, ext: "mp4", isNativeMp4: true };
    }
  }
  const webmCandidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  for (const mime of webmCandidates) {
    if (safeCheck(mime)) {
      return { mimeType: mime, ext: "webm", isNativeMp4: false };
    }
  }
  return { mimeType: "", ext: "webm", isNativeMp4: false };
}

function mergeBrandingPresets(
  localList: SavedBrandingPreset[],
  cloudList: CloudBrandingPresetRecord[],
): SavedBrandingPreset[] {
  const byId = new Map<string, SavedBrandingPreset>();
  for (const item of localList) {
    byId.set(item.id, item);
  }
  for (const cloud of cloudList) {
    const existing = byId.get(cloud.id);
    if (!existing || cloud.updatedAtMs > existing.updatedAt) {
      byId.set(cloud.id, {
        id: cloud.id,
        name: cloud.name,
        createdAt: existing?.createdAt ?? cloud.createdAtMs,
        updatedAt: cloud.updatedAtMs,
        config: cloud.config,
        hasLogo: existing?.hasLogo ?? false,
        logoName: cloud.logoName ?? existing?.logoName ?? null,
      });
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

function formatCloudSyncError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("Quota exceeded")) {
    return "Kuota harian Firestore tercapai (reset tengah malam waktu Pasifik). Data lokal tetap aman.";
  }
  if (raw.includes("permission-denied") || raw.includes("insufficient permissions")) {
    return "Akses cloud ditolak. Pastikan login dengan akun Google yang terverifikasi.";
  }
  return "Sinkronisasi cloud tertunda. Penyimpanan lokal browser tetap aktif.";
}

export default function App() {
  const { authReady, profileReady, user } = useFirebaseAuth();
  const cloudUid = user?.uid ?? null;
  const [state, setState] = useState<StudioState>(() => loadSavedState());
  const [activeRoute, setActiveRoute] = useState<StudioRouteId>(() => {
    if (typeof window === "undefined") return "dashboard";
    if (window.location.hash) return parseRouteFromHash(window.location.hash);
    if (window.location.search.includes("autostart=1")) return "visualizer";
    return "dashboard";
  });
  const [activeTab, setActiveTab] = useState<SidebarTab>("visual");
  const [pendingAiHandoff, setPendingAiHandoff] = useState<AiHandoffPayload | null>(null);
  const [pendingEditorTemplate, setPendingEditorTemplate] =
    useState<PendingEditorTemplateHandoff | null>(null);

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

  // Mandatory Fullscreen state (strict: no bypass allowed)
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => isFullscreenActive());
  const isFullscreenRef = useRef<boolean>(isFullscreen);
  const [fsBlockedMessage, setFsBlockedMessage] = useState<string | null>(null);
  const [showOpening, setShowOpening] = useState<boolean>(true);
  const [openingKey, setOpeningKey] = useState<number>(0);
  const [openingSoundFile, setOpeningSoundFile] = useState<File | null>(null);
  const [openingSoundName, setOpeningSoundName] = useState<string | null>(null);
  const [openingSoundEnabled, setOpeningSoundEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("ty-visualizer-opening-sound-enabled") !== "false";
    } catch {
      return true;
    }
  });
  const [guideOpen, setGuideOpen] = useState<boolean>(false);

  // Lyrics state
  const [rawLyricsText, setRawLyricsText] = useState<string>("");
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);

  // AI Sync state
  const [aiStatus, setAiStatus] = useState<
    "idle" | "converting" | "analyzing" | "success" | "error"
  >("idle");
  const [aiMessage, setAiMessage] = useState<string | null>(null);

  // Auto Highlight state & per-file cached energy envelope
  const [highlights, setHighlights] = useState<HighlightCandidate[]>([]);
  const [highlightWindowSec, setHighlightWindowSec] = useState<HighlightWindowSec>(30);
  const [isAnalyzingHighlights, setIsAnalyzingHighlights] = useState<boolean>(false);
  const [highlightError, setHighlightError] = useState<string | null>(null);
  const highlightCacheRef = useRef<{ file: File | null; envelope: EnergyEnvelope | null }>({
    file: null,
    envelope: null,
  });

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
  const [batchEnabled, setBatchEnabled] = useState<boolean>(false);
  const [batchRatios, setBatchRatios] = useState<AspectRatio[]>(["16:9", "9:16", "1:1"]);
  const [batchItems, setBatchItems] = useState<BatchExportItem[]>([]);
  const [packageOpen, setPackageOpen] = useState<boolean>(false);
  const [renderedVideos, setRenderedVideos] = useState<
    Partial<Record<AspectRatio, RenderedVideoArtifact>>
  >({});
  const [packageRenderRatio, setPackageRenderRatio] = useState<AspectRatio | null>(null);
  const [packageRenderPercent, setPackageRenderPercent] = useState<number>(0);
  const videoFormatSupport = useMemo(() => chooseSupportedVideoFormat(), []);
  const fastExportSupported = useMemo(() => isFastWebCodecsSupported(), []);

  // Persistent IndexedDB Save Status & Named Library
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [savedProjects, setSavedProjects] = useState<SavedLibraryProject[]>([]);
  const [brandingPresets, setBrandingPresets] = useState<SavedBrandingPreset[]>([]);
  const [includeAudioInProject, setIncludeAudioInProject] = useState<boolean>(false);
  const [missingAudioNotice, setMissingAudioNotice] = useState<MissingAudioNotice | null>(null);
  const [storageQuotaBytes, setStorageQuotaBytes] = useState<number | null>(null);
  const [storageUsageBytes, setStorageUsageBytes] = useState<number | null>(null);
  const [audioAlreadyDeduplicated, setAudioAlreadyDeduplicated] = useState<boolean>(false);

  // Firebase Cloud Sync live state
  const [cloudProjects, setCloudProjects] = useState<CloudProjectRecord[]>([]);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<"idle" | "syncing" | "synced" | "error">("idle");
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<number | null>(null);
  const [lastCloudOrigin, setLastCloudOrigin] = useState<string | null>(null);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [initialCloudSessionReady, setInitialCloudSessionReady] = useState<boolean>(false);

  // Phase 3 shared studio state (non-destructive, additive)
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [projectMetaMap, setProjectMetaMap] = useState<Record<string, ProjectMetaExtension>>({});
  const [exportHistory, setExportHistory] = useState<ExportHistoryRecord[]>([]);
  const [exportStatusLabel, setExportStatusLabel] = useState<string | null>(null);
  const [emotionalRenders, setEmotionalRenders] = useState<
    Partial<Record<EmotionalMode, CachedEmotionalRender>>
  >({});
  const [activeEmotionalProject, setActiveEmotionalProject] =
    useState<EmotionalProjectState | null>(null);
  const [emotionalProjects, setEmotionalProjects] = useState<EmotionalProjectState[]>([]);
  const [aiResult, setAiResult] = useState<AiContentResult | null>(null);
  const [aiDrafts, setAiDrafts] = useState<AiSavedDraft[]>([]);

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
  const batchCancelRef = useRef<boolean>(false);
  const pendingRelinkDurationRef = useRef<number | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  // Cloud sync echo-guard & live refs (keeps listeners subscribed once without stale closures)
  const clientIdRef = useRef<string>(createSyncClientId());
  const lastSyncedSessionHashRef = useRef<string>("");
  const lastRemoteSessionMsRef = useRef<number>(0);
  const localBrandingPresetsRef = useRef<SavedBrandingPreset[]>([]);
  const cloudBrandingMapRef = useRef<Map<string, CloudBrandingPresetRecord>>(new Map());
  const rawLyricsTextRef = useRef<string>(rawLyricsText);
  const audioNameRef = useRef<string>(audioName);
  const bgImageNameRef = useRef<string>(bgImageName);
  const bgVideoNameRef = useRef<string>(bgVideoName);
  const logoNameRef = useRef<string>(logoName);

  const stateRef = useRef<StudioState>(state);
  const showOpeningRef = useRef<boolean>(showOpening);
  const lyricsRef = useRef<LyricLine[]>(lyrics);
  const isRecordingRef = useRef<boolean>(false);
  const isFastExportingRef = useRef<boolean>(false);
  const cancelRecordingRef = useRef<boolean>(false);
  const exportSettingsRef = useRef<ExportSettings>(exportSettings);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const recordSongStartTimeRef = useRef<number>(0);
  const isCountingInRef = useRef<boolean>(false);
  const [historyReady, setHistoryReady] = useState(false);
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });
  const historyBaselineSetRef = useRef<boolean>(false);
  const historyRef = useRef<EditHistory<EditSnapshot> | null>(null);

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

  useEffect(() => {
    rawLyricsTextRef.current = rawLyricsText;
  }, [rawLyricsText]);

  useEffect(() => {
    audioNameRef.current = audioName;
  }, [audioName]);

  useEffect(() => {
    bgImageNameRef.current = bgImageName;
  }, [bgImageName]);

  useEffect(() => {
    bgVideoNameRef.current = bgVideoName;
  }, [bgVideoName]);

  useEffect(() => {
    logoNameRef.current = logoName;
  }, [logoName]);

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

  // Mandatory cross-browser fullscreen enforcement + auto-entry on open & first gesture
  useEffect(() => {
    const canFs = supportsFullscreenApi();

    const syncFullscreen = (active: boolean) => {
      isFullscreenRef.current = active;
      setIsFullscreen(active);
      if (active) {
        setFsBlockedMessage(null);
      }
    };

    const attemptAutoFullscreen = (fromGesture: boolean) => {
      if (isFullscreenActive()) {
        syncFullscreen(true);
        return;
      }
      if (!canFs) {
        setFsBlockedMessage(
          "Perangkat/browser ini tidak mendukung Fullscreen API otomatis. Gunakan browser yang mendukung layar penuh atau tekan F11 di komputer."
        );
        return;
      }
      void requestAppFullscreen().then((entered) => {
        if (entered) {
          syncFullscreen(true);
        } else if (fromGesture) {
          setFsBlockedMessage(
            "Browser atau iframe ini membatasi layar penuh otomatis. Klik tombol 'Aktifkan Layar Penuh', tekan F11 di komputer, atau buka aplikasi langsung di tab browser."
          );
        }
      });
    };

    const activeNow = isFullscreenActive();
    syncFullscreen(activeNow);

    // Attempt automatic fullscreen immediately as soon as the app opens
    if (!activeNow) {
      attemptAutoFullscreen(false);
    }

    const removeListener = addFullscreenChangeListener(() => {
      syncFullscreen(isFullscreenActive());
    });

    // Automatically enter fullscreen on the first user gesture anywhere on screen
    const onFirstGesture = (ev: Event) => {
      if (isFullscreenActive()) return;
      const target = ev.target as HTMLElement | null;
      if (target?.closest?.('[data-testid="enter-fullscreen-btn"]')) return;
      attemptAutoFullscreen(true);
    };
    const gestureEvents: Array<keyof WindowEventMap> = [
      "pointerdown",
      "touchstart",
      "click",
      "keydown",
    ];
    for (const ev of gestureEvents) {
      window.addEventListener(ev, onFirstGesture, { capture: true, passive: true });
    }

    return () => {
      removeListener();
      for (const ev of gestureEvents) {
        window.removeEventListener(ev, onFirstGesture, { capture: true });
      }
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

  // Persist user settings smoothly in localStorage (guarded so mount never clobbers custom_image/custom_video before IndexedDB hydrates)
  useEffect(() => {
    if (!hasHydratedRef.current) return;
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
      if (!isFullscreenRef.current || isFastExportingRef.current) return;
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

      const { freq, time, beatFreq } = engine.getAnalysisData();
      let playing = engine.isPlaying();
      let songTime = engine.getCurrentTime();

      // Stop playback or real-time recording cleanly at active trim end point
      if (playing && s.trimEnabled) {
        const totalDur = engine.getDuration();
        const trimRange = resolveTrimRange(s, totalDur);
        if (trimRange.isTrimmed && totalDur > 0 && songTime >= trimRange.end) {
          engine.pause();
          engine.seek(trimRange.end);
          songTime = trimRange.end;
          playing = false;
          setIsPlaying(false);
          if (s.metroSyncPlayback) {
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
                // ignore if already finalizing
              }
              recorder.stop();
            }
          }
        }
      }

      renderer.render({
        ctx,
        width: canvas.width,
        height: canvas.height,
        timeSec: songTime,
        elapsedSec: (now - startTs) / 1000,
        isPlaying: playing,
        freqData: freq,
        beatFreqData: beatFreq,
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
      setState((prev) => {
        const keepCustomBg = shouldPreserveCustomBgOnPreset({
          currentPreset: prev.bgPreset,
          hasLocalBgImage: Boolean(bgImageRef.current || bgImageFileRef.current),
          hasLocalBgVideo: Boolean(bgVideoRef.current || bgVideoFileRef.current),
        });
        return {
          ...prev,
          ...preset.config,
          // Preserve user's uploaded background image/video when switching Quick Presets
          bgPreset: keepCustomBg ? prev.bgPreset : (preset.config.bgPreset ?? prev.bgPreset),
          // Keep active audio trim intact when switching visual presets
          trimEnabled: prev.trimEnabled,
          trimStart: prev.trimStart,
          trimEnd: prev.trimEnd,
          trimFadeInSec: prev.trimFadeInSec,
          trimFadeOutSec: prev.trimFadeOutSec,
          activePreset: presetId,
        };
      });
      showToast(`Preset "${preset.name}" diterapkan`);
    },
    [showToast]
  );

  const handleReset = useCallback(() => {
    setState((prev) => resetTabState(prev, activeTab));
    if (activeTab === "mixer") {
      setVolume(0.85);
      setIsMuted(false);
    }
    showToast(`Pengaturan menu ${TAB_RESET_LABELS[activeTab]} dikembalikan ke standar`);
  }, [activeTab, showToast]);

  const attachAudioFile = useCallback(
    (file: File, options?: { keepTitle?: boolean; keepTrim?: boolean; silent?: boolean }) => {
      const engine = audioEngineRef.current;
      if (!engine) return;
      const expectedDuration = pendingRelinkDurationRef.current;
      pendingRelinkDurationRef.current = null;

      const url = registerUrl(URL.createObjectURL(file));
      const el = engine.loadAudioUrl(url);
      el.onloadedmetadata = () => {
        if (Number.isFinite(el.duration)) {
          setDuration(el.duration);
          if (
            typeof expectedDuration === "number" &&
            expectedDuration > 0 &&
            Math.abs(el.duration - expectedDuration) > 2
          ) {
            const diff = Math.abs(el.duration - expectedDuration).toFixed(1);
            showToast(`Durasi audio berbeda (±${diff} dtk) — periksa sinkronisasi lirik`);
          }
        }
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
      setMissingAudioNotice(null);
      setCurrentTime(0);
      setIsPlaying(false);
      setAiStatus("idle");
      setAiMessage(null);
      setHighlights([]);
      setHighlightError(null);
      setIsAnalyzingHighlights(false);
      highlightCacheRef.current = { file: null, envelope: null };
      if (!options?.keepTitle && !options?.silent && !options?.keepTrim) {
        setState((prev) => ({
          ...prev,
          ...(cleanTitle ? { songTitle: cleanTitle } : {}),
          trimEnabled: false,
          trimStart: 0,
          trimEnd: 0,
          trimFadeInSec: 0,
          trimFadeOutSec: 0,
        }));
      } else if (!options?.keepTitle && cleanTitle) {
        setState((prev) => ({ ...prev, songTitle: cleanTitle }));
      }
      if (!options?.silent) {
        showToast(`Audio dimuat: ${file.name}`);
      }
    },
    [showToast]
  );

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

  const handleApplyPlainLyrics = useCallback(
    (plainText: string) => {
      const lines = plainLyricsToUnassignedLines(plainText);
      if (lines.length === 0) {
        showToast("Tempel minimal 1 baris lirik terlebih dahulu");
        return;
      }
      setLyrics(lines);
      setRawLyricsText(serializeLrc(lines));
      showToast(
        `${lines.length} baris lirik dimuat. Klik "Set Waktu" pada tiap baris untuk menentukan timestamp.`,
      );
    },
    [showToast],
  );

  const attachBgImage = useCallback(
    (file: File, silent = false, forcePreset = false) => {
      const url = registerUrl(URL.createObjectURL(file));
      // Record file ref immediately so auto-save / sync / preset guards see pending media during decode
      bgImageFileRef.current = file;
      const img = new Image();
      img.onload = () => {
        if (bgImageFileRef.current !== file) return;
        bgImageRef.current = img;
        setBgImageName(file.name);
        if (!silent || forcePreset) {
          setState((prev) => ({ ...prev, bgPreset: "custom_image" }));
        }
        if (!silent) {
          showToast(`Background gambar dimuat: ${file.name}`);
        }
      };
      img.onerror = () => {
        if (bgImageFileRef.current !== file) return;
        if (!bgImageRef.current) {
          bgImageFileRef.current = null;
        }
        if (!silent) {
          showToast(`Gagal memuat gambar background: ${file.name}`);
        }
      };
      img.src = url;
    },
    [showToast]
  );

  const handleUploadBgImage = useCallback(
    (file: File) => {
      attachBgImage(file, false);
      void saveMediaBlob("bgImage", file, file.name).catch(() => {});
    },
    [attachBgImage]
  );

  const attachBgVideo = useCallback(
    (file: File, silent = false, forcePreset = false) => {
      const url = registerUrl(URL.createObjectURL(file));
      // Record file ref immediately so auto-save / sync / preset guards see pending media during decode
      bgVideoFileRef.current = file;
      const video = document.createElement("video");
      video.src = url;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.onloadeddata = () => {
        if (bgVideoFileRef.current !== file) return;
        bgVideoRef.current = video;
        void video.play().catch(() => {});
        setBgVideoName(file.name);
        if (!silent || forcePreset) {
          setState((prev) => ({ ...prev, bgPreset: "custom_video" }));
        }
        if (!silent) {
          showToast(`Background video dimuat: ${file.name}`);
        }
      };
      video.onerror = () => {
        if (bgVideoFileRef.current !== file) return;
        if (!bgVideoRef.current) {
          bgVideoFileRef.current = null;
        }
        if (!silent) {
          showToast(`Gagal memuat video background: ${file.name}`);
        }
      };
      video.load();
    },
    [showToast]
  );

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
    rendererRef.current?.clearCustomBgCache();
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
        const [
          snapshot,
          projects,
          savedBrandings,
          savedOpeningSound,
          p3Meta,
          p3History,
          p2EmotionalList,
          p2ActiveEmo,
          p2AiDrafts,
        ] = await Promise.all([
          loadProjectSnapshot(),
          listNamedLibraryProjects(),
          listBrandingPresets(),
          loadMediaBlob("openingSound"),
          listProjectMetaExtensions(),
          listExportHistory(),
          listEmotionalProjects(),
          loadActiveEmotionalState(),
          listAiDrafts(),
        ]);
        if (cancelled) return;
        setSavedProjects(projects);
        setProjectMetaMap(p3Meta);
        setExportHistory(p3History);
        setEmotionalProjects(p2EmotionalList);
        if (p2ActiveEmo) setActiveEmotionalProject(p2ActiveEmo);
        setAiDrafts(p2AiDrafts);
        localBrandingPresetsRef.current = savedBrandings;
        setBrandingPresets(
          mergeBrandingPresets(savedBrandings, Array.from(cloudBrandingMapRef.current.values())),
        );
        if (savedOpeningSound) {
          setOpeningSoundFile(savedOpeningSound);
          setOpeningSoundName(savedOpeningSound.name);
        }

        if (snapshot) {
          setLastSavedAt(snapshot.updatedAt);
          setSaveStatus("saved");

          const wantCustomImg =
            snapshot.state?.bgPreset === "custom_image" ||
            stateRef.current.bgPreset === "custom_image";
          const wantCustomVid =
            snapshot.state?.bgPreset === "custom_video" ||
            stateRef.current.bgPreset === "custom_video";
          const [savedAudio, savedBgImg, savedBgVid, savedLogo] = await Promise.all([
            snapshot.mediaKeys?.audio ? loadMediaBlob("audio") : Promise.resolve(null),
            snapshot.mediaKeys?.bgImage || wantCustomImg ? loadMediaBlob("bgImage") : Promise.resolve(null),
            snapshot.mediaKeys?.bgVideo || wantCustomVid ? loadMediaBlob("bgVideo") : Promise.resolve(null),
            snapshot.mediaKeys?.logo ? loadMediaBlob("logo") : Promise.resolve(null),
          ]);
          if (cancelled) return;

          if (snapshot.state) {
            setState(
              sanitizeStudioState(snapshot.state, {
                keepCustomBgImage: Boolean(savedBgImg),
                keepCustomBgVideo: Boolean(savedBgVid),
              }),
            );
          }

          if (savedAudio && !audioFileRef.current) attachAudioFile(savedAudio, { keepTitle: true, silent: true });
          if (savedBgImg && !bgImageFileRef.current) attachBgImage(savedBgImg, true, wantCustomImg);
          if (savedBgVid && !bgVideoFileRef.current) attachBgVideo(savedBgVid, true, wantCustomVid);
          if (savedLogo && !logoFileRef.current) attachLogo(savedLogo, true);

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
        setHistoryReady(true);
      }
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [attachAudioFile, attachBgImage, attachBgVideo, attachLogo, showToast]);

  // Track Undo / Redo edit snapshots automatically after hydration completes
  useEffect(() => {
    if (!historyReady) return;
    const snapshot = cloneEditSnapshot({ state, lyrics, rawLyricsText });
    const sig = computeEditSnapshotSignature(snapshot);

    if (!historyBaselineSetRef.current || !historyRef.current) {
      historyBaselineSetRef.current = true;
      historyRef.current = createEditHistory(snapshot, sig, 0);
      setHistoryCounts({ undo: 0, redo: 0 });
      return;
    }

    if (sig === historyRef.current.lastSignature) {
      return;
    }

    const result = recordEditHistory(historyRef.current, snapshot, {
      nowMs: Date.now(),
      signature: sig,
    });
    if (result.changed) {
      historyRef.current = result.history;
      setHistoryCounts({
        undo: result.history.past.length,
        redo: result.history.future.length,
      });
    }
  }, [state, lyrics, rawLyricsText, historyReady]);

  const applyRestoredSnapshot = useCallback((restored: EditSnapshot) => {
    const cloned = cloneEditSnapshot(restored);
    const hasLocalImg = Boolean(bgImageRef.current || bgImageFileRef.current);
    const hasLocalVid = Boolean(bgVideoRef.current || bgVideoFileRef.current);
    const safePreset =
      (cloned.state.bgPreset === "custom_image" && !hasLocalImg) ||
      (cloned.state.bgPreset === "custom_video" && !hasLocalVid)
        ? stateRef.current.bgPreset
        : cloned.state.bgPreset;
    const nextState: StudioState = {
      ...cloned.state,
      bgPreset: safePreset,
    };
    if (historyRef.current) {
      const nextSnap = { ...cloned, state: nextState };
      historyRef.current = {
        ...historyRef.current,
        present: nextSnap,
        lastSignature: computeEditSnapshotSignature(nextSnap),
      };
    }
    setState(nextState);
    setLyrics(cloned.lyrics);
    setRawLyricsText(cloned.rawLyricsText);
  }, []);

  const handleUndo = useCallback(() => {
    const current = historyRef.current;
    if (!current || current.past.length === 0) return;
    const { history: nextHistory, restored } = undoEditHistory(
      current,
      computeEditSnapshotSignature,
    );
    if (!restored) return;
    historyRef.current = nextHistory;
    applyRestoredSnapshot(restored);
    setHistoryCounts({
      undo: nextHistory.past.length,
      redo: nextHistory.future.length,
    });
    showToast("Perubahan diurungkan (Undo)");
  }, [applyRestoredSnapshot, showToast]);

  const handleRedo = useCallback(() => {
    const current = historyRef.current;
    if (!current || current.future.length === 0) return;
    const { history: nextHistory, restored } = redoEditHistory(
      current,
      computeEditSnapshotSignature,
    );
    if (!restored) return;
    historyRef.current = nextHistory;
    applyRestoredSnapshot(restored);
    setHistoryCounts({
      undo: nextHistory.past.length,
      redo: nextHistory.future.length,
    });
    showToast("Perubahan dikembalikan (Redo)");
  }, [applyRestoredSnapshot, showToast]);

  useEffect(() => {
    if (!hasHydratedRef.current) return;
    try {
      window.localStorage.setItem(`${STORAGE_KEY}-lyrics`, rawLyricsText);
    } catch {
      // ignore
    }
  }, [rawLyricsText]);

  // Live Firestore two-way subscriptions (AI Studio <-> Netlify), strictly gated by authReady & profileReady
  useEffect(() => {
    if (!authReady || !profileReady || !cloudUid) {
      cloudBrandingMapRef.current = new Map();
      setCloudProjects([]);
      setCloudSyncStatus("idle");
      setCloudSyncError(null);
      setInitialCloudSessionReady(false);
      lastSyncedSessionHashRef.current = "";
      lastRemoteSessionMsRef.current = 0;
      setBrandingPresets(localBrandingPresetsRef.current);
      return;
    }

    setCloudSyncStatus("syncing");
    setCloudSyncError(null);
    setInitialCloudSessionReady(false);
    let sessionInitialized = false;

    const handleSubError = (err: unknown) => {
      setCloudSyncStatus("error");
      setCloudSyncError(formatCloudSyncError(err));
    };

    const unsubSession = subscribeCloudSession(
      cloudUid,
      (session, hasPendingWrites) => {
        if (!sessionInitialized) {
          sessionInitialized = true;
          setInitialCloudSessionReady(true);
        }
        if (!session) {
          setCloudSyncStatus("synced");
          return;
        }
        if (hasPendingWrites) return;

        setCloudSyncError(null);
        setLastCloudSyncAt(session.updatedAtMs);
        setLastCloudOrigin(session.sourceOrigin || "Cloud");
        setCloudSyncStatus("synced");

        const remoteHash = computeSessionSyncHash({
          state: session.state,
          rawLyricsText: session.rawLyricsText,
          audioName: session.audioName,
          audioSizeBytes: session.audioSizeBytes,
          bgImageName: session.bgImageName,
          bgVideoName: session.bgVideoName,
          logoName: session.logoName,
        });

        if (
          session.clientId !== clientIdRef.current &&
          session.clientUpdatedAtMs > lastRemoteSessionMsRef.current
        ) {
          const localHash = computeSessionSyncHash({
            state: stateRef.current,
            rawLyricsText: rawLyricsTextRef.current,
            audioName: audioNameRef.current || null,
            audioSizeBytes: audioFileRef.current?.size ?? 0,
            bgImageName: bgImageNameRef.current || null,
            bgVideoName: bgVideoNameRef.current || null,
            logoName: logoNameRef.current || null,
          });
          lastRemoteSessionMsRef.current = session.clientUpdatedAtMs;
          // Record remote hash BEFORE hydrating state so auto-push never echoes it back
          lastSyncedSessionHashRef.current = remoteHash;
          if (remoteHash !== localHash) {
            setState((prev) => {
              const hasLocalBgImg = Boolean(bgImageRef.current || bgImageFileRef.current);
              const hasLocalBgVid = Boolean(bgVideoRef.current || bgVideoFileRef.current);
              const sanitized = sanitizeStudioState(session.state, {
                keepCustomBgImage: hasLocalBgImg,
                keepCustomBgVideo: hasLocalBgVid,
                fallbackBgPreset: prev.bgPreset,
              });
              const nextBgPreset = resolveSyncedBgPreset({
                localPreset: prev.bgPreset,
                remotePreset: session.state?.bgPreset,
                sanitizedRemotePreset: sanitized.bgPreset,
                defaultPreset: DEFAULT_STUDIO_STATE.bgPreset,
                hasLocalBgImage: hasLocalBgImg,
                hasLocalBgVideo: hasLocalBgVid,
                isHydrated: hasHydratedRef.current,
                isPhotoPreset: (id) => BG_PRESETS.find((p) => p.id === id)?.kind === "photo",
              });
              return {
                ...prev,
                ...sanitized,
                bgPreset: nextBgPreset,
              };
            });
            if (typeof session.rawLyricsText === "string") {
              setRawLyricsText(session.rawLyricsText);
              setLyrics(
                session.rawLyricsText.trim()
                  ? hasLrcTimestamps(session.rawLyricsText)
                    ? parseLrc(session.rawLyricsText)
                    : plainTextToDraftLyrics(session.rawLyricsText, 5)
                  : [],
              );
            }
            showToast(`Sesi disinkronkan otomatis dari ${session.sourceOrigin || "Cloud"}`);
          }
        } else {
          if (session.clientUpdatedAtMs > lastRemoteSessionMsRef.current) {
            lastRemoteSessionMsRef.current = session.clientUpdatedAtMs;
          }
          if (!lastSyncedSessionHashRef.current) {
            lastSyncedSessionHashRef.current = remoteHash;
          }
        }
      },
      (err) => {
        if (!sessionInitialized) {
          sessionInitialized = true;
          setInitialCloudSessionReady(true);
        }
        handleSubError(err);
      },
    );

    const unsubProjects = subscribeCloudProjects(
      cloudUid,
      (rows) => {
        setCloudProjects(rows);
      },
      handleSubError,
    );

    const unsubBranding = subscribeCloudBrandingPresets(
      cloudUid,
      (rows) => {
        const nextMap = new Map<string, CloudBrandingPresetRecord>();
        for (const r of rows) nextMap.set(r.id, r);
        cloudBrandingMapRef.current = nextMap;
        setBrandingPresets(mergeBrandingPresets(localBrandingPresetsRef.current, rows));
      },
      handleSubError,
    );

    return () => {
      unsubSession();
      unsubProjects();
      unsubBranding();
    };
  }, [authReady, profileReady, cloudUid, showToast]);

  // Debounced (>= 2s) automatic CloudSession sync with content-hash no-op guard
  useEffect(() => {
    if (
      !authReady ||
      !profileReady ||
      !cloudUid ||
      !hasHydratedRef.current ||
      !initialCloudSessionReady
    ) {
      return;
    }

    const audioSizeBytes = audioFile?.size ?? 0;
    const nextHash = computeSessionSyncHash({
      state,
      rawLyricsText,
      audioName: audioName || null,
      audioSizeBytes,
      bgImageName: bgImageName || null,
      bgVideoName: bgVideoName || null,
      logoName: logoName || null,
    });

    if (nextHash === lastSyncedSessionHashRef.current) return;

    const timer = window.setTimeout(() => {
      setCloudSyncStatus("syncing");
      const nowMs = Date.now();
      const origin = detectSourceOrigin();
      void saveCloudSession(cloudUid, {
        state,
        rawLyricsText,
        audioName: audioName || null,
        audioSizeBytes,
        bgImageName: bgImageName || null,
        bgVideoName: bgVideoName || null,
        logoName: logoName || null,
        clientId: clientIdRef.current,
        sourceOrigin: origin,
        clientUpdatedAtMs: nowMs,
      })
        .then((saved) => {
          lastSyncedSessionHashRef.current = nextHash;
          lastRemoteSessionMsRef.current = Math.max(
            lastRemoteSessionMsRef.current,
            saved.clientUpdatedAtMs,
          );
          setLastCloudSyncAt(saved.updatedAtMs);
          setLastCloudOrigin(origin);
          setCloudSyncStatus("synced");
          setCloudSyncError(null);
        })
        .catch((err) => {
          setCloudSyncStatus("error");
          setCloudSyncError(formatCloudSyncError(err));
        });
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [
    authReady,
    profileReady,
    cloudUid,
    initialCloudSessionReady,
    state,
    rawLyricsText,
    audioName,
    audioFile,
    bgImageName,
    bgVideoName,
    logoName,
  ]);

  const handleSyncCloudNow = useCallback(async () => {
    if (!authReady || !profileReady || !cloudUid) return;
    setCloudSyncStatus("syncing");
    const origin = detectSourceOrigin();
    const audioSizeBytes = audioFileRef.current?.size ?? 0;
    const payload = {
      state: stateRef.current,
      rawLyricsText: rawLyricsTextRef.current,
      audioName: audioNameRef.current || null,
      audioSizeBytes,
      bgImageName: bgImageNameRef.current || null,
      bgVideoName: bgVideoNameRef.current || null,
      logoName: logoNameRef.current || null,
    };
    const nextHash = computeSessionSyncHash(payload);
    const nowMs = Date.now();
    try {
      const saved = await saveCloudSession(cloudUid, {
        ...payload,
        clientId: clientIdRef.current,
        sourceOrigin: origin,
        clientUpdatedAtMs: nowMs,
      });
      lastSyncedSessionHashRef.current = nextHash;
      lastRemoteSessionMsRef.current = Math.max(
        lastRemoteSessionMsRef.current,
        saved.clientUpdatedAtMs,
      );
      setLastCloudSyncAt(saved.updatedAtMs);
      setLastCloudOrigin(origin);
      setCloudSyncStatus("synced");
      setCloudSyncError(null);
      showToast("Sesi berhasil disinkronkan ke Cloud Firebase");
    } catch (err) {
      setCloudSyncStatus("error");
      setCloudSyncError(formatCloudSyncError(err));
      throw err;
    }
  }, [authReady, profileReady, cloudUid, showToast]);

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
      const trimRange = resolveTrimRange(stateRef.current, engine.getDuration());
      const nowPos = engine.getCurrentTime();
      if (
        trimRange.isTrimmed &&
        (nowPos < trimRange.start - 0.05 || nowPos >= trimRange.end - 0.1)
      ) {
        engine.seek(trimRange.start);
        setCurrentTime(trimRange.start);
      }
      const startThreshold = trimRange.isTrimmed ? trimRange.start + 0.25 : 0.25;
      const countInBars = stateRef.current.metroCountInBars;
      if (countInBars > 0 && engine.getCurrentTime() < startThreshold) {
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

  const handleToggleOpeningSound = useCallback(() => {
    setOpeningSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("ty-visualizer-opening-sound-enabled", next ? "true" : "false");
      } catch {
        // ignore storage errors
      }
      showToast(
        next
          ? "Musik Opening diaktifkan permanen"
          : "Musik Opening dimatikan permanen",
      );
      return next;
    });
  }, [showToast]);

  const handleEnterFullscreen = useCallback(() => {
    const canFs = supportsFullscreenApi();
    void requestAppFullscreen().then((entered) => {
      if (entered) {
        setFsBlockedMessage(null);
        isFullscreenRef.current = true;
        setIsFullscreen(true);
        return;
      }
      const msg = !canFs
        ? "Browser/perangkat ini tidak mendukung Fullscreen API otomatis. Gunakan tombol F11 di komputer atau browser yang mendukung layar penuh."
        : "Mode layar penuh diblokir oleh browser atau iframe. Klik 'Aktifkan Layar Penuh' lagi, tekan F11, atau buka aplikasi langsung di tab browser.";
      setFsBlockedMessage(msg);
      showToast(msg);
    });
  }, [showToast]);

  const handleToggleFullscreen = useCallback(() => {
    if (isFullscreenActive()) {
      showToast("Mode Layar Penuh wajib aktif untuk mengakses aplikasi.");
      return;
    }
    handleEnterFullscreen();
  }, [handleEnterFullscreen, showToast]);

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

  const handlePlayTrimPreview = useCallback(async () => {
    const engine = audioEngineRef.current;
    if (!engine || !engine.hasAudio()) return;
    const range = resolveTrimRange(stateRef.current, engine.getDuration());
    engine.seek(range.start);
    setCurrentTime(range.start);
    await engine.play();
    setIsPlaying(true);
    if (stateRef.current.metroSyncPlayback && !engine.isMetronomeRunning()) {
      await engine.startMetronome();
      setIsMetroPlaying(true);
    }
  }, []);

  const handleResetTrim = useCallback(() => {
    setState((prev) => ({
      ...prev,
      trimEnabled: false,
      trimStart: 0,
      trimEnd: 0,
      trimFadeInSec: 0,
      trimFadeOutSec: 0,
    }));
    showToast("Pemotongan audio direset ke durasi penuh");
  }, [showToast]);

  const handleRunAutoHighlight = useCallback(
    async (requestedWindow?: HighlightWindowSec) => {
      const file = audioFileRef.current;
      if (!file) {
        showToast("Import file audio terlebih dahulu");
        return;
      }
      const winSec = requestedWindow ?? highlightWindowSec;
      setHighlightWindowSec(winSec);
      setHighlightError(null);
      setIsAnalyzingHighlights(true);
      try {
        const cached =
          highlightCacheRef.current.file === file ? highlightCacheRef.current.envelope : null;
        const result = await analyzeAudioFileHighlights(file, winSec, cached, 3);
        // Ignore stale result if user swapped audio while decoding
        if (audioFileRef.current !== file) return;
        highlightCacheRef.current = { file, envelope: result.envelope };
        setHighlights(result.candidates);
        if (result.candidates.length > 0) {
          showToast(
            `${result.candidates.length} rekomendasi highlight (${winSec} dtk) siap dipakai`,
          );
        } else {
          setHighlightError("Tidak ditemukan segmen highlight pada audio ini.");
        }
      } catch (err) {
        if (audioFileRef.current !== file) return;
        setHighlightError(
          err instanceof Error
            ? err.message
            : "Gagal menganalisis file audio untuk Auto Highlight.",
        );
      } finally {
        if (audioFileRef.current === file) {
          setIsAnalyzingHighlights(false);
        }
      }
    },
    [highlightWindowSec, showToast],
  );

  const handleApplyHighlight = useCallback(
    (candidate: HighlightCandidate) => {
      setState((prev) => ({
        ...prev,
        trimEnabled: true,
        trimStart: Number(candidate.startSec.toFixed(2)),
        trimEnd: Number(candidate.endSec.toFixed(2)),
      }));
      showToast(
        `${candidate.label} diterapkan (${formatTime(candidate.startSec)} – ${formatTime(candidate.endSec)})`,
      );
    },
    [showToast],
  );

  const handlePreviewHighlight = useCallback(async (candidate: HighlightCandidate) => {
    const engine = audioEngineRef.current;
    if (!engine || !engine.hasAudio()) return;
    engine.seek(candidate.startSec);
    setCurrentTime(candidate.startSec);
    await engine.play();
    setIsPlaying(true);
    if (stateRef.current.metroSyncPlayback && !engine.isMetronomeRunning()) {
      await engine.startMetronome();
      setIsMetroPlaying(true);
    }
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

  const refreshProjectStorageInfo = useCallback(async () => {
    const est = await getBrowserStorageEstimate();
    setStorageQuotaBytes(est.quotaBytes);
    setStorageUsageBytes(est.usageBytes);
    const activeAudio = audioFileRef.current;
    if (activeAudio) {
      const check = await checkAudioAssetExists(activeAudio);
      setAudioAlreadyDeduplicated(check.exists);
    } else {
      setAudioAlreadyDeduplicated(false);
    }
  }, []);

  const handleRelinkProjectAudio = useCallback(
    (file: File) => {
      pendingRelinkDurationRef.current = missingAudioNotice?.expectedDurationSec ?? null;
      attachAudioFile(file, { keepTitle: true, keepTrim: true });
      void saveMediaBlob("audio", file, file.name).catch(() => {});
      void refreshProjectStorageInfo();
    },
    [attachAudioFile, missingAudioNotice, refreshProjectStorageInfo]
  );

  // Save / Load Studio Project JSON (with optional embedded audio)
  const handleSaveProject = useCallback(async () => {
    const activeAudio = audioFileRef.current;
    const activeDuration = audioEngineRef.current?.getDuration() ?? 0;
    const audioMeta = activeAudio
      ? buildProjectAudioMeta(activeAudio, { durationSec: activeDuration })
      : null;

    let embeddedAudio: StudioProjectFilePayload["embeddedAudio"] = null;
    if (includeAudioInProject && activeAudio && audioMeta) {
      const fit = evaluateAudioStorageFit({
        fileSizeBytes: activeAudio.size,
        mode: "json",
      });
      if (fit.level === "blocked") {
        showToast(
          fit.message ||
            "Audio terlalu besar untuk disematkan ke file .JSON. Matikan opsi Include Audio."
        );
        return;
      }
      try {
        const dataUrl = await fileToAudioDataUrl(activeAudio);
        embeddedAudio = { ...audioMeta, dataUrl };
      } catch {
        showToast("Gagal membaca file audio untuk disimpan ke .JSON");
        return;
      }
    }

    const payload: StudioProjectFilePayload = {
      version: embeddedAudio ? 3 : 2,
      savedAt: new Date().toISOString(),
      state,
      rawLyricsText,
      includeAudio: Boolean(embeddedAudio),
      audioMeta,
      ...(embeddedAudio ? { embeddedAudio } : {}),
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
    showToast(
      embeddedAudio
        ? `Proyek (.json) + audio (${formatAudioSize(activeAudio!.size)}) berhasil disimpan`
        : "Proyek studio (.json) berhasil disimpan (tanpa file audio)"
    );
  }, [includeAudioInProject, state, rawLyricsText, showToast]);

  const handleSaveNamedProject = useCallback(
    async (name: string) => {
      try {
        const activeAudio = audioFileRef.current;
        if (includeAudioInProject && activeAudio) {
          const est = await getBrowserStorageEstimate();
          const check = await checkAudioAssetExists(activeAudio);
          const fit = evaluateAudioStorageFit({
            fileSizeBytes: activeAudio.size,
            mode: "library",
            quotaBytes: est.quotaBytes,
            usageBytes: est.usageBytes,
            alreadyDeduplicated: check.exists,
          });
          if (fit.level === "blocked") {
            showToast(fit.message || "Ruang browser tidak cukup untuk menyimpan audio.");
            return;
          }
        }

        const saved = await saveNamedLibraryProject({
          name,
          state: stateRef.current,
          includeAudio: includeAudioInProject,
          rawLyricsText,
          audioDurationSec: audioEngineRef.current?.getDuration() ?? 0,
          files: {
            audio: activeAudio,
            bgImage: bgImageFileRef.current,
            bgVideo: bgVideoFileRef.current,
            logo: logoFileRef.current,
          },
        });
        const list = await listNamedLibraryProjects();
        setSavedProjects(list);
        setActiveProjectId(saved.id);
        const savedMeta = await saveProjectMetaExtension({
          projectId: saved.id,
          status: projectMetaMap[saved.id]?.status ?? "active",
          projectType:
            Object.keys(emotionalRenders).length > 0 || aiResult ? "integrated" : "visualizer",
          lastWorkspace: activeRoute === "projects" ? "visualizer" : activeRoute,
          thumbnailDataUrl: projectMetaMap[saved.id]?.thumbnailDataUrl ?? null,
          updatedAt: Date.now(),
        });
        setProjectMetaMap((prev) => ({ ...prev, [saved.id]: savedMeta }));
        void refreshProjectStorageInfo();
        if (authReady && profileReady && cloudUid) {
          void saveCloudProject(cloudUid, {
            id: saved.id,
            name: saved.name,
            state: saved.state,
            rawLyricsText,
            audioName: saved.audioName,
            audioSizeBytes: saved.audioMeta?.size ?? activeAudio?.size ?? 0,
            audioAssetId: saved.audioAssetId,
            bgImageName: saved.bgImageName,
            bgVideoName: saved.bgVideoName,
            logoName: saved.logoName,
          }).catch((err) => {
            setCloudSyncError(formatCloudSyncError(err));
          });
        }
        if (includeAudioInProject && activeAudio) {
          showToast(
            saved.audioDeduplicated
              ? `Proyek "${name}" tersimpan (audio digunakan ulang tanpa duplikasi)`
              : `Proyek "${name}" + audio (${formatAudioSize(activeAudio.size)}) tersimpan`
          );
        } else {
          showToast(`Proyek "${name}" tersimpan (tanpa file audio)`);
        }
      } catch (err) {
        const isQuota =
          err instanceof DOMException &&
          (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED");
        showToast(
          isQuota
            ? "Penyimpanan browser penuh. Hapus proyek lama atau matikan Include Audio."
            : "Gagal menyimpan proyek ke penyimpanan browser"
        );
      }
    },
    [authReady, profileReady, cloudUid, includeAudioInProject, rawLyricsText, refreshProjectStorageInfo, showToast]
  );

  const handleOpenNamedProject = useCallback(
    async (id: string) => {
      try {
        const loaded = await loadNamedLibraryProject(id);
        if (!loaded) {
          showToast("Proyek tidak ditemukan");
          return;
        }
        setActiveProjectId(id);
        const wantCustomImg = loaded.summary.state?.bgPreset === "custom_image";
        const wantCustomVid = loaded.summary.state?.bgPreset === "custom_video";
        setState((prev) => ({
          ...prev,
          ...sanitizeStudioState(loaded.summary.state, {
            keepCustomBgImage: Boolean(loaded.files.bgImage) || (wantCustomImg && Boolean(bgImageRef.current)),
            keepCustomBgVideo: Boolean(loaded.files.bgVideo) || (wantCustomVid && Boolean(bgVideoRef.current)),
            fallbackBgPreset: prev.bgPreset,
          }),
        }));
        if (typeof loaded.summary.rawLyricsText === "string") {
          setRawLyricsText(loaded.summary.rawLyricsText);
          setLyrics(
            hasLrcTimestamps(loaded.summary.rawLyricsText)
              ? parseLrc(loaded.summary.rawLyricsText)
              : plainTextToDraftLyrics(loaded.summary.rawLyricsText, 5)
          );
        }
        if (loaded.files.bgImage) {
          attachBgImage(loaded.files.bgImage, true, wantCustomImg);
          void saveMediaBlob("bgImage", loaded.files.bgImage, loaded.files.bgImage.name).catch(() => {});
        }
        if (loaded.files.bgVideo) {
          attachBgVideo(loaded.files.bgVideo, true, wantCustomVid);
          void saveMediaBlob("bgVideo", loaded.files.bgVideo, loaded.files.bgVideo.name).catch(() => {});
        }
        if (loaded.files.logo) {
          attachLogo(loaded.files.logo, true);
          void saveMediaBlob("logo", loaded.files.logo, loaded.files.logo.name).catch(() => {});
        }

        if (loaded.files.audio) {
          attachAudioFile(loaded.files.audio, { keepTitle: true, keepTrim: true, silent: true });
          void saveMediaBlob("audio", loaded.files.audio, loaded.files.audio.name).catch(() => {});
          setMissingAudioNotice(null);
          showToast(`Proyek "${loaded.summary.name}" dibuka`);
        } else {
          const expectedName = loaded.summary.audioMeta?.name ?? loaded.summary.audioName ?? null;
          const expectedSize = loaded.summary.audioMeta?.size ?? null;
          const currentMatches = Boolean(
            audioFileRef.current &&
              expectedName &&
              audioFileRef.current.name === expectedName &&
              (!expectedSize || audioFileRef.current.size === expectedSize)
          );
          const notice = buildMissingAudioNotice({
            source: "library",
            projectName: loaded.summary.name,
            includeAudio: loaded.summary.includeAudio,
            audioMeta: loaded.summary.audioMeta,
            legacyAudioName: loaded.summary.audioName,
            hadAudioFlag: loaded.summary.hasAudio,
            hasResolvedAudio: currentMatches,
          });
          setMissingAudioNotice(notice);
          showToast(
            notice
              ? `Proyek "${loaded.summary.name}" dibuka — file audio perlu dipilih ulang`
              : `Proyek "${loaded.summary.name}" dibuka`
          );
        }
        void refreshProjectStorageInfo();
      } catch {
        showToast("Gagal membuka proyek");
      }
    },
    [attachAudioFile, attachBgImage, attachBgVideo, attachLogo, refreshProjectStorageInfo, showToast]
  );

  const handleDeleteNamedProject = useCallback(
    async (id: string) => {
      await deleteNamedLibraryProject(id);
      await deleteProjectMetaExtension(id);
      const list = await listNamedLibraryProjects();
      setSavedProjects(list);
      setProjectMetaMap((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      if (activeProjectId === id) setActiveProjectId(null);
      void refreshProjectStorageInfo();
      if (authReady && profileReady && cloudUid) {
        void deleteCloudProject(cloudUid, id).catch((err) => {
          setCloudSyncError(formatCloudSyncError(err));
        });
      }
      showToast("Proyek dihapus dari penyimpanan browser");
    },
    [activeProjectId, authReady, profileReady, cloudUid, refreshProjectStorageInfo, showToast]
  );

  const handleRenameNamedProject = useCallback(
    async (id: string, newName: string) => {
      const updated = await renameNamedLibraryProject(id, newName);
      if (!updated) {
        showToast("Gagal mengganti nama proyek");
        return;
      }
      setSavedProjects(await listNamedLibraryProjects());
      showToast(`Nama proyek diubah menjadi "${updated.name}"`);
    },
    [showToast]
  );

  const handleDuplicateNamedProject = useCallback(
    async (id: string) => {
      const copy = await duplicateNamedLibraryProject(id);
      if (!copy) {
        showToast("Gagal menduplikat proyek");
        return;
      }
      const prevMeta = projectMetaMap[id];
      const nextMeta = await saveProjectMetaExtension({
        projectId: copy.id,
        status: "active",
        projectType: prevMeta?.projectType ?? "visualizer",
        lastWorkspace: prevMeta?.lastWorkspace ?? "visualizer",
        thumbnailDataUrl: prevMeta?.thumbnailDataUrl ?? null,
        updatedAt: Date.now(),
      });
      setProjectMetaMap((prev) => ({ ...prev, [copy.id]: nextMeta }));
      setSavedProjects(await listNamedLibraryProjects());
      void refreshProjectStorageInfo();
      showToast(`Proyek diduplikat: "${copy.name}" (audio dipakai ulang)`);
    },
    [projectMetaMap, refreshProjectStorageInfo, showToast]
  );

  const handleToggleArchiveProject = useCallback(
    async (id: string) => {
      const prevMeta = projectMetaMap[id];
      const nextStatus = prevMeta?.status === "archived" ? "active" : "archived";
      const nextMeta = await saveProjectMetaExtension({
        projectId: id,
        status: nextStatus,
        projectType: prevMeta?.projectType ?? "visualizer",
        lastWorkspace: prevMeta?.lastWorkspace ?? "visualizer",
        thumbnailDataUrl: prevMeta?.thumbnailDataUrl ?? null,
        archivedAt: nextStatus === "archived" ? Date.now() : null,
        updatedAt: Date.now(),
      });
      setProjectMetaMap((prev) => ({ ...prev, [id]: nextMeta }));
      showToast(
        nextStatus === "archived"
          ? "Proyek dipindahkan ke arsip"
          : "Proyek dipulihkan ke daftar aktif"
      );
    },
    [projectMetaMap, showToast]
  );

  const handleRecordPackageHistory = useCallback(
    async (params: {
      projectName: string;
      packageRootName: string;
      zipFilename: string;
      fileCount: number;
      sizeBytes: number;
      status: "completed" | "failed" | "cancelled";
      verifiedCrc: boolean;
      zipBlob?: Blob | null;
      errorMessage?: string | null;
      categoriesIncluded?: string[];
    }) => {
      await recordExportHistory(params);
      setExportHistory(await listExportHistory());
    },
    []
  );

  const handleDeleteExportHistory = useCallback(
    async (id: string) => {
      await deleteExportHistoryItem(id);
      setExportHistory(await listExportHistory());
      showToast("Riwayat ekspor dihapus");
    },
    [showToast]
  );

  const handleDeleteEmotionalProjectGlobal = useCallback(
    async (id: string) => {
      await deleteEmotionalProject(id);
      setEmotionalProjects(await listEmotionalProjects());
      showToast("Proyek emotional dihapus");
    },
    [showToast]
  );

  const handleDeleteAiDraftGlobal = useCallback(
    async (id: string) => {
      await deleteAiDraft(id);
      setAiDrafts(await listAiDrafts());
      showToast("Draft AI dihapus");
    },
    [showToast]
  );

  const handleOpenCloudProject = useCallback(
    (project: CloudProjectRecord) => {
      setState((prev) => {
        const hasLocalBgImg = Boolean(bgImageRef.current || bgImageFileRef.current);
        const hasLocalBgVid = Boolean(bgVideoRef.current || bgVideoFileRef.current);
        const sanitized = sanitizeStudioState(project.state, {
          keepCustomBgImage: hasLocalBgImg,
          keepCustomBgVideo: hasLocalBgVid,
          fallbackBgPreset: prev.bgPreset,
        });
        const nextBgPreset = resolveSyncedBgPreset({
          localPreset: prev.bgPreset,
          remotePreset: project.state?.bgPreset,
          sanitizedRemotePreset: sanitized.bgPreset,
          defaultPreset: DEFAULT_STUDIO_STATE.bgPreset,
          hasLocalBgImage: hasLocalBgImg,
          hasLocalBgVideo: hasLocalBgVid,
          isHydrated: hasHydratedRef.current,
          isPhotoPreset: (id) => BG_PRESETS.find((p) => p.id === id)?.kind === "photo",
        });
        return {
          ...prev,
          ...sanitized,
          bgPreset: nextBgPreset,
        };
      });
      if (typeof project.rawLyricsText === "string") {
        setRawLyricsText(project.rawLyricsText);
        setLyrics(
          hasLrcTimestamps(project.rawLyricsText)
            ? parseLrc(project.rawLyricsText)
            : plainTextToDraftLyrics(project.rawLyricsText, 5)
        );
      }

      const expectedName = project.audioName;
      const expectedSize = project.audioSizeBytes || null;
      const currentMatches = Boolean(
        audioFileRef.current &&
          expectedName &&
          audioFileRef.current.name === expectedName &&
          (!expectedSize || audioFileRef.current.size === expectedSize)
      );
      if (currentMatches) {
        setMissingAudioNotice(null);
        showToast(`Proyek cloud "${project.name}" dibuka`);
      } else {
        const notice = buildMissingAudioNotice({
          source: "library",
          projectName: project.name,
          includeAudio: false,
          audioMeta: expectedName
            ? {
                name: expectedName,
                size: expectedSize ?? 0,
                type: "audio/mpeg",
                lastModified: project.updatedAtMs,
              }
            : null,
          legacyAudioName: expectedName,
          hadAudioFlag: Boolean(expectedName),
          hasResolvedAudio: false,
        });
        setMissingAudioNotice(notice);
        showToast(
          notice
            ? `Proyek cloud "${project.name}" dibuka — pilih ulang file audio`
            : `Proyek cloud "${project.name}" dibuka`
        );
      }
    },
    [showToast]
  );

  const handleSaveBrandingPreset = useCallback(
    async (name: string): Promise<boolean> => {
      const config = extractBrandingConfig(stateRef.current);
      const saved = await saveBrandingPreset({
        name,
        config,
        logoFile: logoFileRef.current,
      });
      const list = await listBrandingPresets();
      localBrandingPresetsRef.current = list;
      setBrandingPresets(
        mergeBrandingPresets(list, Array.from(cloudBrandingMapRef.current.values())),
      );
      if (authReady && profileReady && cloudUid) {
        void saveCloudBrandingPreset(cloudUid, {
          id: saved.id,
          name: saved.name,
          config: saved.config,
          logoName: saved.logoName,
        }).catch((err) => {
          setCloudSyncError(formatCloudSyncError(err));
        });
      }
      showToast(`Preset branding "${name}" tersimpan`);
      return true;
    },
    [authReady, profileReady, cloudUid, showToast]
  );

  const handleOverwriteBrandingPreset = useCallback(
    async (id: string, name: string): Promise<void> => {
      const config = extractBrandingConfig(stateRef.current);
      const saved = await saveBrandingPreset({
        id,
        name,
        config,
        logoFile: logoFileRef.current,
      });
      const list = await listBrandingPresets();
      localBrandingPresetsRef.current = list;
      setBrandingPresets(
        mergeBrandingPresets(list, Array.from(cloudBrandingMapRef.current.values())),
      );
      if (authReady && profileReady && cloudUid) {
        void saveCloudBrandingPreset(cloudUid, {
          id: saved.id,
          name: saved.name,
          config: saved.config,
          logoName: saved.logoName,
        }).catch((err) => {
          setCloudSyncError(formatCloudSyncError(err));
        });
      }
      showToast(`Preset branding "${name}" diperbarui`);
    },
    [authReady, profileReady, cloudUid, showToast]
  );

  const handleApplyBrandingPreset = useCallback(
    async (id: string): Promise<void> => {
      const loaded = await loadBrandingPreset(id);
      if (loaded) {
        setState((prev) => applyBrandingConfig(prev, loaded.summary.config));
        if (loaded.logoFile) {
          attachLogo(loaded.logoFile, true);
          void saveMediaBlob("logo", loaded.logoFile, loaded.logoFile.name).catch(() => {});
        } else {
          handleClearLogo();
        }
        showToast(`Branding "${loaded.summary.name}" diterapkan`);
        return;
      }

      const cloudPreset = cloudBrandingMapRef.current.get(id);
      if (cloudPreset) {
        setState((prev) => applyBrandingConfig(prev, cloudPreset.config));
        showToast(`Branding "${cloudPreset.name}" diterapkan dari Cloud`);
        return;
      }
      showToast("Preset branding tidak ditemukan");
    },
    [attachLogo, handleClearLogo, showToast]
  );

  const handleDeleteBrandingPreset = useCallback(
    async (id: string): Promise<void> => {
      await deleteBrandingPreset(id);
      const list = await listBrandingPresets();
      localBrandingPresetsRef.current = list;
      if (authReady && profileReady && cloudUid) {
        cloudBrandingMapRef.current.delete(id);
        void deleteCloudBrandingPreset(cloudUid, id).catch((err) => {
          setCloudSyncError(formatCloudSyncError(err));
        });
      }
      setBrandingPresets(
        mergeBrandingPresets(list, Array.from(cloudBrandingMapRef.current.values())),
      );
      showToast("Preset branding dihapus");
    },
    [authReady, profileReady, cloudUid, showToast]
  );

  const handleClearBrowserData = useCallback(async () => {
    await clearAllStudioStorage();
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(`${STORAGE_KEY}-lyrics`);
    setSavedProjects([]);
    localBrandingPresetsRef.current = [];
    setBrandingPresets(
      mergeBrandingPresets([], Array.from(cloudBrandingMapRef.current.values())),
    );
    setAudioAlreadyDeduplicated(false);
    setMissingAudioNotice(null);
    setLastSavedAt(null);
    setSaveStatus("idle");
    handleClearBgMedia();
    handleClearLogo();
    setState(DEFAULT_STUDIO_STATE);
    setLyrics([]);
    setRawLyricsText("");
    void refreshProjectStorageInfo();
    showToast("Semua data tersimpan di browser telah dibersihkan");
  }, [handleClearBgMedia, handleClearLogo, refreshProjectStorageInfo, showToast]);

  const handleLoadProject = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const raw = JSON.parse(text) as {
          state?: Partial<StudioState>;
          rawLyricsText?: string;
        };
        if (raw.state && typeof raw.state === "object") {
          setState((prev) => ({
            ...prev,
            ...sanitizeStudioState(raw.state, {
              keepCustomBgImage: Boolean(bgImageRef.current || bgImageFileRef.current),
              keepCustomBgVideo: Boolean(bgVideoRef.current || bgVideoFileRef.current),
              fallbackBgPreset: prev.bgPreset,
            }),
          }));
        }
        if (typeof raw.rawLyricsText === "string") {
          setRawLyricsText(raw.rawLyricsText);
          setLyrics(
            hasLrcTimestamps(raw.rawLyricsText)
              ? parseLrc(raw.rawLyricsText)
              : plainTextToDraftLyrics(raw.rawLyricsText, 5)
          );
        }

        const audioPayload = parseProjectAudioPayload(raw);
        let resolvedAudio = false;
        let hadEmbeddedError = false;
        if (audioPayload.embeddedAudio) {
          try {
            const restoredFile = dataUrlToAudioFile(
              audioPayload.embeddedAudio.dataUrl,
              audioPayload.embeddedAudio
            );
            attachAudioFile(restoredFile, { keepTitle: true, keepTrim: true, silent: true });
            void saveMediaBlob("audio", restoredFile, restoredFile.name).catch(() => {});
            resolvedAudio = true;
            setMissingAudioNotice(null);
          } catch {
            hadEmbeddedError = true;
          }
        }

        if (!resolvedAudio) {
          const expectedName = audioPayload.audioMeta?.name ?? null;
          const expectedSize = audioPayload.audioMeta?.size ?? null;
          const currentMatches = Boolean(
            audioFileRef.current &&
              expectedName &&
              audioFileRef.current.name === expectedName &&
              (!expectedSize || audioFileRef.current.size === expectedSize)
          );
          const notice = buildMissingAudioNotice({
            source: "json",
            projectName: file.name.replace(/\.json$/i, ""),
            includeAudio: audioPayload.includeAudio,
            audioMeta: audioPayload.audioMeta,
            hadAudioFlag: hadEmbeddedError || audioPayload.includeAudio === true,
            hasResolvedAudio: currentMatches,
          });
          setMissingAudioNotice(notice);
          showToast(
            notice
              ? `Proyek dimuat: ${file.name} — file audio perlu dipilih ulang`
              : `Proyek dimuat: ${file.name}`
          );
        } else {
          showToast(`Proyek + audio dimuat: ${file.name}`);
        }
        void refreshProjectStorageInfo();
      } catch {
        showToast("File proyek tidak valid");
      }
    },
    [attachAudioFile, refreshProjectStorageInfo, showToast]
  );

  // Studio Keyboard Shortcuts (Ctrl+Z Undo, Ctrl+Y / Ctrl+Shift+Z Redo, Space, Arrows, M, F, T)
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const inputType =
        target instanceof HTMLInputElement ? target.type.toLowerCase() : "";
      const isTextField =
        tag === "textarea" ||
        tag === "select" ||
        Boolean(target?.isContentEditable) ||
        (tag === "input" &&
          !["range", "checkbox", "radio", "button", "color"].includes(inputType));

      if (!isFullscreenRef.current) {
        if (ev.key.toLowerCase() === "f" || ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          handleEnterFullscreen();
        }
        return;
      }

      if (ev.key.toLowerCase() === "f" && !isTextField) {
        handleToggleFullscreen();
        return;
      }

      if (activeRoute !== "visualizer") {
        return;
      }

      if (ev.ctrlKey || ev.metaKey) {
        if (isTextField) return;
        const lower = ev.key.toLowerCase();
        if (lower === "z" && !ev.shiftKey) {
          ev.preventDefault();
          handleUndo();
          return;
        }
        if (lower === "y" || (lower === "z" && ev.shiftKey)) {
          ev.preventDefault();
          handleRedo();
          return;
        }
        return;
      }

      if (tag === "input" || isTextField) {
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
  }, [
    activeRoute,
    handleUndo,
    handleRedo,
    handleTogglePlay,
    handleSkip,
    handleTapSyncLine,
    handleToggleFullscreen,
    showToast,
  ]);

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
      cancelRecordingRef.current = false;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0 && !cancelRecordingRef.current) {
          recordedChunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = async () => {
        for (const t of canvasStream.getTracks()) {
          try {
            t.stop();
          } catch {
            // ignore
          }
        }
        const wasCanceled = cancelRecordingRef.current;
        cancelRecordingRef.current = false;
        isRecordingRef.current = false;
        mediaRecorderRef.current = null;
        setIsRecording(false);
        setFastExportProgress(null);
        setExportMinimized(false);
        if (wasCanceled) {
          recordedChunksRef.current = [];
          setDownloadBlob(null);
          setDownloadUrl(null);
          setRecordedDuration(0);
          setRecordingElapsed(0);
          showToast("Rekaman dibatalkan (tidak disimpan)");
          return;
        }
        setExportOpen(true);
        const wallElapsedMs = Math.max(0, performance.now() - recordStartRef.current);
        const songElapsedSec = Math.max(
          0,
          (audioEngineRef.current?.getCurrentTime() ?? 0) - recordSongStartTimeRef.current
        );
        const durationMs = Math.max(wallElapsedMs, songElapsedSec * 1000);
        const blobType = format.ext === "mp4" ? "video/mp4" : "video/webm";
        const rawBlob = new Blob(recordedChunksRef.current, { type: blobType });
        if (rawBlob.size === 0) {
          recordedChunksRef.current = [];
          setDownloadBlob(null);
          setDownloadUrl(null);
          setExportError(
            "Rekaman menghasilkan file kosong (0 byte). Browser belum berhasil mengkodekan frame video secara real-time — coba perpanjang durasi atau gunakan browser berbasis Chrome/Edge dengan akselerasi perangkat keras.",
          );
          return;
        }
        const fixedBlob = await fixRecordedVideoDuration(rawBlob, format.ext, durationMs);
        const url = registerUrl(URL.createObjectURL(fixedBlob));
        const slug = (stateRef.current.songTitle || "visualizer")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-");
        const activeTrim = resolveTrimRange(
          stateRef.current,
          audioEngineRef.current?.getDuration() ?? 0,
        );
        const clipSuffix = activeTrim.isTrimmed ? "-clip" : "";
        const finalFilename = `${slug}-${exportSettingsRef.current.resolution}${clipSuffix}.${format.ext}`;
        const dims = getExportDimensions(
          stateRef.current.aspectRatio,
          exportSettingsRef.current.resolution,
        );
        const sig = computeProjectRenderSignature({
          state: stateRef.current,
          rawLyricsText: rawLyricsTextRef.current,
          audioName: audioFileRef.current?.name ?? "",
          audioSizeBytes: audioFileRef.current?.size ?? 0,
          audioLastModified: audioFileRef.current?.lastModified ?? 0,
          bgImageName: bgImageFileRef.current?.name ?? "",
          bgVideoName: bgVideoFileRef.current?.name ?? "",
          logoName: logoFileRef.current?.name ?? "",
          resolution: exportSettingsRef.current.resolution,
          fps: exportSettingsRef.current.fps,
        });
        setRenderedVideos((prev) => ({
          ...prev,
          [stateRef.current.aspectRatio]: {
            aspectRatio: stateRef.current.aspectRatio,
            blob: fixedBlob,
            filename: finalFilename,
            durationSec: durationMs / 1000,
            width: dims.width,
            height: dims.height,
            fps: exportSettingsRef.current.fps,
            extension: format.ext,
            signature: sig,
            renderedAt: Date.now(),
          },
        }));
        setDownloadBlob(fixedBlob);
        setRecordedDuration(durationMs / 1000);
        setDownloadUrl(url);
        setDownloadFilename(finalFilename);
        triggerDownload(url, finalFilename);
        showToast(`Rekaman selesai & video ${format.ext.toUpperCase()} otomatis diunduh`);
      };

      const trimForRec = resolveTrimRange(stateRef.current, engine.getDuration());
      const startPos = trimForRec.isTrimmed ? trimForRec.start : 0;
      engine.seek(startPos);
      isRecordingRef.current = true;
      recordStartRef.current = performance.now();
      recordSongStartTimeRef.current = startPos;
      setDownloadBlob(null);
      setRecordedDuration(0);
      setRecordingElapsed(0);
      setFastExportProgress(null);
      setIsRecording(true);
      mediaRecorderRef.current = recorder;
      recorder.start(250);
      const videoTrack = canvasStream.getVideoTracks()[0] as
        | (MediaStreamTrack & { requestFrame?: () => void })
        | undefined;
      videoTrack?.requestFrame?.();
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
    setBatchItems((prev) => {
      for (const item of prev) {
        if (item.downloadUrl) URL.revokeObjectURL(item.downloadUrl);
      }
      return [];
    });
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
      isFastExportingRef.current = true;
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
        const trimRange = resolveTrimRange(
          stateRef.current,
          audioEngineRef.current?.getDuration() ?? 0,
        );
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
          presetBgImages: rendererRef.current?.getPresetImages() ?? new Map(),
          trim: trimRange.isTrimmed
            ? {
                startSec: trimRange.start,
                endSec: trimRange.end,
                fadeInSec: trimRange.fadeInSec,
                fadeOutSec: trimRange.fadeOutSec,
              }
            : undefined,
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
        const clipSuffix = trimRange.isTrimmed ? "-clip" : "";
        const finalFilename = `${slug}-${exportSettings.resolution}${clipSuffix}.${result.extension}`;
        const sig = computeProjectRenderSignature({
          state: stateRef.current,
          rawLyricsText: rawLyricsTextRef.current,
          audioName: activeAudio.name,
          audioSizeBytes: activeAudio.size,
          audioLastModified: activeAudio.lastModified,
          bgImageName: bgImageFileRef.current?.name ?? "",
          bgVideoName: bgVideoFileRef.current?.name ?? "",
          logoName: logoFileRef.current?.name ?? "",
          resolution: exportSettings.resolution,
          fps: exportSettings.fps,
        });
        setRenderedVideos((prev) => ({
          ...prev,
          [stateRef.current.aspectRatio]: {
            aspectRatio: stateRef.current.aspectRatio,
            blob: result.blob,
            filename: finalFilename,
            durationSec: result.durationSec,
            width: dims.width,
            height: dims.height,
            fps: exportSettings.fps,
            extension: result.extension,
            signature: sig,
            renderedAt: Date.now(),
          },
        }));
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
        if (err instanceof Error && err.message === "WEBCODECS_UNSUPPORTED") {
          setExportError(
            "Render Cepat gagal pada semua codec perangkat ini. Coba turunkan resolusi/30 FPS lalu klik Mulai Render Cepat lagi, atau pilih mode Real-Time secara manual."
          );
          showToast("Render Cepat gagal — tidak beralih otomatis ke Real-Time");
          return;
        }
        setExportError(err instanceof Error ? err.message : "Render cepat gagal.");
      } finally {
        fastExportAbortRef.current = null;
        isFastExportingRef.current = false;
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

  const handleToggleBatchRatio = useCallback((ratio: AspectRatio) => {
    setBatchRatios((prev) => {
      const exists = prev.includes(ratio);
      const next = exists ? prev.filter((r) => r !== ratio) : [...prev, ratio];
      return orderRatiosCanonical(next);
    });
  }, []);

  const handleStartBatchExport = useCallback(async () => {
    const activeAudio = audioFileRef.current;
    const orderedRatios = orderRatiosCanonical(batchRatios);
    if (!activeAudio) {
      setExportError("Upload audio terlebih dahulu sebelum menjalankan Batch Export.");
      return;
    }
    if (!fastExportSupported) {
      setExportError("Browser Anda belum mendukung WebCodecs untuk Batch Export cepat.");
      return;
    }
    if (orderedRatios.length === 0) {
      setExportError("Pilih minimal satu rasio video untuk Batch Export.");
      return;
    }

    setExportError(null);
    if (downloadUrl) {
      URL.revokeObjectURL(downloadUrl);
      setDownloadUrl(null);
    }
    setDownloadBlob(null);
    setRecordedDuration(0);
    setRecordingElapsed(0);
    setBatchItems((prev) => {
      for (const item of prev) {
        if (item.downloadUrl) URL.revokeObjectURL(item.downloadUrl);
      }
      return [];
    });

    const trimRange = resolveTrimRange(
      stateRef.current,
      audioEngineRef.current?.getDuration() ?? 0,
    );
    const initialItems = buildBatchExportItems(
      orderedRatios,
      exportSettings.resolution,
      stateRef.current.songTitle,
      trimRange.isTrimmed,
      "mp4",
    );

    batchCancelRef.current = false;
    isFastExportingRef.current = true;
    isRecordingRef.current = true;
    setIsRecording(true);
    setBatchItems(initialItems);

    let doneCount = 0;
    let errorCount = 0;
    let cancelled = false;

    for (const item of initialItems) {
      if (batchCancelRef.current) {
        cancelled = true;
        break;
      }

      setBatchItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, status: "rendering", percent: 2 } : it)),
      );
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

      const abort = new AbortController();
      fastExportAbortRef.current = abort;

      try {
        const result = await exportVideoFastBackground({
          audioFile: activeAudio,
          width: item.width,
          height: item.height,
          fps: exportSettings.fps,
          // Shallow clone preserves live preview canvas aspect ratio
          state: { ...stateRef.current, aspectRatio: item.aspectRatio },
          lyrics: lyricsRef.current,
          rendererFactory: () => new VisualizerRenderer(),
          bgImageEl: bgImageRef.current,
          bgVideoEl: bgVideoRef.current,
          logoImageEl: logoImageRef.current ?? defaultLogoImageRef.current,
          presetBgImages: rendererRef.current?.getPresetImages() ?? new Map(),
          trim: trimRange.isTrimmed
            ? {
                startSec: trimRange.start,
                endSec: trimRange.end,
                fadeInSec: trimRange.fadeInSec,
                fadeOutSec: trimRange.fadeOutSec,
              }
            : undefined,
          signal: abort.signal,
          onProgress: (p) => {
            setFastExportProgress(p);
            setRecordingElapsed(p.elapsedSec);
            setBatchItems((prev) =>
              prev.map((it) => (it.id === item.id ? { ...it, percent: p.percent } : it)),
            );
          },
        });

        const url = URL.createObjectURL(result.blob);
        objectUrlsRef.current.push(url);
        const finalFilename = formatBatchFilename(
          stateRef.current.songTitle,
          item.aspectRatio,
          exportSettings.resolution,
          trimRange.isTrimmed,
          result.extension,
        );
        const sig = computeProjectRenderSignature({
          state: stateRef.current,
          rawLyricsText: rawLyricsTextRef.current,
          audioName: activeAudio.name,
          audioSizeBytes: activeAudio.size,
          audioLastModified: activeAudio.lastModified,
          bgImageName: bgImageFileRef.current?.name ?? "",
          bgVideoName: bgVideoFileRef.current?.name ?? "",
          logoName: logoFileRef.current?.name ?? "",
          resolution: exportSettings.resolution,
          fps: exportSettings.fps,
        });
        setRenderedVideos((prev) => ({
          ...prev,
          [item.aspectRatio]: {
            aspectRatio: item.aspectRatio,
            blob: result.blob,
            filename: finalFilename,
            durationSec: result.durationSec,
            width: item.width,
            height: item.height,
            fps: exportSettings.fps,
            extension: result.extension,
            signature: sig,
            renderedAt: Date.now(),
          },
        }));

        doneCount += 1;
        setBatchItems((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? {
                  ...it,
                  status: "done",
                  percent: 100,
                  filename: finalFilename,
                  downloadUrl: url,
                  sizeBytes: result.blob.size,
                  durationSec: result.durationSec,
                }
              : it,
          ),
        );
        triggerDownload(url, finalFilename);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          cancelled = true;
          setBatchItems((prev) =>
            prev.map((it) =>
              it.status === "rendering" || it.status === "pending"
                ? { ...it, status: "cancelled" }
                : it,
            ),
          );
          break;
        }
        errorCount += 1;
        const msg =
          err instanceof Error && err.message === "WEBCODECS_UNSUPPORTED"
            ? "WebCodecs tidak tersedia"
            : err instanceof Error
              ? err.message
              : "Gagal merender rasio ini";
        setBatchItems((prev) =>
          prev.map((it) => (it.id === item.id ? { ...it, status: "error", error: msg } : it)),
        );
      } finally {
        fastExportAbortRef.current = null;
      }
    }

    if (cancelled) {
      setBatchItems((prev) =>
        prev.map((it) =>
          it.status === "rendering" || it.status === "pending" ? { ...it, status: "cancelled" } : it,
        ),
      );
      showToast(
        doneCount > 0
          ? `Batch dibatalkan (${doneCount} video sudah diunduh)`
          : "Batch export dibatalkan",
      );
    } else if (errorCount === 0) {
      showToast(`Batch export selesai: ${doneCount} video otomatis diunduh`);
    } else {
      showToast(`Batch selesai: ${doneCount} berhasil, ${errorCount} gagal`);
    }

    fastExportAbortRef.current = null;
    batchCancelRef.current = false;
    isFastExportingRef.current = false;
    isRecordingRef.current = false;
    setIsRecording(false);
    setFastExportProgress(null);
    setExportMinimized(false);
    setExportOpen(true);
  }, [batchRatios, downloadUrl, exportSettings, fastExportSupported, showToast, triggerDownload]);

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

  const handleCancelRecording = useCallback(() => {
    setExportMinimized(false);
    setExportError(null);
    batchCancelRef.current = true;
    if (fastExportAbortRef.current) {
      fastExportAbortRef.current.abort();
      fastExportAbortRef.current = null;
      isFastExportingRef.current = false;
      isRecordingRef.current = false;
      setIsRecording(false);
      setFastExportProgress(null);
      setDownloadBlob(null);
      setDownloadUrl(null);
      setRecordedDuration(0);
      setRecordingElapsed(0);
      setBatchItems((prev) =>
        prev.map((it) =>
          it.status === "rendering" || it.status === "pending" ? { ...it, status: "cancelled" } : it,
        ),
      );
      return;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === "recording") {
      cancelRecordingRef.current = true;
      recordedChunksRef.current = [];
      try {
        recorder.stop();
      } catch {
        cancelRecordingRef.current = false;
        isRecordingRef.current = false;
        mediaRecorderRef.current = null;
        setIsRecording(false);
        setDownloadBlob(null);
        setDownloadUrl(null);
        setRecordedDuration(0);
        setRecordingElapsed(0);
        showToast("Rekaman dibatalkan (tidak disimpan)");
      }
    } else {
      isRecordingRef.current = false;
      setIsRecording(false);
      setFastExportProgress(null);
      setDownloadBlob(null);
      setDownloadUrl(null);
      setRecordedDuration(0);
      setRecordingElapsed(0);
    }
    audioEngineRef.current?.pause();
    if (stateRef.current.metroSyncPlayback) {
      audioEngineRef.current?.stopMetronome();
      setIsMetroPlaying(false);
      setActiveBeat(-1);
    }
    setIsPlaying(false);
  }, [showToast]);

  const resolutionLabel = useMemo(() => {
    const d = getExportDimensions(state.aspectRatio, exportSettings.resolution);
    return `${d.width}×${d.height}`;
  }, [state.aspectRatio, exportSettings.resolution]);

  const activeTrimRange = useMemo(
    () =>
      resolveTrimRange(
        {
          trimEnabled: state.trimEnabled,
          trimStart: state.trimStart,
          trimEnd: state.trimEnd,
          trimFadeInSec: state.trimFadeInSec,
          trimFadeOutSec: state.trimFadeOutSec,
        },
        duration,
      ),
    [
      state.trimEnabled,
      state.trimStart,
      state.trimEnd,
      state.trimFadeInSec,
      state.trimFadeOutSec,
      duration,
    ],
  );

  const currentRenderSignature = useMemo(
    () =>
      computeProjectRenderSignature({
        state,
        rawLyricsText,
        audioName: audioFile?.name ?? "",
        audioSizeBytes: audioFile?.size ?? 0,
        audioLastModified: audioFile?.lastModified ?? 0,
        bgImageName,
        bgVideoName,
        logoName,
        resolution: exportSettings.resolution,
        fps: exportSettings.fps,
      }),
    [
      state,
      rawLyricsText,
      audioFile,
      bgImageName,
      bgVideoName,
      logoName,
      exportSettings.resolution,
      exportSettings.fps,
    ],
  );

  const handleRenderPackageVideo = useCallback(
    async (ratio: AspectRatio) => {
      const activeAudio = audioFileRef.current;
      if (!activeAudio) {
        showToast("Upload audio terlebih dahulu sebelum merender video.");
        return;
      }
      if (!fastExportSupported) {
        showToast("Browser belum mendukung render cepat latar belakang untuk rasio ini.");
        return;
      }
      if (isRecordingRef.current || packageRenderRatio !== null) {
        showToast("Tunggu proses render yang sedang berjalan selesai.");
        return;
      }

      const dims = getExportDimensions(ratio, exportSettings.resolution);
      const trimRange = resolveTrimRange(
        stateRef.current,
        audioEngineRef.current?.getDuration() ?? 0,
      );
      const sig = computeProjectRenderSignature({
        state: stateRef.current,
        rawLyricsText: rawLyricsTextRef.current,
        audioName: activeAudio.name,
        audioSizeBytes: activeAudio.size,
        audioLastModified: activeAudio.lastModified,
        bgImageName: bgImageFileRef.current?.name ?? "",
        bgVideoName: bgVideoFileRef.current?.name ?? "",
        logoName: logoFileRef.current?.name ?? "",
        resolution: exportSettings.resolution,
        fps: exportSettings.fps,
      });

      setPackageRenderRatio(ratio);
      setPackageRenderPercent(2);
      isFastExportingRef.current = true;
      const abort = new AbortController();
      try {
        const result = await exportVideoFastBackground({
          audioFile: activeAudio,
          width: dims.width,
          height: dims.height,
          fps: exportSettings.fps,
          state: { ...stateRef.current, aspectRatio: ratio },
          lyrics: lyricsRef.current,
          rendererFactory: () => new VisualizerRenderer(),
          bgImageEl: bgImageRef.current,
          bgVideoEl: bgVideoRef.current,
          logoImageEl: logoImageRef.current ?? defaultLogoImageRef.current,
          presetBgImages: rendererRef.current?.getPresetImages() ?? new Map(),
          trim: trimRange.isTrimmed
            ? {
                startSec: trimRange.start,
                endSec: trimRange.end,
                fadeInSec: trimRange.fadeInSec,
                fadeOutSec: trimRange.fadeOutSec,
              }
            : undefined,
          signal: abort.signal,
          onProgress: (p) => setPackageRenderPercent(p.percent),
        });
        const finalFilename = formatBatchFilename(
          stateRef.current.songTitle,
          ratio,
          exportSettings.resolution,
          trimRange.isTrimmed,
          result.extension,
        );
        setRenderedVideos((prev) => ({
          ...prev,
          [ratio]: {
            aspectRatio: ratio,
            blob: result.blob,
            filename: finalFilename,
            durationSec: result.durationSec,
            width: dims.width,
            height: dims.height,
            fps: exportSettings.fps,
            extension: result.extension,
            signature: sig,
            renderedAt: Date.now(),
          },
        }));
        showToast(`Video ${ratio} siap dimasukkan ke Content Package (.ZIP)`);
      } catch (err) {
        showToast(
          err instanceof Error ? `Gagal merender ${ratio}: ${err.message}` : `Gagal merender ${ratio}`,
        );
      } finally {
        isFastExportingRef.current = false;
        setPackageRenderRatio(null);
        setPackageRenderPercent(0);
      }
    },
    [exportSettings.fps, exportSettings.resolution, fastExportSupported, packageRenderRatio, showToast],
  );

  const navigateTo = useCallback(
    (route: StudioRouteId) => {
      setActiveRoute(route);
      if (typeof window !== "undefined") {
        const nextHash = routeToHash(route);
        if (window.location.hash !== nextHash) {
          window.location.hash = nextHash;
        }
      }
      if (route === "projects" || route === "settings" || route === "media-library" || route === "content-package") {
        void refreshProjectStorageInfo();
        void listEmotionalProjects().then(setEmotionalProjects);
        void listAiDrafts().then(setAiDrafts);
        void listExportHistory().then(setExportHistory);
      }
      if (
        activeProjectId &&
        (route === "visualizer" ||
          route === "video-editor" ||
          route === "emotional" ||
          route === "ai-generator" ||
          route === "content-package")
      ) {
        const existingMeta = projectMetaMap[activeProjectId];
        void saveProjectMetaExtension({
          projectId: activeProjectId,
          status: existingMeta?.status ?? "active",
          projectType: existingMeta?.projectType ?? "visualizer",
          lastWorkspace: route,
          thumbnailDataUrl: existingMeta?.thumbnailDataUrl ?? null,
          updatedAt: Date.now(),
        }).then((nextMeta) => {
          setProjectMetaMap((prev) => ({ ...prev, [activeProjectId]: nextMeta }));
        });
      }
    },
    [activeProjectId, projectMetaMap, refreshProjectStorageInfo],
  );

  const handleConsumeAiHandoff = useCallback(() => {
    setPendingAiHandoff(null);
  }, []);

  const handleUseLibraryTemplate = useCallback(
    (handoff: PendingEditorTemplateHandoff) => {
      setPendingEditorTemplate(handoff);
      navigateTo("video-editor");
    },
    [navigateTo],
  );

  const handleConsumePendingEditorTemplate = useCallback(() => {
    setPendingEditorTemplate(null);
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setActiveRoute(parseRouteFromHash(window.location.hash));
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = buildDocumentTitle(activeRoute);
    }
  }, [activeRoute]);

  const projectManifest = useMemo(
    () =>
      buildActiveProjectManifest({
        state,
        lyrics,
        rawLyricsText,
        audioName: audioFile?.name ?? (audioName || null),
        audioSizeBytes: audioFile?.size ?? 0,
        durationSec: duration,
        bgImageName: bgImageName || null,
        bgVideoName: bgVideoName || null,
        logoName: logoName || null,
        renderedVideos,
      }),
    [state, lyrics, rawLyricsText, audioFile, audioName, duration, bgImageName, bgVideoName, logoName, renderedVideos],
  );

  const isFsLocked = !isFullscreen;

  return (
    <div className="studio-app-shell flex h-[100dvh] flex-col overflow-hidden bg-[#09090b] text-zinc-100">
      <div
        data-testid="app-content-guard"
        aria-hidden={isFsLocked}
        inert={isFsLocked}
        className={isFsLocked ? "hidden" : "contents"}
      >
      {activeRoute === "video-editor" ? (
        <VideoEditorWorkspace
          onNavigate={navigateTo}
          onNotify={showToast}
          pendingTemplate={pendingEditorTemplate}
          onConsumePendingTemplate={handleConsumePendingEditorTemplate}
          visualizerFiles={{
            audioFile,
            bgImageFile: bgImageFileRef.current,
            bgVideoFile: bgVideoFileRef.current,
            logoFile: logoFileRef.current,
          }}
        />
      ) : activeRoute === "visualizer" ? (
        <>
          <TopBar
            aspectRatio={state.aspectRatio}
            isFullscreen={isFullscreen}
            themeMode={state.themeMode}
            themeAccent={state.themeAccent}
            saveStatus={saveStatus}
            lastSavedAt={lastSavedAt}
            savedProjects={savedProjects}
            openingSoundName={openingSoundName}
            openingSoundEnabled={openingSoundEnabled}
            onToggleOpeningSound={handleToggleOpeningSound}
            onBackToDashboard={() => navigateTo("dashboard")}
            onOpenVideoEditor={() => navigateTo("video-editor")}
            onAspectRatioChange={(ratio) => updateState({ aspectRatio: ratio })}
            onThemeModeChange={(mode) => updateState({ themeMode: mode })}
            onThemeAccentChange={(accent) => updateState({ themeAccent: accent })}
            onImportAudio={handleImportAudio}
        onImportLyrics={handleImportLyrics}
        onImportOpeningSound={handleImportOpeningSound}
        onClearOpeningSound={handleClearOpeningSound}
        onReplayOpening={handleReplayOpening}
        onSaveProject={() => void handleSaveProject()}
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
        onOpenContentPackage={() => setPackageOpen(true)}
        includeAudioInProject={includeAudioInProject}
        onToggleIncludeAudio={setIncludeAudioInProject}
        audioFileName={audioFile?.name ?? null}
        audioFileSizeBytes={audioFile?.size ?? 0}
        storageQuotaBytes={storageQuotaBytes}
        storageUsageBytes={storageUsageBytes}
        audioAlreadyDeduplicated={audioAlreadyDeduplicated}
        onOpenProjectLibrary={() => void refreshProjectStorageInfo()}
        cloudState={state}
        cloudRawLyricsText={rawLyricsText}
        cloudBgImageName={bgImageFileRef.current?.name ?? null}
        cloudBgVideoName={bgVideoFileRef.current?.name ?? null}
        cloudLogoName={logoFileRef.current?.name ?? null}
        cloudProjects={cloudProjects}
        cloudSyncStatus={cloudSyncStatus}
        lastCloudSyncAt={lastCloudSyncAt}
        lastCloudOrigin={lastCloudOrigin}
        cloudSyncError={cloudSyncError}
        onSyncCloudNow={handleSyncCloudNow}
        onOpenCloudProject={handleOpenCloudProject}
        onCloudNotify={showToast}
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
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
          trimEnabled={Boolean(state.trimEnabled)}
          trimStart={state.trimStart ?? 0}
          trimEnd={state.trimEnd ?? 0}
          trimFadeInSec={state.trimFadeInSec ?? 0}
          trimFadeOutSec={state.trimFadeOutSec ?? 0}
          onUpdateTrim={(patch) => updateState(patch)}
          onPlayTrimPreview={() => void handlePlayTrimPreview()}
          onResetTrim={handleResetTrim}
          highlights={highlights}
          highlightWindowSec={highlightWindowSec}
          isAnalyzingHighlights={isAnalyzingHighlights}
          highlightError={highlightError}
          onSelectHighlightWindow={setHighlightWindowSec}
          onRunAutoHighlight={(sec) => void handleRunAutoHighlight(sec)}
          onApplyHighlight={handleApplyHighlight}
          onPreviewHighlight={(cand) => void handlePreviewHighlight(cand)}
          missingAudioNotice={missingAudioNotice}
          onRelinkAudio={handleRelinkProjectAudio}
          onDismissMissingAudio={() => setMissingAudioNotice(null)}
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
          canUndo={historyCounts.undo > 0}
          canRedo={historyCounts.redo > 0}
          undoCount={historyCounts.undo}
          redoCount={historyCounts.redo}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onUploadBgImage={handleUploadBgImage}
          onUploadBgVideo={handleUploadBgVideo}
          onClearBgMedia={handleClearBgMedia}
          onUploadLogo={handleUploadLogo}
          onClearLogo={handleClearLogo}
          onRawLyricsChange={setRawLyricsText}
          onApplyRawLyrics={handleApplyRawLyrics}
          onApplyPlainLyrics={handleApplyPlainLyrics}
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
          brandingPresets={brandingPresets}
          onSaveBrandingPreset={handleSaveBrandingPreset}
          onApplyBrandingPreset={handleApplyBrandingPreset}
          onOverwriteBrandingPreset={handleOverwriteBrandingPreset}
          onDeleteBrandingPreset={handleDeleteBrandingPreset}
        />
      </div>
        </>
      ) : (
        <StudioShell
          activeRoute={activeRoute}
          onNavigate={navigateTo}
          manifest={projectManifest}
          themeMode={state.themeMode}
          themeAccent={state.themeAccent}
          onThemeModeChange={(mode) => updateState({ themeMode: mode })}
          onThemeAccentChange={(accent) => updateState({ themeAccent: accent })}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          openingSoundEnabled={openingSoundEnabled}
          onToggleOpeningSound={handleToggleOpeningSound}
          savedProjectsCount={savedProjects.length}
          saveStatus={saveStatus}
          exportStatusLabel={exportStatusLabel}
          savedProjects={savedProjects.map((p) => ({ id: p.id, name: p.name }))}
          onSelectProject={(id) => {
            void handleOpenNamedProject(id).then(() => {
              const target = projectMetaMap[id]?.lastWorkspace ?? "visualizer";
              navigateTo(target === "projects" ? "visualizer" : target);
            });
          }}
        >
          {activeRoute === "dashboard" && (
            <DashboardPage
              manifest={projectManifest}
              savedProjects={savedProjects}
              cloudProjects={cloudProjects}
              onNavigate={navigateTo}
              onOpenLocalProject={handleOpenNamedProject}
              onOpenCloudProject={handleOpenCloudProject}
              onQuickSaveProject={() => void handleSaveProject()}
            />
          )}

          {activeRoute === "emotional" && (
            <EmotionalContentCreatorPage
              songTitle={state.songTitle}
              artistName={state.artistName}
              projectAudioFile={audioFile}
              projectAudioName={audioFile?.name ?? (audioName || null)}
              projectAudioDurationSec={duration}
              projectBgImageEl={bgImageRef.current}
              projectBgImageName={bgImageFileRef.current?.name ?? (bgImageName || null)}
              projectBgVideoEl={bgVideoRef.current}
              projectBgVideoName={bgVideoFileRef.current?.name ?? (bgVideoName || null)}
              projectLyrics={lyrics}
              projectRawLyrics={rawLyricsText}
              pendingAiHandoff={pendingAiHandoff}
              onConsumeAiHandoff={handleConsumeAiHandoff}
              onRenderCached={(render, mode) =>
                setEmotionalRenders((prev) => ({ ...prev, [mode]: render }))
              }
              onProjectChange={(proj) => setActiveEmotionalProject(proj)}
              onNavigate={navigateTo}
              onNotify={showToast}
            />
          )}

          {activeRoute === "ai-generator" && (
            <AiContentGeneratorPage
              songTitle={state.songTitle}
              rawLyricsText={rawLyricsText}
              projectAudioFile={audioFile}
              projectAudioName={audioFile?.name ?? (audioName || null)}
              projectAudioDurationSec={duration}
              onSendToEmotionalCreator={(payload) => {
                setPendingAiHandoff(payload);
                navigateTo("emotional");
              }}
              onResultChange={setAiResult}
              onDraftsChange={setAiDrafts}
              onNavigate={navigateTo}
              onNotify={showToast}
            />
          )}

          {activeRoute === "content-package" && (
            <ContentPackagePage
              manifest={projectManifest}
              state={state}
              lyrics={lyrics}
              rawLyricsText={rawLyricsText}
              audioFile={audioFile}
              bgImageFile={bgImageFileRef.current}
              durationSec={audioFile ? activeTrimRange.duration : duration}
              trimRange={activeTrimRange}
              resolution={exportSettings.resolution}
              fps={exportSettings.fps}
              renderedVideos={renderedVideos}
              currentRenderSignature={currentRenderSignature}
              emotionalRenders={emotionalRenders}
              activeEmotionalProject={activeEmotionalProject}
              aiResult={aiResult}
              bgImageEl={bgImageRef.current}
              bgVideoEl={bgVideoRef.current}
              logoImageEl={logoImageRef.current ?? defaultLogoImageRef.current}
              presetBgImages={rendererRef.current?.getPresetImages()}
              exportHistory={exportHistory}
              onRecordHistory={handleRecordPackageHistory}
              onDeleteHistoryItem={handleDeleteExportHistory}
              onExportStatusChange={setExportStatusLabel}
              onNavigate={navigateTo}
              onOpenContentPackageModal={() => setPackageOpen(true)}
              onOpenExportModal={() => {
                setExportMinimized(false);
                setExportOpen(true);
              }}
              onNotify={showToast}
            />
          )}

          {activeRoute === "projects" && (
            <ProjectsPage
              manifest={projectManifest}
              savedProjects={savedProjects}
              cloudProjects={cloudProjects}
              projectMetaMap={projectMetaMap}
              emotionalProjects={emotionalProjects}
              aiDrafts={aiDrafts}
              state={state}
              rawLyricsText={rawLyricsText}
              audioName={audioFile?.name ?? (audioName || null)}
              audioSizeBytes={audioFile?.size ?? 0}
              bgImageName={bgImageFileRef.current?.name ?? (bgImageName || null)}
              bgVideoName={bgVideoFileRef.current?.name ?? (bgVideoName || null)}
              logoName={logoFileRef.current?.name ?? (logoName || null)}
              includeAudioInProject={includeAudioInProject}
              onToggleIncludeAudio={setIncludeAudioInProject}
              storageQuotaBytes={storageQuotaBytes}
              storageUsageBytes={storageUsageBytes}
              cloudSyncStatus={cloudSyncStatus}
              lastCloudSyncAt={lastCloudSyncAt}
              lastCloudOrigin={lastCloudOrigin}
              cloudSyncError={cloudSyncError}
              onSyncCloudNow={handleSyncCloudNow}
              onSaveNamedProject={handleSaveNamedProject}
              onOpenLocalProject={handleOpenNamedProject}
              onRenameLocalProject={handleRenameNamedProject}
              onDuplicateLocalProject={handleDuplicateNamedProject}
              onToggleArchiveProject={handleToggleArchiveProject}
              onDeleteLocalProject={handleDeleteNamedProject}
              onDeleteEmotionalProject={handleDeleteEmotionalProjectGlobal}
              onDeleteAiDraft={handleDeleteAiDraftGlobal}
              onOpenCloudProject={handleOpenCloudProject}
              onSaveJsonProject={() => void handleSaveProject()}
              onLoadJsonProject={(f) => void handleLoadProject(f)}
              onNavigate={navigateTo}
              onNotify={showToast}
            />
          )}

          {activeRoute === "templates" && (
            <TemplateLibraryPage
              onUseTemplate={handleUseLibraryTemplate}
              onNotify={showToast}
            />
          )}

          {activeRoute === "media-library" && (
            <MediaLibraryPage
              manifest={projectManifest}
              savedProjects={savedProjects}
              emotionalRendersCount={Object.keys(emotionalRenders).length}
              aiDrafts={aiDrafts}
              activeAudioAssetId={
                activeProjectId
                  ? savedProjects.find((p) => p.id === activeProjectId)?.audioAssetId ?? null
                  : null
              }
              onImportAudio={handleImportAudio}
              onUploadBgImage={handleUploadBgImage}
              onUploadBgVideo={handleUploadBgVideo}
              onImportLyrics={handleImportLyrics}
              onClearBgMedia={handleClearBgMedia}
              onNavigate={navigateTo}
              onOpenContentPackageModal={() => setPackageOpen(true)}
            />
          )}

          {activeRoute === "settings" && (
            <SettingsPage
              state={state}
              rawLyricsText={rawLyricsText}
              audioName={audioFile?.name ?? (audioName || null)}
              audioSizeBytes={audioFile?.size ?? 0}
              bgImageName={bgImageFileRef.current?.name ?? (bgImageName || null)}
              bgVideoName={bgVideoFileRef.current?.name ?? (bgVideoName || null)}
              logoName={logoFileRef.current?.name ?? (logoName || null)}
              onThemeModeChange={(mode) => updateState({ themeMode: mode })}
              onThemeAccentChange={(accent) => updateState({ themeAccent: accent })}
              openingSoundEnabled={openingSoundEnabled}
              openingSoundName={openingSoundName}
              onToggleOpeningSound={handleToggleOpeningSound}
              onImportOpeningSound={handleImportOpeningSound}
              onClearOpeningSound={handleClearOpeningSound}
              onReplayOpening={handleReplayOpening}
              isFullscreen={isFullscreen}
              onToggleFullscreen={handleToggleFullscreen}
              storageQuotaBytes={storageQuotaBytes}
              storageUsageBytes={storageUsageBytes}
              onClearBrowserData={handleClearBrowserData}
              cloudProjects={cloudProjects}
              cloudSyncStatus={cloudSyncStatus}
              lastCloudSyncAt={lastCloudSyncAt}
              lastCloudOrigin={lastCloudOrigin}
              cloudSyncError={cloudSyncError}
              onSyncCloudNow={handleSyncCloudNow}
              onOpenCloudProject={handleOpenCloudProject}
              onNavigate={navigateTo}
              onNotify={showToast}
            />
          )}

          {activeRoute === "help" && <HelpPage />}
        </StudioShell>
      )}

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
        targetDuration={audioFile ? activeTrimRange.duration : duration}
        recordedDuration={recordedDuration}
        songTitle={state.songTitle}
        artistName={state.artistName}
        downloadUrl={downloadUrl}
        downloadBlob={downloadBlob}
        downloadFilename={downloadFilename}
        exportError={exportError}
        onStartRecording={() => void handleStartRecording()}
        onStopRecording={handleStopRecording}
        onCancelRecording={handleCancelRecording}
        hasAudio={Boolean(audioFile)}
        batchEnabled={batchEnabled}
        batchRatios={batchRatios}
        batchItems={batchItems}
        onToggleBatchEnabled={setBatchEnabled}
        onToggleBatchRatio={handleToggleBatchRatio}
        onStartBatchExport={() => void handleStartBatchExport()}
        onOpenContentPackage={() => {
          setExportOpen(false);
          setPackageOpen(true);
        }}
      />

      {/* Floating Minimized Background Export Progress Pill */}
      {isRecording && exportMinimized && (() => {
        const isBatchRunning = batchItems.length > 0;
        const doneCount = batchItems.filter((it) => it.status === "done").length;
        const activeIdx = batchItems.findIndex((it) => it.status === "rendering");
        const batchPct = computeOverallBatchPercent(batchItems);
        const displayPct = isBatchRunning
          ? batchPct
          : fastExportProgress
            ? fastExportProgress.percent
            : duration > 0
              ? Math.min(100, (recordingElapsed / duration) * 100)
              : 10;
        return (
          <div
            data-testid="minimized-export-pill"
            className="fixed bottom-4 right-4 z-40 flex items-center gap-2.5 rounded-xl border border-amber-500/50 bg-[#121217]/95 px-3 py-2 shadow-2xl backdrop-blur"
          >
            <button
              type="button"
              onClick={() => {
                setExportMinimized(false);
                setExportOpen(true);
              }}
              className="flex min-w-0 items-center gap-2.5 text-left"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                  <span>
                    {isBatchRunning
                      ? `Batch ${Math.min(batchItems.length, doneCount + (activeIdx >= 0 ? 1 : 0))}/${batchItems.length} · ${batchPct}%`
                      : fastExportProgress
                        ? `Merender ${Math.round(fastExportProgress.percent)}% (${fastExportProgress.speedMultiplier.toFixed(1)}×)`
                        : `Merekam ${formatTime(recordingElapsed)}`}
                  </span>
                </div>
                <div className="mt-1 h-1 w-32 overflow-hidden rounded-full bg-zinc-800 sm:w-36">
                  <div
                    className="h-full bg-amber-500 transition-[width] duration-150"
                    style={{ width: `${displayPct}%` }}
                  />
                </div>
              </div>
              <span className="rounded bg-zinc-800 px-2 py-1 text-[10px] font-medium text-zinc-200 hover:bg-zinc-700">
                Buka
              </span>
            </button>
            <button
              type="button"
              aria-label="Batalkan proses render/rekam"
              title="Batalkan tanpa menyimpan"
              onClick={handleCancelRecording}
              className="rounded border border-red-500/40 bg-red-500/15 px-2 py-1 text-[10px] font-medium text-red-200 transition-colors hover:bg-red-500/25"
            >
              Batal
            </button>
          </div>
        );
      })()}

      <ContentPackageModal
        isOpen={packageOpen}
        onClose={() => setPackageOpen(false)}
        state={state}
        lyrics={lyrics}
        rawLyricsText={rawLyricsText}
        audioFile={audioFile}
        durationSec={audioFile ? activeTrimRange.duration : duration}
        resolution={exportSettings.resolution}
        fps={exportSettings.fps}
        onChangeResolution={(res) => setExportSettings((prev) => ({ ...prev, resolution: res }))}
        onChangeFps={(nextFps) => setExportSettings((prev) => ({ ...prev, fps: nextFps }))}
        trimActive={activeTrimRange.isTrimmed}
        trimStartSec={activeTrimRange.start}
        trimEndSec={activeTrimRange.end}
        renderedVideos={renderedVideos}
        currentRenderSignature={currentRenderSignature}
        supportsFastExport={fastExportSupported}
        isRenderingExternalVideo={isRecording}
        renderingVideoRatio={packageRenderRatio}
        renderingVideoPercent={packageRenderPercent}
        onRenderVideoRatio={handleRenderPackageVideo}
        bgImageEl={bgImageRef.current}
        bgVideoEl={bgVideoRef.current}
        logoImageEl={logoImageRef.current ?? defaultLogoImageRef.current}
        presetBgImages={rendererRef.current?.getPresetImages()}
        onRecordHistory={handleRecordPackageHistory}
        onNotify={showToast}
      />

      <GuideModal isOpen={guideOpen} onClose={() => setGuideOpen(false)} />
      </div>

      {showOpening && (
        <OpeningAnimation
          key={openingKey}
          customSoundFile={openingSoundFile}
          soundEnabled={openingSoundEnabled}
          onComplete={() => setShowOpening(false)}
        />
      )}

      {!showOpening && isFsLocked && (
        <FullscreenGate
          onEnterFullscreen={handleEnterFullscreen}
          blockedMessage={fsBlockedMessage}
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
