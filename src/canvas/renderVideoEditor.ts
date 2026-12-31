import type {
  AdvancedMaskShape,
  ClipEffect,
  ClipTransition,
  EditorClip,
  ImageMaskShape,
  MaskPoint,
  MaskSettings,
  MediaAsset,
  TransitionDirection,
  VideoEditorProject,
} from "../types/videoEditor";
import { resolveActiveVisualLayers } from "../utils/videoEditorEngine";
import {
  evaluateKenBurnsTransform,
  evaluateKeyframeProperty,
} from "../utils/keyframeEngine";
import {
  applyColorGradingToBuffer,
  isColorGradingActive,
} from "../utils/colorGradingEngine";
import {
  evaluateTextAnimation,
  resolveActiveKaraokeWordIndex,
} from "../utils/videoEditorPhase2";
import {
  applyChromaAndLumaKeyToBuffer,
  blendModeToCompositeOp,
  isKeyingActive,
} from "../utils/compositingEngine";
import { resolveAdvancedClipSourceTime } from "../utils/speedRampEngine";
import { drawParticleOverlay } from "./renderVideoEditorParticles";

export interface EditorMediaElementEntry {
  kind: "image" | "video";
  element: HTMLImageElement | HTMLVideoElement;
  ready: boolean;
}

export interface RenderedLayerBound {
  clipId: string;
  kind: EditorClip["kind"];
  cx: number; // canvas coords (0..canvasWidth)
  cy: number; // canvas coords (0..canvasHeight)
  boxW: number; // unscaled base width
  boxH: number; // unscaled base height
  scaleX: number;
  scaleY: number;
  rotationDeg: number;
  anchorOffX: number;
  anchorOffY: number;
}

export interface RenderEditorFrameOptions {
  ctx: CanvasRenderingContext2D;
  project: VideoEditorProject;
  timeSec: number;
  mediaMap: Map<string, EditorMediaElementEntry>;
  selectedClipIds?: Set<string>;
  showSelectionOverlay?: boolean;
  showSafeGuides?: boolean;
  outLayerBounds?: RenderedLayerBound[];
}

interface TransitionState {
  alphaMul: number;
  offsetXNorm: number;
  offsetYNorm: number;
  scaleMul: number;
  rotationDeg: number;
  blurPx: number;
  wipeProgress: number | null;
  wipeDirection: TransitionDirection;
  maskCircleProgress: number | null;
  overlayColor: string | null;
  overlayAlpha: number;
  glitchAmount: number;
  filmBurnProgress: number | null;
  lightLeakAlpha: number;
  customClipShape: "diagonal" | "clock" | "blinds" | "barn_door" | "split_screen" | "diamond" | "heart" | "star" | null;
  customClipProgress: number;
  skewYRad: number;
  perspectiveScaleX: number;
  pixelDissolveAmount: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  rgbGlitchAmount: number;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function resolveDirectionSign(dir: TransitionDirection | undefined): {
  dx: number;
  dy: number;
} {
  switch (dir) {
    case "right":
      return { dx: -1, dy: 0 };
    case "up":
      return { dx: 0, dy: 1 };
    case "down":
      return { dx: 0, dy: -1 };
    case "left":
    default:
      return { dx: 1, dy: 0 };
  }
}

function applySingleTransition(
  state: TransitionState,
  transition: ClipTransition,
  progress: number,
  isIn: boolean,
): TransitionState {
  if (transition.type === "none" || transition.durationSec <= 0) return state;
  const strength = Math.max(0.1, Math.min(1.5, transition.intensity ?? 1));
  const p = easeOutCubic(progress);
  const inv = (1 - p) * strength;
  const sign = isIn ? 1 : -1;
  const dir = transition.direction ?? "left";
  const vec = resolveDirectionSign(dir);

  switch (transition.type) {
    case "cross_dissolve":
    case "fade":
      return { ...state, alphaMul: state.alphaMul * Math.max(0, 1 - inv) };
    case "fade_black":
      return {
        ...state,
        overlayColor: "#000000",
        overlayAlpha: Math.max(state.overlayAlpha, Math.min(1, inv)),
      };
    case "fade_white":
      return {
        ...state,
        overlayColor: "#ffffff",
        overlayAlpha: Math.max(state.overlayAlpha, Math.min(1, inv)),
      };
    case "flash":
      return {
        ...state,
        overlayColor: "#ffffff",
        overlayAlpha: Math.max(state.overlayAlpha, Math.pow(Math.min(1, inv), 1.4)),
      };
    case "slide":
      return {
        ...state,
        offsetXNorm: state.offsetXNorm + vec.dx * inv * sign,
        offsetYNorm: state.offsetYNorm + vec.dy * inv * sign,
      };
    case "push":
      return {
        ...state,
        offsetXNorm: state.offsetXNorm + vec.dx * inv * sign,
        offsetYNorm: state.offsetYNorm + vec.dy * inv * sign,
        scaleMul: state.scaleMul * (1 - Math.min(0.2, inv * 0.14)),
      };
    case "whip_pan":
      return {
        ...state,
        offsetXNorm: state.offsetXNorm + vec.dx * inv * 1.15 * sign,
        offsetYNorm: state.offsetYNorm + vec.dy * inv * 1.15 * sign,
        blurPx: state.blurPx + Math.min(28, inv * 24),
      };
    case "slide_left":
      return { ...state, offsetXNorm: state.offsetXNorm + inv * sign };
    case "slide_right":
      return { ...state, offsetXNorm: state.offsetXNorm - inv * sign };
    case "slide_up":
      return { ...state, offsetYNorm: state.offsetYNorm + inv * sign };
    case "slide_down":
      return { ...state, offsetYNorm: state.offsetYNorm - inv * sign };
    case "zoom":
    case "zoom_in":
      return {
        ...state,
        alphaMul: state.alphaMul * Math.max(0, 1 - inv * 0.8),
        scaleMul:
          state.scaleMul *
          (dir === "out" ? 1 + inv * 0.55 : Math.max(0.25, 1 - inv * 0.45)),
      };
    case "zoom_out":
      return {
        ...state,
        alphaMul: state.alphaMul * Math.max(0, 1 - inv * 0.8),
        scaleMul: state.scaleMul * (1 + inv * 0.55),
      };
    case "spin":
      return {
        ...state,
        alphaMul: state.alphaMul * Math.max(0, 1 - inv * 0.5),
        rotationDeg: state.rotationDeg + inv * 180 * sign * (dir === "right" ? -1 : 1),
        scaleMul: state.scaleMul * Math.max(0.25, 1 - inv * 0.35),
      };
    case "blur":
      return {
        ...state,
        alphaMul: state.alphaMul * Math.max(0, 1 - inv * 0.65),
        blurPx: state.blurPx + Math.min(32, inv * 26),
      };
    case "glitch":
      return {
        ...state,
        glitchAmount: Math.max(state.glitchAmount, Math.min(1, inv)),
      };
    case "light_leak":
      return {
        ...state,
        lightLeakAlpha: Math.max(state.lightLeakAlpha, Math.sin(Math.min(1, 1 - inv) * Math.PI) * 0.85 * strength),
      };
    case "film_burn":
      return {
        ...state,
        filmBurnProgress: Math.min(1, inv),
      };
    case "wipe":
    case "wipe_left":
      return {
        ...state,
        wipeProgress: Math.min(state.wipeProgress ?? 1, p),
        wipeDirection: transition.type === "wipe_left" ? "left" : dir,
      };
    case "mask_transition":
      return {
        ...state,
        maskCircleProgress: Math.min(state.maskCircleProgress ?? 1, p),
      };
    case "diagonal_wipe":
      return { ...state, customClipShape: "diagonal", customClipProgress: p };
    case "clock_wipe":
      return { ...state, customClipShape: "clock", customClipProgress: p };
    case "blinds":
      return { ...state, customClipShape: "blinds", customClipProgress: p, wipeDirection: dir };
    case "barn_door":
      return { ...state, customClipShape: "barn_door", customClipProgress: p, wipeDirection: dir };
    case "split_screen":
      return { ...state, customClipShape: "split_screen", customClipProgress: p };
    case "diamond_iris":
      return { ...state, customClipShape: "diamond", customClipProgress: p };
    case "heart_iris":
      return { ...state, customClipShape: "heart", customClipProgress: p };
    case "star_iris":
      return { ...state, customClipShape: "star", customClipProgress: p };
    case "cube_spin":
      return {
        ...state,
        perspectiveScaleX: state.perspectiveScaleX * Math.max(0.08, p),
        skewYRad: state.skewYRad + (1 - p) * 0.25 * sign * (dir === "right" ? -1 : 1),
        alphaMul: state.alphaMul * Math.max(0.2, p),
      };
    case "page_flip":
      return {
        ...state,
        perspectiveScaleX: state.perspectiveScaleX * Math.max(0.05, Math.sin(p * (Math.PI / 2))),
        offsetXNorm: state.offsetXNorm - (1 - p) * 0.28 * sign,
        alphaMul: state.alphaMul * Math.max(0.25, p),
      };
    case "iris_blur":
      return {
        ...state,
        maskCircleProgress: Math.min(state.maskCircleProgress ?? 1, p),
        blurPx: state.blurPx + Math.min(24, inv * 20),
      };
    case "rgb_glitch":
      return {
        ...state,
        glitchAmount: Math.max(state.glitchAmount, Math.min(1, inv)),
        rgbGlitchAmount: Math.max(state.rgbGlitchAmount, Math.min(1, inv)),
      };
    case "strobe": {
      const pulse = Math.sin(progress * Math.PI * 10) > 0 ? 1 : 0.25;
      return {
        ...state,
        alphaMul: state.alphaMul * (p * 0.85 + 0.15 * pulse),
        overlayColor: "#ffffff",
        overlayAlpha: Math.max(state.overlayAlpha, pulse > 0.5 ? inv * 0.55 : 0),
      };
    }
    case "ripple_fade":
      return {
        ...state,
        alphaMul: state.alphaMul * Math.max(0, 1 - inv * 0.9),
        scaleMul: state.scaleMul * (1 + Math.sin(progress * Math.PI * 4) * 0.04 * inv),
        blurPx: state.blurPx + inv * 10,
      };
    case "pixel_dissolve":
      return {
        ...state,
        pixelDissolveAmount: Math.max(state.pixelDissolveAmount, Math.min(1, inv)),
        alphaMul: state.alphaMul * Math.max(0.1, p),
      };
    case "shake_cut": {
      const amp = Math.max(0, 1 - p) * 0.06 * strength;
      return {
        ...state,
        shakeOffsetX: state.shakeOffsetX + Math.sin(progress * Math.PI * 9) * amp,
        shakeOffsetY: state.shakeOffsetY + Math.cos(progress * Math.PI * 11) * amp * 0.7,
        scaleMul: state.scaleMul * (1 + (1 - p) * 0.12),
      };
    }
    default:
      return state;
  }
}

function computeTransitionState(clip: EditorClip, timeSec: number): TransitionState {
  let state: TransitionState = {
    alphaMul: 1,
    offsetXNorm: 0,
    offsetYNorm: 0,
    scaleMul: 1,
    rotationDeg: 0,
    blurPx: 0,
    wipeProgress: null,
    wipeDirection: "left",
    maskCircleProgress: null,
    overlayColor: null,
    overlayAlpha: 0,
    glitchAmount: 0,
    filmBurnProgress: null,
    lightLeakAlpha: 0,
    customClipShape: null,
    customClipProgress: 1,
    skewYRad: 0,
    perspectiveScaleX: 1,
    pixelDissolveAmount: 0,
    shakeOffsetX: 0,
    shakeOffsetY: 0,
    rgbGlitchAmount: 0,
  };

  const localTime = timeSec - clip.startTime;
  const remaining = clip.startTime + clip.duration - timeSec;
  const halfDur = clip.duration / 2;

  if (clip.transitionIn.type !== "none" && clip.transitionIn.durationSec > 0) {
    const dur = Math.min(halfDur, clip.transitionIn.durationSec);
    if (dur > 0.001 && localTime < dur) {
      state = applySingleTransition(state, clip.transitionIn, localTime / dur, true);
    }
  }

  if (clip.transitionOut.type !== "none" && clip.transitionOut.durationSec > 0) {
    const dur = Math.min(halfDur, clip.transitionOut.durationSec);
    if (dur > 0.001 && remaining < dur) {
      state = applySingleTransition(state, clip.transitionOut, remaining / dur, false);
    }
  }

  return state;
}

function isEffectActiveAtTime(fx: ClipEffect, localTimeSec: number): boolean {
  if (!fx.enabled) return false;
  const start = fx.startOffsetSec ?? 0;
  if (localTimeSec < start) return false;
  if (fx.durationSec && fx.durationSec > 0 && localTimeSec > start + fx.durationSec) {
    return false;
  }
  return true;
}

function buildFilterString(params: {
  effects: ClipEffect[];
  localTimeSec: number;
  extraBlurPx: number;
  kfBlur?: number;
  kfBrightness?: number;
  kfContrast?: number;
  kfSaturation?: number;
  kfEffectMul: number;
}): string {
  const parts: string[] = [];
  if (params.extraBlurPx > 0.1) parts.push(`blur(${params.extraBlurPx.toFixed(1)}px)`);
  if (params.kfBlur !== undefined && params.kfBlur > 0.1) {
    parts.push(`blur(${params.kfBlur.toFixed(1)}px)`);
  }
  if (params.kfBrightness !== undefined && Math.abs(params.kfBrightness) > 0.5) {
    parts.push(`brightness(${Math.max(0.1, 1 + params.kfBrightness / 100).toFixed(2)})`);
  }
  if (params.kfContrast !== undefined && Math.abs(params.kfContrast) > 0.5) {
    parts.push(`contrast(${Math.max(0.1, 1 + params.kfContrast / 100).toFixed(2)})`);
  }
  if (params.kfSaturation !== undefined && Math.abs(params.kfSaturation) > 0.5) {
    parts.push(`saturate(${Math.max(0, 1 + params.kfSaturation / 100).toFixed(2)})`);
  }

  for (const fx of params.effects) {
    if (!isEffectActiveAtTime(fx, params.localTimeSec)) continue;
    const v = fx.intensity * params.kfEffectMul;
    switch (fx.type) {
      case "brightness":
        parts.push(`brightness(${Math.max(0, v).toFixed(2)})`);
        break;
      case "contrast":
        parts.push(`contrast(${Math.max(0, v).toFixed(2)})`);
        break;
      case "saturation":
        parts.push(`saturate(${Math.max(0, v).toFixed(2)})`);
        break;
      case "blur":
        if (v > 0) parts.push(`blur(${v.toFixed(1)}px)`);
        break;
      case "grayscale":
        parts.push(`grayscale(${Math.max(0, Math.min(1, v)).toFixed(2)})`);
        break;
      case "sepia":
        parts.push(`sepia(${Math.max(0, Math.min(1, v)).toFixed(2)})`);
        break;
      case "hue":
        parts.push(`hue-rotate(${v.toFixed(0)}deg)`);
        break;
      case "color_shift":
        parts.push(`hue-rotate(${((fx.param ?? 90) * Math.min(2, v)).toFixed(0)}deg)`);
        break;
      case "warmth":
        if (v > 0) {
          parts.push(`sepia(${(Math.min(1, v) * 0.55).toFixed(2)})`);
          parts.push(`saturate(${(1 + Math.min(1, v) * 0.35).toFixed(2)})`);
          parts.push(`hue-rotate(${(-Math.min(1, v) * 10).toFixed(0)}deg)`);
        }
        break;
      case "invert":
        parts.push(`invert(${Math.max(0, Math.min(1, v)).toFixed(2)})`);
        break;
      default:
        break;
    }
  }
  return parts.length > 0 ? parts.join(" ") : "none";
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(Math.max(0, r), w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function traceMaskPath(
  ctx: CanvasRenderingContext2D,
  shape: ImageMaskShape,
  w: number,
  h: number,
  scale: number,
  offsetXNorm: number,
  offsetYNorm: number,
  cornerRadius: number,
): void {
  const cx = offsetXNorm * w;
  const cy = offsetYNorm * h;
  const mw = w * scale;
  const mh = h * scale;
  const r = Math.min(mw, mh) / 2;

  ctx.beginPath();
  switch (shape) {
    case "circle":
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      break;
    case "ellipse":
    case "vignette_oval":
      ctx.ellipse(cx, cy, mw * 0.46, mh * 0.46, 0, 0, Math.PI * 2);
      break;
    case "rounded":
      drawRoundedRectPath(
        ctx,
        cx - mw / 2,
        cy - mh / 2,
        mw,
        mh,
        cornerRadius > 0 ? cornerRadius : Math.min(mw, mh) * 0.14,
      );
      break;
    case "diamond":
      ctx.moveTo(cx, cy - mh / 2);
      ctx.lineTo(cx + mw / 2, cy);
      ctx.lineTo(cx, cy + mh / 2);
      ctx.lineTo(cx - mw / 2, cy);
      ctx.closePath();
      break;
    case "heart": {
      const s = r * 0.92;
      ctx.moveTo(cx, cy + s * 0.85);
      ctx.bezierCurveTo(cx - s * 1.4, cy + s * 0.1, cx - s * 1.1, cy - s * 1.05, cx, cy - s * 0.3);
      ctx.bezierCurveTo(cx + s * 1.1, cy - s * 1.05, cx + s * 1.4, cy + s * 0.1, cx, cy + s * 0.85);
      ctx.closePath();
      break;
    }
    case "star": {
      const outer = r;
      const inner = r * 0.44;
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? outer : inner;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case "none":
    default:
      if (cornerRadius > 0) {
        drawRoundedRectPath(ctx, -w / 2, -h / 2, w, h, cornerRadius);
      } else {
        ctx.rect(-w / 2, -h / 2, w, h);
      }
      break;
  }
}

function drawMissingPlaceholder(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  label: string,
  isTemplateSlot = false,
): void {
  if (isTemplateSlot) {
    ctx.fillStyle = "rgba(15, 23, 42, 0.24)";
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.58)";
    ctx.lineWidth = Math.max(2, w * 0.0045);
    ctx.setLineDash([14, 10]);
    ctx.strokeRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12);
    ctx.setLineDash([]);

    const fontSize = Math.max(12, Math.min(22, w * 0.025));
    const badgeText = `Slot Template: ${label.slice(0, 28)} — Ganti Media`;
    ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
    const metrics = ctx.measureText(badgeText);
    const padX = fontSize * 0.9;
    const badgeW = Math.min(w - 24, metrics.width + padX * 2);
    const badgeH = fontSize * 1.9;
    const badgeY = -h / 2 + 20;

    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    drawRoundedRectPath(ctx, -badgeW / 2, badgeY, badgeW, badgeH, 8);
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#bae6fd";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(badgeText, 0, badgeY + badgeH / 2);
    return;
  }

  ctx.fillStyle = "rgba(39, 39, 42, 0.92)";
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = Math.max(2, w * 0.008);
  ctx.setLineDash([12, 8]);
  ctx.strokeRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12);
  ctx.setLineDash([]);

  ctx.fillStyle = "#fcd34d";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const fontSize = Math.max(14, Math.min(34, w * 0.045));
  ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
  ctx.fillText("Media Hilang — Klik Relink", 0, -fontSize * 0.65);

  ctx.fillStyle = "#e4e4e7";
  ctx.font = `500 ${Math.max(11, fontSize * 0.62)}px Inter, system-ui, sans-serif`;
  ctx.fillText(label.slice(0, 36), 0, fontSize * 0.65);
}

// Reusable scratch canvas for pixel-level Color Grading & heavy raster effects
let scratchCanvas: HTMLCanvasElement | null = null;
let scratchCanvasB: HTMLCanvasElement | null = null;

function getScratchCanvas(w: number, h: number, secondary = false): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const target = secondary ? scratchCanvasB : scratchCanvas;
  const c = target ?? document.createElement("canvas");
  if (secondary) scratchCanvasB = c;
  else scratchCanvas = c;
  const cw = Math.max(1, Math.min(960, Math.round(w)));
  const ch = Math.max(1, Math.min(960, Math.round(h)));
  if (c.width !== cw || c.height !== ch) {
    c.width = cw;
    c.height = ch;
  }
  return c;
}

function deterministicRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  clip: EditorClip,
  projectWidth: number,
  localTimeSec: number,
): { boxW: number; boxH: number } {
  const ts = clip.textStyle;
  if (!ts) return { boxW: 200, boxH: 80 };

  const anim = evaluateTextAnimation(
    ts.animationPreset,
    localTimeSec,
    ts.animationDurationSec ?? 0.7,
  );
  ctx.translate(anim.offsetX, anim.offsetY);
  ctx.scale(anim.scaleMul, anim.scaleMul);
  ctx.globalAlpha *= anim.alphaMul;
  if (anim.blurPx > 0.2) {
    ctx.filter = `${ctx.filter === "none" ? "" : ctx.filter + " "}blur(${anim.blurPx.toFixed(1)}px)`.trim();
  }

  const fullContent = ts.content || " ";
  const visibleContent =
    anim.visibleCharsRatio < 0.999
      ? fullContent.slice(0, Math.max(0, Math.round(fullContent.length * anim.visibleCharsRatio)))
      : fullContent;

  const lines = (visibleContent || " ").split("\n");
  const fontSize = Math.max(10, ts.fontSize);
  const lineHeight = fontSize * (ts.lineHeight ?? 1.24);
  const letterSpacing = ts.letterSpacing ?? 0;

  ctx.font = `${ts.fontWeight} ${fontSize}px ${ts.fontFamily}`;
  ctx.textBaseline = "middle";
  if ("letterSpacing" in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${letterSpacing}px`;
  }

  let maxLineWidth = 0;
  for (const line of lines) {
    const m = ctx.measureText(line || " ").width;
    if (m > maxLineWidth) maxLineWidth = m;
  }

  const maxAllowed = projectWidth * 0.92;
  const padX = Math.max(20, fontSize * 0.45);
  const padY = Math.max(12, fontSize * 0.28);
  const isTicker = Boolean(ts.tickerSpeed && ts.tickerSpeed > 0);
  const boxW = isTicker ? projectWidth : Math.min(maxAllowed, maxLineWidth + padX * 2);
  const boxH = lines.length * lineHeight + padY * 2;

  if (ts.backgroundOpacity > 0.01) {
    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, ts.backgroundOpacity));
    ctx.fillStyle = ts.backgroundColor || "#000000";
    drawRoundedRectPath(ctx, -boxW / 2, -boxH / 2, boxW, boxH, Math.min(20, fontSize * 0.26));
    ctx.fill();
    ctx.restore();
  }

  let fillStyle: string | CanvasGradient = ts.color || "#ffffff";
  if (ts.gradientEnabled) {
    const rad = ((ts.gradientAngle ?? 90) * Math.PI) / 180;
    const gx = Math.cos(rad) * (boxW / 2);
    const gy = Math.sin(rad) * (boxH / 2);
    const grad = ctx.createLinearGradient(-gx, -gy, gx, gy);
    grad.addColorStop(0, ts.gradientColorA || "#38bdf8");
    grad.addColorStop(1, ts.gradientColorB || "#f59e0b");
    fillStyle = grad;
  }

  if (ts.shadow || anim.glowStrength > 0.05) {
    if (anim.glowStrength > 0.05) {
      ctx.shadowColor = ts.gradientColorA || "#38bdf8";
      ctx.shadowBlur = Math.max(12, fontSize * 0.55 * anim.glowStrength);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    } else {
      ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
      ctx.shadowBlur = Math.max(4, fontSize * 0.16);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.max(2, fontSize * 0.06);
    }
  }

  const karaokeActive =
    ts.karaokeEnabled && ts.karaokeWords && ts.karaokeWords.length > 0 && lines.length === 1;

  if (karaokeActive && ts.karaokeWords) {
    const activeIdx = resolveActiveKaraokeWordIndex(
      ts.karaokeWords,
      localTimeSec,
      ts.karaokeOffsetSec ?? 0,
    );
    const words = ts.karaokeWords.map((w) => w.word);
    const joined = words.join(" ");
    const totalW = ctx.measureText(joined).width;
    let cursorX =
      ts.align === "left" ? -boxW / 2 + padX : ts.align === "right" ? boxW / 2 - padX - totalW : -totalW / 2;

    ctx.textAlign = "left";
    for (let i = 0; i < words.length; i++) {
      const token = words[i];
      const wWidth = ctx.measureText(token).width;
      const spaceW = ctx.measureText(" ").width;
      if (i === activeIdx) {
        ctx.save();
        ctx.shadowColor = "transparent";
        ctx.fillStyle = ts.karaokeHighlightBg || "#fbbf24";
        drawRoundedRectPath(
          ctx,
          cursorX - fontSize * 0.14,
          -lineHeight * 0.44,
          wWidth + fontSize * 0.28,
          lineHeight * 0.88,
          fontSize * 0.18,
        );
        ctx.fill();
        ctx.restore();
      }
      if (ts.strokeWidth > 0) {
        ctx.lineWidth = ts.strokeWidth;
        ctx.strokeStyle = ts.strokeColor || "#000000";
        ctx.strokeText(token, cursorX, 0);
      }
      ctx.fillStyle = i === activeIdx ? ts.karaokeHighlightColor || "#09090b" : fillStyle;
      ctx.fillText(token, cursorX, 0);
      cursorX += wWidth + spaceW;
    }
  } else if (isTicker) {
    // Running News Ticker marquee scrolling horizontally across full canvas width
    const speedPx = Math.max(20, ts.tickerSpeed ?? 160);
    const singleLine = lines.join("  •  ");
    const textW = Math.max(80, ctx.measureText(singleLine).width + 64);
    const scrollOffset = (localTimeSec * speedPx) % textW;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-boxW / 2, -boxH / 2, boxW, boxH);
    ctx.clip();
    ctx.textAlign = "left";
    let startX = -boxW / 2 - scrollOffset;
    while (startX < boxW / 2) {
      if (ts.strokeWidth > 0) {
        ctx.lineWidth = ts.strokeWidth;
        ctx.strokeStyle = ts.strokeColor || "#000000";
        ctx.strokeText(singleLine, startX, 0);
      }
      ctx.fillStyle = fillStyle;
      ctx.fillText(singleLine, startX, 0);
      startX += textW;
    }
    ctx.restore();
  } else {
    ctx.textAlign = ts.align;
    const textX =
      ts.align === "left" ? -boxW / 2 + padX : ts.align === "right" ? boxW / 2 - padX : 0;
    const startY = -((lines.length - 1) * lineHeight) / 2;
    for (let i = 0; i < lines.length; i++) {
      const y = startY + i * lineHeight;
      if (ts.strokeWidth > 0) {
        ctx.lineWidth = ts.strokeWidth;
        ctx.strokeStyle = ts.strokeColor || "#000000";
        ctx.strokeText(lines[i], textX, y);
      }
      ctx.fillStyle = fillStyle;
      ctx.fillText(lines[i], textX, y);
    }
  }

  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  if ("letterSpacing" in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "0px";
  }

  return { boxW, boxH };
}

function drawProceduralVisualEffects(
  ctx: CanvasRenderingContext2D,
  effects: ClipEffect[],
  w: number,
  h: number,
  localTimeSec: number,
  kfEffectMul: number,
  sourceEl: CanvasImageSource | null,
  cropRect?: { sx: number; sy: number; sw: number; sh: number },
): void {
  const frameSeed = Math.floor(localTimeSec * 24);

  for (const fx of effects) {
    if (!isEffectActiveAtTime(fx, localTimeSec)) continue;
    const intensity = Math.max(0, Math.min(2, fx.intensity * kfEffectMul));
    if (intensity <= 0.01) continue;

    switch (fx.type) {
      case "motion_blur": {
        if (!sourceEl || !cropRect) break;
        const rad = ((fx.param ?? 0) * Math.PI) / 180;
        const dist = intensity * 38;
        ctx.save();
        for (let k = -3; k <= 3; k++) {
          if (k === 0) continue;
          ctx.globalAlpha = (0.14 * intensity) / (1 + Math.abs(k) * 0.25);
          ctx.drawImage(
            sourceEl,
            cropRect.sx,
            cropRect.sy,
            cropRect.sw,
            cropRect.sh,
            -w / 2 + Math.cos(rad) * dist * (k / 3),
            -h / 2 + Math.sin(rad) * dist * (k / 3),
            w,
            h,
          );
        }
        ctx.restore();
        break;
      }
      case "radial_blur": {
        if (!sourceEl || !cropRect) break;
        ctx.save();
        for (let k = 1; k <= 4; k++) {
          const s = 1 + k * 0.04 * intensity;
          ctx.globalAlpha = 0.14 * intensity;
          ctx.drawImage(
            sourceEl,
            cropRect.sx,
            cropRect.sy,
            cropRect.sw,
            cropRect.sh,
            (-w * s) / 2,
            (-h * s) / 2,
            w * s,
            h * s,
          );
        }
        ctx.restore();
        break;
      }
      case "glow": {
        if (!sourceEl || !cropRect) break;
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = Math.min(0.85, intensity * 0.55);
        ctx.filter = `blur(${(12 + intensity * 18).toFixed(0)}px) brightness(1.3)`;
        ctx.drawImage(sourceEl, cropRect.sx, cropRect.sy, cropRect.sw, cropRect.sh, -w / 2, -h / 2, w, h);
        ctx.restore();
        break;
      }
      case "lens_flare": {
        const fxX = -w / 2 + w * Math.max(0, Math.min(1, fx.param ?? 0.25));
        const fxY = -h * 0.25;
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const r = Math.min(w, h) * (0.28 + intensity * 0.25);
        const grad = ctx.createRadialGradient(fxX, fxY, 0, fxX, fxY, r);
        grad.addColorStop(0, `rgba(255, 252, 230, ${(0.9 * intensity).toFixed(2)})`);
        grad.addColorStop(0.28, `rgba(255, 195, 110, ${(0.48 * intensity).toFixed(2)})`);
        grad.addColorStop(1, "rgba(255, 140, 60, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        // Secondary bokeh ghost
        ctx.fillStyle = `rgba(120, 210, 255, ${(0.22 * intensity).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(-fxX * 0.55, -fxY * 0.65, r * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }
      case "light_leak": {
        const hue = fx.param ?? 28;
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const grad = ctx.createLinearGradient(-w / 2, -h / 2, w * 0.4, h * 0.4);
        grad.addColorStop(0, `hsla(${hue}, 95%, 62%, ${(0.65 * intensity).toFixed(2)})`);
        grad.addColorStop(0.45, `hsla(${(hue + 35) % 360}, 90%, 55%, ${(0.25 * intensity).toFixed(2)})`);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = grad;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
        break;
      }
      case "rgb_split":
      case "chromatic_aberration": {
        if (!sourceEl || !cropRect) break;
        const shift =
          fx.type === "rgb_split"
            ? (fx.param ?? 12) * intensity
            : 6 * intensity + Math.sin(localTimeSec * 4) * 2 * intensity;
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = Math.min(0.65, intensity * 0.42);
        ctx.filter = "sepia(1) saturate(6) hue-rotate(-30deg)";
        ctx.drawImage(sourceEl, cropRect.sx, cropRect.sy, cropRect.sw, cropRect.sh, -w / 2 - shift, -h / 2, w, h);
        ctx.filter = "sepia(1) saturate(6) hue-rotate(175deg)";
        ctx.drawImage(sourceEl, cropRect.sx, cropRect.sy, cropRect.sw, cropRect.sh, -w / 2 + shift, -h / 2, w, h);
        ctx.restore();
        break;
      }
      case "glitch": {
        if (!sourceEl || !cropRect) break;
        const slices = Math.max(4, Math.round(fx.param ?? 10));
        const sliceH = h / slices;
        ctx.save();
        for (let i = 0; i < slices; i++) {
          const r = deterministicRand(frameSeed * 31 + i * 7);
          if (r < 0.55) continue;
          const offset = (r - 0.5) * 90 * intensity;
          const srcY = cropRect.sy + (cropRect.sh / slices) * i;
          ctx.drawImage(
            sourceEl,
            cropRect.sx,
            srcY,
            cropRect.sw,
            cropRect.sh / slices,
            -w / 2 + offset,
            -h / 2 + sliceH * i,
            w,
            sliceH + 1,
          );
        }
        ctx.restore();
        break;
      }
      case "wave": {
        if (!sourceEl || !cropRect) break;
        const freq = fx.param ?? 14;
        const strips = 36;
        const sh = h / strips;
        ctx.save();
        ctx.fillStyle = "rgba(0,0,0,0)";
        for (let i = 0; i < strips; i++) {
          const phase = (i / strips) * freq + localTimeSec * 4;
          const ox = Math.sin(phase) * 24 * intensity;
          ctx.drawImage(
            sourceEl,
            cropRect.sx,
            cropRect.sy + (cropRect.sh / strips) * i,
            cropRect.sw,
            cropRect.sh / strips,
            -w / 2 + ox,
            -h / 2 + sh * i,
            w,
            sh + 1,
          );
        }
        ctx.restore();
        break;
      }
      case "ripple": {
        const rings = Math.max(4, Math.round(fx.param ?? 18));
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.28 * intensity).toFixed(2)})`;
        ctx.lineWidth = Math.max(2, w * 0.004);
        const maxR = Math.hypot(w, h) * 0.55;
        for (let i = 0; i < rings; i++) {
          const frac = ((i / rings) + localTimeSec * 0.35) % 1;
          ctx.globalAlpha = (1 - frac) * 0.5 * intensity;
          ctx.beginPath();
          ctx.arc(0, 0, frac * maxR, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
        break;
      }
      case "pixelate":
      case "mosaic": {
        if (!sourceEl || !cropRect) break;
        const block = Math.max(4, Math.round((fx.param ?? (fx.type === "mosaic" ? 24 : 16)) * Math.max(0.4, intensity)));
        const sw = Math.max(4, Math.round(w / block));
        const sh = Math.max(4, Math.round(h / block));
        const sc = getScratchCanvas(sw, sh, true);
        if (!sc) break;
        const sctx = sc.getContext("2d");
        if (!sctx) break;
        sctx.clearRect(0, 0, sw, sh);
        sctx.drawImage(sourceEl, cropRect.sx, cropRect.sy, cropRect.sw, cropRect.sh, 0, 0, sw, sh);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sc, 0, 0, sw, sh, -w / 2, -h / 2, w, h);
        if (fx.type === "mosaic") {
          ctx.strokeStyle = `rgba(0,0,0,${(0.35 * intensity).toFixed(2)})`;
          ctx.lineWidth = Math.max(1, block * 0.08);
          for (let x = -w / 2; x <= w / 2; x += block) {
            ctx.beginPath();
            ctx.moveTo(x, -h / 2);
            ctx.lineTo(x, h / 2);
            ctx.stroke();
          }
          for (let y = -h / 2; y <= h / 2; y += block) {
            ctx.beginPath();
            ctx.moveTo(-w / 2, y);
            ctx.lineTo(w / 2, y);
            ctx.stroke();
          }
        }
        ctx.restore();
        break;
      }
      case "posterize": {
        if (!sourceEl || !cropRect) break;
        const levels = Math.max(2, Math.round(fx.param ?? 5));
        const sc = getScratchCanvas(Math.min(480, w), Math.min(480, h), true);
        if (!sc) break;
        const sctx = sc.getContext("2d", { willReadFrequently: true });
        if (!sctx) break;
        sctx.drawImage(sourceEl, cropRect.sx, cropRect.sy, cropRect.sw, cropRect.sh, 0, 0, sc.width, sc.height);
        const imgData = sctx.getImageData(0, 0, sc.width, sc.height);
        const d = imgData.data;
        const step = 255 / Math.max(1, levels - 1);
        for (let i = 0; i < d.length; i += 4) {
          d[i] = Math.round(d[i] / step) * step;
          d[i + 1] = Math.round(d[i + 1] / step) * step;
          d[i + 2] = Math.round(d[i + 2] / step) * step;
        }
        sctx.putImageData(imgData, 0, 0);
        ctx.save();
        ctx.globalAlpha = Math.min(1, intensity);
        ctx.drawImage(sc, 0, 0, sc.width, sc.height, -w / 2, -h / 2, w, h);
        ctx.restore();
        break;
      }
      case "film_grain":
      case "noise": {
        const count = fx.type === "noise" ? Math.round(1200 * intensity) : Math.round(700 * intensity);
        ctx.save();
        for (let i = 0; i < count; i++) {
          const rx = (deterministicRand(frameSeed * 17 + i * 3.1) - 0.5) * w;
          const ry = (deterministicRand(frameSeed * 23 + i * 5.7) - 0.5) * h;
          const bright = deterministicRand(frameSeed * 41 + i * 1.9) > 0.5;
          ctx.fillStyle = bright
            ? `rgba(255,255,255,${(0.18 * intensity).toFixed(2)})`
            : `rgba(0,0,0,${(0.22 * intensity).toFixed(2)})`;
          ctx.fillRect(rx, ry, fx.type === "noise" ? 4 : 2.5, fx.type === "noise" ? 4 : 2.5);
        }
        ctx.restore();
        break;
      }
      case "film_dust": {
        const count = Math.max(4, Math.round(fx.param ?? 18));
        ctx.save();
        ctx.fillStyle = `rgba(245, 240, 225, ${(0.55 * intensity).toFixed(2)})`;
        for (let i = 0; i < count; i++) {
          const rx = (deterministicRand(frameSeed * 13 + i * 11.3) - 0.5) * w;
          const ry = (deterministicRand(frameSeed * 19 + i * 9.7) - 0.5) * h;
          const rad = 1.5 + deterministicRand(frameSeed + i * 2.3) * 4.5 * intensity;
          ctx.beginPath();
          ctx.arc(rx, ry, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        break;
      }
      case "film_scratches": {
        const count = Math.max(2, Math.round(fx.param ?? 6));
        ctx.save();
        ctx.strokeStyle = `rgba(255, 248, 220, ${(0.35 * intensity).toFixed(2)})`;
        ctx.lineWidth = Math.max(1, w * 0.0014);
        for (let i = 0; i < count; i++) {
          if (deterministicRand(frameSeed * 7 + i * 5) < 0.35) continue;
          const x = (deterministicRand(frameSeed * 3 + i * 19) - 0.5) * w;
          ctx.beginPath();
          ctx.moveTo(x, -h / 2);
          ctx.lineTo(x + (deterministicRand(i + frameSeed) - 0.5) * 14, h / 2);
          ctx.stroke();
        }
        ctx.restore();
        break;
      }
      case "vignette": {
        ctx.save();
        const outer = Math.hypot(w, h) * 0.62;
        const grad = ctx.createRadialGradient(0, 0, outer * 0.25, 0, 0, outer);
        grad.addColorStop(0, "rgba(0,0,0,0)");
        grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.92, intensity * 0.88).toFixed(2)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
        break;
      }
      case "duotone": {
        const hueA = fx.param ?? 210;
        const hueB = (hueA + 145) % 360;
        ctx.save();
        ctx.globalAlpha = Math.min(0.85, intensity * 0.7);
        ctx.globalCompositeOperation = "color";
        const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
        g.addColorStop(0, `hsl(${hueA}, 90%, 48%)`);
        g.addColorStop(1, `hsl(${hueB}, 92%, 58%)`);
        ctx.fillStyle = g;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
        break;
      }
      case "halftone": {
        const step = Math.max(6, Math.round(fx.param ?? 14));
        ctx.save();
        ctx.fillStyle = `rgba(0, 0, 0, ${(0.34 * intensity).toFixed(2)})`;
        for (let y = -h / 2; y < h / 2; y += step) {
          const offset = Math.round((y + h / 2) / step) % 2 === 0 ? 0 : step / 2;
          for (let x = -w / 2 + offset; x < w / 2; x += step) {
            ctx.beginPath();
            ctx.arc(x, y, Math.max(1.2, step * 0.2 * intensity), 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
        break;
      }
      case "scanlines": {
        const gap = Math.max(3, Math.round(fx.param ?? 6));
        ctx.save();
        ctx.fillStyle = `rgba(0, 0, 0, ${(0.38 * intensity).toFixed(2)})`;
        for (let y = -h / 2; y < h / 2; y += gap) {
          ctx.fillRect(-w / 2, y, w, Math.max(1, gap * 0.42));
        }
        ctx.restore();
        break;
      }
      case "vhs": {
        ctx.save();
        ctx.fillStyle = `rgba(0, 0, 0, ${(0.24 * intensity).toFixed(2)})`;
        for (let y = -h / 2; y < h / 2; y += 5) {
          ctx.fillRect(-w / 2, y, w, 1.5);
        }
        const barY = ((localTimeSec * 0.35) % 1) * h - h / 2;
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.18 * intensity).toFixed(2)})`;
        ctx.fillRect(-w / 2, barY, w, Math.max(8, h * 0.04));
        if (sourceEl && cropRect) {
          ctx.globalCompositeOperation = "screen";
          ctx.globalAlpha = 0.25 * intensity;
          ctx.filter = "sepia(1) saturate(5) hue-rotate(-35deg)";
          ctx.drawImage(sourceEl, cropRect.sx, cropRect.sy, cropRect.sw, cropRect.sh, -w / 2 - 6 * intensity, -h / 2, w, h);
        }
        ctx.restore();
        break;
      }
      case "mirror_h": {
        if (!sourceEl || !cropRect) break;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, -h / 2, w / 2, h);
        ctx.clip();
        ctx.scale(-1, 1);
        ctx.drawImage(sourceEl, cropRect.sx, cropRect.sy, cropRect.sw, cropRect.sh, -w / 2, -h / 2, w, h);
        ctx.restore();
        break;
      }
      case "kaleidoscope_fx": {
        if (!sourceEl || !cropRect) break;
        const hw = w / 2;
        const hh = h / 2;
        const drawQuad = (sxScale: number, syScale: number) => {
          ctx.save();
          ctx.scale(sxScale, syScale);
          ctx.beginPath();
          ctx.rect(0, 0, hw, hh);
          ctx.clip();
          ctx.drawImage(sourceEl, cropRect.sx, cropRect.sy, cropRect.sw / 2, cropRect.sh / 2, 0, 0, hw, hh);
          ctx.restore();
        };
        drawQuad(1, 1);
        drawQuad(-1, 1);
        drawQuad(1, -1);
        drawQuad(-1, -1);
        break;
      }
      case "thermal": {
        ctx.save();
        ctx.globalCompositeOperation = "color";
        ctx.globalAlpha = Math.min(0.95, intensity);
        const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
        g.addColorStop(0, "#1e1b4b");
        g.addColorStop(0.32, "#db2777");
        g.addColorStop(0.68, "#f97316");
        g.addColorStop(1, "#fef08a");
        ctx.fillStyle = g;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
        break;
      }
      case "night_vision": {
        ctx.save();
        ctx.globalCompositeOperation = "multiply";
        ctx.fillStyle = `rgba(52, 211, 153, ${Math.min(0.95, intensity).toFixed(2)})`;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = `rgba(0, 30, 12, ${(0.28 * intensity).toFixed(2)})`;
        for (let y = -h / 2; y < h / 2; y += 6) {
          ctx.fillRect(-w / 2, y, w, 2);
        }
        ctx.restore();
        break;
      }
      case "prism": {
        if (!sourceEl || !cropRect) break;
        const shift = 10 * intensity;
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.28 * intensity;
        ctx.filter = "hue-rotate(110deg) saturate(2)";
        ctx.drawImage(sourceEl, cropRect.sx, cropRect.sy, cropRect.sw, cropRect.sh, -w / 2 + shift, -h / 2 - shift * 0.4, w, h);
        ctx.filter = "hue-rotate(240deg) saturate(2)";
        ctx.drawImage(sourceEl, cropRect.sx, cropRect.sy, cropRect.sw, cropRect.sh, -w / 2 - shift, -h / 2 + shift * 0.4, w, h);
        ctx.restore();
        break;
      }
      case "sharpen_edge": {
        ctx.save();
        ctx.strokeStyle = `rgba(56, 189, 248, ${(0.45 * intensity).toFixed(2)})`;
        ctx.lineWidth = Math.max(2, w * 0.004);
        ctx.strokeRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8);
        ctx.globalCompositeOperation = "overlay";
        ctx.fillStyle = `rgba(255,255,255,${(0.18 * intensity).toFixed(2)})`;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
        break;
      }
      case "rain_drops": {
        const count = Math.max(8, Math.round(fx.param ?? 24));
        ctx.save();
        for (let i = 0; i < count; i++) {
          const rx = (deterministicRand(i * 11.7 + 1) - 0.5) * w * 0.94;
          const ry = ((deterministicRand(i * 5.3 + 2) + localTimeSec * 0.06 * (0.6 + deterministicRand(i))) % 1 - 0.5) * h;
          const rad = 5 + deterministicRand(i * 3.9) * 14 * intensity;
          const g = ctx.createRadialGradient(rx - rad * 0.3, ry - rad * 0.3, 1, rx, ry, rad);
          g.addColorStop(0, `rgba(255,255,255,${(0.55 * intensity).toFixed(2)})`);
          g.addColorStop(0.7, `rgba(186,230,253,${(0.25 * intensity).toFixed(2)})`);
          g.addColorStop(1, "rgba(0,0,0,0.08)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(rx, ry, rad * 0.85, rad * 1.15, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        break;
      }
      default:
        break;
    }
  }
}

function drawSelectionBox(
  ctx: CanvasRenderingContext2D,
  boxW: number,
  boxH: number,
  anchorOffsetX: number,
  anchorOffsetY: number,
  strokeScale: number,
): void {
  const lw = Math.max(2, strokeScale * 2);
  ctx.save();
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = lw;
  ctx.strokeRect(-boxW / 2 - anchorOffsetX, -boxH / 2 - anchorOffsetY, boxW, boxH);

  const hs = Math.max(8, strokeScale * 8);
  const corners = [
    [-boxW / 2 - anchorOffsetX, -boxH / 2 - anchorOffsetY],
    [boxW / 2 - anchorOffsetX, -boxH / 2 - anchorOffsetY],
    [-boxW / 2 - anchorOffsetX, boxH / 2 - anchorOffsetY],
    [boxW / 2 - anchorOffsetX, boxH / 2 - anchorOffsetY],
  ];
  ctx.fillStyle = "#0ea5e9";
  for (const [cx, cy] of corners) {
    ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
  }

  const r = Math.max(6, strokeScale * 7);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = lw * 0.9;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-r * 1.4, 0);
  ctx.lineTo(r * 1.4, 0);
  ctx.moveTo(0, -r * 1.4);
  ctx.lineTo(0, r * 1.4);
  ctx.stroke();
  ctx.restore();
}

function drawCheckerboard(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const size = Math.max(16, Math.round(Math.min(w, h) * 0.032));
  ctx.fillStyle = "#1f2937";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#111827";
  for (let y = 0; y < h; y += size) {
    for (let x = 0; x < w; x += size) {
      if ((Math.floor(x / size) + Math.floor(y / size)) % 2 === 0) {
        ctx.fillRect(x, y, size, size);
      }
    }
  }
}

function drawCanvasBackground(
  ctx: CanvasRenderingContext2D,
  project: VideoEditorProject,
  timeSec: number,
  pw: number,
  ph: number,
  mediaMap: Map<string, EditorMediaElementEntry>,
  activeLayers: Array<{ clip: EditorClip }>,
): void {
  const bg = project.canvasBg;
  if (!bg || bg.type === "solid") {
    ctx.fillStyle = bg?.color || project.backgroundColor || "#09090b";
    ctx.fillRect(0, 0, pw, ph);
    return;
  }

  if (bg.type === "transparent") {
    drawCheckerboard(ctx, pw, ph);
    return;
  }

  const cycle = Math.max(2, bg.durationSec || 12);
  const phase = (timeSec % cycle) / cycle;
  const wave = Math.sin(phase * Math.PI * 2);

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, bg.opacity ?? 1));

  if (bg.type === "gradient") {
    const angleShift = bg.animation === "gradient_shift" ? phase * 360 : 0;
    const rad = (((bg.gradientAngle || 135) + angleShift) * Math.PI) / 180;
    const dx = Math.cos(rad) * pw * 0.6;
    const dy = Math.sin(rad) * ph * 0.6;
    const grad = ctx.createLinearGradient(pw / 2 - dx, ph / 2 - dy, pw / 2 + dx, ph / 2 + dy);
    grad.addColorStop(0, bg.gradientColorA || "#0f172a");
    grad.addColorStop(1, bg.gradientColorB || "#1e1b4b");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, pw, ph);
    ctx.restore();
    return;
  }

  // Image, Video, or Auto-Blurred background
  let targetAssetId = bg.assetId;
  if (!targetAssetId && bg.type === "blurred") {
    const firstVisual = activeLayers.find((l) => l.clip.assetId && (l.clip.kind === "video" || l.clip.kind === "image"));
    targetAssetId = firstVisual?.clip.assetId ?? null;
  }

  const entry = targetAssetId ? mediaMap.get(targetAssetId) : undefined;
  if (!entry || !entry.ready) {
    ctx.fillStyle = bg.color || project.backgroundColor || "#09090b";
    ctx.fillRect(0, 0, pw, ph);
    ctx.restore();
    return;
  }

  const el = entry.element;
  const natW = entry.kind === "video" ? (el as HTMLVideoElement).videoWidth || pw : (el as HTMLImageElement).naturalWidth || pw;
  const natH = entry.kind === "video" ? (el as HTMLVideoElement).videoHeight || ph : (el as HTMLImageElement).naturalHeight || ph;
  const srcAsp = natW / Math.max(1, natH);
  const canAsp = pw / Math.max(1, ph);
  let dw = pw;
  let dh = ph;
  if (srcAsp > canAsp) {
    dh = ph;
    dw = ph * srcAsp;
  } else {
    dw = pw;
    dh = pw / srcAsp;
  }

  let animScale = 1;
  let animX = 0;
  let animY = 0;
  if (bg.animation === "slow_zoom") {
    animScale = 1.04 + 0.14 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
  } else if (bg.animation === "pan_drift") {
    animScale = 1.12;
    animX = wave * pw * 0.04;
    animY = Math.cos(phase * Math.PI * 2) * ph * 0.025;
  } else if (bg.animation === "pulse") {
    animScale = 1.02 + 0.06 * Math.abs(wave);
  }

  const blurPx = bg.type === "blurred" ? Math.max(14, bg.blur || 26) : Math.max(0, bg.blur || 0);
  if (blurPx > 0.5) {
    ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
    animScale *= 1.08;
  }

  ctx.translate(pw / 2 + (bg.posX || 0) * pw + animX, ph / 2 + (bg.posY || 0) * ph + animY);
  ctx.scale((bg.scale || 1) * animScale, (bg.scale || 1) * animScale);
  try {
    ctx.drawImage(el, -dw / 2, -dh / 2, dw, dh);
  } catch {
    // ignore transient seek
  }
  ctx.restore();
}

function traceAdvancedMaskGeometry(
  ctx: CanvasRenderingContext2D,
  shape: AdvancedMaskShape,
  cx: number,
  cy: number,
  mw: number,
  mh: number,
  rotationDeg: number,
  polygonPts?: MaskPoint[],
  freeformPts?: MaskPoint[],
): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (rotationDeg !== 0) ctx.rotate((rotationDeg * Math.PI) / 180);

  if (shape === "rectangle") {
    ctx.rect(-mw / 2, -mh / 2, mw, mh);
  } else if (shape === "circle") {
    const r = Math.min(mw, mh) / 2;
    ctx.arc(0, 0, Math.max(1, r), 0, Math.PI * 2);
  } else if (shape === "ellipse") {
    ctx.ellipse(0, 0, Math.max(1, mw / 2), Math.max(1, mh / 2), 0, 0, Math.PI * 2);
  } else if (shape === "polygon" && polygonPts && polygonPts.length >= 3) {
    ctx.moveTo(polygonPts[0].x * mw, polygonPts[0].y * mh);
    for (let i = 1; i < polygonPts.length; i++) {
      ctx.lineTo(polygonPts[i].x * mw, polygonPts[i].y * mh);
    }
    ctx.closePath();
  } else if (shape === "freeform" && freeformPts && freeformPts.length >= 3) {
    const n = freeformPts.length;
    ctx.moveTo(
      ((freeformPts[n - 1].x + freeformPts[0].x) / 2) * mw,
      ((freeformPts[n - 1].y + freeformPts[0].y) / 2) * mh,
    );
    for (let i = 0; i < n; i++) {
      const curr = freeformPts[i];
      const next = freeformPts[(i + 1) % n];
      ctx.quadraticCurveTo(
        curr.x * mw,
        curr.y * mh,
        ((curr.x + next.x) / 2) * mw,
        ((curr.y + next.y) / 2) * mh,
      );
    }
    ctx.closePath();
  }
  ctx.restore();
}

function applyAdvancedMaskToCanvas(
  sourceCanvas: HTMLCanvasElement,
  mask: MaskSettings,
  mX: number,
  mY: number,
  mW: number,
  mH: number,
  mRot: number,
  mExp: number,
  mOp: number,
  mFeather: number,
): void {
  const sctx = sourceCanvas.getContext("2d");
  if (!sctx || mask.shape === "none") return;

  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const maskCanvas = getScratchCanvas(w, h, true);
  const mctx = maskCanvas?.getContext("2d");
  if (!maskCanvas || !mctx) return;

  mctx.clearRect(0, 0, w, h);
  const cx = w / 2 + mX * w;
  const cy = h / 2 + mY * h;
  const expScale = Math.min(w, h) / 720;
  const mw = Math.max(8, mW * w + mExp * 2 * expScale);
  const mh = Math.max(8, mH * h + mExp * 2 * expScale);
  const featherPx = Math.max(0, mFeather * expScale);

  mctx.save();
  if (mask.shape === "linear") {
    const rad = ((mask.linearAngle ?? 0) * Math.PI) / 180 + (mRot * Math.PI) / 180;
    const dx = Math.cos(rad) * mw * 0.5;
    const dy = Math.sin(rad) * mh * 0.5;
    const grad = mctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    const soft = Math.max(0.04, Math.min(0.49, mFeather / 120 + 0.08));
    if (mask.invert) {
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(soft, `rgba(255,255,255,${mOp.toFixed(2)})`);
      grad.addColorStop(1 - soft, `rgba(255,255,255,${mOp.toFixed(2)})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
    } else {
      grad.addColorStop(0, `rgba(255,255,255,${mOp.toFixed(2)})`);
      grad.addColorStop(Math.max(0.05, 1 - soft), `rgba(255,255,255,${mOp.toFixed(2)})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
    }
    mctx.fillStyle = grad;
    mctx.fillRect(0, 0, w, h);
  } else if (mask.shape === "radial") {
    const outer = Math.max(10, Math.min(mw, mh) * 0.55);
    const inner = Math.max(1, outer * (1 - Math.max(0.08, Math.min(0.95, mFeather / 90 + 0.25))));
    const grad = mctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
    if (mask.invert) {
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(1, `rgba(255,255,255,${mOp.toFixed(2)})`);
    } else {
      grad.addColorStop(0, `rgba(255,255,255,${mOp.toFixed(2)})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
    }
    mctx.fillStyle = grad;
    mctx.fillRect(0, 0, w, h);
  } else {
    if (featherPx > 0.5) {
      mctx.filter = `blur(${featherPx.toFixed(1)}px)`;
    }
    mctx.fillStyle = `rgba(255,255,255,${mOp.toFixed(2)})`;
    mctx.beginPath();
    if (mask.invert) {
      mctx.rect(0, 0, w, h);
    }
    traceAdvancedMaskGeometry(
      mctx,
      mask.shape,
      cx,
      cy,
      mw,
      mh,
      mRot,
      mask.polygonPoints,
      mask.freeformPoints,
    );
    mctx.fill(mask.invert ? "evenodd" : "nonzero");
  }
  mctx.restore();

  sctx.save();
  sctx.globalCompositeOperation = "destination-in";
  sctx.drawImage(maskCanvas, 0, 0);
  sctx.restore();
}

export function renderVideoEditorFrame(options: RenderEditorFrameOptions): void {
  const {
    ctx,
    project,
    timeSec,
    mediaMap,
    selectedClipIds,
    showSelectionOverlay,
    showSafeGuides,
    outLayerBounds,
  } = options;
  if (outLayerBounds) outLayerBounds.length = 0;

  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  const pw = project.canvasWidth || 1920;
  const ph = project.canvasHeight || 1080;
  const renderScaleX = cw / pw;
  const renderScaleY = ch / ph;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.scale(renderScaleX, renderScaleY);

  const assetById = new Map<string, MediaAsset>();
  for (const asset of project.assets) assetById.set(asset.id, asset);

  const activeLayers = resolveActiveVisualLayers(project.tracks, project.clips, timeSec);

  // Module 14: Render Canvas Background (Solid / Gradient / Image / Video / Blurred / Transparent)
  drawCanvasBackground(ctx, project, timeSec, pw, ph, mediaMap, activeLayers);

  for (const { clip } of activeLayers) {
    const localTimeSec = Math.max(0, timeSec - clip.startTime);
    const t = clip.transform;
    const imgStyle = clip.imageStyle;
    const kfs = clip.keyframes;
    const trans = computeTransitionState(clip, timeSec);

    // Module 5: Ken Burns evaluation
    const kb = evaluateKenBurnsTransform(t, imgStyle, localTimeSec, clip.duration);

    // Module 7: Keyframe property overrides
    const posX = evaluateKeyframeProperty(kfs, "positionX", localTimeSec, kb.positionX);
    const posY = evaluateKeyframeProperty(kfs, "positionY", localTimeSec, kb.positionY);
    const scaleX = evaluateKeyframeProperty(kfs, "scaleX", localTimeSec, kb.scaleX);
    const scaleY = evaluateKeyframeProperty(kfs, "scaleY", localTimeSec, kb.scaleY);
    const rotation = evaluateKeyframeProperty(kfs, "rotation", localTimeSec, t.rotation);
    const baseOpacity = evaluateKeyframeProperty(kfs, "opacity", localTimeSec, t.opacity);
    const kfBlur = kfs?.some((k) => k.property === "blur")
      ? evaluateKeyframeProperty(kfs, "blur", localTimeSec, 0)
      : undefined;
    const kfBrightness = kfs?.some((k) => k.property === "brightness")
      ? evaluateKeyframeProperty(kfs, "brightness", localTimeSec, clip.colorGrade?.brightness ?? 0)
      : undefined;
    const kfContrast = kfs?.some((k) => k.property === "contrast")
      ? evaluateKeyframeProperty(kfs, "contrast", localTimeSec, clip.colorGrade?.contrast ?? 0)
      : undefined;
    const kfSaturation = kfs?.some((k) => k.property === "saturation")
      ? evaluateKeyframeProperty(kfs, "saturation", localTimeSec, clip.colorGrade?.saturation ?? 0)
      : undefined;
    const kfEffectMul = kfs?.some((k) => k.property === "effectIntensity")
      ? evaluateKeyframeProperty(kfs, "effectIntensity", localTimeSec, 1)
      : 1;
    const maskScale = evaluateKeyframeProperty(kfs, "maskScale", localTimeSec, imgStyle?.maskScale ?? 1);
    const maskFeather = evaluateKeyframeProperty(
      kfs,
      "maskFeather",
      localTimeSec,
      imgStyle?.maskFeather ?? 0,
    );
    const maskOffsetX = evaluateKeyframeProperty(
      kfs,
      "maskOffsetX",
      localTimeSec,
      imgStyle?.maskOffsetX ?? 0,
    );
    const maskOffsetY = evaluateKeyframeProperty(
      kfs,
      "maskOffsetY",
      localTimeSec,
      imgStyle?.maskOffsetY ?? 0,
    );

    // Module 11: Advanced Mask keyframe evaluation
    const advMask = clip.mask;
    const mX = evaluateKeyframeProperty(kfs, "maskX", localTimeSec, advMask?.x ?? 0);
    const mY = evaluateKeyframeProperty(kfs, "maskY", localTimeSec, advMask?.y ?? 0);
    const mW = evaluateKeyframeProperty(kfs, "maskWidth", localTimeSec, advMask?.width ?? 0.72);
    const mH = evaluateKeyframeProperty(kfs, "maskHeight", localTimeSec, advMask?.height ?? 0.72);
    const mRot = evaluateKeyframeProperty(kfs, "maskRotation", localTimeSec, advMask?.rotation ?? 0);
    const mExp = evaluateKeyframeProperty(kfs, "maskExpansion", localTimeSec, advMask?.expansion ?? 0);
    const mOp = evaluateKeyframeProperty(kfs, "maskOpacity", localTimeSec, advMask?.opacity ?? 1);
    const advFeather = kfs?.some((k) => k.property === "maskFeather")
      ? evaluateKeyframeProperty(kfs, "maskFeather", localTimeSec, advMask?.feather ?? 0)
      : (advMask?.feather ?? 0);

    const comp = clip.compositing;
    const alphaChannelMul = Math.max(0, Math.min(1, comp?.alphaChannel ?? 1));
    const combinedOpacity = Math.max(0, Math.min(1, baseOpacity * trans.alphaMul * alphaChannelMul));
    if (combinedOpacity <= 0.002 && !(showSelectionOverlay && selectedClipIds?.has(clip.id))) {
      continue;
    }

    ctx.save();

    // Directional wipe transition clip
    if (trans.wipeProgress !== null) {
      const wp = Math.max(0, Math.min(1, trans.wipeProgress));
      ctx.beginPath();
      if (trans.wipeDirection === "right") ctx.rect(pw * (1 - wp), 0, pw * wp, ph);
      else if (trans.wipeDirection === "up") ctx.rect(0, 0, pw, ph * wp);
      else if (trans.wipeDirection === "down") ctx.rect(0, ph * (1 - wp), pw, ph * wp);
      else ctx.rect(0, 0, pw * wp, ph);
      ctx.clip();
    }

    // Circle iris mask transition
    if (trans.maskCircleProgress !== null) {
      const maxR = Math.hypot(pw, ph) * 0.55;
      ctx.beginPath();
      ctx.arc(pw / 2, ph / 2, maxR * Math.max(0, Math.min(1, trans.maskCircleProgress)), 0, Math.PI * 2);
      ctx.clip();
    }

    // Custom shape transitions (diagonal, clock, blinds, barn door, split screen, diamond/heart/star iris)
    if (trans.customClipShape) {
      const cp = Math.max(0, Math.min(1, trans.customClipProgress));
      ctx.beginPath();
      switch (trans.customClipShape) {
        case "diagonal": {
          const span = (pw + ph) * cp;
          ctx.moveTo(0, 0);
          ctx.lineTo(span, 0);
          ctx.lineTo(0, span);
          ctx.closePath();
          break;
        }
        case "clock": {
          const maxR = Math.hypot(pw, ph) * 0.6;
          ctx.moveTo(pw / 2, ph / 2);
          ctx.arc(pw / 2, ph / 2, maxR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cp);
          ctx.closePath();
          break;
        }
        case "blinds": {
          const slats = 8;
          const sh = ph / slats;
          for (let i = 0; i < slats; i++) {
            ctx.rect(0, i * sh, pw, sh * cp);
          }
          break;
        }
        case "barn_door": {
          const openW = pw * cp;
          ctx.rect((pw - openW) / 2, 0, openW, ph);
          break;
        }
        case "split_screen": {
          ctx.rect(0, 0, pw * cp, ph / 2);
          ctx.rect(pw * (1 - cp), ph / 2, pw * cp, ph / 2);
          break;
        }
        case "diamond": {
          const rx = (pw + ph) * 0.65 * cp;
          const ry = (pw + ph) * 0.65 * cp;
          ctx.moveTo(pw / 2, ph / 2 - ry);
          ctx.lineTo(pw / 2 + rx, ph / 2);
          ctx.lineTo(pw / 2, ph / 2 + ry);
          ctx.lineTo(pw / 2 - rx, ph / 2);
          ctx.closePath();
          break;
        }
        case "heart": {
          const s = Math.max(pw, ph) * 0.85 * cp;
          const hx = pw / 2;
          const hy = ph / 2;
          ctx.moveTo(hx, hy + s * 0.7);
          ctx.bezierCurveTo(hx - s * 1.35, hy + s * 0.05, hx - s * 1.1, hy - s * 1.0, hx, hy - s * 0.3);
          ctx.bezierCurveTo(hx + s * 1.1, hy - s * 1.0, hx + s * 1.35, hy + s * 0.05, hx, hy + s * 0.7);
          ctx.closePath();
          break;
        }
        case "star": {
          const outer = Math.hypot(pw, ph) * 0.75 * cp;
          const inner = outer * 0.44;
          for (let i = 0; i < 10; i++) {
            const ang = -Math.PI / 2 + (i * Math.PI) / 5;
            const rad = i % 2 === 0 ? outer : inner;
            const px = pw / 2 + Math.cos(ang) * rad;
            const py = ph / 2 + Math.sin(ang) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          break;
        }
      }
      ctx.clip();
    }

    const gradeActive = isColorGradingActive(clip.colorGrade);
    const filterStr = buildFilterString({
      effects: clip.effects,
      localTimeSec,
      extraBlurPx: trans.blurPx,
      kfBlur,
      kfBrightness: gradeActive ? undefined : kfBrightness,
      kfContrast: gradeActive ? undefined : kfContrast,
      kfSaturation: gradeActive ? undefined : kfSaturation,
      kfEffectMul,
    });

    const anchorX = Math.max(0, Math.min(1, t.anchorX));
    const anchorY = Math.max(0, Math.min(1, t.anchorY));
    const cx = pw / 2 + posX + (trans.offsetXNorm + trans.shakeOffsetX) * pw;
    const cy = ph / 2 + posY + (trans.offsetYNorm + trans.shakeOffsetY) * ph;

    ctx.translate(cx, cy);
    if (trans.skewYRad !== 0) {
      ctx.transform(1, Math.tan(trans.skewYRad), 0, 1, 0, 0);
    }
    ctx.rotate(((rotation + trans.rotationDeg) * Math.PI) / 180);
    ctx.scale(
      (t.flipH ? -1 : 1) * scaleX * trans.scaleMul * trans.perspectiveScaleX,
      (t.flipV ? -1 : 1) * scaleY * trans.scaleMul,
    );
    ctx.globalAlpha = combinedOpacity;
    ctx.globalCompositeOperation = blendModeToCompositeOp(comp?.blendMode);
    if (comp?.dropShadowEnabled) {
      ctx.shadowColor = comp.dropShadowColor || "#000000";
      ctx.shadowBlur = Math.max(0, comp.dropShadowBlur);
      ctx.shadowOffsetX = comp.dropShadowX;
      ctx.shadowOffsetY = comp.dropShadowY;
    } else if (comp?.glowEnabled) {
      ctx.shadowColor = comp.glowColor || "#38bdf8";
      ctx.shadowBlur = Math.max(2, comp.glowBlur * Math.max(0.2, comp.glowIntensity));
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    }
    ctx.filter = filterStr;

    let boxW = pw;
    let boxH = ph;
    let anchorOffX = 0;
    let anchorOffY = 0;

    if (clip.kind === "text") {
      const measured = drawTextLayer(ctx, clip, pw, localTimeSec);
      boxW = measured.boxW;
      boxH = measured.boxH;
    } else if (clip.particle) {
      boxW = pw;
      boxH = ph;
      anchorOffX = (anchorX - 0.5) * boxW;
      anchorOffY = (anchorY - 0.5) * boxH;
      ctx.translate(-anchorOffX, -anchorOffY);
      ctx.filter = "none";
      drawParticleOverlay(ctx, clip.particle, boxW, boxH, localTimeSec);
    } else {
      const asset = clip.assetId ? assetById.get(clip.assetId) : undefined;
      const entry = clip.assetId ? mediaMap.get(clip.assetId) : undefined;
      const isMissing = !asset || asset.missing || !entry || !entry.ready;

      if (isMissing) {
        boxW = pw * 0.6;
        boxH = ph * 0.6;
        anchorOffX = (anchorX - 0.5) * boxW;
        anchorOffY = (anchorY - 0.5) * boxH;
        ctx.translate(-anchorOffX, -anchorOffY);
        ctx.filter = "none";
        const isTemplateSlot = Boolean(clip.templatePlaceholder && !clip.assetId);
        drawMissingPlaceholder(
          ctx,
          boxW,
          boxH,
          isTemplateSlot ? clip.templatePlaceholder!.label : (asset?.name ?? clip.label),
          isTemplateSlot,
        );
      } else {
        const el = entry.element;
        const naturalW =
          entry.kind === "video"
            ? (el as HTMLVideoElement).videoWidth || asset.width || pw
            : (el as HTMLImageElement).naturalWidth || asset.width || pw;
        const naturalH =
          entry.kind === "video"
            ? (el as HTMLVideoElement).videoHeight || asset.height || ph
            : (el as HTMLImageElement).naturalHeight || asset.height || ph;

        const cTop = Math.max(0, Math.min(45, t.cropTop)) / 100;
        const cRight = Math.max(0, Math.min(45, t.cropRight)) / 100;
        const cBottom = Math.max(0, Math.min(45, t.cropBottom)) / 100;
        const cLeft = Math.max(0, Math.min(45, t.cropLeft)) / 100;

        const sx = naturalW * cLeft;
        const sy = naturalH * cTop;
        const sw = Math.max(1, naturalW * (1 - cLeft - cRight));
        const sh = Math.max(1, naturalH * (1 - cTop - cBottom));

        const srcAspect = sw / sh;
        const canvasAspect = pw / ph;

        if (t.fitMode === "cover") {
          if (srcAspect > canvasAspect) {
            boxH = ph;
            boxW = ph * srcAspect;
          } else {
            boxW = pw;
            boxH = pw / srcAspect;
          }
        } else {
          if (srcAspect > canvasAspect) {
            boxW = pw;
            boxH = pw / srcAspect;
          } else {
            boxH = ph;
            boxW = ph * srcAspect;
          }
        }

        anchorOffX = (anchorX - 0.5) * boxW;
        anchorOffY = (anchorY - 0.5) * boxH;
        ctx.translate(-anchorOffX, -anchorOffY);

        // Module 5: Shadow behind image frame
        if (imgStyle?.shadowEnabled) {
          ctx.save();
          ctx.shadowColor = imgStyle.shadowColor || "#000000";
          ctx.shadowBlur = Math.max(0, imgStyle.shadowBlur);
          ctx.shadowOffsetX = imgStyle.shadowOffsetX;
          ctx.shadowOffsetY = imgStyle.shadowOffsetY;
          ctx.fillStyle = "rgba(0,0,0,0.01)";
          traceMaskPath(
            ctx,
            imgStyle.maskShape,
            boxW,
            boxH,
            maskScale,
            maskOffsetX,
            maskOffsetY,
            imgStyle.cornerRadius,
          );
          ctx.fill();
          ctx.restore();
        }

        // Clip region for Corner Radius / Mask
        const maskShape = imgStyle?.maskShape ?? "none";
        const useClip = maskShape !== "none" || (imgStyle?.cornerRadius ?? 0) > 0;
        ctx.save();
        if (useClip) {
          traceMaskPath(
            ctx,
            maskShape,
            boxW,
            boxH,
            maskScale,
            maskOffsetX,
            maskOffsetY,
            imgStyle?.cornerRadius ?? 0,
          );
          ctx.clip();
        }

        // Module 8 Color Grading + Module 11 Chroma/Luma Keying + Advanced Masking on scratch canvas
        const keyingActive = isKeyingActive(comp?.chromaKey, comp?.lumaKey);
        const advMaskActive = Boolean(advMask && advMask.shape !== "none");
        let drawSource: CanvasImageSource = el;
        let drawRect = { sx, sy, sw, sh };

        if ((gradeActive && clip.colorGrade) || keyingActive || advMaskActive) {
          const sc = getScratchCanvas(Math.min(640, boxW), Math.min(640, boxH), false);
          const sctx = sc?.getContext("2d", { willReadFrequently: true });
          if (sc && sctx) {
            sctx.clearRect(0, 0, sc.width, sc.height);
            sctx.drawImage(el, sx, sy, sw, sh, 0, 0, sc.width, sc.height);

            if ((gradeActive && clip.colorGrade) || keyingActive) {
              const imgData = sctx.getImageData(0, 0, sc.width, sc.height);
              if (gradeActive && clip.colorGrade) {
                applyColorGradingToBuffer(
                  imgData.data,
                  sc.width,
                  sc.height,
                  clip.colorGrade,
                  {
                    brightness: kfBrightness,
                    contrast: kfContrast,
                    saturation: kfSaturation,
                  },
                  localTimeSec,
                );
              }
              if (keyingActive) {
                applyChromaAndLumaKeyToBuffer(imgData.data, comp?.chromaKey, comp?.lumaKey);
              }
              sctx.putImageData(imgData, 0, 0);
            }

            if (advMaskActive && advMask) {
              applyAdvancedMaskToCanvas(sc, advMask, mX, mY, mW, mH, mRot, mExp, mOp, advFeather);
            }

            if (gradeActive && clip.colorGrade?.beforeAfterEnabled) {
              const split = Math.max(0.05, Math.min(0.95, clip.colorGrade.beforeAfterSplit));
              const splitX = -boxW / 2 + boxW * split;
              // Draw original on left half
              ctx.save();
              ctx.beginPath();
              ctx.rect(-boxW / 2, -boxH / 2, boxW * split, boxH);
              ctx.clip();
              try {
                ctx.drawImage(el, sx, sy, sw, sh, -boxW / 2, -boxH / 2, boxW, boxH);
              } catch {
                // ignore
              }
              ctx.restore();
              // Draw processed on right half
              ctx.save();
              ctx.beginPath();
              ctx.rect(splitX, -boxH / 2, boxW * (1 - split), boxH);
              ctx.clip();
              ctx.drawImage(sc, 0, 0, sc.width, sc.height, -boxW / 2, -boxH / 2, boxW, boxH);
              ctx.restore();
              // Divider line + subtle Before/After badges
              ctx.save();
              ctx.filter = "none";
              ctx.shadowBlur = 0;
              ctx.strokeStyle = "#fbbf24";
              ctx.lineWidth = Math.max(2, boxW * 0.0025);
              ctx.beginPath();
              ctx.moveTo(splitX, -boxH / 2);
              ctx.lineTo(splitX, boxH / 2);
              ctx.stroke();

              const badgeFontPx = Math.max(12, Math.round(boxH * 0.028));
              ctx.font = `700 ${badgeFontPx}px Inter, system-ui, sans-serif`;
              ctx.textBaseline = "middle";
              const padX = badgeFontPx * 0.55;
              const badgeH = badgeFontPx * 1.5;
              const badgeY = -boxH / 2 + badgeFontPx * 1.3;
              const drawTag = (label: string, alignRight: boolean) => {
                const tw = ctx.measureText(label).width;
                const bw = tw + padX * 2;
                const bx = alignRight ? splitX - bw - 8 : splitX + 8;
                ctx.fillStyle = "rgba(9, 9, 11, 0.72)";
                ctx.fillRect(bx, badgeY - badgeH / 2, bw, badgeH);
                ctx.fillStyle = alignRight ? "#e4e4e7" : "#fbbf24";
                ctx.textAlign = "left";
                ctx.fillText(label, bx + padX, badgeY);
              };
              drawTag("BEFORE", true);
              drawTag("AFTER", false);
              ctx.restore();
            } else {
              try {
                ctx.drawImage(sc, 0, 0, sc.width, sc.height, -boxW / 2, -boxH / 2, boxW, boxH);
              } catch {
                // ignore
              }
            }
            drawSource = sc;
            drawRect = { sx: 0, sy: 0, sw: sc.width, sh: sc.height };
          }
        } else {
          try {
            ctx.drawImage(el, sx, sy, sw, sh, -boxW / 2, -boxH / 2, boxW, boxH);
          } catch {
            // ignore transient seek
          }
        }

        // Mask feather soft edge overlay
        if (maskShape !== "none" && maskFeather > 1) {
          ctx.save();
          ctx.filter = "none";
          const outer = Math.min(boxW, boxH) * 0.55 * maskScale;
          const inner = Math.max(1, outer * (1 - Math.min(0.85, maskFeather / 110)));
          const grad = ctx.createRadialGradient(
            maskOffsetX * boxW,
            maskOffsetY * boxH,
            inner,
            maskOffsetX * boxW,
            maskOffsetY * boxH,
            outer,
          );
          grad.addColorStop(0, "rgba(0,0,0,0)");
          grad.addColorStop(1, project.backgroundColor || "#09090b");
          ctx.fillStyle = grad;
          ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);
          ctx.restore();
        }

        // Module 8 Color Grade vignette
        if (gradeActive && (clip.colorGrade?.vignette ?? 0) > 0.01) {
          ctx.save();
          ctx.filter = "none";
          const outer = Math.hypot(boxW, boxH) * 0.62;
          const grad = ctx.createRadialGradient(0, 0, outer * 0.25, 0, 0, outer);
          grad.addColorStop(0, "rgba(0,0,0,0)");
          grad.addColorStop(
            1,
            `rgba(0,0,0,${Math.min(0.92, (clip.colorGrade?.vignette ?? 0) * 0.88).toFixed(2)})`,
          );
          ctx.fillStyle = grad;
          ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);
          ctx.restore();
        }

        // Module 9: Procedural 20 Video Effects
        ctx.filter = "none";
        drawProceduralVisualEffects(
          ctx,
          clip.effects,
          boxW,
          boxH,
          localTimeSec,
          kfEffectMul,
          drawSource,
          drawRect,
        );

        // Transition glitch slices
        if (trans.glitchAmount > 0.05) {
          drawProceduralVisualEffects(
            ctx,
            [{ id: "_tr_g", type: "glitch", label: "Glitch", enabled: true, intensity: trans.glitchAmount, param: 12 }],
            boxW,
            boxH,
            localTimeSec,
            1,
            drawSource,
            drawRect,
          );
        }

        ctx.restore(); // end mask/corner clip

        // Module 5: Frame border
        if ((imgStyle?.borderWidth ?? 0) > 0) {
          ctx.save();
          ctx.filter = "none";
          traceMaskPath(
            ctx,
            maskShape,
            boxW,
            boxH,
            maskScale,
            maskOffsetX,
            maskOffsetY,
            imgStyle?.cornerRadius ?? 0,
          );
          ctx.strokeStyle = imgStyle?.borderColor || "#ffffff";
          ctx.lineWidth = imgStyle?.borderWidth ?? 0;
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Export exact layer bounds for interactive on-canvas drag/resize/rotate gizmo
    if (outLayerBounds) {
      outLayerBounds.push({
        clipId: clip.id,
        kind: clip.kind,
        cx,
        cy,
        boxW,
        boxH,
        scaleX,
        scaleY,
        rotationDeg: rotation,
        anchorOffX,
        anchorOffY,
      });
    }

    ctx.filter = "none";
    if (showSelectionOverlay && selectedClipIds?.has(clip.id)) {
      ctx.globalAlpha = 1;
      drawSelectionBox(ctx, boxW, boxH, anchorOffX, anchorOffY, 1 / Math.max(0.25, renderScaleX));
    }

    ctx.restore();

    if (trans.pixelDissolveAmount > 0.05) {
      const step = Math.max(24, Math.round(Math.min(pw, ph) / 14));
      ctx.save();
      ctx.fillStyle = project.backgroundColor || "#09090b";
      for (let y = 0; y < ph; y += step) {
        for (let x = 0; x < pw; x += step) {
          if (deterministicRand(x * 0.13 + y * 0.29) < trans.pixelDissolveAmount) {
            ctx.fillRect(x, y, step + 1, step + 1);
          }
        }
      }
      ctx.restore();
    }
    if (trans.rgbGlitchAmount > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = `rgba(239, 68, 68, ${(trans.rgbGlitchAmount * 0.28).toFixed(2)})`;
      ctx.fillRect(-14 * trans.rgbGlitchAmount, 0, pw, ph);
      ctx.fillStyle = `rgba(56, 189, 248, ${(trans.rgbGlitchAmount * 0.28).toFixed(2)})`;
      ctx.fillRect(14 * trans.rgbGlitchAmount, 0, pw, ph);
      ctx.restore();
    }

    // Full-frame transition overlays (Fade Black/White, Flash, Light Leak, Film Burn)
    if (trans.overlayColor && trans.overlayAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = trans.overlayAlpha;
      ctx.fillStyle = trans.overlayColor;
      ctx.fillRect(0, 0, pw, ph);
      ctx.restore();
    }
    if (trans.lightLeakAlpha > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const grad = ctx.createLinearGradient(0, 0, pw, ph);
      grad.addColorStop(0, `rgba(255, 175, 70, ${trans.lightLeakAlpha.toFixed(2)})`);
      grad.addColorStop(0.5, `rgba(255, 90, 120, ${(trans.lightLeakAlpha * 0.6).toFixed(2)})`);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, pw, ph);
      ctx.restore();
    }
    if (trans.filmBurnProgress !== null && trans.filmBurnProgress > 0.01) {
      const bp = trans.filmBurnProgress;
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const grad = ctx.createRadialGradient(pw * 0.72, ph * 0.28, 0, pw * 0.72, ph * 0.28, Math.hypot(pw, ph) * 0.75 * bp);
      grad.addColorStop(0, `rgba(255, 240, 180, ${Math.min(1, bp * 1.1).toFixed(2)})`);
      grad.addColorStop(0.45, `rgba(255, 105, 15, ${(bp * 0.85).toFixed(2)})`);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, pw, ph);
      ctx.restore();
    }
  }

  // Module 14: Canvas Border + Safe Area + Center Guides + Grid Guides
  const cd = project.canvasDisplay;
  if (cd && cd.borderWidth > 0) {
    ctx.save();
    ctx.strokeStyle = cd.borderColor || "#38bdf8";
    ctx.lineWidth = cd.borderWidth;
    ctx.strokeRect(cd.borderWidth / 2, cd.borderWidth / 2, pw - cd.borderWidth, ph - cd.borderWidth);
    ctx.restore();
  }

  const drawSafe = Boolean(showSafeGuides || cd?.safeArea);
  const drawGrid = Boolean(cd?.gridGuides);
  const drawCenter = Boolean(showSafeGuides || cd?.centerGuides);

  if (drawGrid) {
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = Math.max(1, 1 / Math.max(0.2, renderScaleX));
    for (let i = 1; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo((pw * i) / 3, 0);
      ctx.lineTo((pw * i) / 3, ph);
      ctx.moveTo(0, (ph * i) / 3);
      ctx.lineTo(pw, (ph * i) / 3);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (drawSafe) {
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
    ctx.lineWidth = Math.max(1.5, 1.5 / Math.max(0.2, renderScaleX));
    ctx.setLineDash([10, 10]);
    ctx.strokeRect(pw * 0.05, ph * 0.05, pw * 0.9, ph * 0.9);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
    ctx.strokeRect(pw * 0.1, ph * 0.1, pw * 0.8, ph * 0.8);
    ctx.setLineDash([]);
    ctx.restore();
  }

  if (drawCenter) {
    ctx.save();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.35)";
    ctx.lineWidth = Math.max(1.5, 1.5 / Math.max(0.2, renderScaleX));
    ctx.beginPath();
    ctx.moveTo(pw / 2, 0);
    ctx.lineTo(pw / 2, ph);
    ctx.moveTo(0, ph / 2);
    ctx.lineTo(pw, ph / 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

const lastPausedVideoSeekTarget = new WeakMap<HTMLVideoElement, number>();

export function syncVideoElementsToTimeline(params: {
  project: VideoEditorProject;
  timeSec: number;
  isPlaying: boolean;
  mediaMap: Map<string, EditorMediaElementEntry>;
}): void {
  const { project, timeSec, isPlaying, mediaMap } = params;
  const activeLayers = resolveActiveVisualLayers(project.tracks, project.clips, timeSec);
  const activeByAsset = new Map<string, EditorClip>();

  for (const { clip } of activeLayers) {
    if (clip.kind === "video" && clip.assetId) {
      activeByAsset.set(clip.assetId, clip);
    }
  }

  for (const [assetId, entry] of mediaMap.entries()) {
    if (entry.kind !== "video") continue;
    const video = entry.element as HTMLVideoElement;
    video.muted = true;

    const clip = activeByAsset.get(assetId);
    if (!clip || !entry.ready) {
      if (!video.paused) video.pause();
      lastPausedVideoSeekTarget.delete(video);
      continue;
    }

    const resolved = resolveAdvancedClipSourceTime(clip, timeSec);
    const maxDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : resolved.sourceTimeSec;
    const clampedTarget = Math.max(0, Math.min(Math.max(0, maxDur - 0.01), resolved.sourceTimeSec));

    if (clip.playback.freezeFrame || clip.playback.reverse || !isPlaying) {
      if (!video.paused) video.pause();
      const prevTarget = lastPausedVideoSeekTarget.get(video);
      const targetChanged = prevTarget === undefined || Math.abs(prevTarget - clampedTarget) > 0.005;
      const diff = Math.abs(video.currentTime - clampedTarget);
      if (targetChanged && diff > 0.025 && !video.seeking) {
        lastPausedVideoSeekTarget.set(video, clampedTarget);
        try {
          video.currentTime = clampedTarget;
        } catch {
          // ignore
        }
      }
    } else {
      lastPausedVideoSeekTarget.delete(video);
      const rate = Math.max(0.1, Math.min(6, resolved.instantaneousSpeed || 1));
      if (Math.abs(video.playbackRate - rate) > 0.02) {
        video.playbackRate = rate;
      }
      const diff = Math.abs(video.currentTime - clampedTarget);
      if (diff > 0.2 && !video.seeking) {
        try {
          video.currentTime = clampedTarget;
        } catch {
          // ignore
        }
      }
      if (video.paused) {
        void video.play().catch(() => {});
      }
    }
  }
}
