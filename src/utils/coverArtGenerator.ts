import { BG_PRESETS, FONT_OPTIONS } from "../constants/presets";
import type { AspectRatio, FontOption, LyricLine, StudioState } from "../types/studio";
import { computeCoverRect, ensureReadableTextColor } from "./visualizerMath";
import {
  drawPlatformIcon,
  drawRoundedRectPath,
  getActiveSocialBadges,
  type ActiveSocialBadge,
} from "./socialBadges";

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

function getFontFamily(font: FontOption): string {
  return FONT_OPTIONS.find((f) => f.id === font)?.canvasFamily ?? '"Playfair Display", Georgia, serif';
}

function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace("#", "").trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((c) => c + c)
          .join("")
      : cleaned;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(217, 119, 6, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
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

function wrapEditorialTitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) {
        lines.push(words.slice(i).join(" "));
        return lines.slice(0, maxLines);
      }
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function fillTextWithTracking(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  trackingPx: number,
): void {
  if (Math.abs(trackingPx) < 0.25) {
    ctx.fillText(text, centerX, y);
    return;
  }
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth = widths.reduce((sum, w) => sum + w, 0) + trackingPx * (chars.length - 1);
  let cursorX = centerX - totalWidth / 2;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = "left";
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cursorX, y);
    cursorX += widths[i] + trackingPx;
  }
  ctx.textAlign = prevAlign;
}

function drawCoverBackground(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  state: StudioState;
  bgImageEl: HTMLImageElement | null;
  bgVideoEl: HTMLVideoElement | null;
  presetBgImages?: Map<string, HTMLImageElement>;
}): void {
  const { ctx, width, height, state, bgImageEl, bgVideoEl, presetBgImages } = params;
  const isLight = state.themeMode === "light";

  let source: CanvasImageSource | null = null;
  let srcW = 0;
  let srcH = 0;

  if (state.bgPreset === "custom_video" && bgVideoEl && bgVideoEl.readyState >= 2 && bgVideoEl.videoWidth > 0) {
    source = bgVideoEl;
    srcW = bgVideoEl.videoWidth;
    srcH = bgVideoEl.videoHeight;
  } else if (state.bgPreset === "custom_image" && bgImageEl && bgImageEl.complete && bgImageEl.naturalWidth > 0) {
    source = bgImageEl;
    srcW = bgImageEl.naturalWidth;
    srcH = bgImageEl.naturalHeight;
  } else if (presetBgImages) {
    const presetImg = presetBgImages.get(state.bgPreset);
    if (presetImg && presetImg.complete && presetImg.naturalWidth > 0) {
      source = presetImg;
      srcW = presetImg.naturalWidth;
      srcH = presetImg.naturalHeight;
    }
  }

  ctx.save();
  if (source && srcW > 0 && srcH > 0) {
    const cover = computeCoverRect(srcW, srcH, width, height);
    const brightness = Math.max(25, Math.min(115, state.bgBrightness));
    const blurPx = Math.max(0, Math.min(10, Math.round(state.bgBlur * 0.6)));
    ctx.filter = `brightness(${brightness}%) blur(${blurPx}px)`;
    ctx.drawImage(source, cover.sx, cover.sy, cover.sw, cover.sh, -24, -24, width + 48, height + 48);
    ctx.filter = "none";
  } else {
    const presetDef = BG_PRESETS.find((p) => p.id === state.bgPreset) ?? BG_PRESETS.find((p) => p.id === "dusk_gradient");
    const stops = presetDef?.gradientStops ?? ["#09090b", "#1e1b2e", "#12101a"];
    const grad = ctx.createLinearGradient(0, 0, width, height);
    if (isLight) {
      grad.addColorStop(0, "#f8fafc");
      grad.addColorStop(0.55, "#e2e8f0");
      grad.addColorStop(1, "#cbd5e1");
    } else {
      grad.addColorStop(0, stops[0]);
      grad.addColorStop(0.55, stops[1]);
      grad.addColorStop(1, stops[2]);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const glowColor = presetDef?.glowColor || state.colorPrimary || "#d97706";
    const glowGrad = ctx.createRadialGradient(
      width * (presetDef?.glowX ?? 0.5),
      height * (presetDef?.glowY ?? 0.48),
      0,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.68,
    );
    glowGrad.addColorStop(0, hexToRgba(glowColor, isLight ? 0.18 : 0.34));
    glowGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();

  // Cinematic contrast scrim so center typography, top-right logo, and bottom socials always pop
  const scrim = ctx.createLinearGradient(0, 0, 0, height);
  if (isLight) {
    scrim.addColorStop(0, "rgba(255,255,255,0.42)");
    scrim.addColorStop(0.32, "rgba(255,255,255,0.18)");
    scrim.addColorStop(0.68, "rgba(255,255,255,0.22)");
    scrim.addColorStop(1, "rgba(241,245,249,0.72)");
  } else {
    scrim.addColorStop(0, "rgba(0,0,0,0.48)");
    scrim.addColorStop(0.34, "rgba(0,0,0,0.28)");
    scrim.addColorStop(0.68, "rgba(0,0,0,0.34)");
    scrim.addColorStop(1, "rgba(0,0,0,0.78)");
  }
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);

  // Subtle accent radial halo directly behind the centered title typography
  const halo = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    0,
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.52,
  );
  halo.addColorStop(0, hexToRgba(state.colorPrimary || "#d97706", isLight ? 0.12 : 0.22));
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  // Crisp subtle editorial border frame inside margin
  const framePad = Math.min(width, height) * 0.036;
  ctx.save();
  ctx.strokeStyle = isLight ? "rgba(15,23,42,0.16)" : "rgba(255,255,255,0.14)";
  ctx.lineWidth = Math.max(1.5, Math.min(width, height) * 0.0018);
  drawRoundedRectPath(ctx, framePad, framePad, width - framePad * 2, height - framePad * 2, Math.min(width, height) * 0.016);
  ctx.stroke();
  ctx.restore();

  // Gentle vignette
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.28,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72,
  );
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, isLight ? "rgba(148,163,184,0.28)" : "rgba(0,0,0,0.62)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}

function drawTopRightLogo(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: StudioState,
  logoImageEl: HTMLImageElement | null,
): void {
  const minDim = Math.min(width, height);
  const pad = minDim * 0.068;
  const logoSize = minDim * (height > width * 1.15 ? 0.13 : width > height * 1.2 ? 0.155 : 0.135);
  const x = width - pad - logoSize;
  const y = pad;
  const cx = x + logoSize / 2;
  const cy = y + logoSize / 2;
  const isLight = state.themeMode === "light";

  ctx.save();
  // Subtle glow behind logo badge
  const glow = ctx.createRadialGradient(cx, cy, logoSize * 0.25, cx, cy, logoSize * 0.85);
  glow.addColorStop(0, hexToRgba(state.logoGlowColor || state.colorPrimary || "#d97706", 0.34));
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, logoSize * 0.85, 0, Math.PI * 2);
  ctx.fill();

  const hasValidLogo = Boolean(logoImageEl && logoImageEl.complete && logoImageEl.naturalWidth > 0);
  if (hasValidLogo && logoImageEl) {
    ctx.save();
    if (state.logoShape === "square") {
      drawRoundedRectPath(ctx, x, y, logoSize, logoSize, logoSize * 0.16);
      ctx.clip();
    } else if (state.logoShape === "circle") {
      ctx.beginPath();
      ctx.arc(cx, cy, logoSize / 2, 0, Math.PI * 2);
      ctx.clip();
    }
    if (state.logoShape === "original") {
      const aspect = logoImageEl.naturalWidth / logoImageEl.naturalHeight;
      const dw = aspect >= 1 ? logoSize : logoSize * aspect;
      const dh = aspect >= 1 ? logoSize / aspect : logoSize;
      ctx.drawImage(logoImageEl, cx - dw / 2, cy - dh / 2, dw, dh);
    } else {
      const rect = computeCoverRect(logoImageEl.naturalWidth, logoImageEl.naturalHeight, logoSize, logoSize);
      ctx.drawImage(logoImageEl, rect.sx, rect.sy, rect.sw, rect.sh, x, y, logoSize, logoSize);
    }
    ctx.restore();

    if (state.logoShape !== "original") {
      ctx.strokeStyle = isLight ? "rgba(15,23,42,0.28)" : "rgba(255,255,255,0.45)";
      ctx.lineWidth = Math.max(2, minDim * 0.0028);
      if (state.logoShape === "square") {
        drawRoundedRectPath(ctx, x, y, logoSize, logoSize, logoSize * 0.16);
      } else {
        ctx.beginPath();
        ctx.arc(cx, cy, logoSize / 2, 0, Math.PI * 2);
      }
      ctx.stroke();
    }
  } else {
    // Clean default TY Music Studio circular monogram badge when image not loaded
    ctx.fillStyle = isLight ? "rgba(255,255,255,0.92)" : "rgba(9,9,11,0.86)";
    ctx.beginPath();
    ctx.arc(cx, cy, logoSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(state.colorPrimary || "#d97706", 0.85);
    ctx.lineWidth = Math.max(2, minDim * 0.003);
    ctx.stroke();

    ctx.fillStyle = isLight ? "#0f172a" : "#fef3c7";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${Math.round(logoSize * 0.38)}px "Cinzel", Georgia, serif`;
    ctx.fillText("TY", cx, cy + logoSize * 0.02);
  }

  // Subtle brand label under top-right logo for clear TY Music Studio identity
  const labelFontPx = Math.max(11, Math.round(minDim * 0.0155));
  ctx.font = `600 ${labelFontPx}px "Plus Jakarta Sans", ui-sans-serif, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = isLight ? "rgba(15,23,42,0.82)" : "rgba(248,250,252,0.82)";
  ctx.shadowColor = isLight ? "rgba(255,255,255,0.6)" : "rgba(0,0,0,0.65)";
  ctx.shadowBlur = 6;
  ctx.fillText("TY MUSIC STUDIO", cx, y + logoSize + minDim * 0.012);
  ctx.shadowBlur = 0;

  ctx.restore();
}

function drawCenterTypography(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: StudioState,
): void {
  const minDim = Math.min(width, height);
  const isPortrait = height > width * 1.15;
  const isLandscape = width > height * 1.2;
  const isLight = state.themeMode === "light";

  const titleText = (state.songTitle || "TANPA JUDUL").trim();
  const artistText = (state.artistName || "TY MUSIC STUDIO").trim().toUpperCase();
  const accent = state.colorPrimary || "#f59e0b";
  const ink = ensureReadableTextColor(state.titleColor || "#f8fafc", isLight, "#0f172a", "#f8fafc");
  const titleFontFamily = getFontFamily(state.titleFont);

  const maxTitleWidth = width * (isLandscape ? 0.72 : 0.76);
  const trackingFactor = Math.min(0.08, Math.max(0, state.titleLetterSpacing * 0.45));
  const measureTracked = (txt: string, px: number) =>
    ctx.measureText(txt).width + Math.max(0, Array.from(txt).length - 1) * (px * trackingFactor);

  let titlePx = Math.round(minDim * (isPortrait ? 0.105 : isLandscape ? 0.125 : 0.095));
  ctx.font = `700 ${titlePx}px ${titleFontFamily}`;
  let lines = wrapEditorialTitle(ctx, titleText, maxTitleWidth * (1 - trackingFactor * 1.4), 3);

  // Shrink slightly if any line including letter-spacing exceeds inner safe box
  while (titlePx > minDim * 0.045) {
    const widest = Math.max(...lines.map((l) => measureTracked(l, titlePx)), 0);
    if (widest <= maxTitleWidth && lines.length <= 3) break;
    titlePx = Math.round(titlePx * 0.91);
    ctx.font = `700 ${titlePx}px ${titleFontFamily}`;
    lines = wrapEditorialTitle(ctx, titleText, maxTitleWidth * (1 - trackingFactor * 1.4), 3);
  }

  const lineHeight = titlePx * 1.15;
  const blockH = lines.length * lineHeight;
  const centerY = height * (isPortrait ? 0.48 : 0.5);

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Eyebrow micro-label above title
  const eyebrowPx = Math.max(12, Math.round(minDim * 0.019));
  ctx.font = `600 ${eyebrowPx}px "Plus Jakarta Sans", ui-sans-serif, sans-serif`;
  ctx.fillStyle = hexToRgba(accent, isLight ? 0.92 : 0.95);
  fillTextWithTracking(
    ctx,
    "OFFICIAL RELEASE",
    width / 2,
    centerY - blockH / 2 - eyebrowPx * 2.1,
    eyebrowPx * 0.34,
  );

  // Centered Title with clean depth shadow
  ctx.font = `700 ${titlePx}px ${titleFontFamily}`;
  const trackingPx = titlePx * trackingFactor;
  lines.forEach((line, idx) => {
    const ly = centerY - blockH / 2 + lineHeight * (idx + 0.5);
    ctx.shadowColor = isLight ? "rgba(255,255,255,0.65)" : "rgba(0,0,0,0.72)";
    ctx.shadowBlur = Math.round(minDim * 0.028);
    ctx.shadowOffsetY = Math.round(minDim * 0.005);
    ctx.fillStyle = ink;
    fillTextWithTracking(ctx, line, width / 2, ly, trackingPx);
  });
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Accent divider rule below title
  const dividerY = centerY + blockH / 2 + minDim * 0.032;
  const dividerW = Math.min(width * 0.24, minDim * 0.19);
  const divGrad = ctx.createLinearGradient(width / 2 - dividerW / 2, dividerY, width / 2 + dividerW / 2, dividerY);
  divGrad.addColorStop(0, "rgba(0,0,0,0)");
  divGrad.addColorStop(0.5, accent);
  divGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.strokeStyle = divGrad;
  ctx.lineWidth = Math.max(2, minDim * 0.0032);
  ctx.beginPath();
  ctx.moveTo(width / 2 - dividerW / 2, dividerY);
  ctx.lineTo(width / 2 + dividerW / 2, dividerY);
  ctx.stroke();

  // Artist Subtitle centered below divider
  const artistPx = Math.max(15, Math.round(minDim * (isLandscape ? 0.034 : 0.029)));
  ctx.font = `500 ${artistPx}px "Plus Jakarta Sans", ui-sans-serif, sans-serif`;
  ctx.fillStyle = isLight ? "rgba(15,23,42,0.88)" : "rgba(248,250,252,0.9)";
  fillTextWithTracking(
    ctx,
    artistText,
    width / 2,
    dividerY + minDim * 0.032 + artistPx * 0.45,
    artistPx * 0.26,
  );

  ctx.restore();
}

function drawBottomSocialBar(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: StudioState,
): void {
  const minDim = Math.min(width, height);
  const isLight = state.themeMode === "light";
  const padX = minDim * 0.068;
  const barY = height - minDim * 0.088;
  const barMaxW = width - padX * 2;

  // Always show configured social accounts horizontally left-to-right (even if corner video badges toggled off)
  const badges: ActiveSocialBadge[] = getActiveSocialBadges({
    ...state,
    showSocialBadges: true,
  });

  ctx.save();

  // Subtle horizontal separator hairline above bottom social row
  ctx.strokeStyle = isLight ? "rgba(15,23,42,0.16)" : "rgba(255,255,255,0.18)";
  ctx.lineWidth = Math.max(1, minDim * 0.0014);
  ctx.beginPath();
  ctx.moveTo(padX, barY - minDim * 0.028);
  ctx.lineTo(width - padX, barY - minDim * 0.028);
  ctx.stroke();

  if (badges.length === 0) {
    // Graceful studio footer when user hasn't typed social handles yet
    const footerPx = Math.max(13, Math.round(minDim * 0.02));
    ctx.font = `500 ${footerPx}px "Plus Jakarta Sans", ui-sans-serif, sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = isLight ? "rgba(15,23,42,0.78)" : "rgba(244,244,245,0.82)";
    ctx.textAlign = "left";
    ctx.fillText(state.watermark?.trim() || "TY MUSIC STUDIO", padX, barY);
    ctx.textAlign = "right";
    ctx.fillText("OFFICIAL AUDIO", width - padX, barY);
    ctx.restore();
    return;
  }

  // Fit all social badges horizontally across left -> right
  let fontPx = Math.max(12, Math.round(minDim * (width > height * 1.2 ? 0.026 : 0.0215)));
  let iconSize = Math.round(fontPx * 1.42);
  let itemGap = Math.max(14, minDim * 0.024);
  let innerGap = Math.round(iconSize * 0.36);

  const measureRow = () => {
    ctx.font = `600 ${fontPx}px "Plus Jakarta Sans", "Inter", system-ui, sans-serif`;
    const widths = badges.map((b) => iconSize + innerGap + ctx.measureText(b.label).width);
    const total = widths.reduce((a, b) => a + b, 0) + itemGap * Math.max(0, badges.length - 1);
    return { widths, total };
  };

  let layout = measureRow();
  while (layout.total > barMaxW && fontPx > 10) {
    fontPx = Math.max(10, fontPx - 1);
    iconSize = Math.round(fontPx * 1.38);
    itemGap = Math.max(8, itemGap * 0.88);
    innerGap = Math.max(4, Math.round(iconSize * 0.32));
    layout = measureRow();
  }

  // Distribute cleanly from left edge to right edge (single item anchored left)
  const useJustifiedSpacing = badges.length > 1 && layout.total < barMaxW;
  const computedGap = useJustifiedSpacing
    ? itemGap + (barMaxW - layout.total) / (badges.length - 1)
    : itemGap;
  const clampedGap = Math.min(computedGap, barMaxW * 0.14);
  const finalTotalW =
    layout.widths.reduce((a, b) => a + b, 0) + clampedGap * Math.max(0, badges.length - 1);

  let cursorX = badges.length === 1 ? padX : padX + Math.max(0, (barMaxW - finalTotalW) / 2);

  // If 2+ items fit cleanly with room to breathe, anchor strictly left-to-right across the width
  if (badges.length >= 2) {
    cursorX = padX;
    const stepExtra = Math.max(0, (barMaxW - layout.widths.reduce((a, b) => a + b, 0)) / (badges.length - 1));
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    badges.forEach((badge, idx) => {
      const iconCx = cursorX + iconSize / 2;
      drawPlatformIcon(ctx, badge.id, iconCx, barY, iconSize);
      ctx.fillStyle = isLight ? "rgba(15,23,42,0.92)" : "rgba(250,250,250,0.94)";
      ctx.shadowColor = isLight ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.65)";
      ctx.shadowBlur = 5;
      ctx.fillText(badge.label, cursorX + iconSize + innerGap, barY + 0.5);
      ctx.shadowBlur = 0;
      cursorX += layout.widths[idx] + stepExtra;
    });
  } else {
    const badge = badges[0];
    drawPlatformIcon(ctx, badge.id, cursorX + iconSize / 2, barY, iconSize);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isLight ? "rgba(15,23,42,0.92)" : "rgba(250,250,250,0.94)";
    ctx.fillText(badge.label, cursorX + iconSize + innerGap, barY + 0.5);
  }

  ctx.restore();
}

/**
 * Generates dedicated editorial Cover Art & Thumbnail JPEG assets (NO visualizer bars/rings):
 * - Top-right: TY Music Studio logo & identity
 * - Center: Bold wrapped Song Title typography & Artist name
 * - Bottom (left -> right): Social media accounts with crisp vector platform icons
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

  const outputs: CoverArtOutput[] = [];

  for (const spec of COVER_ART_SPECS) {
    if (!params.selectedKeys.includes(spec.key)) continue;

    const canvas = document.createElement("canvas");
    canvas.width = spec.width;
    canvas.height = spec.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    drawCoverBackground({
      ctx,
      width: spec.width,
      height: spec.height,
      state: params.state,
      bgImageEl: params.bgImageEl,
      bgVideoEl: params.bgVideoEl,
      presetBgImages: params.presetBgImages,
    });

    drawTopRightLogo(ctx, spec.width, spec.height, params.state, params.logoImageEl);
    drawCenterTypography(ctx, spec.width, spec.height, params.state);
    drawBottomSocialBar(ctx, spec.width, spec.height, params.state);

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
