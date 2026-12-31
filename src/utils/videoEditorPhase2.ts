import type {
  ClipTextStyle,
  EditorEffectType,
  EditorTransitionType,
  ImageMaskShape,
  KaraokeWordTiming,
  TextAnimationPreset,
  TextTemplateCategory,
} from "../types/videoEditor.ts";

export interface Phase2EffectDef {
  type: EditorEffectType;
  label: string;
  description: string;
  defaultIntensity: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  paramLabel?: string;
  defaultParam?: number;
  paramMin?: number;
  paramMax?: number;
  paramStep?: number;
}

export const PHASE2_VIDEO_EFFECT_LIBRARY: Phase2EffectDef[] = [
  { type: "blur", label: "Gaussian Blur", description: "Buram halus merata", defaultIntensity: 8, min: 0, max: 30, step: 1, unit: "px" },
  { type: "motion_blur", label: "Motion Blur", description: "Efek gerak horizontal/sudut", defaultIntensity: 0.55, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Sudut°", defaultParam: 0, paramMin: 0, paramMax: 180, paramStep: 5 },
  { type: "radial_blur", label: "Radial Blur", description: "Zoom blur ke pusat bingkai", defaultIntensity: 0.5, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "glow", label: "Glow / Bloom", description: "Pendaran cahaya lembut", defaultIntensity: 0.65, min: 0, max: 1.5, step: 0.05, unit: "" },
  { type: "lens_flare", label: "Lens Flare", description: "Suar optik lensa sinematik", defaultIntensity: 0.6, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Posisi X", defaultParam: 0.25, paramMin: 0, paramMax: 1, paramStep: 0.05 },
  { type: "light_leak", label: "Light Leak", description: "Kebocoran cahaya film hangat", defaultIntensity: 0.55, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Hue°", defaultParam: 28, paramMin: 0, paramMax: 360, paramStep: 10 },
  { type: "glitch", label: "Glitch", description: "Distorsi slice digital dinamis", defaultIntensity: 0.6, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Slice", defaultParam: 10, paramMin: 4, paramMax: 24, paramStep: 1 },
  { type: "rgb_split", label: "RGB Split", description: "Pemisahan kanal merah-biru", defaultIntensity: 0.55, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Jarak px", defaultParam: 12, paramMin: 2, paramMax: 36, paramStep: 1 },
  { type: "wave", label: "Wave", description: "Distorsi gelombang sinus horizontal", defaultIntensity: 0.5, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Frekuensi", defaultParam: 14, paramMin: 4, paramMax: 40, paramStep: 1 },
  { type: "ripple", label: "Ripple", description: "Riak air melingkar dari tengah", defaultIntensity: 0.55, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Ring", defaultParam: 18, paramMin: 6, paramMax: 40, paramStep: 1 },
  { type: "chromatic_aberration", label: "Chromatic Aberration", description: "Aberasi optik tepi lensa", defaultIntensity: 0.6, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "film_grain", label: "Film Grain", description: "Tekstur butiran film analog", defaultIntensity: 0.45, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "vignette", label: "Vignette", description: "Gelapkan tepi bingkai sinematik", defaultIntensity: 0.55, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "film_dust", label: "Film Dust", description: "Partikel debu proyektor retro", defaultIntensity: 0.5, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Jumlah", defaultParam: 18, paramMin: 5, paramMax: 45, paramStep: 1 },
  { type: "film_scratches", label: "Film Scratches", description: "Goresan vertikal seluloid klasik", defaultIntensity: 0.5, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Garis", defaultParam: 6, paramMin: 2, paramMax: 16, paramStep: 1 },
  { type: "pixelate", label: "Pixelate", description: "Ubah ke blok piksel besar", defaultIntensity: 0.5, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Blok px", defaultParam: 16, paramMin: 4, paramMax: 64, paramStep: 2 },
  { type: "posterize", label: "Posterize", description: "Kurangi level warna dramatis", defaultIntensity: 0.6, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Level", defaultParam: 5, paramMin: 2, paramMax: 12, paramStep: 1 },
  { type: "mosaic", label: "Mosaic", description: "Efek ubin mozaik bergaris", defaultIntensity: 0.55, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Ubin px", defaultParam: 24, paramMin: 8, paramMax: 64, paramStep: 2 },
  { type: "noise", label: "Noise", description: "Static noise TV monokrom/warna", defaultIntensity: 0.4, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "color_shift", label: "Color Shift", description: "Rotasi spektrum warna dinamis", defaultIntensity: 0.65, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Hue°", defaultParam: 90, paramMin: -180, paramMax: 180, paramStep: 10 },
  // 15 Efek Tambahan (Total 35)
  { type: "sepia", label: "Sepia Vintage", description: "Nuansa foto lama kecokelatan", defaultIntensity: 0.85, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "grayscale", label: "Hitam Putih (B&W)", description: "Monokrom dramatis klasik", defaultIntensity: 1, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "invert", label: "Invert / Negatif", description: "Balik warna seperti film negatif", defaultIntensity: 1, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "warmth", label: "Golden Warmth", description: "Hangatkan nada emas sinematik", defaultIntensity: 0.7, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "duotone", label: "Duotone Neon", description: "Paduan dua warna kontras tinggi", defaultIntensity: 0.7, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Hue°", defaultParam: 210, paramMin: 0, paramMax: 360, paramStep: 10 },
  { type: "halftone", label: "Halftone Komik", description: "Pola titik cetak majalah & komik", defaultIntensity: 0.55, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Jarak px", defaultParam: 14, paramMin: 6, paramMax: 28, paramStep: 2 },
  { type: "scanlines", label: "CRT Scanlines", description: "Garis horizontal layar TV tabung", defaultIntensity: 0.55, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Rapat px", defaultParam: 6, paramMin: 3, paramMax: 16, paramStep: 1 },
  { type: "vhs", label: "VHS Retro Tape", description: "Tracking error, scanline & chroma", defaultIntensity: 0.65, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "mirror_h", label: "Mirror Simetris", description: "Pantulan kiri-kanan simetris", defaultIntensity: 1, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "kaleidoscope_fx", label: "Kaleidoskop 4×", description: "Pantulan cermin 4 kuadran artistik", defaultIntensity: 1, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "thermal", label: "Thermal Camera", description: "Peta panas biru-kuning-merah", defaultIntensity: 0.85, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "night_vision", label: "Night Vision", description: "Kamera malam hijau fosfor & grid", defaultIntensity: 0.8, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "prism", label: "Prism Halo", description: "Pecahan spektrum prisma di tepi", defaultIntensity: 0.6, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "sharpen_edge", label: "Cyber Edge Glow", description: "Sorotan tepi kontras tajam neon", defaultIntensity: 0.55, min: 0, max: 1, step: 0.05, unit: "" },
  { type: "rain_drops", label: "Tetesan Kaca", description: "Efek tetesan air hujan pada lensa", defaultIntensity: 0.6, min: 0, max: 1, step: 0.05, unit: "", paramLabel: "Tetes", defaultParam: 24, paramMin: 8, paramMax: 60, paramStep: 2 },
];

export interface Phase2TransitionDef {
  type: EditorTransitionType;
  label: string;
  description: string;
  defaultDurationSec: number;
  supportsDirection: boolean;
}

export const PHASE2_TRANSITION_LIBRARY: Phase2TransitionDef[] = [
  { type: "none", label: "Cut (Tanpa Transisi)", description: "Potongan langsung", defaultDurationSec: 0, supportsDirection: false },
  { type: "cross_dissolve", label: "Cross Dissolve", description: "Peleburan transparansi halus", defaultDurationSec: 0.8, supportsDirection: false },
  { type: "fade_black", label: "Fade Black", description: "Memudar melalui hitam", defaultDurationSec: 0.7, supportsDirection: false },
  { type: "fade_white", label: "Fade White", description: "Memudar melalui putih", defaultDurationSec: 0.7, supportsDirection: false },
  { type: "zoom", label: "Zoom", description: "Zoom masuk/keluar dinamis", defaultDurationSec: 0.6, supportsDirection: true },
  { type: "slide", label: "Slide", description: "Geser halus dari arah dipilih", defaultDurationSec: 0.6, supportsDirection: true },
  { type: "push", label: "Push", description: "Dorong bingkai kuat dengan skala", defaultDurationSec: 0.6, supportsDirection: true },
  { type: "wipe", label: "Wipe", description: "Sapuan bingkai terarah", defaultDurationSec: 0.6, supportsDirection: true },
  { type: "spin", label: "Spin", description: "Putaran transisi kinetik", defaultDurationSec: 0.7, supportsDirection: true },
  { type: "blur", label: "Blur", description: "Transisi defokus buram halus", defaultDurationSec: 0.7, supportsDirection: false },
  { type: "glitch", label: "Glitch", description: "Transisi slice digital acak", defaultDurationSec: 0.55, supportsDirection: false },
  { type: "flash", label: "Flash", description: "Kilatan cahaya kamera cepat", defaultDurationSec: 0.45, supportsDirection: false },
  { type: "light_leak", label: "Light Leak", description: "Sapuan cahaya hangat film", defaultDurationSec: 0.8, supportsDirection: false },
  { type: "film_burn", label: "Film Burn", description: "Efek pita film terbakar oranye", defaultDurationSec: 0.8, supportsDirection: false },
  { type: "whip_pan", label: "Whip Pan", description: "Geser cepat dengan motion blur", defaultDurationSec: 0.45, supportsDirection: true },
  { type: "mask_transition", label: "Mask Transition", description: "Buka/tutup bingkai lingkaran", defaultDurationSec: 0.75, supportsDirection: true },
  // 20 Transisi Tambahan (Total 35 Transisi Nyata + Cut)
  { type: "zoom_in", label: "Zoom In Punch", description: "Hentakan zoom masuk sinematik", defaultDurationSec: 0.55, supportsDirection: false },
  { type: "zoom_out", label: "Zoom Out Pull", description: "Tarik mundur dari close-up", defaultDurationSec: 0.65, supportsDirection: false },
  { type: "slide_up", label: "Slide Up", description: "Masuk cepat dari bawah ke atas", defaultDurationSec: 0.6, supportsDirection: false },
  { type: "slide_down", label: "Slide Down", description: "Turun halus dari atas ke bawah", defaultDurationSec: 0.6, supportsDirection: false },
  { type: "diagonal_wipe", label: "Diagonal Wipe", description: "Sapuan miring 45° ala siaran", defaultDurationSec: 0.65, supportsDirection: false },
  { type: "clock_wipe", label: "Clock Wipe", description: "Sapuan jarum jam melingkar 360°", defaultDurationSec: 0.75, supportsDirection: false },
  { type: "blinds", label: "Venetian Blinds", description: "Bukaan tirai garis paralel", defaultDurationSec: 0.7, supportsDirection: true },
  { type: "barn_door", label: "Barn Door", description: "Buka dua daun pintu dari tengah", defaultDurationSec: 0.65, supportsDirection: true },
  { type: "split_screen", label: "Split Reveal", description: "Belah bingkai horizontal dramatis", defaultDurationSec: 0.7, supportsDirection: false },
  { type: "diamond_iris", label: "Diamond Iris", description: "Bukaan bentuk berlian tajam", defaultDurationSec: 0.75, supportsDirection: false },
  { type: "heart_iris", label: "Heart Iris", description: "Bukaan romantis bentuk hati", defaultDurationSec: 0.85, supportsDirection: false },
  { type: "star_iris", label: "Star Iris", description: "Bukaan bintang 5 sudut meriah", defaultDurationSec: 0.8, supportsDirection: false },
  { type: "cube_spin", label: "Cube Spin 3D", description: "Putaran perspektif kubus tipis", defaultDurationSec: 0.7, supportsDirection: true },
  { type: "page_flip", label: "Page Flip", description: "Balik halaman seperti majalah", defaultDurationSec: 0.75, supportsDirection: true },
  { type: "iris_blur", label: "Iris Focus Blur", description: "Bukaan lingkaran disertai defokus", defaultDurationSec: 0.75, supportsDirection: false },
  { type: "rgb_glitch", label: "RGB Glitch Snap", description: "Glitch warna RGB dengan kilat cepat", defaultDurationSec: 0.5, supportsDirection: false },
  { type: "strobe", label: "Strobe Beat", description: "Kedip cepat mengikuti irama", defaultDurationSec: 0.5, supportsDirection: false },
  { type: "ripple_fade", label: "Ripple Dissolve", description: "Memudar dengan gelombang getar", defaultDurationSec: 0.75, supportsDirection: false },
  { type: "pixel_dissolve", label: "Pixel Dissolve", description: "Peleburan bergaya blok digital", defaultDurationSec: 0.65, supportsDirection: false },
  { type: "shake_cut", label: "Camera Shake Cut", description: "Guncangan kamera energik", defaultDurationSec: 0.45, supportsDirection: false },
];

export const IMAGE_MASK_SHAPES: Array<{ id: ImageMaskShape; label: string }> = [
  { id: "none", label: "Tanpa Mask" },
  { id: "circle", label: "Lingkaran" },
  { id: "ellipse", label: "Elips" },
  { id: "rounded", label: "Rounded" },
  { id: "diamond", label: "Berlian" },
  { id: "heart", label: "Hati" },
  { id: "star", label: "Bintang" },
  { id: "vignette_oval", label: "Oval Halus" },
];

export const FONT_FAMILY_OPTIONS: Array<{ value: string; label: string }> = [
  // Serif & Editorial (8)
  { value: '"Playfair Display", Georgia, serif', label: "Playfair Display (Serif Klasik)" },
  { value: '"Cinzel", Georgia, serif', label: "Cinzel (Sinematik Serif)" },
  { value: '"Cormorant Garamond", Georgia, serif', label: "Cormorant Garamond (Editorial)" },
  { value: '"Fraunces", Georgia, serif', label: "Fraunces (Vintage Soft Serif)" },
  { value: '"Lora", Georgia, serif', label: "Lora (Puitis Klasik)" },
  { value: '"Merriweather", Georgia, serif', label: "Merriweather (Serif Tegas)" },
  { value: '"Libre Baskerville", Georgia, serif', label: "Libre Baskerville (Buku Klasik)" },
  { value: '"Source Serif 4", Georgia, serif', label: "Source Serif 4 (Jurnal Berita)" },
  // Sans-Serif Modern (18)
  { value: '"Plus Jakarta Sans", ui-sans-serif, sans-serif', label: "Plus Jakarta Sans (Modern)" },
  { value: '"Montserrat", ui-sans-serif, sans-serif', label: "Montserrat (Geometris)" },
  { value: '"Poppins", ui-sans-serif, sans-serif', label: "Poppins (Bersih Pop)" },
  { value: '"Raleway", ui-sans-serif, sans-serif', label: "Raleway (Elegan Tipis)" },
  { value: "Inter, system-ui, sans-serif", label: "Inter (Minimalis Tajam)" },
  { value: '"Space Grotesk", system-ui, sans-serif', label: "Space Grotesk (Futuristik)" },
  { value: '"Syne", ui-sans-serif, sans-serif', label: "Syne (Artistik Modern)" },
  { value: '"Roboto", ui-sans-serif, sans-serif', label: "Roboto (Berita & Netral)" },
  { value: '"Lato", ui-sans-serif, sans-serif', label: "Lato (Bersahabat Jelas)" },
  { value: '"DM Sans", ui-sans-serif, sans-serif', label: "DM Sans (Digital Bersih)" },
  { value: '"IBM Plex Sans", ui-sans-serif, sans-serif', label: "IBM Plex Sans (Korporat/News)" },
  { value: '"Work Sans", ui-sans-serif, sans-serif', label: "Work Sans (Headline Bersih)" },
  { value: '"Rubik", ui-sans-serif, sans-serif', label: "Rubik (Bulat Modern)" },
  { value: '"Nunito", ui-sans-serif, sans-serif', label: "Nunito (Lembut Hangat)" },
  { value: '"Quicksand", ui-sans-serif, sans-serif', label: "Quicksand (Ramah & Ringan)" },
  { value: '"Comfortaa", ui-sans-serif, sans-serif', label: "Comfortaa (Santai Bulat)" },
  { value: '"Josefin Sans", ui-sans-serif, sans-serif', label: "Josefin Sans (Vintage Elegan)" },
  { value: '"Kanit", ui-sans-serif, sans-serif', label: "Kanit (Sport & Tekno)" },
  // Script & Handwritten (12)
  { value: '"Caveat", cursive', label: "Caveat (Handwritten)" },
  { value: '"Dancing Script", cursive', label: "Dancing Script (Kaligrafi)" },
  { value: '"Satisfy", cursive', label: "Satisfy (Tanda Tangan)" },
  { value: '"Great Vibes", cursive', label: "Great Vibes (Klasik Mewah)" },
  { value: '"Pacifico", cursive', label: "Pacifico (Retro Santai)" },
  { value: '"Permanent Marker", cursive', label: "Permanent Marker (Street)" },
  { value: '"Alex Brush", cursive', label: "Alex Brush (Kuas Romantis)" },
  { value: '"Sacramento", cursive', label: "Sacramento (Monoline Tipis)" },
  { value: '"Yellowtail", cursive', label: "Yellowtail (Retro Brush)" },
  { value: '"Lobster", cursive', label: "Lobster (Script Tebal)" },
  { value: '"Indie Flower", cursive', label: "Indie Flower (Buku Harian)" },
  { value: '"Shadows Into Light", cursive', label: "Shadows Into Light (Catatan)" },
  // Display, News & Condensed (10)
  { value: '"Oswald", sans-serif', label: "Oswald (Bold Display)" },
  { value: '"Bebas Neue", Impact, sans-serif', label: "Bebas Neue (Poster Tinggi)" },
  { value: '"Abril Fatface", Georgia, serif', label: "Abril Fatface (Dramatis)" },
  { value: '"Bungee", sans-serif', label: "Bungee (Blok Tebal)" },
  { value: '"Righteous", sans-serif', label: "Righteous (Retro Neon)" },
  { value: '"Anton", Impact, sans-serif', label: "Anton (Breaking News/Impact)" },
  { value: '"Archivo Black", sans-serif', label: "Archivo Black (Judul Ekstra Tebal)" },
  { value: '"Barlow Condensed", sans-serif', label: "Barlow Condensed (Ticker Berita)" },
  { value: '"Teko", sans-serif', label: "Teko (Tinggi Sport/Esports)" },
  { value: '"Orbitron", sans-serif', label: "Orbitron (Sci-Fi Futuristik)" },
  // Monospace (2)
  { value: '"JetBrains Mono", monospace', label: "JetBrains Mono (Digital)" },
  { value: '"Fira Code", monospace', label: "Fira Code (Terminal/Tech)" },
];

export const TEXT_ANIMATION_PRESETS: Array<{ id: TextAnimationPreset; label: string }> = [
  { id: "none", label: "Tanpa Animasi" },
  { id: "fade_up", label: "Fade Up" },
  { id: "typewriter", label: "Typewriter" },
  { id: "pop_in", label: "Pop In" },
  { id: "slide_in_left", label: "Slide In Left" },
  { id: "slide_in_right", label: "Slide In Right" },
  { id: "bounce", label: "Bounce" },
  { id: "glow_pulse", label: "Glow Pulse" },
  { id: "zoom_blur", label: "Zoom Blur" },
  { id: "blur_in", label: "Blur In" },
];

export interface TextTemplatePreset {
  id: string;
  category: TextTemplateCategory;
  name: string;
  previewText: string;
  durationSec: number;
  positionYNorm: number; // fraction of canvas height offset from center
  style: Partial<ClipTextStyle>;
}

export const TEXT_TEMPLATES: TextTemplatePreset[] = [
  {
    id: "tpl_title_cinematic",
    category: "title",
    name: "Judul Sinematik",
    previewText: "JUDUL UTAMA",
    durationSec: 4,
    positionYNorm: 0,
    style: {
      fontFamily: "Georgia, serif",
      fontSize: 96,
      fontWeight: "800",
      color: "#ffffff",
      gradientEnabled: true,
      gradientColorA: "#fef08a",
      gradientColorB: "#f59e0b",
      gradientAngle: 90,
      letterSpacing: 6,
      backgroundOpacity: 0,
      shadow: true,
      animationPreset: "fade_up",
      animationDurationSec: 0.9,
    },
  },
  {
    id: "tpl_title_neon",
    category: "title",
    name: "Judul Neon Modern",
    previewText: "NEW RELEASE",
    durationSec: 4,
    positionYNorm: 0,
    style: {
      fontFamily: "'Space Grotesk', system-ui, sans-serif",
      fontSize: 88,
      fontWeight: "800",
      gradientEnabled: true,
      gradientColorA: "#38bdf8",
      gradientColorB: "#c084fc",
      gradientAngle: 45,
      letterSpacing: 4,
      backgroundOpacity: 0.2,
      backgroundColor: "#09090b",
      strokeColor: "#38bdf8",
      strokeWidth: 2,
      animationPreset: "pop_in",
      animationDurationSec: 0.7,
    },
  },
  {
    id: "tpl_subtitle_clean",
    category: "subtitle",
    name: "Subtitle Bersih",
    previewText: "Baris subtitle mudah dibaca",
    durationSec: 4,
    positionYNorm: 0.34,
    style: {
      fontFamily: "Inter, system-ui, sans-serif",
      fontSize: 44,
      fontWeight: "600",
      color: "#ffffff",
      gradientEnabled: false,
      backgroundColor: "#000000",
      backgroundOpacity: 0.65,
      letterSpacing: 0,
      shadow: true,
      animationPreset: "none",
    },
  },
  {
    id: "tpl_lower_third",
    category: "lower_third",
    name: "Lower Third Nama",
    previewText: "NAMA ARTIS\nProduser & Vokalis",
    durationSec: 5,
    positionYNorm: 0.3,
    style: {
      fontFamily: "Inter, system-ui, sans-serif",
      fontSize: 40,
      fontWeight: "700",
      color: "#f8fafc",
      align: "left",
      backgroundColor: "#0ea5e9",
      backgroundOpacity: 0.85,
      shadow: true,
      animationPreset: "slide_in_left",
      animationDurationSec: 0.65,
    },
  },
  {
    id: "tpl_credits_scroll",
    category: "credits",
    name: "Credits Penutup",
    previewText: "TERIMA KASIH\nMusik oleh TY Music Studio\nEdit & Warna: Studio Team",
    durationSec: 6,
    positionYNorm: 0,
    style: {
      fontFamily: "Georgia, serif",
      fontSize: 42,
      fontWeight: "400",
      color: "#e4e4e7",
      lineHeight: 1.5,
      letterSpacing: 2,
      backgroundOpacity: 0,
      shadow: true,
      animationPreset: "fade_up",
      animationDurationSec: 1.1,
    },
  },
  {
    id: "tpl_lyrics_karaoke",
    category: "lyrics",
    name: "Lirik Karaoke",
    previewText: "Biarkan musik bercerita malam ini",
    durationSec: 5,
    positionYNorm: 0.28,
    style: {
      fontFamily: "Inter, system-ui, sans-serif",
      fontSize: 54,
      fontWeight: "700",
      color: "#ffffff",
      backgroundColor: "#09090b",
      backgroundOpacity: 0.45,
      shadow: true,
      karaokeEnabled: true,
      karaokeHighlightColor: "#09090b",
      karaokeHighlightBg: "#fbbf24",
      karaokeOffsetSec: 0,
      animationPreset: "none",
    },
  },
];

/**
 * Generates evenly distributed word-by-word karaoke timings for manual editing.
 */
export function buildAutoKaraokeWords(
  text: string,
  clipDurationSec: number,
): KaraokeWordTiming[] {
  const words = text
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);
  if (words.length === 0) return [];
  const total = Math.max(0.5, clipDurationSec);
  const slice = total / words.length;
  return words.map((word, idx) => ({
    word,
    startSec: Number((idx * slice).toFixed(2)),
    endSec: Number(((idx + 1) * slice).toFixed(2)),
  }));
}

/**
 * Returns the active word index at `localTimeSec`, respecting `offsetSec`.
 */
export function resolveActiveKaraokeWordIndex(
  words: KaraokeWordTiming[],
  localTimeSec: number,
  offsetSec = 0,
): number {
  const t = localTimeSec - offsetSec;
  for (let i = 0; i < words.length; i++) {
    if (t >= words[i].startSec && t < words[i].endSec) return i;
  }
  return -1;
}

export interface TextAnimationState {
  alphaMul: number;
  offsetX: number;
  offsetY: number;
  scaleMul: number;
  blurPx: number;
  visibleCharsRatio: number;
  glowStrength: number;
}

export function evaluateTextAnimation(
  preset: TextAnimationPreset | undefined,
  localTimeSec: number,
  animDurationSec = 0.7,
): TextAnimationState {
  const base: TextAnimationState = {
    alphaMul: 1,
    offsetX: 0,
    offsetY: 0,
    scaleMul: 1,
    blurPx: 0,
    visibleCharsRatio: 1,
    glowStrength: 0,
  };
  if (!preset || preset === "none") return base;
  const dur = Math.max(0.15, animDurationSec);
  const p = Math.max(0, Math.min(1, localTimeSec / dur));
  const easeOut = 1 - Math.pow(1 - p, 3);

  switch (preset) {
    case "fade_up":
      return { ...base, alphaMul: easeOut, offsetY: (1 - easeOut) * 60 };
    case "typewriter":
      return { ...base, visibleCharsRatio: p };
    case "pop_in": {
      const overshoot = p < 0.7 ? (p / 0.7) * 1.15 : 1.15 - ((p - 0.7) / 0.3) * 0.15;
      return { ...base, alphaMul: Math.min(1, p * 2.5), scaleMul: overshoot };
    }
    case "slide_in_left":
      return { ...base, alphaMul: easeOut, offsetX: -(1 - easeOut) * 260 };
    case "slide_in_right":
      return { ...base, alphaMul: easeOut, offsetX: (1 - easeOut) * 260 };
    case "bounce": {
      const b = Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p);
      return { ...base, alphaMul: Math.min(1, p * 3), offsetY: -b * 64 };
    }
    case "glow_pulse":
      return {
        ...base,
        glowStrength: 0.5 + 0.5 * Math.sin(localTimeSec * 4),
      };
    case "zoom_blur":
      return {
        ...base,
        alphaMul: easeOut,
        scaleMul: 1.55 - 0.55 * easeOut,
        blurPx: (1 - easeOut) * 16,
      };
    case "blur_in":
      return { ...base, alphaMul: easeOut, blurPx: (1 - easeOut) * 18 };
    default:
      return base;
  }
}
