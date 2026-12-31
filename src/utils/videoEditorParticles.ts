import type {
  EditorClip,
  ParticleClipSettings,
} from "../types/videoEditor.ts";
import {
  createDefaultCompositingSettings,
  createDefaultTransform,
  createDefaultPlayback,
} from "../types/videoEditor.ts";

export type ParticleCategory =
  | "Cuaca"
  | "Cahaya"
  | "Api & Energi"
  | "Alam"
  | "Perayaan"
  | "Digital & Berita";

export type ParticleDrawStyle =
  | "circle"
  | "soft_bokeh"
  | "rain_streak"
  | "snowflake"
  | "star"
  | "spark"
  | "heart"
  | "petal"
  | "leaf"
  | "feather"
  | "bubble"
  | "confetti"
  | "diamond"
  | "triangle"
  | "ring"
  | "note"
  | "matrix_char"
  | "coin"
  | "lightning_bolt"
  | "smoke_puff"
  | "ribbon"
  | "pulse_dot"
  | "cross_spark"
  | "square_pixel";

export type ParticleMotionMode =
  | "fall"
  | "rise"
  | "drift"
  | "swirl"
  | "burst"
  | "diagonal_rain"
  | "float_wave"
  | "orbit"
  | "twinkle"
  | "pulse_center";

export interface ParticlePresetDef {
  id: string;
  label: string;
  category: ParticleCategory;
  description: string;
  style: ParticleDrawStyle;
  motion: ParticleMotionMode;
  defaultDensity: number;
  defaultSpeed: number;
  defaultSize: number;
  color: string;
  colorSecondary: string;
  defaultOpacity: number;
}

export const VIDEO_EDITOR_PARTICLE_PRESETS: ParticlePresetDef[] = [
  // Cuaca (7)
  { id: "snow_gentle", label: "Salju Lembut", category: "Cuaca", description: "Keping salju putih jatuh perlahan", style: "snowflake", motion: "fall", defaultDensity: 75, defaultSpeed: 0.7, defaultSize: 1.0, color: "#f8fafc", colorSecondary: "#cbd5e1", defaultOpacity: 0.9 },
  { id: "blizzard_snow", label: "Badai Salju", category: "Cuaca", description: "Salju deras miring tertiup angin", style: "circle", motion: "diagonal_rain", defaultDensity: 130, defaultSpeed: 1.6, defaultSize: 0.9, color: "#ffffff", colorSecondary: "#e0f2fe", defaultOpacity: 0.85 },
  { id: "rain_classic", label: "Hujan Sinematik", category: "Cuaca", description: "Tetesan hujan miring dramatis", style: "rain_streak", motion: "diagonal_rain", defaultDensity: 120, defaultSpeed: 2.0, defaultSize: 1.0, color: "#bae6fd", colorSecondary: "#e0f2fe", defaultOpacity: 0.65 },
  { id: "drizzle_soft", label: "Gerimis Malam", category: "Cuaca", description: "Rintik halus suasana sendu", style: "rain_streak", motion: "fall", defaultDensity: 65, defaultSpeed: 1.1, defaultSize: 0.75, color: "#93c5fd", colorSecondary: "#dbeafe", defaultOpacity: 0.5 },
  { id: "mist_fog", label: "Kabut Melayang", category: "Cuaca", description: "Gumpalan kabut tipis misterius", style: "smoke_puff", motion: "drift", defaultDensity: 28, defaultSpeed: 0.45, defaultSize: 2.4, color: "#e2e8f0", colorSecondary: "#94a3b8", defaultOpacity: 0.28 },
  { id: "lightning_flash", label: "Petir Dramatis", category: "Cuaca", description: "Kilat listrik menyambar tajam", style: "lightning_bolt", motion: "twinkle", defaultDensity: 14, defaultSpeed: 1.8, defaultSize: 1.5, color: "#facc15", colorSecondary: "#38bdf8", defaultOpacity: 0.88 },
  { id: "wind_dust", label: "Debu Angin", category: "Cuaca", description: "Partikel pasir/debu tersapu angin", style: "circle", motion: "drift", defaultDensity: 85, defaultSpeed: 1.4, defaultSize: 0.65, color: "#fde68a", colorSecondary: "#d6d3d1", defaultOpacity: 0.55 },

  // Cahaya & Magic (9)
  { id: "bokeh_gold", label: "Bokeh Emas", category: "Cahaya", description: "Bulatan bokeh hangat elegan", style: "soft_bokeh", motion: "float_wave", defaultDensity: 40, defaultSpeed: 0.55, defaultSize: 1.8, color: "#fbbf24", colorSecondary: "#fef08a", defaultOpacity: 0.45 },
  { id: "bokeh_pink", label: "Bokeh Pastel", category: "Cahaya", description: "Bokeh romantis merah muda & ungu", style: "soft_bokeh", motion: "float_wave", defaultDensity: 36, defaultSpeed: 0.5, defaultSize: 1.9, color: "#f472b6", colorSecondary: "#c084fc", defaultOpacity: 0.42 },
  { id: "bokeh_blue", label: "Bokeh Biru Studio", category: "Cahaya", description: "Pendaran biru modern untuk intro", style: "soft_bokeh", motion: "drift", defaultDensity: 38, defaultSpeed: 0.6, defaultSize: 1.75, color: "#38bdf8", colorSecondary: "#818cf8", defaultOpacity: 0.45 },
  { id: "fireflies_warm", label: "Kunang-Kunang", category: "Cahaya", description: "Titik cahaya emas berkelap-kelip", style: "soft_bokeh", motion: "swirl", defaultDensity: 55, defaultSpeed: 0.7, defaultSize: 0.85, color: "#fef08a", colorSecondary: "#f59e0b", defaultOpacity: 0.85 },
  { id: "stars_twinkle", label: "Bintang Berkelip", category: "Cahaya", description: "Langit berbintang berkilau halus", style: "star", motion: "twinkle", defaultDensity: 85, defaultSpeed: 0.8, defaultSize: 0.9, color: "#ffffff", colorSecondary: "#bae6fd", defaultOpacity: 0.9 },
  { id: "shooting_stars", label: "Bintang Jatuh", category: "Cahaya", description: "Meteor melintas diagonal terang", style: "rain_streak", motion: "diagonal_rain", defaultDensity: 24, defaultSpeed: 1.9, defaultSize: 1.5, color: "#fef9c3", colorSecondary: "#38bdf8", defaultOpacity: 0.85 },
  { id: "diamond_glitter", label: "Kilau Berlian", category: "Cahaya", description: "Silang cahaya mewah berkedip", style: "cross_spark", motion: "twinkle", defaultDensity: 60, defaultSpeed: 1.1, defaultSize: 1.1, color: "#ffffff", colorSecondary: "#facc15", defaultOpacity: 0.92 },
  { id: "aurora_orbs", label: "Orbs Aurora", category: "Cahaya", description: "Bola cahaya hijau-cyan mengalir", style: "soft_bokeh", motion: "swirl", defaultDensity: 34, defaultSpeed: 0.65, defaultSize: 2.0, color: "#2dd4bf", colorSecondary: "#818cf8", defaultOpacity: 0.48 },
  { id: "golden_dust", label: "Debu Emas", category: "Cahaya", description: "Partikel halus emas melayang naik", style: "circle", motion: "rise", defaultDensity: 90, defaultSpeed: 0.65, defaultSize: 0.7, color: "#fcd34d", colorSecondary: "#fb923c", defaultOpacity: 0.78 },

  // Api & Energi (7)
  { id: "fire_embers", label: "Bara Api", category: "Api & Energi", description: "Percikan api oranye naik membara", style: "spark", motion: "rise", defaultDensity: 80, defaultSpeed: 1.35, defaultSize: 0.95, color: "#f97316", colorSecondary: "#facc15", defaultOpacity: 0.92 },
  { id: "lava_sparks", label: "Percikan Lava", category: "Api & Energi", description: "Bara merah pekat intensitas tinggi", style: "circle", motion: "rise", defaultDensity: 95, defaultSpeed: 1.6, defaultSize: 1.05, color: "#ef4444", colorSecondary: "#fb923c", defaultOpacity: 0.9 },
  { id: "fireworks_burst", label: "Kembang Api", category: "Api & Energi", description: "Ledakan bintang dari pusat layar", style: "spark", motion: "burst", defaultDensity: 85, defaultSpeed: 1.25, defaultSize: 1.0, color: "#facc15", colorSecondary: "#f43f5e", defaultOpacity: 0.95 },
  { id: "plasma_rings", label: "Cincin Plasma", category: "Api & Energi", description: "Gelombang cincin energi melebar", style: "ring", motion: "pulse_center", defaultDensity: 18, defaultSpeed: 0.9, defaultSize: 1.8, color: "#38bdf8", colorSecondary: "#a855f7", defaultOpacity: 0.7 },
  { id: "laser_sparks", label: "Percikan Laser", category: "Api & Energi", description: "Garis energi neon cepat", style: "spark", motion: "burst", defaultDensity: 70, defaultSpeed: 1.9, defaultSize: 1.2, color: "#22d3ee", colorSecondary: "#f472b6", defaultOpacity: 0.88 },
  { id: "smoke_rising", label: "Asap Sinematik", category: "Api & Energi", description: "Kepulan asap tipis naik lembut", style: "smoke_puff", motion: "rise", defaultDensity: 26, defaultSpeed: 0.55, defaultSize: 2.3, color: "#94a3b8", colorSecondary: "#475569", defaultOpacity: 0.3 },
  { id: "neon_spores", label: "Spora Energi", category: "Api & Energi", description: "Partikel magenta-cyan berputar", style: "circle", motion: "orbit", defaultDensity: 72, defaultSpeed: 1.0, defaultSize: 0.95, color: "#e879f9", colorSecondary: "#22d3ee", defaultOpacity: 0.85 },

  // Alam & Mood (7)
  { id: "sakura_petals", label: "Kelopak Sakura", category: "Alam", description: "Kelopak bunga merah muda berguguran", style: "petal", motion: "fall", defaultDensity: 52, defaultSpeed: 0.75, defaultSize: 1.25, color: "#fbcfe8", colorSecondary: "#f472b6", defaultOpacity: 0.9 },
  { id: "autumn_leaves", label: "Daun Musim Gugur", category: "Alam", description: "Daun oranye-cokelat melayang", style: "leaf", motion: "fall", defaultDensity: 44, defaultSpeed: 0.8, defaultSize: 1.35, color: "#ea580c", colorSecondary: "#facc15", defaultOpacity: 0.9 },
  { id: "white_feathers", label: "Bulu Putih", category: "Alam", description: "Bulu lembut melayang puitis", style: "feather", motion: "float_wave", defaultDensity: 34, defaultSpeed: 0.55, defaultSize: 1.4, color: "#f8fafc", colorSecondary: "#cbd5e1", defaultOpacity: 0.82 },
  { id: "soap_bubbles", label: "Gelembung Sabun", category: "Alam", description: "Gelembung transparan naik ceria", style: "bubble", motion: "rise", defaultDensity: 40, defaultSpeed: 0.7, defaultSize: 1.45, color: "#e0f2fe", colorSecondary: "#f5d0fe", defaultOpacity: 0.65 },
  { id: "hearts_float", label: "Hati Melayang", category: "Alam", description: "Simbol hati romantis naik halus", style: "heart", motion: "rise", defaultDensity: 42, defaultSpeed: 0.8, defaultSize: 1.2, color: "#fb7185", colorSecondary: "#f43f5e", defaultOpacity: 0.88 },
  { id: "rose_petals", label: "Kelopak Mawar", category: "Alam", description: "Kelopak merah dramatis jatuh", style: "petal", motion: "swirl", defaultDensity: 46, defaultSpeed: 0.85, defaultSize: 1.3, color: "#e11d48", colorSecondary: "#fb7185", defaultOpacity: 0.9 },
  { id: "pollen_glow", label: "Serbuk Cahaya", category: "Alam", description: "Titik alam hangat tertiup pelan", style: "circle", motion: "float_wave", defaultDensity: 65, defaultSpeed: 0.45, defaultSize: 0.65, color: "#fef3c7", colorSecondary: "#a7f3d0", defaultOpacity: 0.65 },

  // Perayaan & Musik (5)
  { id: "party_confetti", label: "Konfeti Pesta", category: "Perayaan", description: "Kertas warna-warni perayaan", style: "confetti", motion: "fall", defaultDensity: 85, defaultSpeed: 1.15, defaultSize: 1.15, color: "#f43f5e", colorSecondary: "#facc15", defaultOpacity: 0.95 },
  { id: "gold_confetti", label: "Konfeti Emas", category: "Perayaan", description: "Konfeti mewah emas & putih", style: "confetti", motion: "fall", defaultDensity: 75, defaultSpeed: 1.0, defaultSize: 1.1, color: "#fbbf24", colorSecondary: "#fef9c3", defaultOpacity: 0.95 },
  { id: "gold_coins", label: "Koin Emas", category: "Perayaan", description: "Hujan koin berkilau untuk promo", style: "coin", motion: "fall", defaultDensity: 45, defaultSpeed: 1.25, defaultSize: 1.25, color: "#facc15", colorSecondary: "#d97706", defaultOpacity: 0.95 },
  { id: "music_notes", label: "Not Musik", category: "Perayaan", description: "Simbol nada musik melayang naik", style: "note", motion: "rise", defaultDensity: 36, defaultSpeed: 0.85, defaultSize: 1.3, color: "#38bdf8", colorSecondary: "#c084fc", defaultOpacity: 0.9 },
  { id: "celebration_ribbons", label: "Pita Perayaan", category: "Perayaan", description: "Pita melingkar penuh energi", style: "ribbon", motion: "swirl", defaultDensity: 42, defaultSpeed: 1.05, defaultSize: 1.3, color: "#fb7185", colorSecondary: "#38bdf8", defaultOpacity: 0.9 },

  // Digital & Berita (5)
  { id: "matrix_rain", label: "Hujan Kode Matrix", category: "Digital & Berita", description: "Aliran karakter hijau cyber", style: "matrix_char", motion: "fall", defaultDensity: 80, defaultSpeed: 1.5, defaultSize: 1.0, color: "#22c55e", colorSecondary: "#86efac", defaultOpacity: 0.85 },
  { id: "cyber_triangles", label: "Segitiga Cyber", category: "Digital & Berita", description: "Bentuk geometris futuristik", style: "triangle", motion: "orbit", defaultDensity: 48, defaultSpeed: 0.85, defaultSize: 1.2, color: "#38bdf8", colorSecondary: "#f43f5e", defaultOpacity: 0.78 },
  { id: "news_pulse_dots", label: "Jaringan Berita", category: "Digital & Berita", description: "Titik radar & pulsa global modern", style: "pulse_dot", motion: "float_wave", defaultDensity: 44, defaultSpeed: 0.75, defaultSize: 1.05, color: "#ef4444", colorSecondary: "#38bdf8", defaultOpacity: 0.75 },
  { id: "diamond_grid", label: "Berlian Broadcast", category: "Digital & Berita", description: "Berlian tajam berkilau gaya TV", style: "diamond", motion: "drift", defaultDensity: 50, defaultSpeed: 0.9, defaultSize: 1.0, color: "#60a5fa", colorSecondary: "#f8fafc", defaultOpacity: 0.75 },
  { id: "pixel_sparks", label: "Piksel Digital", category: "Digital & Berita", description: "Kotak piksel glitch melayang", style: "square_pixel", motion: "rise", defaultDensity: 68, defaultSpeed: 1.1, defaultSize: 0.95, color: "#a855f7", colorSecondary: "#22d3ee", defaultOpacity: 0.82 },
];

export const PARTICLE_CATEGORIES: ParticleCategory[] = [
  "Cuaca",
  "Cahaya",
  "Api & Energi",
  "Alam",
  "Perayaan",
  "Digital & Berita",
];

export function findParticlePreset(presetId: string): ParticlePresetDef {
  return (
    VIDEO_EDITOR_PARTICLE_PRESETS.find((p) => p.id === presetId) ??
    VIDEO_EDITOR_PARTICLE_PRESETS[0]
  );
}

export function createParticleClip(params: {
  id: string;
  trackId: string;
  preset: ParticlePresetDef;
  startTime: number;
  durationSec?: number;
}): EditorClip {
  const dur = Math.max(0.5, params.durationSec ?? 8);
  const particle: ParticleClipSettings = {
    presetId: params.preset.id,
    density: params.preset.defaultDensity,
    speed: params.preset.defaultSpeed,
    size: params.preset.defaultSize,
    color: params.preset.color,
    colorSecondary: params.preset.colorSecondary,
    opacity: params.preset.defaultOpacity,
  };
  return {
    id: params.id,
    trackId: params.trackId,
    assetId: null,
    kind: "overlay",
    label: `Partikel: ${params.preset.label}`,
    startTime: params.startTime,
    duration: dur,
    sourceIn: 0,
    sourceOut: dur,
    sourceDuration: 0,
    groupId: null,
    linkId: null,
    transform: createDefaultTransform("custom"),
    playback: createDefaultPlayback(),
    compositing: createDefaultCompositingSettings(),
    effects: [],
    transitionIn: { type: "none", durationSec: 0 },
    transitionOut: { type: "none", durationSec: 0 },
    particle,
    colorTag: "#22d3ee",
  };
}
