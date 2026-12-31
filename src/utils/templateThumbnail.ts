import type { TemplateEngineConfig } from "../types/templateEngine";

export interface ThumbnailCropOptions {
  zoom: number; // 1.0..2.5
  offsetX: number; // -0.5..0.5
  offsetY: number; // -0.5..0.5
}

const DEFAULT_THUMB_W = 640;
const DEFAULT_THUMB_H = 360;

/**
 * Draws any image or canvas source into a compact cropped JPEG data URL.
 * Pure non-AI browser canvas operation.
 */
function drawCroppedToDataUrl(
  source: HTMLCanvasElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  crop: ThumbnailCropOptions = { zoom: 1, offsetX: 0, offsetY: 0 },
  outW = DEFAULT_THUMB_W,
  outH = DEFAULT_THUMB_H,
): string {
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.fillStyle = "#09090b";
  ctx.fillRect(0, 0, outW, outH);

  const zoom = Math.max(1, Math.min(2.5, crop.zoom || 1));
  const targetRatio = outW / outH;
  const sourceRatio = Math.max(0.01, srcW / Math.max(1, srcH));

  let baseW = srcW;
  let baseH = srcH;
  if (sourceRatio > targetRatio) {
    baseW = srcH * targetRatio;
  } else {
    baseH = srcW / targetRatio;
  }

  const cropW = baseW / zoom;
  const cropH = baseH / zoom;
  const maxShiftX = (srcW - cropW) / 2;
  const maxShiftY = (srcH - cropH) / 2;
  const sx = Math.max(0, Math.min(srcW - cropW, (srcW - cropW) / 2 + crop.offsetX * maxShiftX * 2));
  const sy = Math.max(0, Math.min(srcH - cropH, (srcH - cropH) / 2 + crop.offsetY * maxShiftY * 2));

  ctx.drawImage(source, sx, sy, cropW, cropH, 0, 0, outW, outH);
  return canvas.toDataURL("image/jpeg", 0.78);
}

/** Captures the active Video Editor preview canvas as a cropped JPEG thumbnail. */
export function captureCanvasThumbnail(
  sourceCanvas: HTMLCanvasElement | null,
  crop: ThumbnailCropOptions = { zoom: 1, offsetX: 0, offsetY: 0 },
): string {
  if (!sourceCanvas || sourceCanvas.width === 0 || sourceCanvas.height === 0) return "";
  try {
    return drawCroppedToDataUrl(sourceCanvas, sourceCanvas.width, sourceCanvas.height, crop);
  } catch {
    return "";
  }
}

/** Imports an image file from disk and returns a cropped JPEG thumbnail data URL. */
export async function importAndCropThumbnailFile(
  file: File,
  crop: ThumbnailCropOptions = { zoom: 1, offsetX: 0, offsetY: 0 },
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("File thumbnail harus berupa gambar (JPG, PNG, atau WebP).");
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gambar thumbnail gagal dibaca."));
      el.src = url;
    });
    return drawCroppedToDataUrl(img, img.naturalWidth, img.naturalHeight, crop);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const proceduralThumbCache = new Map<string, string>();
const MAX_THUMB_CACHE_ENTRIES = 60;

/**
 * Generates a deterministic non-AI thumbnail directly from a TemplateEngineConfig's
 * background gradient, headline typography, and accent colors.
 */
export function renderProceduralTemplateThumbnail(
  config: TemplateEngineConfig,
  crop: ThumbnailCropOptions = { zoom: 1, offsetX: 0, offsetY: 0 },
): string {
  if (typeof document === "undefined") return "";
  const firstTextMeta = config.clips.find((c) => c.kind === "text");
  const cacheKey = [
    config.id,
    config.name,
    config.category,
    config.defaultAspectRatio,
    config.defaultDurationSec,
    config.canvasBg?.gradientColorA ?? config.canvasBg?.color ?? "",
    config.canvasBg?.gradientColorB ?? "",
    firstTextMeta?.textStyle?.content ?? "",
    firstTextMeta?.textStyle?.color ?? "",
    crop.zoom.toFixed(2),
    crop.offsetX.toFixed(2),
    crop.offsetY.toFixed(2),
  ].join("|");
  const cached = proceduralThumbCache.get(cacheKey);
  if (cached) return cached;

  const w = DEFAULT_THUMB_W;
  const h = DEFAULT_THUMB_H;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const colorA = config.canvasBg?.gradientColorA ?? config.canvasBg?.color ?? "#09090b";
  const colorB = config.canvasBg?.gradientColorB ?? "#1e293b";
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, colorA);
  grad.addColorStop(1, colorB);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle decorative grid & accent glow
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const firstText = config.clips.find((c) => c.kind === "text");
  const titleText = (firstText?.textStyle?.content ?? config.name).replace(/\n/g, " ").slice(0, 32);
  const accent = firstText?.colorTag ?? "#f59e0b";

  // Accent bar
  ctx.fillStyle = accent;
  ctx.fillRect(w * 0.12, h * 0.34, 48, 5);

  // Headline
  ctx.fillStyle = firstText?.textStyle?.color ?? "#ffffff";
  ctx.font = "800 32px Inter, system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(titleText, w * 0.12, h * 0.48, w * 0.76);

  // Category & metadata footer
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = "600 14px Inter, system-ui, sans-serif";
  ctx.fillText(
    `${config.category}  •  ${config.defaultAspectRatio}  •  ${config.defaultDurationSec}d`,
    w * 0.12,
    h * 0.63,
  );

  const dataUrl = drawCroppedToDataUrl(canvas, w, h, crop, w, h);
  if (dataUrl) {
    if (proceduralThumbCache.size >= MAX_THUMB_CACHE_ENTRIES) {
      const oldestKey = proceduralThumbCache.keys().next().value;
      if (oldestKey) proceduralThumbCache.delete(oldestKey);
    }
    proceduralThumbCache.set(cacheKey, dataUrl);
  }
  return dataUrl;
}

/**
 * Records a short live preview WebM blob directly from the app's preview canvas
 * via MediaRecorder (non-AI, pure render engine output).
 */
export async function recordCanvasPreviewSnippet(
  canvas: HTMLCanvasElement,
  durationSec = 4,
): Promise<{ blob: Blob; url: string; mimeType: string } | null> {
  if (
    typeof MediaRecorder === "undefined" ||
    typeof canvas.captureStream !== "function"
  ) {
    return null;
  }
  const preferredMime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : MediaRecorder.isTypeSupported("video/webm")
      ? "video/webm"
      : "";
  if (!preferredMime) return null;

  const clampedMs = Math.max(1500, Math.min(10000, Math.round(durationSec * 1000)));
  const stream = canvas.captureStream(24);
  const recorder = new MediaRecorder(stream, {
    mimeType: preferredMime,
    videoBitsPerSecond: 1_200_000,
  });
  const chunks: BlobPart[] = [];

  return await new Promise((resolve) => {
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onerror = () => resolve(null);
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      if (chunks.length === 0) {
        resolve(null);
        return;
      }
      const blob = new Blob(chunks, { type: "video/webm" });
      resolve({ blob, url: URL.createObjectURL(blob), mimeType: "video/webm" });
    };
    recorder.start();
    window.setTimeout(() => {
      if (recorder.state !== "inactive") recorder.stop();
    }, clampedMs);
  });
}
