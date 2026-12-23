import type { ThemeAccentId, ThemeMode } from "../types/studio";

export interface ThemeAccentDefinition {
  id: ThemeAccentId;
  name: string;
  swatch: string;
  palette: {
    200: string;
    300: string;
    400: string;
    500: string;
    600: string;
  };
  /** Darker shade used for high-contrast text on light mode backgrounds */
  lightText: string;
  contrastOnSolid: string;
}

/**
 * 14 curated studio theme accent colors (exceeds the 10-color request).
 * Remaps Tailwind v4 --color-amber-* runtime CSS variables cleanly across the entire studio.
 */
export const THEME_ACCENTS: ThemeAccentDefinition[] = [
  {
    id: "amber",
    name: "Amber Senja",
    swatch: "#d97706",
    palette: { 200: "#fde68a", 300: "#fcd34d", 400: "#fbbf24", 500: "#f59e0b", 600: "#d97706" },
    lightText: "#92400e",
    contrastOnSolid: "#09090b",
  },
  {
    id: "gold",
    name: "Emas Klasik",
    swatch: "#ca8a04",
    palette: { 200: "#fef08a", 300: "#fde047", 400: "#facc15", 500: "#eab308", 600: "#ca8a04" },
    lightText: "#854d0e",
    contrastOnSolid: "#09090b",
  },
  {
    id: "orange",
    name: "Sunset Orange",
    swatch: "#ea580c",
    palette: { 200: "#fed7aa", 300: "#fdba74", 400: "#fb923c", 500: "#f97316", 600: "#ea580c" },
    lightText: "#9a3412",
    contrastOnSolid: "#ffffff",
  },
  {
    id: "crimson",
    name: "Crimson Merah",
    swatch: "#dc2626",
    palette: { 200: "#fecaca", 300: "#fca5a5", 400: "#f87171", 500: "#ef4444", 600: "#dc2626" },
    lightText: "#991b1b",
    contrastOnSolid: "#ffffff",
  },
  {
    id: "rose",
    name: "Rose Gold",
    swatch: "#e11d48",
    palette: { 200: "#fecdd3", 300: "#fda4af", 400: "#fb7185", 500: "#f43f5e", 600: "#e11d48" },
    lightText: "#9f1239",
    contrastOnSolid: "#ffffff",
  },
  {
    id: "fuchsia",
    name: "Fuchsia Neon",
    swatch: "#c026d3",
    palette: { 200: "#f5d0fe", 300: "#f0abfc", 400: "#e879f9", 500: "#d946ef", 600: "#c026d3" },
    lightText: "#86198f",
    contrastOnSolid: "#ffffff",
  },
  {
    id: "purple",
    name: "Ungu Royal",
    swatch: "#9333ea",
    palette: { 200: "#e9d5ff", 300: "#d8b4fe", 400: "#c084fc", 500: "#a855f7", 600: "#9333ea" },
    lightText: "#6b21a8",
    contrastOnSolid: "#ffffff",
  },
  {
    id: "violet",
    name: "Violet Elektrik",
    swatch: "#7c3aed",
    palette: { 200: "#ddd6fe", 300: "#c4b5fd", 400: "#a78bfa", 500: "#8b5cf6", 600: "#7c3aed" },
    lightText: "#5b21b6",
    contrastOnSolid: "#ffffff",
  },
  {
    id: "indigo",
    name: "Indigo Malam",
    swatch: "#4f46e5",
    palette: { 200: "#c7d2fe", 300: "#a5b4fc", 400: "#818cf8", 500: "#6366f1", 600: "#4f46e5" },
    lightText: "#3730a3",
    contrastOnSolid: "#ffffff",
  },
  {
    id: "blue",
    name: "Biru Safir",
    swatch: "#2563eb",
    palette: { 200: "#bfdbfe", 300: "#93c5fd", 400: "#60a5fa", 500: "#3b82f6", 600: "#2563eb" },
    lightText: "#1e40af",
    contrastOnSolid: "#ffffff",
  },
  {
    id: "sky",
    name: "Biru Langit",
    swatch: "#0284c7",
    palette: { 200: "#bae6fd", 300: "#7dd3fc", 400: "#38bdf8", 500: "#0ea5e9", 600: "#0284c7" },
    lightText: "#075985",
    contrastOnSolid: "#ffffff",
  },
  {
    id: "cyan",
    name: "Cyan Elektrik",
    swatch: "#0891b2",
    palette: { 200: "#a5f3fc", 300: "#67e8f9", 400: "#22d3ee", 500: "#06b6d4", 600: "#0891b2" },
    lightText: "#155e75",
    contrastOnSolid: "#09090b",
  },
  {
    id: "teal",
    name: "Teal Samudra",
    swatch: "#0d9488",
    palette: { 200: "#99f6e4", 300: "#5eead4", 400: "#2dd4bf", 500: "#14b8a6", 600: "#0d9488" },
    lightText: "#115e59",
    contrastOnSolid: "#ffffff",
  },
  {
    id: "emerald",
    name: "Zamrud Studio",
    swatch: "#059669",
    palette: { 200: "#a7f3d0", 300: "#6ee7b7", 400: "#34d399", 500: "#10b981", 600: "#059669" },
    lightText: "#065f46",
    contrastOnSolid: "#ffffff",
  },
];

export function applyStudioTheme(mode: ThemeMode, accentId: ThemeAccentId): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const accent = THEME_ACCENTS.find((a) => a.id === accentId) ?? THEME_ACCENTS[0];

  root.dataset.theme = mode;
  root.dataset.accent = accent.id;
  root.classList.toggle("dark", mode === "dark");
  root.classList.toggle("light", mode === "light");

  // Dynamically remap Tailwind v4 accent palette tokens so every control switches seamlessly
  root.style.setProperty("--color-amber-200", mode === "light" ? accent.lightText : accent.palette[200]);
  root.style.setProperty("--color-amber-300", mode === "light" ? accent.palette[600] : accent.palette[300]);
  root.style.setProperty("--color-amber-400", accent.palette[400]);
  root.style.setProperty("--color-amber-500", accent.palette[500]);
  root.style.setProperty("--color-amber-600", accent.palette[600]);
  root.style.setProperty("--studio-accent", accent.swatch);
  root.style.setProperty("--studio-accent-ring", accent.palette[500]);
  root.style.setProperty("--studio-accent-contrast", accent.contrastOnSolid);
}
