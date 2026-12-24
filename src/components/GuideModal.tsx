import { useState } from "react";
import {
  AudioLines,
  BookOpen,
  Download,
  Image as ImageIcon,
  Keyboard,
  Palette,
  Search,
  Share2,
  Sliders,
  Smartphone,
  Sparkles,
  Subtitles,
  Type,
  X,
} from "lucide-react";

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface GuideSection {
  id: string;
  title: string;
  icon: typeof BookOpen;
  summary: string;
  steps: string[];
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: "mulai",
    title: "Mulai Cepat",
    icon: Sparkles,
    summary: "Langkah singkat dari unggah lagu hingga ekspor video siap upload.",
    steps: [
      "Klik tombol Audio di bilah atas untuk mengimpor file lagu (MP3, WAV, M4A, OGG).",
      "Klik tombol Lirik (opsional) untuk mengimpor file .LRC atau gunakan Transkripsi Otomatis AI di tab Lirik.",
      "Pilih tampilan favorit dari 15 Quick Presets di tab Visual untuk hasil instan.",
      "Atur rasio video (16:9 YouTube, 9:16 TikTok/Reels, atau 1:1 Feed) di bilah atas.",
      "Tekan Export di bilah atas untuk merekam dan otomatis mengunduh video MP4 ke perangkat Anda.",
    ],
  },
  {
    id: "visual",
    title: "Mode Visualizer & 15 Partikel",
    icon: AudioLines,
    summary: "Ubah bentuk spektrum audio, warna, dan partikel animasi reaktif musik.",
    steps: [
      "Pilih dari 13 mode visualizer termasuk Jedag Jedug (Beat Drop), Radial Spectrum, Mirror Horizon, Silk Ribbon, LED Matrix, hingga Vinyl.",
      "Aktifkan satu dari 15 animasi partikel (Ambient Dust, Embers, Snow, Stars, Fireflies, Rain, Burst, Aurora Orbs, Petals, Bubbles, Confetti, Sparks, Musical Notes, Digital Rain, Nebula Dust).",
      "Aktifkan 'Warna Partikel Ikuti Tema' agar warna partikel otomatis serasi dengan warna aksen studio pilihan Anda.",
      "Gunakan sub-menu (accordion) untuk membuka/menutup bagian pengaturan agar layar tetap rapi.",
    ],
  },
  {
    id: "background",
    title: "Background Sinematik & Efek",
    icon: ImageIcon,
    summary: "Gunakan 10 foto sinematik, 11 gradien studio, atau foto/video Anda sendiri.",
    steps: [
      "Tersedia 10 pilihan foto sinematik HD (termasuk Kota Neon Hujan, Gurun Senja, dan Konser Arena) serta 11 gradien atmosferik.",
      "Anda juga dapat mengunggah foto atau video latar kustom dari perangkat Anda.",
      "Atur Kecerahan, Blur, Vignette, Film Grain, dan gerakan lambat Ken Burns agar visualizer dan lirik tetap mudah dibaca.",
    ],
  },
  {
    id: "logo",
    title: "Teks, Logo Default & Media Sosial",
    icon: Type,
    summary: "Kustomisasi tipografi (25 font), emblem logo TY, dan akun sosmed di pojok kiri atas video.",
    steps: [
      "Tersedia 25 pilihan font huruf (Serif, Sans-Serif, Script/Kaligrafi, Display, hingga Mono) untuk judul dan lirik.",
      "Logo default studio menggunakan monogram TY metalik. Anda dapat menggantinya dengan logo sendiri dan mengatur bentuk (Lingkaran, Persegi, Asli) serta ukuran.",
      "Aktifkan 'Tampilkan Emblem Tengah' agar logo tetap muncul pada semua mode visualizer.",
      "Masukkan username Instagram, TikTok, Facebook, dan YouTube agar ikon dan nama akun muncul otomatis di pojok kiri atas video.",
    ],
  },
  {
    id: "lirik",
    title: "Lirik, AI Auto-Sync & Latar Lirik",
    icon: Subtitles,
    summary: "Tampilkan lirik per baris kalimat mengikuti suara penyanyi dengan 15 animasi transisi.",
    steps: [
      "Gunakan Transkripsi Otomatis AI untuk mendeteksi kalimat lirik per baris dari lagu yang diunggah.",
      "Ukuran Huruf Lirik dapat diatur dari 18 px hingga 75 px agar terbaca jelas di HP maupun layar besar.",
      "Pilih 15 animasi transisi lirik (Karaoke, Soft Glow, Fade, Slide Up/Down/Side, Typewriter, Blur Reveal, Scale Pulse, Zoom In-Out, Wave Bounce, 3D Flip, Neon Flicker, RGB Glitch, Center Split).",
      "Pada bagian Latar Lirik, pilih latar Gelap atau Terang dan atur opasitas pelat belakang agar kontras sempurna.",
      "Aktifkan 'Sembunyikan Sebelum Vokal' agar lirik hanya muncul tepat saat penyanyi mulai menyanyi.",
    ],
  },
  {
    id: "mixer",
    title: "Audio Mixer, 10-Band EQ & Metronom",
    icon: Sliders,
    summary: "Pengolah suara studio langsung di browser tanpa suara pengganggu.",
    steps: [
      "Gunakan 10-Band Equalizer, Low/High Cut filter, Pre-Gain, Pan, dan Stereo Width untuk menyetel karakter suara.",
      "Aktifkan Compressor, Reverb (Studio/Plate/Hall/Cathedral), atau Delay untuk memperkaya nuansa musik.",
      "Gunakan Metronom (BPM, Time Signature, Subdivision, dan Count-In) untuk latihan tempo atau sinkronisasi lagu.",
      "Tekan 'Bypass FX' kapan saja untuk membandingkan audio asli dengan audio yang telah diproses.",
    ],
  },
  {
    id: "beat",
    title: "Gerak Drum Bass & Bit Musik",
    icon: Sparkles,
    summary: "Hubungkan hentakan kick drum ke pergerakan background, logo, dan efek layar.",
    steps: [
      "Buka tab Efek Audio/Beat lalu pastikan 'Background Ikuti Bass' dan 'Logo/Emblem Ikuti Bass' dalam keadaan aktif.",
      "Pilih gaya Gerakan Background (Pulse, Shake, Drift, Flash, Dynamic) dan Gerakan Logo (Pulse, Bounce, Shake, Swing, Spin Kick, Dynamic).",
      "Sesuaikan Sensitivitas Beat dan Intensitas Gerak agar gerakan terasa halus untuk lagu ballad atau energik untuk Jedag Jedug / EDM.",
      "Saat lagu dijeda, aplikasi menampilkan denyut pratinjau singkat ketika Anda mengganti mode gerak agar hasilnya langsung terlihat.",
    ],
  },
  {
    id: "tema",
    title: "Tema Terang / Gelap & Warna Video",
    icon: Palette,
    summary: "Sesuaikan antarmuka aplikasi sekaligus nuansa video dengan 14 warna aksen.",
    steps: [
      "Klik tombol Tema di bilah atas untuk beralih antara Mode Gelap dan Mode Terang.",
      "Pilih 1 dari 14 warna aksen studio. Tampilan kontrol, dan warna video (termasuk latar, vignette, badge sosmed, serta kontras teks) otomatis menyesuaikan tema.",
      "Jika 'Warna Partikel Ikuti Tema' aktif, partikel animasi juga berubah mengikuti warna aksen tema.",
    ],
  },
  {
    id: "export",
    title: "Ekspor Video MP4 & Upload Sosmed",
    icon: Download,
    summary: "Perekaman cepat di latar belakang dengan durasi akurat dan unduh otomatis.",
    steps: [
      "Klik Export di bilah atas, pilih resolusi (720p, 1080p, 2K, 4K) dan frame rate (30/60 fps).",
      "Mode Cepat (Latar Belakang) memproses frame jauh lebih cepat daripada perekaman real-time tanpa perlu menunggu penuh durasi lagu.",
      "Setelah selesai, video otomatis terunduh dengan metadata durasi yang terbaca benar di HP maupun komputer.",
      "Di jendela hasil ekspor, tersedia tombol pintas untuk langsung mengunggah video ke YouTube, TikTok, Facebook, dan Instagram.",
    ],
  },
  {
    id: "simpan",
    title: "Proyek Tersimpan & Install Aplikasi (PWA)",
    icon: Smartphone,
    summary: "Semua pengaturan otomatis tersimpan di perangkat dan aplikasi bisa diinstal lewat Chrome.",
    steps: [
      "Seluruh perubahan lirik, warna, logo, dan proyek disimpan otomatis ke penyimpanan lokal (IndexedDB) agar tidak hilang saat aplikasi ditutup.",
      "Gunakan tombol Proyek di bilah atas untuk menyimpan beberapa proyek berbeda, memuat ulang, atau mengekspor file proyek.",
      "Untuk memasang aplikasi ke HP/Laptop melalui Chrome, klik tombol Install di bilah atas (atau menu Chrome → Install App / Tambahkan ke Layar Utama).",
    ],
  },
  {
    id: "shortcut",
    title: "Shortcut Keyboard (PC/Laptop)",
    icon: Keyboard,
    summary: "Kontrol studio lebih cepat dengan tombol keyboard.",
    steps: [
      "Spasi (Space): Putar / Jeda lagu.",
      "Panah Kiri / Kanan: Mundur / Maju 5 detik.",
      "F: Masuk / Keluar mode layar penuh (Fullscreen).",
      "Esc: Tutup jendela dialog (Panduan, Tema, Proyek, Ekspor).",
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
        className="flex max-h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#111115] text-zinc-100 shadow-2xl"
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
                Panduan Penggunaan & Fungsi
              </h2>
              <p className="text-[11px] text-zinc-400">
                Petunjuk lengkap fitur TY Visualizer Studio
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
              placeholder="Cari panduan (mis: lirik, jedag jedug, export, tema, drum bass)..."
              className="w-full rounded-lg border border-white/10 bg-white/[0.04] py-2 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/50 focus:outline-none"
            />
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          {/* Category list */}
          <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 p-2 sm:w-64 sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r sm:p-3">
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
              <p className="text-center text-xs text-zinc-500 py-10">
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

                {activeSection.id === "export" && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-[11px] text-amber-200">
                    <Share2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>
                      Tips: Gunakan rasio <strong>9:16</strong> untuk TikTok/Reels/Shorts, <strong>16:9</strong> untuk YouTube, dan <strong>1:1</strong> untuk Feed Instagram atau Facebook.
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
            {GUIDE_SECTIONS.length} topik panduan tersedia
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
