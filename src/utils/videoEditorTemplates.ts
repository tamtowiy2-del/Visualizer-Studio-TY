import {
  createDefaultCanvasBackground,
  createDefaultTextStyle,
  createDefaultTransform,
  createDefaultPlayback,
  createDefaultTracks,
  detectCanvasResolution,
  getCanvasSizeForAspect,
  type ClipTextStyle,
  type EditorAspectRatio,
  type EditorClip,
  type EditorTransitionType,
  type TextAnimationPreset,
  type VideoEditorProject,
} from "../types/videoEditor.ts";
import { createParticleClip, findParticlePreset } from "./videoEditorParticles.ts";
import { generateEditorId } from "./videoEditorEngine.ts";

export type VideoTemplateCategory =
  | "Berita"
  | "Musik"
  | "Sosial Media"
  | "Bisnis & Promo"
  | "Sinematik & Acara"
  | "Edukasi & Vlog";

export interface VideoTemplateLayerSpec {
  content: string;
  startSec: number;
  durationSec: number;
  posXNorm?: number; // fraction of canvasWidth from center (-0.5..0.5)
  posYNorm?: number; // fraction of canvasHeight from center (-0.5..0.5)
  fontSizeScale?: number; // fraction of min(canvasW, canvasH)
  fontFamily: string;
  fontWeight?: ClipTextStyle["fontWeight"];
  color?: string;
  gradientEnabled?: boolean;
  gradientColorA?: string;
  gradientColorB?: string;
  backgroundColor?: string;
  backgroundOpacity?: number;
  align?: "left" | "center" | "right";
  strokeColor?: string;
  strokeWidth?: number;
  letterSpacing?: number;
  animationPreset?: TextAnimationPreset;
  transitionIn?: EditorTransitionType;
  transitionOut?: EditorTransitionType;
  tickerSpeed?: number; // running marquee text for News templates
  karaokeEnabled?: boolean;
}

export interface VideoTemplatePreset {
  id: string;
  name: string;
  category: VideoTemplateCategory;
  description: string;
  aspectRatio: Exclude<EditorAspectRatio, "custom">;
  durationSec: number;
  bgColorA: string;
  bgColorB: string;
  bgAngle: number;
  bgAnimation: "none" | "gradient_shift" | "slow_zoom" | "pulse";
  accentHex: string;
  particlePresetId?: string;
  layers: VideoTemplateLayerSpec[];
}

export const VIDEO_TEMPLATE_CATEGORIES: VideoTemplateCategory[] = [
  "Berita",
  "Musik",
  "Sosial Media",
  "Bisnis & Promo",
  "Sinematik & Acara",
  "Edukasi & Vlog",
];

export const VIDEO_EDITOR_TEMPLATES: VideoTemplatePreset[] = [
  // === BERITA (3) ===
  {
    id: "tpl_news_breaking",
    name: "Breaking News (Berita Terkini)",
    category: "Berita",
    description: "Header merah LIVE, judul utama tebal, lower third narasumber & teks berjalan.",
    aspectRatio: "16:9",
    durationSec: 12,
    bgColorA: "#0f172a",
    bgColorB: "#450a0a",
    bgAngle: 135,
    bgAnimation: "gradient_shift",
    accentHex: "#ef4444",
    particlePresetId: "news_pulse_dots",
    layers: [
      {
        content: "● LIVE  |  BREAKING NEWS",
        startSec: 0,
        durationSec: 12,
        posXNorm: -0.31,
        posYNorm: -0.38,
        fontSizeScale: 0.032,
        fontFamily: '"Anton", Impact, sans-serif',
        color: "#ffffff",
        backgroundColor: "#dc2626",
        backgroundOpacity: 0.96,
        letterSpacing: 3,
        animationPreset: "none",
      },
      {
        content: "LAPORAN UTAMA HARI INI",
        startSec: 0,
        durationSec: 12,
        posYNorm: 0.14,
        fontSizeScale: 0.072,
        fontFamily: '"Archivo Black", sans-serif',
        color: "#ffffff",
        backgroundColor: "#020617",
        backgroundOpacity: 0.88,
        strokeColor: "#ef4444",
        strokeWidth: 2,
        animationPreset: "none",
      },
      {
        content: "JAKARTA — Reporter Lapangan TY News • Update Eksklusif 24 Jam",
        startSec: 0,
        durationSec: 12,
        posYNorm: 0.29,
        fontSizeScale: 0.032,
        fontFamily: '"Roboto", ui-sans-serif, sans-serif',
        color: "#fef08a",
        backgroundColor: "#1e3a8a",
        backgroundOpacity: 0.94,
        animationPreset: "none",
      },
      {
        content: "SELAMAT DATANG DI BULETIN BERITA TY NEWS  •  TETAP IKUTI INFORMASI TERBARU DAN TERPERCAYA  •  UPDATE EKONOMI, TEKNOLOGI & HIBURAN  •  ",
        startSec: 0,
        durationSec: 12,
        posYNorm: 0.42,
        fontSizeScale: 0.03,
        fontFamily: '"Barlow Condensed", sans-serif',
        color: "#09090b",
        backgroundColor: "#facc15",
        backgroundOpacity: 0.98,
        tickerSpeed: 190,
      },
    ],
  },
  {
    id: "tpl_news_report",
    name: "Laporan Khusus Investigasi",
    category: "Berita",
    description: "Gaya dokumenter berita elegan biru tua dengan ticker informasi bawah.",
    aspectRatio: "16:9",
    durationSec: 12,
    bgColorA: "#020617",
    bgColorB: "#1e3a8a",
    bgAngle: 120,
    bgAnimation: "gradient_shift",
    accentHex: "#38bdf8",
    particlePresetId: "diamond_grid",
    layers: [
      {
        content: "LAPORAN KHUSUS",
        startSec: 0,
        durationSec: 12,
        posXNorm: -0.34,
        posYNorm: -0.38,
        fontSizeScale: 0.03,
        fontFamily: '"IBM Plex Sans", ui-sans-serif, sans-serif',
        color: "#020617",
        backgroundColor: "#38bdf8",
        backgroundOpacity: 0.95,
        letterSpacing: 3,
        animationPreset: "pop_in",
      },
      {
        content: "FAKTA DI BALIK PERISTIWA",
        startSec: 0.2,
        durationSec: 11.8,
        posYNorm: -0.02,
        fontSizeScale: 0.082,
        fontFamily: '"Source Serif 4", Georgia, serif',
        color: "#f8fafc",
        backgroundColor: "#0f172a",
        backgroundOpacity: 0.72,
        animationPreset: "fade_up",
        transitionIn: "cross_dissolve",
      },
      {
        content: "Narasumber: Dr. Ahmad Pratama\nPengamat Kebijakan Publik",
        startSec: 1.5,
        durationSec: 9.5,
        posXNorm: -0.22,
        posYNorm: 0.27,
        fontSizeScale: 0.032,
        fontFamily: '"Roboto", ui-sans-serif, sans-serif',
        color: "#ffffff",
        align: "left",
        backgroundColor: "#1d4ed8",
        backgroundOpacity: 0.9,
        animationPreset: "slide_in_left",
      },
      {
        content: "RINGKASAN: Data terbaru menunjukkan tren pertumbuhan positif di sektor kreatif nasional  •  SIMAK SELENGKAPNYA  •  ",
        startSec: 0,
        durationSec: 12,
        posYNorm: 0.43,
        fontSizeScale: 0.028,
        fontFamily: '"Barlow Condensed", sans-serif',
        color: "#f8fafc",
        backgroundColor: "#0c4a6e",
        backgroundOpacity: 0.95,
        tickerSpeed: 165,
      },
    ],
  },
  {
    id: "tpl_news_vertical",
    name: "Berita Kilat 9:16 (Reels/TikTok)",
    category: "Berita",
    description: "Format vertikal siap unggah untuk rangkuman berita cepat harian.",
    aspectRatio: "9:16",
    durationSec: 10,
    bgColorA: "#111827",
    bgColorB: "#7f1d1d",
    bgAngle: 160,
    bgAnimation: "gradient_shift",
    accentHex: "#facc15",
    particlePresetId: "news_pulse_dots",
    layers: [
      {
        content: "KABAR CEPAT  •  60 DETIK",
        startSec: 0,
        durationSec: 10,
        posYNorm: -0.34,
        fontSizeScale: 0.044,
        fontFamily: '"Anton", Impact, sans-serif',
        color: "#09090b",
        backgroundColor: "#facc15",
        backgroundOpacity: 0.96,
        letterSpacing: 2,
        animationPreset: "pop_in",
      },
      {
        content: "3 POIN PENTING\nHARI INI",
        startSec: 0.3,
        durationSec: 9.7,
        posYNorm: 0,
        fontSizeScale: 0.088,
        fontFamily: '"Archivo Black", sans-serif',
        color: "#ffffff",
        backgroundColor: "#991b1b",
        backgroundOpacity: 0.85,
        animationPreset: "zoom_blur",
        transitionIn: "barn_door",
      },
      {
        content: "Geser & ikuti untuk update terbaru setiap hari",
        startSec: 0.8,
        durationSec: 9.2,
        posYNorm: 0.34,
        fontSizeScale: 0.036,
        fontFamily: '"Plus Jakarta Sans", ui-sans-serif, sans-serif',
        color: "#f8fafc",
        backgroundColor: "#000000",
        backgroundOpacity: 0.72,
        animationPreset: "fade_up",
      },
    ],
  },

  // === MUSIK (4) ===
  {
    id: "tpl_music_release",
    name: "New Music Release",
    category: "Musik",
    description: "Promo rilis single baru dengan kilau emas dan tipografi sinematik.",
    aspectRatio: "16:9",
    durationSec: 10,
    bgColorA: "#09090b",
    bgColorB: "#312e81",
    bgAngle: 145,
    bgAnimation: "gradient_shift",
    accentHex: "#fbbf24",
    particlePresetId: "bokeh_gold",
    layers: [
      { content: "NEW SINGLE OUT NOW", startSec: 0, durationSec: 10, posYNorm: -0.22, fontSizeScale: 0.036, fontFamily: '"Montserrat", ui-sans-serif, sans-serif', color: "#fbbf24", letterSpacing: 6, backgroundOpacity: 0, animationPreset: "fade_up" },
      { content: "JUDUL LAGU ANDA", startSec: 0.3, durationSec: 9.7, posYNorm: 0, fontSizeScale: 0.1, fontFamily: '"Cinzel", Georgia, serif', gradientEnabled: true, gradientColorA: "#fef08a", gradientColorB: "#f59e0b", backgroundOpacity: 0, animationPreset: "zoom_blur", transitionIn: "cross_dissolve" },
      { content: "NAMA ARTIS  •  OFFICIAL AUDIO", startSec: 0.6, durationSec: 9.4, posYNorm: 0.2, fontSizeScale: 0.034, fontFamily: '"Space Grotesk", system-ui, sans-serif', color: "#e2e8f0", backgroundOpacity: 0.35, backgroundColor: "#000000", animationPreset: "fade_up" },
    ],
  },
  {
    id: "tpl_music_karaoke",
    name: "Video Lirik Karaoke",
    category: "Musik",
    description: "Teks lirik per-kata karaoke aktif disertai partikel not musik.",
    aspectRatio: "16:9",
    durationSec: 12,
    bgColorA: "#0f172a",
    bgColorB: "#3b0764",
    bgAngle: 135,
    bgAnimation: "gradient_shift",
    accentHex: "#c084fc",
    particlePresetId: "music_notes",
    layers: [
      { content: "TY MUSIC STUDIO  •  LYRIC VIDEO", startSec: 0, durationSec: 12, posYNorm: -0.36, fontSizeScale: 0.028, fontFamily: '"Space Grotesk", system-ui, sans-serif', color: "#e9d5ff", letterSpacing: 4, backgroundOpacity: 0.35, backgroundColor: "#09090b" },
      { content: "Biarkan melodi ini menemani malam tenangmu", startSec: 0.4, durationSec: 5.6, posYNorm: 0.16, fontSizeScale: 0.06, fontFamily: '"Plus Jakarta Sans", ui-sans-serif, sans-serif', color: "#ffffff", backgroundOpacity: 0.55, backgroundColor: "#09090b", karaokeEnabled: true, transitionIn: "cross_dissolve" },
      { content: "Setiap nada bercerita tentang rasa yang abadi", startSec: 6.0, durationSec: 6.0, posYNorm: 0.16, fontSizeScale: 0.06, fontFamily: '"Plus Jakarta Sans", ui-sans-serif, sans-serif', color: "#ffffff", backgroundOpacity: 0.55, backgroundColor: "#09090b", karaokeEnabled: true, transitionIn: "cross_dissolve" },
    ],
  },
  {
    id: "tpl_lofi_chill",
    name: "Lo-Fi Chill Night",
    category: "Musik",
    description: "Nuansa hujan malam lembut untuk musik santai & belajar.",
    aspectRatio: "16:9",
    durationSec: 12,
    bgColorA: "#1e1b4b",
    bgColorB: "#0f172a",
    bgAngle: 180,
    bgAnimation: "gradient_shift",
    accentHex: "#93c5fd",
    particlePresetId: "drizzle_soft",
    layers: [
      { content: "late night vibes", startSec: 0, durationSec: 12, posYNorm: -0.05, fontSizeScale: 0.092, fontFamily: '"Caveat", cursive', color: "#fde68a", backgroundOpacity: 0, animationPreset: "blur_in" },
      { content: "LO-FI BEATS  •  STUDY / RELAX", startSec: 0.5, durationSec: 11.5, posYNorm: 0.14, fontSizeScale: 0.03, fontFamily: '"JetBrains Mono", monospace', color: "#bae6fd", letterSpacing: 4, backgroundOpacity: 0.4, backgroundColor: "#020617" },
    ],
  },
  {
    id: "tpl_music_concert",
    name: "Konser / Live Stage",
    category: "Musik",
    description: "Aura panggung penuh bara api & judul energik.",
    aspectRatio: "16:9",
    durationSec: 10,
    bgColorA: "#18181b",
    bgColorB: "#7c2d12",
    bgAngle: 135,
    bgAnimation: "gradient_shift",
    accentHex: "#f97316",
    particlePresetId: "fire_embers",
    layers: [
      { content: "LIVE IN CONCERT", startSec: 0, durationSec: 10, posYNorm: -0.1, fontSizeScale: 0.11, fontFamily: '"Bebas Neue", Impact, sans-serif', gradientEnabled: true, gradientColorA: "#fef08a", gradientColorB: "#ef4444", letterSpacing: 6, backgroundOpacity: 0, animationPreset: "pop_in", transitionIn: "flash" },
      { content: "JAKARTA TOUR  •  2026", startSec: 0.4, durationSec: 9.6, posYNorm: 0.16, fontSizeScale: 0.042, fontFamily: '"Kanit", ui-sans-serif, sans-serif', color: "#ffffff", backgroundOpacity: 0.72, backgroundColor: "#ea580c", animationPreset: "slide_in_right" },
    ],
  },

  // === SOSIAL MEDIA (5) ===
  {
    id: "tpl_reels_viral",
    name: "Reels / TikTok Hook Viral",
    category: "Sosial Media",
    description: "Hook pembuka besar & energik format 9:16 untuk retensi tinggi.",
    aspectRatio: "9:16",
    durationSec: 8,
    bgColorA: "#0f172a",
    bgColorB: "#be123c",
    bgAngle: 155,
    bgAnimation: "gradient_shift",
    accentHex: "#f43f5e",
    particlePresetId: "diamond_glitter",
    layers: [
      { content: "JANGAN SKIP!", startSec: 0, durationSec: 3.5, posYNorm: -0.12, fontSizeScale: 0.12, fontFamily: '"Anton", Impact, sans-serif', color: "#facc15", strokeColor: "#000000", strokeWidth: 4, backgroundOpacity: 0, animationPreset: "bounce", transitionIn: "shake_cut" },
      { content: "Simak rahasia\npenting ini", startSec: 3.2, durationSec: 4.8, posYNorm: 0.04, fontSizeScale: 0.088, fontFamily: '"Poppins", ui-sans-serif, sans-serif', color: "#ffffff", backgroundColor: "#000000", backgroundOpacity: 0.65, animationPreset: "pop_in", transitionIn: "zoom_in" },
    ],
  },
  {
    id: "tpl_quote_aesthetic",
    name: "Quote Motivasi Estetik",
    category: "Sosial Media",
    description: "Kutipan serif hangat dengan debu emas lembut.",
    aspectRatio: "1:1",
    durationSec: 9,
    bgColorA: "#1c1917",
    bgColorB: "#451a03",
    bgAngle: 135,
    bgAnimation: "gradient_shift",
    accentHex: "#fbbf24",
    particlePresetId: "golden_dust",
    layers: [
      { content: "“Teruslah melangkah,\nkarena setiap proses\nakan menemukan waktunya.”", startSec: 0, durationSec: 9, posYNorm: -0.04, fontSizeScale: 0.068, fontFamily: '"Cormorant Garamond", Georgia, serif', color: "#fef3c7", backgroundOpacity: 0, animationPreset: "fade_up", transitionIn: "cross_dissolve" },
      { content: "— TY MUSIC STUDIO", startSec: 0.6, durationSec: 8.4, posYNorm: 0.28, fontSizeScale: 0.032, fontFamily: '"Montserrat", ui-sans-serif, sans-serif', color: "#fbbf24", letterSpacing: 4, backgroundOpacity: 0 },
    ],
  },
  {
    id: "tpl_podcast_clip",
    name: "Highlight Podcast",
    category: "Sosial Media",
    description: "Tampilan klip obrolan podcast modern dengan badge pembicara.",
    aspectRatio: "1:1",
    durationSec: 10,
    bgColorA: "#09090b",
    bgColorB: "#0f766e",
    bgAngle: 120,
    bgAnimation: "gradient_shift",
    accentHex: "#2dd4bf",
    particlePresetId: "bokeh_blue",
    layers: [
      { content: "PODCAST EP. 12", startSec: 0, durationSec: 10, posYNorm: -0.35, fontSizeScale: 0.035, fontFamily: '"Space Grotesk", system-ui, sans-serif', color: "#09090b", backgroundColor: "#2dd4bf", backgroundOpacity: 0.95, letterSpacing: 3 },
      { content: "“Momen terbaik selalu dimulai\ndari keberanian mencoba.”", startSec: 0.3, durationSec: 9.7, posYNorm: 0.04, fontSizeScale: 0.06, fontFamily: '"Plus Jakarta Sans", ui-sans-serif, sans-serif', color: "#ffffff", backgroundOpacity: 0.45, backgroundColor: "#000000", animationPreset: "fade_up" },
      { content: "@akunpodcast", startSec: 0.5, durationSec: 9.5, posYNorm: 0.36, fontSizeScale: 0.03, fontFamily: '"Inter", system-ui, sans-serif', color: "#99f6e4", backgroundOpacity: 0 },
    ],
  },
  {
    id: "tpl_gaming_montage",
    name: "Gaming / Esports Intro",
    category: "Sosial Media",
    description: "Intro futuristik neon dengan segitiga cyber & transisi glitch.",
    aspectRatio: "16:9",
    durationSec: 8,
    bgColorA: "#09090b",
    bgColorB: "#4c1d95",
    bgAngle: 135,
    bgAnimation: "gradient_shift",
    accentHex: "#22d3ee",
    particlePresetId: "cyber_triangles",
    layers: [
      { content: "GAME ON", startSec: 0, durationSec: 8, posYNorm: -0.05, fontSizeScale: 0.125, fontFamily: '"Orbitron", sans-serif', gradientEnabled: true, gradientColorA: "#22d3ee", gradientColorB: "#e879f9", letterSpacing: 8, backgroundOpacity: 0, animationPreset: "zoom_blur", transitionIn: "rgb_glitch" },
      { content: "HIGHLIGHT  •  MONTAGE  •  PRO PLAY", startSec: 0.4, durationSec: 7.6, posYNorm: 0.18, fontSizeScale: 0.032, fontFamily: '"Teko", sans-serif', color: "#f8fafc", backgroundColor: "#0891b2", backgroundOpacity: 0.8, letterSpacing: 5 },
    ],
  },
  {
    id: "tpl_countdown_launch",
    name: "Countdown Peluncuran",
    category: "Sosial Media",
    description: "Hitung mundur 3-2-1-GO siap pakai untuk teaser.",
    aspectRatio: "9:16",
    durationSec: 6,
    bgColorA: "#020617",
    bgColorB: "#1d4ed8",
    bgAngle: 135,
    bgAnimation: "gradient_shift",
    accentHex: "#38bdf8",
    particlePresetId: "laser_sparks",
    layers: [
      { content: "3", startSec: 0, durationSec: 1.2, fontSizeScale: 0.24, fontFamily: '"Orbitron", sans-serif', color: "#38bdf8", backgroundOpacity: 0, animationPreset: "pop_in", transitionOut: "zoom_out" },
      { content: "2", startSec: 1.2, durationSec: 1.2, fontSizeScale: 0.24, fontFamily: '"Orbitron", sans-serif', color: "#facc15", backgroundOpacity: 0, animationPreset: "pop_in", transitionOut: "zoom_out" },
      { content: "1", startSec: 2.4, durationSec: 1.2, fontSizeScale: 0.24, fontFamily: '"Orbitron", sans-serif', color: "#f43f5e", backgroundOpacity: 0, animationPreset: "pop_in", transitionOut: "zoom_out" },
      { content: "SEGERA HADIR!", startSec: 3.6, durationSec: 2.4, fontSizeScale: 0.095, fontFamily: '"Anton", Impact, sans-serif', color: "#ffffff", backgroundColor: "#2563eb", backgroundOpacity: 0.9, animationPreset: "zoom_blur", transitionIn: "flash" },
    ],
  },

  // === BISNIS & PROMO (4) ===
  {
    id: "tpl_promo_flash_sale",
    name: "Promo Flash Sale",
    category: "Bisnis & Promo",
    description: "Iklan diskon tinggi penuh energi dengan koin emas.",
    aspectRatio: "1:1",
    durationSec: 9,
    bgColorA: "#7f1d1d",
    bgColorB: "#ea580c",
    bgAngle: 135,
    bgAnimation: "gradient_shift",
    accentHex: "#facc15",
    particlePresetId: "gold_coins",
    layers: [
      { content: "FLASH SALE", startSec: 0, durationSec: 9, posYNorm: -0.24, fontSizeScale: 0.11, fontFamily: '"Anton", Impact, sans-serif', color: "#facc15", strokeColor: "#000000", strokeWidth: 4, backgroundOpacity: 0, animationPreset: "bounce", transitionIn: "zoom_in" },
      { content: "DISKON HINGGA 70%", startSec: 0.3, durationSec: 8.7, posYNorm: 0.04, fontSizeScale: 0.072, fontFamily: '"Archivo Black", sans-serif', color: "#ffffff", backgroundColor: "#09090b", backgroundOpacity: 0.85, animationPreset: "pop_in" },
      { content: "PESAN SEKARANG • STOK TERBATAS", startSec: 0.6, durationSec: 8.4, posYNorm: 0.28, fontSizeScale: 0.036, fontFamily: '"Plus Jakarta Sans", ui-sans-serif, sans-serif', color: "#09090b", backgroundColor: "#facc15", backgroundOpacity: 0.96 },
    ],
  },
  {
    id: "tpl_tech_review",
    name: "Tech & Gadget Review",
    category: "Bisnis & Promo",
    description: "Layout modern bersih untuk review produk teknologi.",
    aspectRatio: "16:9",
    durationSec: 10,
    bgColorA: "#020617",
    bgColorB: "#1e293b",
    bgAngle: 145,
    bgAnimation: "gradient_shift",
    accentHex: "#38bdf8",
    particlePresetId: "pixel_sparks",
    layers: [
      { content: "REVIEW PRODUK 2026", startSec: 0, durationSec: 10, posXNorm: -0.28, posYNorm: -0.32, fontSizeScale: 0.032, fontFamily: '"Fira Code", monospace', color: "#38bdf8", backgroundColor: "#0f172a", backgroundOpacity: 0.85 },
      { content: "DESAIN RINGKAS • PERFORMA CEPAT", startSec: 0.3, durationSec: 9.7, posYNorm: 0.04, fontSizeScale: 0.068, fontFamily: '"Space Grotesk", system-ui, sans-serif', color: "#f8fafc", backgroundOpacity: 0, animationPreset: "slide_in_left" },
      { content: "Skor Akhir: 9.5 / 10", startSec: 1.0, durationSec: 9.0, posYNorm: 0.26, fontSizeScale: 0.042, fontFamily: '"Kanit", ui-sans-serif, sans-serif', color: "#020617", backgroundColor: "#38bdf8", backgroundOpacity: 0.95, animationPreset: "pop_in" },
    ],
  },
  {
    id: "tpl_fashion_lookbook",
    name: "Fashion Lookbook",
    category: "Bisnis & Promo",
    description: "Estetika editorial mewah dengan warna netral elegan.",
    aspectRatio: "9:16",
    durationSec: 10,
    bgColorA: "#27272a",
    bgColorB: "#1c1917",
    bgAngle: 180,
    bgAnimation: "gradient_shift",
    accentHex: "#f5f5f4",
    particlePresetId: "bokeh_pink",
    layers: [
      { content: "NEW COLLECTION", startSec: 0, durationSec: 10, posYNorm: -0.18, fontSizeScale: 0.068, fontFamily: '"Playfair Display", Georgia, serif', color: "#fef3c7", letterSpacing: 6, backgroundOpacity: 0, animationPreset: "fade_up" },
      { content: "Minimalist  •  Timeless  •  Bold", startSec: 0.4, durationSec: 9.6, posYNorm: 0.08, fontSizeScale: 0.036, fontFamily: '"Raleway", ui-sans-serif, sans-serif', color: "#e4e4e7", letterSpacing: 4, backgroundOpacity: 0 },
    ],
  },
  {
    id: "tpl_food_reel",
    name: "Kuliner / Food Reel",
    category: "Bisnis & Promo",
    description: "Hangat menggugah selera untuk konten kafe & restoran.",
    aspectRatio: "9:16",
    durationSec: 9,
    bgColorA: "#451a03",
    bgColorB: "#78350f",
    bgAngle: 145,
    bgAnimation: "gradient_shift",
    accentHex: "#fbbf24",
    particlePresetId: "bokeh_gold",
    layers: [
      { content: "Menu Favorit\nMinggu Ini", startSec: 0, durationSec: 9, posYNorm: -0.14, fontSizeScale: 0.085, fontFamily: '"Lobster", cursive', color: "#fef08a", backgroundOpacity: 0, animationPreset: "pop_in" },
      { content: "HANGAT  •  LEZAT  •  WAJIB COBA", startSec: 0.5, durationSec: 8.5, posYNorm: 0.2, fontSizeScale: 0.032, fontFamily: '"Montserrat", ui-sans-serif, sans-serif', color: "#ffffff", backgroundColor: "#b45309", backgroundOpacity: 0.88, letterSpacing: 3 },
    ],
  },

  // === SINEMATIK & ACARA (6) ===
  {
    id: "tpl_cinematic_intro",
    name: "Intro Sinematik Film",
    category: "Sinematik & Acara",
    description: "Pembuka epik dengan teks lebar emas dan asap tipis.",
    aspectRatio: "16:9",
    durationSec: 10,
    bgColorA: "#000000",
    bgColorB: "#1e293b",
    bgAngle: 135,
    bgAnimation: "gradient_shift",
    accentHex: "#e2e8f0",
    particlePresetId: "smoke_rising",
    layers: [
      { content: "MEMPERSEMBAHKAN", startSec: 0, durationSec: 4.5, fontSizeScale: 0.038, fontFamily: '"Cinzel", Georgia, serif', color: "#cbd5e1", letterSpacing: 10, backgroundOpacity: 0, animationPreset: "fade_up", transitionOut: "fade_black" },
      { content: "KISAH YANG ABADI", startSec: 4.5, durationSec: 5.5, fontSizeScale: 0.1, fontFamily: '"Cinzel", Georgia, serif', gradientEnabled: true, gradientColorA: "#f8fafc", gradientColorB: "#94a3b8", letterSpacing: 8, backgroundOpacity: 0, animationPreset: "blur_in", transitionIn: "fade_black" },
    ],
  },
  {
    id: "tpl_wedding_save",
    name: "Undangan Pernikahan",
    category: "Sinematik & Acara",
    description: "Kaligrafi mewah dengan kelopak sakura jatuh lembut.",
    aspectRatio: "9:16",
    durationSec: 12,
    bgColorA: "#3b0764",
    bgColorB: "#831843",
    bgAngle: 160,
    bgAnimation: "gradient_shift",
    accentHex: "#fbcfe8",
    particlePresetId: "sakura_petals",
    layers: [
      { content: "The Wedding of", startSec: 0, durationSec: 12, posYNorm: -0.22, fontSizeScale: 0.042, fontFamily: '"Cormorant Garamond", Georgia, serif', color: "#fde68a", letterSpacing: 4, backgroundOpacity: 0, animationPreset: "fade_up" },
      { content: "Raka & Nadia", startSec: 0.3, durationSec: 11.7, posYNorm: -0.02, fontSizeScale: 0.115, fontFamily: '"Great Vibes", cursive', color: "#ffffff", backgroundOpacity: 0, animationPreset: "blur_in", transitionIn: "heart_iris" },
      { content: "Sabtu, 14 November 2026\nSave The Date", startSec: 0.7, durationSec: 11.3, posYNorm: 0.24, fontSizeScale: 0.036, fontFamily: '"Lora", Georgia, serif', color: "#fce7f3", backgroundOpacity: 0.3, backgroundColor: "#000000" },
    ],
  },
  {
    id: "tpl_birthday_party",
    name: "Ucapan Ulang Tahun",
    category: "Sinematik & Acara",
    description: "Konfeti meriah dan kembang api untuk momen spesial.",
    aspectRatio: "1:1",
    durationSec: 10,
    bgColorA: "#1e1b4b",
    bgColorB: "#9d174d",
    bgAngle: 135,
    bgAnimation: "gradient_shift",
    accentHex: "#facc15",
    particlePresetId: "party_confetti",
    layers: [
      { content: "Selamat Ulang Tahun!", startSec: 0, durationSec: 10, posYNorm: -0.06, fontSizeScale: 0.095, fontFamily: '"Pacifico", cursive', gradientEnabled: true, gradientColorA: "#fef08a", gradientColorB: "#f472b6", backgroundOpacity: 0, animationPreset: "bounce", transitionIn: "star_iris" },
      { content: "Semoga selalu sehat, bahagia & penuh berkah", startSec: 0.6, durationSec: 9.4, posYNorm: 0.22, fontSizeScale: 0.038, fontFamily: '"Nunito", ui-sans-serif, sans-serif', color: "#f8fafc", backgroundOpacity: 0.45, backgroundColor: "#000000" },
    ],
  },
  {
    id: "tpl_sports_highlight",
    name: "Highlight Olahraga",
    category: "Sinematik & Acara",
    description: "Tipografi tajam miring energik dengan percikan lava.",
    aspectRatio: "16:9",
    durationSec: 8,
    bgColorA: "#09090b",
    bgColorB: "#991b1b",
    bgAngle: 135,
    bgAnimation: "gradient_shift",
    accentHex: "#ef4444",
    particlePresetId: "lava_sparks",
    layers: [
      { content: "MATCH DAY", startSec: 0, durationSec: 8, posYNorm: -0.06, fontSizeScale: 0.13, fontFamily: '"Teko", sans-serif', color: "#ffffff", strokeColor: "#ef4444", strokeWidth: 4, letterSpacing: 6, backgroundOpacity: 0, animationPreset: "slide_in_left", transitionIn: "whip_pan" },
      { content: "HIGHLIGHT  •  FULL ACTION", startSec: 0.3, durationSec: 7.7, posYNorm: 0.2, fontSizeScale: 0.036, fontFamily: '"Barlow Condensed", sans-serif', color: "#09090b", backgroundColor: "#facc15", backgroundOpacity: 0.96, letterSpacing: 4 },
    ],
  },
  {
    id: "tpl_event_invite",
    name: "Undangan Event / Seminar",
    category: "Sinematik & Acara",
    description: "Tata letak resmi modern dengan tanggal dan lokasi jelas.",
    aspectRatio: "16:9",
    durationSec: 10,
    bgColorA: "#0f172a",
    bgColorB: "#065f46",
    bgAngle: 140,
    bgAnimation: "gradient_shift",
    accentHex: "#34d399",
    particlePresetId: "aurora_orbs",
    layers: [
      { content: "WEBINAR & WORKSHOP", startSec: 0, durationSec: 10, posYNorm: -0.22, fontSizeScale: 0.034, fontFamily: '"Work Sans", ui-sans-serif, sans-serif', color: "#022c22", backgroundColor: "#34d399", backgroundOpacity: 0.95, letterSpacing: 4 },
      { content: "Kreativitas Musik Digital", startSec: 0.25, durationSec: 9.75, posYNorm: 0, fontSizeScale: 0.088, fontFamily: '"Plus Jakarta Sans", ui-sans-serif, sans-serif', color: "#ffffff", backgroundOpacity: 0, animationPreset: "fade_up" },
      { content: "Minggu, 20 Desember 2026  •  19:00 WIB  •  Online Live", startSec: 0.5, durationSec: 9.5, posYNorm: 0.22, fontSizeScale: 0.032, fontFamily: '"DM Sans", ui-sans-serif, sans-serif', color: "#d1fae5", backgroundOpacity: 0.4, backgroundColor: "#000000" },
    ],
  },
  {
    id: "tpl_tribute_memorial",
    name: "Kenangan / Tribute",
    category: "Sinematik & Acara",
    description: "Suasana tenang puitis dengan bulu putih melayang.",
    aspectRatio: "16:9",
    durationSec: 12,
    bgColorA: "#09090b",
    bgColorB: "#27272a",
    bgAngle: 180,
    bgAnimation: "gradient_shift",
    accentHex: "#f4f4f5",
    particlePresetId: "white_feathers",
    layers: [
      { content: "Dalam Kenangan", startSec: 0, durationSec: 12, posYNorm: -0.1, fontSizeScale: 0.088, fontFamily: '"Alex Brush", cursive', color: "#f4f4f5", backgroundOpacity: 0, animationPreset: "fade_up", transitionIn: "cross_dissolve" },
      { content: "Jejak kebaikanmu akan selalu hidup di hati kami", startSec: 0.8, durationSec: 11.2, posYNorm: 0.16, fontSizeScale: 0.034, fontFamily: '"Libre Baskerville", Georgia, serif', color: "#d4d4d8", backgroundOpacity: 0 },
    ],
  },

  // === EDUKASI & VLOG (3) ===
  {
    id: "tpl_vlog_daily",
    name: "Vlog Harian Cerah",
    category: "Edukasi & Vlog",
    description: "Pembuka vlog kasual dengan gelembung ceria & judul hangat.",
    aspectRatio: "16:9",
    durationSec: 9,
    bgColorA: "#0284c7",
    bgColorB: "#0f172a",
    bgAngle: 135,
    bgAnimation: "gradient_shift",
    accentHex: "#38bdf8",
    particlePresetId: "soap_bubbles",
    layers: [
      { content: "DAILY VLOG  •  #04", startSec: 0, durationSec: 9, posYNorm: -0.14, fontSizeScale: 0.042, fontFamily: '"Quicksand", ui-sans-serif, sans-serif', color: "#082f49", backgroundColor: "#e0f2fe", backgroundOpacity: 0.94, letterSpacing: 4 },
      { content: "Cerita Hari Ini", startSec: 0.3, durationSec: 8.7, posYNorm: 0.08, fontSizeScale: 0.1, fontFamily: '"Yellowtail", cursive', color: "#fef08a", backgroundOpacity: 0, animationPreset: "pop_in" },
    ],
  },
  {
    id: "tpl_travel_diary",
    name: "Travel Diary",
    category: "Edukasi & Vlog",
    description: "Nuansa petualangan hangat dengan daun musim gugur.",
    aspectRatio: "16:9",
    durationSec: 10,
    bgColorA: "#064e3b",
    bgColorB: "#1e3a8a",
    bgAngle: 145,
    bgAnimation: "gradient_shift",
    accentHex: "#34d399",
    particlePresetId: "autumn_leaves",
    layers: [
      { content: "JELAJAH NUSANTARA", startSec: 0, durationSec: 10, posYNorm: -0.04, fontSizeScale: 0.095, fontFamily: '"Josefin Sans", ui-sans-serif, sans-serif', color: "#fef3c7", letterSpacing: 6, backgroundOpacity: 0, animationPreset: "fade_up", transitionIn: "page_flip" },
      { content: "BALI  •  YOGYAKARTA  •  LABUAN BAJO", startSec: 0.5, durationSec: 9.5, posYNorm: 0.18, fontSizeScale: 0.032, fontFamily: '"Lato", ui-sans-serif, sans-serif', color: "#f8fafc", backgroundColor: "#065f46", backgroundOpacity: 0.78, letterSpacing: 3 },
    ],
  },
  {
    id: "tpl_tutorial_step",
    name: "Tutorial & Tips Cepat",
    category: "Edukasi & Vlog",
    description: "Judul terstruktur dengan badge langkah agar mudah diikuti.",
    aspectRatio: "16:9",
    durationSec: 10,
    bgColorA: "#111827",
    bgColorB: "#312e81",
    bgAngle: 130,
    bgAnimation: "gradient_shift",
    accentHex: "#818cf8",
    particlePresetId: "pollen_glow",
    layers: [
      { content: "LANGKAH 01  •  TUTORIAL", startSec: 0, durationSec: 10, posXNorm: -0.27, posYNorm: -0.32, fontSizeScale: 0.032, fontFamily: '"Rubik", ui-sans-serif, sans-serif', color: "#ffffff", backgroundColor: "#4f46e5", backgroundOpacity: 0.94, animationPreset: "slide_in_left" },
      { content: "Cara Cepat Mengedit Video\nSeperti Profesional", startSec: 0.3, durationSec: 9.7, posYNorm: 0.04, fontSizeScale: 0.068, fontFamily: '"Plus Jakarta Sans", ui-sans-serif, sans-serif', color: "#f8fafc", backgroundColor: "#09090b", backgroundOpacity: 0.65, animationPreset: "fade_up" },
      { content: "Tonton sampai selesai untuk hasil maksimal!", startSec: 0.8, durationSec: 9.2, posYNorm: 0.32, fontSizeScale: 0.032, fontFamily: '"Inter", system-ui, sans-serif', color: "#c7d2fe", backgroundOpacity: 0 },
    ],
  },
];

/**
 * Instantiates a VideoTemplatePreset into real editable tracks, background, and clips
 * while preserving the user's currently chosen resolution tier (720p/1080p/2K/4K).
 */
export function buildProjectFromVideoTemplate(
  current: VideoEditorProject,
  template: VideoTemplatePreset,
): VideoEditorProject {
  const res = detectCanvasResolution(current.canvasWidth, current.canvasHeight);
  const size = getCanvasSizeForAspect(template.aspectRatio, res);
  let tracks = createDefaultTracks();
  const overlayTrack = tracks.find((t) => t.type === "overlay") ?? tracks[0];
  const minSide = Math.min(size.width, size.height);

  const clips: EditorClip[] = [];

  if (template.particlePresetId) {
    const preset = findParticlePreset(template.particlePresetId);
    clips.push(
      createParticleClip({
        id: generateEditorId("clip"),
        trackId: overlayTrack.id,
        preset,
        startTime: 0,
        durationSec: template.durationSec,
      }),
    );
  }

  // Put each non-fitting text layer on its own dedicated Text track so nothing overlaps on timeline
  const textTracks = tracks.filter((t) => t.type === "text");
  const ensureFreeTextTrack = (startSec: number, endSec: number) => {
    for (const tr of textTracks) {
      const collides = clips.some(
        (c) => c.trackId === tr.id && startSec < c.startTime + c.duration - 0.05 && endSec > c.startTime + 0.05,
      );
      if (!collides) return tr;
    }
    const nextOrder = Math.max(...tracks.map((t) => t.order), -1) + 1;
    const newTrack = {
      id: generateEditorId("trk"),
      name: `Text ${textTracks.length + 1}`,
      type: "text" as const,
      order: nextOrder,
      locked: false,
      hidden: false,
      muted: false,
      solo: false,
      heightPx: 52,
    };
    tracks = [...tracks, newTrack];
    textTracks.push(newTrack);
    return newTrack;
  };

  for (const spec of template.layers) {
    const targetTrack = ensureFreeTextTrack(spec.startSec, spec.startSec + spec.durationSec);
    const fontSize = Math.max(20, Math.round(minSide * (spec.fontSizeScale ?? 0.055)));
    const textStyle = {
      ...createDefaultTextStyle(spec.content),
      content: spec.content,
      fontFamily: spec.fontFamily,
      fontSize,
      fontWeight: spec.fontWeight ?? "700",
      color: spec.color ?? "#ffffff",
      gradientEnabled: Boolean(spec.gradientEnabled),
      gradientColorA: spec.gradientColorA ?? "#38bdf8",
      gradientColorB: spec.gradientColorB ?? "#f59e0b",
      backgroundColor: spec.backgroundColor ?? "#000000",
      backgroundOpacity: spec.backgroundOpacity ?? 0.4,
      align: spec.align ?? "center",
      strokeColor: spec.strokeColor ?? "#000000",
      strokeWidth: spec.strokeWidth ?? 0,
      letterSpacing: spec.letterSpacing ?? 0,
      animationPreset: spec.animationPreset ?? "none",
      tickerSpeed: spec.tickerSpeed ?? 0,
      karaokeEnabled: Boolean(spec.karaokeEnabled),
      karaokeHighlightColor: "#09090b",
      karaokeHighlightBg: "#fbbf24",
      karaokeOffsetSec: 0,
      karaokeWords: spec.karaokeEnabled
        ? spec.content
            .split(/\s+/)
            .filter(Boolean)
            .map((word, idx, arr) => {
              const step = spec.durationSec / Math.max(1, arr.length);
              return {
                word,
                startSec: Number((idx * step).toFixed(2)),
                endSec: Number(((idx + 1) * step).toFixed(2)),
              };
            })
        : [],
    };
    const transform = {
      ...createDefaultTransform("custom"),
      positionX: Math.round((spec.posXNorm ?? 0) * size.width),
      positionY: Math.round((spec.posYNorm ?? 0) * size.height),
    };
    clips.push({
      id: generateEditorId("clip"),
      trackId: targetTrack.id,
      assetId: null,
      kind: "text",
      label: spec.content.replace(/\n/g, " ").slice(0, 26),
      startTime: spec.startSec,
      duration: spec.durationSec,
      sourceIn: 0,
      sourceOut: spec.durationSec,
      sourceDuration: 0,
      groupId: null,
      linkId: null,
      transform,
      playback: createDefaultPlayback(),
      effects: [],
      transitionIn: spec.transitionIn
        ? { type: spec.transitionIn, durationSec: 0.65, direction: "left", intensity: 1 }
        : { type: "none", durationSec: 0 },
      transitionOut: spec.transitionOut
        ? { type: spec.transitionOut, durationSec: 0.6, direction: "left", intensity: 1 }
        : { type: "none", durationSec: 0 },
      textStyle,
      colorTag: template.accentHex,
    });
  }

  return {
    ...current,
    name: `${template.name}`,
    updatedAt: Date.now(),
    aspectRatio: template.aspectRatio,
    canvasWidth: size.width,
    canvasHeight: size.height,
    backgroundColor: template.bgColorA,
    canvasBg: {
      ...createDefaultCanvasBackground(template.bgColorA),
      type: "gradient",
      gradientColorA: template.bgColorA,
      gradientColorB: template.bgColorB,
      gradientAngle: template.bgAngle,
      animation: template.bgAnimation,
      durationSec: 12,
    },
    tracks,
    clips,
    markers: [],
  };
}
