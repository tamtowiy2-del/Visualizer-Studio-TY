import type { AspectRatio, ExportFps, ExportResolution, LyricLine, StudioState } from "../types/studio";
import { formatTime, stripToPlainText } from "./lrc";
import { sanitizeZipPathSegment } from "./zipBuilder";

export interface RenderedVideoArtifact {
  aspectRatio: AspectRatio;
  blob: Blob;
  filename: string;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  extension: "mp4" | "webm";
  signature: string;
  renderedAt: number;
}

export interface ContentPackageSelection {
  video16x9: boolean;
  video9x16: boolean;
  video1x1: boolean;
  originalAudio: boolean;
  coverArt: boolean;
  youtubeThumbnail: boolean;
  socialMediaCover: boolean;
  lyricsTxt: boolean;
  lyricsSrt: boolean;
  promoYoutube: boolean;
  promoInstagram: boolean;
  promoFacebook: boolean;
  promoTiktok: boolean;
  promoHashtags: boolean;
  projectMetadata: boolean;
}

export const DEFAULT_CONTENT_PACKAGE_SELECTION: ContentPackageSelection = {
  video16x9: true,
  video9x16: true,
  video1x1: true,
  originalAudio: true,
  coverArt: true,
  youtubeThumbnail: true,
  socialMediaCover: true,
  lyricsTxt: true,
  lyricsSrt: true,
  promoYoutube: true,
  promoInstagram: true,
  promoFacebook: true,
  promoTiktok: true,
  promoHashtags: true,
  projectMetadata: true,
};

export type PackageVideoStatus = "ready" | "stale" | "missing";

export interface PackageVideoAvailability {
  ratio: AspectRatio;
  status: PackageVideoStatus;
  artifact: RenderedVideoArtifact | null;
  entryName: string;
  label: string;
}

export const VIDEO_PACKAGE_SPECS: Record<
  AspectRatio,
  {
    selectionKey: "video16x9" | "video9x16" | "video1x1";
    baseName: string;
    label: string;
    platform: string;
  }
> = {
  "16:9": {
    selectionKey: "video16x9",
    baseName: "Video_YouTube_16x9",
    label: "Video YouTube (16:9)",
    platform: "YouTube",
  },
  "9:16": {
    selectionKey: "video9x16",
    baseName: "Video_TikTok_9x16",
    label: "Video TikTok / Reels (9:16)",
    platform: "TikTok / Reels",
  },
  "1:1": {
    selectionKey: "video1x1",
    baseName: "Video_Instagram_1x1",
    label: "Video Instagram Feed (1:1)",
    platform: "Instagram",
  },
};

export function buildPackageRootName(projectName: string): string {
  const safe = sanitizeZipPathSegment(
    projectName
      .trim()
      .replace(/[^a-zA-Z0-9\s_-]/g, "")
      .trim() || "TY_Visualizer",
    "TY_Visualizer",
  )
    .toUpperCase()
    .slice(0, 48);
  return `CONTENT_PACKAGE_${safe}`;
}

export function inferAudioExtension(file: { name?: string; type?: string }): string {
  const name = file.name ?? "";
  const dotIdx = name.lastIndexOf(".");
  if (dotIdx > 0 && dotIdx < name.length - 1) {
    const ext = name.slice(dotIdx + 1).toLowerCase().replace(/[^a-z0-9]/g, "");
    if (["mp3", "wav", "m4a", "ogg", "flac", "aac", "webm"].includes(ext)) {
      return ext;
    }
  }
  const type = (file.type ?? "").toLowerCase();
  if (type.includes("wav")) return "wav";
  if (type.includes("mp4") || type.includes("m4a") || type.includes("aac")) return "m4a";
  if (type.includes("ogg")) return "ogg";
  if (type.includes("flac")) return "flac";
  if (type.includes("webm")) return "webm";
  return "mp3";
}

function stableHash(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * Computes a deterministic fingerprint of project content & render settings
 * (excluding `aspectRatio`) so already-rendered 16:9 / 9:16 / 1:1 videos are reused
 * safely without re-rendering unless the project actually changed.
 */
export function computeProjectRenderSignature(params: {
  state: StudioState;
  rawLyricsText: string;
  audioName: string;
  audioSizeBytes: number;
  audioLastModified?: number;
  bgImageName?: string;
  bgVideoName?: string;
  logoName?: string;
  resolution: ExportResolution;
  fps: ExportFps;
}): string {
  const { aspectRatio: _ignoreRatio, ...stateWithoutRatio } = params.state;
  const serialized = JSON.stringify({
    s: stateWithoutRatio,
    l: params.rawLyricsText,
    a: [params.audioName, params.audioSizeBytes, params.audioLastModified ?? 0],
    m: [params.bgImageName ?? "", params.bgVideoName ?? "", params.logoName ?? ""],
    r: [params.resolution, params.fps],
  });
  return `sig-${serialized.length.toString(36)}-${stableHash(serialized)}`;
}

export function evaluateVideoAvailability(
  ratio: AspectRatio,
  artifact: RenderedVideoArtifact | null | undefined,
  currentSignature: string,
): PackageVideoAvailability {
  const spec = VIDEO_PACKAGE_SPECS[ratio];
  const ext = artifact?.extension ?? "mp4";
  const entryName = `${spec.baseName}.${ext}`;
  if (!artifact || !artifact.blob || artifact.blob.size <= 0) {
    return {
      ratio,
      status: "missing",
      artifact: null,
      entryName,
      label: spec.label,
    };
  }
  const status: PackageVideoStatus =
    artifact.signature === currentSignature ? "ready" : "stale";
  return {
    ratio,
    status,
    artifact,
    entryName,
    label: spec.label,
  };
}

export function formatSrtTimestamp(rawSec: number): string {
  const clamped = Math.max(0, Number.isFinite(rawSec) ? rawSec : 0);
  const totalMs = Math.round(clamped * 1000);
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const sec = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const min = totalMin % 60;
  const hrs = Math.floor(totalMin / 60);
  return (
    `${String(hrs).padStart(2, "0")}:` +
    `${String(min).padStart(2, "0")}:` +
    `${String(sec).padStart(2, "0")},` +
    `${String(ms).padStart(3, "0")}`
  );
}

export function lyricsToPlainText(lyrics: LyricLine[], rawLyricsText: string): string {
  if (lyrics.length > 0) {
    const lines = lyrics
      .map((l) => l.text.trim())
      .filter((t) => t.length > 0);
    if (lines.length > 0) return lines.join("\n");
  }
  return stripToPlainText(rawLyricsText).trim();
}

export function lyricsToSrt(lyrics: LyricLine[], fallbackDurationSec = 0): string {
  const valid = lyrics
    .filter((l) => l.text.trim().length > 0)
    .slice()
    .sort((a, b) => a.time - b.time);
  if (valid.length === 0) return "";

  const blocks: string[] = [];
  for (let i = 0; i < valid.length; i += 1) {
    const current = valid[i];
    const startSec = Math.max(0, Number.isFinite(current.time) ? current.time : 0);
    const next = valid[i + 1];
    let endSec = next ? next.time : startSec + 4;
    if (!next && fallbackDurationSec > startSec + 0.5) {
      endSec = Math.min(fallbackDurationSec, startSec + 5);
    }
    if (endSec <= startSec + 0.2) {
      endSec = startSec + 2;
    }
    blocks.push(
      `${i + 1}\n${formatSrtTimestamp(startSec)} --> ${formatSrtTimestamp(endSec)}\n${current.text.trim()}`,
    );
  }
  return `${blocks.join("\n\n")}\n`;
}

function makeHashtagToken(raw: string): string {
  const cleaned = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "");
  return cleaned.length >= 2 ? `#${cleaned}` : "";
}

export interface PromotionTextsBundle {
  youtubeDescription: string;
  instagramCaption: string;
  facebookCaption: string;
  tiktokCaption: string;
  hashtags: string;
}

export function generatePromotionTexts(params: {
  songTitle: string;
  artistName: string;
  durationSec: number;
  hasLyrics: boolean;
  lyricPreviewLines?: string[];
  socialInstagram?: string;
  socialTiktok?: string;
  socialFacebook?: string;
  socialYoutube?: string;
}): PromotionTextsBundle {
  const title = params.songTitle.trim() || "Video Musik Terbaru";
  const artist = params.artistName.trim() || "TY MUSIC STUDIO";
  const durLabel = params.durationSec > 0 ? formatTime(params.durationSec) : "Full Audio";
  const snippet =
    params.lyricPreviewLines && params.lyricPreviewLines.length > 0
      ? params.lyricPreviewLines
          .slice(0, 2)
          .map((s) => `"${s.trim()}"`)
          .join("\n")
      : "";

  const tagSet = new Set<string>();
  const addTag = (t: string) => {
    const clean = t.startsWith("#") ? t : `#${t}`;
    if (clean.length > 2) tagSet.add(clean);
  };
  const titleTag = makeHashtagToken(title);
  const artistTag = makeHashtagToken(artist);
  if (titleTag) addTag(titleTag);
  if (artistTag) addTag(artistTag);
  for (const t of [
    "MusikIndonesia",
    "LirikLagu",
    "AudioVisualizer",
    "OfficialAudio",
    "VideoLirik",
    "RilisBaru",
    "TYMusicStudio",
    "MusikTerbaru",
    "LaguGalau",
    "MusikSantai",
  ]) {
    addTag(t);
  }
  const hashtagsArr = Array.from(tagSet);
  const hashtagsText = `${hashtagsArr.join(" ")}\n`;

  const socialLines: string[] = [];
  if (params.socialInstagram?.trim()) socialLines.push(`Instagram : ${params.socialInstagram.trim()}`);
  if (params.socialTiktok?.trim()) socialLines.push(`TikTok    : ${params.socialTiktok.trim()}`);
  if (params.socialFacebook?.trim()) socialLines.push(`Facebook  : ${params.socialFacebook.trim()}`);
  if (params.socialYoutube?.trim()) socialLines.push(`YouTube   : ${params.socialYoutube.trim()}`);
  const socialBlock = socialLines.length > 0 ? `\nIkuti Kami:\n${socialLines.join("\n")}\n` : "";

  const youtubeDescription = [
    `${title} — ${artist}${params.hasLyrics ? " (Official Lyric Video)" : " (Official Visualizer)"}`,
    "",
    `Nikmati lagu "${title}" dari ${artist} (${durLabel}).${params.hasLyrics ? " Lengkap dengan lirik karaoke tersinkronisasi." : ""}`,
    snippet ? `\n${snippet}` : "",
    socialBlock,
    "Jangan lupa Like, Komentar, Bagikan, dan Subscribe agar tidak ketinggalan karya terbaru!",
    "",
    hashtagsArr.slice(0, 8).join(" "),
    "",
  ]
    .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
    .join("\n");

  const instagramCaption = [
    `✨ ${title} — ${artist}`,
    snippet ? `\n${snippet}` : "",
    "",
    `Dengarkan selengkapnya sekarang${params.hasLyrics ? " lengkap dengan lirik" : ""}. Simpan & bagikan ke Story jika lagu ini mewakili perasaanmu!`,
    "",
    hashtagsArr.slice(0, 10).join(" "),
    "",
  ]
    .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
    .join("\n");

  const facebookCaption = [
    `🎵 Rilis Terbaru: ${title} — ${artist}`,
    "",
    snippet ? `${snippet}\n` : "",
    `Durasi: ${durLabel}${params.hasLyrics ? " · Dilengkapi lirik penuh" : ""}`,
    "Tulis di komentar bagian mana yang paling kamu suka, dan bagikan ke teman-temanmu!",
    "",
    hashtagsArr.slice(0, 6).join(" "),
    "",
  ].join("\n");

  const tiktokCaption = [
    `${title} — ${artist} 🎶`,
    snippet ? snippet.replace(/\n/g, " / ") : "Dengerin sampai habis, rasain vibes-nya ✨",
    hashtagsArr.slice(0, 6).join(" "),
    "",
  ].join("\n");

  return {
    youtubeDescription,
    instagramCaption,
    facebookCaption,
    tiktokCaption,
    hashtags: hashtagsText,
  };
}

export function buildProjectMetadataJson(params: {
  projectName: string;
  packageRootName: string;
  exportedAtIso: string;
  state: StudioState;
  durationSec: number;
  resolution: ExportResolution;
  fps: ExportFps;
  audioName: string | null;
  audioSizeBytes: number;
  lyricLineCount: number;
  includedFiles: Array<{ path: string; sizeBytes: number }>;
  videoFormatsIncluded: AspectRatio[];
  skippedComponents: string[];
}): string {
  const payload = {
    packageName: params.packageRootName,
    projectName: params.projectName,
    songTitle: params.state.songTitle || params.projectName,
    artistName: params.state.artistName || "TY MUSIC STUDIO",
    durationSec: Number(Math.max(0, params.durationSec).toFixed(2)),
    durationFormatted: formatTime(Math.max(0, params.durationSec)),
    exportedAt: params.exportedAtIso,
    generator: "TY Visualizer Studio — Content Package Export",
    videoSettings: {
      resolution: params.resolution,
      fps: params.fps,
      formatsIncluded: params.videoFormatsIncluded,
    },
    audio: {
      fileName: params.audioName,
      sizeBytes: params.audioSizeBytes,
    },
    lyrics: {
      hasLyrics: params.lyricLineCount > 0,
      lineCount: params.lyricLineCount,
    },
    visuals: {
      visualizerMode: params.state.visualizerMode,
      bgPreset: params.state.bgPreset,
      themeMode: params.state.themeMode,
      themeAccent: params.state.themeAccent,
      lyricAnimation: params.state.lyricAnimation,
      reverbRoom: params.state.reverbRoom,
    },
    branding: {
      watermarkText: params.state.watermark,
      instagram: params.state.socialInstagram || null,
      tiktok: params.state.socialTiktok || null,
      facebook: params.state.socialFacebook || null,
      youtube: params.state.socialYoutube || null,
    },
    includedFiles: params.includedFiles,
    skippedComponents: params.skippedComponents,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function estimateBytesFromText(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}
