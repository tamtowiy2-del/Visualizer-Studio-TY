import { VisualizerRenderer } from "../canvas/renderVisualizer";
import type { AspectRatio, LyricLine, StudioState } from "../types/studio";

export interface CoverArtOutput {
  key: "coverArt" | "youtubeThumbnail" | "socialMediaCover";
  filename: string;
  width: number;
  height: number;
  aspectRatio: AspectRatio;
  blob: Blob;
}

export const COVER_ART_SPECS: Array<{
  key: CoverArtOutput["key"];
  filename: string;
  label: string;
  width: number;
  height: number;
  aspectRatio: AspectRatio;
  estimatedBytes: number;
}> = [
  {
    key: "coverArt",
    filename: "Cover_Art.jpg",
    label: "Cover Art (1:1 Album)",
    width: 1400,
    height: 1400,
    aspectRatio: "1:1",
    estimatedBytes: 280 * 1024,
  },
  {
    key: "youtubeThumbnail",
    filename: "YouTube_Thumbnail.jpg",
    label: "YouTube Thumbnail (16:9)",
    width: 1280,
    height: 720,
    aspectRatio: "16:9",
    estimatedBytes: 210 * 1024,
  },
  {
    key: "socialMediaCover",
    filename: "Social_Media_Cover.jpg",
    label: "Social Media Cover (9:16)",
    width: 1080,
    height: 1920,
    aspectRatio: "9:16",
    estimatedBytes: 340 * 1024,
  },
];

function createSyntheticPreviewSpectrum(count: number): Uint8Array {
  const arr = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    const t = i / Math.max(1, count - 1);
    const wave =
      Math.exp(-t * 2.2) * 0.65 +
      0.22 * Math.sin(t * Math.PI * 5 + 0.6) +
      0.15 * Math.cos(t * Math.PI * 9);
    arr[i] = Math.max(18, Math.min(240, Math.round(wave * 225)));
  }
  return arr;
}

function createSyntheticTimeDomain(count: number): Uint8Array {
  const arr = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    const t = i / Math.max(1, count - 1);
    arr[i] = Math.round(128 + Math.sin(t * Math.PI * 6) * 26);
  }
  return arr;
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0) resolve(blob);
        else reject(new Error("Gagal menghasilkan gambar JPEG."));
      },
      "image/jpeg",
      quality,
    );
  });
}

/**
 * Generates selected high-resolution JPEG cover/thumbnail assets directly from the
 * active project state using an isolated offscreen renderer (never touches preview canvas).
 */
export async function generateCoverArtBundle(params: {
  state: StudioState;
  lyrics: LyricLine[];
  selectedKeys: Array<CoverArtOutput["key"]>;
  bgImageEl: HTMLImageElement | null;
  bgVideoEl: HTMLVideoElement | null;
  logoImageEl: HTMLImageElement | null;
  presetBgImages?: Map<string, HTMLImageElement>;
}): Promise<CoverArtOutput[]> {
  if (typeof document === "undefined" || params.selectedKeys.length === 0) return [];

  const renderer = new VisualizerRenderer();
  if (params.presetBgImages && params.presetBgImages.size > 0) {
    const targetMap = renderer.getPresetImages();
    for (const [k, img] of params.presetBgImages.entries()) {
      targetMap.set(k, img);
    }
  }

  const freqData = createSyntheticPreviewSpectrum(128);
  const timeData = createSyntheticTimeDomain(256);
  const outputs: CoverArtOutput[] = [];

  for (const spec of COVER_ART_SPECS) {
    if (!params.selectedKeys.includes(spec.key)) continue;

    const canvas = document.createElement("canvas");
    canvas.width = spec.width;
    canvas.height = spec.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    const coverState: StudioState = {
      ...params.state,
      aspectRatio: spec.aspectRatio,
    };

    // Hide live scrolling lyrics on album cover / thumbnail so typography stays crisp and iconic
    const coverLyrics: LyricLine[] = [];

    renderer.render({
      ctx,
      width: spec.width,
      height: spec.height,
      timeSec: 1.5,
      elapsedSec: 1.5,
      isPlaying: true,
      freqData,
      beatFreqData: freqData,
      timeData,
      state: coverState,
      lyrics: coverLyrics,
      bgImageEl: params.bgImageEl,
      bgVideoEl: params.bgVideoEl,
      logoImageEl: params.logoImageEl,
    });

    const blob = await canvasToJpegBlob(canvas, 0.92);
    outputs.push({
      key: spec.key,
      filename: spec.filename,
      width: spec.width,
      height: spec.height,
      aspectRatio: spec.aspectRatio,
      blob,
    });
  }

  return outputs;
}
