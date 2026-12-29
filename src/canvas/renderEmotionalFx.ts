import type {
  BgColorEffectId,
  EmotionalFilterId,
  EmotionalParticleId,
  EmotionalStickerId,
  EmotionalVideoEffectId,
  StickerPositionId,
} from "../types/phase2";
import { PROCEDURAL_ANIMATED_BGS, PROCEDURAL_STATIC_BGS } from "../utils/emotionalCatalog";

/** Deterministic pseudo-random in [0, 1) */
function hash01(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

const ALL_PROC_BGS = [...PROCEDURAL_STATIC_BGS, ...PROCEDURAL_ANIMATED_BGS];

export function drawProceduralBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bgId: string,
  timeSec: number,
) {
  const meta = ALL_PROC_BGS.find((b) => b.id === bgId) ?? PROCEDURAL_STATIC_BGS[0];
  const [c1, c2, c3] = meta.palette;
  const maxD = Math.max(width, height);

  ctx.save();

  // Base gradient
  const base = ctx.createLinearGradient(0, 0, width * 0.65, height);
  base.addColorStop(0, c1);
  base.addColorStop(0.55, c2);
  base.addColorStop(1, c3);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  if (!meta.isAnimated) {
    // Rich static atmospheric detail
    const orb1 = ctx.createRadialGradient(width * 0.25, height * 0.28, 0, width * 0.25, height * 0.28, maxD * 0.55);
    orb1.addColorStop(0, `${c1}bb`);
    orb1.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = orb1;
    ctx.fillRect(0, 0, width, height);

    const orb2 = ctx.createRadialGradient(width * 0.78, height * 0.72, 0, width * 0.78, height * 0.72, maxD * 0.5);
    orb2.addColorStop(0, `${c2}99`);
    orb2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = orb2;
    ctx.fillRect(0, 0, width, height);

    // Subtle mountain / horizon silhouette for scenic static presets
    if (bgId === "static_indigo_mountain" || bgId === "static_twilight_lake" || bgId === "static_amber_horizon") {
      ctx.fillStyle = "rgba(0,0,0,0.34)";
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, height * 0.72);
      ctx.lineTo(width * 0.18, height * 0.63);
      ctx.lineTo(width * 0.36, height * 0.71);
      ctx.lineTo(width * 0.58, height * 0.59);
      ctx.lineTo(width * 0.8, height * 0.69);
      ctx.lineTo(width, height * 0.61);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();
    } else if (bgId === "static_sage_mist" || bgId === "static_arctic_blue") {
      // Soft horizontal mist bands
      for (let i = 0; i < 4; i += 1) {
        const y = height * (0.45 + i * 0.13);
        const mg = ctx.createLinearGradient(0, y - height * 0.08, 0, y + height * 0.08);
        mg.addColorStop(0, "rgba(255,255,255,0)");
        mg.addColorStop(0.5, "rgba(255,255,255,0.06)");
        mg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = mg;
        ctx.fillRect(0, y - height * 0.08, width, height * 0.16);
      }
    } else {
      // Gentle film star dust / paper texture dots
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      for (let i = 0; i < 42; i += 1) {
        const x = hash01(i * 3.1 + bgId.length) * width;
        const y = hash01(i * 7.3 + 5) * height;
        const r = 1 + hash01(i * 11.7) * 2.5;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
    return;
  }

  // ---- 10 ANIMATED MOVING BACKGROUNDS (deterministic on timeSec) ----
  const t = timeSec;
  switch (bgId) {
    case "anim_aurora_drift": {
      ctx.globalCompositeOperation = "screen";
      for (let band = 0; band < 4; band += 1) {
        const hue = band % 2 === 0 ? "rgba(20,184,166,0.28)" : "rgba(139,92,246,0.24)";
        ctx.fillStyle = hue;
        ctx.beginPath();
        const baseY = height * (0.28 + band * 0.14);
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += Math.max(16, width / 22)) {
          const wave =
            Math.sin((x / width) * 4 + t * (0.55 + band * 0.18) + band) * height * 0.08 +
            Math.cos((x / width) * 7 - t * 0.4 + band * 2) * height * 0.03;
          ctx.lineTo(x, baseY + wave);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case "anim_rain_streaks": {
      ctx.fillStyle = "rgba(125,211,252,0.06)";
      const glowY = height * (0.25 + 0.06 * Math.sin(t * 0.6));
      const g = ctx.createRadialGradient(width * 0.5, glowY, 0, width * 0.5, glowY, maxD * 0.55);
      g.addColorStop(0, "rgba(56,189,248,0.22)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = "rgba(186,230,253,0.34)";
      ctx.lineWidth = Math.max(1, width / 560);
      for (let i = 0; i < 65; i += 1) {
        const speed = 0.55 + hash01(i * 4.1) * 0.85;
        const x = ((hash01(i * 9.3) * width + t * 28) % (width + 60)) - 30;
        const y = ((hash01(i * 5.7) * height + t * height * speed) % (height + 90)) - 45;
        const len = 18 + hash01(i * 2.7) * 44;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.14, y + len);
        ctx.stroke();
      }
      break;
    }
    case "anim_starfield_warp": {
      const cx = width * 0.5;
      const cy = height * 0.5;
      for (let i = 0; i < 85; i += 1) {
        const angle = hash01(i * 11.1) * Math.PI * 2;
        const phase = (hash01(i * 3.7) + t * (0.22 + hash01(i * 6.3) * 0.25)) % 1;
        const dist = phase * maxD * 0.72;
        const px = cx + Math.cos(angle) * dist;
        const py = cy + Math.sin(angle) * dist;
        const tail = dist * 0.08 + 2;
        ctx.strokeStyle = `rgba(224,231,255,${(phase * 0.85).toFixed(2)})`;
        ctx.lineWidth = 0.8 + phase * 2.2;
        ctx.beginPath();
        ctx.moveTo(px - Math.cos(angle) * tail, py - Math.sin(angle) * tail);
        ctx.lineTo(px, py);
        ctx.stroke();
      }
      break;
    }
    case "anim_bokeh_float": {
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 22; i += 1) {
        const rx = (hash01(i * 5.1) + Math.sin(t * 0.28 + i) * 0.06 + 1) % 1;
        const ry = (hash01(i * 8.9) - t * (0.025 + hash01(i * 2.3) * 0.03) + 10) % 1;
        const r = maxD * (0.045 + hash01(i * 13.7) * 0.085);
        const alpha = 0.1 + 0.1 * Math.sin(t * 1.1 + i * 2.1);
        const col = i % 3 === 0 ? "251,191,36" : i % 3 === 1 ? "245,158,11" : "251,146,60";
        const g = ctx.createRadialGradient(rx * width, ry * height, 0, rx * width, ry * height, r);
        g.addColorStop(0, `rgba(${col},${(alpha * 1.4).toFixed(3)})`);
        g.addColorStop(0.65, `rgba(${col},${(alpha * 0.45).toFixed(3)})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(rx * width, ry * height, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "anim_ocean_waves": {
      // Glowing moon reflection
      const moonX = width * 0.5;
      const moonY = height * 0.28;
      const mg = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, maxD * 0.22);
      mg.addColorStop(0, "rgba(226,232,240,0.85)");
      mg.addColorStop(0.22, "rgba(186,230,253,0.35)");
      mg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = mg;
      ctx.fillRect(0, 0, width, height);

      for (let w = 0; w < 6; w += 1) {
        const yBase = height * (0.52 + w * 0.085);
        ctx.fillStyle = `rgba(${12 + w * 8}, ${48 + w * 14}, ${88 + w * 16}, ${(0.45 + w * 0.08).toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += Math.max(16, width / 28)) {
          const y = yBase + Math.sin((x / width) * (4 + w * 0.6) + t * (0.8 + w * 0.16) + w) * height * 0.022;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case "anim_cloud_drift": {
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 14; i += 1) {
        const x = ((hash01(i * 6.3) * 1.4 + t * (0.018 + (i % 4) * 0.006)) % 1.4 - 0.2) * width;
        const y = height * (0.18 + hash01(i * 4.7) * 0.62);
        const rx = width * (0.22 + hash01(i * 2.1) * 0.18);
        const ry = height * (0.09 + hash01(i * 9.5) * 0.08);
        const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
        g.addColorStop(0, i % 2 === 0 ? "rgba(251,191,150,0.22)" : "rgba(196,130,170,0.18)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "anim_fireflies_night": {
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 36; i += 1) {
        const x = (hash01(i * 7.1) + Math.sin(t * (0.35 + hash01(i) * 0.35) + i) * 0.06) * width;
        const y = (hash01(i * 3.9) + Math.cos(t * (0.28 + hash01(i + 1) * 0.3) + i * 2) * 0.06) * height;
        const pulse = Math.max(0, Math.sin(t * (1.8 + hash01(i * 5) * 1.8) + i * 4));
        const r = maxD * (0.008 + pulse * 0.018);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(254,240,138,${(0.35 + pulse * 0.65).toFixed(2)})`);
        g.addColorStop(0.35, `rgba(163,230,53,${(pulse * 0.35).toFixed(2)})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "anim_neon_grid": {
      const horizonY = height * 0.52;
      // Glowing synth sun
      const sunR = Math.min(width, height) * 0.16;
      const sg = ctx.createLinearGradient(0, horizonY - sunR * 2, 0, horizonY);
      sg.addColorStop(0, "rgba(251,191,36,0.9)");
      sg.addColorStop(1, "rgba(219,39,119,0.75)");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(width / 2, horizonY - sunR * 0.35, sunR, Math.PI, 0, false);
      ctx.fill();

      // Perspective moving floor lines
      ctx.strokeStyle = "rgba(236,72,153,0.45)";
      ctx.lineWidth = Math.max(1, width / 600);
      const scroll = (t * 0.65) % 1;
      for (let i = 0; i < 12; i += 1) {
        const p = Math.pow((i + scroll) / 12, 2.2);
        const y = horizonY + p * (height - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      for (let j = -8; j <= 8; j += 1) {
        ctx.beginPath();
        ctx.moveTo(width / 2, horizonY);
        ctx.lineTo(width / 2 + j * width * 0.18, height);
        ctx.stroke();
      }
      break;
    }
    case "anim_sunbeams": {
      ctx.globalCompositeOperation = "screen";
      const ox = width * (0.28 + Math.sin(t * 0.25) * 0.12);
      const oy = -height * 0.08;
      for (let i = 0; i < 7; i += 1) {
        const angle = 0.45 + i * 0.2 + Math.sin(t * 0.32 + i) * 0.04;
        const spread = 0.07 + (i % 3) * 0.025;
        ctx.fillStyle = `rgba(253,230,138,${(0.06 + 0.04 * Math.sin(t * 0.7 + i)).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + Math.cos(angle - spread) * maxD * 1.4, oy + Math.sin(angle - spread) * maxD * 1.4);
        ctx.lineTo(ox + Math.cos(angle + spread) * maxD * 1.4, oy + Math.sin(angle + spread) * maxD * 1.4);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case "anim_liquid_sunset":
    default: {
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 5; i += 1) {
        const x = width * (0.5 + Math.sin(t * (0.35 + i * 0.12) + i * 1.3) * 0.32);
        const y = height * (0.5 + Math.cos(t * (0.28 + i * 0.1) + i * 1.7) * 0.28);
        const r = maxD * (0.32 + 0.08 * Math.sin(t * 0.6 + i));
        const col = i % 2 === 0 ? "245,158,11" : "225,29,72";
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${col},0.32)`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      }
      break;
    }
  }

  ctx.restore();
}

export function getEmotionalFilterCss(filterId: EmotionalFilterId): { css: string; tint: string } {
  const map: Record<EmotionalFilterId, { css: string; tint: string }> = {
    none: { css: "", tint: "transparent" },
    warm_glow: { css: "brightness(1.06) saturate(1.18) sepia(0.14)", tint: "rgba(245,158,11,0.08)" },
    cool_tone: { css: "brightness(0.96) saturate(0.88) hue-rotate(12deg)", tint: "rgba(14,165,233,0.1)" },
    matte_film: { css: "contrast(0.88) brightness(1.05) saturate(0.82)", tint: "rgba(161,161,170,0.08)" },
    fade_bw: { css: "grayscale(1) contrast(0.92) brightness(1.04)", tint: "rgba(24,24,27,0.08)" },
    high_contrast: { css: "contrast(1.32) saturate(1.12)", tint: "transparent" },
    soft_pastel: { css: "contrast(0.86) brightness(1.12) saturate(0.8)", tint: "rgba(244,114,182,0.08)" },
    kodak_warm: { css: "contrast(1.08) saturate(1.22) sepia(0.22)", tint: "rgba(251,191,36,0.09)" },
    fuji_green: { css: "contrast(1.04) saturate(0.94) hue-rotate(18deg)", tint: "rgba(16,185,129,0.08)" },
    polaroid_fade: { css: "contrast(0.85) sepia(0.28) brightness(1.06)", tint: "rgba(253,230,138,0.1)" },
    sepia_soft: { css: "sepia(0.45) contrast(0.95) brightness(1.0)", tint: "rgba(120,53,15,0.08)" },
    rose_tint: { css: "saturate(1.12) hue-rotate(-14deg)", tint: "rgba(244,63,94,0.12)" },
    violet_mood: { css: "contrast(1.06) saturate(1.08) hue-rotate(24deg)", tint: "rgba(124,58,237,0.14)" },
    golden_wash: { css: "brightness(1.08) saturate(1.28) sepia(0.26)", tint: "rgba(250,204,21,0.1)" },
    deep_shadow: { css: "brightness(0.82) contrast(1.25) saturate(0.88)", tint: "rgba(0,0,0,0.16)" },
    crisp_hd: { css: "contrast(1.18) saturate(1.15) brightness(1.04)", tint: "transparent" },
    muted_melancholy: { css: "saturate(0.55) contrast(1.05) brightness(0.9)", tint: "rgba(51,65,85,0.14)" },
    sunset_warmth: { css: "saturate(1.3) contrast(1.08) sepia(0.18) hue-rotate(-10deg)", tint: "rgba(249,115,22,0.1)" },
    blue_hour: { css: "brightness(0.88) saturate(0.92) hue-rotate(16deg)", tint: "rgba(37,99,235,0.16)" },
    coffee_tone: { css: "sepia(0.36) contrast(1.06) brightness(0.92)", tint: "rgba(120,53,15,0.14)" },
    cherry_noir: { css: "contrast(1.22) saturate(0.95) brightness(0.86)", tint: "rgba(190,18,60,0.16)" },
    cyber_cool: { css: "contrast(1.22) saturate(1.38) hue-rotate(14deg)", tint: "rgba(6,182,212,0.14)" },
    misty_white: { css: "brightness(1.12) contrast(0.82) saturate(0.75)", tint: "rgba(255,255,255,0.1)" },
    retro_70s: { css: "sepia(0.32) saturate(1.16) contrast(0.94) hue-rotate(-8deg)", tint: "rgba(217,119,6,0.12)" },
    retro_90s: { css: "contrast(1.06) saturate(0.88) hue-rotate(8deg)", tint: "rgba(45,212,191,0.08)" },
    amber_noir: { css: "grayscale(0.7) contrast(1.25) sepia(0.35)", tint: "rgba(245,158,11,0.12)" },
    ice_silver: { css: "grayscale(0.82) brightness(1.08) contrast(1.08)", tint: "rgba(186,230,253,0.12)" },
    velvet_red: { css: "contrast(1.14) saturate(1.1) brightness(0.9)", tint: "rgba(185,28,28,0.16)" },
    jade_cinema: { css: "contrast(1.08) saturate(0.96) brightness(0.94)", tint: "rgba(5,150,105,0.14)" },
    dream_soft: { css: "brightness(1.08) contrast(0.9) saturate(1.06)", tint: "rgba(216,180,254,0.12)" },
  };
  return map[filterId] ?? map.none;
}

export function drawBgColorEffect(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  effectId: BgColorEffectId,
  timeSec: number,
) {
  if (effectId === "none") return;
  const maxD = Math.max(width, height);
  ctx.save();
  ctx.globalCompositeOperation = "screen";

  const drawLinear = (c1: string, c2: string, angleX = 0, angleY = height) => {
    const g = ctx.createLinearGradient(0, 0, angleX, angleY);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  };

  const drawRadial = (cx: number, cy: number, inner: string, outer = "rgba(0,0,0,0)", radiusFactor = 0.65) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxD * radiusFactor);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  };

  const p = 0.5 + 0.5 * Math.sin(timeSec * 0.9);
  switch (effectId) {
    case "amber_glow": drawRadial(width * 0.5, height * 0.42, "rgba(245,158,11,0.34)"); break;
    case "blue_mist": drawLinear("rgba(2,132,199,0.28)", "rgba(15,23,42,0.08)"); break;
    case "rose_blush": drawLinear("rgba(225,29,72,0.28)", "rgba(0,0,0,0)", width, height); break;
    case "violet_haze": drawLinear("rgba(124,58,237,0.3)", "rgba(0,0,0,0)", width, height); break;
    case "emerald_aura": drawRadial(width * 0.28, height * 0.72, "rgba(16,185,129,0.28)"); break;
    case "sunset_gradient": drawLinear("rgba(234,88,12,0.3)", "rgba(112,26,117,0.24)"); break;
    case "midnight_fade":
      ctx.globalCompositeOperation = "multiply";
      drawLinear("rgba(30,58,138,0.45)", "rgba(2,6,23,0.65)");
      break;
    case "crimson_pulse": drawRadial(width * 0.5, height * 0.5, `rgba(225,29,72,${(0.18 + p * 0.18).toFixed(3)})`); break;
    case "gold_rim": {
      ctx.globalCompositeOperation = "source-over";
      const g = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.28, width / 2, height / 2, maxD * 0.7);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(217,119,6,0.38)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      break;
    }
    case "cyan_horizon": drawLinear("rgba(0,0,0,0)", "rgba(6,182,212,0.32)"); break;
    case "aurora_wash": drawLinear("rgba(20,184,166,0.26)", "rgba(99,102,241,0.26)", width, height * 0.4); break;
    case "peach_cream": drawLinear("rgba(253,186,116,0.28)", "rgba(124,45,18,0.16)", width, height); break;
    case "indigo_depth": drawRadial(width * 0.72, height * 0.24, "rgba(79,70,229,0.32)"); break;
    case "mocha_warm":
      ctx.globalCompositeOperation = "multiply";
      drawLinear("rgba(120,53,15,0.35)", "rgba(28,25,23,0.45)");
      break;
    case "teal_duotone": drawLinear("rgba(13,148,136,0.28)", "rgba(234,88,12,0.18)", width, height); break;
    case "magenta_dream": drawLinear("rgba(192,38,211,0.26)", "rgba(30,27,75,0.2)", width, height); break;
    case "obsidian_edge": {
      ctx.globalCompositeOperation = "source-over";
      const g = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.22, width / 2, height / 2, maxD * 0.68);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,0.72)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      break;
    }
    case "coral_breeze": drawLinear("rgba(251,113,133,0.26)", "rgba(251,191,36,0.16)", width, height); break;
    case "nordic_ice": drawLinear("rgba(103,232,249,0.24)", "rgba(12,74,110,0.18)"); break;
  }

  ctx.restore();
}

export function drawEmotionalParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  particleId: EmotionalParticleId,
  intensity: number,
  timeSec: number,
) {
  if (particleId === "none") return;
  const maxD = Math.max(width, height);
  const scale = Math.min(width, height) / 1080;
  const mult = Math.max(0.25, Math.min(1.5, intensity));
  const t = timeSec;

  ctx.save();

  const drawHeart = (x: number, y: number, r: number, color: string, alpha: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.35);
    ctx.bezierCurveTo(-r, -r * 0.4, -r * 0.55, -r * 1.15, 0, -r * 0.45);
    ctx.bezierCurveTo(r * 0.55, -r * 1.15, r, -r * 0.4, 0, r * 0.35);
    ctx.fill();
    ctx.restore();
  };

  const count = (base: number) => Math.max(8, Math.round(base * mult));

  switch (particleId) {
    case "dust_gold":
    case "ash_drift":
    case "dandelion": {
      const col = particleId === "dust_gold" ? "251,191,36" : particleId === "ash_drift" ? "203,213,225" : "255,255,255";
      const n = count(52);
      for (let i = 0; i < n; i += 1) {
        const x = ((hash01(i * 4.3) + t * 0.015 * (hash01(i) - 0.5) * 4 + 10) % 1) * width;
        const y = ((hash01(i * 9.1) - t * (0.02 + hash01(i * 2.1) * 0.03) + 10) % 1) * height;
        const r = (1.5 + hash01(i * 6.7) * (particleId === "dandelion" ? 4.8 : 3.2)) * Math.max(0.7, scale);
        const a = 0.25 + 0.55 * hash01(i * 3.3);
        ctx.fillStyle = `rgba(${col},${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "snow_soft":
    case "feathers_white": {
      const n = count(particleId === "snow_soft" ? 68 : 24);
      for (let i = 0; i < n; i += 1) {
        const sway = Math.sin(t * 0.9 + i * 2.1) * 24 * scale;
        const x = ((hash01(i * 5.7) * width + sway) % width + width) % width;
        const y = ((hash01(i * 8.3) + t * (0.055 + hash01(i * 3.1) * 0.07)) % 1) * height;
        const r = (particleId === "snow_soft" ? 2 + hash01(i * 4.9) * 4 : 6 + hash01(i * 2.9) * 6) * Math.max(0.65, scale);
        ctx.fillStyle = `rgba(255,255,255,${(0.35 + hash01(i * 7.7) * 0.55).toFixed(2)})`;
        ctx.beginPath();
        if (particleId === "feathers_white") {
          ctx.ellipse(x, y, r * 1.4, r * 0.45, Math.sin(t + i) * 0.7, 0, Math.PI * 2);
        } else {
          ctx.arc(x, y, r, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      break;
    }
    case "rain_light":
    case "rain_heavy":
    case "glitter_rain": {
      const n = count(particleId === "rain_heavy" ? 115 : particleId === "glitter_rain" ? 75 : 58);
      ctx.strokeStyle = particleId === "glitter_rain" ? "rgba(253,230,138,0.58)" : "rgba(224,242,254,0.42)";
      ctx.lineWidth = Math.max(1, (particleId === "rain_heavy" ? 1.8 : 1.1) * scale);
      for (let i = 0; i < n; i += 1) {
        const x = ((hash01(i * 7.3) * width + t * 18) % (width + 40)) - 20;
        const speed = (particleId === "rain_heavy" ? 1.1 : 0.7) + hash01(i * 2.7) * 0.55;
        const y = ((hash01(i * 3.9) + t * speed) % 1) * height;
        const len = (particleId === "glitter_rain" ? 12 : 26 + hash01(i * 5.1) * 32) * Math.max(0.6, scale);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.14, y + len);
        ctx.stroke();
      }
      break;
    }
    case "bokeh_warm":
    case "bokeh_cool":
    case "orbs_violet":
    case "orbs_cyan":
    case "fog_puffs": {
      ctx.globalCompositeOperation = "screen";
      const color =
        particleId === "bokeh_warm"
          ? "251,191,36"
          : particleId === "bokeh_cool"
            ? "125,211,252"
            : particleId === "orbs_violet"
              ? "167,139,250"
              : particleId === "orbs_cyan"
                ? "34,211,238"
                : "226,232,240";
      const n = count(particleId === "fog_puffs" ? 14 : 22);
      for (let i = 0; i < n; i += 1) {
        const x = ((hash01(i * 5.1) + Math.sin(t * 0.3 + i) * 0.04 + 10) % 1) * width;
        const y = ((hash01(i * 9.3) - t * 0.025 * (0.6 + hash01(i)) + 10) % 1) * height;
        const r = maxD * (particleId === "fog_puffs" ? 0.14 : 0.028 + hash01(i * 11.7) * 0.05);
        const a = (particleId === "fog_puffs" ? 0.09 : 0.16) * (0.7 + 0.3 * Math.sin(t * 1.4 + i));
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${color},${a.toFixed(3)})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "hearts_float": {
      const n = count(24);
      for (let i = 0; i < n; i += 1) {
        const x = ((hash01(i * 4.7) + Math.sin(t * 0.8 + i) * 0.03 + 10) % 1) * width;
        const y = ((hash01(i * 8.1) - t * (0.055 + hash01(i * 2.3) * 0.04) + 10) % 1) * height;
        const r = (9 + hash01(i * 6.1) * 11) * Math.max(0.6, scale);
        drawHeart(x, y, r, i % 2 === 0 ? "#fb7185" : "#fda4af", 0.38 + hash01(i) * 0.4);
      }
      break;
    }
    case "petals_rose":
    case "petals_sakura":
    case "leaves_autumn":
    case "confetti_gold":
    case "prism_shards": {
      const palette =
        particleId === "petals_rose"
          ? ["#e11d48", "#fb7185", "#be123c"]
          : particleId === "petals_sakura"
            ? ["#fbcfe8", "#f9a8d4", "#fdf2f8"]
            : particleId === "leaves_autumn"
              ? ["#d97706", "#b45309", "#f59e0b"]
              : particleId === "confetti_gold"
                ? ["#fbbf24", "#fde68a", "#f59e0b"]
                : ["#67e8f9", "#c4b5fd", "#fbcfe8"];
      const n = count(34);
      for (let i = 0; i < n; i += 1) {
        const x = ((hash01(i * 3.7) + Math.sin(t * 0.7 + i * 1.4) * 0.04 + 10) % 1) * width;
        const y = ((hash01(i * 7.9) + t * (0.065 + hash01(i * 2.9) * 0.055)) % 1) * height;
        const r = (6 + hash01(i * 5.3) * 8) * Math.max(0.6, scale);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * (0.8 + hash01(i)) + i);
        ctx.fillStyle = palette[i % palette.length];
        ctx.globalAlpha = 0.62;
        if (particleId === "prism_shards") {
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.lineTo(r * 0.7, 0);
          ctx.lineTo(0, r);
          ctx.lineTo(-r * 0.7, 0);
          ctx.closePath();
          ctx.fill();
        } else if (particleId === "confetti_gold") {
          ctx.fillRect(-r * 0.7, -r * 0.35, r * 1.4, r * 0.7);
        } else {
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 1.15, r * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      break;
    }
    case "fireflies":
    case "sparks_amber":
    case "embers_rise": {
      ctx.globalCompositeOperation = "screen";
      const n = count(40);
      for (let i = 0; i < n; i += 1) {
        const x = ((hash01(i * 6.1) + Math.sin(t * 1.1 + i) * 0.04 + 10) % 1) * width;
        const speed = particleId === "fireflies" ? 0.02 : 0.1 + hash01(i * 4.3) * 0.1;
        const y = ((hash01(i * 2.3) - t * speed + 10) % 1) * height;
        const pulse = 0.4 + 0.6 * Math.abs(Math.sin(t * 2.2 + i * 3));
        const r = (particleId === "fireflies" ? 4.5 : 3) * Math.max(0.6, scale);
        ctx.fillStyle =
          particleId === "embers_rise"
            ? `rgba(251,113,133,${(pulse * 0.85).toFixed(2)})`
            : `rgba(253,224,71,${(pulse * 0.85).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "stars_twinkle":
    case "sparkles_white": {
      const n = count(48);
      for (let i = 0; i < n; i += 1) {
        const x = hash01(i * 8.7) * width;
        const y = hash01(i * 5.3) * height;
        const twinkle = Math.max(0, Math.sin(t * (2.2 + hash01(i) * 2.5) + i * 4));
        const s = (4 + hash01(i * 3.1) * 7) * twinkle * Math.max(0.6, scale);
        if (s < 0.8) continue;
        ctx.strokeStyle = `rgba(255,255,255,${(twinkle * 0.9).toFixed(2)})`;
        ctx.lineWidth = Math.max(1, 1.4 * scale);
        ctx.beginPath();
        ctx.moveTo(x - s, y);
        ctx.lineTo(x + s, y);
        ctx.moveTo(x, y - s);
        ctx.lineTo(x, y + s);
        ctx.stroke();
      }
      break;
    }
    case "bubbles_soft": {
      const n = count(24);
      for (let i = 0; i < n; i += 1) {
        const x = ((hash01(i * 4.1) + Math.sin(t * 0.6 + i) * 0.03 + 10) % 1) * width;
        const y = ((hash01(i * 9.7) - t * (0.045 + hash01(i) * 0.04) + 10) % 1) * height;
        const r = (8 + hash01(i * 7.3) * 18) * Math.max(0.6, scale);
        ctx.strokeStyle = "rgba(224,242,254,0.4)";
        ctx.lineWidth = Math.max(1, 1.5 * scale);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case "notes_music": {
      const n = count(18);
      ctx.font = `600 ${Math.max(14, Math.round(28 * scale))}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const glyphs = ["♪", "♫"];
      for (let i = 0; i < n; i += 1) {
        const x = ((hash01(i * 6.7) + Math.sin(t * 0.7 + i) * 0.035 + 10) % 1) * width;
        const y = ((hash01(i * 3.1) - t * (0.055 + hash01(i) * 0.035) + 10) % 1) * height;
        ctx.fillStyle = `rgba(253,230,138,${(0.35 + hash01(i * 2.1) * 0.4).toFixed(2)})`;
        ctx.fillText(glyphs[i % 2], x, y);
      }
      break;
    }
    case "meteor_streaks": {
      const n = count(10);
      for (let i = 0; i < n; i += 1) {
        const p = (t * (0.28 + hash01(i) * 0.25) + hash01(i * 7.3)) % 1;
        const x = (0.15 + hash01(i * 4.9) * 0.9 - p * 0.65) * width;
        const y = (hash01(i * 2.1) * 0.55 + p * 0.55) * height;
        const len = 70 * Math.max(0.6, scale);
        const g = ctx.createLinearGradient(x, y, x + len, y - len * 0.65);
        g.addColorStop(0, "rgba(255,255,255,0.85)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.strokeStyle = g;
        ctx.lineWidth = Math.max(1.2, 2.4 * scale);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len, y - len * 0.65);
        ctx.stroke();
      }
      break;
    }
    case "ripple_rings": {
      const n = Math.min(8, count(6));
      for (let i = 0; i < n; i += 1) {
        const p = (t * 0.35 + i / n) % 1;
        const r = p * maxD * 0.48;
        ctx.strokeStyle = `rgba(251,191,36,${((1 - p) * 0.3).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, 2 * scale);
        ctx.beginPath();
        ctx.arc(width * 0.5, height * 0.5, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case "constellation": {
      const pts: Array<{ x: number; y: number }> = [];
      const n = Math.min(24, count(18));
      for (let i = 0; i < n; i += 1) {
        pts.push({
          x: ((hash01(i * 5.9) + Math.sin(t * 0.22 + i) * 0.03 + 1) % 1) * width,
          y: ((hash01(i * 3.7) + Math.cos(t * 0.18 + i) * 0.03 + 1) % 1) * height,
        });
      }
      ctx.strokeStyle = "rgba(226,232,240,0.22)";
      ctx.lineWidth = Math.max(0.8, scale);
      for (let i = 0; i < pts.length; i += 1) {
        for (let j = i + 1; j < pts.length; j += 1) {
          const dx = pts[i].x - pts[j].x;
          const dy = pts[i].y - pts[j].y;
          if (dx * dx + dy * dy < Math.pow(maxD * 0.2, 2)) {
            ctx.beginPath();
            ctx.moveTo(pts[i].x, pts[i].y);
            ctx.lineTo(pts[j].x, pts[j].y);
            ctx.stroke();
          }
        }
      }
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1.5, 3 * scale), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }

  ctx.restore();
}

export function drawEmotionalVideoEffect(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  effectId: EmotionalVideoEffectId,
  timeSec: number,
) {
  if (effectId === "none") return;
  const maxD = Math.max(width, height);
  const scale = Math.min(width, height) / 1080;
  const t = timeSec;
  ctx.save();

  switch (effectId) {
    case "light_leak_warm":
    case "light_leak_cool": {
      ctx.globalCompositeOperation = "screen";
      const x = width * (0.2 + 0.6 * (0.5 + 0.5 * Math.sin(t * 0.55)));
      const g = ctx.createRadialGradient(x, height * 0.28, 0, x, height * 0.28, maxD * 0.55);
      if (effectId === "light_leak_warm") {
        g.addColorStop(0, "rgba(251,191,36,0.28)");
        g.addColorStop(0.5, "rgba(244,63,94,0.12)");
      } else {
        g.addColorStop(0, "rgba(56,189,248,0.26)");
        g.addColorStop(0.5, "rgba(139,92,246,0.12)");
      }
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      break;
    }
    case "lens_flare": {
      ctx.globalCompositeOperation = "screen";
      const fx = width * (0.3 + 0.4 * Math.sin(t * 0.4));
      const fy = height * 0.26;
      const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, maxD * 0.34);
      g.addColorStop(0, "rgba(255,255,255,0.42)");
      g.addColorStop(0.2, "rgba(253,230,138,0.22)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(0, fy - 2 * scale, width, 4 * scale);
      break;
    }
    case "vhs_retro":
    case "scanlines":
    case "crt_glow": {
      ctx.fillStyle = effectId === "crt_glow" ? "rgba(0,255,190,0.04)" : "rgba(0,0,0,0.18)";
      const step = Math.max(3, Math.round(5 * scale));
      for (let y = 0; y < height; y += step * 2) {
        ctx.fillRect(0, y, width, step);
      }
      if (effectId === "vhs_retro") {
        const barY = ((t * height * 0.22) % height);
        ctx.fillStyle = "rgba(255,255,255,0.09)";
        ctx.fillRect(0, barY, width, Math.max(8, 22 * scale));
      }
      break;
    }
    case "chromatic_split":
    case "prism_edges": {
      ctx.globalCompositeOperation = "screen";
      const w = Math.max(8, 24 * scale);
      ctx.fillStyle = "rgba(244,63,94,0.18)";
      ctx.fillRect(0, 0, w, height);
      ctx.fillStyle = "rgba(34,211,238,0.18)";
      ctx.fillRect(width - w, 0, w, height);
      break;
    }
    case "film_flicker": {
      const a = 0.04 + 0.07 * Math.abs(Math.sin(t * 21) * Math.cos(t * 9));
      ctx.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
      break;
    }
    case "letterbox_classic":
    case "letterbox_wide":
    case "cinema_matte": {
      const pct = effectId === "letterbox_wide" ? 0.14 : effectId === "cinema_matte" ? 0.08 : 0.1;
      const barH = Math.round(height * pct);
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, width, barH);
      ctx.fillRect(0, height - barH, width, barH);
      break;
    }
    case "border_frame_gold": {
      const pad = Math.round(28 * scale);
      ctx.strokeStyle = "rgba(251,191,36,0.72)";
      ctx.lineWidth = Math.max(1.5, 3 * scale);
      ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
      break;
    }
    case "border_polaroid": {
      const side = Math.round(28 * scale);
      const bottom = Math.round(86 * scale);
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fillRect(0, 0, width, side);
      ctx.fillRect(0, 0, side, height);
      ctx.fillRect(width - side, 0, side, height);
      ctx.fillRect(0, height - bottom, width, bottom);
      break;
    }
    case "soft_bloom":
    case "dream_haze": {
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = effectId === "soft_bloom" ? "rgba(255,250,235,0.12)" : "rgba(232,121,249,0.09)";
      ctx.fillRect(0, 0, width, height);
      break;
    }
    case "camera_shake":
    case "heartbeat_zoom": {
      // Visual pulse ring hint (safe non-clipping overlay)
      const pulse = Math.pow(Math.max(0, Math.sin(t * 3.6)), 4);
      ctx.strokeStyle = `rgba(255,255,255,${(pulse * 0.25).toFixed(3)})`;
      ctx.lineWidth = Math.max(2, 10 * scale * pulse);
      ctx.strokeRect(0, 0, width, height);
      break;
    }
    case "vignette_pulse":
    case "corners_dark": {
      const v = effectId === "vignette_pulse" ? 0.45 + 0.25 * Math.sin(t * 1.4) : 0.78;
      const g = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.2, width / 2, height / 2, maxD * 0.72);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, `rgba(0,0,0,${v.toFixed(2)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      break;
    }
    case "sun_rays":
    case "spotlight_sweep": {
      ctx.globalCompositeOperation = "screen";
      const ox = width * (effectId === "spotlight_sweep" ? 0.5 + Math.sin(t * 0.7) * 0.35 : 0.15);
      const g = ctx.createLinearGradient(ox, 0, width - ox, height);
      g.addColorStop(0, "rgba(254,243,199,0.22)");
      g.addColorStop(0.55, "rgba(254,243,199,0.03)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      break;
    }
    case "rain_on_glass": {
      for (let i = 0; i < 28; i += 1) {
        const x = hash01(i * 5.3) * width;
        const y = ((hash01(i * 8.1) + t * 0.04 * (0.5 + hash01(i))) % 1) * height;
        const r = (2.5 + hash01(i * 3.7) * 4.5) * Math.max(0.6, scale);
        ctx.fillStyle = "rgba(226,232,240,0.34)";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "duotone_sweep": {
      ctx.globalCompositeOperation = "color";
      const g = ctx.createLinearGradient(0, 0, width, height);
      g.addColorStop(0, "rgba(14,165,233,0.32)");
      g.addColorStop(1, "rgba(244,63,94,0.32)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      break;
    }
    case "film_scratches": {
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = Math.max(0.8, scale);
      for (let i = 0; i < 4; i += 1) {
        const x = hash01(Math.floor(t * 6) * 7 + i * 19) * width;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (i % 2 === 0 ? 4 : -4), height);
        ctx.stroke();
      }
      break;
    }
    case "mirror_sides": {
      const w = width * 0.08;
      const gL = ctx.createLinearGradient(0, 0, w, 0);
      gL.addColorStop(0, "rgba(255,255,255,0.12)");
      gL.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gL;
      ctx.fillRect(0, 0, w, height);
      const gR = ctx.createLinearGradient(width, 0, width - w, 0);
      gR.addColorStop(0, "rgba(255,255,255,0.12)");
      gR.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gR;
      ctx.fillRect(width - w, 0, w, height);
      break;
    }
    case "fade_breathe": {
      const a = 0.08 + 0.14 * (0.5 + 0.5 * Math.sin(t * 1.1));
      ctx.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
      break;
    }
    case "flash_beat": {
      const p = Math.pow(Math.max(0, Math.sin(t * 3.14)), 10);
      ctx.fillStyle = `rgba(255,255,255,${(p * 0.25).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
      break;
    }
    case "horizon_glow": {
      ctx.globalCompositeOperation = "screen";
      const g = ctx.createLinearGradient(0, height * 0.45, 0, height * 0.85);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(0.5, "rgba(251,191,36,0.22)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, height * 0.45, width, height * 0.4);
      break;
    }
  }

  ctx.restore();
}

function getStickerAnchor(width: number, height: number, pos: StickerPositionId, margin: number): { x: number; y: number } {
  switch (pos) {
    case "top_left": return { x: margin, y: margin };
    case "top_center": return { x: width / 2, y: margin };
    case "top_right": return { x: width - margin, y: margin };
    case "center_left": return { x: margin, y: height / 2 };
    case "center_right": return { x: width - margin, y: height / 2 };
    case "bottom_left": return { x: margin, y: height - margin * 1.25 };
    case "bottom_center": return { x: width / 2, y: height - margin * 1.25 };
    case "bottom_right": return { x: width - margin, y: height - margin * 1.25 };
  }
}

export function drawEmotionalSticker(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stickerId: EmotionalStickerId,
  position: StickerPositionId,
  stickerScale: number,
  accentColor: string,
  timeSec: number,
) {
  if (stickerId === "none") return;
  const base = Math.min(width, height) / 1080;
  const s = base * Math.max(0.6, Math.min(1.8, stickerScale));
  const margin = Math.round(92 * base);
  const { x, y } = getStickerAnchor(width, height, position, margin);
  const r = 42 * s;

  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.fillStyle = accentColor || "#f59e0b";
  ctx.lineWidth = Math.max(1.5, 3 * s);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 10 * s;

  switch (stickerId) {
    case "heart_outline":
    case "heart_double": {
      const drawH = (ox: number, oy: number, hr: number, fill: boolean) => {
        ctx.beginPath();
        ctx.moveTo(ox, oy + hr * 0.45);
        ctx.bezierCurveTo(ox - hr, oy - hr * 0.25, ox - hr * 0.55, oy - hr, ox, oy - hr * 0.35);
        ctx.bezierCurveTo(ox + hr * 0.55, oy - hr, ox + hr, oy - hr * 0.25, ox, oy + hr * 0.45);
        if (fill) ctx.fill();
        ctx.stroke();
      };
      drawH(0, 0, r * 0.9, false);
      if (stickerId === "heart_double") drawH(r * 0.48, -r * 0.35, r * 0.5, true);
      break;
    }
    case "music_note": {
      ctx.beginPath();
      ctx.arc(-r * 0.28, r * 0.4, r * 0.24, 0, Math.PI * 2);
      ctx.arc(r * 0.34, r * 0.25, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-r * 0.06, r * 0.35);
      ctx.lineTo(-r * 0.06, -r * 0.55);
      ctx.lineTo(r * 0.56, -r * 0.72);
      ctx.lineTo(r * 0.56, r * 0.2);
      ctx.stroke();
      break;
    }
    case "vinyl_disc": {
      ctx.save();
      ctx.rotate(timeSec * 0.9);
      ctx.fillStyle = "rgba(18,18,22,0.92)";
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 1.6);
      ctx.stroke();
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#09090b";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }
    case "cassette_tape": {
      ctx.fillStyle = "rgba(18,18,22,0.82)";
      ctx.beginPath();
      ctx.roundRect(-r * 1.05, -r * 0.65, r * 2.1, r * 1.3, 8 * s);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-r * 0.42, 0, r * 0.22, 0, Math.PI * 2);
      ctx.arc(r * 0.42, 0, r * 0.22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = accentColor;
      ctx.fillRect(-r * 0.7, -r * 0.48, r * 1.4, r * 0.2);
      break;
    }
    case "moon_crescent": {
      ctx.fillStyle = "#fef3c7";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.8, 0.2 * Math.PI, 1.8 * Math.PI, false);
      ctx.arc(r * 0.32, 0, r * 0.65, 1.65 * Math.PI, 0.35 * Math.PI, true);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "star_spark":
    case "star_cluster": {
      const drawStar = (ox: number, oy: number, sr: number) => {
        ctx.fillStyle = "#fde68a";
        ctx.beginPath();
        ctx.moveTo(ox, oy - sr);
        ctx.quadraticCurveTo(ox + sr * 0.16, oy - sr * 0.16, ox + sr, oy);
        ctx.quadraticCurveTo(ox + sr * 0.16, oy + sr * 0.16, ox, oy + sr);
        ctx.quadraticCurveTo(ox - sr * 0.16, oy + sr * 0.16, ox - sr, oy);
        ctx.quadraticCurveTo(ox - sr * 0.16, oy - sr * 0.16, ox, oy - sr);
        ctx.fill();
      };
      drawStar(0, 0, r * 0.85);
      if (stickerId === "star_cluster") {
        drawStar(r * 0.68, -r * 0.52, r * 0.34);
        drawStar(-r * 0.62, r * 0.45, r * 0.26);
      }
      break;
    }
    case "quote_mark": {
      ctx.fillStyle = accentColor;
      ctx.font = `700 ${Math.round(r * 2.4)}px "Playfair Display", Georgia, serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("“", 0, r * 0.32);
      break;
    }
    case "rec_badge": {
      ctx.fillStyle = "rgba(9,9,11,0.75)";
      ctx.beginPath();
      ctx.roundRect(-r * 1.1, -r * 0.42, r * 2.2, r * 0.84, r * 0.42);
      ctx.fill();
      ctx.stroke();
      const blink = Math.sin(timeSec * 5) > -0.2 ? 1 : 0.35;
      ctx.fillStyle = `rgba(239,68,68,${blink})`;
      ctx.beginPath();
      ctx.arc(-r * 0.55, 0, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = `700 ${Math.round(r * 0.42)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("REC", r * 0.22, r * 0.03);
      break;
    }
    case "now_playing": {
      ctx.fillStyle = "rgba(9,9,11,0.78)";
      ctx.beginPath();
      ctx.roundRect(-r * 1.35, -r * 0.4, r * 2.7, r * 0.8, 10 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accentColor;
      for (let i = 0; i < 4; i += 1) {
        const h = r * (0.14 + 0.26 * Math.abs(Math.sin(timeSec * 4.2 + i * 1.1)));
        ctx.fillRect(-r * 1.0 + i * r * 0.16, -h / 2, r * 0.09, h);
      }
      ctx.fillStyle = "#fff";
      ctx.font = `600 ${Math.round(r * 0.32)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("PLAYING", -r * 0.22, r * 0.02);
      break;
    }
    case "sound_wave": {
      ctx.fillStyle = accentColor;
      for (let i = -3; i <= 3; i += 1) {
        const h = r * (0.25 + 0.65 * Math.abs(Math.sin(timeSec * 3.8 + i * 0.7)));
        ctx.beginPath();
        ctx.roundRect(i * r * 0.22 - r * 0.06, -h / 2, r * 0.12, h, r * 0.06);
        ctx.fill();
      }
      break;
    }
    case "infinity_gold": {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = Math.max(2, 4.5 * s);
      ctx.beginPath();
      ctx.arc(-r * 0.42, 0, r * 0.38, 0, Math.PI * 2);
      ctx.arc(r * 0.42, 0, r * 0.38, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case "halo_ring": {
      ctx.strokeStyle = "#fde68a";
      ctx.lineWidth = Math.max(2, 4 * s);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.9, r * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case "paper_plane": {
      ctx.beginPath();
      ctx.moveTo(r * 0.95, -r * 0.55);
      ctx.lineTo(-r * 0.85, 0);
      ctx.lineTo(r * 0.05, r * 0.25);
      ctx.lineTo(r * 0.95, -r * 0.55);
      ctx.lineTo(r * 0.35, r * 0.75);
      ctx.lineTo(r * 0.05, r * 0.25);
      ctx.stroke();
      break;
    }
    case "envelope_love": {
      ctx.beginPath();
      ctx.roundRect(-r * 0.9, -r * 0.58, r * 1.8, r * 1.16, 6 * s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.88, -r * 0.54);
      ctx.lineTo(0, r * 0.14);
      ctx.lineTo(r * 0.88, -r * 0.54);
      ctx.stroke();
      ctx.fillStyle = "#fb7185";
      ctx.beginPath();
      ctx.arc(0, r * 0.12, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "diamond_line": {
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.8);
      ctx.lineTo(r * 0.8, 0);
      ctx.lineTo(0, r * 0.8);
      ctx.lineTo(-r * 0.8, 0);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case "crown_gold": {
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.moveTo(-r * 0.78, r * 0.45);
      ctx.lineTo(-r * 0.65, -r * 0.35);
      ctx.lineTo(-r * 0.2, r * 0.05);
      ctx.lineTo(0, -r * 0.55);
      ctx.lineTo(r * 0.2, r * 0.05);
      ctx.lineTo(r * 0.65, -r * 0.35);
      ctx.lineTo(r * 0.78, r * 0.45);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "headphones": {
      ctx.beginPath();
      ctx.arc(0, r * 0.05, r * 0.65, Math.PI, 0, false);
      ctx.stroke();
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.roundRect(-r * 0.82, 0, r * 0.32, r * 0.58, 6 * s);
      ctx.roundRect(r * 0.5, 0, r * 0.32, r * 0.58, 6 * s);
      ctx.fill();
      break;
    }
    case "microphone": {
      ctx.beginPath();
      ctx.roundRect(-r * 0.32, -r * 0.7, r * 0.64, r * 0.9, r * 0.32);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -r * 0.08, r * 0.5, 0, Math.PI, false);
      ctx.moveTo(0, r * 0.42);
      ctx.lineTo(0, r * 0.78);
      ctx.moveTo(-r * 0.34, r * 0.78);
      ctx.lineTo(r * 0.34, r * 0.78);
      ctx.stroke();
      break;
    }
    case "clock_midnight": {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r * 0.5);
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.08, -r * 0.42);
      ctx.stroke();
      break;
    }
    case "raindrop_pair": {
      const drawDrop = (ox: number, oy: number, dr: number) => {
        ctx.fillStyle = "rgba(125,211,252,0.88)";
        ctx.beginPath();
        ctx.moveTo(ox, oy - dr);
        ctx.quadraticCurveTo(ox + dr * 0.75, oy + dr * 0.15, ox, oy + dr * 0.65);
        ctx.quadraticCurveTo(ox - dr * 0.75, oy + dr * 0.15, ox, oy - dr);
        ctx.fill();
      };
      drawDrop(-r * 0.25, -r * 0.1, r * 0.65);
      drawDrop(r * 0.38, r * 0.22, r * 0.42);
      break;
    }
    case "butterfly": {
      ctx.fillStyle = "rgba(253,230,138,0.82)";
      ctx.beginPath();
      ctx.ellipse(-r * 0.42, -r * 0.18, r * 0.46, r * 0.32, -0.45, 0, Math.PI * 2);
      ctx.ellipse(r * 0.42, -r * 0.18, r * 0.46, r * 0.32, 0.45, 0, Math.PI * 2);
      ctx.ellipse(-r * 0.32, r * 0.28, r * 0.34, r * 0.22, 0.4, 0, Math.PI * 2);
      ctx.ellipse(r * 0.32, r * 0.28, r * 0.34, r * 0.22, -0.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "coffee_warm": {
      ctx.beginPath();
      ctx.roundRect(-r * 0.55, -r * 0.25, r * 1.0, r * 0.85, 6 * s);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.48, r * 0.15, r * 0.25, -Math.PI / 2, Math.PI / 2, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.22, -r * 0.45);
      ctx.lineTo(-r * 0.12, -r * 0.72);
      ctx.moveTo(r * 0.1, -r * 0.45);
      ctx.lineTo(r * 0.2, -r * 0.72);
      ctx.stroke();
      break;
    }
    case "candle_flame": {
      ctx.fillStyle = "rgba(255,255,255,0.88)";
      ctx.fillRect(-r * 0.25, 0, r * 0.5, r * 0.72);
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72);
      ctx.quadraticCurveTo(r * 0.32, -r * 0.22, 0, -r * 0.04);
      ctx.quadraticCurveTo(-r * 0.32, -r * 0.22, 0, -r * 0.72);
      ctx.fill();
      break;
    }
    case "bookmark_ribbon": {
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, -r * 0.78);
      ctx.lineTo(r * 0.45, -r * 0.78);
      ctx.lineTo(r * 0.45, r * 0.78);
      ctx.lineTo(0, r * 0.38);
      ctx.lineTo(-r * 0.45, r * 0.78);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "compass_star": {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.62);
      ctx.lineTo(r * 0.18, 0);
      ctx.lineTo(0, r * 0.62);
      ctx.lineTo(-r * 0.18, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "rose_emblem":
    case "leaf_branch": {
      ctx.strokeStyle = stickerId === "rose_emblem" ? "#fb7185" : "#86efac";
      ctx.beginPath();
      ctx.arc(0, -r * 0.15, r * 0.36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, r * 0.22);
      ctx.lineTo(0, r * 0.8);
      ctx.moveTo(0, r * 0.55);
      ctx.lineTo(r * 0.38, r * 0.32);
      ctx.moveTo(0, r * 0.55);
      ctx.lineTo(-r * 0.38, r * 0.32);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

/**
 * Deterministic Ken Burns pan/zoom motion for the 10 animated photographic backgrounds.
 * Keeps motion strictly clamped inside the extra zoom margin so no black borders ever appear.
 */
export function computeAnimatedPhotoMotion(
  effectId: string,
  width: number,
  height: number,
  timeSec: number,
): { zoom: number; panX: number; panY: number } {
  const t = timeSec;
  switch (effectId) {
    case "photo_anim_rainy_window":
      return {
        zoom: 1.09 + 0.04 * Math.sin(t * 0.28),
        panX: Math.sin(t * 0.19) * width * 0.018,
        panY: Math.cos(t * 0.16) * height * 0.014,
      };
    case "photo_anim_dusk_horizon":
      return {
        zoom: 1.1 + 0.045 * Math.sin(t * 0.22 + 0.6),
        panX: Math.sin(t * 0.21) * width * 0.025,
        panY: Math.sin(t * 0.14) * height * 0.012,
      };
    case "photo_anim_moonlit_ocean":
      return {
        zoom: 1.09 + 0.038 * Math.cos(t * 0.25),
        panX: Math.sin(t * 0.34) * width * 0.022,
        panY: Math.cos(t * 0.26) * height * 0.012,
      };
    case "photo_anim_forest_mist":
      return {
        zoom: 1.11 + 0.05 * Math.sin(t * 0.2),
        panX: Math.cos(t * 0.17) * width * 0.026,
        panY: Math.sin(t * 0.15) * height * 0.015,
      };
    case "photo_anim_studio_bokeh":
      return {
        zoom: 1.09 + 0.04 * Math.sin(t * 0.3 + 1.1),
        panX: Math.sin(t * 0.22) * width * 0.02,
        panY: Math.cos(t * 0.19) * height * 0.018,
      };
    case "photo_anim_desert_sunset":
      return {
        zoom: 1.1 + 0.045 * Math.sin(t * 0.24),
        panX: Math.sin(t * 0.18 + 0.8) * width * 0.028,
        panY: Math.cos(t * 0.14) * height * 0.01,
      };
    case "photo_anim_stage_spotlight":
      return {
        zoom: 1.11 + 0.055 * Math.abs(Math.sin(t * 0.38)),
        panX: Math.sin(t * 0.27) * width * 0.024,
        panY: Math.cos(t * 0.23) * height * 0.015,
      };
    case "photo_anim_neon_city":
      return {
        zoom: 1.1 + 0.05 * Math.sin(t * 0.32),
        panX: Math.sin(t * 0.25 + 1.5) * width * 0.024,
        panY: Math.sin(t * 0.21) * height * 0.016,
      };
    case "photo_anim_cosmic_nebula":
      return {
        zoom: 1.12 + 0.06 * Math.sin(t * 0.18),
        panX: Math.cos(t * 0.16) * width * 0.028,
        panY: Math.sin(t * 0.14) * height * 0.022,
      };
    case "photo_anim_concert_crowd":
    default:
      return {
        zoom: 1.1 + 0.05 * Math.abs(Math.sin(t * 0.65)),
        panX: Math.sin(t * 0.38) * width * 0.02,
        panY: Math.cos(t * 0.42) * height * 0.014,
      };
  }
}

/**
 * Deterministic living atmospheric overlays drawn directly over the 10 animated photo backgrounds.
 */
export function drawAnimatedPhotoOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  effectId: string,
  timeSec: number,
) {
  const t = timeSec;
  const maxD = Math.max(width, height);
  const scale = Math.min(width, height) / 1080;

  ctx.save();

  switch (effectId) {
    case "photo_anim_rainy_window": {
      // Falling slanted rain streaks + subtle window droplet glints
      ctx.strokeStyle = "rgba(186,230,253,0.42)";
      ctx.lineWidth = Math.max(1, 1.4 * scale);
      for (let i = 0; i < 68; i += 1) {
        const speed = 0.72 + hash01(i * 4.1) * 0.75;
        const x = ((hash01(i * 9.3) * width + t * 24 * scale) % (width + 60)) - 30;
        const y = ((hash01(i * 5.7) * height + t * height * speed) % (height + 80)) - 40;
        const len = (22 + hash01(i * 2.7) * 38) * Math.max(0.6, scale);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.14, y + len);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(224,242,254,0.3)";
      for (let i = 0; i < 20; i += 1) {
        const x = hash01(i * 13.3 + 2) * width;
        const y = ((hash01(i * 7.1) + t * (0.015 + hash01(i * 3.1) * 0.02)) % 1) * height;
        const r = (2 + hash01(i * 5.9) * 3.5) * Math.max(0.6, scale);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "photo_anim_dusk_horizon": {
      // Golden water shimmer + breathing sunset glow
      ctx.globalCompositeOperation = "screen";
      const glowA = 0.18 + 0.09 * Math.sin(t * 0.7);
      const sg = ctx.createRadialGradient(width * 0.5, height * 0.48, 0, width * 0.5, height * 0.48, maxD * 0.5);
      sg.addColorStop(0, `rgba(251,191,36,${glowA.toFixed(3)})`);
      sg.addColorStop(0.5, "rgba(249,115,22,0.08)");
      sg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, width, height);

      for (let i = 0; i < 22; i += 1) {
        const y = height * (0.58 + hash01(i * 3.9) * 0.36);
        const w = width * (0.08 + hash01(i * 6.7) * 0.16);
        const x = width * (0.5 + Math.sin(t * (0.8 + hash01(i) * 0.8) + i * 2) * 0.22) - w / 2;
        const a = 0.12 + 0.14 * Math.abs(Math.sin(t * 1.4 + i * 1.7));
        ctx.fillStyle = `rgba(254,243,199,${a.toFixed(3)})`;
        ctx.fillRect(x, y, w, Math.max(1.5, 2.8 * scale));
      }
      break;
    }
    case "photo_anim_moonlit_ocean": {
      // Sparkling moon reflection path across water + floating night motes
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 34; i += 1) {
        const y = height * (0.52 + hash01(i * 4.3) * 0.42);
        const spread = 0.05 + ((y / height) - 0.5) * 0.28;
        const x = width * (0.5 + (hash01(i * 8.1) - 0.5) * 2 * spread + Math.sin(t * 1.1 + i) * 0.02);
        const spark = Math.pow(Math.max(0, Math.sin(t * (2.2 + hash01(i) * 2.4) + i * 3.1)), 2);
        if (spark < 0.15) continue;
        const w = (10 + hash01(i * 2.9) * 26) * Math.max(0.6, scale);
        ctx.fillStyle = `rgba(224,242,254,${(spark * 0.55).toFixed(3)})`;
        ctx.fillRect(x - w / 2, y, w, Math.max(1.2, 2.4 * scale));
      }
      break;
    }
    case "photo_anim_forest_mist": {
      // Drifting layered mist ribbons + soft forest dust motes
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 10; i += 1) {
        const x = ((hash01(i * 6.1) * 1.5 + t * (0.024 + (i % 3) * 0.009)) % 1.5 - 0.25) * width;
        const y = height * (0.36 + hash01(i * 4.7) * 0.48);
        const rx = width * (0.28 + hash01(i * 2.1) * 0.18);
        const ry = height * (0.09 + hash01(i * 8.5) * 0.07);
        const mg = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
        mg.addColorStop(0, "rgba(226,232,240,0.16)");
        mg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 24; i += 1) {
        const x = ((hash01(i * 7.3) + Math.sin(t * 0.45 + i) * 0.04 + 1) % 1) * width;
        const y = ((hash01(i * 3.1) - t * 0.022 + 10) % 1) * height;
        ctx.fillStyle = `rgba(209,250,229,${(0.25 + 0.3 * Math.sin(t * 1.5 + i)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, (1.8 + hash01(i) * 2.4) * Math.max(0.6, scale), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "photo_anim_studio_bokeh": {
      // Warm drifting golden bokeh orbs
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 20; i += 1) {
        const rx = (hash01(i * 5.3) + Math.sin(t * 0.32 + i) * 0.055 + 1) % 1;
        const ry = (hash01(i * 8.7) - t * (0.028 + hash01(i * 2.1) * 0.025) + 10) % 1;
        const r = maxD * (0.03 + hash01(i * 11.7) * 0.055);
        const a = 0.09 + 0.09 * Math.sin(t * 1.2 + i * 2.1);
        const col = i % 2 === 0 ? "251,191,36" : "251,146,60";
        const bg = ctx.createRadialGradient(rx * width, ry * height, 0, rx * width, ry * height, r);
        bg.addColorStop(0, `rgba(${col},${(a * 1.5).toFixed(3)})`);
        bg.addColorStop(0.65, `rgba(${col},${(a * 0.5).toFixed(3)})`);
        bg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(rx * width, ry * height, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "photo_anim_desert_sunset": {
      // Drifting warm sand dust + pulsing golden horizon haze
      ctx.globalCompositeOperation = "screen";
      const hg = ctx.createLinearGradient(0, height * 0.35, 0, height * 0.85);
      hg.addColorStop(0, "rgba(0,0,0,0)");
      hg.addColorStop(0.5, `rgba(245,158,11,${(0.11 + 0.07 * Math.sin(t * 0.8)).toFixed(3)})`);
      hg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = hg;
      ctx.fillRect(0, height * 0.35, width, height * 0.5);

      for (let i = 0; i < 42; i += 1) {
        const x = ((hash01(i * 4.9) + t * (0.045 + hash01(i * 3.1) * 0.04)) % 1) * width;
        const y = ((hash01(i * 8.3) + Math.sin(t * 0.7 + i) * 0.03 + 1) % 1) * height;
        const r = (1.6 + hash01(i * 2.3) * 3.2) * Math.max(0.6, scale);
        ctx.fillStyle = `rgba(254,215,170,${(0.28 + 0.35 * hash01(i * 5.1)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "photo_anim_stage_spotlight": {
      // Sweeping volumetric spotlight beams + subtle floating stage haze
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 3; i += 1) {
        const ox = width * (0.2 + i * 0.3);
        const angle = Math.PI * 0.5 + Math.sin(t * (0.55 + i * 0.18) + i * 2.1) * 0.42;
        const spread = 0.13 + i * 0.02;
        const col = i === 1 ? "254,240,138" : "251,191,36";
        ctx.fillStyle = `rgba(${col},${(0.11 + 0.04 * Math.sin(t * 1.4 + i)).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(ox, -height * 0.06);
        ctx.lineTo(ox + Math.cos(angle - spread) * maxD * 1.35, Math.sin(angle - spread) * maxD * 1.35);
        ctx.lineTo(ox + Math.cos(angle + spread) * maxD * 1.35, Math.sin(angle + spread) * maxD * 1.35);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case "photo_anim_neon_city": {
      // Diagonal neon rain + pulsing cyan/magenta ambient reflection
      ctx.globalCompositeOperation = "screen";
      const p = 0.5 + 0.5 * Math.sin(t * 1.15);
      const gl = ctx.createRadialGradient(width * 0.22, height * 0.72, 0, width * 0.22, height * 0.72, maxD * 0.45);
      gl.addColorStop(0, `rgba(34,211,238,${(0.12 + p * 0.1).toFixed(3)})`);
      gl.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gl;
      ctx.fillRect(0, 0, width, height);

      const gr = ctx.createRadialGradient(width * 0.78, height * 0.65, 0, width * 0.78, height * 0.65, maxD * 0.45);
      gr.addColorStop(0, `rgba(217,70,239,${(0.12 + (1 - p) * 0.1).toFixed(3)})`);
      gr.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, width, height);

      ctx.lineWidth = Math.max(1, 1.35 * scale);
      for (let i = 0; i < 62; i += 1) {
        const speed = 0.8 + hash01(i * 3.7) * 0.8;
        const x = ((hash01(i * 6.9) * width + t * 30 * scale) % (width + 60)) - 30;
        const y = ((hash01(i * 4.1) * height + t * height * speed) % (height + 80)) - 40;
        const len = (20 + hash01(i * 2.9) * 34) * Math.max(0.6, scale);
        ctx.strokeStyle = i % 2 === 0 ? "rgba(103,232,249,0.42)" : "rgba(244,114,182,0.38)";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.18, y + len);
        ctx.stroke();
      }
      break;
    }
    case "photo_anim_cosmic_nebula": {
      // Twinkling starfield drift + faint shooting streaks
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 58; i += 1) {
        const x = ((hash01(i * 7.7) + t * 0.008 * (0.5 + hash01(i))) % 1) * width;
        const y = hash01(i * 5.3) * height;
        const twinkle = Math.max(0, Math.sin(t * (2 + hash01(i) * 2.8) + i * 4.3));
        const r = (1.2 + hash01(i * 3.3) * 2.6) * Math.max(0.6, scale) * (0.65 + twinkle * 0.65);
        ctx.fillStyle = `rgba(224,231,255,${(0.25 + twinkle * 0.7).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Two gentle drifting shooting stars
      for (let m = 0; m < 2; m += 1) {
        const mp = (t * 0.24 + m * 0.52) % 1;
        if (mp > 0.45) continue;
        const k = mp / 0.45;
        const sx = width * (0.85 - k * 0.65);
        const sy = height * (0.14 + m * 0.22 + k * 0.24);
        const len = 85 * Math.max(0.6, scale);
        const mg = ctx.createLinearGradient(sx, sy, sx + len, sy - len * 0.45);
        mg.addColorStop(0, `rgba(255,255,255,${((1 - k) * 0.8).toFixed(3)})`);
        mg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.strokeStyle = mg;
        ctx.lineWidth = Math.max(1.2, 2.2 * scale);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + len, sy - len * 0.45);
        ctx.stroke();
      }
      break;
    }
    case "photo_anim_concert_crowd":
    default: {
      // Sweeping arena light rays + rising crowd sparks
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 4; i += 1) {
        const ox = width * (0.15 + i * 0.24);
        const angle = Math.PI * 0.5 + Math.sin(t * (0.9 + i * 0.22) + i * 1.4) * 0.46;
        const spread = 0.08 + (i % 2) * 0.03;
        const col = i % 2 === 0 ? "56,189,248" : "250,204,21";
        ctx.fillStyle = `rgba(${col},${(0.11 + 0.05 * Math.sin(t * 2.2 + i)).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(ox, -height * 0.05);
        ctx.lineTo(ox + Math.cos(angle - spread) * maxD * 1.35, Math.sin(angle - spread) * maxD * 1.35);
        ctx.lineTo(ox + Math.cos(angle + spread) * maxD * 1.35, Math.sin(angle + spread) * maxD * 1.35);
        ctx.closePath();
        ctx.fill();
      }
      for (let i = 0; i < 36; i += 1) {
        const x = ((hash01(i * 6.3) + Math.sin(t * 1.1 + i) * 0.03 + 1) % 1) * width;
        const y = ((hash01(i * 2.9) - t * (0.09 + hash01(i * 3.7) * 0.11) + 10) % 1) * height;
        const r = (1.8 + hash01(i * 4.1) * 2.8) * Math.max(0.6, scale);
        ctx.fillStyle = i % 2 === 0 ? "rgba(253,224,71,0.68)" : "rgba(186,230,253,0.62)";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }

  ctx.restore();
}

