import type { ParticleClipSettings } from "../types/videoEditor";
import { findParticlePreset } from "../utils/videoEditorParticles";

function hashRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function drawStar(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.42;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(ang) * rad;
    const y = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function drawHeart(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.65);
  ctx.bezierCurveTo(-s * 1.2, s * 0.05, -s * 0.95, -s * 0.95, 0, -s * 0.3);
  ctx.bezierCurveTo(s * 0.95, -s * 0.95, s * 1.2, s * 0.05, 0, s * 0.65);
  ctx.closePath();
  ctx.fill();
}

function drawSnowflake(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.stroke();
}

const MATRIX_GLYPHS = "01TYMUSICSTUDIOXYZ9876";

/**
 * Deterministic Canvas 2D particle renderer used identically by Preview Monitor and Export Pipeline.
 * Renders centered inside local clip box `[-boxW/2..boxW/2, -boxH/2..boxH/2]`.
 */
export function drawParticleOverlay(
  ctx: CanvasRenderingContext2D,
  settings: ParticleClipSettings,
  boxW: number,
  boxH: number,
  timeSec: number,
): void {
  const preset = findParticlePreset(settings.presetId);
  const count = Math.max(6, Math.min(200, Math.round(settings.density || preset.defaultDensity)));
  const speed = Math.max(0.15, Math.min(3.5, settings.speed || preset.defaultSpeed));
  const sizeMul = Math.max(0.3, Math.min(3.5, settings.size || preset.defaultSize));
  const baseOpacity = Math.max(0, Math.min(1, settings.opacity ?? preset.defaultOpacity));
  const colorA = settings.color || preset.color;
  const colorB = settings.colorSecondary || preset.colorSecondary;

  if (baseOpacity <= 0.01) return;

  const baseUnit = Math.max(6, Math.min(boxW, boxH) * 0.012) * sizeMul;
  const halfW = boxW / 2;
  const halfH = boxH / 2;
  const t = timeSec * speed;

  ctx.save();
  ctx.beginPath();
  ctx.rect(-halfW, -halfH, boxW, boxH);
  ctx.clip();

  for (let i = 0; i < count; i++) {
    const r1 = hashRand(i * 3.17 + 1.1);
    const r2 = hashRand(i * 7.31 + 2.7);
    const r3 = hashRand(i * 11.43 + 4.3);
    const r4 = hashRand(i * 17.89 + 6.9);

    const color = r4 > 0.5 ? colorA : colorB;
    const scale = 0.55 + r3 * 0.95;
    const pSize = baseUnit * scale;
    let x = (r1 - 0.5) * boxW;
    let y = (r2 - 0.5) * boxH;
    let rot = r4 * Math.PI * 2 + t * (r3 - 0.5) * 2.2;
    let alpha = baseOpacity * (0.45 + r3 * 0.55);

    switch (preset.motion) {
      case "fall": {
        const cycle = (r2 + t * (0.09 + r3 * 0.14)) % 1;
        y = -halfH - pSize * 2 + cycle * (boxH + pSize * 4);
        x = (r1 - 0.5) * boxW + Math.sin(t * (1.2 + r4) + i) * boxW * 0.04;
        break;
      }
      case "rise": {
        const cycle = (r2 + t * (0.1 + r3 * 0.16)) % 1;
        y = halfH + pSize * 2 - cycle * (boxH + pSize * 4);
        x = (r1 - 0.5) * boxW + Math.sin(t * (1.1 + r4 * 1.4) + i) * boxW * 0.035;
        alpha *= Math.sin(cycle * Math.PI);
        break;
      }
      case "diagonal_rain": {
        const cycle = (r2 + t * (0.38 + r3 * 0.25)) % 1;
        y = -halfH - pSize * 3 + cycle * (boxH + pSize * 6);
        x = ((r1 + cycle * 0.28) % 1 - 0.5) * boxW * 1.15;
        rot = 0.35;
        break;
      }
      case "drift": {
        const cycle = (r1 + t * (0.06 + r3 * 0.09)) % 1;
        x = -halfW - pSize * 2 + cycle * (boxW + pSize * 4);
        y = (r2 - 0.5) * boxH + Math.sin(t * 0.9 + i * 1.3) * boxH * 0.05;
        break;
      }
      case "float_wave": {
        x = (r1 - 0.5) * boxW + Math.sin(t * (0.7 + r3 * 0.6) + i * 0.8) * boxW * 0.08;
        y = (r2 - 0.5) * boxH + Math.cos(t * (0.6 + r4 * 0.5) + i * 1.1) * boxH * 0.07;
        alpha *= 0.6 + 0.4 * Math.sin(t * 1.8 + i);
        break;
      }
      case "swirl": {
        const ang = r1 * Math.PI * 2 + t * (0.4 + r3 * 0.6);
        const rad = (0.1 + r2 * 0.46) * Math.min(boxW, boxH);
        x = Math.cos(ang) * rad * (boxW / Math.min(boxW, boxH)) * 0.85;
        y = Math.sin(ang) * rad * (boxH / Math.min(boxW, boxH)) * 0.85;
        alpha *= 0.55 + 0.45 * Math.sin(t * 2.5 + i);
        break;
      }
      case "orbit": {
        const ang = r1 * Math.PI * 2 + t * (0.55 + r3 * 0.7) * (r4 > 0.5 ? 1 : -1);
        const rad = (0.12 + r2 * 0.42) * Math.min(boxW, boxH);
        x = Math.cos(ang) * rad;
        y = Math.sin(ang) * rad;
        break;
      }
      case "burst": {
        const cycle = (t * (0.35 + r3 * 0.25) + r2) % 1;
        const ang = r1 * Math.PI * 2;
        const dist = cycle * Math.max(boxW, boxH) * 0.55;
        x = Math.cos(ang) * dist;
        y = Math.sin(ang) * dist;
        rot = ang;
        alpha *= (1 - cycle) * 1.1;
        break;
      }
      case "pulse_center": {
        const cycle = (t * 0.28 + i / count) % 1;
        x = 0;
        y = 0;
        alpha *= (1 - cycle) * 0.9;
        rot = 0;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(2, pSize * 0.35);
        ctx.beginPath();
        ctx.arc(0, 0, cycle * Math.hypot(halfW, halfH) * 0.85, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      case "twinkle":
      default: {
        const pulse = Math.pow(Math.max(0, Math.sin(t * (2.2 + r3 * 3) + i * 2.1)), 2);
        alpha *= pulse;
        break;
      }
    }

    if (alpha <= 0.02) continue;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.fillStyle = color;
    ctx.strokeStyle = color;

    switch (preset.style) {
      case "soft_bokeh": {
        const rad = pSize * 2.6;
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
        g.addColorStop(0, color);
        g.addColorStop(0.55, `${color}88`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case "smoke_puff": {
        const rad = pSize * 5.2;
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
        g.addColorStop(0, color);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case "rain_streak": {
        ctx.lineWidth = Math.max(1.2, pSize * 0.22);
        ctx.beginPath();
        ctx.moveTo(0, -pSize * 2.8);
        ctx.lineTo(0, pSize * 2.8);
        ctx.stroke();
        break;
      }
      case "snowflake": {
        ctx.lineWidth = Math.max(1.2, pSize * 0.2);
        drawSnowflake(ctx, pSize * 1.15);
        break;
      }
      case "star": {
        drawStar(ctx, pSize * 1.25);
        break;
      }
      case "cross_spark": {
        const len = pSize * 1.9;
        ctx.lineWidth = Math.max(1.2, pSize * 0.24);
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(len, 0);
        ctx.moveTo(0, -len);
        ctx.lineTo(0, len);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, pSize * 0.38, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case "spark": {
        ctx.lineWidth = Math.max(1.8, pSize * 0.32);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-pSize * 1.3, 0);
        ctx.lineTo(pSize * 1.3, 0);
        ctx.stroke();
        break;
      }
      case "heart": {
        drawHeart(ctx, pSize * 1.35);
        break;
      }
      case "petal": {
        ctx.beginPath();
        ctx.ellipse(0, 0, pSize * 1.3, pSize * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case "leaf": {
        ctx.beginPath();
        ctx.moveTo(-pSize * 1.4, 0);
        ctx.quadraticCurveTo(0, -pSize * 1.0, pSize * 1.4, 0);
        ctx.quadraticCurveTo(0, pSize * 1.0, -pSize * 1.4, 0);
        ctx.fill();
        break;
      }
      case "feather": {
        ctx.beginPath();
        ctx.ellipse(0, 0, pSize * 1.8, pSize * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = Math.max(1, pSize * 0.14);
        ctx.beginPath();
        ctx.moveTo(-pSize * 2.1, 0);
        ctx.lineTo(pSize * 2.1, 0);
        ctx.stroke();
        break;
      }
      case "bubble": {
        ctx.lineWidth = Math.max(1.4, pSize * 0.22);
        ctx.beginPath();
        ctx.arc(0, 0, pSize * 1.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        ctx.beginPath();
        ctx.arc(-pSize * 0.5, -pSize * 0.5, pSize * 0.36, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case "confetti": {
        ctx.fillRect(-pSize * 0.9, -pSize * 0.45, pSize * 1.8, pSize * 0.9);
        break;
      }
      case "ribbon": {
        ctx.lineWidth = Math.max(2, pSize * 0.45);
        ctx.beginPath();
        ctx.moveTo(-pSize * 1.6, 0);
        ctx.quadraticCurveTo(0, -pSize * 1.2, pSize * 1.6, pSize * 0.4);
        ctx.stroke();
        break;
      }
      case "diamond": {
        ctx.beginPath();
        ctx.moveTo(0, -pSize * 1.3);
        ctx.lineTo(pSize * 0.95, 0);
        ctx.lineTo(0, pSize * 1.3);
        ctx.lineTo(-pSize * 0.95, 0);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case "triangle": {
        ctx.lineWidth = Math.max(1.5, pSize * 0.25);
        ctx.beginPath();
        ctx.moveTo(0, -pSize * 1.3);
        ctx.lineTo(pSize * 1.2, pSize * 1.0);
        ctx.lineTo(-pSize * 1.2, pSize * 1.0);
        ctx.closePath();
        ctx.stroke();
        break;
      }
      case "coin": {
        ctx.beginPath();
        ctx.ellipse(0, 0, pSize * 1.15, pSize * (0.45 + 0.7 * Math.abs(Math.cos(t * 2 + i))), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#fef08a";
        ctx.lineWidth = Math.max(1, pSize * 0.16);
        ctx.stroke();
        break;
      }
      case "note": {
        ctx.font = `700 ${Math.round(pSize * 2.6)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(i % 2 === 0 ? "♪" : "♫", 0, 0);
        break;
      }
      case "matrix_char": {
        ctx.rotate(-rot);
        ctx.font = `700 ${Math.round(pSize * 2.0)}px "JetBrains Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const idx = Math.floor(i * 3 + t * 4) % MATRIX_GLYPHS.length;
        ctx.fillText(MATRIX_GLYPHS[idx], 0, 0);
        break;
      }
      case "lightning_bolt": {
        ctx.lineWidth = Math.max(2, pSize * 0.35);
        ctx.beginPath();
        ctx.moveTo(0, -pSize * 4.5);
        ctx.lineTo(-pSize * 1.4, -pSize * 0.6);
        ctx.lineTo(pSize * 1.1, -pSize * 0.2);
        ctx.lineTo(-pSize * 0.8, pSize * 4.2);
        ctx.stroke();
        break;
      }
      case "pulse_dot": {
        ctx.beginPath();
        ctx.arc(0, 0, pSize * 0.75, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha *= 0.4;
        ctx.lineWidth = Math.max(1, pSize * 0.18);
        ctx.beginPath();
        ctx.arc(0, 0, pSize * (1.2 + Math.abs(Math.sin(t * 2 + i)) * 1.1), 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case "square_pixel": {
        ctx.fillRect(-pSize * 0.85, -pSize * 0.85, pSize * 1.7, pSize * 1.7);
        break;
      }
      case "ring": {
        ctx.lineWidth = Math.max(1.5, pSize * 0.25);
        ctx.beginPath();
        ctx.arc(0, 0, pSize * 1.4, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case "circle":
      default: {
        ctx.beginPath();
        ctx.arc(0, 0, pSize * 0.85, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }

    ctx.restore();
  }

  ctx.restore();
}
