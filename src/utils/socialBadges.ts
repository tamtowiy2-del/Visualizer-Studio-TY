export type SocialPlatformId = "instagram" | "tiktok" | "facebook" | "youtube";

export interface ActiveSocialBadge {
  id: SocialPlatformId;
  label: string;
  rawInput: string;
}

export interface SocialBadgeState {
  showSocialBadges?: boolean;
  socialInstagram?: string;
  socialTiktok?: string;
  socialFacebook?: string;
  socialYoutube?: string;
  socialBadgeLayout?: "stack" | "row";
  socialBadgeSize?: number;
  socialBadgeOffsetX?: number;
  socialBadgeOffsetY?: number;
  logoPlacement?: "center" | "top-left" | "top-right" | "bottom-right";
  logoSize?: number;
}

export function formatSocialHandle(platform: SocialPlatformId, raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return "";

  const withoutProtocol = cleaned
    .replace(/^https?:\/\/(www\.|m\.)?/i, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");

  if (platform === "instagram") {
    const m = withoutProtocol.replace(/^instagram\.com\//i, "").replace(/^@+/, "");
    return m ? `@${m}` : "";
  }
  if (platform === "tiktok") {
    const m = withoutProtocol.replace(/^tiktok\.com\//i, "").replace(/^@+/, "");
    return m ? `@${m}` : "";
  }
  if (platform === "youtube") {
    const m = withoutProtocol
      .replace(/^(youtube\.com|youtu\.be)\//i, "")
      .replace(/^(c|channel|user)\//i, "")
      .replace(/^@+/, "");
    return m ? `@${m}` : "";
  }
  // Facebook
  const fb = withoutProtocol
    .replace(/^(facebook\.com|fb\.com)\//i, "")
    .replace(/^@+/, "");
  return fb || "";
}

export function getActiveSocialBadges(state: SocialBadgeState): ActiveSocialBadge[] {
  if (state.showSocialBadges === false) return [];

  const entries: Array<{ id: SocialPlatformId; raw?: string }> = [
    { id: "instagram", raw: state.socialInstagram },
    { id: "tiktok", raw: state.socialTiktok },
    { id: "facebook", raw: state.socialFacebook },
    { id: "youtube", raw: state.socialYoutube },
  ];

  const active: ActiveSocialBadge[] = [];
  for (const e of entries) {
    if (!e.raw || !e.raw.trim()) continue;
    const label = formatSocialHandle(e.id, e.raw);
    if (label) {
      active.push({ id: e.id, label, rawInput: e.raw.trim() });
    }
  }
  return active;
}

export function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawPlatformIcon(
  ctx: CanvasRenderingContext2D,
  id: SocialPlatformId,
  cx: number,
  cy: number,
  size: number,
) {
  const half = size / 2;
  ctx.save();
  ctx.translate(cx, cy);

  if (id === "instagram") {
    const grad = ctx.createLinearGradient(-half, half, half, -half);
    grad.addColorStop(0, "#feda75");
    grad.addColorStop(0.32, "#fa7e1e");
    grad.addColorStop(0.62, "#d62976");
    grad.addColorStop(0.85, "#962fbf");
    grad.addColorStop(1, "#4f5bd5");
    drawRoundedRectPath(ctx, -half, -half, size, size, size * 0.28);
    ctx.fillStyle = grad;
    ctx.fill();

    // Camera outline
    const pad = size * 0.2;
    drawRoundedRectPath(
      ctx,
      -half + pad,
      -half + pad,
      size - pad * 2,
      size - pad * 2,
      size * 0.18,
    );
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1.2, size * 0.085);
    ctx.stroke();

    // Lens circle
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.155, 0, Math.PI * 2);
    ctx.stroke();

    // Flash dot
    ctx.beginPath();
    ctx.arc(size * 0.2, -size * 0.19, Math.max(0.8, size * 0.045), 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
  } else if (id === "tiktok") {
    drawRoundedRectPath(ctx, -half, -half, size, size, size * 0.26);
    ctx.fillStyle = "#09090b";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.lineWidth = Math.max(0.8, size * 0.04);
    ctx.stroke();

    const drawNote = (ox: number, oy: number, color: string) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = Math.max(1.3, size * 0.11);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      ctx.beginPath();
      ctx.moveTo(size * 0.06, -size * 0.24);
      ctx.lineTo(size * 0.06, size * 0.12);
      ctx.arc(-size * 0.08, size * 0.12, size * 0.14, 0, Math.PI * 1.45);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(size * 0.06, -size * 0.24);
      ctx.quadraticCurveTo(size * 0.16, -size * 0.1, size * 0.26, -size * 0.1);
      ctx.stroke();
      ctx.restore();
    };

    drawNote(-size * 0.04, -size * 0.02, "#25f4ee");
    drawNote(size * 0.04, size * 0.02, "#fe2c55");
    drawNote(0, 0, "#ffffff");
  } else if (id === "facebook") {
    ctx.beginPath();
    ctx.arc(0, 0, half, 0, Math.PI * 2);
    ctx.fillStyle = "#1877f2";
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.font = `900 ${Math.round(size * 0.8)}px "Inter", "Arial", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("f", size * 0.03, size * 0.08);
  } else {
    // YouTube
    const rh = size * 0.72;
    drawRoundedRectPath(ctx, -half, -rh / 2, size, rh, size * 0.2);
    ctx.fillStyle = "#ff0033";
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    const tw = size * 0.2;
    const th = size * 0.18;
    ctx.moveTo(-tw * 0.65, -th);
    ctx.lineTo(tw * 1.05, 0);
    ctx.lineTo(-tw * 0.65, th);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

export function drawSocialBadgesOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: SocialBadgeState,
  opts?: { hasCornerLogo?: boolean; beatEnergy?: number; isLight?: boolean },
): void {
  const badges = getActiveSocialBadges(state);
  if (badges.length === 0) return;

  const baseDim = Math.min(width, height);
  const scaleMul = Math.max(0.65, Math.min(1.65, state.socialBadgeSize ?? 1));
  const layout = state.socialBadgeLayout ?? "stack";

  const basePadX = Math.max(18, baseDim * 0.036);
  let startY = Math.max(18, baseDim * 0.036);

  // Shift automatically below top-left corner logo so elements never overlap
  if (state.logoPlacement === "top-left" && opts?.hasCornerLogo) {
    const logoDim = Math.min(width, height) * 0.12 * (state.logoSize ?? 1);
    startY += logoDim + Math.max(12, baseDim * 0.018);
  }

  const offsetX = ((Number.isFinite(state.socialBadgeOffsetX) ? (state.socialBadgeOffsetX as number) : 0) / 100) * width;
  const offsetY = ((Number.isFinite(state.socialBadgeOffsetY) ? (state.socialBadgeOffsetY as number) : 0) / 100) * height;
  const padX = basePadX + offsetX;
  startY += offsetY;

  const iconSize = Math.max(16, baseDim * 0.031 * scaleMul);
  const fontSize = Math.max(10, Math.round(baseDim * 0.0195 * scaleMul));
  const pillPadX = iconSize * 0.42;
  const pillPadRight = iconSize * 0.56;
  const pillH = iconSize * 1.48;
  const gap = Math.max(6, baseDim * 0.011 * scaleMul);
  const beatGlow = Math.min(1, opts?.beatEnergy ?? 0);

  ctx.save();
  ctx.font = `600 ${fontSize}px "Inter", "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  let x = padX;
  let y = startY;
  const maxRowWidth = Math.max(120, width - basePadX * 2);

  for (const badge of badges) {
    const maxLabelWidth = Math.max(80, maxRowWidth - iconSize - pillPadX - pillPadRight);
    let text = badge.label;
    let textW = ctx.measureText(text).width;
    if (textW > maxLabelWidth) {
      while (text.length > 4 && ctx.measureText(`${text}…`).width > maxLabelWidth) {
        text = text.slice(0, -1);
      }
      text = `${text}…`;
      textW = ctx.measureText(text).width;
    }

    const pillW = pillPadX + iconSize + iconSize * 0.34 + textW + pillPadRight;

    if (layout === "row" && x > padX && x + pillW > padX + maxRowWidth) {
      x = padX;
      y += pillH + gap;
    }

    // Subtle frosted pill adapting cleanly to dark or light video theme
    const isLight = Boolean(opts?.isLight);
    drawRoundedRectPath(ctx, x, y, pillW, pillH, pillH / 2);
    ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.84)" : "rgba(9, 9, 11, 0.72)";
    ctx.fill();
    ctx.strokeStyle = isLight
      ? beatGlow > 0.35
        ? `rgba(15, 23, 42, ${(0.22 + beatGlow * 0.22).toFixed(2)})`
        : "rgba(15, 23, 42, 0.14)"
      : beatGlow > 0.35
        ? `rgba(255, 255, 255, ${(0.2 + beatGlow * 0.25).toFixed(2)})`
        : "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = Math.max(1, baseDim * 0.0018);
    ctx.stroke();

    const iconCx = x + pillPadX + iconSize / 2;
    const centerY = y + pillH / 2;
    drawPlatformIcon(ctx, badge.id, iconCx, centerY, iconSize);

    ctx.fillStyle = isLight ? "rgba(15, 23, 42, 0.94)" : "rgba(250, 250, 250, 0.96)";
    ctx.shadowColor = isLight ? "rgba(255, 255, 255, 0.55)" : "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = 4;
    ctx.fillText(text, x + pillPadX + iconSize + iconSize * 0.34, centerY + 0.5);
    ctx.shadowBlur = 0;

    if (layout === "row") {
      x += pillW + gap;
    } else {
      y += pillH + gap;
    }
  }

  ctx.restore();
}
