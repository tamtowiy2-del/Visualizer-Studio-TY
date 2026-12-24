import type { AspectRatio, ExportResolution } from "../types/studio";
import { getExportDimensions } from "./visualizerMath";

export type BatchJobStatus = "pending" | "rendering" | "done" | "error" | "cancelled";

export interface BatchExportItem {
  id: string;
  aspectRatio: AspectRatio;
  label: string;
  width: number;
  height: number;
  status: BatchJobStatus;
  percent: number; // 0..100 for this item
  filename: string;
  downloadUrl?: string;
  sizeBytes?: number;
  durationSec?: number;
  error?: string;
}

const CANONICAL_ORDER: AspectRatio[] = ["16:9", "9:16", "1:1"];

const RATIO_LABELS: Record<AspectRatio, string> = {
  "16:9": "YouTube (16:9)",
  "9:16": "Reels / TikTok (9:16)",
  "1:1": "Feed Persegi (1:1)",
};

export function orderRatiosCanonical(ratios: AspectRatio[]): AspectRatio[] {
  const unique = new Set<AspectRatio>(ratios);
  return CANONICAL_ORDER.filter((r) => unique.has(r));
}

export function getRatioExportLabel(ratio: AspectRatio): string {
  return RATIO_LABELS[ratio] ?? ratio;
}

export function formatBatchFilename(
  songTitle: string,
  ratio: AspectRatio,
  resolution: ExportResolution,
  isTrimmed: boolean,
  ext: "mp4" | "webm" = "mp4",
): string {
  const rawSlug = (songTitle || "visualizer")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const slug = rawSlug || "visualizer";
  const ratioSlug = ratio.replace(":", "x");
  const clipSuffix = isTrimmed ? "-clip" : "";
  return `${slug}-${ratioSlug}-${resolution}${clipSuffix}.${ext}`;
}

export function buildBatchExportItems(
  ratios: AspectRatio[],
  resolution: ExportResolution,
  songTitle: string,
  isTrimmed: boolean,
  ext: "mp4" | "webm" = "mp4",
): BatchExportItem[] {
  const ordered = orderRatiosCanonical(ratios);
  return ordered.map((aspectRatio, idx) => {
    const dims = getExportDimensions(aspectRatio, resolution);
    return {
      id: `batch-${aspectRatio}-${idx}`,
      aspectRatio,
      label: getRatioExportLabel(aspectRatio),
      width: dims.width,
      height: dims.height,
      status: "pending",
      percent: 0,
      filename: formatBatchFilename(songTitle, aspectRatio, resolution, isTrimmed, ext),
    };
  });
}

export function computeOverallBatchPercent(items: BatchExportItem[]): number {
  if (items.length === 0) return 0;
  let total = 0;
  for (const item of items) {
    if (item.status === "done") total += 100;
    else if (item.status === "rendering") total += Math.max(0, Math.min(99, item.percent));
    else if (item.status === "error" || item.status === "cancelled") total += 0;
  }
  return Math.max(0, Math.min(100, Math.round(total / items.length)));
}
