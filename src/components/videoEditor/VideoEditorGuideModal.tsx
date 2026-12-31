import React, { useMemo, useState } from "react";
import {
  BookOpen,
  Clapperboard,
  Film,
  Flame,
  FolderOpen,
  Frame,
  Keyboard,
  Layers,
  Move,
  Palette,
  Scissors,
  Search,
  Sliders,
  Sparkles,
  Type,
  Volume2,
  X,
} from "lucide-react";

interface GuideEntry {
  title: string;
  where: string;
  desc: string;
}

interface GuideSection {
  id: string;
  title: string;
  icon: React.FC<{ className?: string }>;
  accent: string;
  entries: GuideEntry[];
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: "toolbar",
    title: "1. Toolbar Atas & Navigasi Workspace",
    icon: Clapperboard,
    accent: "text-sky-400",
    entries: [
      { title: "Tombol Dashboard", where: "Kiri Atas", desc: "Kembali ke halaman utama TY MUSIC STUDIO." },
      { title: "Switch Visualizer / Video Editor", where: "Kiri Atas", desc: "Berpindah cepat antara mode Music Visualizer dan mode Video Editor Profesional." },
      { title: "Rename Proyek", where: "Nama proyek di toolbar", desc: "Klik nama proyek (desktop) untuk mengganti judul proyek secara langsung; tekan Enter untuk menyimpan." },
      { title: "Undo & Redo", where: "Toolbar Tengah", desc: "Batalkan (Ctrl+Z) atau ulangi (Ctrl+Y / Ctrl+Shift+Z) perubahan timeline, posisi, teks, dan efek." },
      { title: "Rasio Kanvas (16:9 / 9:16 / 1:1 / Custom)", where: "Dropdown Rasio", desc: "Ubah orientasi proyek untuk YouTube, Reels/TikTok/Shorts, atau feed persegi." },
      { title: "Resolusi Proyek (720p / 1080p / 2K / 4K)", where: "Dropdown Resolusi", desc: "Atur resolusi render penuh proyek hingga 2K (2560×1440) dan 4K (3840×2160)." },
      { title: "Frame Rate (24 / 30 / 60 FPS)", where: "Dropdown FPS", desc: "Tentukan kehalusan animasi, gerakan keyframe, dan snap frame pada timeline." },
      { title: "Mixer, Canvas, Proyek, Export, Panduan", where: "Toolbar Kanan", desc: "Membuka panel Audio Mixer & DSP, Background & Canvas, Manajemen Proyek/Backup, Export Video, serta Panduan Lengkap ini." },
      { title: "Impor / Ekspor JSON & Proyek Baru", where: "Toolbar Kanan", desc: "Simpan seluruh struktur proyek ke file .tyve.json, muat ulang file JSON, atau mulai proyek kosong baru." },
      { title: "Toggle Panel (Kiri / Timeline / Kanan)", where: "Ikon Panel", desc: "Tampilkan atau sembunyikan sidebar Media, Timeline bawah, dan Properties Inspector; pada HP terbuka sebagai laci responsif." },
    ],
  },
  {
    id: "media",
    title: "2. Media Library & Import dari Device Storage",
    icon: FolderOpen,
    accent: "text-amber-400",
    entries: [
      { title: "Import Media (Multi-file)", where: "Tab Media → Import Media", desc: "Pilih banyak file Video, Audio, atau Gambar langsung dari penyimpanan HP/komputer. Mendukung mp4, webm, mov, mkv, m4v, 3gp, avi, mp3, wav, m4a, aac, ogg, flac, opus, jpg, png, webp, gif, heic, heif, bmp, svg." },
      { title: "Drag & Drop ke Library / Timeline", where: "Area Media / Lane Track", desc: "Seret file dari folder ke panel Media untuk mengimpor, lalu seret kartu media langsung ke jalur track timeline." },
      { title: "Ambil Aset dari Visualizer", where: "Tab Media (jika tersedia)", desc: "Impor otomatis audio, gambar latar, video latar, atau logo yang sudah dipilih di mode Visualizer." },
      { title: "Folder, Cari, Filter & Urutkan", where: "Atas Tab Media", desc: "Buat folder khusus, cari nama file, saring berdasarkan Semua/Video/Audio/Gambar/Hilang, dan urutkan berdasar tanggal, nama, durasi, ukuran, atau tipe." },
      { title: "Pratinjau, Rename, Duplikasi, Hapus", where: "Kartu Aset", desc: "Klik thumbnail untuk pratinjau penuh, ganti nama aset, duplikasi referensi, atau hapus aset (dilengkapi konfirmasi bila sedang dipakai di timeline)." },
      { title: "Deteksi Media Hilang & Relink", where: "Kartu bertanda peringatan", desc: "Bila file lokal belum tertaut (misalnya setelah impor JSON), gunakan ikon Relink / Ganti File untuk menautkan ulang tanpa merusak klip." },
    ],
  },
  {
    id: "templates",
    title: "3. Template Video (25 Template termasuk Berita)",
    icon: Clapperboard,
    accent: "text-rose-400",
    entries: [
      { title: "Tab Tmpl (25 Template Siap Pakai)", where: "Sidebar Kiri → Tmpl", desc: "Menyediakan 25 template multi-layer siap edit dalam kategori Berita, Musik, Sosial Media, Bisnis & Promo, Sinematik & Acara, serta Edukasi & Vlog." },
      { title: "Template Berita & Running Ticker", where: "Filter kategori Berita", desc: "Mencakup Breaking News, Laporan Khusus Investigasi, dan Berita Kilat 9:16 lengkap dengan headline, lower third, partikel jaringan berita, dan teks berjalan (marquee ticker)." },
      { title: "Kecepatan Ticker Berita", where: "Inspector → Teks & Tipografi", desc: "Atur Kecepatan Ticker Berita (0 = statis, hingga 420 px/s) untuk teks berjalan otomatis di layar berita." },
      { title: "Edit Semua Elemen Template", where: "Timeline & Preview", desc: "Setelah diterapkan, setiap layer template (teks, ticker, partikel, background) sepenuhnya bebas diubah warna, font, posisi, ukuran, durasi, dan animasinya." },
    ],
  },
  {
    id: "particles",
    title: "4. Partikel Overlay (40 Pilihan Animasi)",
    icon: Flame,
    accent: "text-pink-400",
    entries: [
      { title: "Tab Part. (40 Jenis Partikel)", where: "Sidebar Kiri → Part.", desc: "Terbagi dalam 6 kategori: Cuaca (7), Cahaya (9), Api & Energi (7), Alam (7), Perayaan (5), serta Digital & Berita (5)." },
      { title: "Sinkron Preview & Export", where: "Render deterministik", desc: "Semua partikel dihitung secara deterministik terhadap waktu klip sehingga tampilan preview dan hasil export video identik per frame." },
      { title: "Kustomisasi Partikel", where: "Inspector → Pengaturan Partikel", desc: "Ganti preset (40 pilihan), ubah Kepadatan (10–200), Kecepatan (0.2×–3×), Ukuran (0.4×–3×), Opasitas, Warna Utama, dan Warna Sekunder." },
      { title: "Geser / Skala / Putar Partikel", where: "Layar Preview / Inspector", desc: "Klip partikel juga bisa diposisikan, diperbesar/perkecil, diputar, dan diberi keyframe seperti elemen visual lain." },
    ],
  },
  {
    id: "canvas_gizmo",
    title: "5. Kontrol Langsung di Layar Video & Input Angka",
    icon: Move,
    accent: "text-cyan-400",
    entries: [
      { title: "Klik / Ketuk Elemen di Video", where: "Preview Monitor", desc: "Pilih teks, gambar, video, overlay, atau partikel langsung di layar preview tanpa harus mencarinya di timeline." },
      { title: "Geser Posisi (Drag Move)", where: "Seret bagian dalam kotak", desc: "Tahan dan seret elemen ke posisi mana saja di layar. Label kecil menampilkan koordinat X & Y secara real-time." },
      { title: "Ubah Ukuran (4 Titik Sudut Biru)", where: "Corner Handles di Preview", desc: "Seret salah satu dari 4 sudut biru untuk memperbesar atau memperkecil skala elemen (mengikuti mode Uniform atau Bebas)." },
      { title: "Putar Elemen (Titik Oranye Atas)", where: "Rotate Knob di Preview", desc: "Seret pegangan bulat oranye di atas kotak untuk memutar sudut elemen (-180° s/d 180°)." },
      { title: "Pengetikan Angka Langsung", where: "Semua kontrol di Inspector", desc: "Setiap baris slider (Pos X/Y, Scale X/Y, Rotation, Anchor, Opacity, Ukuran Font, Border, Mask, Partikel, dsb.) memiliki kotak angka yang bisa langsung diketik. Tekan Enter atau klik luar untuk menerapkan." },
      { title: "Kualitas Preview, Safe Guide & Layar Penuh", where: "Header Preview Monitor", desc: "Atur resolusi preview (¼, ½, ¾, Full) agar halus di HP, aktifkan garis Safe Area, tombol kotak transform, dan tombol Preview Layar Penuh." },
      { title: "Transport Playback & Master Volume", where: "Bawah Preview Monitor", desc: "Kontrol Frame Sebelumnya (←), Stop, Play/Pause (Spasi), Frame Berikutnya (→), Loop, Tambah Marker (M), serta slider volume master." },
    ],
  },
  {
    id: "timeline",
    title: "6. Multi-Track Timeline & Tambah Track Depan Layar",
    icon: Scissors,
    accent: "text-emerald-400",
    entries: [
      { title: "Tambah Track (+ Track)", where: "Toolbar Timeline → Track", desc: "Membuka jendela pilihan di tengah depan layar (tidak terpotong/scroll) dengan pilihan Video, Audio, Image, Teks, Overlay, dan Partikel." },
      { title: "Header Track (Lock / Hide / Mute / Solo)", where: "Sisi Kiri Track", desc: "Kunci track agar tidak tergeser, sembunyikan layer visual, bisukan audio, atau aktifkan Solo. Klik ganda nama track untuk mengganti nama." },
      { title: "Reorder & Hapus Track", where: "Sisi Kiri Track (Desktop)", desc: "Gunakan panah atas/bawah untuk mengubah urutan layer tumpukan (track bawah tampil di depan/atas) dan ikon sampah untuk menghapus." },
      { title: "Alat Edit: Select, Slip & Slide", where: "Toolbar Timeline Kiri", desc: "Select untuk memindah/trim normal; Slip menggeser bagian sumber di dalam durasi klip tetap; Slide memindah klip sambil menyesuaikan jarak tetangga." },
      { title: "Trim Kiri/Kanan, Split, Ripple Delete", where: "Tepi klip / Toolbar", desc: "Tarik sisi kiri/kanan klip untuk memangkas durasi dengan responsif; Split memotong klip di garis playhead (S / Ctrl+B); Ripple Del menghapus sekaligus menutup celah." },
      { title: "Copy, Paste, Duplicate, Group & Link", where: "Toolbar Timeline", desc: "Salin/tempel/duplikasi klip; tahan Shift/Ctrl saat klik untuk memilih banyak klip, lalu Group atau Link agar selalu bergerak bersama." },
      { title: "Snap, Ripple Editing, Marker & Zoom", where: "Toolbar Timeline Kanan", desc: "Aktifkan magnet Snap agar tepi klip menempel presisi; aktifkan Ripple saat trim; tambah penanda Marker (M); serta geser Zoom untuk memperpanjang/memendekkan tampilan waktu." },
      { title: "Audio Waveform & Diamond Keyframe", where: "Di dalam klip Timeline", desc: "Klip audio dan video menampilkan grafik gelombang suara; titik berlian kuning di bawah klip menandakan keyframe yang dapat digeser langsung." },
    ],
  },
  {
    id: "typography",
    title: "7. Tipografi (50 Jenis Font), Template Teks & Karaoke",
    icon: Type,
    accent: "text-violet-400",
    entries: [
      { title: "50 Jenis Font Google Fonts", where: "Inspector → Font Family", desc: "Pilihan 50 font lengkap (Serif, Sans-serif modern, Script/Calligraphy, Display/Berita, dan Monospace) yang juga tersedia pada seluruh halaman pengeditan video." },
      { title: "Gaya Teks Lengkap", where: "Inspector → Teks & Tipografi", desc: "Atur Font Weight, Ukuran, Letter Spacing, Line Spacing, Outline/Stroke, Drop Shadow, Gradient 2 warna + sudut, warna & opasitas latar, serta perataan Kiri/Tengah/Kanan." },
      { title: "Template Teks & Animasi Teks", where: "Sidebar → Teks & Inspector", desc: "Tambahkan Title, Subtitle, Lower Third, Credits, atau Lirik Karaoke, lalu pilih preset animasi masuk seperti Fade, Typewriter, Pop-In, Slide, Bounce, dan lainnya." },
      { title: "Karaoke Per-Kata", where: "Inspector → Karaoke Per-Kata", desc: "Aktifkan highlight per kata, atur warna teks & latar kata aktif, geser Offset Timing, klik Sinkron Otomatis, atau ketik manual waktu mulai–selesai tiap kata." },
    ],
  },
  {
    id: "effects_trans",
    title: "8. Efek Video (35), Transisi (35) & Color Grading",
    icon: Sparkles,
    accent: "text-sky-300",
    entries: [
      { title: "35 Efek Video (tab Efek)", where: "Sidebar → Efek", desc: "Dilengkapi kotak pencarian cepat. Termasuk Blur, Sharpen, Glow, Chromatic, Glitch, Pixelate, Vignette, Duotone, Halftone, Scanlines, VHS, Mirror, Kaleidoscope, Thermal, Night Vision, Prism, Emboss Edge, Hujan di Kaca, dan banyak lagi." },
      { title: "35 Transisi (tab Trans.)", where: "Sidebar → Trans.", desc: "Pilih target Masuk (In) atau Keluar (Out), arah & intensitas, lalu klik untuk menerapkan atau ikon Play untuk pratinjau. Mencakup Fade, Dissolve, Slide, Zoom, Wipe, Diagonal, Clock, Blinds, Barn Door, Split Screen, Diamond/Heart/Star Iris, Cube Spin, Page Flip, RGB Glitch, Strobe, Ripple, Pixel Dissolve, dan Shake Cut." },
      { title: "Tumpukan Efek & Timing", where: "Inspector → Efek Aktif", desc: "Atur intensitas, parameter tambahan, waktu mulai & durasi efek, matikan sementara (ikon mata), atau beri keyframe pada intensitas efek." },
      { title: "Color Correction, Curves, Wheels & LUT", where: "Inspector → Color Grading", desc: "Kontrol Brightness, Exposure, Contrast, Saturation, Temperature, Tint, Highlights/Shadows/Whites/Blacks, RGB Curves, Color Wheels (Lift/Gamma/Gain), impor LUT .cube, Grain, Vignette, Dehaze, Before/After, dan simpan Preset." },
    ],
  },
  {
    id: "compositing",
    title: "9. Image Style, Masking, Compositing & Speed",
    icon: Layers,
    accent: "text-emerald-300",
    entries: [
      { title: "PiP, Flip, Fit/Fill & Crop", where: "Inspector → Transform", desc: "Tombol cepat Fit/Fill Canvas, Flip Horizontal/Vertical, 5 preset Picture-in-Picture (TL, TR, BL, BR, Mid), serta Crop 4 sisi (%)." },
      { title: "Image Style & Ken Burns", where: "Inspector → Image Style", desc: "Atur Corner Radius, Border, Drop Shadow, bentuk Mask gambar, serta animasi Ken Burns (zoom & pan halus dari awal ke akhir klip)." },
      { title: "Masking & Compositing Lanjutan", where: "Inspector → Masking & Compositing", desc: "Mask Rectangle, Circle, Ellipse, Linear, Radial, Polygon, dan Path; feather, expansion, invert; Blend Modes (Multiply, Screen, Overlay, dll.); serta Chroma Key (Green Screen) dan Luma Key." },
      { title: "Kecepatan, Reverse, Freeze & Speed Ramp", where: "Inspector → Kecepatan & Playback", desc: "Ubah kecepatan 0.25×–4× (durasi klip otomatis menyesuaikan), balik arah (Reverse), bekukan frame di playhead (Freeze Frame), serta kurva Speed Ramp." },
    ],
  },
  {
    id: "keyframes",
    title: "10. Keyframe Animation Universal",
    icon: Palette,
    accent: "text-amber-300",
    entries: [
      { title: "Properti yang Didukung", where: "Inspector → Keyframes", desc: "Animasikan Position X/Y, Scale X/Y, Rotation, Opacity, Volume, Blur, Brightness, Contrast, Saturation, Effect Intensity, serta Mask Scale/Feather/Offset." },
      { title: "Kurva Easing", where: "Dropdown Easing", desc: "Pilih Linear, Ease In, Ease Out, Ease In-Out, Cubic Bezier, atau Custom (dengan input nilai x1, y1, x2, y2)." },
      { title: "Copy/Paste & Geser Berlian", where: "Inspector / Timeline", desc: "Salin seluruh keyframe klip, tempel di posisi playhead baru, ubah waktu via kotak angka, atau seret titik berlian kuning langsung di timeline." },
    ],
  },
  {
    id: "audio",
    title: "11. Audio Mixer, DSP & Background Kanvas",
    icon: Volume2,
    accent: "text-emerald-400",
    entries: [
      { title: "Audio Mixer & Peak Meter", where: "Toolbar → Mixer", desc: "Atur volume, gain, Mute/Solo, Stereo Pan (L/R) per track serta Master Volume lengkap dengan meter RMS/Peak real-time." },
      { title: "Efek Audio DSP", where: "Drawer Mixer", desc: "Equalizer (Bass/Mid/Treble), Compressor, Limiter, Reverb, Delay/Echo, Noise Gate, peredam noise manual, serta Audio Ducking." },
      { title: "Background & Canvas", where: "Toolbar → Canvas", desc: "Pilih latar Warna Solid, Gradient editor, Gambar, Video, Blur Background, atau Transparan; serta atur bayangan bingkai & fit mode kanvas." },
    ],
  },
  {
    id: "export_project",
    title: "12. Export Rendering & Manajemen Proyek",
    icon: Film,
    accent: "text-sky-400",
    entries: [
      { title: "Export Video / Audio / Frame", where: "Toolbar → Export", desc: "Render langsung file video (480p, 720p, 1080p, 1440p/2K, hingga 4K; 24/25/30/50/60 FPS), Audio Only, maupun frame PNG/JPG; mendukung rentang penuh atau pilihan, bitrate, progres, estimasi sisa waktu, antrean, dan riwayat." },
      { title: "Paket Konten 3 Format (9:16, 16:9, 1:1)", where: "Modal Export", desc: "Ekspor ketiga format rasio populer dari satu proyek yang sama tanpa merusak alur Content Package Export lama." },
      { title: "Manajemen Proyek & Auto-Save", where: "Toolbar → Proyek", desc: "Buat, buka, simpan, simpan sebagai (Save As), duplikasi, ganti nama, hapus, lihat Riwayat Versi (Version History), buat Backup, pulihkan dari Auto-Save Recovery, dan kelola aset hilang." },
    ],
  },
  {
    id: "shortcuts",
    title: "13. Pintasan Keyboard (Shortcuts)",
    icon: Keyboard,
    accent: "text-zinc-200",
    entries: [
      { title: "Spasi", where: "Global Editor", desc: "Play / Pause preview." },
      { title: "← / → (tahan Shift = 10 frame)", where: "Global Editor", desc: "Mundur atau maju frame demi frame." },
      { title: "Home / End", where: "Global Editor", desc: "Lompat ke awal atau akhir proyek." },
      { title: "S atau Ctrl+B", where: "Timeline", desc: "Split / potong klip di posisi playhead." },
      { title: "Delete / Shift+Delete", where: "Timeline", desc: "Hapus klip / Ripple Delete (hapus dan tutup celah)." },
      { title: "Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z)", where: "Global Editor", desc: "Undo / Redo perubahan." },
      { title: "Ctrl+C / Ctrl+V / Ctrl+D", where: "Timeline", desc: "Copy / Paste di playhead / Duplicate klip." },
      { title: "M", where: "Timeline", desc: "Tambah Marker di posisi playhead." },
      { title: "Escape", where: "Modal / Fullscreen Preview", desc: "Menutup jendela panduan atau keluar dari pratinjau layar penuh." },
    ],
  },
];

interface VideoEditorGuideModalProps {
  onClose: () => void;
}

export const VideoEditorGuideModal: React.FC<VideoEditorGuideModalProps> = ({ onClose }) => {
  const [query, setQuery] = useState("");
  const [activeSectionId, setActiveSectionId] = useState<string>("all");

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GUIDE_SECTIONS.filter((sec) => activeSectionId === "all" || sec.id === activeSectionId)
      .map((sec) => {
        if (!q) return sec;
        const matchingEntries = sec.entries.filter(
          (e) =>
            e.title.toLowerCase().includes(q) ||
            e.where.toLowerCase().includes(q) ||
            e.desc.toLowerCase().includes(q),
        );
        if (matchingEntries.length === 0 && !sec.title.toLowerCase().includes(q)) return null;
        return {
          ...sec,
          entries: matchingEntries.length > 0 ? matchingEntries : sec.entries,
        };
      })
      .filter((s): s is GuideSection => s !== null);
  }, [query, activeSectionId]);

  const totalEntries = useMemo(
    () => GUIDE_SECTIONS.reduce((sum, s) => sum + s.entries.length, 0),
    [],
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs sm:p-5"
      onClick={onClose}
      data-testid="ve-guide-modal"
    >
      <div
        className="flex h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-900 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-600/20 text-sky-400 ring-1 ring-sky-500/40">
              <BookOpen className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-white sm:text-base">
                Panduan Lengkap Video Editor
              </h2>
              <p className="truncate text-[11px] text-zinc-400">
                Penjelasan seluruh fitur, tombol, panel, dan pintasan ({totalEntries} topik)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="ve-guide-close-btn"
            className="rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search & Category Strip */}
        <div className="shrink-0 space-y-2 border-b border-zinc-800 bg-zinc-900/50 px-4 py-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari fitur (mis. berita, partikel, font, transisi, keyframe, chroma, export)..."
              data-testid="ve-guide-search"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 py-1.5 pr-8 pl-8 text-xs text-white placeholder-zinc-500 outline-none focus:border-sky-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">
            <button
              type="button"
              onClick={() => setActiveSectionId("all")}
              className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-semibold transition ${
                activeSectionId === "all"
                  ? "bg-sky-600 text-white"
                  : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Semua Bab ({GUIDE_SECTIONS.length})
            </button>
            {GUIDE_SECTIONS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSectionId(sec.id)}
                className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-semibold transition ${
                  activeSectionId === sec.id
                    ? "bg-sky-600 text-white"
                    : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {sec.title.replace(/^\d+\.\s*/, "")}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {filteredSections.length === 0 ? (
            <div className="flex h-40 flex-col items-center justify-center rounded-lg border border-dashed border-zinc-800 text-center">
              <Frame className="mb-2 h-6 w-6 text-zinc-600" />
              <p className="text-xs font-medium text-zinc-400">
                Tidak ditemukan panduan untuk kata kunci "{query}".
              </p>
            </div>
          ) : (
            filteredSections.map((sec) => {
              const Icon = sec.icon;
              return (
                <section
                  key={sec.id}
                  className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900/40"
                >
                  <div className="flex items-center gap-2 border-b border-zinc-800 bg-zinc-900/80 px-3 py-2">
                    <Icon className={`h-4 w-4 shrink-0 ${sec.accent}`} />
                    <h3 className="text-xs font-bold text-white sm:text-sm">{sec.title}</h3>
                  </div>
                  <div className="divide-y divide-zinc-800/70">
                    {sec.entries.map((item) => (
                      <div key={item.title} className="p-3 sm:flex sm:items-start sm:gap-4">
                        <div className="mb-1 sm:mb-0 sm:w-56 sm:shrink-0">
                          <div className="text-xs font-bold text-zinc-100">{item.title}</div>
                          <div className="mt-0.5 inline-flex items-center gap-1 rounded bg-zinc-950 px-1.5 py-0.5 text-[9px] font-medium text-sky-300 ring-1 ring-zinc-800">
                            <Sliders className="h-2.5 w-2.5" />
                            {item.where}
                          </div>
                        </div>
                        <p className="flex-1 text-xs leading-relaxed text-zinc-300">{item.desc}</p>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
