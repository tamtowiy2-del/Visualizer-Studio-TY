import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckSquare,
  Clock,
  Download,
  FileJson,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Music2,
  Package,
  RefreshCw,
  Square,
  X,
  Zap,
} from "lucide-react";
import type {
  AspectRatio,
  ExportFps,
  ExportResolution,
  LyricLine,
  StudioState,
} from "../types/studio";
import {
  buildPackageRootName,
  buildProjectMetadataJson,
  DEFAULT_CONTENT_PACKAGE_SELECTION,
  estimateBytesFromText,
  evaluateVideoAvailability,
  generatePromotionTexts,
  inferAudioExtension,
  lyricsToPlainText,
  lyricsToSrt,
  VIDEO_PACKAGE_SPECS,
  type ContentPackageSelection,
  type RenderedVideoArtifact,
} from "../utils/contentPackage";
import { COVER_ART_SPECS, generateCoverArtBundle } from "../utils/coverArtGenerator";
import { formatTime } from "../utils/lrc";
import { formatStorageBytes } from "../utils/studioStorage";
import { getExportDimensions } from "../utils/visualizerMath";
import { verifyZipBlobIntegrity } from "../utils/packageValidation";
import {
  buildStoreZipBlob,
  estimateZipOverheadBytes,
  type ZipEntryInput,
} from "../utils/zipBuilder";

interface ContentPackageModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: StudioState;
  lyrics: LyricLine[];
  rawLyricsText: string;
  audioFile: File | null;
  durationSec: number;
  resolution: ExportResolution;
  fps: ExportFps;
  onChangeResolution?: (res: ExportResolution) => void;
  onChangeFps?: (fps: ExportFps) => void;
  trimActive?: boolean;
  trimStartSec?: number;
  trimEndSec?: number;
  renderedVideos: Partial<Record<AspectRatio, RenderedVideoArtifact>>;
  currentRenderSignature: string;
  supportsFastExport: boolean;
  isRenderingExternalVideo: boolean;
  renderingVideoRatio: AspectRatio | null;
  renderingVideoPercent: number;
  onRenderVideoRatio: (ratio: AspectRatio) => Promise<void>;
  bgImageEl: HTMLImageElement | null;
  bgVideoEl: HTMLVideoElement | null;
  logoImageEl: HTMLImageElement | null;
  presetBgImages?: Map<string, HTMLImageElement>;
  onRecordHistory?: (params: {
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
  onNotify: (msg: string) => void;
}

const ALL_RATIOS: AspectRatio[] = ["16:9", "9:16", "1:1"];
const RESOLUTION_OPTIONS: Array<{ id: ExportResolution; label: string }> = [
  { id: "720p", label: "720p HD" },
  { id: "1080p", label: "1080p FHD" },
  { id: "2k", label: "2K QHD" },
  { id: "4k", label: "4K UHD" },
];
const FPS_OPTIONS: ExportFps[] = [30, 60];

export function ContentPackageModal({
  isOpen,
  onClose,
  state,
  lyrics,
  rawLyricsText,
  audioFile,
  durationSec,
  resolution,
  fps,
  onChangeResolution,
  onChangeFps,
  trimActive = false,
  trimStartSec = 0,
  trimEndSec = 0,
  renderedVideos,
  currentRenderSignature,
  supportsFastExport,
  isRenderingExternalVideo,
  renderingVideoRatio,
  renderingVideoPercent,
  onRenderVideoRatio,
  bgImageEl,
  bgVideoEl,
  logoImageEl,
  presetBgImages,
  onRecordHistory,
  onNotify,
}: ContentPackageModalProps) {
  const [selection, setSelection] = useState<ContentPackageSelection>(
    DEFAULT_CONTENT_PACKAGE_SELECTION,
  );
  const [isExporting, setIsExporting] = useState(false);
  const [exportPhase, setExportPhase] = useState("");
  const [exportPercent, setExportPercent] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [zipResult, setZipResult] = useState<{
    url: string;
    filename: string;
    sizeBytes: number;
    fileCount: number;
    skipped: string[];
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const url = zipResult?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [zipResult?.url]);

  useEffect(() => {
    if (!isOpen || isExporting) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isExporting, onClose]);

  const projectName = state.songTitle.trim() || "TY_Visualizer";
  const packageRoot = useMemo(() => buildPackageRootName(projectName), [projectName]);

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
  const audioExt = useMemo(
    () => (audioFile ? inferAudioExtension(audioFile) : "mp3"),
    [audioFile],
  );

  const promoBundle = useMemo(
    () =>
      generatePromotionTexts({
        songTitle: state.songTitle,
        artistName: state.artistName,
        durationSec,
        hasLyrics: plainLyricsText.length > 0,
        lyricPreviewLines: lyrics.map((l) => l.text).filter((t) => t.trim().length > 0).slice(0, 2),
        socialInstagram: state.socialInstagram,
        socialTiktok: state.socialTiktok,
        socialFacebook: state.socialFacebook,
        socialYoutube: state.socialYoutube,
      }),
    [
      state.songTitle,
      state.artistName,
      state.socialInstagram,
      state.socialTiktok,
      state.socialFacebook,
      state.socialYoutube,
      durationSec,
      plainLyricsText,
      lyrics,
    ],
  );

  // Pre-compute availability & sizes for summary panel
  const summary = useMemo(() => {
    const paths: string[] = [];
    const skipped: string[] = [];
    let rawBytes = 0;

    for (const v of videoAvailability) {
      const spec = VIDEO_PACKAGE_SPECS[v.ratio];
      if (!selection[spec.selectionKey]) continue;
      if (v.artifact && v.status === "ready") {
        paths.push(`${packageRoot}/01_VIDEO/${v.entryName}`);
        rawBytes += v.artifact.blob.size;
      } else if (v.artifact && v.status === "stale") {
        skipped.push(`${spec.label} (versi lama, perlu render ulang)`);
      } else {
        skipped.push(`${spec.label} (belum dirender)`);
      }
    }

    if (selection.originalAudio) {
      if (audioFile) {
        paths.push(`${packageRoot}/02_AUDIO/Original_Audio.${audioExt}`);
        rawBytes += audioFile.size;
      } else {
        skipped.push("Original Audio (belum diimpor)");
      }
    }

    for (const cover of COVER_ART_SPECS) {
      if (!selection[cover.key]) continue;
      paths.push(`${packageRoot}/03_COVER_ART/${cover.filename}`);
      rawBytes += cover.estimatedBytes;
    }

    if (selection.lyricsTxt) {
      if (plainLyricsText.length > 0) {
        paths.push(`${packageRoot}/04_LYRICS/Lyrics.txt`);
        rawBytes += estimateBytesFromText(plainLyricsText);
      } else {
        skipped.push("Lyrics.txt (lirik belum tersedia)");
      }
    }
    if (selection.lyricsSrt) {
      if (srtLyricsText.length > 0) {
        paths.push(`${packageRoot}/04_LYRICS/Lyrics.srt`);
        rawBytes += estimateBytesFromText(srtLyricsText);
      } else {
        skipped.push("Lyrics.srt (timestamp lirik belum tersedia)");
      }
    }

    const promoMap: Array<[keyof ContentPackageSelection, string, string]> = [
      ["promoYoutube", "YouTube_Description.txt", promoBundle.youtubeDescription],
      ["promoInstagram", "Instagram_Caption.txt", promoBundle.instagramCaption],
      ["promoFacebook", "Facebook_Caption.txt", promoBundle.facebookCaption],
      ["promoTiktok", "TikTok_Caption.txt", promoBundle.tiktokCaption],
      ["promoHashtags", "Hashtags.txt", promoBundle.hashtags],
    ];
    for (const [key, fname, content] of promoMap) {
      if (selection[key]) {
        paths.push(`${packageRoot}/05_PROMOTION/${fname}`);
        rawBytes += estimateBytesFromText(content);
      }
    }

    if (selection.projectMetadata) {
      paths.push(`${packageRoot}/PROJECT_INFO/Project_Metadata.json`);
      rawBytes += 1800;
    }

    const estimatedZipBytes = rawBytes + (paths.length > 0 ? estimateZipOverheadBytes(paths) : 0);
    return {
      fileCount: paths.length,
      estimatedZipBytes,
      skipped,
    };
  }, [
    videoAvailability,
    selection,
    packageRoot,
    audioFile,
    audioExt,
    plainLyricsText,
    srtLyricsText,
    promoBundle,
  ]);

  if (!isOpen) return null;

  const allSelected = Object.values(selection).every(Boolean);
  const toggleAll = () => {
    const next = !allSelected;
    setSelection({
      video16x9: next,
      video9x16: next,
      video1x1: next,
      originalAudio: next,
      coverArt: next,
      youtubeThumbnail: next,
      socialMediaCover: next,
      lyricsTxt: next,
      lyricsSrt: next,
      promoYoutube: next,
      promoInstagram: next,
      promoFacebook: next,
      promoTiktok: next,
      promoHashtags: next,
      projectMetadata: next,
    });
  };

  const toggleKey = (key: keyof ContentPackageSelection) => {
    setSelection((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleClose = () => {
    if (isExporting) {
      abortRef.current?.abort();
    }
    onClose();
  };

  const handleExportPackage = async () => {
    if (isExporting || isRenderingExternalVideo) return;
    if (summary.fileCount === 0) {
      setExportError("Tidak ada file yang siap diekspor. Pilih minimal satu komponen yang tersedia.");
      return;
    }

    if (zipResult?.url) {
      URL.revokeObjectURL(zipResult.url);
      setZipResult(null);
    }

    const abort = new AbortController();
    abortRef.current = abort;
    setIsExporting(true);
    setExportError(null);
    setExportPercent(4);
    setExportPhase("Memeriksa ketersediaan komponen...");

    try {
      const entries: ZipEntryInput[] = [];
      const includedFiles: Array<{ path: string; sizeBytes: number }> = [];
      const videoFormatsIncluded: AspectRatio[] = [];
      const skippedComponents: string[] = [];

      // 01_VIDEO (reuse already rendered matching MP4/WebM without re-encoding)
      for (const v of videoAvailability) {
        const spec = VIDEO_PACKAGE_SPECS[v.ratio];
        if (!selection[spec.selectionKey]) continue;
        if (v.artifact && v.status === "ready") {
          const relPath = `${packageRoot}/01_VIDEO/${v.entryName}`;
          entries.push({ path: relPath, source: v.artifact.blob });
          includedFiles.push({ path: relPath, sizeBytes: v.artifact.blob.size });
          videoFormatsIncluded.push(v.ratio);
        } else {
          skippedComponents.push(
            v.status === "stale"
              ? `${spec.label} (versi lama, tidak cocok dengan proyek aktif)`
              : `${spec.label} (belum dirender)`,
          );
        }
      }

      // 02_AUDIO (original bytes, zero recompression)
      if (selection.originalAudio) {
        if (audioFile) {
          const relPath = `${packageRoot}/02_AUDIO/Original_Audio.${audioExt}`;
          entries.push({ path: relPath, source: audioFile });
          includedFiles.push({ path: relPath, sizeBytes: audioFile.size });
        } else {
          skippedComponents.push("Original Audio (belum diimpor)");
        }
      }

      // 03_COVER_ART (high-res JPEG generated cleanly from active project)
      const selectedCovers = COVER_ART_SPECS.filter((c) => selection[c.key]).map((c) => c.key);
      if (selectedCovers.length > 0) {
        setExportPhase("Membuat Cover Art & Thumbnail HD...");
        setExportPercent(18);
        try {
          const coverOutputs = await generateCoverArtBundle({
            state,
            lyrics,
            selectedKeys: selectedCovers,
            bgImageEl,
            bgVideoEl,
            logoImageEl,
            presetBgImages,
          });
          for (const out of coverOutputs) {
            const relPath = `${packageRoot}/03_COVER_ART/${out.filename}`;
            entries.push({ path: relPath, source: out.blob });
            includedFiles.push({ path: relPath, sizeBytes: out.blob.size });
          }
        } catch {
          skippedComponents.push("Cover Art (gagal dibuat pada perangkat ini)");
        }
      }

      // 04_LYRICS
      if (selection.lyricsTxt) {
        if (plainLyricsText.length > 0) {
          const relPath = `${packageRoot}/04_LYRICS/Lyrics.txt`;
          const content = `${plainLyricsText}\n`;
          entries.push({ path: relPath, source: content });
          includedFiles.push({ path: relPath, sizeBytes: estimateBytesFromText(content) });
        } else {
          skippedComponents.push("Lyrics.txt (lirik belum tersedia)");
        }
      }
      if (selection.lyricsSrt) {
        if (srtLyricsText.length > 0) {
          const relPath = `${packageRoot}/04_LYRICS/Lyrics.srt`;
          entries.push({ path: relPath, source: srtLyricsText });
          includedFiles.push({ path: relPath, sizeBytes: estimateBytesFromText(srtLyricsText) });
        } else {
          skippedComponents.push("Lyrics.srt (timestamp lirik belum tersedia)");
        }
      }

      // 05_PROMOTION
      const promoFiles: Array<[keyof ContentPackageSelection, string, string]> = [
        ["promoYoutube", "YouTube_Description.txt", promoBundle.youtubeDescription],
        ["promoInstagram", "Instagram_Caption.txt", promoBundle.instagramCaption],
        ["promoFacebook", "Facebook_Caption.txt", promoBundle.facebookCaption],
        ["promoTiktok", "TikTok_Caption.txt", promoBundle.tiktokCaption],
        ["promoHashtags", "Hashtags.txt", promoBundle.hashtags],
      ];
      for (const [key, fname, content] of promoFiles) {
        if (!selection[key]) continue;
        const relPath = `${packageRoot}/05_PROMOTION/${fname}`;
        entries.push({ path: relPath, source: content });
        includedFiles.push({ path: relPath, sizeBytes: estimateBytesFromText(content) });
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
      }

      if (entries.length === 0) {
        setExportError("Tidak ada komponen yang dapat dikemas. Periksa ketersediaan file Anda.");
        return;
      }

      setExportPhase("Mengemas file ke arsip ZIP (tanpa kompresi ulang)...");
      setExportPercent(30);

      const zipBlob = await buildStoreZipBlob(entries, {
        signal: abort.signal,
        onProgress: (p) => {
          const scaled = 30 + Math.round((p.percent / 100) * 68);
          setExportPercent(scaled);
          if (p.currentFile) {
            setExportPhase(`Mengemas: ${p.currentFile}`);
          }
        },
      });

      const zipFilename = `${packageRoot}.zip`;
      setExportPhase("Memverifikasi integritas CRC-32 arsip ZIP...");
      setExportPercent(94);
      const integrity = await verifyZipBlobIntegrity(zipBlob);
      if (!integrity.valid) {
        throw new Error(
          integrity.errors[0] || "Verifikasi integritas arsip ZIP gagal.",
        );
      }

      const url = URL.createObjectURL(zipBlob);
      setExportPercent(100);
      setExportPhase("Content Package terverifikasi & siap diunduh!");
      setZipResult({
        url,
        filename: zipFilename,
        sizeBytes: zipBlob.size,
        fileCount: integrity.entryCount,
        skipped: skippedComponents,
      });
      if (onRecordHistory) {
        void onRecordHistory({
          projectName,
          packageRootName: packageRoot,
          zipFilename,
          fileCount: integrity.entryCount,
          sizeBytes: zipBlob.size,
          status: "completed",
          verifiedCrc: true,
          zipBlob,
          categoriesIncluded: ["VIDEO", "AUDIO", "COVER_ART", "LYRICS", "PROMOTION", "PROJECT_INFO"],
        });
      }
      onNotify(`Content Package terverifikasi (${integrity.entryCount} file, ${formatStorageBytes(zipBlob.size)})`);
    } catch (err) {
      const isCancelled = err instanceof DOMException && err.name === "AbortError";
      const msg = isCancelled
        ? "Ekspor Content Package dibatalkan."
        : err instanceof Error
          ? err.message
          : "Gagal membuat arsip ZIP Content Package.";
      setExportError(msg);
      if (onRecordHistory) {
        void onRecordHistory({
          projectName,
          packageRootName: packageRoot,
          zipFilename: `${packageRoot}.zip`,
          fileCount: 0,
          sizeBytes: 0,
          status: isCancelled ? "cancelled" : "failed",
          verifiedCrc: false,
          errorMessage: msg,
        });
      }
    } finally {
      abortRef.current = null;
      setIsExporting(false);
    }
  };

  const busy = isExporting || isRenderingExternalVideo || renderingVideoRatio !== null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="content-package-title"
      data-testid="content-package-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4"
    >
      <div className="studio-scroll flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-zinc-800 bg-[#111116] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800/90 px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-400">
              <Package className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2 id="content-package-title" className="text-base font-semibold text-zinc-100">
                Content Package Export (.ZIP)
              </h2>
              <p className="mt-0.5 truncate font-mono-num text-[11px] text-zinc-400">
                {packageRoot}.zip
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup dialog Content Package"
            disabled={isExporting}
            onClick={handleClose}
            className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="studio-scroll flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
          {/* Top Summary & Select All */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800/90 bg-zinc-950/70 px-3 py-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="package-select-all-btn"
                disabled={busy}
                onClick={toggleAll}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-[11px] font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
              >
                {allSelected ? (
                  <CheckSquare className="h-3.5 w-3.5 text-amber-400" />
                ) : (
                  <Square className="h-3.5 w-3.5 text-zinc-400" />
                )}
                <span>{allSelected ? "Batal Pilih Semua" : "Select All"}</span>
              </button>
              <span className="text-[11px] text-zinc-400">
                <strong className="font-mono-num text-zinc-100">{summary.fileCount}</strong> file siap
              </span>
            </div>
            <div className="text-right text-[11px] text-zinc-400">
              Estimasi ZIP:{" "}
              <strong className="font-mono-num text-amber-300">
                {summary.fileCount > 0 ? `±${formatStorageBytes(summary.estimatedZipBytes)}` : "0 KB"}
              </strong>
            </div>
          </div>

          {/* 01_VIDEO */}
          <section className="rounded-lg border border-zinc-800/90 bg-zinc-950/50 p-3">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                <Film className="h-3.5 w-3.5 text-amber-400" />
                <span>01_VIDEO</span>
                <span className="text-[10px] font-normal text-zinc-500">
                  Tanpa kompresi ulang
                </span>
              </div>
              <div
                data-testid="package-video-duration"
                className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900/90 px-2 py-0.5 font-mono-num text-[10px] text-zinc-300"
              >
                <Clock className="h-3 w-3 text-amber-400" />
                <span>
                  Durasi: {durationSec > 0 ? formatTime(durationSec) : "00:00"}
                  {trimActive && trimEndSec > trimStartSec
                    ? ` (Klip ${formatTime(trimStartSec)}–${formatTime(trimEndSec)})`
                    : durationSec > 0
                      ? " (Penuh)"
                      : ""}
                </span>
              </div>
            </div>

            {/* Resolution & FPS Picker */}
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-zinc-800/80 bg-zinc-900/70 px-2.5 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-0.5 text-[10px] font-medium text-zinc-400">Resolusi:</span>
                {RESOLUTION_OPTIONS.map((opt) => {
                  const active = resolution === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`package-res-${opt.id}`}
                      disabled={busy || !onChangeResolution}
                      onClick={() => onChangeResolution?.(opt.id)}
                      className={`h-6 rounded border px-2 text-[10px] font-semibold transition-colors disabled:opacity-50 ${
                        active
                          ? "border-amber-500/70 bg-amber-500/20 text-amber-200"
                          : "border-zinc-700/80 bg-zinc-950/60 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1">
                <span className="mr-0.5 text-[10px] font-medium text-zinc-400">FPS:</span>
                {FPS_OPTIONS.map((f) => {
                  const active = fps === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      data-testid={`package-fps-${f}`}
                      disabled={busy || !onChangeFps}
                      onClick={() => onChangeFps?.(f)}
                      className={`h-6 rounded border px-2 font-mono-num text-[10px] font-semibold transition-colors disabled:opacity-50 ${
                        active
                          ? "border-amber-500/70 bg-amber-500/20 text-amber-200"
                          : "border-zinc-700/80 bg-zinc-950/60 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                      }`}
                    >
                      {f}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              {videoAvailability.map((v) => {
                const spec = VIDEO_PACKAGE_SPECS[v.ratio];
                const checked = selection[spec.selectionKey];
                const isRenderingThis = renderingVideoRatio === v.ratio;
                const dims = getExportDimensions(v.ratio, resolution);
                return (
                  <div
                    key={v.ratio}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-zinc-800/80 bg-zinc-900/50 px-2.5 py-2"
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={busy}
                        onChange={() => toggleKey(spec.selectionKey)}
                        className="h-3.5 w-3.5 accent-amber-500"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[11px] font-medium text-zinc-100">
                          {v.entryName}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-400">
                          <span>{spec.platform}</span>
                          <span className="font-mono-num text-zinc-500">
                            · {dims.width}×{dims.height} ({fps}fps)
                          </span>
                          {v.artifact && (
                            <span className="font-mono-num text-zinc-300">
                              · {formatStorageBytes(v.artifact.blob.size)}
                            </span>
                          )}
                          {v.status === "ready" ? (
                            <span className="inline-flex items-center gap-0.5 text-emerald-300">
                              <Check className="h-2.5 w-2.5" /> Tersedia (Siap Pakai)
                            </span>
                          ) : v.status === "stale" ? (
                            <span className="text-amber-300">· Resolusi/proyek berubah</span>
                          ) : (
                            <span className="text-zinc-500">· Belum dirender</span>
                          )}
                        </div>
                      </div>
                    </label>

                    {v.status !== "ready" && (
                      <button
                        type="button"
                        disabled={busy || !audioFile || !supportsFastExport}
                        title={
                          !audioFile
                            ? "Import audio terlebih dahulu"
                            : !supportsFastExport
                              ? "Gunakan Export Video (MP4) mode Real-Time"
                              : `Render ${spec.label} sekarang`
                        }
                        onClick={() => void onRenderVideoRatio(v.ratio)}
                        className="inline-flex h-7 shrink-0 items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-45"
                      >
                        {isRenderingThis ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin" />
                            <span>{Math.round(renderingVideoPercent)}%</span>
                          </>
                        ) : v.status === "stale" ? (
                          <>
                            <RefreshCw className="h-3 w-3" />
                            <span>Render Ulang</span>
                          </>
                        ) : (
                          <>
                            <Zap className="h-3 w-3" />
                            <span>Render</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 02_AUDIO */}
          <section className="rounded-lg border border-zinc-800/90 bg-zinc-950/50 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-zinc-100">
              <Music2 className="h-3.5 w-3.5 text-amber-400" />
              <span>02_AUDIO</span>
            </div>
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-zinc-800/80 bg-zinc-900/50 px-2.5 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <input
                  type="checkbox"
                  checked={selection.originalAudio}
                  disabled={busy}
                  onChange={() => toggleKey("originalAudio")}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-medium text-zinc-100">
                    Original_Audio.{audioExt}
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    {audioFile ? (
                      <span className="text-emerald-300">
                        Tersedia · {audioFile.name} ({formatStorageBytes(audioFile.size)})
                      </span>
                    ) : (
                      <span className="text-zinc-500">Belum tersedia (impor audio dahulu)</span>
                    )}
                  </div>
                </div>
              </div>
            </label>
          </section>

          {/* 03_COVER_ART */}
          <section className="rounded-lg border border-zinc-800/90 bg-zinc-950/50 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-zinc-100">
              <ImageIcon className="h-3.5 w-3.5 text-amber-400" />
              <span>03_COVER_ART</span>
              <span className="text-[10px] font-normal text-zinc-500">
                Desain otomatis: Judul di tengah, Logo kanan atas &amp; Sosmed di bawah
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              {COVER_ART_SPECS.map((cover) => (
                <label
                  key={cover.key}
                  className="flex cursor-pointer items-start gap-2 rounded-md border border-zinc-800/80 bg-zinc-900/50 px-2.5 py-2"
                >
                  <input
                    type="checkbox"
                    checked={selection[cover.key]}
                    disabled={busy}
                    onChange={() => toggleKey(cover.key)}
                    className="mt-0.5 h-3.5 w-3.5 accent-amber-500"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-medium text-zinc-100">
                      {cover.filename}
                    </div>
                    <div className="font-mono-num text-[10px] text-zinc-400">
                      {cover.width}×{cover.height} · ±{formatStorageBytes(cover.estimatedBytes)}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </section>

          {/* 04_LYRICS */}
          <section className="rounded-lg border border-zinc-800/90 bg-zinc-950/50 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-zinc-100">
              <FileText className="h-3.5 w-3.5 text-amber-400" />
              <span>04_LYRICS</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-2 rounded-md border border-zinc-800/80 bg-zinc-900/50 px-2.5 py-2">
                <input
                  type="checkbox"
                  checked={selection.lyricsTxt}
                  disabled={busy}
                  onChange={() => toggleKey("lyricsTxt")}
                  className="mt-0.5 h-3.5 w-3.5 accent-amber-500"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-zinc-100">Lyrics.txt</div>
                  <div className="text-[10px]">
                    {plainLyricsText.length > 0 ? (
                      <span className="text-emerald-300">
                        Tersedia · {formatStorageBytes(estimateBytesFromText(plainLyricsText))}
                      </span>
                    ) : (
                      <span className="text-zinc-500">Belum tersedia</span>
                    )}
                  </div>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-2 rounded-md border border-zinc-800/80 bg-zinc-900/50 px-2.5 py-2">
                <input
                  type="checkbox"
                  checked={selection.lyricsSrt}
                  disabled={busy}
                  onChange={() => toggleKey("lyricsSrt")}
                  className="mt-0.5 h-3.5 w-3.5 accent-amber-500"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-zinc-100">Lyrics.srt</div>
                  <div className="text-[10px]">
                    {srtLyricsText.length > 0 ? (
                      <span className="text-emerald-300">
                        Tersedia · {lyrics.length} baris ·{" "}
                        {formatStorageBytes(estimateBytesFromText(srtLyricsText))}
                      </span>
                    ) : (
                      <span className="text-zinc-500">Belum tersedia</span>
                    )}
                  </div>
                </div>
              </label>
            </div>
          </section>

          {/* 05_PROMOTION */}
          <section className="rounded-lg border border-zinc-800/90 bg-zinc-950/50 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-zinc-100">
              <Megaphone className="h-3.5 w-3.5 text-amber-400" />
              <span>05_PROMOTION</span>
              <span className="text-[10px] font-normal text-zinc-500">
                Deskripsi, caption &amp; hashtag siap pakai
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {(
                [
                  ["promoYoutube", "YouTube_Description.txt", promoBundle.youtubeDescription],
                  ["promoInstagram", "Instagram_Caption.txt", promoBundle.instagramCaption],
                  ["promoFacebook", "Facebook_Caption.txt", promoBundle.facebookCaption],
                  ["promoTiktok", "TikTok_Caption.txt", promoBundle.tiktokCaption],
                  ["promoHashtags", "Hashtags.txt", promoBundle.hashtags],
                ] as Array<[keyof ContentPackageSelection, string, string]>
              ).map(([key, fname, content]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-zinc-800/80 bg-zinc-900/50 px-2.5 py-1.5"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selection[key]}
                      disabled={busy}
                      onChange={() => toggleKey(key)}
                      className="h-3.5 w-3.5 accent-amber-500"
                    />
                    <span className="truncate text-[11px] font-medium text-zinc-100">{fname}</span>
                  </div>
                  <span className="shrink-0 font-mono-num text-[10px] text-zinc-500">
                    {formatStorageBytes(estimateBytesFromText(content))}
                  </span>
                </label>
              ))}
            </div>
          </section>

          {/* PROJECT_INFO */}
          <section className="rounded-lg border border-zinc-800/90 bg-zinc-950/50 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-zinc-100">
              <FileJson className="h-3.5 w-3.5 text-amber-400" />
              <span>PROJECT_INFO</span>
            </div>
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-zinc-800/80 bg-zinc-900/50 px-2.5 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <input
                  type="checkbox"
                  checked={selection.projectMetadata}
                  disabled={busy}
                  onChange={() => toggleKey("projectMetadata")}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-zinc-100">Project_Metadata.json</div>
                  <div className="truncate text-[10px] text-zinc-400">
                    {state.songTitle || "Tanpa Judul"} · {state.artistName || "TY MUSIC STUDIO"} ·{" "}
                    {durationSec > 0 ? formatTime(durationSec) : "00:00"}
                  </div>
                </div>
              </div>
              <span className="shrink-0 text-[10px] text-emerald-300">Tersedia</span>
            </label>
          </section>

          {/* Skipped / Missing Notice */}
          {summary.skipped.length > 0 && (
            <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-200/90">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>Komponen belum tersedia (tidak akan dibuat file kosong):</span>
              </div>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[10px] text-amber-200/80">
                {summary.skipped.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Export Progress */}
          {isExporting && (
            <div className="space-y-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-amber-200">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span className="truncate">{exportPhase}</span>
                </span>
                <span className="font-mono-num text-zinc-100">{exportPercent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full bg-amber-500 transition-[width] duration-150"
                  style={{ width: `${exportPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Error */}
          {exportError && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {exportError}
            </div>
          )}

          {/* Success / Download ZIP */}
          {zipResult && !isExporting && (
            <div
              data-testid="package-zip-result"
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3.5"
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-emerald-200">
                  Content Package berhasil dikemas!
                </p>
                <p className="mt-0.5 truncate font-mono-num text-[11px] text-zinc-200">
                  {zipResult.filename}
                </p>
                <p className="font-mono-num text-[10px] text-emerald-200/80">
                  {zipResult.fileCount} file · {formatStorageBytes(zipResult.sizeBytes)}
                </p>
              </div>
              <a
                href={zipResult.url}
                download={zipResult.filename}
                data-testid="download-package-zip-btn"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-emerald-600 px-4 text-xs font-semibold text-zinc-950 hover:bg-emerald-500"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download ZIP</span>
              </a>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/90 px-5 py-3.5">
          <div className="text-[11px] text-zinc-400">
            Total siap dikemas:{" "}
            <strong className="font-mono-num text-zinc-100">{summary.fileCount} file</strong>
            {summary.fileCount > 0 ? ` (±${formatStorageBytes(summary.estimatedZipBytes)})` : ""}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="h-9 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
            >
              {isExporting ? "Batalkan" : "Tutup"}
            </button>
            <button
              type="button"
              data-testid="export-content-package-btn"
              disabled={busy || summary.fileCount === 0}
              onClick={() => void handleExportPackage()}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-amber-600 px-4 text-xs font-semibold tracking-wide text-zinc-950 transition-colors hover:bg-amber-500 disabled:opacity-45"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Package className="h-3.5 w-3.5" />
              )}
              <span>EXPORT CONTENT PACKAGE</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
