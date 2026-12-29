import { useRef, useState } from "react";
import {
  AlertTriangle,
  FileText,
  Film,
  FolderOpen,
  Heart,
  Image as ImageIcon,
  Megaphone,
  Music2,
  Package,
  Sparkles,
  Tags,
  Trash2,
  Upload,
} from "lucide-react";
import type { AiSavedDraft, CachedEmotionalRender } from "../../types/phase2";
import { formatTime } from "../../utils/lrc";
import { findAudioAssetReferences } from "../../utils/packageValidation";
import { formatAudioSize } from "../../utils/projectAudio";
import type {
  IntegratedProjectManifest,
  SharedAssetKind,
} from "../../utils/studioProjectFoundation";
import type { StudioRouteId } from "../../utils/studioRoutes";
import type { SavedLibraryProject } from "../../utils/studioStorage";

interface MediaLibraryPageProps {
  manifest: IntegratedProjectManifest;
  savedProjects: SavedLibraryProject[];
  emotionalRendersCount: number;
  emotionalRenders?: CachedEmotionalRender[];
  aiDrafts: AiSavedDraft[];
  activeAudioAssetId?: string | null;
  onImportAudio: (file: File) => void;
  onUploadBgImage: (file: File) => void;
  onUploadBgVideo: (file: File) => void;
  onImportLyrics: (file: File) => void;
  onClearBgMedia?: () => void;
  onNavigate: (route: StudioRouteId) => void;
  onOpenContentPackageModal: () => void;
}

const ASSET_ICONS: Record<SharedAssetKind, typeof Music2> = {
  audio: Music2,
  video: Film,
  image: ImageIcon,
  lyrics: FileText,
  metadata: Tags,
  render: Package,
  promotion: Megaphone,
};

export function MediaLibraryPage({
  manifest,
  savedProjects,
  emotionalRendersCount,
  aiDrafts,
  activeAudioAssetId,
  onImportAudio,
  onUploadBgImage,
  onUploadBgVideo,
  onImportLyrics,
  onClearBgMedia,
  onNavigate,
  onOpenContentPackageModal,
}: MediaLibraryPageProps) {
  const audioRef = useRef<HTMLInputElement>(null);
  const bgImageRef = useRef<HTMLInputElement>(null);
  const bgVideoRef = useRef<HTMLInputElement>(null);
  const lyricsRef = useRef<HTMLInputElement>(null);
  const [confirmClearBg, setConfirmClearBg] = useState(false);

  const assetList = Object.values(manifest.sharedAssets);
  const audioRefs = findAudioAssetReferences(activeAudioAssetId, savedProjects);
  const sharedProjectsCount = savedProjects.filter((p) => p.hasAudio).length;

  return (
    <div className="space-y-8 pb-6">
      <div className="flex flex-col gap-4 border-b border-zinc-800/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <FolderOpen className="h-4 w-4 text-amber-400" />
            <span>Aset Bersama Lintas Workspace</span>
          </div>
          <h1 className="font-display-serif text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
            Media Library
          </h1>
          <p className="text-sm text-zinc-400">
            Satu pustaka aset terpadu yang dibagikan ke Music Visualizer, Emotional Content Creator, AI Content Generator, dan Content Package Manager tanpa duplikasi file.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            ref={audioRef}
            type="file"
            accept=".mp3,.wav,.m4a,.ogg,.webm,.flac,audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportAudio(f);
              e.target.value = "";
            }}
          />
          <input
            ref={bgImageRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadBgImage(f);
              e.target.value = "";
            }}
          />
          <input
            ref={bgVideoRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadBgVideo(f);
              e.target.value = "";
            }}
          />
          <input
            ref={lyricsRef}
            type="file"
            accept=".lrc,.txt,text/plain"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportLyrics(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => audioRef.current?.click()}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-600 px-4 text-xs font-semibold text-zinc-950 hover:bg-amber-500"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Audio</span>
          </button>
          <button
            type="button"
            onClick={() => bgImageRef.current?.click()}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <ImageIcon className="h-3.5 w-3.5 text-amber-400" />
            <span>Upload Gambar</span>
          </button>
        </div>
      </div>

      {/* Cross-Workspace Summary Strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-800/80 bg-[#101014] p-4">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Music2 className="h-4 w-4 text-amber-400" />
            <span>Referensi Audio Bersama</span>
          </div>
          <div className="mt-1 font-mono-num text-xl font-semibold text-zinc-100">
            {audioRefs ? `${audioRefs.sharedCount} proyek` : `${sharedProjectsCount} tersimpan`}
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-500">
            Audio yang sama disimpan sekali dan dirujuk lintas proyek.
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/80 bg-[#101014] p-4">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Heart className="h-4 w-4 text-amber-400" />
            <span>Render Emotional Sesi Ini</span>
          </div>
          <div className="mt-1 font-mono-num text-xl font-semibold text-zinc-100">
            {emotionalRendersCount} video
          </div>
          <button
            type="button"
            onClick={() => onNavigate("emotional")}
            className="mt-1 text-[11px] font-medium text-amber-300 hover:underline"
          >
            Buka Emotional Content Creator →
          </button>
        </div>
        <div className="rounded-xl border border-zinc-800/80 bg-[#101014] p-4">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span>Draft AI Tersimpan</span>
          </div>
          <div className="mt-1 font-mono-num text-xl font-semibold text-zinc-100">
            {aiDrafts.length} draft
          </div>
          <button
            type="button"
            onClick={() => onNavigate("ai-generator")}
            className="mt-1 text-[11px] font-medium text-amber-300 hover:underline"
          >
            Buka AI Content Generator →
          </button>
        </div>
      </section>

      {/* Seven Shared Asset Slots */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {assetList.map((asset) => {
          const Icon = ASSET_ICONS[asset.kind];
          return (
            <article
              key={asset.kind}
              className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-800/80 bg-[#101014] p-5"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 font-semibold text-zinc-100">
                    <Icon className="h-4 w-4 text-amber-400" />
                    <span>{asset.label}</span>
                  </span>
                  <span
                    className={`text-[11px] font-medium ${
                      asset.available ? "text-emerald-400" : "text-zinc-500"
                    }`}
                  >
                    {asset.available ? "Tersedia" : "Kosong"}
                  </span>
                </div>

                <p className="truncate text-xs text-zinc-300">{asset.summary}</p>
                <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-zinc-500">
                  {asset.kind === "audio" && manifest.durationSec > 0 && (
                    <>
                      <span className="font-mono-num">{formatTime(manifest.durationSec)}</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  {asset.sizeBytes && asset.sizeBytes > 0 && (
                    <span className="font-mono-num">{formatAudioSize(asset.sizeBytes)}</span>
                  )}
                  {asset.kind === "audio" && audioRefs && audioRefs.isSharedAcrossProjects && (
                    <span className="text-amber-300">
                      · Dipakai bersama oleh {audioRefs.sharedCount} proyek
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {asset.kind === "audio" && (
                  <button
                    type="button"
                    onClick={() => audioRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <span>{asset.available ? "Ganti Audio" : "Pilih Audio"}</span>
                  </button>
                )}
                {asset.kind === "video" && (
                  <button
                    type="button"
                    onClick={() => bgVideoRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <span>{asset.available ? "Ganti Video Latar" : "Upload Video Latar"}</span>
                  </button>
                )}
                {asset.kind === "image" && (
                  <button
                    type="button"
                    onClick={() => bgImageRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <span>Upload Gambar</span>
                  </button>
                )}
                {(asset.kind === "image" || asset.kind === "video") &&
                  asset.available &&
                  onClearBgMedia && (
                    <button
                      type="button"
                      onClick={() => setConfirmClearBg(true)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-3 text-xs text-red-300 hover:border-red-500/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Lepas dari Sesi</span>
                    </button>
                  )}
                {asset.kind === "lyrics" && (
                  <button
                    type="button"
                    onClick={() => lyricsRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <span>Impor .LRC / .TXT</span>
                  </button>
                )}
                {(asset.kind === "metadata" || asset.kind === "image" || asset.kind === "lyrics") && (
                  <button
                    type="button"
                    onClick={() => onNavigate("visualizer")}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-300 hover:border-zinc-600 hover:text-zinc-100"
                  >
                    <span>Edit di Visualizer</span>
                  </button>
                )}
                {(asset.kind === "render" || asset.kind === "promotion") && (
                  <button
                    type="button"
                    onClick={onOpenContentPackageModal}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <span>Buka Content Package</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Confirmation dialog before clearing active session media */}
      {confirmClearBg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi lepas media bersama"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md space-y-4 rounded-xl border border-zinc-700 bg-[#111116] p-5 shadow-2xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-zinc-100">
                  Lepas Latar Media dari Sesi Aktif?
                </h2>
                <p className="text-xs leading-relaxed text-zinc-300">
                  Media hanya dilepas dari sesi aktif saat ini. Salinan di proyek lain yang sudah tersimpan tetap aman dan tidak akan ikut terhapus.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearBg(false)}
                className="h-9 rounded-md border border-zinc-700 bg-zinc-900 px-3.5 text-xs text-zinc-300"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearBgMedia?.();
                  setConfirmClearBg(false);
                }}
                className="h-9 rounded-md bg-amber-600 px-4 text-xs font-semibold text-zinc-950 hover:bg-amber-500"
              >
                Lepas Media
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
