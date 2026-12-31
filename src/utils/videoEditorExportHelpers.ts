import type {
  EditorAspectRatio,
  EditorExportFormat,
  EditorExportQuality,
  EditorExportResolution,
  EditorExportSettings,
  EditorFormatComposition,
  VideoEditorProject,
} from "../types/videoEditor.ts";

export function createDefaultExportSettings(fps = 30): EditorExportSettings {
  const validFps = ([24, 25, 30, 50, 60] as const).includes(fps as 24 | 25 | 30 | 50 | 60)
    ? (fps as 24 | 25 | 30 | 50 | 60)
    : 30;
  return {
    format: "mp4",
    videoCodec: "h264",
    resolution: "1080p",
    fps: validFps,
    bitrateMbps: 10,
    quality: "high",
    audioCodec: "aac",
    audioBitrateKbps: 192,
    audioSampleRate: 48000,
    rangeMode: "full",
    rangeStartSec: 0,
    rangeEndSec: 0,
  };
}

export type EditorPackageAspectRatio = "16:9" | "9:16" | "1:1" | "4:5" | "21:9";

export const PACKAGE_ASPECT_RATIOS: EditorPackageAspectRatio[] = [
  "16:9",
  "9:16",
  "1:1",
  "4:5",
  "21:9",
];

export const PACKAGE_ASPECT_LABELS: Record<EditorPackageAspectRatio, string> = {
  "16:9": "Landscape",
  "9:16": "Vertical",
  "1:1": "Square",
  "4:5": "Feed Portrait",
  "21:9": "Ultrawide",
};

export function createDefaultFormatCompositions(): Record<
  EditorPackageAspectRatio,
  EditorFormatComposition
> {
  return {
    "16:9": { aspectRatio: "16:9", fitMode: "fit", zoom: 1, offsetX: 0, offsetY: 0 },
    "9:16": { aspectRatio: "9:16", fitMode: "fill", zoom: 1, offsetX: 0, offsetY: 0 },
    "1:1": { aspectRatio: "1:1", fitMode: "fill", zoom: 1, offsetX: 0, offsetY: 0 },
    "4:5": { aspectRatio: "4:5", fitMode: "fill", zoom: 1, offsetX: 0, offsetY: 0 },
    "21:9": { aspectRatio: "21:9", fitMode: "fill", zoom: 1, offsetX: 0, offsetY: 0 },
  };
}

/**
 * Computes exact even-pixel render dimensions for any resolution preset and aspect ratio.
 */
export function resolveExportDimensions(
  aspectRatio: EditorAspectRatio,
  resolution: EditorExportResolution,
  customWidth = 1920,
  customHeight = 1080,
): { width: number; height: number } {
  const shortSideByRes: Record<EditorExportResolution, number> = {
    "480p": 480,
    "720p": 720,
    "1080p": 1080,
    "2k": 1440,
    "1440p": 1440,
    "4k": 2160,
  };
  const s = shortSideByRes[resolution] ?? 1080;
  const roundEven = (n: number) => Math.max(2, Math.round(n / 2) * 2);

  if (aspectRatio === "9:16") {
    return { width: roundEven(s), height: roundEven((s * 16) / 9) };
  }
  if (aspectRatio === "4:5") {
    return { width: roundEven(s), height: roundEven((s * 5) / 4) };
  }
  if (aspectRatio === "1:1") {
    return { width: roundEven(s), height: roundEven(s) };
  }
  if (aspectRatio === "21:9") {
    return { width: roundEven((s * 21) / 9), height: roundEven(s) };
  }
  if (aspectRatio === "custom") {
    const safeAsp = Math.max(0.25, Math.min(4, customWidth / Math.max(1, customHeight)));
    if (safeAsp >= 1) {
      return { width: roundEven(s * safeAsp), height: roundEven(s) };
    }
    return { width: roundEven(s), height: roundEven(s / safeAsp) };
  }
  return { width: roundEven((s * 16) / 9), height: roundEven(s) };
}

export function recommendBitrateMbps(
  resolution: EditorExportResolution,
  fps: number,
  quality: EditorExportQuality,
): number {
  const base: Record<EditorExportResolution, number> = {
    "480p": 2.5,
    "720p": 5,
    "1080p": 10,
    "2k": 18,
    "1440p": 18,
    "4k": 32,
  };
  const qMul: Record<EditorExportQuality, number> = {
    draft: 0.55,
    standard: 0.85,
    high: 1.0,
    ultra: 1.45,
  };
  const fpsMul = fps >= 50 ? 1.35 : 1;
  return Math.round(base[resolution] * qMul[quality] * fpsMul * 10) / 10;
}

export function resolveExportTimeRange(
  totalDurationSec: number,
  settings: Pick<EditorExportSettings, "rangeMode" | "rangeStartSec" | "rangeEndSec">,
): { startSec: number; endSec: number; durationSec: number } {
  const safeTotal = Math.max(0.5, totalDurationSec);
  if (settings.rangeMode === "selected") {
    const startSec = Math.max(0, Math.min(safeTotal - 0.1, settings.rangeStartSec || 0));
    const rawEnd = settings.rangeEndSec > startSec ? settings.rangeEndSec : safeTotal;
    const endSec = Math.max(startSec + 0.1, Math.min(safeTotal, rawEnd));
    return { startSec, endSec, durationSec: endSec - startSec };
  }
  return { startSec: 0, endSec: safeTotal, durationSec: safeTotal };
}

export function estimateExportEtaSec(
  renderedFrames: number,
  totalFrames: number,
  elapsedSec: number,
): number {
  if (renderedFrames <= 0 || totalFrames <= renderedFrames || elapsedSec <= 0) return 0;
  const fpsRate = renderedFrames / elapsedSec;
  return Math.max(0, Math.round((totalFrames - renderedFrames) / Math.max(0.1, fpsRate)));
}

export function buildExportFileName(
  projectName: string,
  aspectRatio: EditorAspectRatio,
  format: EditorExportFormat,
  resolution: EditorExportResolution,
): string {
  const clean = projectName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "video-editor-project";
  const ar = aspectRatio.replace(":", "x");
  const ext = format === "audio" ? "wav" : format;
  return `${clean}-${ar}-${resolution}.${ext}`;
}

/**
 * Projects a VideoEditorProject into an independent aspect-ratio composition
 * WITHOUT mutating the source project (for 3-format Content Package Export).
 */
export function projectForFormatComposition(
  project: VideoEditorProject,
  comp: EditorFormatComposition,
  resolution: EditorExportResolution,
): VideoEditorProject {
  const targetSize = resolveExportDimensions(comp.aspectRatio, resolution);
  const srcW = Math.max(1, project.canvasWidth);
  const srcH = Math.max(1, project.canvasHeight);
  const zoom = Math.max(0.5, Math.min(2.5, comp.zoom || 1));

  return {
    ...project,
    aspectRatio: comp.aspectRatio,
    canvasWidth: targetSize.width,
    canvasHeight: targetSize.height,
    canvasDisplay: {
      borderWidth: project.canvasDisplay?.borderWidth ?? 0,
      borderColor: project.canvasDisplay?.borderColor ?? "#38bdf8",
      shadowEnabled: project.canvasDisplay?.shadowEnabled ?? false,
      shadowBlur: project.canvasDisplay?.shadowBlur ?? 32,
      shadowColor: project.canvasDisplay?.shadowColor ?? "#000000",
      safeArea: false,
      centerGuides: false,
      gridGuides: false,
      fitMode: comp.fitMode,
    },
    clips: project.clips.map((clip) => {
      if (clip.kind === "audio") return clip;
      const sx = clip.transform.scaleX * zoom;
      const sy = clip.transform.scaleY * zoom;
      const minSrc = Math.max(1, Math.min(srcW, srcH));
      const minDst = Math.max(1, Math.min(targetSize.width, targetSize.height));
      const fontRatio = minDst / minSrc;
      const nextTextStyle = clip.textStyle
        ? {
            ...clip.textStyle,
            fontSize: Math.max(18, Math.min(220, Math.round(clip.textStyle.fontSize * fontRatio))),
          }
        : undefined;
      return {
        ...clip,
        ...(nextTextStyle ? { textStyle: nextTextStyle } : {}),
        transform: {
          ...clip.transform,
          fitMode: clip.kind === "text" ? "custom" : comp.fitMode === "fill" ? "cover" : "contain",
          scaleX: sx,
          scaleY: sy,
          positionX:
            Math.round((clip.transform.positionX / srcW) * targetSize.width) +
            Math.round(comp.offsetX * targetSize.width),
          positionY:
            Math.round((clip.transform.positionY / srcH) * targetSize.height) +
            Math.round(comp.offsetY * targetSize.height),
        },
      };
    }),
  };
}

/**
 * Encodes an interleaved 16-bit PCM WAV Blob (pure byte writer, works in Node & browser).
 */
export function encodePcm16WavBytes(
  channels: Float32Array[],
  sampleRate: number,
): Uint8Array {
  const numChannels = Math.max(1, Math.min(2, channels.length));
  const length = channels[0]?.length ?? 0;
  const dataBytes = length * numChannels * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch]?.[i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Uint8Array(buf);
}
