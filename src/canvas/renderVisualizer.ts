import { BG_PRESETS, FONT_OPTIONS } from "../constants/presets";
import { THEME_ACCENTS } from "../constants/themes";
import type { FontOption, LyricLine, ParticleType, StudioState } from "../types/studio";
import {
  computeWordSchedule,
  findActiveLyricIndex,
  getActiveWordIndex,
  getLyricLineEndTime,
  getLyricLineProgress,
  isLyricLineActiveWindow,
} from "../utils/lrc";
import {
  type BeatMotionTransform,
  type BeatOnsetState,
  computeBgBeatTransform,
  computeCoverRect,
  computeLogoBeatTransform,
  createBeatOnsetState,
  ensureReadableTextColor,
  extractBandEnergy,
  rgbaString,
  samplePaletteColor,
  updateBeatOnsetDetector,
} from "../utils/visualizerMath";
import { drawSocialBadgesOnCanvas } from "../utils/socialBadges";

interface Particle {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  speedX: number;
  alpha: number;
  twinklePhase: number;
  colorStop: number;
}

export interface RenderInput {
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  width: number;
  height: number;
  timeSec: number;
  elapsedSec: number;
  isPlaying: boolean;
  freqData: Uint8Array;
  beatFreqData?: Uint8Array;
  timeData: Uint8Array;
  state: StudioState;
  lyrics: LyricLine[];
  bgImageEl: HTMLImageElement | null;
  bgVideoEl: HTMLVideoElement | null;
  logoImageEl: HTMLImageElement | null;
}

function getFontFamily(option: FontOption): string {
  return (
    FONT_OPTIONS.find((f) => f.id === option)?.canvasFamily ??
    '"Plus Jakarta Sans", sans-serif'
  );
}

export class VisualizerRenderer {
  private particles: Particle[] = [];
  private grainCanvas: HTMLCanvasElement | null = null;
  private bgCacheCanvas: HTMLCanvasElement | null = null;
  private bgCacheKey = "";
  private presetImageCache = new Map<string, HTMLImageElement>();
  private lastValidCustomImg: HTMLImageElement | null = null;
  private ledPeaks = new Float32Array(48);
  private smoothBass = 0;
  private smoothMid = 0;
  private smoothVocal = 0;
  private smoothTreble = 0;
  private vinylAngle = 0;
  private sphereAngle = 0;
  private lastElapsed = 0;
  private lastLyricId = "";
  private lyricChangeElapsed = 0;
  private beatState: BeatOnsetState = createBeatOnsetState();
  private beatImpulse = 0;
  private snareImpulse = 0;
  private beatPolarity = 1;
  private lastBgBeatMode = "";
  private lastLogoBeatMode = "";
  private previewImpulse = 0;
  private shockwaves: Array<{ radius: number; alpha: number; color: string; width: number }> = [];
  private activeBgBeat: BeatMotionTransform = {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    rotationRad: 0,
    flashAlpha: 0,
  };
  private activeLogoBeat: BeatMotionTransform = {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    rotationRad: 0,
    flashAlpha: 0,
  };

  public getMeterLevels(): { bass: number; vocal: number; treble: number } {
    return {
      bass: Math.max(0, Math.min(1, this.smoothBass)),
      vocal: Math.max(0, Math.min(1, this.smoothVocal)),
      treble: Math.max(0, Math.min(1, this.smoothTreble)),
    };
  }

  constructor() {
    this.seedParticles(220);
    this.preloadPresetImages();
  }

  public getPresetImages(): Map<string, HTMLImageElement> {
    return this.presetImageCache;
  }

  public clearCustomBgCache(): void {
    this.lastValidCustomImg = null;
    this.bgCacheKey = "";
  }

  private preloadPresetImages(): void {
    if (typeof Image === "undefined") return;
    for (const preset of BG_PRESETS) {
      if (preset.imageUrl) {
        const img = new Image();
        img.crossOrigin = "anonymous";
        let retried = false;
        img.onerror = () => {
          if (retried || !preset.imageUrl || preset.imageUrl.startsWith("data:")) return;
          retried = true;
          const sep = preset.imageUrl.includes("?") ? "&" : "?";
          img.src = `${preset.imageUrl}${sep}retry=1`;
        };
        img.src = preset.imageUrl;
        this.presetImageCache.set(preset.id, img);
      }
    }
  }

  private seedParticles(count: number): void {
    this.particles = [];
    for (let i = 0; i < count; i += 1) {
      const seed = (i + 1) * 9301 + 49297;
      const randA = ((seed * 1.13) % 233280) / 233280;
      const randB = ((seed * 2.71 + i * 17) % 233280) / 233280;
      const randC = ((seed * 3.47 + i * 31) % 233280) / 233280;
      this.particles.push({
        x: randA,
        y: randB,
        radius: 1.0 + randC * 3.2,
        speedY: 0.012 + randB * 0.032,
        speedX: (randA - 0.5) * 0.016,
        alpha: 0.22 + randC * 0.68,
        twinklePhase: randA * Math.PI * 2,
        colorStop: randC,
      });
    }
  }

  private ensureGrainCanvas(): HTMLCanvasElement | null {
    if (this.grainCanvas) return this.grainCanvas;
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = 240;
    c.height = 240;
    const gctx = c.getContext("2d");
    if (!gctx) return null;
    const imgData = gctx.createImageData(c.width, c.height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 28;
    }
    gctx.putImageData(imgData, 0, 0);
    this.grainCanvas = c;
    return c;
  }

  public render(input: RenderInput): void {
    const {
      ctx: rawCtx,
      width,
      height,
      timeSec,
      elapsedSec,
      isPlaying,
      freqData,
      beatFreqData,
      timeData,
      state,
      lyrics,
      bgImageEl,
      bgVideoEl,
      logoImageEl,
    } = input;
    const ctx = rawCtx as CanvasRenderingContext2D;

    const dt = Math.max(0.001, Math.min(0.1, elapsedSec - this.lastElapsed || 0.016));
    this.lastElapsed = elapsedSec;
    const scale = Math.min(width, height) / 1080;

    // Prefer dedicated pre-volume low-smoothing beat spectrum for bass/kick reactivity
    const transientFreq = beatFreqData && beatFreqData.length > 0 ? beatFreqData : freqData;
    const beatSens = Math.max(0.5, Math.min(2.5, state.beatSensitivity ?? 1.15));

    let rawBass = extractBandEnergy(freqData, 0, 0.14, state.bassSensitivity);
    let rawMid = extractBandEnergy(freqData, 0.14, 0.45, 1.0);
    // Vocal band (~300Hz–3400Hz approximate bin window for typical 44.1/48kHz audio)
    let rawVocal = extractBandEnergy(freqData, 0.06, 0.34, state.lyricVocalSensitivity);
    let rawTreble = extractBandEnergy(freqData, 0.45, 0.9, state.trebleSensitivity);

    if (!isPlaying && rawBass < 0.02) {
      const idleWave = 0.5 + 0.5 * Math.sin(elapsedSec * 1.15);
      rawBass = 0.08 + idleWave * 0.06 * state.bassSensitivity;
      rawMid = 0.08 + 0.05 * Math.sin(elapsedSec * 0.85 + 1.2);
      rawVocal = 0.0; // Stay quiet while paused so vocal gate reflects real audio
      rawTreble = 0.05 + 0.03 * Math.sin(elapsedSec * 1.6 + 2.4);
    }

    const alphaSmooth = Math.max(0.05, 1 - state.smoothing * 0.92);
    const vocalSmooth = 0.34; // Snappier vocal response for per-word reactivity
    this.smoothBass += (rawBass - this.smoothBass) * alphaSmooth;
    this.smoothMid += (rawMid - this.smoothMid) * alphaSmooth;
    this.smoothVocal += (rawVocal - this.smoothVocal) * vocalSmooth;
    this.smoothTreble += (rawTreble - this.smoothTreble) * alphaSmooth;

    const effectiveBgBeatMode = state.bassPulseBackground
      ? (state.bgBeatMotion || "pulse")
      : "none";
    const effectiveLogoBeatMode = state.bassPulseLogo
      ? (state.logoBeatMotion || "pulse")
      : "none";

    // Trigger an immediate visual preview kick whenever user switches motion modes
    if (effectiveBgBeatMode !== this.lastBgBeatMode) {
      if (this.lastBgBeatMode !== "" && effectiveBgBeatMode !== "none") {
        this.previewImpulse = 0.95;
        this.beatState.beatPolarity = -this.beatState.beatPolarity;
      }
      this.lastBgBeatMode = effectiveBgBeatMode;
    }
    if (effectiveLogoBeatMode !== this.lastLogoBeatMode) {
      if (this.lastLogoBeatMode !== "" && effectiveLogoBeatMode !== "none") {
        this.previewImpulse = 0.95;
        this.beatState.beatPolarity = -this.beatState.beatPolarity;
      }
      this.lastLogoBeatMode = effectiveLogoBeatMode;
    }

    // Real-time adaptive dual-EMA + spectral-flux kick/snare detector
    // Uses transientFreq (pre-volume, smoothing=0.2) so high visualizer smoothing or low speaker volume never freezes beat motion
    const onset = updateBeatOnsetDetector(this.beatState, transientFreq, {
      isPlaying,
      dt,
      elapsedSec,
      beatSensitivity: beatSens,
      bassSensitivity: state.bassSensitivity,
    });

    this.beatImpulse = this.beatState.beatImpulse;
    this.snareImpulse = this.beatState.snareImpulse;
    this.beatPolarity = this.beatState.beatPolarity;

    if (onset.beatTriggered && (state.visualizerMode === "jedag_jedug" || state.visualizerMode === "particles")) {
      this.shockwaves.push({
        radius: 0.18,
        alpha: Math.min(0.95, 0.55 + this.beatImpulse * 0.4),
        color: this.beatPolarity > 0 ? state.colorPrimary : state.colorSecondary,
        width: Math.max(2, 3 + this.beatImpulse * 5),
      });
      if (this.shockwaves.length > 8) this.shockwaves.shift();
    }

    this.previewImpulse *= Math.exp(-dt * 3.8);
    if (this.previewImpulse < 0.002) this.previewImpulse = 0;

    // Subtle idle breath when paused so active playback is unmistakably stronger and locked to music
    const pausedPreviewImpulse =
      !isPlaying && (effectiveBgBeatMode !== "none" || effectiveLogoBeatMode !== "none")
        ? Math.pow(Math.max(0, Math.sin(elapsedSec * 2.6)), 16) * 0.16
        : 0;

    const combinedImpulse = Math.max(
      this.beatImpulse,
      this.snareImpulse * 0.48,
      this.previewImpulse,
      pausedPreviewImpulse
    );

    const bassForBeat = isPlaying
      ? Math.max(this.smoothBass, onset.bassPulse)
      : this.smoothBass * 0.45;

    // Advance expanding shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += dt * (1.35 + combinedImpulse * 0.7);
      sw.alpha *= Math.exp(-dt * 3.1);
      if (sw.alpha < 0.02 || sw.radius > 1.65) {
        this.shockwaves.splice(i, 1);
      }
    }

    const beatIntensity = (state.beatMotionIntensity ?? 1.0) * (0.76 + beatSens * 0.36);

    this.activeBgBeat = computeBgBeatTransform(
      effectiveBgBeatMode,
      combinedImpulse,
      bassForBeat,
      this.beatPolarity,
      state.bassPulseStrength,
      beatIntensity,
      width,
      height,
      elapsedSec
    );
    this.activeLogoBeat = computeLogoBeatTransform(
      effectiveLogoBeatMode,
      combinedImpulse,
      bassForBeat,
      this.beatPolarity,
      state.bassPulseStrength,
      beatIntensity,
      scale,
      elapsedSec
    );

    const bgPulseScale = this.activeBgBeat.scale;
    const logoPulseScale = this.activeLogoBeat.scale;

    ctx.save();

    // 1. Background
    this.drawBackground({
      ctx,
      width,
      height,
      elapsedSec,
      bgPulseScale,
      state,
      bgImageEl,
      bgVideoEl,
    });

    // 2. Independent Particle Animation Layer
    const effectiveParticle: ParticleType =
      state.visualizerMode === "particles" && state.particleType === "none"
        ? "burst"
        : state.particleType;
    if (effectiveParticle !== "none") {
      this.updateAndDrawParticles({
        ctx,
        width,
        height,
        dt,
        elapsedSec,
        scale,
        state,
        particleType: effectiveParticle,
      });
    }

    // 3. Visualizer Core — aspect-ratio aware safe framing so elements never collide in 9:16 or 1:1
    const isPortrait = height > width * 1.15;
    const isSquare = !isPortrait && height >= width * 0.85;
    const hasBottomLyrics = state.showLyrics && lyrics.length > 0 && state.lyricPosition === "bottom";
    const hasTopLyrics = state.showLyrics && lyrics.length > 0 && state.lyricPosition === "top";
    const isBarMode =
      state.visualizerMode === "bars" ||
      state.visualizerMode === "led_matrix" ||
      state.visualizerMode === "mountain_scape" ||
      state.visualizerMode === "aurora_curtain";
    const centerY = isBarMode
      ? height * (isPortrait ? 0.455 : isSquare ? 0.44 : 0.5)
      : height * (isPortrait ? (hasTopLyrics ? 0.41 : 0.385) : isSquare ? 0.39 : hasBottomLyrics ? 0.41 : 0.435);
    const centerX = width * 0.5;
    const radiusRatio = isPortrait ? 0.21 : isSquare ? 0.195 : 0.215;
    const baseRadius =
      Math.min(width, height) * radiusRatio * state.radialRadius;

    const specCount = Math.max(32, Math.min(96, Math.floor(freqData.length / 2) || 48));
    const spectrum = new Float32Array(specCount);
    for (let i = 0; i < specCount; i += 1) {
      const idx = Math.min(
        freqData.length - 1,
        Math.floor((i / specCount) * freqData.length * 0.72)
      );
      const raw = (freqData[idx] ?? 0) / 255;
      const weight =
        i < specCount * 0.25
          ? state.bassSensitivity
          : i > specCount * 0.65
            ? state.trebleSensitivity
            : 1.0;

      if (isPlaying || raw > 0.01) {
        const beatBoost = 1 + this.beatImpulse * 0.32 * beatSens + (i > specCount * 0.35 ? this.snareImpulse * 0.2 : 0);
        spectrum[i] = Math.min(1.32, raw * weight * beatBoost);
      } else {
        const t = i / specCount;
        const arch = 0.25 + 0.75 * Math.sin(t * Math.PI);
        const ripple =
          0.18 +
          0.16 * Math.sin(elapsedSec * 1.45 + t * Math.PI * 7) +
          0.09 * Math.cos(elapsedSec * 0.9 - t * Math.PI * 5);
        spectrum[i] = Math.max(0.05, arch * ripple * state.bassSensitivity);
      }
    }

    const visOffX =
      ((Number.isFinite(state.visualizerOffsetX) ? (state.visualizerOffsetX as number) : 0) / 100) *
      width;
    const visOffY =
      ((Number.isFinite(state.visualizerOffsetY) ? (state.visualizerOffsetY as number) : 0) / 100) *
      height;

    ctx.save();
    if (Math.abs(visOffX) > 0.01 || Math.abs(visOffY) > 0.01) {
      ctx.translate(visOffX, visOffY);
    }

    switch (state.visualizerMode) {
      case "radial":
      case "radial_dust":
        this.drawRadialSpectrum({
          ctx,
          centerX,
          centerY,
          baseRadius,
          scale,
          elapsedSec,
          spectrum,
          state,
          logoImageEl,
          logoPulseScale,
        });
        break;
      case "bars":
        this.drawLinearBars({ ctx, width, height, centerY, scale, elapsedSec, spectrum, state });
        break;
      case "mirror_horizon":
        this.drawMirrorHorizon({ ctx, width, height, centerY, scale, elapsedSec, spectrum, state });
        break;
      case "wave":
        this.drawDualWave({ ctx, width, centerY, scale, elapsedSec, timeData, isPlaying, state });
        break;
      case "silk_ribbon":
        this.drawSilkRibbon({ ctx, width, centerY, scale, elapsedSec, timeData, isPlaying, state });
        break;
      case "orbit_rings":
        this.drawOrbitRings({
          ctx,
          centerX,
          centerY,
          baseRadius,
          scale,
          elapsedSec,
          state,
          logoImageEl,
          logoPulseScale,
        });
        break;
      case "led_matrix":
        this.drawLedMatrix({ ctx, width, height, centerY, dt, scale, elapsedSec, spectrum, state });
        break;
      case "pulse_sphere":
        this.sphereAngle += dt * (isPlaying ? 0.48 + this.smoothMid * 0.4 : 0.22);
        this.drawPulseSphere({ ctx, centerX, centerY, baseRadius, scale, elapsedSec, spectrum, state });
        break;
      case "prism_tunnel":
        this.drawPrismTunnel({ ctx, centerX, centerY, baseRadius, scale, elapsedSec, state });
        break;
      case "kaleidoscope":
        this.drawKaleidoscope({ ctx, centerX, centerY, baseRadius, scale, elapsedSec, spectrum, state });
        break;
      case "frequency_dna":
        this.drawFrequencyDna({ ctx, width, centerY, scale, elapsedSec, spectrum, state });
        break;
      case "vinyl":
        this.vinylAngle += dt * (isPlaying ? 0.58 + this.smoothBass * 0.35 : 0.18);
        this.drawVinylRing({
          ctx,
          centerX,
          centerY,
          baseRadius,
          scale,
          elapsedSec,
          spectrum,
          state,
          logoImageEl,
          logoPulseScale,
        });
        break;
      case "jedag_jedug":
        this.drawJedagJedug({
          ctx,
          width,
          height,
          centerX,
          centerY,
          baseRadius,
          scale,
          elapsedSec,
          spectrum,
          state,
        });
        break;
      case "circular_bars":
        this.drawCircularBars({
          ctx,
          centerX,
          centerY,
          baseRadius,
          scale,
          elapsedSec,
          spectrum,
          state,
        });
        break;
      case "mountain_scape":
        this.drawMountainScape({
          ctx,
          width,
          height,
          centerY,
          scale,
          elapsedSec,
          spectrum,
          state,
        });
        break;
      case "aurora_curtain":
        this.drawAuroraCurtain({
          ctx,
          width,
          height,
          centerY,
          scale,
          elapsedSec,
          spectrum,
          state,
        });
        break;
      case "heart_pulse":
        this.drawHeartPulse({
          ctx,
          centerX,
          centerY,
          baseRadius,
          scale,
          elapsedSec,
          spectrum,
          state,
        });
        break;
      case "geometric_lattice":
        this.drawGeometricLattice({
          ctx,
          centerX,
          centerY,
          baseRadius,
          scale,
          elapsedSec,
          spectrum,
          state,
        });
        break;
      case "particles":
      default:
        break;
    }

    ctx.restore();

    // 3b. Unified Center Logo & Emblem overlay (visible across ALL 20 visualizer modes)
    if (
      state.logoPlacement === "center" &&
      (Boolean(logoImageEl && logoImageEl.complete && logoImageEl.naturalWidth > 0) ||
        state.showCenterEmblem !== false)
    ) {
      const emblemMaxR =
        state.visualizerMode === "vinyl"
          ? baseRadius * 0.42
          : state.visualizerMode === "orbit_rings"
            ? baseRadius * 0.72
            : isBarMode
              ? baseRadius * 0.62
              : baseRadius * 0.84;
      this.drawCenterEmblem(
        ctx,
        width,
        height,
        centerX,
        centerY,
        emblemMaxR,
        scale,
        state,
        logoImageEl,
        logoPulseScale,
      );
    }

    // 4. Corner Logo
    if (logoImageEl && state.logoPlacement !== "center") {
      this.drawCornerLogo(ctx, width, height, scale, state, logoImageEl, logoPulseScale);
    }

    // 4b. Top-Left Social Media Account Badges (auto-shifts below top-left corner logo)
    drawSocialBadgesOnCanvas(ctx, width, height, state, {
      hasCornerLogo: Boolean(logoImageEl && state.logoPlacement === "top-left"),
      beatEnergy: combinedImpulse,
      isLight: state.themeMode === "light",
    });

    // 5. Text Metadata (receives lyrics info so Title/Artist never overlap Bottom/Top/Center lyrics)
    if (state.showSongMetadata) {
      this.drawMetadata(ctx, width, height, scale, centerY, baseRadius, state, {
        hasLyrics: state.showLyrics && lyrics.length > 0,
        hasCornerLogo: Boolean(logoImageEl && state.logoPlacement !== "center"),
      });
    }

    // 6. Synced Lyrics Overlay (with Karaoke, Typewriter, Blur Reveal, Scale Pulse)
    if (state.showLyrics && lyrics.length > 0) {
      this.drawLyrics(ctx, width, height, scale, timeSec, elapsedSec, isPlaying, lyrics, state);
    }

    // 7. Bass Pulse Edge Glow
    if (state.bassPulseEdge && this.smoothBass > 0.08) {
      const edgeAlpha = Math.min(0.42, this.smoothBass * state.bassPulseStrength * 7.2);
      const edgeGrad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.3,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
      edgeGrad.addColorStop(0, "rgba(0,0,0,0)");
      edgeGrad.addColorStop(1, rgbaString(state.colorPrimary, edgeAlpha));
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(0, 0, width, height);
    }

    // 8. Vignette Overlay (adapts to light/dark theme)
    if (state.vignette > 0.01) {
      const vigGrad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.25,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
      if (state.themeMode === "light") {
        const lightWashAlpha = Math.max(0, Math.min(1, (state.lightOverlayOpacity ?? 38) / 100));
        if (lightWashAlpha > 0) {
          const scaledVig = Math.min(0.45, state.vignette * 0.18 * (lightWashAlpha / 0.38));
          vigGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
          vigGrad.addColorStop(1, `rgba(203, 213, 225, ${scaledVig.toFixed(3)})`);
          ctx.fillStyle = vigGrad;
          ctx.fillRect(0, 0, width, height);
        }
      } else {
        vigGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
        vigGrad.addColorStop(1, `rgba(0, 0, 0, ${Math.min(0.92, state.vignette).toFixed(3)})`);
        ctx.fillStyle = vigGrad;
        ctx.fillRect(0, 0, width, height);
      }
    }

    // 9. Film Grain
    if (state.filmGrain > 0.01) {
      const grain = this.ensureGrainCanvas();
      if (grain) {
        const pattern = ctx.createPattern(grain, "repeat");
        if (pattern) {
          ctx.save();
          ctx.globalAlpha = state.filmGrain;
          const ox = Math.floor((elapsedSec * 28) % 240);
          const oy = Math.floor((elapsedSec * 19) % 240);
          ctx.translate(-ox, -oy);
          ctx.fillStyle = pattern;
          ctx.fillRect(ox, oy, width + 240, height + 240);
          ctx.restore();
        }
      }
    }

    ctx.restore();
  }

  private drawBackground(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    elapsedSec: number;
    bgPulseScale: number;
    state: StudioState;
    bgImageEl: HTMLImageElement | null;
    bgVideoEl: HTMLVideoElement | null;
  }): void {
    const { ctx, width, height, elapsedSec, bgPulseScale, state, bgImageEl, bgVideoEl } = params;

    ctx.save();
    const kenBurnsZoom = state.bgMotion ? 1.03 + 0.025 * Math.sin(elapsedSec * 0.18) : 1;
    const motionX =
      (state.bgMotion ? Math.sin(elapsedSec * 0.11) * width * 0.012 : 0) +
      this.activeBgBeat.offsetX;
    const motionY =
      (state.bgMotion ? Math.cos(elapsedSec * 0.09) * height * 0.008 : 0) +
      this.activeBgBeat.offsetY;
    const finalBgScale = bgPulseScale * kenBurnsZoom;
    ctx.translate(width / 2 + motionX, height / 2 + motionY);
    if (Math.abs(this.activeBgBeat.rotationRad) > 0.0001) {
      ctx.rotate(this.activeBgBeat.rotationRad);
    }
    ctx.scale(finalBgScale, finalBgScale);
    ctx.translate(-width / 2, -height / 2);

    const isLightVideo = state.themeMode === "light";
    const lightWashAlpha = Math.max(0, Math.min(1, (state.lightOverlayOpacity ?? 38) / 100));

    if (state.bgPreset === "custom_video" && bgVideoEl && bgVideoEl.readyState >= 2) {
      const rect = computeCoverRect(bgVideoEl.videoWidth, bgVideoEl.videoHeight, width, height);
      ctx.drawImage(bgVideoEl, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, width, height);
      if (isLightVideo) {
        if (lightWashAlpha > 0) {
          ctx.fillStyle = `rgba(248, 250, 252, ${lightWashAlpha.toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
        }
      } else {
        const dimmerAlpha = Math.max(0, Math.min(0.85, 1 - state.bgBrightness / 100));
        if (dimmerAlpha > 0) {
          ctx.fillStyle = `rgba(0,0,0,${dimmerAlpha.toFixed(3)})`;
          ctx.fillRect(0, 0, width, height);
        }
      }
      ctx.restore();
      this.drawBgBeatFlash(ctx, width, height, state);
      return;
    }

    let activeImg =
      state.bgPreset === "custom_image"
        ? bgImageEl
        : this.presetImageCache.get(state.bgPreset) ?? null;

    if (state.bgPreset === "custom_image") {
      if (activeImg && activeImg.complete && activeImg.naturalWidth > 0) {
        this.lastValidCustomImg = activeImg;
      } else if (
        this.lastValidCustomImg &&
        this.lastValidCustomImg.complete &&
        this.lastValidCustomImg.naturalWidth > 0
      ) {
        activeImg = this.lastValidCustomImg;
      }
    }

    const imgLoaded = Boolean(activeImg && activeImg.complete && activeImg.naturalWidth > 0);
    const cacheKey = `${state.themeMode}|${state.lightOverlayOpacity ?? 38}|${state.bgPreset}|${state.bgBrightness}|${state.bgBlur}|${state.colorPrimary}|${state.colorTertiary}|${imgLoaded ? activeImg?.src : "none"}|${width}x${height}`;

    if (typeof document !== "undefined" && (!this.bgCacheCanvas || this.bgCacheKey !== cacheKey)) {
      const cacheScale = state.bgBlur > 0 ? 0.45 : 0.7;
      const cw = Math.max(160, Math.min(1280, Math.round(width * cacheScale)));
      const ch = Math.max(90, Math.min(1280, Math.round(height * cacheScale)));
      const off = this.bgCacheCanvas ?? document.createElement("canvas");
      off.width = cw;
      off.height = ch;
      const octx = off.getContext("2d");
      if (octx) {
        octx.clearRect(0, 0, cw, ch);
        const scaledBlur = Math.max(0, state.bgBlur * (cw / width));
        const pad = scaledBlur > 0 ? scaledBlur * 2.2 : 0;
        const drawW = cw + pad * 2;
        const drawH = ch + pad * 2;

        if (scaledBlur > 0 && "filter" in octx) {
          octx.filter = `blur(${scaledBlur.toFixed(1)}px)`;
        }

        if (imgLoaded && activeImg) {
          const rect = computeCoverRect(
            activeImg.naturalWidth,
            activeImg.naturalHeight,
            drawW,
            drawH
          );
          octx.drawImage(activeImg, rect.sx, rect.sy, rect.sw, rect.sh, -pad, -pad, drawW, drawH);
        } else {
          const presetDef = BG_PRESETS.find((p) => p.id === state.bgPreset);
          const g = octx.createLinearGradient(0, 0, cw * 0.45, ch);
          if (isLightVideo) {
            const stops = presetDef?.gradientStops ?? ["#09090b", "#1e1b2e", "#12101a"];
            const accent = THEME_ACCENTS.find((a) => a.id === state.themeAccent);
            g.addColorStop(0, stops[0]);
            g.addColorStop(0.55, stops[1]);
            g.addColorStop(1, stops[2]);
            octx.fillStyle = g;
            octx.fillRect(-pad, -pad, drawW, drawH);

            const gx = cw * (presetDef?.glowX ?? 0.5);
            const gy = ch * (presetDef?.glowY ?? 0.52);
            const glowHex = accent?.palette[400] ?? presetDef?.glowColor ?? state.colorPrimary;
            const lightGlow = octx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(cw, ch) * 0.62);
            lightGlow.addColorStop(0, rgbaString(glowHex, 0.24));
            lightGlow.addColorStop(0.55, rgbaString(state.colorPrimary, 0.12));
            lightGlow.addColorStop(1, "rgba(255, 255, 255, 0)");
            octx.fillStyle = lightGlow;
            octx.fillRect(-pad, -pad, drawW, drawH);

            if (lightWashAlpha > 0) {
              octx.fillStyle = `rgba(248, 250, 252, ${lightWashAlpha.toFixed(3)})`;
              octx.fillRect(-pad, -pad, drawW, drawH);
            }
          } else {
            const stops = presetDef?.gradientStops ?? ["#09090b", "#1e1b2e", "#12101a"];
            g.addColorStop(0, stops[0]);
            g.addColorStop(0.55, stops[1]);
            g.addColorStop(1, stops[2]);
            octx.fillStyle = g;
            octx.fillRect(-pad, -pad, drawW, drawH);

            const gx = cw * (presetDef?.glowX ?? 0.5);
            const gy = ch * (presetDef?.glowY ?? 0.55);
            const glowHex =
              state.bgPreset === "dusk_gradient"
                ? state.colorPrimary
                : (presetDef?.glowColor ?? state.colorPrimary);
            const horizonGlow = octx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(cw, ch) * 0.58);
            horizonGlow.addColorStop(0, rgbaString(glowHex, presetDef?.glowAlpha ?? 0.32));
            horizonGlow.addColorStop(
              0.52,
              rgbaString(
                state.bgPreset === "dusk_gradient" ? state.colorTertiary : stops[1],
                0.2
              )
            );
            horizonGlow.addColorStop(1, "rgba(9, 9, 11, 0)");
            octx.fillStyle = horizonGlow;
            octx.fillRect(-pad, -pad, drawW, drawH);
          }
        }

        if ("filter" in octx) octx.filter = "none";

        if (isLightVideo) {
          if (imgLoaded) {
            if (lightWashAlpha > 0) {
              octx.fillStyle = `rgba(248, 250, 252, ${lightWashAlpha.toFixed(3)})`;
              octx.fillRect(0, 0, cw, ch);
            }
          } else if (lightWashAlpha === 0) {
            // Allow completely neutral backdrop when light wash is explicitly set to 0%
            octx.fillStyle = "rgba(255, 255, 255, 0)";
            octx.fillRect(0, 0, cw, ch);
          }
        } else if (state.bgBrightness < 100) {
          const dimAlpha = Math.max(0, Math.min(0.85, 1 - state.bgBrightness / 100));
          octx.fillStyle = `rgba(0, 0, 0, ${dimAlpha.toFixed(3)})`;
          octx.fillRect(0, 0, cw, ch);
        } else if (state.bgBrightness > 100) {
          const liftAlpha = Math.max(0, Math.min(0.35, (state.bgBrightness - 100) / 100));
          octx.fillStyle = `rgba(255, 255, 255, ${liftAlpha.toFixed(3)})`;
          octx.fillRect(0, 0, cw, ch);
        }
      }
      this.bgCacheCanvas = off;
      this.bgCacheKey = cacheKey;
    }

    if (this.bgCacheCanvas) {
      ctx.drawImage(this.bgCacheCanvas, 0, 0, width, height);
    } else {
      ctx.fillStyle = isLightVideo ? "#f8fafc" : "#09090b";
      ctx.fillRect(0, 0, width, height);
    }

    const driftX = Math.sin(elapsedSec * 0.16) * width * 0.07;
    const driftY = Math.cos(elapsedSec * 0.13) * height * 0.05;
    const driftGlow = ctx.createRadialGradient(
      width * 0.5 + driftX,
      height * 0.45 + driftY,
      0,
      width * 0.5 + driftX,
      height * 0.45 + driftY,
      width * 0.46
    );
    driftGlow.addColorStop(0, rgbaString(state.colorPrimary, isLightVideo ? (0.09 + this.smoothBass * 0.08) : (0.12 + this.smoothBass * 0.12)));
    driftGlow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = driftGlow;
    ctx.fillRect(0, 0, width, height);

    ctx.restore();
    this.drawBgBeatFlash(ctx, width, height, state);
  }

  private drawBgBeatFlash(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: StudioState
  ): void {
    const alpha = this.activeBgBeat.flashAlpha;
    if (alpha <= 0.005) return;
    ctx.save();
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      0,
      width * 0.5,
      height * 0.45,
      Math.max(width, height) * 0.65
    );
    grad.addColorStop(0, rgbaString(state.colorPrimary, alpha));
    grad.addColorStop(0.55, rgbaString(state.colorSecondary, alpha * 0.35));
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  private updateAndDrawParticles(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    dt: number;
    elapsedSec: number;
    scale: number;
    state: StudioState;
    particleType: ParticleType;
  }): void {
    const { ctx, width, height, dt, elapsedSec, scale, state, particleType } = params;
    const count = Math.min(this.particles.length, Math.max(15, Math.round(state.particleDensity)));
    const energyBoost =
      1 + this.smoothBass * (particleType === "burst" ? 2.8 : particleType === "embers" || particleType === "lightning" ? 1.8 : 1.0);
    const themeAccent = THEME_ACCENTS.find((a) => a.id === state.themeAccent) ?? THEME_ACCENTS[0];
    const useTheme = Boolean(state.particleUseThemeColor);
    const isLightVideo = state.themeMode === "light";

    const pPrimary = useTheme ? themeAccent.palette[500] : state.colorPrimary;
    const pSecondary = useTheme ? themeAccent.palette[300] : state.colorSecondary;
    const pTertiary = useTheme ? themeAccent.palette[600] : state.colorTertiary;

    ctx.save();
    for (let i = 0; i < count; i += 1) {
      const p = this.particles[i];
      const twinkle = 0.55 + 0.45 * Math.sin(elapsedSec * 1.9 + p.twinklePhase);

      if (particleType === "burst") {
        const dx = p.x - 0.5;
        const dy = p.y - 0.45;
        const dist = Math.hypot(dx, dy) || 0.001;
        const vel = (0.045 + p.speedY) * state.particleSpeed * energyBoost * dt;
        p.x += (dx / dist) * vel;
        p.y += (dy / dist) * vel;
        if (p.x < -0.05 || p.x > 1.05 || p.y < -0.05 || p.y > 1.05) {
          const angle = (elapsedSec * 3.1 + i * 2.3999) % (Math.PI * 2);
          const r = 0.02 + (i % 7) * 0.015;
          p.x = 0.5 + Math.cos(angle) * r;
          p.y = 0.45 + Math.sin(angle) * r;
        }
      } else if (particleType === "rain") {
        p.y += (0.28 + p.speedY * 5.2) * state.particleSpeed * dt;
        p.x += -0.08 * state.particleSpeed * dt;
        if (p.y > 1.08) {
          p.y = -0.08;
          p.x = (p.x + 0.61) % 1.1;
        }
        if (p.x < -0.08) p.x = 1.08;
        const px = p.x * width;
        const py = p.y * height;
        const streakLen = (20 + p.radius * 9) * scale * (0.9 + this.smoothBass * 0.35);
        ctx.globalAlpha = Math.min(0.65, p.alpha * (isLightVideo ? 0.48 : 0.58));
        ctx.strokeStyle = useTheme ? pPrimary : rgbaString(isLightVideo ? "#334155" : pSecondary, 0.85);
        ctx.lineWidth = Math.max(0.9, 1.2 * scale);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + streakLen * 0.25, py - streakLen);
        ctx.stroke();
        continue;
      } else if (particleType === "matrix") {
        p.y += (0.22 + p.speedY * 4.2) * state.particleSpeed * (1 + this.smoothBass * 0.5) * dt;
        if (p.y > 1.12) {
          p.y = -0.1;
          p.x = ((i * 0.0618 + Math.floor(elapsedSec * 2) * 0.03) % 0.98) + 0.01;
        }
        const px = p.x * width;
        const py = p.y * height;
        const len = (24 + p.radius * 18) * scale;
        const grad = ctx.createLinearGradient(px, py - len, px, py);
        const col = useTheme ? pPrimary : state.colorPrimary;
        grad.addColorStop(0, rgbaString(col, 0));
        grad.addColorStop(0.8, rgbaString(col, 0.65));
        grad.addColorStop(1, useTheme ? pSecondary : "#ffffff");
        ctx.globalAlpha = Math.min(0.85, p.alpha * 0.85);
        ctx.strokeStyle = grad;
        ctx.lineWidth = Math.max(1.2, p.radius * 0.9 * scale);
        ctx.beginPath();
        ctx.moveTo(px, py - len);
        ctx.lineTo(px, py);
        ctx.stroke();
        continue;
      } else if (particleType === "lightning") {
        p.x += (Math.sin(elapsedSec * 9.5 + p.twinklePhase * 3) * 0.14) * state.particleSpeed * dt;
        p.y += (Math.cos(elapsedSec * 8.2 + p.twinklePhase * 2) * 0.14) * state.particleSpeed * dt;
        if (p.x < 0.02 || p.x > 0.98) p.x = 0.5 + (p.colorStop - 0.5) * 0.6;
        if (p.y < 0.02 || p.y > 0.98) p.y = 0.5 + (p.colorStop - 0.5) * 0.5;
        if (i % 2 === 0 && (twinkle > 0.68 || this.beatImpulse > 0.25)) {
          const px = p.x * width;
          const py = p.y * height;
          const len = (14 + p.radius * 14 + this.beatImpulse * 28) * scale;
          const ang = p.twinklePhase + elapsedSec * 2.5;
          ctx.globalAlpha = Math.min(0.95, 0.45 + this.beatImpulse * 0.5);
          ctx.strokeStyle = useTheme ? pPrimary : pSecondary;
          ctx.lineWidth = Math.max(1, 1.5 * scale);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + Math.cos(ang) * len * 0.45, py + Math.sin(ang) * len * 0.45 - 6 * scale);
          ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
          ctx.stroke();
        }
        continue;
      } else if (particleType === "petals") {
        p.y += (0.04 + p.speedY * 1.4) * state.particleSpeed * dt;
        p.x += Math.sin(elapsedSec * 1.8 + p.twinklePhase) * 0.045 * state.particleSpeed * dt;
        if (p.y > 1.06) {
          p.y = -0.05;
          p.x = (p.x + 0.31) % 1;
        }
        const px = p.x * width;
        const py = p.y * height;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(elapsedSec * 1.4 + p.twinklePhase);
        ctx.fillStyle = useTheme ? (i % 2 === 0 ? pPrimary : pSecondary) : (i % 2 === 0 ? state.colorSecondary : "#fda4af");
        ctx.globalAlpha = Math.min(0.82, p.alpha * 0.8);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.radius * 3.1 * scale, p.radius * 1.45 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      } else if (particleType === "bubbles") {
        p.y -= (0.032 + p.speedY * 1.15) * state.particleSpeed * dt;
        p.x += Math.sin(elapsedSec * 1.1 + p.twinklePhase) * 0.018 * state.particleSpeed * dt;
        if (p.y < -0.08) {
          p.y = 1.06;
          p.x = (p.x + 0.37) % 1;
        }
        const px = p.x * width;
        const py = p.y * height;
        const br = (p.radius * 4.6 + this.smoothBass * 4.5) * scale;
        const bCol = useTheme ? pPrimary : state.colorSecondary;
        ctx.globalAlpha = Math.min(0.65, p.alpha * 0.58);
        ctx.strokeStyle = bCol;
        ctx.lineWidth = Math.max(1, 1.4 * scale);
        ctx.beginPath();
        ctx.arc(px, py, br, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = rgbaString(bCol, 0.14);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.beginPath();
        ctx.arc(px - br * 0.32, py - br * 0.32, Math.max(1, br * 0.18), 0, Math.PI * 2);
        ctx.fill();
        continue;
      } else if (particleType === "confetti") {
        p.y += (0.08 + p.speedY * 2.2) * state.particleSpeed * dt;
        p.x += Math.sin(elapsedSec * 2.6 + p.twinklePhase) * 0.04 * state.particleSpeed * dt;
        if (p.y > 1.06) {
          p.y = -0.06;
          p.x = (p.x + 0.53) % 1;
        }
        const px = p.x * width;
        const py = p.y * height;
        const palette = useTheme
          ? [themeAccent.palette[300], themeAccent.palette[400], themeAccent.palette[500], themeAccent.palette[600]]
          : ["#f43f5e", "#fbbf24", "#22d3ee", "#a855f7", "#34d399"];
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(elapsedSec * (2 + (i % 3)) + p.twinklePhase);
        ctx.scale(Math.cos(elapsedSec * 3.5 + p.twinklePhase), 1);
        ctx.fillStyle = palette[i % palette.length];
        ctx.globalAlpha = Math.min(0.92, p.alpha * 0.9);
        ctx.fillRect(-p.radius * 2.2 * scale, -p.radius * 1.1 * scale, p.radius * 4.4 * scale, p.radius * 2.2 * scale);
        ctx.restore();
        continue;
      } else if (particleType === "musical_notes") {
        p.y -= (0.03 + p.speedY * 1.0) * state.particleSpeed * energyBoost * dt;
        p.x += Math.sin(elapsedSec * 1.5 + p.twinklePhase) * 0.02 * state.particleSpeed * dt;
        if (p.y < -0.08) {
          p.y = 1.06;
          p.x = (p.x + 0.43) % 1;
        }
        if (i > Math.min(48, count)) continue;
        const px = p.x * width;
        const py = p.y * height;
        const glyphs = ["♪", "♫", "♩", "♬"];
        ctx.save();
        ctx.font = `600 ${Math.round((16 + p.radius * 5.2 + this.smoothBass * 5) * scale)}px sans-serif`;
        ctx.fillStyle = useTheme ? (i % 2 === 0 ? pPrimary : pSecondary) : (i % 2 === 0 ? state.colorPrimary : state.colorSecondary);
        ctx.globalAlpha = Math.min(0.85, p.alpha * twinkle * 0.85);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(glyphs[i % glyphs.length], px, py);
        ctx.restore();
        continue;
      } else if (particleType === "aurora_orbs") {
        p.x += Math.sin(elapsedSec * 0.35 + p.twinklePhase) * 0.018 * state.particleSpeed * dt;
        p.y += Math.cos(elapsedSec * 0.28 + p.twinklePhase * 1.4) * 0.015 * state.particleSpeed * dt;
        if (i > Math.min(28, count)) continue;
        const px = p.x * width;
        const py = p.y * height;
        const orbR = (28 + p.radius * 26 + this.smoothBass * 18) * scale;
        const col = i % 2 === 0 ? pPrimary : pSecondary;
        const orb = ctx.createRadialGradient(px, py, 0, px, py, orbR);
        orb.addColorStop(0, rgbaString(col, isLightVideo ? 0.22 : 0.28));
        orb.addColorStop(0.55, rgbaString(col, isLightVideo ? 0.08 : 0.1));
        orb.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = 0.85 * twinkle;
        ctx.fillStyle = orb;
        ctx.beginPath();
        ctx.arc(px, py, orbR, 0, Math.PI * 2);
        ctx.fill();
        continue;
      } else if (particleType === "nebula_sparks") {
        const angle = elapsedSec * (0.14 + p.speedY * 2.2) * state.particleSpeed + p.twinklePhase;
        const orbitR = 0.12 + (p.colorStop * 0.42) + this.smoothBass * 0.04;
        const px = width * 0.5 + Math.cos(angle) * Math.min(width, height) * orbitR * 1.1;
        const py = height * 0.47 + Math.sin(angle) * Math.min(width, height) * orbitR * 0.8;
        const col = samplePaletteColor(p.colorStop, useTheme ? "gradient3" : state.colorMode, pPrimary, pSecondary, pTertiary, elapsedSec * 0.35);
        const nr = p.radius * scale * (1.2 + twinkle * 0.65 + this.smoothBass * 0.4);
        ctx.fillStyle = col;
        ctx.globalAlpha = Math.min(0.95, p.alpha * twinkle * 0.85);
        ctx.beginPath();
        ctx.arc(px, py, nr, 0, Math.PI * 2);
        ctx.fill();
        continue;
      } else if (particleType === "hearts") {
        p.y -= (0.028 + p.speedY * 1.15) * state.particleSpeed * energyBoost * dt;
        p.x += Math.sin(elapsedSec * 1.4 + p.twinklePhase) * 0.02 * state.particleSpeed * dt;
        if (p.y < -0.08) {
          p.y = 1.06;
          p.x = (p.x + 0.39) % 1;
        }
        if (i > Math.min(54, count)) continue;
        const px = p.x * width;
        const py = p.y * height;
        const hs = (5.5 + p.radius * 3.1 + this.smoothBass * 2.5) * scale;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.sin(elapsedSec * 1.6 + p.twinklePhase) * 0.22);
        ctx.fillStyle = useTheme ? (i % 2 === 0 ? pPrimary : pSecondary) : (i % 2 === 0 ? "#fb7185" : state.colorSecondary);
        ctx.globalAlpha = Math.min(0.82, p.alpha * twinkle * 0.82);
        ctx.beginPath();
        ctx.moveTo(0, hs * 0.35);
        ctx.bezierCurveTo(-hs * 1.15, -hs * 0.45, -hs * 0.6, -hs * 1.35, 0, -hs * 0.55);
        ctx.bezierCurveTo(hs * 0.6, -hs * 1.35, hs * 1.15, -hs * 0.45, 0, hs * 0.35);
        ctx.fill();
        ctx.restore();
        continue;
      } else if (particleType === "leaves") {
        p.y += (0.036 + p.speedY * 1.35) * state.particleSpeed * dt;
        p.x += Math.sin(elapsedSec * 1.5 + p.twinklePhase) * 0.048 * state.particleSpeed * dt;
        if (p.y > 1.08) {
          p.y = -0.06;
          p.x = (p.x + 0.47) % 1;
        }
        const px = p.x * width;
        const py = p.y * height;
        const lw = (5.5 + p.radius * 3.4) * scale;
        const lh = lw * 0.52;
        const leafPalette = useTheme ? [pPrimary, pSecondary, pTertiary] : ["#f97316", "#d97706", "#ef4444", "#fbbf24"];
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(elapsedSec * 1.7 + p.twinklePhase);
        ctx.scale(0.65 + 0.35 * Math.cos(elapsedSec * 2.2 + p.twinklePhase), 1);
        ctx.fillStyle = leafPalette[i % leafPalette.length];
        ctx.globalAlpha = Math.min(0.85, p.alpha * 0.82);
        ctx.beginPath();
        ctx.moveTo(-lw, 0);
        ctx.quadraticCurveTo(0, -lh * 1.4, lw, 0);
        ctx.quadraticCurveTo(0, lh * 1.4, -lw, 0);
        ctx.fill();
        ctx.restore();
        continue;
      } else if (particleType === "feathers") {
        p.y += (0.022 + p.speedY * 0.95) * state.particleSpeed * dt;
        p.x += Math.sin(elapsedSec * 1.15 + p.twinklePhase) * 0.055 * state.particleSpeed * dt;
        if (p.y > 1.08) {
          p.y = -0.07;
          p.x = (p.x + 0.33) % 1;
        }
        if (i > Math.min(46, count)) continue;
        const px = p.x * width;
        const py = p.y * height;
        const fl = (9 + p.radius * 4.5) * scale;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.sin(elapsedSec * 1.2 + p.twinklePhase) * 0.55 - 0.3);
        ctx.globalAlpha = Math.min(0.68, p.alpha * 0.68);
        ctx.fillStyle = useTheme ? pSecondary : isLightVideo ? "#475569" : "#f8fafc";
        ctx.beginPath();
        ctx.ellipse(0, 0, fl, fl * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = useTheme ? pPrimary : rgbaString(isLightVideo ? "#0f172a" : "#ffffff", 0.55);
        ctx.lineWidth = Math.max(0.8, 1 * scale);
        ctx.beginPath();
        ctx.moveTo(-fl * 1.18, 0);
        ctx.lineTo(fl * 0.95, 0);
        ctx.stroke();
        ctx.restore();
        continue;
      } else if (particleType === "triangles") {
        p.y -= (0.026 + p.speedY * 1.25) * state.particleSpeed * dt;
        p.x += Math.cos(elapsedSec * 0.8 + p.twinklePhase) * 0.018 * state.particleSpeed * dt;
        if (p.y < -0.08) {
          p.y = 1.06;
          p.x = (p.x + 0.41) % 1;
        }
        const px = p.x * width;
        const py = p.y * height;
        const tr = (5 + p.radius * 3.5 + this.smoothBass * 2.5) * scale;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(elapsedSec * (0.9 + (i % 4) * 0.25) + p.twinklePhase);
        ctx.strokeStyle = samplePaletteColor(p.colorStop, useTheme ? "gradient3" : state.colorMode, pPrimary, pSecondary, pTertiary, elapsedSec * 0.35);
        ctx.lineWidth = Math.max(1.1, 1.45 * scale);
        ctx.globalAlpha = Math.min(0.84, p.alpha * twinkle * 0.85);
        ctx.beginPath();
        ctx.moveTo(0, -tr);
        ctx.lineTo(tr * 0.866, tr * 0.5);
        ctx.lineTo(-tr * 0.866, tr * 0.5);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
        continue;
      } else if (particleType === "glitter") {
        p.y += (0.014 + p.speedY * 0.55) * state.particleSpeed * dt;
        if (p.y > 1.05) {
          p.y = -0.05;
          p.x = (p.x + 0.618) % 1;
        }
        const px = p.x * width;
        const py = p.y * height;
        const sparkTwinkle = Math.pow(Math.max(0, Math.sin(elapsedSec * 4.2 + p.twinklePhase)), 3);
        if (sparkTwinkle < 0.08) continue;
        const sr = (4 + p.radius * 3.6 + this.beatImpulse * 4.2) * scale * (0.65 + sparkTwinkle * 0.65);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.twinklePhase * 0.3 + elapsedSec * 0.6);
        ctx.fillStyle = i % 3 === 0 ? "#ffffff" : (useTheme ? pPrimary : state.colorSecondary);
        ctx.globalAlpha = Math.min(0.96, p.alpha * sparkTwinkle * 1.15);
        ctx.beginPath();
        ctx.moveTo(0, -sr);
        ctx.quadraticCurveTo(sr * 0.14, -sr * 0.14, sr, 0);
        ctx.quadraticCurveTo(sr * 0.14, sr * 0.14, 0, sr);
        ctx.quadraticCurveTo(-sr * 0.14, sr * 0.14, -sr, 0);
        ctx.quadraticCurveTo(-sr * 0.14, -sr * 0.14, 0, -sr);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        continue;
      } else if (particleType === "snow") {
        p.y += (0.022 + p.speedY * 0.85) * state.particleSpeed * dt;
        p.x += Math.sin(elapsedSec * 0.9 + p.twinklePhase) * 0.012 * dt;
        if (p.y > 1.04) {
          p.y = -0.04;
          p.x = (p.x + 0.41) % 1;
        }
      } else if (particleType === "embers") {
        p.y -= (0.025 + p.speedY * 1.45) * state.particleSpeed * energyBoost * dt;
        p.x += Math.sin(elapsedSec * 2.2 + p.twinklePhase) * 0.02 * dt;
        if (p.y < -0.04) {
          p.y = 1.04;
          p.x = (p.x + 0.29) % 1;
        }
      } else if (particleType === "fireflies") {
        p.x += Math.sin(elapsedSec * 0.55 + p.twinklePhase) * 0.024 * state.particleSpeed * dt;
        p.y += Math.cos(elapsedSec * 0.45 + p.twinklePhase * 1.3) * 0.018 * state.particleSpeed * dt;
        if (p.x < 0.02) p.x = 0.98;
        if (p.x > 0.98) p.x = 0.02;
        if (p.y < 0.04) p.y = 0.96;
        if (p.y > 0.96) p.y = 0.04;
      } else if (particleType === "stars") {
        p.x += p.speedX * 0.15 * state.particleSpeed * dt;
        if (p.x < -0.02) p.x = 1.02;
        if (p.x > 1.02) p.x = -0.02;
      } else {
        // ambient dust
        p.y -= p.speedY * state.particleSpeed * energyBoost * dt * 0.65;
        p.x += (p.speedX * state.particleSpeed + Math.sin(elapsedSec * 0.5 + p.twinklePhase) * 0.004) * dt;
        if (p.y < -0.04) {
          p.y = 1.04;
          p.x = (p.x + 0.37) % 1;
        }
        if (p.x < -0.04) p.x = 1.04;
        if (p.x > 1.04) p.x = -0.04;
      }

      const px = p.x * width;
      const py = p.y * height;

      let color = samplePaletteColor(
        p.colorStop,
        useTheme ? "gradient3" : state.colorMode,
        pPrimary,
        pSecondary,
        pTertiary,
        elapsedSec * 0.3
      );
      if (!useTheme) {
        if (particleType === "snow") color = isLightVideo ? "#94a3b8" : "#f8fafc";
        else if (particleType === "embers") color = p.colorStop > 0.55 ? "#fb923c" : "#fbbf24";
        else if (particleType === "stars") color = isLightVideo ? "#475569" : (p.colorStop > 0.7 ? "#fef3c7" : "#e2e8f0");
      }

      const isBokeh = particleType === "fireflies";
      const radius =
        p.radius *
        scale *
        (isBokeh ? 3.2 + this.smoothBass * 1.1 : particleType === "stars" ? 0.65 + twinkle * 0.5 : 1.0 + this.smoothBass * 0.3);
      const alpha = Math.min(
        0.95,
        p.alpha * twinkle * (isBokeh ? 0.52 : 0.7 + this.smoothBass * 0.6)
      );

      ctx.fillStyle = color;
      if (isBokeh) {
        ctx.globalAlpha = alpha * 0.25;
        ctx.beginPath();
        ctx.arc(px, py, radius * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha * 0.78;
        ctx.beginPath();
        ctx.arc(px, py, radius * 0.62, 0, Math.PI * 2);
        ctx.fill();
      } else {
        if (state.glowIntensity > 0.12 && particleType !== "snow") {
          ctx.globalAlpha = alpha * 0.24 * state.glowIntensity;
          ctx.beginPath();
          ctx.arc(px, py, radius * 2.9, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawRadialSpectrum(params: {
    ctx: CanvasRenderingContext2D;
    centerX: number;
    centerY: number;
    baseRadius: number;
    scale: number;
    elapsedSec: number;
    spectrum: Float32Array;
    state: StudioState;
    logoImageEl: HTMLImageElement | null;
    logoPulseScale: number;
  }): void {
    const {
      ctx,
      centerX,
      centerY,
      baseRadius,
      scale,
      elapsedSec,
      spectrum,
      state,
      logoImageEl,
      logoPulseScale,
    } = params;

    const ringRadius = baseRadius * (1 + this.smoothBass * state.bassPulseStrength * 1.1);
    const barCount = Math.min(84, spectrum.length * 2);
    const halfCount = Math.floor(barCount / 2);

    ctx.save();
    ctx.translate(centerX, centerY);

    if (state.glowIntensity > 0.05) {
      const halo = ctx.createRadialGradient(0, 0, ringRadius * 0.6, 0, 0, ringRadius * 1.85);
      halo.addColorStop(0, rgbaString(state.colorPrimary, state.glowIntensity * 0.28));
      halo.addColorStop(0.55, rgbaString(state.colorSecondary, state.glowIntensity * 0.1));
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius * 1.85, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state.glowIntensity > 0.1) {
      ctx.strokeStyle = rgbaString(state.colorPrimary, state.glowIntensity * 0.25);
      ctx.lineWidth = Math.max(4, 10 * scale);
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius - 2 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = rgbaString(state.colorSecondary, 0.42);
    ctx.lineWidth = Math.max(1.2, 2.0 * scale);
    ctx.beginPath();
    ctx.arc(0, 0, ringRadius - 2 * scale, 0, Math.PI * 2);
    ctx.stroke();

    const maxLen = ringRadius * 0.62;
    const strokeW = Math.max(1.2, state.barThickness * scale * 1.1);
    ctx.lineCap = "round";

    for (let i = 0; i < barCount; i += 1) {
      const symIdx = i < halfCount ? i : barCount - 1 - i;
      const specIdx = Math.min(
        spectrum.length - 1,
        Math.floor((symIdx / halfCount) * (spectrum.length - 1))
      );
      const val = spectrum[specIdx];
      const len = Math.max(4 * scale, val * maxLen);
      const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2;
      const t = symIdx / Math.max(1, halfCount - 1);
      const color = samplePaletteColor(
        t,
        state.colorMode,
        state.colorPrimary,
        state.colorSecondary,
        state.colorTertiary,
        elapsedSec * 0.4
      );

      const x1 = Math.cos(angle) * ringRadius;
      const y1 = Math.sin(angle) * ringRadius;
      const x2 = Math.cos(angle) * (ringRadius + len);
      const y2 = Math.sin(angle) * (ringRadius + len);

      ctx.strokeStyle = color;
      if (state.glowIntensity > 0.12) {
        ctx.globalAlpha = 0.22 * state.glowIntensity;
        ctx.lineWidth = strokeW * 2.8;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.96;
      ctx.lineWidth = strokeW;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawLinearBars(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    centerY: number;
    scale: number;
    elapsedSec: number;
    spectrum: Float32Array;
    state: StudioState;
  }): void {
    const { ctx, width, height, centerY, scale, elapsedSec, spectrum, state } = params;
    const usableW = width * 0.72;
    const startX = (width - usableW) * 0.5;
    const barCount = Math.min(68, spectrum.length);
    const step = usableW / barCount;
    const barW = Math.max(2 * scale, Math.min(step * 0.74, state.barThickness * scale * 2.1));
    const maxH = height * (state.mirrorBars ? 0.19 : 0.34);

    ctx.save();
    for (let i = 0; i < barCount; i += 1) {
      const t = i / Math.max(1, barCount - 1);
      const val = spectrum[i];
      const h = Math.max(4 * scale, val * maxH);
      const x = startX + i * step + (step - barW) * 0.5;
      const color = samplePaletteColor(
        t,
        state.colorMode,
        state.colorPrimary,
        state.colorSecondary,
        state.colorTertiary,
        elapsedSec * 0.45
      );

      ctx.fillStyle = color;
      if (state.mirrorBars) {
        if (state.glowIntensity > 0.12) {
          ctx.globalAlpha = 0.2 * state.glowIntensity;
          this.roundRect(ctx, x - barW * 0.45, centerY - h - 4 * scale, barW * 1.9, (h + 4 * scale) * 2, barW);
          ctx.fill();
        }
        ctx.globalAlpha = 0.96;
        this.roundRect(ctx, x, centerY - h, barW, h * 2, barW / 2);
        ctx.fill();
      } else {
        const baselineY = centerY + maxH * 0.42;
        ctx.globalAlpha = 0.96;
        this.roundRect(ctx, x, baselineY - h, barW, h, barW / 2);
        ctx.fill();
        ctx.globalAlpha = 0.22;
        this.roundRect(ctx, x, baselineY + 4 * scale, barW, h * 0.4, barW / 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawMirrorHorizon(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    centerY: number;
    scale: number;
    elapsedSec: number;
    spectrum: Float32Array;
    state: StudioState;
  }): void {
    const { ctx, width, height, centerY, scale, elapsedSec, spectrum, state } = params;
    const spanW = width * 0.86;
    const startX = (width - spanW) * 0.5;
    const points = 64;
    const maxH = height * 0.2;

    const grad = ctx.createLinearGradient(startX, centerY, startX + spanW, centerY);
    grad.addColorStop(0, samplePaletteColor(0, state.colorMode, state.colorPrimary, state.colorSecondary, state.colorTertiary, elapsedSec * 0.2));
    grad.addColorStop(0.5, samplePaletteColor(0.5, state.colorMode, state.colorPrimary, state.colorSecondary, state.colorTertiary, elapsedSec * 0.2));
    grad.addColorStop(1, samplePaletteColor(1, state.colorMode, state.colorPrimary, state.colorSecondary, state.colorTertiary, elapsedSec * 0.2));

    const buildMountain = (sign: number) => {
      ctx.beginPath();
      ctx.moveTo(startX, centerY);
      for (let i = 0; i <= points; i += 1) {
        const t = i / points;
        const sym = t < 0.5 ? t * 2 : (1 - t) * 2;
        const idx = Math.min(spectrum.length - 1, Math.floor((1 - sym) * (spectrum.length - 1)));
        const h = (spectrum[idx] ?? 0) * maxH * (0.4 + 0.6 * Math.sin(t * Math.PI));
        ctx.lineTo(startX + t * spanW, centerY + sign * h);
      }
      ctx.lineTo(startX + spanW, centerY);
      ctx.closePath();
    };

    ctx.save();
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.72;
    buildMountain(-1);
    ctx.fill();

    ctx.strokeStyle = rgbaString(state.colorSecondary, 0.85);
    ctx.lineWidth = Math.max(1.2, state.barThickness * scale * 0.7);
    ctx.globalAlpha = 0.92;
    ctx.stroke();

    // Reflection
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.24;
    buildMountain(1);
    ctx.fill();

    // Thin horizon line
    ctx.strokeStyle = rgbaString(state.colorSecondary, 0.5);
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    ctx.beginPath();
    ctx.moveTo(startX, centerY);
    ctx.lineTo(startX + spanW, centerY);
    ctx.stroke();
    ctx.restore();
  }

  private drawDualWave(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    centerY: number;
    scale: number;
    elapsedSec: number;
    timeData: Uint8Array;
    isPlaying: boolean;
    state: StudioState;
  }): void {
    const { ctx, width, centerY, scale, elapsedSec, timeData, isPlaying, state } = params;
    const spanW = width * 0.84;
    const startX = (width - spanW) * 0.5;
    const points = 92;
    const ampScale = (145 + this.smoothBass * 120) * scale;

    ctx.save();
    for (let waveIdx = 0; waveIdx < 2; waveIdx += 1) {
      const sign = waveIdx === 0 ? 1 : -1;
      const grad = ctx.createLinearGradient(startX, centerY, startX + spanW, centerY);
      grad.addColorStop(0, samplePaletteColor(0, state.colorMode, state.colorPrimary, state.colorSecondary, state.colorTertiary, elapsedSec * 0.35 + waveIdx * 0.5));
      grad.addColorStop(0.5, samplePaletteColor(0.5, state.colorMode, state.colorPrimary, state.colorSecondary, state.colorTertiary, elapsedSec * 0.35 + waveIdx * 0.5));
      grad.addColorStop(1, samplePaletteColor(1, state.colorMode, state.colorPrimary, state.colorSecondary, state.colorTertiary, elapsedSec * 0.35 + waveIdx * 0.5));

      ctx.strokeStyle = grad;
      const buildPath = () => {
        ctx.beginPath();
        for (let i = 0; i <= points; i += 1) {
          const t = i / points;
          const envelope = Math.sin(t * Math.PI);
          const x = startX + t * spanW;
          let sample = 0;
          if (isPlaying && timeData.length > 0) {
            const idx = Math.floor(t * (timeData.length - 1));
            sample = ((timeData[idx] ?? 128) - 128) / 128;
          } else {
            sample =
              Math.sin(t * Math.PI * 5 + elapsedSec * (1.8 + waveIdx * 0.55)) * 0.42 +
              Math.sin(t * Math.PI * 9 - elapsedSec * 1.1) * 0.14;
          }
          const y = centerY + sample * ampScale * envelope * sign;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      };

      const baseWidth = Math.max(1.5, state.barThickness * scale * (waveIdx === 0 ? 1.25 : 0.9));
      if (state.glowIntensity > 0.12) {
        ctx.globalAlpha = 0.2 * state.glowIntensity;
        ctx.lineWidth = baseWidth * 3.8;
        buildPath();
        ctx.stroke();
      }
      ctx.globalAlpha = waveIdx === 0 ? 0.95 : 0.65;
      ctx.lineWidth = baseWidth;
      buildPath();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawSilkRibbon(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    centerY: number;
    scale: number;
    elapsedSec: number;
    timeData: Uint8Array;
    isPlaying: boolean;
    state: StudioState;
  }): void {
    const { ctx, width, centerY, scale, elapsedSec, timeData, isPlaying, state } = params;
    const points = 80;
    const ampBase = (95 + this.smoothBass * 130) * scale;

    ctx.save();
    for (let layer = 0; layer < 4; layer += 1) {
      const phase = elapsedSec * (0.9 + layer * 0.28) + layer * 1.1;
      const color = samplePaletteColor(
        layer / 3,
        state.colorMode,
        state.colorPrimary,
        state.colorSecondary,
        state.colorTertiary,
        elapsedSec * 0.25
      );
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.4, (state.barThickness + (3 - layer) * 0.8) * scale);
      ctx.globalAlpha = 0.26 + (layer / 3) * 0.55;
      ctx.beginPath();
      for (let i = 0; i <= points; i += 1) {
        const t = i / points;
        const env = Math.sin(t * Math.PI);
        let audioOffset = 0;
        if (isPlaying && timeData.length > 0) {
          const idx = Math.floor(t * (timeData.length - 1));
          audioOffset = (((timeData[idx] ?? 128) - 128) / 128) * 90 * scale;
        }
        const wave =
          Math.sin(t * Math.PI * (2.5 + layer * 0.65) + phase) * ampBase * 0.65 +
          Math.cos(t * Math.PI * 4.5 - phase * 0.8) * ampBase * 0.25;
        const x = t * width;
        const y = centerY + (wave + audioOffset) * env;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawOrbitRings(params: {
    ctx: CanvasRenderingContext2D;
    centerX: number;
    centerY: number;
    baseRadius: number;
    scale: number;
    elapsedSec: number;
    state: StudioState;
    logoImageEl: HTMLImageElement | null;
    logoPulseScale: number;
  }): void {
    const {
      ctx,
      centerX,
      centerY,
      baseRadius,
      scale,
      elapsedSec,
      state,
      logoImageEl,
      logoPulseScale,
    } = params;

    ctx.save();
    ctx.translate(centerX, centerY);

    const bands = [
      { energy: this.smoothBass, rMult: 0.92, speed: 0.45, arcs: 2, t: 0.1 },
      { energy: this.smoothMid, rMult: 1.24, speed: -0.68, arcs: 3, t: 0.5 },
      { energy: this.smoothTreble, rMult: 1.54, speed: 0.92, arcs: 4, t: 0.92 },
    ];

    for (const band of bands) {
      const r = baseRadius * (band.rMult + band.energy * 0.22);
      const color = samplePaletteColor(
        band.t,
        state.colorMode,
        state.colorPrimary,
        state.colorSecondary,
        state.colorTertiary,
        elapsedSec * 0.3
      );

      // Subtle guide circle
      ctx.strokeStyle = rgbaString(state.colorSecondary, 0.12);
      ctx.lineWidth = Math.max(0.8, scale);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      // Dynamic rotating glowing arcs + satellites
      const rot = elapsedSec * band.speed;
      const span = (Math.PI * 2) / band.arcs;
      for (let a = 0; a < band.arcs; a += 1) {
        const start = rot + a * span;
        const arcLen = span * (0.42 + band.energy * 0.24);
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(2, state.barThickness * scale * 1.4);
        ctx.lineCap = "round";
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        ctx.arc(0, 0, r, start, start + arcLen);
        ctx.stroke();

        // Orbiting satellite node
        const sx = Math.cos(start + arcLen) * r;
        const sy = Math.sin(start + arcLen) * r;
        ctx.fillStyle = state.colorSecondary;
        ctx.globalAlpha = 0.28 * state.glowIntensity;
        ctx.beginPath();
        ctx.arc(sx, sy, 14 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.96;
        ctx.beginPath();
        ctx.arc(sx, sy, 4.2 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawLedMatrix(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    centerY: number;
    dt: number;
    scale: number;
    elapsedSec: number;
    spectrum: Float32Array;
    state: StudioState;
  }): void {
    const { ctx, width, height, centerY, dt, scale, elapsedSec, spectrum, state } = params;
    const cols = 36;
    const rows = 14;
    const usableW = width * 0.72;
    const usableH = height * 0.34;
    const startX = (width - usableW) * 0.5;
    const baseY = centerY + usableH * 0.52;
    const gapX = 6 * scale;
    const gapY = 5 * scale;
    const cellW = (usableW - gapX * (cols - 1)) / cols;
    const cellH = (usableH - gapY * (rows - 1)) / rows;

    ctx.save();
    for (let c = 0; c < cols; c += 1) {
      const idx = Math.min(spectrum.length - 1, Math.floor((c / cols) * spectrum.length));
      const level = Math.min(1, spectrum[idx] ?? 0);
      if (level > this.ledPeaks[c]) {
        this.ledPeaks[c] = level;
      } else {
        this.ledPeaks[c] = Math.max(0, this.ledPeaks[c] - dt * 0.65);
      }

      const activeRows = Math.round(level * rows);
      const peakRow = Math.min(rows - 1, Math.floor(this.ledPeaks[c] * rows));
      const x = startX + c * (cellW + gapX);

      for (let r = 0; r < rows; r += 1) {
        const y = baseY - (r + 1) * cellH - r * gapY;
        const isLit = r < activeRows;
        const isPeak = r === peakRow && peakRow > 0;
        const color = samplePaletteColor(
          r / (rows - 1),
          state.colorMode,
          state.colorPrimary,
          state.colorSecondary,
          state.colorTertiary,
          elapsedSec * 0.25 + c * 0.02
        );

        if (isLit || isPeak) {
          ctx.fillStyle = isPeak ? state.colorSecondary : color;
          ctx.globalAlpha = isPeak ? 1 : 0.92;
        } else {
          ctx.fillStyle = state.themeMode === "light" ? "rgba(15, 23, 42, 0.08)" : "rgba(255, 255, 255, 0.06)";
          ctx.globalAlpha = 1;
        }
        this.roundRect(ctx, x, y, cellW, cellH, 3 * scale);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawPulseSphere(params: {
    ctx: CanvasRenderingContext2D;
    centerX: number;
    centerY: number;
    baseRadius: number;
    scale: number;
    elapsedSec: number;
    spectrum: Float32Array;
    state: StudioState;
  }): void {
    const { ctx, centerX, centerY, baseRadius, scale, elapsedSec, spectrum, state } = params;
    const count = 140;
    const golden = Math.PI * (3 - Math.sqrt(5));
    const baseR = baseRadius * (1.02 + this.smoothBass * 0.16);
    const cosY = Math.cos(this.sphereAngle);
    const sinY = Math.sin(this.sphereAngle);
    const tilt = 0.35;
    const cosX = Math.cos(tilt);
    const sinX = Math.sin(tilt);

    ctx.save();
    for (let i = 0; i < count; i += 1) {
      const yNorm = 1 - (i / (count - 1)) * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
      const theta = golden * i;
      const specIdx = i % spectrum.length;
      const bump = 1 + (spectrum[specIdx] ?? 0) * 0.36;

      let x = Math.cos(theta) * radiusAtY * baseR * bump;
      let y = yNorm * baseR * bump;
      let z = Math.sin(theta) * radiusAtY * baseR * bump;

      // Rotate Y then X
      const rx = x * cosY + z * sinY;
      const rz = -x * sinY + z * cosY;
      const ry = y * cosX - rz * sinX;
      const fz = y * sinX + rz * cosX;

      const depth = (fz + baseR * 1.4) / (baseR * 2.8);
      const px = centerX + rx;
      const py = centerY + ry;
      const dotR = Math.max(1.5, (2.2 + depth * 4.2) * scale);
      const color = samplePaletteColor(
        (yNorm + 1) * 0.5,
        state.colorMode,
        state.colorPrimary,
        state.colorSecondary,
        state.colorTertiary,
        elapsedSec * 0.3
      );

      ctx.fillStyle = color;
      ctx.globalAlpha = Math.max(0.16, Math.min(0.95, 0.25 + depth * 0.72));
      ctx.beginPath();
      ctx.arc(px, py, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPrismTunnel(params: {
    ctx: CanvasRenderingContext2D;
    centerX: number;
    centerY: number;
    baseRadius: number;
    scale: number;
    elapsedSec: number;
    state: StudioState;
  }): void {
    const { ctx, centerX, centerY, baseRadius, scale, elapsedSec, state } = params;
    const layers = 10;
    const sides = 6;
    const flow = (elapsedSec * (0.42 + this.smoothBass * 0.5)) % 1;

    ctx.save();
    ctx.translate(centerX, centerY);
    for (let i = 0; i < layers; i += 1) {
      const progress = ((i + flow) / layers);
      const r = baseRadius * (0.28 + Math.pow(progress, 1.85) * 2.85);
      const rot = elapsedSec * 0.2 + progress * 0.75;
      const color = samplePaletteColor(
        progress,
        state.colorMode,
        state.colorPrimary,
        state.colorSecondary,
        state.colorTertiary,
        elapsedSec * 0.2
      );

      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.2, (state.barThickness * 0.7 + progress * 2.4) * scale);
      ctx.globalAlpha = Math.sin(progress * Math.PI) * (0.62 + this.smoothBass * 0.35);
      ctx.beginPath();
      for (let s = 0; s <= sides; s += 1) {
        const angle = rot + (s / sides) * Math.PI * 2;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawKaleidoscope(params: {
    ctx: CanvasRenderingContext2D;
    centerX: number;
    centerY: number;
    baseRadius: number;
    scale: number;
    elapsedSec: number;
    spectrum: Float32Array;
    state: StudioState;
  }): void {
    const { ctx, centerX, centerY, baseRadius, scale, elapsedSec, spectrum, state } = params;
    const symmetry = 8;
    const stepAngle = (Math.PI * 2) / symmetry;
    const spin = elapsedSec * (0.16 + this.smoothBass * 0.12);
    const pulseR = baseRadius * (0.9 + this.smoothBass * 0.2 + this.beatImpulse * 0.1);
    const rings = 2;

    ctx.save();
    ctx.translate(centerX, centerY);

    if (state.glowIntensity > 0.08) {
      const aura = ctx.createRadialGradient(0, 0, pulseR * 0.2, 0, 0, pulseR * 1.9);
      aura.addColorStop(0, rgbaString(state.colorPrimary, state.glowIntensity * 0.24));
      aura.addColorStop(0.55, rgbaString(state.colorSecondary, state.glowIntensity * 0.12));
      aura.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, pulseR * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let ring = 0; ring < rings; ring += 1) {
      const dir = ring === 0 ? 1 : -1;
      const rScale = ring === 0 ? 1.0 : 1.38;
      ctx.save();
      ctx.rotate(spin * dir + ring * (stepAngle * 0.5));
      for (let s = 0; s < symmetry; s += 1) {
        ctx.save();
        ctx.rotate(s * stepAngle);
        const samples = 14;
        for (let mirror = -1; mirror <= 1; mirror += 2) {
          ctx.beginPath();
          for (let i = 0; i <= samples; i += 1) {
            const u = i / samples;
            const specIdx = Math.min(spectrum.length - 1, Math.floor(u * (spectrum.length * 0.75)));
            const energy = spectrum[specIdx] ?? 0;
            const angle = mirror * u * (stepAngle * 0.48);
            const r = pulseR * rScale * (0.42 + u * 0.55) + energy * baseRadius * (ring === 0 ? 0.52 : 0.42);
            const x = Math.cos(angle) * r;
            const y = Math.sin(angle) * r;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          const col = samplePaletteColor(
            (s / symmetry + ring * 0.35) % 1,
            state.colorMode,
            state.colorPrimary,
            state.colorSecondary,
            state.colorTertiary,
            elapsedSec * 0.25
          );
          ctx.strokeStyle = col;
          ctx.lineWidth = Math.max(1.3, (state.barThickness * (ring === 0 ? 0.95 : 0.65)) * scale);
          ctx.globalAlpha = ring === 0 ? 0.92 : 0.58;
          ctx.stroke();

          if (ring === 0) {
            ctx.fillStyle = col;
            ctx.globalAlpha = 0.08 + this.smoothBass * 0.1;
            ctx.fill();
          }
        }
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private drawFrequencyDna(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    centerY: number;
    scale: number;
    elapsedSec: number;
    spectrum: Float32Array;
    state: StudioState;
  }): void {
    const { ctx, width, centerY, scale, elapsedSec, spectrum, state } = params;
    const spanW = width * 0.8;
    const startX = (width - spanW) * 0.5;
    const nodes = 44;
    const ampBase = (78 + this.smoothBass * 70 + this.beatImpulse * 28) * scale;
    const phase = elapsedSec * (1.8 + this.smoothMid * 0.9);

    ctx.save();
    // Draw connecting frequency rungs first
    for (let i = 0; i < nodes; i += 1) {
      const t = i / (nodes - 1);
      const specIdx = Math.min(spectrum.length - 1, Math.floor(Math.abs(t - 0.5) * 2 * (spectrum.length - 1)));
      const energy = spectrum[specIdx] ?? 0;
      const env = 0.35 + 0.65 * Math.sin(t * Math.PI);
      const theta = t * Math.PI * 5.2 + phase;
      const amp = (ampBase + energy * 95 * scale) * env;
      const x = startX + t * spanW;
      const y1 = centerY + Math.sin(theta) * amp;
      const y2 = centerY - Math.sin(theta) * amp;
      const depth = 0.4 + 0.6 * (0.5 + 0.5 * Math.cos(theta));

      const color = samplePaletteColor(
        t,
        state.colorMode,
        state.colorPrimary,
        state.colorSecondary,
        state.colorTertiary,
        elapsedSec * 0.35
      );
      ctx.strokeStyle = color;
      ctx.globalAlpha = (0.25 + energy * 0.5) * depth;
      ctx.lineWidth = Math.max(1.2, state.barThickness * scale * 0.65);
      ctx.beginPath();
      ctx.moveTo(x, y1);
      ctx.lineTo(x, y2);
      ctx.stroke();

      // Strand nodes
      const dotR = Math.max(2.2, (3.2 + energy * 5.5) * scale * (0.75 + depth * 0.4));
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.9 * depth;
      ctx.beginPath();
      ctx.arc(x, y1, dotR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = state.colorSecondary;
      ctx.globalAlpha = 0.85 * (1.15 - depth * 0.5);
      ctx.beginPath();
      ctx.arc(x, y2, dotR * 0.92, 0, Math.PI * 2);
      ctx.fill();
    }

    // Two smooth intertwined backbone curves
    for (let strand = 0; strand < 2; strand += 1) {
      const sign = strand === 0 ? 1 : -1;
      ctx.beginPath();
      for (let i = 0; i < nodes; i += 1) {
        const t = i / (nodes - 1);
        const specIdx = Math.min(spectrum.length - 1, Math.floor(Math.abs(t - 0.5) * 2 * (spectrum.length - 1)));
        const energy = spectrum[specIdx] ?? 0;
        const env = 0.35 + 0.65 * Math.sin(t * Math.PI);
        const theta = t * Math.PI * 5.2 + phase;
        const amp = (ampBase + energy * 95 * scale) * env;
        const x = startX + t * spanW;
        const y = centerY + sign * Math.sin(theta) * amp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = strand === 0 ? state.colorPrimary : state.colorSecondary;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = Math.max(1.5, state.barThickness * scale * 0.85);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawVinylRing(params: {
    ctx: CanvasRenderingContext2D;
    centerX: number;
    centerY: number;
    baseRadius: number;
    scale: number;
    elapsedSec: number;
    spectrum: Float32Array;
    state: StudioState;
    logoImageEl: HTMLImageElement | null;
    logoPulseScale: number;
  }): void {
    const {
      ctx,
      centerX,
      centerY,
      baseRadius,
      scale,
      elapsedSec,
      spectrum,
      state,
      logoImageEl,
      logoPulseScale,
    } = params;

    const discRadius = baseRadius * 0.98 * (1 + this.smoothBass * state.bassPulseStrength * 0.85);

    ctx.save();
    ctx.translate(centerX, centerY);

    const aura = ctx.createRadialGradient(0, 0, discRadius * 0.8, 0, 0, discRadius * 1.6);
    aura.addColorStop(0, rgbaString(state.colorPrimary, 0.28 + state.glowIntensity * 0.24));
    aura.addColorStop(0.55, rgbaString(state.colorSecondary, 0.09));
    aura.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, discRadius * 1.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(this.vinylAngle);
    const vinylGrad = ctx.createRadialGradient(0, 0, discRadius * 0.25, 0, 0, discRadius);
    vinylGrad.addColorStop(0, "#1c1917");
    vinylGrad.addColorStop(0.65, "#09090b");
    vinylGrad.addColorStop(1, "#18181b");
    ctx.fillStyle = vinylGrad;
    ctx.beginPath();
    ctx.arc(0, 0, discRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = Math.max(0.7, scale * 0.9);
    for (let r = discRadius * 0.44; r < discRadius * 0.95; r += 9.5 * scale) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(255,255,255,0.055)";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, discRadius, -0.35, 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, discRadius, Math.PI - 0.35, Math.PI + 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const ringCount = 84;
    const drawWaveRing = () => {
      ctx.beginPath();
      for (let i = 0; i <= ringCount; i += 1) {
        const angle = (i / ringCount) * Math.PI * 2;
        const specIdx = Math.floor(((i % ringCount) / ringCount) * spectrum.length);
        const bump = (spectrum[specIdx] ?? 0) * 34 * scale;
        const r = discRadius + 10 * scale + bump;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    };

    const ringColor = samplePaletteColor(
      0.2,
      state.colorMode,
      state.colorPrimary,
      state.colorSecondary,
      state.colorTertiary,
      elapsedSec * 0.25
    );
    ctx.strokeStyle = ringColor;
    if (state.glowIntensity > 0.12) {
      ctx.globalAlpha = 0.24 * state.glowIntensity;
      ctx.lineWidth = Math.max(4, state.barThickness * scale * 3.4);
      drawWaveRing();
    }
    ctx.globalAlpha = 0.96;
    ctx.lineWidth = Math.max(1.5, state.barThickness * scale);
    drawWaveRing();
    ctx.restore();
  }

  private drawJedagJedug(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    centerX: number;
    centerY: number;
    baseRadius: number;
    scale: number;
    elapsedSec: number;
    spectrum: Float32Array;
    state: StudioState;
  }): void {
    const {
      ctx,
      width,
      height,
      centerX,
      centerY,
      baseRadius,
      scale,
      elapsedSec,
      spectrum,
      state,
    } = params;

    const kick = this.beatImpulse;
    const snare = this.snareImpulse;
    const maxDim = Math.max(width, height);
    const beatSens = Math.max(0.5, Math.min(2.5, state.beatSensitivity ?? 1.15));
    const dropScale = 1 + kick * 0.16 * beatSens + this.smoothBass * 0.08;
    const ringRadius = baseRadius * dropScale;

    ctx.save();

    // 1. Strobe corner flash on hard kick drops
    if (kick > 0.25) {
      const flashAlpha = Math.min(0.28, (kick - 0.2) * 0.34);
      const flashColor = this.beatPolarity > 0 ? state.colorPrimary : state.colorSecondary;
      const cornerGrad = ctx.createRadialGradient(
        centerX,
        centerY,
        ringRadius * 0.4,
        centerX,
        centerY,
        maxDim * 0.72,
      );
      cornerGrad.addColorStop(0, "rgba(0,0,0,0)");
      cornerGrad.addColorStop(1, rgbaString(flashColor, flashAlpha));
      ctx.fillStyle = cornerGrad;
      ctx.fillRect(0, 0, width, height);
    }

    // 2. Rotating laser strobe rays
    const rayCount = 12;
    const rayRot = elapsedSec * (0.45 + kick * 1.4);
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(rayRot);
    for (let r = 0; r < rayCount; r++) {
      const a = (r / rayCount) * Math.PI * 2;
      const rayAlpha = 0.05 + kick * 0.18 + snare * 0.1;
      const rayColor = samplePaletteColor(
        r / rayCount,
        state.colorMode,
        state.colorPrimary,
        state.colorSecondary,
        state.colorTertiary,
        elapsedSec * 0.25,
      );
      ctx.save();
      ctx.rotate(a);
      const rayGrad = ctx.createLinearGradient(ringRadius * 0.9, 0, maxDim * 0.65, 0);
      rayGrad.addColorStop(0, rgbaString(rayColor, rayAlpha));
      rayGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(ringRadius * 0.85, -2 * scale);
      ctx.lineTo(maxDim * 0.65, -(20 + kick * 34) * scale);
      ctx.lineTo(maxDim * 0.65, (20 + kick * 34) * scale);
      ctx.lineTo(ringRadius * 0.85, 2 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 3. Expanding shockwave rings triggered by kicks
    for (const sw of this.shockwaves) {
      const r = Math.min(width, height) * sw.radius * 0.58;
      ctx.beginPath();
      ctx.arc(centerX, centerY, r, 0, Math.PI * 2);
      ctx.strokeStyle = rgbaString(sw.color, sw.alpha);
      ctx.lineWidth = sw.width * scale;
      ctx.stroke();
    }

    // 4. Chromatic RGB split rings (classic Jedag Jedug punch)
    const splitOffset = (3 + kick * 14 * beatSens + snare * 5) * scale;
    const drawSplitRing = (dx: number, dy: number, color: string, alpha: number, lw: number) => {
      ctx.beginPath();
      ctx.arc(centerX + dx, centerY + dy, ringRadius, 0, Math.PI * 2);
      ctx.strokeStyle = rgbaString(color, alpha);
      ctx.lineWidth = lw;
      ctx.stroke();
    };
    drawSplitRing(-splitOffset, -splitOffset * 0.35, "#ff0055", 0.55 + kick * 0.35, 3.2 * scale);
    drawSplitRing(splitOffset, splitOffset * 0.35, "#00f2ff", 0.55 + kick * 0.35, 3.2 * scale);
    drawSplitRing(0, 0, "#ffffff", 0.82, Math.max(2, state.barThickness * scale * 0.9));

    // 5. Punchy mirrored circular beat spikes with RGB ghost edge
    const spikeCount = 64;
    ctx.lineCap = "round";
    for (let i = 0; i < spikeCount; i++) {
      const halfIdx = i < spikeCount / 2 ? i : spikeCount - 1 - i;
      const specIdx = Math.floor((halfIdx / (spikeCount / 2)) * (spectrum.length - 1));
      const energy = spectrum[specIdx] ?? 0;
      const angle = (i / spikeCount) * Math.PI * 2 - Math.PI / 2 + Math.sin(elapsedSec * 2) * kick * 0.08;
      const spikeLen =
        (8 + energy * 148 * (0.8 + beatSens * 0.25) + kick * 42) * scale;

      const x1 = centerX + Math.cos(angle) * (ringRadius + 5 * scale);
      const y1 = centerY + Math.sin(angle) * (ringRadius + 5 * scale);
      const x2 = centerX + Math.cos(angle) * (ringRadius + 5 * scale + spikeLen);
      const y2 = centerY + Math.sin(angle) * (ringRadius + 5 * scale + spikeLen);

      if (kick > 0.18) {
        ctx.strokeStyle = rgbaString("#00f2ff", 0.35 * kick);
        ctx.lineWidth = Math.max(1.8, state.barThickness * scale * 1.15);
        ctx.beginPath();
        ctx.moveTo(x1 + splitOffset * 0.55, y1);
        ctx.lineTo(x2 + splitOffset * 0.55, y2);
        ctx.stroke();
      }

      ctx.strokeStyle = samplePaletteColor(
        i / spikeCount,
        state.colorMode,
        state.colorPrimary,
        state.colorSecondary,
        state.colorTertiary,
        elapsedSec * 0.35,
      );
      ctx.lineWidth = Math.max(2, state.barThickness * scale * (0.95 + kick * 0.35));
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Inner counter-bounce tick
      const innerLen = Math.min(ringRadius * 0.22, (4 + energy * 34 + snare * 16) * scale);
      ctx.strokeStyle = rgbaString(state.colorSecondary, 0.45 + snare * 0.35);
      ctx.lineWidth = Math.max(1.2, state.barThickness * scale * 0.5);
      ctx.beginPath();
      ctx.moveTo(
        centerX + Math.cos(angle) * (ringRadius - 4 * scale),
        centerY + Math.sin(angle) * (ringRadius - 4 * scale),
      );
      ctx.lineTo(
        centerX + Math.cos(angle) * (ringRadius - 4 * scale - innerLen),
        centerY + Math.sin(angle) * (ringRadius - 4 * scale - innerLen),
      );
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawCircularBars(params: {
    ctx: CanvasRenderingContext2D;
    centerX: number;
    centerY: number;
    baseRadius: number;
    scale: number;
    elapsedSec: number;
    spectrum: Float32Array;
    state: StudioState;
  }): void {
    const { ctx, centerX, centerY, baseRadius, scale, elapsedSec, spectrum, state } = params;
    const segments = 6;
    const barCount = 48;
    const innerR = baseRadius * (0.98 + this.smoothBass * 0.08);
    const maxLen = Math.min(baseRadius * 0.64, 130 * scale);
    const segLen = maxLen / segments;
    const segGap = segLen * 0.24;
    const arcStep = (Math.PI * 2) / barCount;

    ctx.save();
    ctx.translate(centerX, centerY);
    for (let i = 0; i < barCount; i += 1) {
      const sym = i < barCount / 2 ? i : barCount - 1 - i;
      const specIdx = Math.min(spectrum.length - 1, Math.floor((sym / (barCount / 2)) * (spectrum.length - 1)));
      const val = Math.min(1, spectrum[specIdx] ?? 0);
      const activeSegs = Math.max(1, Math.round(val * segments));
      const angle = i * arcStep - Math.PI / 2;
      const col = samplePaletteColor(sym / (barCount / 2), state.colorMode, state.colorPrimary, state.colorSecondary, state.colorTertiary, elapsedSec * 0.35);

      ctx.save();
      ctx.rotate(angle);
      const barW = Math.max(3, Math.min(10 * scale, innerR * arcStep * 0.62));
      for (let s = 0; s < activeSegs; s += 1) {
        const y0 = innerR + s * segLen;
        ctx.fillStyle = s === activeSegs - 1 ? state.colorSecondary : col;
        ctx.globalAlpha = 0.55 + (s / segments) * 0.45;
        this.roundRect(ctx, -barW / 2, y0, barW, Math.max(2, segLen - segGap), 2 * scale);
        ctx.fill();
      }
      // Glowing peak dot
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, innerR + activeSegs * segLen + 4 * scale, Math.max(1.5, 2.2 * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawMountainScape(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    centerY: number;
    scale: number;
    elapsedSec: number;
    spectrum: Float32Array;
    state: StudioState;
  }): void {
    const { ctx, width, height, centerY, scale, elapsedSec, spectrum, state } = params;
    const isPortrait = height > width * 1.15;
    const horizonY = centerY + (isPortrait ? height * 0.04 : height * 0.05);
    const layers = 4;
    const ridgeW = width * 0.92;
    const startX = (width - ridgeW) / 2;
    const maxAmp = (isPortrait ? 92 : 128) * scale;

    ctx.save();
    // Horizon glow sun
    const sunR = Math.min(width, height) * 0.14 * (1 + this.smoothBass * 0.08);
    const sunGrad = ctx.createRadialGradient(width / 2, horizonY - sunR * 0.25, 0, width / 2, horizonY - sunR * 0.25, sunR * 1.6);
    sunGrad.addColorStop(0, rgbaString(state.colorSecondary, 0.55));
    sunGrad.addColorStop(0.55, rgbaString(state.colorPrimary, 0.24));
    sunGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(width / 2, horizonY - sunR * 0.25, sunR * 1.6, 0, Math.PI * 2);
    ctx.fill();

    for (let l = layers - 1; l >= 0; l -= 1) {
      const layerFrac = l / (layers - 1);
      const baseY = horizonY + (layers - 1 - l) * 18 * scale - l * 10 * scale;
      const amp = maxAmp * (0.45 + (1 - layerFrac) * 0.6);
      const steps = 40;
      const color = samplePaletteColor(layerFrac, state.colorMode, state.colorPrimary, state.colorSecondary, state.colorTertiary, elapsedSec * 0.22);

      ctx.beginPath();
      ctx.moveTo(startX, baseY + 12 * scale);
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const sym = 1 - Math.abs(t * 2 - 1);
        const sIdx = Math.min(spectrum.length - 1, Math.floor((sym * 0.9) * (spectrum.length - 1)));
        const peak = (spectrum[sIdx] ?? 0) * Math.pow(sym, 0.55);
        const ridgeWave = Math.sin(t * Math.PI * (3 + l) + elapsedSec * (0.4 + l * 0.15)) * 0.18;
        const x = startX + t * ridgeW;
        const y = baseY - Math.max(4 * scale, (peak + ridgeWave) * amp * (0.72 + this.smoothBass * 0.35));
        ctx.lineTo(x, y);
      }
      ctx.lineTo(startX + ridgeW, baseY + 12 * scale);
      ctx.closePath();

      const fillGrad = ctx.createLinearGradient(0, baseY - amp, 0, baseY + 14 * scale);
      fillGrad.addColorStop(0, rgbaString(color, 0.38 - layerFrac * 0.16));
      fillGrad.addColorStop(1, rgbaString("#09090b", 0.72));
      ctx.fillStyle = fillGrad;
      ctx.fill();

      ctx.strokeStyle = rgbaString(color, 0.85 - layerFrac * 0.25);
      ctx.lineWidth = Math.max(1.4, (2.6 - layerFrac * 0.8) * scale);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawAuroraCurtain(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    centerY: number;
    scale: number;
    elapsedSec: number;
    spectrum: Float32Array;
    state: StudioState;
  }): void {
    const { ctx, width, height, centerY, scale, elapsedSec, spectrum, state } = params;
    const rays = 56;
    const spanW = width * 0.92;
    const startX = (width - spanW) / 2;
    const stepX = spanW / (rays - 1);
    const maxH = Math.min(height * 0.36, 280 * scale);

    ctx.save();
    for (let i = 0; i < rays; i += 1) {
      const t = i / (rays - 1);
      const sym = 1 - Math.abs(t * 2 - 1);
      const sIdx = Math.min(spectrum.length - 1, Math.floor(sym * (spectrum.length - 1)));
      const e = spectrum[sIdx] ?? 0;
      const sway = Math.sin(t * 8 + elapsedSec * 1.1) * 18 * scale;
      const x = startX + i * stepX;
      const h = (38 + e * maxH + this.smoothBass * 28 * scale) * (0.55 + sym * 0.5);
      const topY = centerY - h * 0.62 + sway;
      const botY = centerY + h * 0.38 + sway * 0.4;
      const col = samplePaletteColor(t, state.colorMode, state.colorPrimary, state.colorSecondary, state.colorTertiary, elapsedSec * 0.25);

      const grad = ctx.createLinearGradient(x, topY, x, botY);
      grad.addColorStop(0, rgbaString(col, 0));
      grad.addColorStop(0.32, rgbaString(col, 0.25 + e * 0.52));
      grad.addColorStop(0.7, rgbaString(state.colorSecondary, 0.32 + e * 0.45));
      grad.addColorStop(1, rgbaString(state.colorSecondary, 0));

      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(2, stepX * (0.68 + e * 0.35));
      ctx.beginPath();
      ctx.moveTo(x, topY);
      ctx.lineTo(x + sway * 0.28, botY);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHeartPulse(params: {
    ctx: CanvasRenderingContext2D;
    centerX: number;
    centerY: number;
    baseRadius: number;
    scale: number;
    elapsedSec: number;
    spectrum: Float32Array;
    state: StudioState;
  }): void {
    const { ctx, centerX, centerY, baseRadius, scale, elapsedSec, spectrum, state } = params;
    const outerR = baseRadius * (1.28 + this.smoothBass * 0.14);

    ctx.save();
    ctx.translate(centerX, centerY);

    // Concentric radar rings
    for (let r = 1; r <= 3; r += 1) {
      ctx.strokeStyle = rgbaString(state.colorPrimary, 0.28 - r * 0.06);
      ctx.lineWidth = Math.max(1, 1.5 * scale);
      ctx.beginPath();
      ctx.arc(0, 0, outerR * (r / 3), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Sweeping radar beam
    const sweepAngle = elapsedSec * 1.45;
    ctx.strokeStyle = rgbaString(state.colorSecondary, 0.85);
    ctx.lineWidth = Math.max(1.5, 2.2 * scale);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(sweepAngle) * outerR, Math.sin(sweepAngle) * outerR);
    ctx.stroke();

    // Circular ECG waveform trace
    const pts = 96;
    ctx.beginPath();
    for (let i = 0; i <= pts; i += 1) {
      const idx = i % pts;
      const angle = (idx / pts) * Math.PI * 2 - Math.PI / 2;
      const sym = idx < pts / 2 ? idx : pts - idx;
      const sIdx = Math.min(spectrum.length - 1, Math.floor((sym / (pts / 2)) * (spectrum.length - 1)));
      const val = spectrum[sIdx] ?? 0;
      const sharp = Math.pow(val, 1.5) * (idx % 3 === 0 ? 1.25 : 0.45);
      const rad = outerR * 0.78 + (sharp - 0.18) * baseRadius * 0.46;
      const x = Math.cos(angle) * rad;
      const y = Math.sin(angle) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = state.colorPrimary;
    ctx.lineWidth = Math.max(2, state.barThickness * scale * 1.05);
    if (state.glowIntensity > 0.1) {
      ctx.shadowColor = state.colorPrimary;
      ctx.shadowBlur = 16 * state.glowIntensity * scale;
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Crosshair accents
    ctx.strokeStyle = rgbaString(state.colorSecondary, 0.22);
    ctx.lineWidth = Math.max(1, 1.2 * scale);
    ctx.beginPath();
    ctx.moveTo(-outerR * 1.06, 0);
    ctx.lineTo(outerR * 1.06, 0);
    ctx.moveTo(0, -outerR * 1.06);
    ctx.lineTo(0, outerR * 1.06);
    ctx.stroke();

    ctx.restore();
  }

  private drawGeometricLattice(params: {
    ctx: CanvasRenderingContext2D;
    centerX: number;
    centerY: number;
    baseRadius: number;
    scale: number;
    elapsedSec: number;
    spectrum: Float32Array;
    state: StudioState;
  }): void {
    const { ctx, centerX, centerY, baseRadius, scale, elapsedSec, spectrum, state } = params;
    const layers = 3;
    const sides = 8;

    ctx.save();
    ctx.translate(centerX, centerY);

    for (let l = 0; l < layers; l += 1) {
      const layerR = baseRadius * (0.72 + l * 0.31) * (1 + this.smoothBass * (0.06 + l * 0.03));
      const rot = elapsedSec * (l % 2 === 0 ? 0.24 : -0.19) + l * 0.35;
      const nodes: Array<{ x: number; y: number }> = [];

      for (let i = 0; i < sides; i += 1) {
        const sIdx = Math.min(spectrum.length - 1, Math.floor(((i + l * 3) % sides) / sides * (spectrum.length - 1)));
        const boost = (spectrum[sIdx] ?? 0) * baseRadius * 0.32;
        const a = rot + (i / sides) * Math.PI * 2;
        nodes.push({
          x: Math.cos(a) * (layerR + boost),
          y: Math.sin(a) * (layerR + boost),
        });
      }

      const col = samplePaletteColor(l / (layers - 1), state.colorMode, state.colorPrimary, state.colorSecondary, state.colorTertiary, elapsedSec * 0.25);
      ctx.strokeStyle = rgbaString(col, 0.72 - l * 0.14);
      ctx.lineWidth = Math.max(1.2, (2.2 - l * 0.3) * scale);

      ctx.beginPath();
      nodes.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      ctx.stroke();

      // Inner star chords
      ctx.strokeStyle = rgbaString(state.colorSecondary, 0.24);
      ctx.lineWidth = Math.max(1, 1.2 * scale);
      for (let i = 0; i < sides; i += 2) {
        const next = nodes[(i + 3) % sides];
        ctx.beginPath();
        ctx.moveTo(nodes[i].x, nodes[i].y);
        ctx.lineTo(next.x, next.y);
        ctx.stroke();
      }

      // Glowing vertex nodes
      ctx.fillStyle = state.colorSecondary;
      for (const pt of nodes) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(2.2, (3.4 + this.beatImpulse * 2.2) * scale), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawCenterEmblem(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    centerX: number,
    centerY: number,
    maxRadius: number,
    scale: number,
    state: StudioState,
    logoImageEl: HTMLImageElement | null,
    logoPulseScale: number
  ): void {
    const logoBeat = this.activeLogoBeat;
    const effectiveScale = logoBeat.scale || logoPulseScale;
    const targetDiameter = Math.min(maxRadius * 1.9, state.logoSize * scale * 1.45) * effectiveScale;
    const half = targetDiameter * 0.5;

    const logoOffX =
      ((Number.isFinite(state.logoOffsetX) ? (state.logoOffsetX as number) : 0) / 100) * width;
    const logoOffY =
      ((Number.isFinite(state.logoOffsetY) ? (state.logoOffsetY as number) : 0) / 100) * height;

    ctx.save();
    ctx.translate(centerX + logoOffX + logoBeat.offsetX, centerY + logoOffY + logoBeat.offsetY);
    if (Math.abs(logoBeat.rotationRad) > 0.0001) {
      ctx.rotate(logoBeat.rotationRad);
    }

    if (logoImageEl && logoImageEl.complete && logoImageEl.naturalWidth > 0) {
      if (state.logoGlow) {
        const glowAlpha = Math.min(0.85, 0.35 + logoBeat.flashAlpha * 0.85);
        const glow = ctx.createRadialGradient(0, 0, half * 0.7, 0, 0, half * (1.45 + logoBeat.flashAlpha * 0.35));
        glow.addColorStop(0, rgbaString(state.logoGlowColor || state.colorPrimary, glowAlpha));
        glow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, half * (1.45 + logoBeat.flashAlpha * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      if (state.logoShape === "circle") {
        ctx.beginPath();
        ctx.arc(0, 0, half, 0, Math.PI * 2);
        ctx.save();
        ctx.clip();
        const rect = computeCoverRect(logoImageEl.naturalWidth, logoImageEl.naturalHeight, targetDiameter, targetDiameter);
        ctx.drawImage(logoImageEl, rect.sx, rect.sy, rect.sw, rect.sh, -half, -half, targetDiameter, targetDiameter);
        ctx.restore();
        ctx.strokeStyle = rgbaString(state.logoGlowColor || state.colorPrimary, 0.72);
        ctx.lineWidth = Math.max(1.2, 2.2 * scale);
        ctx.beginPath();
        ctx.arc(0, 0, half, 0, Math.PI * 2);
        ctx.stroke();
      } else if (state.logoShape === "square") {
        const radius = 14 * scale;
        this.roundRect(ctx, -half, -half, targetDiameter, targetDiameter, radius);
        ctx.save();
        ctx.clip();
        const rect = computeCoverRect(logoImageEl.naturalWidth, logoImageEl.naturalHeight, targetDiameter, targetDiameter);
        ctx.drawImage(logoImageEl, rect.sx, rect.sy, rect.sw, rect.sh, -half, -half, targetDiameter, targetDiameter);
        ctx.restore();
        ctx.strokeStyle = rgbaString(state.logoGlowColor || state.colorPrimary, 0.65);
        ctx.lineWidth = Math.max(1.2, 2 * scale);
        this.roundRect(ctx, -half, -half, targetDiameter, targetDiameter, radius);
        ctx.stroke();
      } else {
        const aspect = logoImageEl.naturalWidth / logoImageEl.naturalHeight;
        const w = aspect >= 1 ? targetDiameter : targetDiameter * aspect;
        const h = aspect >= 1 ? targetDiameter / aspect : targetDiameter;
        ctx.drawImage(logoImageEl, -w / 2, -h / 2, w, h);
      }
    } else {
      const innerR = Math.min(half * 0.94, maxRadius * 0.74);
      if (state.logoGlow) {
        const glowAlpha = Math.min(0.85, 0.34 + logoBeat.flashAlpha * 0.85);
        const glow = ctx.createRadialGradient(0, 0, innerR * 0.85, 0, 0, innerR * (1.48 + logoBeat.flashAlpha * 0.3));
        glow.addColorStop(0, rgbaString(state.logoGlowColor || state.colorPrimary, glowAlpha));
        glow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, innerR * (1.48 + logoBeat.flashAlpha * 0.3), 0, Math.PI * 2);
        ctx.fill();
      }

      const discGrad = ctx.createRadialGradient(0, -innerR * 0.25, 0, 0, 0, innerR);
      if (state.themeMode === "light") {
        discGrad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
        discGrad.addColorStop(1, "rgba(226, 232, 240, 0.95)");
      } else {
        discGrad.addColorStop(0, "rgba(28, 28, 32, 0.92)");
        discGrad.addColorStop(1, "rgba(9, 9, 11, 0.96)");
      }
      ctx.fillStyle = discGrad;
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rgbaString(state.logoGlowColor || state.colorPrimary, 0.65);
      ctx.lineWidth = Math.max(1.2, 2.0 * scale);
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.stroke();

      const stopWords = new Set(["di", "ke", "dan", "yang", "dari", "in", "of", "the", "to", "a", "an"]);
      const meaningfulWords = (state.songTitle || "TY")
        .split(/\s+/)
        .filter((w) => w.length > 0 && !stopWords.has(w.toLowerCase()));
      const sourceWords =
        meaningfulWords.length > 0
          ? meaningfulWords
          : (state.songTitle || "TY").split(/\s+/).filter(Boolean);
      const initials =
        sourceWords
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() ?? "")
          .join("") || "TY";

      const monogramInk = ensureReadableTextColor(
        state.titleColor || "#f8fafc",
        state.themeMode === "light",
        "#0f172a",
        "#f8fafc"
      );
      ctx.fillStyle = rgbaString(monogramInk, 0.92);
      ctx.font = `500 ${Math.round(innerR * 0.5)}px ${getFontFamily(state.titleFont)}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(initials, 0, 2 * scale);
    }

    ctx.restore();
  }

  private drawCornerLogo(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    scale: number,
    state: StudioState,
    logoImageEl: HTMLImageElement,
    logoPulseScale: number
  ): void {
    const logoBeat = this.activeLogoBeat;
    const baseSize = state.logoSize * scale * 0.65;
    const effectiveScale = logoBeat.scale || logoPulseScale;
    const size = baseSize * effectiveScale;
    const pad = 42 * scale;
    let baseX = pad;
    let baseY = pad;
    if (state.logoPlacement === "top-right") baseX = width - pad - baseSize;
    else if (state.logoPlacement === "bottom-right") {
      baseX = width - pad - baseSize;
      baseY = height - pad - baseSize;
    }

    const logoOffX =
      ((Number.isFinite(state.logoOffsetX) ? (state.logoOffsetX as number) : 0) / 100) * width;
    const logoOffY =
      ((Number.isFinite(state.logoOffsetY) ? (state.logoOffsetY as number) : 0) / 100) * height;
    const cx = baseX + baseSize * 0.5 + logoOffX + logoBeat.offsetX;
    const cy = baseY + baseSize * 0.5 + logoOffY + logoBeat.offsetY;
    const half = size * 0.5;

    ctx.save();
    ctx.translate(cx, cy);
    if (Math.abs(logoBeat.rotationRad) > 0.0001) {
      ctx.rotate(logoBeat.rotationRad);
    }

    if (state.logoGlow && logoBeat.flashAlpha > 0.02) {
      const glow = ctx.createRadialGradient(0, 0, half * 0.5, 0, 0, half * 1.65);
      glow.addColorStop(0, rgbaString(state.logoGlowColor || state.colorPrimary, Math.min(0.65, logoBeat.flashAlpha)));
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, half * 1.65, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state.logoShape === "circle") {
      ctx.beginPath();
      ctx.arc(0, 0, half, 0, Math.PI * 2);
      ctx.clip();
    } else if (state.logoShape === "square") {
      this.roundRect(ctx, -half, -half, size, size, 10 * scale);
      ctx.clip();
    }
    const rect = computeCoverRect(logoImageEl.naturalWidth, logoImageEl.naturalHeight, size, size);
    ctx.drawImage(logoImageEl, rect.sx, rect.sy, rect.sw, rect.sh, -half, -half, size, size);
    ctx.restore();
  }

  private drawMetadata(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    scale: number,
    centerY: number,
    baseRadius: number,
    state: StudioState,
    opts?: { hasLyrics?: boolean; hasCornerLogo?: boolean }
  ): void {
    const isPortrait = height > width * 1.15;
    const isSquare = !isPortrait && height >= width * 0.85;
    const hasLyrics = Boolean(opts?.hasLyrics);
    const hasBottomLyrics = hasLyrics && state.lyricPosition === "bottom";
    const hasTopLyrics = hasLyrics && state.lyricPosition === "top";
    const hasCenterLyrics = hasLyrics && state.lyricPosition === "center";
    const offsetPx = (state.textOffsetY / 100) * height;

    // Safe vertical band strictly avoiding Visualizer above & Lyrics below
    const visualBottomY =
      state.visualizerMode === "bars" ||
      state.visualizerMode === "led_matrix" ||
      state.visualizerMode === "mountain_scape" ||
      state.visualizerMode === "aurora_curtain"
        ? centerY + height * (isPortrait ? 0.145 : isSquare ? 0.165 : 0.19)
        : state.visualizerMode === "wave" ||
            state.visualizerMode === "silk_ribbon" ||
            state.visualizerMode === "mirror_horizon" ||
            state.visualizerMode === "frequency_dna" ||
            state.visualizerMode === "particles"
          ? centerY + height * (isPortrait ? 0.13 : isSquare ? 0.15 : 0.17)
          : centerY + baseRadius * 1.24 + (isPortrait ? 52 * scale : isSquare ? 48 * scale : 44 * scale);

    let baseY = visualBottomY;
    if (hasCenterLyrics) {
      baseY = Math.max(baseY, height * (isPortrait ? 0.68 : 0.71));
    }

    const minY = hasTopLyrics
      ? height * (isPortrait ? 0.22 : 0.19)
      : height * (isPortrait ? 0.14 : 0.13);
    const maxY = hasBottomLyrics
      ? height * (isPortrait ? 0.705 : isSquare ? 0.72 : 0.745)
      : height * (isPortrait ? 0.84 : 0.835);
    baseY = Math.max(minY, Math.min(maxY, baseY + offsetPx));

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const isLightVideo = state.themeMode === "light";
    const resolvedTitleColor = ensureReadableTextColor(
      state.titleColor || "#f8fafc",
      isLightVideo,
      "#0f172a",
      "#f8fafc"
    );

    let artistAnchorY = baseY + state.titleSize * scale * 0.78;
    if (state.songTitle.trim()) {
      const titleText = state.songTitle.trim();
      let titlePx = Math.round(state.titleSize * scale * (isPortrait ? 0.82 : isSquare ? 0.88 : 1));
      const fontFamily = getFontFamily(state.titleFont);
      const maxTitleW = width * (isPortrait ? 0.84 : 0.86);
      ctx.font = `600 ${titlePx}px ${fontFamily}`;
      let titleLines = this.wrapText(ctx, titleText, maxTitleW).slice(0, 2);

      // Fit gracefully if single long word still overflows narrow portrait canvas
      while (titlePx > 14 * scale && titleLines.some((l) => ctx.measureText(l).width > maxTitleW)) {
        titlePx = Math.round(titlePx * 0.9);
        ctx.font = `600 ${titlePx}px ${fontFamily}`;
        titleLines = this.wrapText(ctx, titleText, maxTitleW).slice(0, 2);
      }

      const lineH = titlePx * 1.18;
      // Keep bottom of wrapped 2-line title above bottom lyrics safe line
      const extraH = (titleLines.length - 1) * lineH;
      const adjustedBaseY = Math.min(baseY, maxY - extraH * 0.55);

      titleLines.forEach((line, idx) => {
        const ly = adjustedBaseY + idx * lineH;
        const tracking = titleLines.length > 1 ? titlePx * Math.min(0.08, state.titleLetterSpacing) : titlePx * state.titleLetterSpacing;
        ctx.fillStyle = isLightVideo ? "rgba(255,255,255,0.65)" : "rgba(0,0,0,0.62)";
        this.fillTextWithTracking(ctx, line, width / 2, ly + 2.5 * scale, tracking);
        ctx.fillStyle = resolvedTitleColor;
        this.fillTextWithTracking(ctx, line, width / 2, ly, tracking);
      });
      artistAnchorY = adjustedBaseY + extraH + titlePx * 0.86;
    }

    if (state.artistName.trim()) {
      const artistPx = Math.round(Math.max(13, state.titleSize * 0.34) * scale * (isPortrait ? 0.88 : isSquare ? 0.92 : 1));
      ctx.font = `${isLightVideo ? 500 : 300} ${artistPx}px "Plus Jakarta Sans", ui-sans-serif, sans-serif`;
      ctx.fillStyle = rgbaString(resolvedTitleColor, 0.8);
      const clampedArtistY = Math.min(
        hasBottomLyrics ? height * (isPortrait ? 0.755 : isSquare ? 0.775 : 0.8) : height * 0.9,
        artistAnchorY
      );
      this.fillTextWithTracking(
        ctx,
        state.artistName.trim().toUpperCase(),
        width / 2,
        clampedArtistY,
        artistPx * 0.2
      );
    }

    if (state.watermark.trim()) {
      const wmPx = Math.round(13 * scale * (isPortrait ? 0.92 : 1));
      const logoConflictBR = Boolean(opts?.hasCornerLogo && state.logoPlacement === "bottom-right");
      ctx.textAlign = logoConflictBR ? "left" : "right";
      ctx.font = `400 ${wmPx}px "Plus Jakarta Sans", ui-sans-serif, sans-serif`;
      ctx.fillStyle = isLightVideo ? "rgba(15, 23, 42, 0.58)" : "rgba(244, 244, 245, 0.56)";
      const wmX = logoConflictBR ? 28 * scale : width - 30 * scale;
      const wmY = height - (isPortrait ? 24 : 26) * scale;
      ctx.fillText(state.watermark.trim(), wmX, wmY);
    }

    ctx.restore();
  }

  private drawLyrics(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    scale: number,
    timeSec: number,
    elapsedSec: number,
    isPlaying: boolean,
    lyrics: LyricLine[],
    state: StudioState
  ): void {
    const activeIndex = findActiveLyricIndex(lyrics, timeSec);

    // STRICT VOCAL GATING: Never show lyrics before playback reaches the singer's timestamp
    if (state.lyricHideBeforeVoice) {
      if (activeIndex < 0) return;
      if (!isLyricLineActiveWindow(lyrics, activeIndex, timeSec)) return;
    } else if (activeIndex < 0) {
      // Only preview line 0 when user explicitly turns off strict gating
      if (timeSec <= 0.05 && lyrics.length === 0) return;
    }

    const resolvedIdx = activeIndex >= 0 ? activeIndex : 0;
    const activeLine = lyrics[resolvedIdx];
    if (!activeLine || activeLine.timeUnset || !activeLine.text.trim()) return;

    if (activeLine.id !== this.lastLyricId) {
      this.lastLyricId = activeLine.id;
      this.lyricChangeElapsed = elapsedSec;
    }

    const lineEnd = getLyricLineEndTime(lyrics, resolvedIdx);
    const fadeOutFactor =
      state.lyricHideBeforeVoice && timeSec > lineEnd - 0.15
        ? Math.max(0, 1 - (timeSec - (lineEnd - 0.15)) / 0.5)
        : 1;

    const transitionProgress = Math.min(1, Math.max(0, (elapsedSec - this.lyricChangeElapsed) / 0.45));
    const eased = 1 - Math.pow(1 - transitionProgress, 3);

    const isPortrait = height > width * 1.15;
    const isSquare = !isPortrait && height >= width * 0.85;
    let y = height * (isPortrait ? 0.84 : isSquare ? 0.865 : 0.89);
    if (state.lyricPosition === "top") {
      y = height * (isPortrait ? 0.16 : isSquare ? 0.125 : 0.11);
    }
    if (state.lyricPosition === "center") {
      y = height * (isPortrait ? 0.54 : 0.52);
    }

    const fontPx = Math.round(state.lyricSize * scale * (isPortrait ? 0.84 : isSquare ? 0.9 : 1));
    const stylePrefix = state.lyricItalic ? "italic " : "";
    const fontFamily = getFontFamily(state.lyricFont);

    ctx.save();
    ctx.textBaseline = "middle";
    ctx.font = `${stylePrefix}500 ${fontPx}px ${fontFamily}`;

    // STRICT SINGLE-SENTENCE DISPLAY: only the single active sentence line is painted
    const singleSentence = activeLine.text.split(/\r?\n/)[0]?.trim() || "";
    if (!singleSentence) {
      ctx.restore();
      return;
    }
    const isLightVideo = state.themeMode === "light";
    const backdropIsLight = state.lyricBackdropTheme === "light";
    const hasVisibleBackdrop = state.lyricBackdropOpacity > 0.08;
    const effectiveLightBehindText = hasVisibleBackdrop ? backdropIsLight : isLightVideo;
    const resolvedLyricColor = ensureReadableTextColor(
      state.lyricColor || "#fef3c7",
      effectiveLightBehindText,
      "#0f172a",
      "#fef3c7"
    );
    const lyricShadowColor = effectiveLightBehindText
      ? "rgba(255, 255, 255, 0.7)"
      : "rgba(0, 0, 0, 0.65)";

    const fullText = singleSentence;
    const maxTextWidth = width * 0.86;
    const maxWrapLines = fontPx >= 48 ? 3 : 2;
    const wrapped = this.wrapText(ctx, fullText, maxTextWidth).slice(0, maxWrapLines);
    const lineHeight = fontPx * 1.28;
    const totalH = (wrapped.length - 1) * lineHeight;

    // Backdrop plate (dark or light selectable) for crisp readability
    if (state.lyricBackdropOpacity > 0.01 && wrapped.length > 0) {
      const widest = Math.max(...wrapped.map((l) => ctx.measureText(l).width));
      const padX = Math.max(24, fontPx * 0.72) * scale;
      const padY = Math.max(12, fontPx * 0.34) * scale;
      const boxW = Math.min(width * 0.92, widest + padX * 2);
      const boxH = totalH + fontPx * 1.22 + padY * 2;
      ctx.save();
      ctx.globalAlpha = fadeOutFactor * state.lyricBackdropOpacity;
      ctx.fillStyle = backdropIsLight ? "#f8fafc" : "#09090b";
      this.roundRect(ctx, width / 2 - boxW / 2, y - boxH / 2, boxW, boxH, 16 * scale);
      ctx.fill();
      if (backdropIsLight) {
        ctx.strokeStyle = "rgba(15, 23, 42, 0.14)";
        ctx.lineWidth = Math.max(1, 1.5 * scale);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Real-time vocal presence boost (gated against lyricVocalGate threshold)
    const gate = Math.max(0, state.lyricVocalGate);
    const vocalAboveGate = isPlaying ? Math.max(0, this.smoothVocal - gate) : 0.22;
    const vocalBoost = Math.max(0, Math.min(1.4, vocalAboveGate / Math.max(0.12, 1 - gate)));

    // Line-level progress (used for classic karaoke sweep & typewriter)
    const lineProgress = getLyricLineProgress(lyrics, resolvedIdx, timeSec);

    // Optional next-line dimmed preview (only if user enables lyricShowNextLine)
    const drawNextLinePreview = () => {
      if (!state.lyricShowNextLine) return;
      const nextLine = resolvedIdx + 1 < lyrics.length ? lyrics[resolvedIdx + 1] : null;
      if (!nextLine || !nextLine.text.trim()) return;
      ctx.save();
      ctx.textAlign = "center";
      ctx.font = `${stylePrefix}400 ${Math.round(fontPx * 0.68)}px ${fontFamily}`;
      ctx.globalAlpha = 0.36 * fadeOutFactor;
      ctx.fillStyle = state.lyricColor || "#fef3c7";
      ctx.fillText(nextLine.text.trim(), width / 2, y + totalH / 2 + fontPx * 1.32);
      ctx.restore();
    };

    // PER-WORD VOCAL-SENSITIVE RENDERING (when lyricWordSync is enabled)
    if (state.lyricWordSync && (state.lyricAnimation === "karaoke" || state.lyricWordMode === "reveal" || state.lyricWordMode === "bounce")) {
      const nextLineTime = resolvedIdx + 1 < lyrics.length ? lyrics[resolvedIdx + 1].time : null;
      const schedule = computeWordSchedule(activeLine, nextLineTime);
      const activeWordIdx = getActiveWordIndex(schedule, timeSec);

      // If user strictly hides lyrics before singer hits first word, wait cleanly
      if (state.lyricHideBeforeVoice && activeWordIdx < 0) {
        ctx.restore();
        return;
      }

      // Distribute scheduled words across wrapped lines preserving exact word order
      const wordLines: Array<Array<{ wordIdx: number; text: string; width: number }>> = [];
      let wCursor = 0;
      const spaceW = ctx.measureText(" ").width;

      for (const textRow of wrapped) {
        const rowTokens = textRow.split(/\s+/).filter(Boolean);
        const entries: Array<{ wordIdx: number; text: string; width: number }> = [];
        for (const tok of rowTokens) {
          const widthPx = ctx.measureText(tok).width;
          entries.push({ wordIdx: Math.min(schedule.length - 1, wCursor), text: tok, width: widthPx });
          wCursor += 1;
        }
        if (entries.length > 0) wordLines.push(entries);
      }

      const highlightHex = state.karaokeHighlightColor || state.colorPrimary;
      const baseHex = resolvedLyricColor;

      ctx.globalAlpha = fadeOutFactor;
      ctx.textAlign = "left";

      for (let rowIdx = 0; rowIdx < wordLines.length; rowIdx += 1) {
        const row = wordLines[rowIdx];
        const rowTotalW =
          row.reduce((sum, item) => sum + item.width, 0) + spaceW * Math.max(0, row.length - 1);
        let cursorX = width / 2 - rowTotalW / 2;
        const rowY = y - totalH / 2 + rowIdx * lineHeight;

        for (const item of row) {
          const timing = schedule[item.wordIdx];
          const isFuture = timing ? timeSec + 0.025 < timing.start : false;
          const isPast = timing ? timeSec >= timing.end : false;
          const isCurrent = !isFuture && !isPast;

          // Reveal mode hides future words completely until singer reaches them
          if (state.lyricWordMode === "reveal" && isFuture && state.lyricHideBeforeVoice) {
            cursorX += item.width + spaceW;
            continue;
          }

          const wordSpan = timing ? Math.max(0.1, timing.end - timing.start) : 0.4;
          const wordProgress = timing
            ? Math.max(0, Math.min(1, (timeSec - timing.start) / wordSpan))
            : isPast
              ? 1
              : 0;

          const activePop = isCurrent
            ? state.lyricWordMode === "bounce"
              ? 1.08 + vocalBoost * 0.14
              : 1.02 + vocalBoost * 0.06
            : 1.0;
          const activeLift = isCurrent
            ? state.lyricWordMode === "bounce"
              ? -(5 + vocalBoost * 8) * scale
              : -(1.5 + vocalBoost * 2.5) * scale
            : 0;

          const wordCenterX = cursorX + item.width / 2;
          const wordCenterY = rowY + activeLift;

          ctx.save();
          ctx.translate(wordCenterX, wordCenterY);
          ctx.scale(activePop, activePop);

          if (isFuture) {
            // Subtle dim preview when NOT in strict reveal mode
            ctx.globalAlpha = fadeOutFactor * (state.lyricWordMode === "reveal" ? 0.16 : 0.38);
            ctx.fillStyle = lyricShadowColor;
            ctx.fillText(item.text, -item.width / 2, 2 * scale);
            ctx.fillStyle = baseHex;
            ctx.fillText(item.text, -item.width / 2, 0);
          } else if (isPast) {
            ctx.globalAlpha = fadeOutFactor * 0.96;
            ctx.fillStyle = "rgba(0,0,0,0.62)";
            ctx.fillText(item.text, -item.width / 2, 2 * scale);
            ctx.fillStyle = highlightHex;
            ctx.fillText(item.text, -item.width / 2, 0);
          } else {
            // Active word currently sung: layered vocal-reactive glow + partial fill sweep
            const glowAlpha = Math.min(0.65, 0.24 + vocalBoost * 0.36);
            ctx.globalAlpha = fadeOutFactor * 0.42;
            ctx.fillStyle = baseHex;
            ctx.fillText(item.text, -item.width / 2, 0);

            ctx.save();
            const sweepW = state.lyricAnimation === "karaoke" ? item.width * Math.max(0.25, wordProgress) : item.width;
            ctx.beginPath();
            ctx.rect(-item.width / 2 - 4 * scale, -fontPx, sweepW + 8 * scale, fontPx * 2);
            ctx.clip();

            ctx.globalAlpha = fadeOutFactor * glowAlpha;
            ctx.fillStyle = highlightHex;
            ctx.fillText(item.text, -item.width / 2, 1.5 * scale);
            ctx.fillText(item.text, -item.width / 2, -1 * scale);

            ctx.globalAlpha = fadeOutFactor;
            ctx.fillStyle = highlightHex;
            ctx.fillText(item.text, -item.width / 2, 0);
            ctx.restore();
          }

          ctx.restore();
          cursorX += item.width + spaceW;
        }
      }

      // Slim vocal-reactive progress line under karaoke phrase
      const barW = Math.min(width * 0.36, 360 * scale);
      const barY = y + totalH / 2 + fontPx * 0.85;
      ctx.globalAlpha = fadeOutFactor;
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      this.roundRect(ctx, width / 2 - barW / 2, barY, barW, 3 * scale, 2 * scale);
      ctx.fill();
      ctx.fillStyle = highlightHex;
      this.roundRect(
        ctx,
        width / 2 - barW / 2,
        barY,
        barW * Math.max(0.01, lineProgress),
        (3 + vocalBoost * 2) * scale,
        2 * scale
      );
      ctx.fill();

      drawNextLinePreview();
      ctx.restore();
      return;
    }

    // Classic Karaoke Sweep fallback (when per-word sync is disabled)
    ctx.textAlign = "center";
    if (state.lyricAnimation === "karaoke") {
      const totalChars = Math.max(1, wrapped.reduce((sum, l) => sum + l.length, 0));
      let consumed = 0;

      wrapped.forEach((line, idx) => {
        const ly = y - totalH / 2 + idx * lineHeight;
        const measuredW = ctx.measureText(line).width;
        const leftX = width / 2 - measuredW / 2;

        ctx.globalAlpha = fadeOutFactor;
        ctx.fillStyle = lyricShadowColor;
        ctx.fillText(line, width / 2, ly + 2 * scale);
        ctx.fillStyle = rgbaString(resolvedLyricColor, 0.38);
        ctx.fillText(line, width / 2, ly);

        const lineStartFrac = consumed / totalChars;
        const lineEndFrac = (consumed + line.length) / totalChars;
        consumed += line.length;
        const localFrac = Math.max(
          0,
          Math.min(1, (lineProgress - lineStartFrac) / Math.max(0.001, lineEndFrac - lineStartFrac))
        );

        if (localFrac > 0) {
          const clipW = measuredW * localFrac;
          ctx.save();
          ctx.beginPath();
          ctx.rect(leftX - 4 * scale, ly - fontPx * 0.9, clipW + 4 * scale, fontPx * 1.8);
          ctx.clip();
          ctx.fillStyle = rgbaString(state.karaokeHighlightColor || state.colorPrimary, 0.36);
          ctx.fillText(line, width / 2, ly + 1 * scale);
          ctx.fillStyle = state.karaokeHighlightColor || state.colorPrimary;
          ctx.fillText(line, width / 2, ly);
          ctx.restore();
        }
      });

      const barW = Math.min(width * 0.36, 360 * scale);
      const barY = y + totalH / 2 + fontPx * 0.85;
      ctx.fillStyle = effectiveLightBehindText ? "rgba(15,23,42,0.16)" : "rgba(255,255,255,0.16)";
      this.roundRect(ctx, width / 2 - barW / 2, barY, barW, 3 * scale, 2 * scale);
      ctx.fill();
      ctx.fillStyle = state.karaokeHighlightColor || state.colorPrimary;
      this.roundRect(ctx, width / 2 - barW / 2, barY, barW * lineProgress, 3 * scale, 2 * scale);
      ctx.fill();

      drawNextLinePreview();
      ctx.restore();
      return;
    }

    if (state.lyricAnimation === "typewriter") {
      const charCount = Math.max(1, Math.floor(fullText.length * Math.min(1, lineProgress * 1.2)));
      const partial = fullText.slice(0, charCount);
      const cursor = Math.sin(elapsedSec * 7.5) > 0 && charCount < fullText.length ? "|" : "";
      ctx.globalAlpha = fadeOutFactor;
      ctx.fillStyle = lyricShadowColor;
      ctx.fillText(partial + cursor, width / 2, y + 2 * scale);
      ctx.fillStyle = resolvedLyricColor;
      ctx.fillText(partial + cursor, width / 2, y);
      drawNextLinePreview();
      ctx.restore();
      return;
    }

    // MULTI-LINE BOTTOM-TO-TOP SCROLLING MODES (Teleprompter & Cinema Credit Roll)
    if (state.lyricAnimation === "scroll_up" || state.lyricAnimation === "credit_roll") {
      const isCredit = state.lyricAnimation === "credit_roll";
      const anchorY =
        state.lyricPosition === "top"
          ? height * (isPortrait ? 0.22 : 0.2)
          : state.lyricPosition === "center"
            ? height * 0.52
            : height * (isPortrait ? 0.78 : 0.8);
      const rowStep = Math.round(fontPx * (isCredit ? 1.7 : 1.55));
      const clipTop = Math.max(0, anchorY - rowStep * (isCredit ? 2.8 : 2.1));
      const clipBottom = Math.min(height, anchorY + rowStep * (isCredit ? 2.4 : 2.1));
      const highlightHex = state.karaokeHighlightColor || state.colorPrimary;

      // Smooth fractional scroll position between active line start and next line start
      const curStart = activeLine.time;
      const nextStart =
        resolvedIdx + 1 < lyrics.length ? lyrics[resolvedIdx + 1].time : lineEnd + 1.2;
      const span = Math.max(0.4, nextStart - curStart);
      const segProgress = Math.max(0, Math.min(1, (timeSec - curStart) / span));
      // Scroll gently upward during the final 35% of line duration (teleprompter) or continuously (credit roll)
      const smoothScroll = isCredit
        ? segProgress
        : segProgress < 0.65
          ? segProgress * 0.28
          : 0.182 + ((segProgress - 0.65) / 0.35) * 0.818;

      if (state.lyricBackdropOpacity > 0.01) {
        const boxW = Math.min(width * 0.9, Math.max(width * 0.56, 780 * scale));
        const boxH = clipBottom - clipTop;
        ctx.save();
        ctx.globalAlpha = fadeOutFactor * state.lyricBackdropOpacity;
        ctx.fillStyle = backdropIsLight ? "#f8fafc" : "#09090b";
        this.roundRect(ctx, width / 2 - boxW / 2, clipTop, boxW, boxH, 18 * scale);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, clipTop, width, Math.max(10, clipBottom - clipTop));
      ctx.clip();
      ctx.textAlign = "center";

      const rangeStart = Math.max(0, resolvedIdx - 2);
      const rangeEnd = Math.min(lyrics.length - 1, resolvedIdx + 3);
      for (let idx = rangeStart; idx <= rangeEnd; idx += 1) {
        const lineObj = lyrics[idx];
        const text = lineObj.text.split(/\r?\n/)[0]?.trim() || "";
        if (!text) continue;

        const rel = idx - resolvedIdx - smoothScroll;
        const ly = anchorY + rel * rowStep;
        if (ly < clipTop - fontPx || ly > clipBottom + fontPx) continue;

        const distFromFocus = Math.abs(ly - anchorY) / Math.max(1, rowStep * (isCredit ? 2.4 : 1.9));
        const edgeFade = Math.max(0, Math.min(1, 1 - Math.pow(distFromFocus, 1.45)));
        const isCurrent = idx === resolvedIdx;
        const lineFontPx = Math.round(fontPx * (isCurrent ? 1.06 : isCredit ? 0.88 : 0.82));
        ctx.font = `${stylePrefix}${isCurrent ? 600 : 400} ${lineFontPx}px ${fontFamily}`;

        ctx.globalAlpha = Math.max(0.02, edgeFade * (isCurrent ? 1 : 0.56) * fadeOutFactor);
        ctx.fillStyle = lyricShadowColor;
        ctx.fillText(text, width / 2, ly + 2 * scale, maxTextWidth);

        if (isCurrent) {
          ctx.fillStyle = rgbaString(highlightHex, 0.34);
          ctx.fillText(text, width / 2, ly - 1 * scale, maxTextWidth);
          ctx.fillStyle = resolvedLyricColor;
        } else {
          ctx.fillStyle = resolvedLyricColor;
        }
        ctx.fillText(text, width / 2, ly, maxTextWidth);
      }

      ctx.restore();
      ctx.restore();
      return;
    }

    let offsetX = 0;
    let offsetY = 0;
    let alpha = eased * fadeOutFactor;
    let scaleX = 1;
    let scaleY = 1;

    if (state.lyricAnimation === "slide") {
      offsetY = (1 - eased) * 26 * scale;
    } else if (state.lyricAnimation === "slide_down") {
      offsetY = -(1 - eased) * 26 * scale;
    } else if (state.lyricAnimation === "slide_left") {
      offsetX = (1 - eased) * 56 * scale;
    } else if (state.lyricAnimation === "slide_right") {
      offsetX = -(1 - eased) * 56 * scale;
    } else if (state.lyricAnimation === "elastic_drop") {
      const p = transitionProgress;
      const spring =
        p >= 1
          ? 1
          : 1 - Math.exp(-6.5 * p) * Math.cos(p * Math.PI * 3.2);
      offsetY = -(1 - spring) * 52 * scale;
      scaleY = 1 + (1 - p) * Math.sin(p * Math.PI * 4) * 0.14;
    } else if (state.lyricAnimation === "glow") {
      alpha = (0.3 + eased * 0.7 + vocalBoost * 0.14) * fadeOutFactor;
    } else if (state.lyricAnimation === "blur_reveal") {
      offsetY = (1 - eased) * 10 * scale;
      if ("filter" in ctx && transitionProgress < 0.98) {
        const blur = (1 - eased) * 6 * scale;
        ctx.filter = `blur(${blur.toFixed(1)}px)`;
      }
    } else if (state.lyricAnimation === "scale_pop") {
      const s = 0.88 + eased * 0.12 + this.smoothBass * 0.035 + vocalBoost * 0.025;
      scaleX = s;
      scaleY = s;
    } else if (state.lyricAnimation === "zoom_out") {
      const s = 1.28 - eased * 0.28 + this.beatImpulse * 0.02;
      scaleX = s;
      scaleY = s;
    } else if (state.lyricAnimation === "flip_in") {
      scaleY = Math.max(0.05, eased);
    } else if (state.lyricAnimation === "neon_flicker") {
      const flick = transitionProgress < 0.42
        ? (Math.sin(elapsedSec * 48) > -0.15 ? 1 : 0.22)
        : 0.9 + Math.sin(elapsedSec * 12) * 0.1;
      alpha = flick * fadeOutFactor;
    } else if (state.lyricAnimation === "split_reveal") {
      const widest = Math.max(10, ...wrapped.map((l) => ctx.measureText(l).width)) + 20 * scale;
      const openW = widest * Math.max(0.04, eased);
      ctx.beginPath();
      ctx.rect(width / 2 - openW / 2, y - totalH / 2 - fontPx * 1.4, openW, totalH + fontPx * 2.8);
      ctx.clip();
    }

    ctx.globalAlpha = Math.max(0.05, Math.min(1, alpha));
    if (Math.abs(scaleX - 1) > 0.002 || Math.abs(scaleY - 1) > 0.002) {
      ctx.translate(width / 2, y);
      ctx.scale(scaleX, scaleY);
      ctx.translate(-width / 2, -y);
    }

    wrapped.forEach((line, idx) => {
      const waveY =
        state.lyricAnimation === "wave_bounce"
          ? Math.sin(elapsedSec * 6.2 + idx * 1.2) * (4 + vocalBoost * 6) * scale - (1 - eased) * 18 * scale
          : 0;
      const ly = y + offsetY + waveY - totalH / 2 + idx * lineHeight;
      const lx = width / 2 + offsetX;

      if (state.lyricAnimation === "glitch") {
        const jx = (Math.sin(elapsedSec * 36 + idx * 2) * (transitionProgress < 0.5 ? 7 : 2.5 + this.beatImpulse * 5)) * scale;
        ctx.fillStyle = "rgba(255, 0, 85, 0.72)";
        ctx.fillText(line, lx - jx, ly);
        ctx.fillStyle = "rgba(0, 242, 255, 0.72)";
        ctx.fillText(line, lx + jx, ly);
        ctx.fillStyle = resolvedLyricColor;
        ctx.fillText(line, lx, ly);
      } else if (state.lyricAnimation === "spotlight_sweep") {
        const lw = Math.max(40, ctx.measureText(line).width);
        const sweepX = lx - lw * 0.65 + (lineProgress * lw * 1.3);
        const sweepGrad = ctx.createLinearGradient(sweepX - lw * 0.35, ly, sweepX + lw * 0.35, ly);
        sweepGrad.addColorStop(0, rgbaString(resolvedLyricColor, 0.45));
        sweepGrad.addColorStop(0.5, state.karaokeHighlightColor || "#ffffff");
        sweepGrad.addColorStop(1, rgbaString(resolvedLyricColor, 0.45));
        ctx.fillStyle = lyricShadowColor;
        ctx.fillText(line, lx, ly + 2 * scale);
        ctx.fillStyle = sweepGrad;
        ctx.fillText(line, lx, ly);
      } else if (state.lyricAnimation === "glow" || state.lyricAnimation === "neon_flicker") {
        ctx.fillStyle = rgbaString(state.colorPrimary, 0.3 + vocalBoost * 0.25);
        ctx.fillText(line, lx, ly + 1.5 * scale);
        ctx.fillText(line, lx, ly - 1 * scale);
        ctx.fillStyle = resolvedLyricColor;
        ctx.fillText(line, lx, ly);
      } else {
        ctx.fillStyle = lyricShadowColor;
        ctx.fillText(line, lx, ly + 2 * scale);
        ctx.fillStyle = resolvedLyricColor;
        ctx.fillText(line, lx, ly);
      }
    });

    ctx.filter = "none";
    drawNextLinePreview();
    ctx.restore();
  }

  private fillTextWithTracking(
    ctx: CanvasRenderingContext2D,
    text: string,
    centerX: number,
    y: number,
    letterSpacingPx: number
  ): void {
    if (Math.abs(letterSpacingPx) < 0.2) {
      ctx.fillText(text, centerX, y);
      return;
    }
    const chars = Array.from(text);
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const totalWidth = widths.reduce((sum, w) => sum + w, 0) + letterSpacingPx * (chars.length - 1);
    let cursorX = centerX - totalWidth / 2;
    const prevAlign = ctx.textAlign;
    ctx.textAlign = "left";
    for (let i = 0; i < chars.length; i += 1) {
      ctx.fillText(chars[i], cursorX, y);
      cursorX += widths[i] + letterSpacingPx;
    }
    ctx.textAlign = prevAlign;
  }

  private wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines.slice(0, 3);
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }
}
