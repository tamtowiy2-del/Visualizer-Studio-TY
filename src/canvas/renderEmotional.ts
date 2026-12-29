import { FONT_OPTIONS } from "../constants/presets";
import type { EmotionalMediaRef, EmotionalProjectState, EmotionalScene } from "../types/phase2";
import type { FontOption, LyricLine } from "../types/studio";
import { resolveEmotionalFx } from "../utils/emotionalCatalog";
import {
  buildColorFilterCss,
  computeSceneTimeline,
  computeTextAnimationTransform,
  findActiveSceneAtTime,
  getProjectSubtitleAtTime,
} from "../utils/emotionalEngine";
import { computeCoverRect } from "../utils/visualizerMath";
import {
  computeAnimatedPhotoMotion,
  drawAnimatedPhotoOverlay,
  drawBgColorEffect,
  drawEmotionalParticles,
  drawEmotionalSticker,
  drawEmotionalVideoEffect,
  drawProceduralBackground,
  getEmotionalFilterCss,
} from "./renderEmotionalFx";

export type DrawableMedia = HTMLImageElement | HTMLVideoElement;

function getFontFamily(fontId: FontOption): string {
  return FONT_OPTIONS.find((f) => f.id === fontId)?.canvasFamily ?? '"Playfair Display", Georgia, serif';
}

function isMediaReady(el: DrawableMedia | null | undefined): el is DrawableMedia {
  if (!el) return false;
  if (el instanceof HTMLImageElement) {
    return el.complete && el.naturalWidth > 0 && el.naturalHeight > 0;
  }
  return el.readyState >= 2 && el.videoWidth > 0 && el.videoHeight > 0;
}

function getMediaDimensions(el: DrawableMedia): { w: number; h: number } {
  if (el instanceof HTMLImageElement) {
    return { w: el.naturalWidth, h: el.naturalHeight };
  }
  return { w: el.videoWidth, h: el.videoHeight };
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 8,
): string[] {
  const paragraphs = text.replace(/\r/g, "").split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const clean = para.trim();
    if (!clean) {
      if (lines.length > 0 && lines.length < maxLines) lines.push("");
      continue;
    }
    const words = clean.split(/\s+/);
    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
        if (lines.length >= maxLines) return lines;
      } else {
        current = test;
      }
    }
    if (current) {
      lines.push(current);
      if (lines.length >= maxLines) return lines;
    }
  }
  return lines;
}

function drawFallbackBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentColor: string,
) {
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, "#09090b");
  grad.addColorStop(0.55, "#18181f");
  grad.addColorStop(1, "#09090b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    0,
    width * 0.5,
    height * 0.45,
    Math.max(width, height) * 0.65,
  );
  glow.addColorStop(0, `${accentColor}30`);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

function drawBackgroundMedia(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  ref: EmotionalMediaRef | null | undefined,
  el: DrawableMedia | null | undefined,
  options: {
    filter: string;
    tint: string;
    extraFilterCss?: string;
    extraFilterTint?: string;
    zoomScale: number;
    panX?: number;
    panY?: number;
    accentColor: string;
    timeSec: number;
  },
) {
  const procId =
    ref?.proceduralBgId ??
    (ref?.presetUrl?.startsWith("proc:") ? ref.presetUrl.slice(5) : undefined);

  const isAnimatedPhoto = Boolean(procId && procId.startsWith("photo_anim_"));
  const combinedFilter = [options.filter, options.extraFilterCss].filter(Boolean).join(" ").trim();

  ctx.save();
  if (procId && !isAnimatedPhoto) {
    // Strip heavy full-frame blur on procedural canvas backgrounds to keep mobile rendering smooth
    const safeProcFilter = combinedFilter.replace(/\bblur\([^)]*\)/g, "").trim();
    if (safeProcFilter) ctx.filter = safeProcFilter;
    drawProceduralBackground(ctx, width, height, procId, options.timeSec);
    ctx.filter = "none";
  } else if (isMediaReady(el)) {
    const dims = getMediaDimensions(el);
    const rect = computeCoverRect(dims.w, dims.h, width, height);
    const animMotion = isAnimatedPhoto
      ? computeAnimatedPhotoMotion(procId!, width, height, options.timeSec)
      : null;
    const scale = Math.max(1, options.zoomScale, animMotion ? animMotion.zoom : 1);
    const drawW = width * scale;
    const drawH = height * scale;
    const maxPanX = Math.max(0, (drawW - width) / 2);
    const maxPanY = Math.max(0, (drawH - height) / 2);
    const rawPanX = (options.panX ?? 0) + (animMotion ? animMotion.panX : 0);
    const rawPanY = (options.panY ?? 0) + (animMotion ? animMotion.panY : 0);
    const clampedPanX = Math.max(-maxPanX, Math.min(maxPanX, rawPanX));
    const clampedPanY = Math.max(-maxPanY, Math.min(maxPanY, rawPanY));
    const offsetX = (width - drawW) / 2 + clampedPanX;
    const offsetY = (height - drawH) / 2 + clampedPanY;
    ctx.filter = combinedFilter || "none";
    ctx.drawImage(el, rect.sx, rect.sy, rect.sw, rect.sh, offsetX, offsetY, drawW, drawH);
    ctx.filter = "none";
  } else {
    drawFallbackBackdrop(ctx, width, height, options.accentColor);
  }
  ctx.restore();

  if (options.tint && options.tint !== "transparent") {
    ctx.save();
    ctx.fillStyle = options.tint;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
  if (options.extraFilterTint && options.extraFilterTint !== "transparent") {
    ctx.save();
    ctx.fillStyle = options.extraFilterTint;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
  if (isAnimatedPhoto && procId) {
    drawAnimatedPhotoOverlay(ctx, width, height, procId, options.timeSec);
  }
}

function drawVignetteAndGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  vignette: number,
  filmGrain: number,
  timeSec: number,
) {
  if (vignette > 0.01) {
    ctx.save();
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.22,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72,
    );
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.92, vignette * 0.88).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  if (filmGrain > 0.02) {
    ctx.save();
    const count = Math.min(260, Math.floor(filmGrain * 620));
    const seed = Math.floor(timeSec * 12);
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.11, filmGrain * 0.16).toFixed(3)})`;
    for (let i = 0; i < count; i += 1) {
      const rx = ((Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453) % 1 + 1) % 1;
      const ry = ((Math.sin(i * 93.9898 + seed * 19.133) * 24634.6345) % 1 + 1) % 1;
      const s = 1 + (i % 2);
      ctx.fillRect(rx * width, ry * height, s, s);
    }
    ctx.restore();
  }
}

function drawWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  watermarkText: string,
) {
  const clean = watermarkText.trim();
  if (!clean) return;
  const scaleFactor = Math.min(width, height) / 1080;
  ctx.save();
  ctx.font = `600 ${Math.max(11, Math.round(17 * scaleFactor))}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = "rgba(255,255,255,0.48)";
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(clean.toUpperCase(), width - Math.round(32 * scaleFactor), height - Math.round(28 * scaleFactor));
  ctx.restore();
}

function drawAutoProjectSubtitle(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string,
) {
  const clean = text.trim();
  if (!clean) return;
  const scaleFactor = Math.min(width, height) / 1080;
  const fontSize = Math.max(13, Math.round(25 * scaleFactor));
  ctx.save();
  ctx.font = `500 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = wrapTextLines(ctx, clean, width * 0.84, 2);
  const lh = fontSize * 1.32;
  let y = height * 0.88 - ((lines.length - 1) * lh) / 2;
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.shadowColor = "rgba(0,0,0,0.9)";
  ctx.shadowBlur = Math.round(10 * scaleFactor);
  for (const line of lines) {
    ctx.fillText(line, width / 2, y, width * 0.84);
    y += lh;
  }
  ctx.restore();
}

export interface EmotionalRenderContext {
  width: number;
  height: number;
  timeSec: number;
  project: EmotionalProjectState;
  resolveMediaElement: (ref: EmotionalMediaRef | null | undefined) => DrawableMedia | null;
  projectLyrics?: LyricLine[] | null;
  projectRawLyrics?: string | null;
}

function drawStorySceneLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: EmotionalScene,
  localProgress: number,
  resolveMediaElement: (ref: EmotionalMediaRef | null | undefined) => DrawableMedia | null,
  accentColor: string,
  extraFilterCss: string,
  extraFilterTint: string,
  timeSec: number,
) {
  const el = resolveMediaElement(scene.media);
  const { filter, tint } = buildColorFilterCss(
    scene.colorPreset,
    scene.bgBrightness,
    104,
    100,
    scene.bgBlur,
  );
  drawBackgroundMedia(ctx, width, height, scene.media, el, {
    filter,
    tint,
    extraFilterCss,
    extraFilterTint,
    zoomScale: 1.02 + localProgress * 0.06,
    accentColor,
    timeSec,
  });
}

function drawStorySceneWithTransition(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  trans: EmotionalScene["transition"],
  t: number,
  drawPrev: () => void,
  drawCur: () => void,
) {
  const ease = 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  switch (trans) {
    case "cut":
      drawCur();
      return;
    case "fade":
      drawCur();
      ctx.save();
      ctx.fillStyle = `rgba(0,0,0,${(1 - ease).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
      return;
    case "fade_white":
      drawCur();
      ctx.save();
      ctx.fillStyle = `rgba(255,255,255,${(1 - ease).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
      return;
    case "flash_amber":
      drawCur();
      ctx.save();
      ctx.fillStyle = `rgba(251,191,36,${((1 - ease) * 0.85).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
      return;
    case "crossfade":
      drawPrev();
      ctx.save();
      ctx.globalAlpha = ease;
      drawCur();
      ctx.restore();
      return;
    case "slide_left":
      drawPrev();
      ctx.save();
      ctx.translate((1 - ease) * width, 0);
      drawCur();
      ctx.restore();
      return;
    case "slide_right":
      drawPrev();
      ctx.save();
      ctx.translate(-(1 - ease) * width, 0);
      drawCur();
      ctx.restore();
      return;
    case "slide_up":
      drawPrev();
      ctx.save();
      ctx.translate(0, (1 - ease) * height);
      drawCur();
      ctx.restore();
      return;
    case "slide_down":
      drawPrev();
      ctx.save();
      ctx.translate(0, -(1 - ease) * height);
      drawCur();
      ctx.restore();
      return;
    case "zoom_fade":
      drawPrev();
      ctx.save();
      ctx.globalAlpha = ease;
      ctx.translate(width / 2, height / 2);
      ctx.scale(1.1 - ease * 0.1, 1.1 - ease * 0.1);
      ctx.translate(-width / 2, -height / 2);
      drawCur();
      ctx.restore();
      return;
    case "zoom_out_fade":
      drawPrev();
      ctx.save();
      ctx.globalAlpha = ease;
      ctx.translate(width / 2, height / 2);
      ctx.scale(0.88 + ease * 0.12, 0.88 + ease * 0.12);
      ctx.translate(-width / 2, -height / 2);
      drawCur();
      ctx.restore();
      return;
    case "rotate_zoom":
      drawPrev();
      ctx.save();
      ctx.globalAlpha = ease;
      ctx.translate(width / 2, height / 2);
      ctx.rotate((1 - ease) * 0.08);
      ctx.scale(1.12 - ease * 0.12, 1.12 - ease * 0.12);
      ctx.translate(-width / 2, -height / 2);
      drawCur();
      ctx.restore();
      return;
    case "wipe_left":
      drawPrev();
      ctx.save();
      ctx.beginPath();
      ctx.rect(width * (1 - ease), 0, width * ease, height);
      ctx.clip();
      drawCur();
      ctx.restore();
      return;
    case "wipe_right":
      drawPrev();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width * ease, height);
      ctx.clip();
      drawCur();
      ctx.restore();
      return;
    case "wipe_up":
      drawPrev();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, height * (1 - ease), width, height * ease);
      ctx.clip();
      drawCur();
      ctx.restore();
      return;
    case "wipe_down":
      drawPrev();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, height * ease);
      ctx.clip();
      drawCur();
      ctx.restore();
      return;
    case "circle_open":
      drawPrev();
      ctx.save();
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, ease * Math.hypot(width, height) * 0.55, 0, Math.PI * 2);
      ctx.clip();
      drawCur();
      ctx.restore();
      return;
    case "circle_close":
      drawCur();
      ctx.save();
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, (1 - ease) * Math.hypot(width, height) * 0.55, 0, Math.PI * 2);
      ctx.clip();
      drawPrev();
      ctx.restore();
      return;
    case "split_horizontal":
      drawPrev();
      ctx.save();
      ctx.beginPath();
      const hw = (width * ease) / 2;
      ctx.rect(width / 2 - hw, 0, hw * 2, height);
      ctx.clip();
      drawCur();
      ctx.restore();
      return;
    case "split_vertical":
      drawPrev();
      ctx.save();
      ctx.beginPath();
      const hh = (height * ease) / 2;
      ctx.rect(0, height / 2 - hh, width, hh * 2);
      ctx.clip();
      drawCur();
      ctx.restore();
      return;
  }
}

export function drawEmotionalFrame(
  ctx: CanvasRenderingContext2D,
  rc: EmotionalRenderContext,
) {
  const { width, height, timeSec, project, resolveMediaElement, projectLyrics, projectRawLyrics } = rc;
  const scaleFactor = Math.min(width, height) / 1080;
  const fx = resolveEmotionalFx(project.fx);
  const filterMeta = getEmotionalFilterCss(fx.filter);

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  if (project.mode === "quote") {
    const q = project.quote;
    const progress = q.durationSec > 0 ? Math.max(0, Math.min(1, timeSec / q.durationSec)) : 0;
    const el = resolveMediaElement(q.media);
    const { filter, tint } = buildColorFilterCss(
      q.colorPreset,
      q.bgBrightness,
      105,
      100,
      q.bgBlur,
    );
    drawBackgroundMedia(ctx, width, height, q.media, el, {
      filter,
      tint,
      extraFilterCss: filterMeta.css,
      extraFilterTint: filterMeta.tint,
      zoomScale: q.kenBurns ? 1.02 + progress * 0.08 : 1.0,
      panX: q.kenBurns ? Math.sin(progress * Math.PI) * 14 * scaleFactor : 0,
      accentColor: q.accentColor,
      timeSec,
    });

    drawBgColorEffect(ctx, width, height, fx.bgColorEffect, timeSec);
    drawEmotionalParticles(ctx, width, height, fx.particle, fx.particleIntensity, timeSec);
    drawVignetteAndGrain(ctx, width, height, q.vignette, q.filmGrain, timeSec);
    drawEmotionalVideoEffect(ctx, width, height, fx.videoEffect, timeSec);

    const anim = computeTextAnimationTransform(q.textAnimation, timeSec, q.textStartSec, q.textEndSec);
    if (anim.visible) {
      const boxMaxW = width * (width < height ? 0.84 : 0.72);
      const centerX = (q.textPositionX / 100) * width + anim.offsetX * scaleFactor;
      const baseCenterY = (q.textPositionY / 100) * height + anim.offsetY * scaleFactor;
      const fontFamily = getFontFamily(q.font);
      const fontSize = Math.max(20, Math.round(q.fontSize * scaleFactor));
      const headlineSize = Math.max(13, Math.round(fontSize * 0.34));
      const authorSize = Math.max(13, Math.round(fontSize * 0.32));

      ctx.save();
      ctx.globalAlpha = anim.opacity;
      if (anim.blurPx > 0.2) ctx.filter = `blur(${anim.blurPx.toFixed(1)}px)`;
      ctx.translate(centerX, baseCenterY);
      if (anim.rotationRad !== 0) ctx.rotate(anim.rotationRad);
      ctx.scale(anim.scale, anim.scale);

      const fullQuote = q.quoteText || "";
      const visibleQuote =
        q.textAnimation === "typewriter"
          ? fullQuote.slice(0, Math.max(1, Math.ceil(fullQuote.length * anim.revealedRatio)))
          : fullQuote;

      ctx.font = `${q.italic ? "italic " : ""}600 ${fontSize}px ${fontFamily}`;
      const lines = wrapTextLines(ctx, visibleQuote, boxMaxW, 8);
      const lineHeight = fontSize * 1.32;
      const quoteBlockH = lines.length * lineHeight;
      const totalH = quoteBlockH + headlineSize * 2.2 + authorSize * 2.4;

      if (q.textBackdropOpacity > 0.02) {
        const padX = Math.round(44 * scaleFactor);
        const padY = Math.round(36 * scaleFactor);
        ctx.fillStyle = `rgba(9,9,11,${q.textBackdropOpacity.toFixed(2)})`;
        ctx.beginPath();
        ctx.roundRect(-boxMaxW / 2 - padX, -totalH / 2 - padY, boxMaxW + padX * 2, totalH + padY * 2, 20 * scaleFactor);
        ctx.fill();
      }

      ctx.textAlign = q.textAlign;
      ctx.textBaseline = "middle";
      const alignX = q.textAlign === "left" ? -boxMaxW / 2 : q.textAlign === "right" ? boxMaxW / 2 : 0;

      if (q.headline.trim()) {
        ctx.font = `600 ${headlineSize}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = q.accentColor;
        ctx.fillText(q.headline.trim().toUpperCase(), alignX, -totalH / 2 + headlineSize * 0.6);
      }

      ctx.fillStyle = `${q.accentColor}99`;
      const divW = Math.round(64 * scaleFactor);
      const divX = q.textAlign === "left" ? alignX : q.textAlign === "right" ? alignX - divW : -divW / 2;
      ctx.fillRect(divX, -totalH / 2 + headlineSize * 1.65, divW, Math.max(2, Math.round(2 * scaleFactor)));

      ctx.font = `${q.italic ? "italic " : ""}600 ${fontSize}px ${fontFamily}`;
      ctx.fillStyle = q.textColor;
      ctx.shadowColor = anim.glowBoost > 0 ? q.accentColor : "rgba(0,0,0,0.72)";
      ctx.shadowBlur = Math.round((anim.glowBoost > 0 ? 18 + anim.glowBoost * 18 : 14) * scaleFactor);
      let yCursor = -totalH / 2 + headlineSize * 2.6 + lineHeight * 0.45;
      for (const line of lines) {
        ctx.fillText(line, alignX, yCursor, boxMaxW);
        yCursor += lineHeight;
      }
      ctx.shadowBlur = 0;

      if (q.authorLabel.trim()) {
        ctx.font = `500 ${authorSize}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillStyle = "rgba(241,245,249,0.78)";
        ctx.fillText(`— ${q.authorLabel.trim()}`, alignX, totalH / 2 - authorSize * 0.5);
      }

      ctx.filter = "none";
      ctx.restore();
    }

    if (fx.syncProjectSubtitles) {
      const sub = getProjectSubtitleAtTime(timeSec, project.audio.trimStartSec, q.durationSec, projectLyrics, projectRawLyrics);
      if (sub) drawAutoProjectSubtitle(ctx, width, height, sub);
    }

    drawEmotionalSticker(ctx, width, height, fx.sticker, fx.stickerPosition, fx.stickerScale, q.accentColor, timeSec);
    drawWatermark(ctx, width, height, project.watermarkText);
    ctx.restore();
    return;
  }

  if (project.mode === "story") {
    const s = project.story;
    const { segments } = computeSceneTimeline(s.scenes);
    const active = findActiveSceneAtTime(segments, timeSec);
    if (!active) {
      drawFallbackBackdrop(ctx, width, height, s.accentColor);
      ctx.restore();
      return;
    }

    const cur = active.current;
    const prev = active.previous;
    const t = active.transitionProgress;
    const trans = cur.scene.transition;

    const drawCur = () =>
      drawStorySceneLayer(
        ctx, width, height, cur.scene, active.localProgress, resolveMediaElement,
        s.accentColor, filterMeta.css, filterMeta.tint, timeSec,
      );
    const drawPrev = () => {
      if (!prev) return;
      drawStorySceneLayer(
        ctx, width, height, prev.scene, 1, resolveMediaElement,
        s.accentColor, filterMeta.css, filterMeta.tint, timeSec,
      );
    };

    if (active.isInTransition) {
      drawStorySceneWithTransition(ctx, width, height, trans, t, prev ? drawPrev : drawCur, drawCur);
    } else {
      drawCur();
    }

    drawBgColorEffect(ctx, width, height, fx.bgColorEffect, timeSec);
    drawEmotionalParticles(ctx, width, height, fx.particle, fx.particleIntensity, timeSec);
    drawVignetteAndGrain(ctx, width, height, s.vignette, s.filmGrain, timeSec);
    drawEmotionalVideoEffect(ctx, width, height, fx.videoEffect, timeSec);

    const bottomGrad = ctx.createLinearGradient(0, height * 0.62, 0, height);
    bottomGrad.addColorStop(0, "rgba(0,0,0,0)");
    bottomGrad.addColorStop(1, "rgba(0,0,0,0.68)");
    ctx.fillStyle = bottomGrad;
    ctx.fillRect(0, height * 0.62, width, height * 0.38);

    if (s.showSceneTitles && cur.scene.title.trim()) {
      ctx.save();
      ctx.font = `600 ${Math.max(12, Math.round(18 * scaleFactor))}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = s.accentColor;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(cur.scene.title.trim().toUpperCase(), Math.round(42 * scaleFactor), Math.round(42 * scaleFactor));
      ctx.restore();
    }

    const anim = computeTextAnimationTransform(
      cur.scene.textAnimation,
      active.localTimeSec,
      0.15,
      Math.max(0.8, cur.durationSec - 0.15),
    );

    if (anim.visible) {
      const boxW = width * (width < height ? 0.84 : 0.74);
      const fontFamily = getFontFamily(s.font);

      if (cur.scene.overlayText.trim()) {
        ctx.save();
        ctx.globalAlpha = anim.opacity;
        if (anim.blurPx > 0.2) ctx.filter = `blur(${anim.blurPx.toFixed(1)}px)`;
        const overlaySize = Math.max(18, Math.round(s.overlaySize * scaleFactor));
        ctx.font = `600 ${overlaySize}px ${fontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const rawOverlay = cur.scene.overlayText.trim();
        const shownOverlay =
          cur.scene.textAnimation === "typewriter"
            ? rawOverlay.slice(0, Math.max(1, Math.ceil(rawOverlay.length * anim.revealedRatio)))
            : rawOverlay;
        const lines = wrapTextLines(ctx, shownOverlay, boxW, 5);
        const lh = overlaySize * 1.28;
        ctx.fillStyle = s.textColor;
        ctx.shadowColor = anim.glowBoost > 0 ? s.accentColor : "rgba(0,0,0,0.8)";
        ctx.shadowBlur = Math.round((anim.glowBoost > 0 ? 22 : 16) * scaleFactor);
        ctx.translate(width / 2 + anim.offsetX * scaleFactor, height * 0.48 + anim.offsetY * scaleFactor);
        if (anim.rotationRad !== 0) ctx.rotate(anim.rotationRad);
        ctx.scale(anim.scale, anim.scale);
        let y = -((lines.length - 1) * lh) / 2;
        for (const line of lines) {
          ctx.fillText(line, 0, y, boxW);
          y += lh;
        }
        ctx.filter = "none";
        ctx.restore();
      }

      if (cur.scene.subtitle.trim()) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, anim.opacity * 0.96);
        const subSize = Math.max(13, Math.round(s.subtitleSize * scaleFactor));
        ctx.font = `500 ${subSize}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const subLines = wrapTextLines(ctx, cur.scene.subtitle.trim(), width * 0.84, 3);
        const slh = subSize * 1.32;
        let y = height * 0.84 - ((subLines.length - 1) * slh) / 2;
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.shadowColor = "rgba(0,0,0,0.9)";
        ctx.shadowBlur = Math.round(10 * scaleFactor);
        for (const line of subLines) {
          ctx.fillText(line, width / 2, y, width * 0.84);
          y += slh;
        }
        ctx.restore();
      }
    }

    drawEmotionalSticker(ctx, width, height, fx.sticker, fx.stickerPosition, fx.stickerScale, s.accentColor, timeSec);
    drawWatermark(ctx, width, height, project.watermarkText);
    ctx.restore();
    return;
  }

  // MOOD mode
  const m = project.mood;
  const progress = m.durationSec > 0 ? Math.max(0, Math.min(1, timeSec / m.durationSec)) : 0;
  const el = resolveMediaElement(m.media);
  const { filter, tint } = buildColorFilterCss(
    m.colorPreset,
    m.brightness,
    m.contrast,
    m.saturation,
    m.bgBlur,
  );
  drawBackgroundMedia(ctx, width, height, m.media, el, {
    filter,
    tint,
    extraFilterCss: filterMeta.css,
    extraFilterTint: filterMeta.tint,
    zoomScale: m.slowZoom ? 1.03 + progress * 0.09 : 1.0,
    panY: m.slowZoom ? Math.sin(progress * Math.PI * 0.9) * -12 * scaleFactor : 0,
    accentColor: m.accentColor,
    timeSec,
  });

  drawBgColorEffect(ctx, width, height, fx.bgColorEffect, timeSec);
  drawEmotionalParticles(ctx, width, height, fx.particle, fx.particleIntensity, timeSec);

  if (m.lightLeak) {
    ctx.save();
    const leakX = width * (0.2 + 0.6 * progress);
    const leakY = height * 0.32;
    const leak = ctx.createRadialGradient(leakX, leakY, 0, leakX, leakY, Math.max(width, height) * 0.55);
    const pulse = 0.14 + 0.08 * Math.sin(timeSec * 0.85);
    leak.addColorStop(0, `rgba(251, 191, 36, ${pulse.toFixed(3)})`);
    leak.addColorStop(0.5, `rgba(244, 63, 94, ${(pulse * 0.35).toFixed(3)})`);
    leak.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = leak;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  drawVignetteAndGrain(ctx, width, height, m.vignette, m.filmGrain, timeSec);
  drawEmotionalVideoEffect(ctx, width, height, fx.videoEffect, timeSec);

  if (m.letterbox) {
    const barH = Math.round(height * (width > height ? 0.1 : 0.07));
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  }

  const anim = computeTextAnimationTransform(m.textAnimation, timeSec, m.textStartSec, m.textEndSec);
  if (anim.visible) {
    const boxW = width * 0.82;
    const centerY = (m.textPositionY / 100) * height + anim.offsetY * scaleFactor;
    const titleSize = Math.max(22, Math.round(m.titleSize * scaleFactor));
    const subSize = Math.max(14, Math.round(titleSize * 0.38));

    ctx.save();
    ctx.globalAlpha = anim.opacity;
    if (anim.blurPx > 0.2) ctx.filter = `blur(${anim.blurPx.toFixed(1)}px)`;
    ctx.translate(width / 2 + anim.offsetX * scaleFactor, centerY);
    if (anim.rotationRad !== 0) ctx.rotate(anim.rotationRad);
    ctx.scale(anim.scale, anim.scale);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (m.titleText.trim()) {
      ctx.font = `600 ${titleSize}px ${getFontFamily(m.font)}`;
      ctx.fillStyle = m.textColor;
      ctx.shadowColor = anim.glowBoost > 0 ? m.accentColor : "rgba(0,0,0,0.75)";
      ctx.shadowBlur = Math.round((anim.glowBoost > 0 ? 22 : 16) * scaleFactor);
      const tLines = wrapTextLines(ctx, m.titleText.trim(), boxW, 3);
      const tlh = titleSize * 1.18;
      let y = -((tLines.length - 1) * tlh) / 2 - (m.subtitleText.trim() ? subSize * 0.7 : 0);
      for (const line of tLines) {
        ctx.fillText(line, 0, y, boxW);
        y += tlh;
      }
      ctx.shadowBlur = 0;
    }

    if (m.subtitleText.trim()) {
      ctx.font = `400 ${subSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      const sLines = wrapTextLines(ctx, m.subtitleText.trim(), boxW, 2);
      const slh = subSize * 1.3;
      let y = (m.titleText.trim() ? titleSize * 0.85 : 0) - ((sLines.length - 1) * slh) / 2;
      for (const line of sLines) {
        ctx.fillText(line, 0, y, boxW);
        y += slh;
      }
    }
    ctx.filter = "none";
    ctx.restore();
  }

  if (fx.syncProjectSubtitles) {
    const sub = getProjectSubtitleAtTime(timeSec, project.audio.trimStartSec, m.durationSec, projectLyrics, projectRawLyrics);
    if (sub) drawAutoProjectSubtitle(ctx, width, height, sub);
  }

  drawEmotionalSticker(ctx, width, height, fx.sticker, fx.stickerPosition, fx.stickerScale, m.accentColor, timeSec);
  drawWatermark(ctx, width, height, project.watermarkText);
  ctx.restore();
}
