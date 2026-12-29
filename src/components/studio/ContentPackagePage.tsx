import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clapperboard,
  Clock,
  Download,
  FileJson,
  FileText,
  Film,
  History,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Music2,
  Package,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import type {
  AiContentResult,
  CachedEmotionalRender,
  EmotionalMode,
  EmotionalProjectState,
} from "../../types/phase2";
import type {
  AspectRatio,
  ExportFps,
  ExportResolution,
  LyricLine,
  StudioState,
} from "../../types/studio";
import type { TrimRange } from "../../utils/audioTrim";
import {
  buildPackageRootName,
  buildProjectMetadataJson,
  estimateBytesFromText,
  evaluateVideoAvailability,
  generatePromotionTexts,
  inferAudioExtension,
  lyricsToPlainText,
  lyricsToSrt,
  VIDEO_PACKAGE_SPECS,
  type RenderedVideoArtifact,
} from "../../utils/contentPackage";
import { COVER_ART_SPECS, generateCoverArtBundle } from "../../utils/coverArtGenerator";
import { formatTime } from "../../utils/lrc";
import {
  buildPresetSelection,
  buildSmartSelection,
  buildStoryboardExportBundle,
  CATEGORY_KEYS,
  DEFAULT_EXTENDED_SELECTION,
  EXPORT_PRESET_META,
  toggleCategorySelection,
  validateExportCandidates,
  verifyZipBlobIntegrity,
  type AssetAvailabilityStatus,
  type AvailabilityMap,
  type ExportPresetId,
  type ExtendedPackageSelection,
  type PackageCategoryId,
  type ValidationCandidate,
  type ZipIntegrityReport,
} from "../../utils/packageValidation";
import {
  loadExportHistoryBlob,
  type ExportHistoryRecord,
} from "../../utils/phase3Storage";
import type { IntegratedProjectManifest } from "../../utils/studioProjectFoundation";
import type { StudioRouteId } from "../../utils/studioRoutes";
import { formatStorageBytes } from "../../utils/studioStorage";
import { renderTrimmedAudioWav } from "../../utils/trimmedAudioExport";
import {
  buildStoreZipBlob,
  estimateZipOverheadBytes,
  type ZipEntryInput,
} from "../../utils/zipBuilder";

interface ContentPackagePageProps {
  manifest: IntegratedProjectManifest;
  state: StudioState;
  lyrics: LyricLine[];
  rawLyricsText: string;
  audioFile: File | null;
  bgImageFile: File | null;
  durationSec: number;
  trimRange: TrimRange;
  resolution: ExportResolution;
  fps: ExportFps;
  renderedVideos: Partial<Record<AspectRatio, RenderedVideoArtifact>>;
  currentRenderSignature: string;
  emotionalRenders: Partial<Record<EmotionalMode, CachedEmotionalRender>>;
  activeEmotionalProject: EmotionalProjectState | null;
  aiResult: AiContentResult | null;
  bgImageEl: HTMLImageElement | null;
  bgVideoEl: HTMLVideoElement | null;
  logoImageEl: HTMLImageElement | null;
  presetBgImages?: Map<string, HTMLImageElement>;
  exportHistory: ExportHistoryRecord[];
  onRecordHistory: (params: {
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
  }) => Promise<void>;
  onDeleteHistoryItem: (id: string) => Promise<void>;
  onExportStatusChange?: (status: string | null) => void;
  onNavigate: (route: StudioRouteId) => void;
  onOpenContentPackageModal: () => void;
  onOpenExportModal: () => void;
  onNotify: (msg: string) => void;
}

const ALL_RATIOS: AspectRatio[] = ["16:9", "9:16", "1:1"];
const EMO_MODES: Array<{ mode: EmotionalMode; key: keyof ExtendedPackageSelection; label: string; filenameBase: string }> = [
  { mode: "quote", key: "emotionalQuoteVideo", label: "Emotional Quote Video", filenameBase: "Emotional_Quote_Video" },
  { mode: "story", key: "emotionalStoryVideo", label: "Emotional Story Video", filenameBase: "Emotional_Story_Video" },
  { mode: "mood", key: "emotionalMoodVideo", label: "Music Mood Video", filenameBase: "Music_Mood_Video" },
];

function StatusLabel({ status }: { status: AssetAvailabilityStatus }) {
  if (status === "available") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-emerald-400">
        <CheckCircle2 className="h-3.5 w-3.5" />
        <span>Available</span>
      </span>
    );
  }
  if (status === "processing") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-amber-300">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        <span>Processing</span>
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-red-400">
        <XCircle className="h-3.5 w-3.5" />
        <span>Failed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-zinc-500">
      <AlertCircle className="h-3.5 w-3.5" />
      <span>Missing</span>
    </span>
  );
}

export function ContentPackagePage({
  manifest,
  state,
  lyrics,
  rawLyricsText,
  audioFile,
  bgImageFile,
  durationSec,
  trimRange,
  resolution,
  fps,
  renderedVideos,
  currentRenderSignature,
  emotionalRenders,
  activeEmotionalProject,
  aiResult,
  bgImageEl,
  bgVideoEl,
  logoImageEl,
  presetBgImages,
  exportHistory,
  onRecordHistory,
  onDeleteHistoryItem,
  onExportStatusChange,
  onNavigate,
  onOpenContentPackageModal,
  onOpenExportModal,
  onNotify,
}: ContentPackagePageProps) {
  const projectName = manifest.projectTitle || "TY_MUSIC_STUDIO";
  const packageRoot = useMemo(() => buildPackageRootName(projectName), [projectName]);
  const audioExt = useMemo(() => (audioFile ? inferAudioExtension(audioFile) : "mp3"), [audioFile]);

  const videoAvailability = useMemo(
    () =>
      ALL_RATIOS.map((ratio) =>
        evaluateVideoAvailability(ratio, renderedVideos[ratio], currentRenderSignature),
      ),
    [renderedVideos, currentRenderSignature],
  );

  const plainLyricsText = useMemo(
    () => lyricsToPlainText(lyrics, rawLyricsText),
    [lyrics, rawLyricsText],
  );
  const srtLyricsText = useMemo(
    () => lyricsToSrt(lyrics, durationSec),
    [lyrics, durationSec],
  );

  // Merge base promo texts with live AI Content Generator output when available
  const promoBundle = useMemo(() => {
    const base = generatePromotionTexts({
      songTitle: state.songTitle,
      artistName: state.artistName,
      durationSec,
      hasLyrics: plainLyricsText.length > 0,
      lyricPreviewLines: lyrics.map((l) => l.text).filter((t) => t.trim().length > 0).slice(0, 2),
      socialInstagram: state.socialInstagram,
      socialTiktok: state.socialTiktok,
      socialFacebook: state.socialFacebook,
      socialYoutube: state.socialYoutube,
    });
    if (!aiResult) return base;
    const aiTags = aiResult.socialMediaContent.hashtags?.length
      ? `${aiResult.socialMediaContent.hashtags.join(" ")}\n`
      : base.hashtags;
    return {
      youtubeDescription: aiResult.socialMediaContent.youtubeCaption?.trim()
        ? `${aiResult.socialMediaContent.youtubeCaption.trim()}\n\n${aiTags}`
        : base.youtubeDescription,
      instagramCaption: aiResult.socialMediaContent.instagramCaption?.trim()
        ? `${aiResult.socialMediaContent.instagramCaption.trim()}\n\n${aiTags}`
        : base.instagramCaption,
      facebookCaption: aiResult.socialMediaContent.facebookCaption?.trim()
        ? `${aiResult.socialMediaContent.facebookCaption.trim()}\n\n${aiTags}`
        : base.facebookCaption,
      tiktokCaption: aiResult.socialMediaContent.tiktokCaption?.trim()
        ? `${aiResult.socialMediaContent.tiktokCaption.trim()}\n\n${aiTags}`
        : base.tiktokCaption,
      hashtags: aiTags,
    };
  }, [aiResult, state, durationSec, plainLyricsText, lyrics]);

  const storyboardBundle = useMemo(
    () =>
      buildStoryboardExportBundle({
        songTitle: projectName,
        aiResult,
        emotionalProject: activeEmotionalProject,
      }),
    [projectName, aiResult, activeEmotionalProject],
  );

  const estimatedTrimWavBytes = useMemo(() => {
    if (!audioFile || !trimRange.isTrimmed || trimRange.duration <= 0.2) return 0;
    // Standard 44.1kHz stereo 16-bit PCM estimate (~176.4 KB/sec)
    return Math.round(trimRange.duration * 44100 * 4) + 44;
  }, [audioFile, trimRange]);

  const availability: AvailabilityMap = useMemo(() => {
    const map: AvailabilityMap = {
      video16x9: videoAvailability.some((v) => v.ratio === "16:9" && v.status === "ready"),
      video9x16: videoAvailability.some((v) => v.ratio === "9:16" && v.status === "ready"),
      video1x1: videoAvailability.some((v) => v.ratio === "1:1" && v.status === "ready"),
      emotionalQuoteVideo: Boolean(emotionalRenders.quote && emotionalRenders.quote.blob.size > 0),
      emotionalStoryVideo: Boolean(emotionalRenders.story && emotionalRenders.story.blob.size > 0),
      emotionalMoodVideo: Boolean(emotionalRenders.mood && emotionalRenders.mood.blob.size > 0),
      originalAudio: Boolean(audioFile && audioFile.size > 0),
      trimmedAudio: Boolean(audioFile && trimRange.isTrimmed && trimRange.duration > 0.2),
      coverArt: true,
      youtubeThumbnail: true,
      socialMediaCover: true,
      backgroundImage: Boolean(bgImageFile && bgImageFile.size > 0),
      lyricsTxt: plainLyricsText.length > 0,
      lyricsSrt: srtLyricsText.length > 0,
      promoYoutube: promoBundle.youtubeDescription.trim().length > 0,
      promoInstagram: promoBundle.instagramCaption.trim().length > 0,
      promoFacebook: promoBundle.facebookCaption.trim().length > 0,
      promoTiktok: promoBundle.tiktokCaption.trim().length > 0,
      promoHashtags: promoBundle.hashtags.trim().length > 0,
      storyboardTxt: Boolean(storyboardBundle),
      storyboardJson: Boolean(storyboardBundle),
      projectMetadata: true,
    };
    return map;
  }, [
    videoAvailability,
    emotionalRenders,
    audioFile,
    trimRange,
    bgImageFile,
    plainLyricsText,
    srtLyricsText,
    promoBundle,
    storyboardBundle,
  ]);

  const [selection, setSelection] = useState<ExtendedPackageSelection>(() => ({
    ...DEFAULT_EXTENDED_SELECTION,
  }));
  const [activePreset, setActivePreset] = useState<ExportPresetId>("smart");
  const [isExporting, setIsExporting] = useState(false);
  const [exportPhase, setExportPhase] = useState("");
  const [exportPercent, setExportPercent] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [integrityResult, setIntegrityResult] = useState<ZipIntegrityReport | null>(null);
  const [zipResult, setZipResult] = useState<{
    url: string;
    filename: string;
    sizeBytes: number;
    fileCount: number;
    skipped: string[];
  } | null>(null);
  const [downloadingHistoryId, setDownloadingHistoryId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setSelection(buildSmartSelection(availability));
    // Re-sync only when preset is explicitly smart on mount/availability change?
    // Keep user's custom picks unless they click Smart Export explicitly!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const url = zipResult?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [zipResult?.url]);

  const validationCandidates = useMemo((): ValidationCandidate[] => {
    const list: ValidationCandidate[] = [];
    for (const v of videoAvailability) {
      const spec = VIDEO_PACKAGE_SPECS[v.ratio];
      if (!selection[spec.selectionKey]) continue;
      list.push({
        id: spec.selectionKey,
        label: spec.label,
        path: `${packageRoot}/01_VIDEO/${v.entryName}`,
        sizeBytes: v.artifact?.blob.size ?? 0,
        available: Boolean(v.artifact),
        isStale: v.status === "stale",
        accessible: true,
      });
    }
    for (const em of EMO_MODES) {
      if (!selection[em.key]) continue;
      const art = emotionalRenders[em.mode];
      list.push({
        id: em.key,
        label: em.label,
        path: `${packageRoot}/01_VIDEO/${em.filenameBase}.${art?.extension ?? "mp4"}`,
        sizeBytes: art?.blob.size ?? 0,
        available: Boolean(art),
        accessible: true,
      });
    }
    if (selection.originalAudio) {
      list.push({
        id: "originalAudio",
        label: "Original Audio",
        path: `${packageRoot}/02_AUDIO/Original_Audio.${audioExt}`,
        sizeBytes: audioFile?.size ?? 0,
        available: Boolean(audioFile),
        accessible: true,
      });
    }
    if (selection.trimmedAudio) {
      list.push({
        id: "trimmedAudio",
        label: "Trimmed Audio (WAV)",
        path: `${packageRoot}/02_AUDIO/Trimmed_Audio.wav`,
        sizeBytes: estimatedTrimWavBytes,
        available: Boolean(availability.trimmedAudio),
        accessible: true,
      });
    }
    for (const c of COVER_ART_SPECS) {
      if (!selection[c.key]) continue;
      list.push({
        id: c.key,
        label: c.filename,
        path: `${packageRoot}/03_COVER_ART/${c.filename}`,
        sizeBytes: c.estimatedBytes,
        available: true,
        accessible: true,
      });
    }
    if (selection.backgroundImage && bgImageFile) {
      const ext = bgImageFile.name.split(".").pop()?.toLowerCase() || "jpg";
      list.push({
        id: "backgroundImage",
        label: "Background Image",
        path: `${packageRoot}/03_COVER_ART/Background_Image.${ext}`,
        sizeBytes: bgImageFile.size,
        available: true,
        accessible: true,
      });
    }
    if (selection.lyricsTxt) {
      list.push({
        id: "lyricsTxt",
        label: "Lyrics.txt",
        path: `${packageRoot}/04_LYRICS/Lyrics.txt`,
        sizeBytes: estimateBytesFromText(plainLyricsText),
        available: Boolean(availability.lyricsTxt),
        accessible: true,
      });
    }
    if (selection.lyricsSrt) {
      list.push({
        id: "lyricsSrt",
        label: "Lyrics.srt",
        path: `${packageRoot}/04_LYRICS/Lyrics.srt`,
        sizeBytes: estimateBytesFromText(srtLyricsText),
        available: Boolean(availability.lyricsSrt),
        accessible: true,
      });
    }
    const promos: Array<[keyof ExtendedPackageSelection, string, string]> = [
      ["promoYoutube", "YouTube_Description.txt", promoBundle.youtubeDescription],
      ["promoInstagram", "Instagram_Caption.txt", promoBundle.instagramCaption],
      ["promoFacebook", "Facebook_Caption.txt", promoBundle.facebookCaption],
      ["promoTiktok", "TikTok_Caption.txt", promoBundle.tiktokCaption],
      ["promoHashtags", "Hashtags.txt", promoBundle.hashtags],
    ];
    for (const [k, f, content] of promos) {
      if (!selection[k]) continue;
      list.push({
        id: k,
        label: f,
        path: `${packageRoot}/05_PROMOTION/${f}`,
        sizeBytes: estimateBytesFromText(content),
        available: content.trim().length > 0,
        accessible: true,
      });
    }
    if (selection.storyboardTxt && storyboardBundle) {
      list.push({
        id: "storyboardTxt",
        label: "Storyboard.txt",
        path: `${packageRoot}/06_STORYBOARD/Storyboard.txt`,
        sizeBytes: estimateBytesFromText(storyboardBundle.txt),
        available: true,
        accessible: true,
      });
    }
    if (selection.storyboardJson && storyboardBundle) {
      list.push({
        id: "storyboardJson",
        label: "Storyboard.json",
        path: `${packageRoot}/06_STORYBOARD/Storyboard.json`,
        sizeBytes: estimateBytesFromText(storyboardBundle.json),
        available: true,
        accessible: true,
      });
    }
    if (selection.projectMetadata) {
      list.push({
        id: "projectMetadata",
        label: "Project_Metadata.json",
        path: `${packageRoot}/PROJECT_INFO/Project_Metadata.json`,
        sizeBytes: 2400,
        available: true,
        accessible: true,
      });
    }
    return list;
  }, [
    videoAvailability,
    selection,
    packageRoot,
    emotionalRenders,
    audioExt,
    audioFile,
    estimatedTrimWavBytes,
    availability,
    bgImageFile,
    plainLyricsText,
    srtLyricsText,
    promoBundle,
    storyboardBundle,
  ]);

  const validation = useMemo(
    () => validateExportCandidates(validationCandidates),
    [validationCandidates],
  );
  const estimatedZipBytes =
    validation.totalBytes +
    (validation.validCount > 0
      ? estimateZipOverheadBytes(validationCandidates.filter((c) => c.available).map((c) => c.path))
      : 0);

  const toggleItem = (key: keyof ExtendedPackageSelection) => {
    setSelection((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyPreset = (preset: ExportPresetId) => {
    setActivePreset(preset);
    setSelection(buildPresetSelection(preset, availability));
    onNotify(`Preset diterapkan: ${EXPORT_PRESET_META.find((p) => p.id === preset)?.label ?? preset}`);
  };

  const allChecked = Object.values(selection).every(Boolean);
  const handleToggleAll = () => {
    const next = !allChecked;
    const updated = { ...selection };
    for (const k of Object.keys(updated) as Array<keyof ExtendedPackageSelection>) {
      updated[k] = next;
    }
    setSelection(updated);
  };

  const handleToggleCategory = (cat: PackageCategoryId) => {
    const allInCat = CATEGORY_KEYS[cat].every((k) => selection[k]);
    setSelection((prev) => toggleCategorySelection(prev, cat, !allInCat));
  };

  const handleGeneratePackage = async () => {
    if (isExporting) return;
    if (!validation.ready) {
      setExportError(validation.errors[0] || "Tidak ada file valid yang siap dikemas.");
      return;
    }
    if (zipResult?.url) {
      URL.revokeObjectURL(zipResult.url);
      setZipResult(null);
    }
    setIntegrityResult(null);
    setExportError(null);
    setIsExporting(true);
    setExportPercent(4);
    setExportPhase("Menyiapkan & memvalidasi aset proyek...");
    onExportStatusChange?.("Memproses ZIP...");

    const abort = new AbortController();
    abortRef.current = abort;
    const zipFilename = `${packageRoot}.zip`;
    const categoriesSet = new Set<string>();

    try {
      const entries: ZipEntryInput[] = [];
      const includedFiles: Array<{ path: string; sizeBytes: number }> = [];
      const videoFormatsIncluded: AspectRatio[] = [];
      const skippedComponents: string[] = [];

      // 01_VIDEO: Visualizer renders
      for (const v of videoAvailability) {
        const spec = VIDEO_PACKAGE_SPECS[v.ratio];
        if (!selection[spec.selectionKey]) continue;
        if (v.artifact && v.status === "ready" && v.artifact.blob.size > 0) {
          const relPath = `${packageRoot}/01_VIDEO/${v.entryName}`;
          entries.push({ path: relPath, source: v.artifact.blob });
          includedFiles.push({ path: relPath, sizeBytes: v.artifact.blob.size });
          videoFormatsIncluded.push(v.ratio);
          categoriesSet.add("VIDEO");
        } else {
          skippedComponents.push(`${spec.label} (${v.status === "stale" ? "versi lama" : "belum dirender"})`);
        }
      }

      // 01_VIDEO: Emotional Content Creator renders
      for (const em of EMO_MODES) {
        if (!selection[em.key]) continue;
        const art = emotionalRenders[em.mode];
        if (art && art.blob.size > 0) {
          const relPath = `${packageRoot}/01_VIDEO/${em.filenameBase}.${art.extension}`;
          entries.push({ path: relPath, source: art.blob });
          includedFiles.push({ path: relPath, sizeBytes: art.blob.size });
          categoriesSet.add("VIDEO");
        } else {
          skippedComponents.push(`${em.label} (belum dirender pada sesi ini)`);
        }
      }

      // 02_AUDIO: Original + Trimmed WAV
      if (selection.originalAudio) {
        if (audioFile && audioFile.size > 0) {
          const relPath = `${packageRoot}/02_AUDIO/Original_Audio.${audioExt}`;
          entries.push({ path: relPath, source: audioFile });
          includedFiles.push({ path: relPath, sizeBytes: audioFile.size });
          categoriesSet.add("AUDIO");
        } else {
          skippedComponents.push("Original Audio (belum diimpor)");
        }
      }

      if (selection.trimmedAudio && audioFile && trimRange.isTrimmed) {
        setExportPhase("Membuat potongan audio (Trimmed_Audio.wav)...");
        setExportPercent(14);
        try {
          const trimmed = await renderTrimmedAudioWav(audioFile, trimRange);
          if (trimmed && trimmed.blob.size > 0) {
            const relPath = `${packageRoot}/02_AUDIO/Trimmed_Audio.wav`;
            entries.push({ path: relPath, source: trimmed.blob });
            includedFiles.push({ path: relPath, sizeBytes: trimmed.blob.size });
            categoriesSet.add("AUDIO");
          }
        } catch {
          skippedComponents.push("Trimmed Audio (gagal mendekode audio)");
        }
      }

      if (abort.signal.aborted) {
        throw new DOMException("Ekspor dibatalkan.", "AbortError");
      }

      // 03_COVER_ART
      const selectedCovers = COVER_ART_SPECS.filter((c) => selection[c.key]).map((c) => c.key);
      if (selectedCovers.length > 0) {
        setExportPhase("Membuat Cover Art & Thumbnail HD...");
        setExportPercent(24);
        try {
          const covers = await generateCoverArtBundle({
            state,
            lyrics,
            selectedKeys: selectedCovers,
            bgImageEl,
            bgVideoEl,
            logoImageEl,
            presetBgImages,
          });
          for (const out of covers) {
            if (out.blob.size <= 0) continue;
            const relPath = `${packageRoot}/03_COVER_ART/${out.filename}`;
            entries.push({ path: relPath, source: out.blob });
            includedFiles.push({ path: relPath, sizeBytes: out.blob.size });
            categoriesSet.add("COVER_ART");
          }
        } catch {
          skippedComponents.push("Cover Art (gagal dibuat di perangkat ini)");
        }
      }

      if (selection.backgroundImage && bgImageFile && bgImageFile.size > 0) {
        const ext = bgImageFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const relPath = `${packageRoot}/03_COVER_ART/Background_Image.${ext}`;
        entries.push({ path: relPath, source: bgImageFile });
        includedFiles.push({ path: relPath, sizeBytes: bgImageFile.size });
        categoriesSet.add("COVER_ART");
      }

      // 04_LYRICS
      if (selection.lyricsTxt && plainLyricsText.length > 0) {
        const content = `${plainLyricsText}\n`;
        const relPath = `${packageRoot}/04_LYRICS/Lyrics.txt`;
        entries.push({ path: relPath, source: content });
        includedFiles.push({ path: relPath, sizeBytes: estimateBytesFromText(content) });
        categoriesSet.add("LYRICS");
      }
      if (selection.lyricsSrt && srtLyricsText.length > 0) {
        const relPath = `${packageRoot}/04_LYRICS/Lyrics.srt`;
        entries.push({ path: relPath, source: srtLyricsText });
        includedFiles.push({ path: relPath, sizeBytes: estimateBytesFromText(srtLyricsText) });
        categoriesSet.add("LYRICS");
      }

      // 05_PROMOTION
      const promoFiles: Array<[keyof ExtendedPackageSelection, string, string]> = [
        ["promoYoutube", "YouTube_Description.txt", promoBundle.youtubeDescription],
        ["promoInstagram", "Instagram_Caption.txt", promoBundle.instagramCaption],
        ["promoFacebook", "Facebook_Caption.txt", promoBundle.facebookCaption],
        ["promoTiktok", "TikTok_Caption.txt", promoBundle.tiktokCaption],
        ["promoHashtags", "Hashtags.txt", promoBundle.hashtags],
      ];
      for (const [k, fname, content] of promoFiles) {
        if (!selection[k] || !content.trim()) continue;
        const relPath = `${packageRoot}/05_PROMOTION/${fname}`;
        entries.push({ path: relPath, source: content });
        includedFiles.push({ path: relPath, sizeBytes: estimateBytesFromText(content) });
        categoriesSet.add("PROMOTION");
      }

      // 06_STORYBOARD
      if (storyboardBundle) {
        if (selection.storyboardTxt) {
          const relPath = `${packageRoot}/06_STORYBOARD/Storyboard.txt`;
          entries.push({ path: relPath, source: storyboardBundle.txt });
          includedFiles.push({ path: relPath, sizeBytes: estimateBytesFromText(storyboardBundle.txt) });
          categoriesSet.add("STORYBOARD");
        }
        if (selection.storyboardJson) {
          const relPath = `${packageRoot}/06_STORYBOARD/Storyboard.json`;
          entries.push({ path: relPath, source: storyboardBundle.json });
          includedFiles.push({ path: relPath, sizeBytes: estimateBytesFromText(storyboardBundle.json) });
          categoriesSet.add("STORYBOARD");
        }
      }

      // PROJECT_INFO
      if (selection.projectMetadata) {
        const relPath = `${packageRoot}/PROJECT_INFO/Project_Metadata.json`;
        const metaJson = buildProjectMetadataJson({
          projectName,
          packageRootName: packageRoot,
          exportedAtIso: new Date().toISOString(),
          state,
          durationSec,
          resolution,
          fps,
          audioName: audioFile?.name ?? null,
          audioSizeBytes: audioFile?.size ?? 0,
          lyricLineCount: lyrics.length,
          includedFiles,
          videoFormatsIncluded,
          skippedComponents,
        });
        entries.push({ path: relPath, source: metaJson });
        categoriesSet.add("PROJECT_INFO");
      }

      if (entries.length === 0) {
        throw new Error("Tidak ada komponen valid yang dapat dikemas.");
      }

      setExportPhase("Mengemas file ke arsip ZIP (STORE, tanpa kompresi ulang)...");
      setExportPercent(35);

      const zipBlob = await buildStoreZipBlob(entries, {
        signal: abort.signal,
        onProgress: (p) => {
          setExportPercent(35 + Math.round((p.percent / 100) * 52));
          if (p.currentFile) setExportPhase(`Mengemas: ${p.currentFile}`);
        },
      });

      // Mandatory post-build integrity check before claiming success!
      setExportPhase("Memverifikasi integritas & checksum CRC-32 arsip ZIP...");
      setExportPercent(92);
      const report = await verifyZipBlobIntegrity(zipBlob);
      setIntegrityResult(report);

      if (!report.valid) {
        throw new Error(
          report.errors[0] || "Verifikasi integritas arsip ZIP gagal — file tidak disimpan.",
        );
      }

      const url = URL.createObjectURL(zipBlob);
      setZipResult({
        url,
        filename: zipFilename,
        sizeBytes: zipBlob.size,
        fileCount: report.entryCount,
        skipped: skippedComponents,
      });
      setExportPercent(100);
      setExportPhase("Terverifikasi & siap diunduh!");
      onExportStatusChange?.(`ZIP siap (${report.entryCount} file)`);

      await onRecordHistory({
        projectName,
        packageRootName: packageRoot,
        zipFilename,
        fileCount: report.entryCount,
        sizeBytes: zipBlob.size,
        status: "completed",
        verifiedCrc: true,
        zipBlob,
        categoriesIncluded: Array.from(categoriesSet),
      });

      onNotify(
        `Content Package terverifikasi! (${report.entryCount} file · ${formatStorageBytes(zipBlob.size)})`,
      );
    } catch (err) {
      const isCancelled = err instanceof DOMException && err.name === "AbortError";
      const message = isCancelled
        ? "Ekspor Content Package dibatalkan."
        : err instanceof Error
          ? err.message
          : "Gagal membuat arsip ZIP.";
      setExportError(message);
      onExportStatusChange?.(isCancelled ? "Ekspor dibatalkan" : "Ekspor gagal");
      await onRecordHistory({
        projectName,
        packageRootName: packageRoot,
        zipFilename,
        fileCount: 0,
        sizeBytes: 0,
        status: isCancelled ? "cancelled" : "failed",
        verifiedCrc: false,
        errorMessage: message,
      });
    } finally {
      abortRef.current = null;
      setIsExporting(false);
    }
  };

  const handleRedownloadHistory = async (item: ExportHistoryRecord) => {
    if (!item.storedBlobKey) return;
    setDownloadingHistoryId(item.id);
    try {
      const blob = await loadExportHistoryBlob(item.storedBlobKey);
      if (!blob) {
        onNotify("Arsip sudah tidak tersedia di penyimpanan browser.");
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = item.zipFilename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotify(`Mengunduh ulang ${item.zipFilename}`);
    } finally {
      setDownloadingHistoryId(null);
    }
  };

  const statusFor = (key: keyof ExtendedPackageSelection): AssetAvailabilityStatus =>
    isExporting && selection[key] && availability[key]
      ? "processing"
      : availability[key]
        ? "available"
        : "missing";

  return (
    <div className="space-y-8 pb-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-zinc-800/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <Package className="h-4 w-4 text-amber-400" />
            <span>Workspace 04</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{validation.validCount} file siap dikemas</span>
            {aiResult && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Sparkles className="h-3 w-3" /> Konten AI terhubung
                </span>
              </>
            )}
          </div>
          <h1 className="font-display-serif text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
            Content Package Manager
          </h1>
          <p className="text-sm leading-relaxed text-zinc-400">
            Satukan video musik, video emotional, audio, cover art, lirik, materi promosi, dan storyboard ke satu arsip ZIP terstruktur dengan validasi &amp; cek integritas CRC-32 otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate("dashboard")}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </button>
          <button
            type="button"
            onClick={onOpenExportModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Film className="h-3.5 w-3.5 text-amber-400" />
            <span>Render Video</span>
          </button>
          <button
            type="button"
            data-testid="open-package-modal-from-page"
            onClick={onOpenContentPackageModal}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Package className="h-3.5 w-3.5 text-amber-400" />
            <span>Mode Ringkas</span>
          </button>
        </div>
      </div>

      {/* Export Presets & Smart Export Bar */}
      <section className="space-y-4 rounded-xl border border-zinc-800/80 bg-[#101014] p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="text-xs text-zinc-400">Proyek Aktif · Struktur Arsip</div>
            <div className="mt-0.5 font-mono-num text-sm font-semibold text-zinc-100">
              {packageRoot}.zip
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="cpm-select-all-btn"
              disabled={isExporting}
              onClick={handleToggleAll}
              className="h-8 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
            >
              {allChecked ? "Batal Pilih Semua" : "Select All"}
            </button>
            <button
              type="button"
              data-testid="cpm-smart-export-btn"
              disabled={isExporting || !validation.ready}
              onClick={() => void handleGeneratePackage()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-zinc-950 hover:bg-amber-500 disabled:opacity-45"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Package className="h-3.5 w-3.5" />
              )}
              <span>Export ZIP ({validation.validCount} file)</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {EXPORT_PRESET_META.map((preset) => {
            const active = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`cpm-preset-${preset.id}`}
                disabled={isExporting}
                onClick={() => applyPreset(preset.id)}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  active
                    ? "border-amber-500/60 bg-amber-500/10 text-amber-100"
                    : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700"
                }`}
              >
                <div className="text-xs font-semibold">{preset.label}</div>
                <div className="mt-0.5 text-[11px] leading-snug text-zinc-400">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>

        {/* Validation & Progress Summary */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-zinc-400">
            <span className="inline-flex items-center gap-1.5 text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              <span>Validasi Pra-Ekspor: {validation.validCount} file valid</span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono-num">
              <Clock className="h-3.5 w-3.5 text-amber-400" />
              <span>
                Estimasi: {validation.validCount > 0 ? `±${formatStorageBytes(estimatedZipBytes)}` : "0 KB"}
              </span>
            </span>
          </div>
          {isExporting && (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-1 text-xs font-medium text-red-200 hover:bg-red-500/20"
            >
              Batalkan Ekspor
            </button>
          )}
        </div>

        {validation.warnings.length > 0 && !isExporting && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Catatan Validasi (file kosong tidak akan dibuat):</span>
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[11px] text-amber-100/85">
              {validation.warnings.map((w, i) => (
                <li key={`${w}-${i}`}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {isExporting && (
          <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 font-medium text-amber-200">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="truncate">{exportPhase}</span>
              </span>
              <span className="font-mono-num text-zinc-100">{exportPercent}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-amber-500 transition-[width] duration-150"
                style={{ width: `${exportPercent}%` }}
              />
            </div>
          </div>
        )}

        {exportError && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200"
          >
            {exportError}
          </div>
        )}

        {zipResult && integrityResult?.valid && !isExporting && (
          <div
            data-testid="cpm-zip-verified"
            className="flex flex-col gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-200">
                <ShieldCheck className="h-4 w-4" />
                <span>Arsip ZIP Terverifikasi &amp; Siap Diekstrak (CRC-32 OK)</span>
              </div>
              <div className="truncate font-mono-num text-xs text-zinc-100">
                {zipResult.filename}
              </div>
              <div className="font-mono-num text-[11px] text-emerald-200/85">
                {zipResult.fileCount} file valid · {formatStorageBytes(zipResult.sizeBytes)}
              </div>
            </div>
            <a
              href={zipResult.url}
              download={zipResult.filename}
              data-testid="cpm-download-zip-btn"
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-zinc-950 hover:bg-emerald-500"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download ZIP</span>
            </a>
          </div>
        )}
      </section>

      {/* Categories Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 01_VIDEO */}
        <section className="space-y-3 rounded-xl border border-zinc-800/80 bg-[#101014] p-4">
          <div className="flex items-center justify-between border-b border-zinc-800/70 pb-2.5">
            <h2 className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
              <Film className="h-4 w-4 text-amber-400" />
              <span>01_VIDEO</span>
            </h2>
            <button
              type="button"
              onClick={() => handleToggleCategory("video")}
              className="text-[11px] font-medium text-amber-300 hover:underline"
            >
              Pilih / Batal Kategori
            </button>
          </div>
          <div className="space-y-2">
            {videoAvailability.map((v) => {
              const spec = VIDEO_PACKAGE_SPECS[v.ratio];
              const st: AssetAvailabilityStatus =
                v.status === "ready" ? "available" : "missing";
              return (
                <label
                  key={v.ratio}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={selection[spec.selectionKey]}
                      onChange={() => toggleItem(spec.selectionKey)}
                      className="h-3.5 w-3.5 accent-amber-500"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium text-zinc-100">
                        {spec.label}
                      </span>
                      <span className="font-mono-num text-[11px] text-zinc-500">
                        {v.artifact
                          ? `${formatStorageBytes(v.artifact.blob.size)}${v.status === "stale" ? " · versi lama" : ""}`
                          : "Belum dirender"}
                      </span>
                    </span>
                  </span>
                  <StatusLabel status={st} />
                </label>
              );
            })}
            {EMO_MODES.map((em) => {
              const art = emotionalRenders[em.mode];
              return (
                <label
                  key={em.mode}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={selection[em.key]}
                      onChange={() => toggleItem(em.key)}
                      className="h-3.5 w-3.5 accent-amber-500"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium text-zinc-100">
                        {em.label}
                      </span>
                      <span className="font-mono-num text-[11px] text-zinc-500">
                        {art ? formatStorageBytes(art.blob.size) : "Render di Emotional Creator"}
                      </span>
                    </span>
                  </span>
                  <StatusLabel status={statusFor(em.key)} />
                </label>
              );
            })}
          </div>
        </section>

        {/* 02_AUDIO + 03_COVER_ART */}
        <div className="space-y-4">
          <section className="space-y-3 rounded-xl border border-zinc-800/80 bg-[#101014] p-4">
            <div className="flex items-center justify-between border-b border-zinc-800/70 pb-2.5">
              <h2 className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                <Music2 className="h-4 w-4 text-amber-400" />
                <span>02_AUDIO</span>
              </h2>
              <button
                type="button"
                onClick={() => handleToggleCategory("audio")}
                className="text-[11px] font-medium text-amber-300 hover:underline"
              >
                Pilih / Batal Kategori
              </button>
            </div>
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2">
              <span className="flex min-w-0 items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={selection.originalAudio}
                  onChange={() => toggleItem("originalAudio")}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-medium text-zinc-100">
                    Original Audio (.{audioExt})
                  </span>
                  <span className="font-mono-num text-[11px] text-zinc-500">
                    {audioFile ? `${audioFile.name} · ${formatStorageBytes(audioFile.size)}` : "Belum diimpor"}
                  </span>
                </span>
              </span>
              <StatusLabel status={statusFor("originalAudio")} />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2">
              <span className="flex min-w-0 items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={selection.trimmedAudio}
                  onChange={() => toggleItem("trimmedAudio")}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-medium text-zinc-100">
                    Trimmed Audio (.wav)
                  </span>
                  <span className="font-mono-num text-[11px] text-zinc-500">
                    {trimRange.isTrimmed && audioFile
                      ? `${formatTime(trimRange.start)}–${formatTime(trimRange.end)} · ±${formatStorageBytes(estimatedTrimWavBytes)}`
                      : "Aktifkan Potong Audio jika diperlukan"}
                  </span>
                </span>
              </span>
              <StatusLabel status={statusFor("trimmedAudio")} />
            </label>
          </section>

          <section className="space-y-3 rounded-xl border border-zinc-800/80 bg-[#101014] p-4">
            <div className="flex items-center justify-between border-b border-zinc-800/70 pb-2.5">
              <h2 className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                <ImageIcon className="h-4 w-4 text-amber-400" />
                <span>03_COVER_ART</span>
              </h2>
              <button
                type="button"
                onClick={() => handleToggleCategory("visual")}
                className="text-[11px] font-medium text-amber-300 hover:underline"
              >
                Pilih / Batal Kategori
              </button>
            </div>
            <div className="space-y-2">
              {COVER_ART_SPECS.map((c) => (
                <label
                  key={c.key}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={selection[c.key]}
                      onChange={() => toggleItem(c.key)}
                      className="h-3.5 w-3.5 accent-amber-500"
                    />
                    <span className="truncate text-xs font-medium text-zinc-100">
                      {c.filename} ({c.width}×{c.height})
                    </span>
                  </span>
                  <StatusLabel status="available" />
                </label>
              ))}
              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2">
                <span className="flex min-w-0 items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={selection.backgroundImage}
                    onChange={() => toggleItem("backgroundImage")}
                    className="h-3.5 w-3.5 accent-amber-500"
                  />
                  <span className="truncate text-xs font-medium text-zinc-100">
                    Background Image {bgImageFile ? `(${formatStorageBytes(bgImageFile.size)})` : ""}
                  </span>
                </span>
                <StatusLabel status={statusFor("backgroundImage")} />
              </label>
            </div>
          </section>
        </div>

        {/* 04_LYRICS + 06_STORYBOARD */}
        <div className="space-y-4">
          <section className="space-y-3 rounded-xl border border-zinc-800/80 bg-[#101014] p-4">
            <div className="flex items-center justify-between border-b border-zinc-800/70 pb-2.5">
              <h2 className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                <FileText className="h-4 w-4 text-amber-400" />
                <span>04_LYRICS</span>
              </h2>
              <button
                type="button"
                onClick={() => handleToggleCategory("lyrics")}
                className="text-[11px] font-medium text-amber-300 hover:underline"
              >
                Pilih / Batal Kategori
              </button>
            </div>
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2">
              <span className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={selection.lyricsTxt}
                  onChange={() => toggleItem("lyricsTxt")}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                <span className="text-xs font-medium text-zinc-100">Lyrics.txt</span>
              </span>
              <StatusLabel status={statusFor("lyricsTxt")} />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2">
              <span className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={selection.lyricsSrt}
                  onChange={() => toggleItem("lyricsSrt")}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                <span className="text-xs font-medium text-zinc-100">Lyrics.srt (Subtitle)</span>
              </span>
              <StatusLabel status={statusFor("lyricsSrt")} />
            </label>
          </section>

          <section className="space-y-3 rounded-xl border border-zinc-800/80 bg-[#101014] p-4">
            <div className="flex items-center justify-between border-b border-zinc-800/70 pb-2.5">
              <h2 className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                <Clapperboard className="h-4 w-4 text-amber-400" />
                <span>06_STORYBOARD</span>
              </h2>
              <button
                type="button"
                onClick={() => handleToggleCategory("storyboard")}
                className="text-[11px] font-medium text-amber-300 hover:underline"
              >
                Pilih / Batal Kategori
              </button>
            </div>
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2">
              <span className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={selection.storyboardTxt}
                  onChange={() => toggleItem("storyboardTxt")}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                <span className="text-xs font-medium text-zinc-100">Storyboard.txt</span>
              </span>
              <StatusLabel status={statusFor("storyboardTxt")} />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2">
              <span className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={selection.storyboardJson}
                  onChange={() => toggleItem("storyboardJson")}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                <span className="text-xs font-medium text-zinc-100">Storyboard.json</span>
              </span>
              <StatusLabel status={statusFor("storyboardJson")} />
            </label>
          </section>
        </div>

        {/* 05_PROMOTION + PROJECT_INFO */}
        <div className="space-y-4">
          <section className="space-y-3 rounded-xl border border-zinc-800/80 bg-[#101014] p-4">
            <div className="flex items-center justify-between border-b border-zinc-800/70 pb-2.5">
              <h2 className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                <Megaphone className="h-4 w-4 text-amber-400" />
                <span>05_PROMOTION {aiResult ? "(AI)" : ""}</span>
              </h2>
              <button
                type="button"
                onClick={() => handleToggleCategory("promotion")}
                className="text-[11px] font-medium text-amber-300 hover:underline"
              >
                Pilih / Batal Kategori
              </button>
            </div>
            {(
              [
                ["promoYoutube", "YouTube_Description.txt"],
                ["promoInstagram", "Instagram_Caption.txt"],
                ["promoFacebook", "Facebook_Caption.txt"],
                ["promoTiktok", "TikTok_Caption.txt"],
                ["promoHashtags", "Hashtags.txt"],
              ] as Array<[keyof ExtendedPackageSelection, string]>
            ).map(([k, label]) => (
              <label
                key={k}
                className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2"
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={selection[k]}
                    onChange={() => toggleItem(k)}
                    className="h-3.5 w-3.5 accent-amber-500"
                  />
                  <span className="text-xs font-medium text-zinc-100">{label}</span>
                </span>
                <StatusLabel status={statusFor(k)} />
              </label>
            ))}
          </section>

          <section className="space-y-3 rounded-xl border border-zinc-800/80 bg-[#101014] p-4">
            <h2 className="flex items-center gap-2 border-b border-zinc-800/70 pb-2.5 text-xs font-semibold text-zinc-100">
              <FileJson className="h-4 w-4 text-amber-400" />
              <span>PROJECT_INFO</span>
            </h2>
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-800/70 bg-zinc-950/60 px-3 py-2">
              <span className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={selection.projectMetadata}
                  onChange={() => toggleItem("projectMetadata")}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                <span className="text-xs font-medium text-zinc-100">Project_Metadata.json</span>
              </span>
              <StatusLabel status="available" />
            </label>
          </section>
        </div>
      </div>

      {/* Export History */}
      <section className="space-y-3 rounded-xl border border-zinc-800/80 bg-[#101014] p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <History className="h-4 w-4 text-amber-400" />
            <span>Export History ({exportHistory.length})</span>
          </h2>
        </div>

        {exportHistory.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-500">
            Belum ada riwayat ekspor ZIP. Hasil ekspor yang terverifikasi akan tercatat di sini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 text-[11px] text-zinc-400">
                  <th className="py-2 pr-3 font-medium">Proyek</th>
                  <th className="py-2 pr-3 font-medium">Tanggal</th>
                  <th className="py-2 pr-3 font-medium">File</th>
                  <th className="py-2 pr-3 font-medium">Ukuran</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {exportHistory.map((item) => (
                  <tr key={item.id} className="hover:bg-zinc-900/40">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-zinc-100">{item.projectName}</div>
                      <div className="truncate font-mono-num text-[10px] text-zinc-500">
                        {item.zipFilename}
                      </div>
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-3 text-zinc-400">
                      {new Date(item.exportedAt).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="py-2.5 pr-3 font-mono-num text-zinc-300">{item.fileCount}</td>
                    <td className="py-2.5 pr-3 font-mono-num text-zinc-300">
                      {item.sizeBytes > 0 ? formatStorageBytes(item.sizeBytes) : "—"}
                    </td>
                    <td className="py-2.5 pr-3">
                      {item.status === "completed" ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{item.verifiedCrc ? "Terverifikasi" : "Selesai"}</span>
                        </span>
                      ) : item.status === "cancelled" ? (
                        <span className="text-amber-300">Dibatalkan</span>
                      ) : (
                        <span className="text-red-400" title={item.errorMessage ?? ""}>
                          Gagal
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {item.hasStoredBlob && item.storedBlobKey && (
                          <button
                            type="button"
                            disabled={downloadingHistoryId === item.id}
                            onClick={() => void handleRedownloadHistory(item)}
                            className="inline-flex h-7 items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20"
                          >
                            {downloadingHistoryId === item.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Download className="h-3 w-3" />
                            )}
                            <span>Unduh Ulang</span>
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Hapus riwayat ${item.zipFilename}`}
                          onClick={() => void onDeleteHistoryItem(item.id)}
                          className="flex h-7 w-7 items-center justify-center rounded border border-zinc-800 text-zinc-400 hover:border-red-500/40 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
