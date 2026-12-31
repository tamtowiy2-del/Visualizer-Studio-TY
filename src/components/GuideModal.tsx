import { useState } from "react";
import {
  AudioLines,
  BookOpen,
  Cloud,
  Download,
  FolderOpen,
  Image as ImageIcon,
  Keyboard,
  Package,
  RotateCcw,
  Scissors,
  Search,
  Share2,
  Sliders,
  Smartphone,
  Sparkles,
  Subtitles,
  Type,
  Volume2,
  Waves,
  X,
} from "lucide-react";

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export interface GuideSection {
  id: string;
  title: string;
  icon: typeof BookOpen;
  summary: string;
  steps: string[];
  tip?: string;
}

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: "dashboard",
    title: "Dashboard & Navigasi Workspace",
    icon: BookOpen,
    summary: "Pusat kontrol TY MUSIC STUDIO untuk berpindah antar workspace, proyek, media, dan pengaturan.",
    steps: [
      "Gunakan Dashboard utama untuk mengakses empat workspace: Music Visualizer, Emotional Content Creator, AI Content Generator, dan Content Package Manager.",
      "Menu samping menyediakan akses cepat ke My Projects (proyek lokal & Cloud Firebase), Media Library (aset proyek aktif), Settings (tema, akun cloud, suara opening), dan Help.",
      "Di dalam Music Visualizer, klik tombol Dashboard di pojok kiri atas untuk kembali ke pusat navigasi kapan saja tanpa menghentikan lagu atau menghapus progres edit.",
    ],
    tip: "Semua proyek lama dari versi sebelumnya tetap tersimpan aman dan dapat dibuka langsung dari menu My Projects.",
  },
  {
    id: "mulai",
    title: "Mulai Cepat",
    icon: Sparkles,
    summary: "Alur lengkap dari impor lagu hingga video siap diunggah ke media sosial.",
    steps: [
      "Klik tombol Audio di bilah atas untuk mengimpor lagu (MP3, WAV, M4A, OGG).",
      "Klik tombol Lirik (opsional) untuk mengimpor file .LRC / .TXT, atau gunakan Transkripsi Otomatis AI di tab Lirik.",
      "Pilih salah satu dari 19 Quick Presets di tab Visual untuk langsung mendapatkan komposisi sinematik.",
      "Tentukan rasio video di bilah atas: 16:9 (YouTube Landscape), 9:16 (TikTok / Reels / Shorts), atau 1:1 (Feed Instagram / Facebook).",
      "Gunakan Audio Trimming atau Auto Highlight di bawah pratinjau jika hanya ingin mengekspor bagian terbaik (mis. reff/drop 15, 30, atau 60 detik).",
      "Klik Export di bilah atas untuk memilih resolusi, FPS, mode render (Cepat atau Real-Time), atau Batch Export multi-rasio.",
    ],
    tip: "Tekan Space kapan saja untuk memutar/menjeda lagu sambil melihat perubahan visual secara langsung di kanvas.",
  },
  {
    id: "visual",
    title: "Tab Visual (19 Presets, 20 Mode & 20 Partikel)",
    icon: AudioLines,
    summary: "Atur gaya siap pakai, 20 bentuk spektrum reaktif audio, 20 partikel animasi, dan palet warna.",
    steps: [
      "Quick Presets (19 gaya): Melancholic Slow Rock, Jedag Jedug Viral, Neon Club, EDM Festival Kick, Classic Vinyl, Lo-Fi Night Rain, Cyberpunk Neon, Dark Trap Bass, Acoustic Cafe Warm, Synthwave Retro 80s, Chillhop Sunset, Epic Orchestral Gold, Midnight Jazz Club, Phonk Drift Red, Aurora Ballad Scroll, Mandala Zen Gold, Bioluminescent DNA, Cinema Noir Klasik, dan Minimalist Studio.",
      "Mode Visualizer (20 mode): Jedag Jedug (Beat Drop), Radial + Ambient Dust, Radial Spectrum, Linear Audio Bars, Mirror Horizon, Dual Soundwave, Silk Ribbon, Orbit Rings, LED Equalizer, Pulse Sphere 3D, Prism Tunnel, Kaleidoscope Mandala, DNA Helix Wave, Particle Burst, Glowing Ring / Vinyl, Circular VU Bars, Neon Mountain Scape, Aurora Curtain, Heartbeat Radar, dan Geometric Lattice.",
      "Partikel Animasi (20 jenis + Tanpa Partikel): Ambient Dust, Rising Embers, Snowfall, Starfield, Firefly Bokeh, Cinematic Rain, Radial Burst, Aurora Orbs, Falling Petals, Neon Bubbles, Stage Confetti, Electric Sparks, Musical Notes, Digital Rain, Nebula Dust, Floating Hearts, Autumn Leaves, Drifting Feathers, Holo Triangles, dan Diamond Glitter.",
      "Tata Letak Responsif Otomatis (16:9, 9:16, 1:1): Setiap rasio menyesuaikan ukuran spektrum, posisi judul lagu/artis, lirik, watermark, dan badge sosial media secara otomatis agar tidak saling menimpa.",
      "Warna Partikel Ikuti Tema: Jika diaktifkan, warna partikel otomatis mengikuti warna aksen studio pilihan Anda.",
      "Skema Warna & Detail Spektrum: Pilih Solid, Gradien 2-Warna, Gradien 3-Warna, atau Rainbow. Atur Outer Glow / Bloom, Ketebalan Garis/Batang, Radius Lingkaran, serta Mode Cermin.",
    ],
  },
  {
    id: "background",
    title: "Tab Background (Foto, Gradien & Video)",
    icon: ImageIcon,
    summary: "Kelola latar belakang agar spektrum, logo, dan lirik selalu kontras dan sinematik.",
    steps: [
      "10 Foto Sinematik HD bawaan: Danau Senja, Studio Bokeh, Panggung Sorot, Hujan Malam, Nebula Kosmik, Hutan Kabut, Laut Rembulan, Kota Neon Hujan, Gurun Senja, dan Konser Arena.",
      "11 Gradien Atmosferik studio: Senja Malam, Aurora Gelap, Obsidian Minimal, Bara Amber Gelap, Merah Beludru, Zamrud Misteri, Indigo Royal, Senja Rose Gold, Neon Cyber Violet, Kabut Arktik, dan Film Sepia Klasik.",
      "Upload Kustom: Anda dapat mengunggah gambar (JPG/PNG/WebP) atau video loop (MP4/WebM) dari perangkat sendiri. Gunakan tombol Hapus Media untuk kembali ke preset.",
      "Pencahayaan & Optik: Atur Kecerahan (%), Blur Latar (px), Vignette tepi gelap, dan Film Grain tekstur analog.",
      "Gerakan Halus (Ken Burns): Memberikan efek zoom & geser lambat sinematik agar latar statis terasa hidup.",
    ],
    tip: "Untuk video lirik yang mudah dibaca, gunakan Kecerahan 50–70% dan Blur 3–6 px.",
  },
  {
    id: "text",
    title: "Tab Teks, Logo & Preset Branding",
    icon: Type,
    summary: "Identitas visual TY MUSIC STUDIO, tipografi 25 font, badge media sosial, dan branding tersimpan.",
    steps: [
      "Metadata Lagu: Edit Judul Lagu, Nama Artis (default TY MUSIC STUDIO), dan Watermark. Sesuaikan Posisi Vertikal Teks, Ukuran, Warna, Letter Spacing, serta tampil/sembunyi.",
      "25 Pilihan Font: Meliputi kategori Serif (Playfair, Cinzel, Cormorant, Fraunces, Lora, Merriweather), Sans-Serif (Plus Jakarta, Montserrat, Poppins, Raleway, Inter, Space Grotesk, Syne), Script/Kaligrafi (Caveat, Dancing Script, Satisfy, Great Vibes, Pacifico, Permanent Marker), Display (Oswald, Bebas Neue, Abril, Bungee, Righteous), dan Mono (JetBrains Mono).",
      "Logo & Emblem Tengah: Menggunakan logo monogram TY metalik sebagai default. Anda bisa mengunggah logo kustom, memilih posisi (Tengah, Kiri Atas, Kanan Atas, Kanan Bawah), bentuk (Lingkaran, Persegi, Asli), ukuran, dan warna pendaran (Glow).",
      "Tampilkan Emblem Tengah: Pastikan aktif agar logo/monogram tetap tampil di semua 20 mode visualizer.",
      "Badge Media Sosial: Isi username Instagram, TikTok, Facebook, dan YouTube agar ikon akun tampil otomatis di pojok kiri atas video. Pilih tata letak Susun (Vertikal) atau Baris (Horizontal) serta ukurannya.",
      "Preset Branding (Tersimpan): Simpan kombinasi identitas merek Anda (nama artis, logo, watermark, font, warna, badge sosmed) terpisah dari Quick Presets agar mudah dipakai ulang di banyak proyek lagu.",
    ],
  },
  {
    id: "lyrics",
    title: "Tab Lirik & Karaoke (20 Animasi)",
    icon: Subtitles,
    summary: "Sinkronisasi lirik presisi per baris maupun per kata dengan tampilan scroll dari bawah ke atas.",
    steps: [
      "AI Auto-Sync: Unggah lagu lalu jalankan Transkripsi Otomatis (deteksi teks + waktu) atau Guided Sync (sinkronkan lirik teks yang sudah Anda tempelkan). Opsi Enhanced LRC menambahkan timestamp per kata.",
      "Impor & Edit Manual: Gunakan tampilan Per Baris untuk mengedit teks, geser waktu per baris (-/+ detik), Tap-to-Sync mengikuti lagu yang sedang diputar, lompat langsung ke baris, atau geser semua timestamp sekaligus (-1.0s / +1.0s).",
      "Kode .LRC & Unduh: Beralih ke tampilan Kode .LRC untuk mengedit mentah atau klik Unduh .LRC untuk menyimpan file lirik hasil sinkronisasi.",
      "20 Animasi Transisi Lirik: Karaoke, Scroll Naik (teleprompter bawah ke atas), Kredit Film (guliran kontinu multi-baris bawah ke atas), Soft Glow, Fade In, Slide Up, Slide Down, Slide Kiri, Slide Kanan, Typewriter, Blur Reveal, Scale Pulse, Zoom In-Out, Wave Bounce, Elastic Drop, 3D Flip, Neon Flicker, RGB Glitch, Center Split, dan Sorot Cahaya.",
      "Reaktif Per Kata: Aktifkan untuk menyorot/memunculkan/memantulkan kata mengikuti energi vokal penyanyi dengan pengaturan Sensitivitas Vokal dan Ambang Gate.",
      "Sembunyikan Sebelum Vokal: Jika aktif, lirik tetap tersembunyi selama intro/jeda musik dan baru muncul saat timestamp suara penyanyi dimulai.",
      "Latar & Ukuran Lirik: Pilih tema latar belakang lirik (Gelap atau Terang), atur opasitas pelat belakang, ukuran huruf (18–75 px), cetak miring, serta posisi (Bawah, Tengah, Atas).",
    ],
    tip: "Gunakan animasi Scroll Naik atau Kredit Film untuk video lirik balada/akustik agar penonton bisa membaca baris sebelumnya dan berikutnya dengan nyaman.",
  },
  {
    id: "mixer",
    title: "Tab Mixer, 10-Band EQ, 15 Reverb & Metronom",
    icon: Sliders,
    summary: "Pengolah audio studio real-time dengan 15 karakter ruang stereo dan metronom presisi.",
    steps: [
      "Channel Strip & Master: Atur Volume Master, Mute, Pre-Gain (-12 s/d +12 dB), Pan (Kiri–Kanan), Stereo Width (Mono hingga Stereo Penuh), dan pantau peak meter L/R.",
      "Bypass FX: Satu klik untuk mematikan seluruh efek audio sementara agar mudah membandingkan hasil sebelum dan sesudah proses.",
      "Compressor Dinamika: Atur Threshold, Ratio, Attack, dan Release untuk meratakan dinamika vokal atau hentakan bass.",
      "Stereo Reverb / Ruang (15 karakter): Vocal Booth, Kamar Kecil, Studio, Garasi Live, Acoustic Lounge, Chamber, Vintage Spring, Plate, Club / Bar, Terowongan, Concert Hall, Stadion / Arena, Gereja Batu, Cathedral, dan Shimmer Space. Masing-masing memiliki decay, damping, pre-delay, dan sebaran stereo berbeda.",
      "Echo / Delay: Atur Delay Time (40–1000 ms), Feedback, dan Wet Mix untuk gema berirama.",
      "10-Band Graphic Equalizer & Filter: Tersedia 10 preset EQ (Flat, Bass Boost, Fokus Vokal, Akustik, Warm Studio, Rock, Pop, Elektronik, Late Night, Live Stage), 10 slider frekuensi (31 Hz–16 kHz) dengan kurva SVG langsung, serta filter Low-Cut & High-Cut.",
      "Metronom Studio: Atur BPM (40–240), Tap Tempo, Time Signature (2/4 s/d 12/8), Subdivision (1/4, 1/8, 1/8T, 1/16), 5 pilihan suara klik, pola aksen per ketukan, Sinkronisasi Play, dan Count-In.",
    ],
  },
  {
    id: "beat",
    title: "Tab Reaksi — Gerak Drum Bass & Bit Musik",
    icon: Waves,
    summary: "15 gerakan background dan 15 gerakan logo yang terkunci presisi pada hentakan kick & snare.",
    steps: [
      "Monitor Frekuensi: Menampilkan level Bass, Vokal (Mid), dan Treble secara real-time saat lagu diputar.",
      "Deteksi Beat Adaptif: Menggunakan jalur analisis terpisah sebelum kontrol volume agar logo & background tetap bergerak lincah walau volume speaker kecil atau smoothing tinggi.",
      "15 Gerakan Background: Diam, Zoom Pulse, Getar Kick, Ayun Beat, Kilat Bass, Zoom Masuk, Zoom Keluar, Goyang Kiri-Kanan, Miring Beat, Gempa Bass, Strobo Halus, Ombak Melayang, Hentak Naik, Napas Sinema, dan Dinamis. Semua gerakan ber-overscan otomatis sehingga tepi layar tidak pernah menampilkan bingkai hitam.",
      "15 Gerakan Logo / Emblem: Diam, Pulse, Lompat, Getar, Ayun, Putar Kick, Detak Jantung, Zoom Tajam, Goyang Kenyal, Melayang Beat, Bandul Irama, Miring Pop, Orbit Kecil, Hentak Bawah, dan Dinamis.",
      "Pendaran Tepi Kanvas: Menambahkan kilau warna primer di tepi layar yang berdenyut bersama bass.",
      "Web Audio Analyser: Atur FFT Size (256 untuk Jedag Jedug responsif; 512–1024 untuk balada halus), Smoothing, Sensitivitas Bass, dan Sensitivitas Treble.",
    ],
  },
  {
    id: "trim",
    title: "Audio Trimming & Auto Highlight",
    icon: Scissors,
    summary: "Potong durasi lagu secara non-destruktif atau temukan bagian reff terbaik secara otomatis.",
    steps: [
      "Audio Trimming: Aktifkan toggle Potong Audio di bawah kanvas pratinjau untuk menentukan Titik Mulai, Titik Akhir, Fade In, dan Fade Out (0–5 detik).",
      "Non-Destruktif & Sinkron Lirik: File audio asli tidak diubah. Saat memutar maupun mengekspor klip hasil potongan, timestamp lirik .LRC tetap akurat terhadap waktu asli lagu.",
      "Pratinjau Klip: Tekan Putar Klip untuk mendengarkan tepat dari titik awal sampai titik akhir potongan beserta transisi fade.",
      "Auto Highlight: Pilih durasi target (15, 30, atau 60 detik) lalu jalankan Analisis Otomatis untuk mendapatkan rekomendasi bagian puncak/reff/drop berdasarkan energi audio.",
      "Terapkan Highlight: Klik Pratinjau untuk mendengarkan kandidat, atau Terapkan untuk langsung mengisi rentang Audio Trimming.",
    ],
  },
  {
    id: "export",
    title: "Export Video & Batch Export Multi-Rasio",
    icon: Download,
    summary: "Ekspor cepat WebCodecs akselerasi hardware, mode Real-Time, batal aman, dan antrean multi-rasio.",
    steps: [
      "Resolusi & Frame Rate: Pilih 720p, 1080p, 2K, atau 4K pada 30 fps atau 60 fps.",
      "Mode Cepat (Latar Belakang): Menggunakan WebCodecs akselerasi hardware (prefer-hardware), OffscreenCanvas, pre-encoding audio 4096-frame, dan antrean pipelined agar render lebih cepat dari durasi lagu meski tab diminimize.",
      "Mode Real-Time: Alternatif perekaman langsung menggunakan MediaRecorder apabila browser/perangkat tidak mendukung akselerasi WebCodecs.",
      "Tombol Batal & Minimize: Saat render berlangsung, Anda dapat menekan tombol Batal kapan saja untuk menghentikan proses tanpa menyimpan file parsial, atau Minimize untuk tetap memantau progres dari bilah atas.",
      "Batch Export: Centang beberapa rasio sekaligus (16:9, 9:16, 1:1) untuk merender dan mengunduh seluruh format video secara berurutan otomatis.",
      "Pintasan Upload Medsos: Di dialog selesai ekspor, tersedia tombol pintas menuju halaman upload YouTube, TikTok, Facebook, dan Instagram.",
    ],
    tip: "Gunakan rasio 9:16 untuk TikTok/Reels/Shorts, 16:9 untuk YouTube, dan 1:1 untuk Feed Instagram atau Facebook.",
  },
  {
    id: "content_package",
    title: "Content Package Export (.ZIP) & Cover Art Otomatis",
    icon: Package,
    summary: "Kemas video multi-rasio, audio asli, cover art tipografi otomatis, lirik, dan materi promosi dalam satu file ZIP.",
    steps: [
      "Klik tombol Paket ZIP di bilah atas untuk membuka Content Package Export.",
      "Pilih Resolusi (720p, 1080p, 2K, 4K) dan Frame Rate (30 / 60 FPS) langsung di bagian 01_VIDEO, serta periksa keterangan Durasi Video (otomatis menampilkan rentang klip jika Audio Trimming aktif).",
      "Video yang sudah dirender sesuai versi & resolusi aktif langsung digunakan ulang tanpa render ulang. Format yang belum tersedia memiliki tombol Render / Render Ulang langsung di dalam dialog.",
      "03_COVER_ART (Desain Editorial Otomatis): Menghasilkan Cover_Art.jpg (1400×1400), YouTube_Thumbnail.jpg (1280×720), dan Social_Media_Cover.jpg (1080×1920) dengan komposisi tipografi Judul di tengah, Logo TY Music Studio di kanan atas, dan akun media sosial melintang dari kiri ke kanan di bagian bawah (bukan screenshot visualizer).",
      "02_AUDIO menyimpan file audio asli tanpa kompresi ulang; 04_LYRICS menyediakan Lyrics.txt & Lyrics.srt; 05_PROMOTION berisi deskripsi YouTube, caption Instagram/Facebook/TikTok, dan hashtag siap pakai.",
      "Klik Select All untuk memilih semua komponen, pantau estimasi ukuran ZIP, lalu tekan EXPORT CONTENT PACKAGE dan Download ZIP.",
    ],
  },
  {
    id: "opening_fullscreen",
    title: "Musik Opening Permanen & Layar Penuh Wajib",
    icon: Volume2,
    summary: "Kontrol permanen suara opening di pojok kanan atas serta mode layar penuh lintas browser.",
    steps: [
      "Tombol Musik Opening di Pojok Kanan Atas: Klik ikon speaker di ujung kanan bilah atas untuk Menghidupkan (ON) atau Mematikan (OFF) suara opening secara permanen. Status ini tersimpan otomatis meski halaman dimuat ulang atau aplikasi ditutup.",
      "Saat Musik Opening disetel OFF, animasi intro tetap tampil mulus tanpa suara. Saat disetel ON, jingle gitar pembuka (atau audio kustom Anda) aktif otomatis saat browser mengizinkan.",
      "Mode Layar Penuh Wajib (Fullscreen): Aplikasi otomatis mengaktifkan fullscreen saat dibuka dan hanya dapat diakses dalam mode layar penuh di semua halaman. Jika browser memblokir aktivasi otomatis, sentuh layar, klik tombol Aktifkan Layar Penuh, atau tekan F11 / F.",
    ],
  },
  {
    id: "cloud_sync",
    title: "Sinkronisasi Cloud Firestore ↔ Netlify",
    icon: Cloud,
    summary: "Simpan dan sinkronkan proyek serta Preset Branding secara otomatis antar perangkat dan deployment.",
    steps: [
      "Setiap perubahan proyek, lirik, preset branding, dan pengaturan studio disinkronkan secara otomatis ke Firebase Firestore.",
      "Data tersinkronisasi dua arah antara AI Studio dan Netlify tanpa perlu ekspor/impor manual setiap kali berpindah perangkat.",
      "Gunakan menu Proyek di bilah atas untuk melihat status sinkronisasi cloud, membuka proyek tersimpan, atau menyimpan proyek baru dengan nama khusus.",
    ],
  },
  {
    id: "simpan",
    title: "Save Project & Pengelolaan File Audio",
    icon: FolderOpen,
    summary: "Simpan proyek ke perangkat atau file .JSON dengan opsi menyertakan file audio tanpa duplikasi.",
    steps: [
      "Simpan Otomatis Lokal: Seluruh konfigurasi, lirik, dan media disimpan otomatis di IndexedDB perangkat Anda.",
      "Opsi 'Sertakan File Audio dalam Proyek': Di dialog Proyek, aktifkan opsi ini jika Anda ingin file audio ikut tersimpan bersama proyek (terdapat informasi ukuran file & kapasitas penyimpanan browser sebelum menyimpan).",
      "Tanpa Duplikasi (Deduplikasi Otomatis): Beberapa proyek yang memakai lagu yang sama akan berbagi satu salinan audio di penyimpanan lokal agar hemat memori. Saat proyek dihapus, audio hanya dihapus jika tidak lagi dipakai proyek lain.",
      "Batas Ekspor File .JSON: Penyertaan audio langsung ke dalam file .JSON dibatasi hingga 25 MB agar file tetap ringan dan aman dibuka. Untuk audio lebih besar, gunakan penyimpanan proyek lokal di browser atau simpan tanpa embed audio.",
      "Banner Audio Tidak Ditemukan: Saat membuka proyek lama (.JSON) atau proyek tanpa audio tersimpan, banner peringatan muncul lengkap dengan tombol 'Pilih Ulang File Audio'. Lirik, timestamp, dan pengaturan trim tetap utuh setelah Anda memilih ulang file lagu.",
    ],
  },
  {
    id: "tema_reset",
    title: "Tema, Reset Per Menu & Install Aplikasi (PWA)",
    icon: RotateCcw,
    summary: "Sesuaikan tema gelap/terang, reset satu menu saja tanpa menghapus menu lain, dan instal ke perangkat.",
    steps: [
      "Tema Terang / Gelap & 14 Warna Aksen: Klik tombol Tema di bilah atas. Antarmuka sekaligus nuansa warna video dan kontras teks otomatis menyesuaikan.",
      "Reset Pengaturan Per Menu: Tombol di bagian bawah panel kanan hanya mengembalikan pengaturan tab yang sedang dibuka (mis. 'Reset Pengaturan Visual' tidak akan mengubah Teks, Lirik, Mixer, Background, maupun Trim Audio).",
      "Teks Lirik Aman Saat Reset: Mereset tab Lirik hanya mengembalikan gaya tampilan (animasi, ukuran, warna, posisi) tanpa menghapus lirik .LRC yang sudah dimuat.",
      "Install Aplikasi (PWA): Klik tombol Install di bilah atas (atau menu browser → Install App / Tambahkan ke Layar Utama) untuk menjalankan TY MUSIC STUDIO layaknya aplikasi desktop/mobile.",
    ],
  },
  {
    id: "shortcut",
    title: "Shortcut Keyboard (PC / Laptop)",
    icon: Keyboard,
    summary: "Operasikan studio lebih cepat dengan pintasan papan ketik.",
    steps: [
      "Spasi (Space): Putar / Jeda audio.",
      "Panah Kiri / Kanan: Mundur / Maju 5 detik.",
      "M: Bisukan / Aktifkan suara (Mute / Unmute).",
      "F: Mengaktifkan mode layar penuh wajib (Fullscreen).",
      "Esc: Tutup dialog aktif (Panduan, Proyek, Tema, Ekspor).",
    ],
  },
];

export function GuideModal({ isOpen, onClose }: GuideModalProps) {
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string>(GUIDE_SECTIONS[0].id);

  if (!isOpen) return null;

  const q = query.trim().toLowerCase();
  const filtered = q
    ? GUIDE_SECTIONS.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.summary.toLowerCase().includes(q) ||
          (s.tip?.toLowerCase().includes(q) ?? false) ||
          s.steps.some((st) => st.toLowerCase().includes(q))
      )
    : GUIDE_SECTIONS;

  const activeSection =
    filtered.find((s) => s.id === activeId) ?? filtered[0] ?? GUIDE_SECTIONS[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Panduan Penggunaan dan Fungsi"
      data-testid="guide-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111115] text-zinc-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <BookOpen className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-semibold leading-tight text-white">
                Panduan Lengkap TY MUSIC STUDIO
              </h2>
              <p className="text-[11px] text-zinc-400">
                Penjelasan rinci per bagian fitur — {GUIDE_SECTIONS.length} bab panduan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search */}
        <div className="shrink-0 border-b border-white/10 px-4 py-2.5 sm:px-6">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari panduan (mis: paket zip, cover art, musik opening, fullscreen, scroll lirik, reverb, trim, reset)..."
              className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-2 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/50 focus:outline-none"
            />
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          {/* Category list */}
          <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 p-2 sm:w-72 sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r sm:p-3">
            {filtered.map((section) => {
              const Icon = section.icon;
              const isActive = activeSection.id === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => setActiveId(section.id)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                    isActive
                      ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
                      : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{section.title}</span>
                </button>
              );
            })}
          </nav>

          {/* Content pane */}
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            {filtered.length === 0 ? (
              <p className="py-10 text-center text-xs text-zinc-500">
                Tidak ada panduan yang cocok dengan &ldquo;{query}&rdquo;.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                    <activeSection.icon className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-white">
                      {activeSection.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-zinc-400">
                      {activeSection.summary}
                    </p>
                  </div>
                </div>

                <ol className="space-y-2.5 pt-2">
                  {activeSection.steps.map((step, idx) => (
                    <li
                      key={idx}
                      className="flex gap-3 rounded-xl border border-white/5 bg-white/[0.025] p-3 text-xs leading-relaxed text-zinc-200"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-[10px] font-bold text-amber-300">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>

                {activeSection.tip && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-200">
                    {activeSection.id === "export" ? (
                      <Share2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    ) : (
                      <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    )}
                    <span>
                      <strong>Tips:</strong> {activeSection.tip}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-white/10 px-4 py-2.5 sm:px-6">
          <span className="text-[11px] text-zinc-500">
            {filtered.length} dari {GUIDE_SECTIONS.length} bab panduan ditampilkan
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}
