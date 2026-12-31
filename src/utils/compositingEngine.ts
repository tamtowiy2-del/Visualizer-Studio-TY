import type {
  AdvancedMaskShape,
  BlendMode,
  ChromaKeySettings,
  LumaKeySettings,
  MaskPoint,
} from "../types/videoEditor.ts";

export const MASK_SHAPE_OPTIONS: Array<{ id: AdvancedMaskShape; label: string }> = [
  { id: "none", label: "Tanpa Mask" },
  { id: "rectangle", label: "Rectangle" },
  { id: "circle", label: "Circle" },
  { id: "ellipse", label: "Ellipse" },
  { id: "linear", label: "Linear Gradient" },
  { id: "radial", label: "Radial Gradient" },
  { id: "polygon", label: "Custom Polygon" },
  { id: "freeform", label: "Freeform Path" },
];

export const BLEND_MODE_OPTIONS: Array<{
  id: BlendMode;
  label: string;
  compositeOp: GlobalCompositeOperation;
}> = [
  { id: "normal", label: "Normal", compositeOp: "source-over" },
  { id: "multiply", label: "Multiply", compositeOp: "multiply" },
  { id: "screen", label: "Screen", compositeOp: "screen" },
  { id: "overlay", label: "Overlay", compositeOp: "overlay" },
  { id: "soft_light", label: "Soft Light", compositeOp: "soft-light" },
  { id: "hard_light", label: "Hard Light", compositeOp: "hard-light" },
  { id: "darken", label: "Darken", compositeOp: "darken" },
  { id: "lighten", label: "Lighten", compositeOp: "lighten" },
  { id: "difference", label: "Difference", compositeOp: "difference" },
  { id: "add", label: "Add (Linear Dodge)", compositeOp: "lighter" },
  { id: "color_dodge", label: "Color Dodge", compositeOp: "color-dodge" },
];

export function blendModeToCompositeOp(mode?: BlendMode): GlobalCompositeOperation {
  if (!mode) return "source-over";
  return BLEND_MODE_OPTIONS.find((m) => m.id === mode)?.compositeOp ?? "source-over";
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (!Number.isFinite(num)) return [0, 255, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function parsePolygonPointsText(raw: string): MaskPoint[] {
  const pts: MaskPoint[] = [];
  const pairs = raw.split(/[;\n]+/);
  for (const pair of pairs) {
    const [xs, ys] = pair.split(",").map((s) => Number(s.trim()));
    if (Number.isFinite(xs) && Number.isFinite(ys)) {
      pts.push({
        x: Math.max(-0.5, Math.min(0.5, xs)),
        y: Math.max(-0.5, Math.min(0.5, ys)),
      });
    }
  }
  return pts.length >= 3 ? pts : [];
}

export function formatPolygonPointsText(pts?: MaskPoint[]): string {
  if (!pts || pts.length === 0) return "";
  return pts.map((p) => `${p.x.toFixed(2)}, ${p.y.toFixed(2)}`).join("; ");
}

/**
 * Applies non-destructive pixel-level Chroma Key (Green/Blue/Custom screen) and
 * Luma Key onto an RGBA Uint8ClampedArray buffer in-place.
 */
export function applyChromaAndLumaKeyToBuffer(
  data: Uint8ClampedArray,
  chroma: ChromaKeySettings | undefined,
  luma: LumaKeySettings | undefined,
): void {
  const useChroma = Boolean(chroma?.enabled);
  const useLuma = Boolean(luma?.enabled);
  if (!useChroma && !useLuma) return;

  const [kr, kg, kb] = useChroma ? hexToRgb(chroma!.color || "#00ff00") : [0, 255, 0];
  // Convert key color to YCbCr for lighting-tolerant keying
  const kCb = 128 - 0.168736 * kr - 0.331264 * kg + 0.5 * kb;
  const kCr = 128 + 0.5 * kr - 0.418688 * kg - 0.081312 * kb;
  const isGreenScreen = kg > kr && kg > kb;
  const isBlueScreen = kb > kr && kb > kg;

  const sim = Math.max(0.01, chroma?.similarity ?? 0.38) * 145;
  const smooth = Math.max(0.005, chroma?.smoothness ?? 0.16) * 120;
  const spill = Math.max(0, Math.min(1, chroma?.spillSuppression ?? 0.55));

  const lThresh = Math.max(0, Math.min(1, luma?.threshold ?? 0.15));
  const lSoft = Math.max(0.005, Math.min(0.6, luma?.softness ?? 0.12));
  const lInv = Boolean(luma?.invert);

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];
    let a = data[i + 3];
    if (a === 0) continue;

    if (useChroma) {
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      const dist = Math.hypot(cb - kCb, cr - kCr);

      if (dist <= sim) {
        a = 0;
      } else if (dist < sim + smooth) {
        const factor = (dist - sim) / smooth;
        a = Math.round(a * factor * factor);
      }

      // Spill suppression to remove green/blue fringe on edges
      if (a > 0 && spill > 0) {
        if (isGreenScreen) {
          const maxOther = Math.max(r, b);
          if (g > maxOther) {
            g = Math.round(g - (g - maxOther) * spill);
          }
        } else if (isBlueScreen) {
          const maxOther = Math.max(r, g);
          if (b > maxOther) {
            b = Math.round(b - (b - maxOther) * spill);
          }
        }
      }
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }

    if (useLuma && a > 0) {
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const d = lInv ? lThresh - lum : lum - lThresh;
      if (d <= 0) {
        a = 0;
      } else if (d < lSoft) {
        a = Math.round(a * (d / lSoft));
      }
    }

    data[i + 3] = a;
  }
}

export function isKeyingActive(
  chroma?: ChromaKeySettings,
  luma?: LumaKeySettings,
): boolean {
  return Boolean(chroma?.enabled || luma?.enabled);
}
