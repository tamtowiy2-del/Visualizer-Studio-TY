import type { AspectRatio, LyricLine, StudioState } from "../types/studio";
import type { RenderedVideoArtifact } from "./contentPackage";
import { hasLrcTimestamps } from "./lrc";

export type SharedAssetKind =
  | "audio"
  | "video"
  | "image"
  | "lyrics"
  | "metadata"
  | "render"
  | "promotion";

export interface SharedAssetEntry {
  kind: SharedAssetKind;
  label: string;
  available: boolean;
  summary: string;
  filename?: string | null;
  sizeBytes?: number | null;
}

export interface IntegratedProjectManifest {
  schemaVersion: 1;
  projectTitle: string;
  artistName: string;
  aspectRatio: AspectRatio;
  durationSec: number;
  hasCustomTrim: boolean;
  lyricLineCount: number;
  lyricsSynced: boolean;
  renderedRatios: AspectRatio[];
  socialCount: number;
  sharedAssets: Record<SharedAssetKind, SharedAssetEntry>;
}

export interface ProjectReadinessItem {
  kind: SharedAssetKind;
  title: string;
  ready: boolean;
  detail: string;
}

export interface BuildManifestInput {
  state: StudioState;
  lyrics: LyricLine[];
  rawLyricsText: string;
  audioName: string | null;
  audioSizeBytes: number;
  durationSec: number;
  bgImageName: string | null;
  bgVideoName: string | null;
  logoName: string | null;
  renderedVideos: Partial<Record<AspectRatio, RenderedVideoArtifact>>;
}

export function buildActiveProjectManifest(input: BuildManifestInput): IntegratedProjectManifest {
  const {
    state,
    lyrics,
    rawLyricsText,
    audioName,
    audioSizeBytes,
    durationSec,
    bgImageName,
    bgVideoName,
    logoName,
    renderedVideos,
  } = input;

  const projectTitle = state.songTitle.trim() || (audioName ? audioName.replace(/\.[^/.]+$/, "") : "Proyek Tanpa Judul");
  const artistName = state.artistName.trim() || "TY MUSIC STUDIO";
  const hasAudio = Boolean(audioName && audioName.trim().length > 0);
  const hasBgVideo = Boolean(bgVideoName && bgVideoName.trim().length > 0);
  const hasBgImage = Boolean(bgImageName && bgImageName.trim().length > 0);
  const hasCustomLogo = Boolean(logoName && logoName.trim().length > 0);
  const lyricsSynced = hasLrcTimestamps(rawLyricsText) || lyrics.some((l) => l.time > 0 && !l.timeUnset);
  const renderedRatios = (Object.keys(renderedVideos) as AspectRatio[]).filter((ratio) =>
    Boolean(renderedVideos[ratio]),
  );
  const socialHandles = [
    state.socialInstagram,
    state.socialTiktok,
    state.socialFacebook,
    state.socialYoutube,
  ].filter((h) => typeof h === "string" && h.trim().length > 0);

  const hasCustomTrim = Boolean(
    state.trimEnabled &&
      ((state.trimStart ?? 0) > 0 || ((state.trimEnd ?? 0) > 0 && (state.trimEnd ?? 0) < durationSec)),
  );

  return {
    schemaVersion: 1,
    projectTitle,
    artistName,
    aspectRatio: state.aspectRatio,
    durationSec: Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0,
    hasCustomTrim,
    lyricLineCount: lyrics.length,
    lyricsSynced,
    renderedRatios,
    socialCount: socialHandles.length,
    sharedAssets: {
      audio: {
        kind: "audio",
        label: "Audio Master",
        available: hasAudio,
        summary: hasAudio ? audioName! : "Belum ada file audio yang diunggah",
        filename: audioName,
        sizeBytes: audioSizeBytes > 0 ? audioSizeBytes : null,
      },
      video: {
        kind: "video",
        label: "Video Latar",
        available: hasBgVideo,
        summary: hasBgVideo ? bgVideoName! : "Menggunakan latar foto atau gradien studio",
        filename: bgVideoName,
      },
      image: {
        kind: "image",
        label: "Gambar & Logo",
        available: hasBgImage || hasCustomLogo,
        summary: hasBgImage && hasCustomLogo
          ? `${bgImageName} · ${logoName}`
          : hasBgImage
            ? bgImageName!
            : hasCustomLogo
              ? `Logo: ${logoName}`
              : "Menggunakan aset bawaan TY MUSIC STUDIO",
        filename: bgImageName ?? logoName,
      },
      lyrics: {
        kind: "lyrics",
        label: "Lirik & Subtitle",
        available: lyrics.length > 0,
        summary:
          lyrics.length > 0
            ? `${lyrics.length} baris · ${lyricsSynced ? "Tersinkronisasi" : "Draf teks"}`
            : "Belum ada lirik yang dimuat",
      },
      metadata: {
        kind: "metadata",
        label: "Metadata Proyek",
        available: Boolean(state.songTitle.trim() || state.artistName.trim()),
        summary: `${projectTitle} · ${artistName} · ${state.aspectRatio}`,
      },
      render: {
        kind: "render",
        label: "Hasil Render Video",
        available: renderedRatios.length > 0,
        summary:
          renderedRatios.length > 0
            ? `${renderedRatios.length} format siap (${renderedRatios.join(", ")})`
            : "Belum ada video yang dirender pada sesi ini",
      },
      promotion: {
        kind: "promotion",
        label: "Materi Promosi",
        available: Boolean(state.songTitle.trim() || socialHandles.length > 0),
        summary:
          socialHandles.length > 0
            ? `${socialHandles.length} akun medsos terhubung · Cover art otomatis siap`
            : "Cover art tipografi & draf caption otomatis siap dibuat",
      },
    },
  };
}

export function summarizeProjectReadiness(
  manifest: IntegratedProjectManifest,
): ProjectReadinessItem[] {
  return [
    {
      kind: "audio",
      title: "Audio Master",
      ready: manifest.sharedAssets.audio.available,
      detail: manifest.sharedAssets.audio.summary,
    },
    {
      kind: "metadata",
      title: "Metadata & Identitas",
      ready: manifest.sharedAssets.metadata.available,
      detail: manifest.sharedAssets.metadata.summary,
    },
    {
      kind: "lyrics",
      title: "Lirik & Subtitle SRT",
      ready: manifest.sharedAssets.lyrics.available,
      detail: manifest.sharedAssets.lyrics.summary,
    },
    {
      kind: "image",
      title: "Visual & Branding",
      ready: true,
      detail: manifest.sharedAssets.image.summary,
    },
    {
      kind: "render",
      title: "Video Multi-Rasio",
      ready: manifest.sharedAssets.render.available,
      detail: manifest.sharedAssets.render.summary,
    },
    {
      kind: "promotion",
      title: "Cover Art & Promosi",
      ready: manifest.sharedAssets.promotion.available,
      detail: manifest.sharedAssets.promotion.summary,
    },
  ];
}
