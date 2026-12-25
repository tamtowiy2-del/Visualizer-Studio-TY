import { useRef } from "react";
import { Image as ImageIcon, Share2, Trash2, Type, Upload, UserCheck } from "lucide-react";
import { DEFAULT_LOGO_URL, FONT_OPTIONS } from "../../constants/presets";
import type {
  FontOption,
  LogoPlacement,
  LogoShape,
  SocialBadgeLayout,
  StudioState,
} from "../../types/studio";
import type { SavedBrandingPreset } from "../../utils/studioStorage";
import { BrandingPresetsSection } from "../BrandingPresetsSection";
import { CollapsibleSection } from "../CollapsibleSection";
import { PositionOffsetControls } from "../PositionOffsetControls";
import { SliderField } from "./VisualTab";

interface TextLogoTabProps {
  state: StudioState;
  logoName: string;
  onUpdate: (patch: Partial<StudioState>) => void;
  onUploadLogo: (file: File) => void;
  onClearLogo: () => void;
  brandingPresets?: SavedBrandingPreset[];
  onSaveBrandingPreset?: (name: string) => Promise<boolean>;
  onApplyBrandingPreset?: (id: string) => Promise<void>;
  onOverwriteBrandingPreset?: (id: string, name: string) => Promise<void>;
  onDeleteBrandingPreset?: (id: string) => Promise<void>;
}

const LOGO_SHAPES: Array<{ id: LogoShape; label: string }> = [
  { id: "circle", label: "Lingkaran" },
  { id: "square", label: "Kotak" },
  { id: "original", label: "Asli" },
];

const LOGO_PLACEMENTS: Array<{ id: LogoPlacement; label: string }> = [
  { id: "center", label: "Tengah" },
  { id: "top-left", label: "Kiri Atas" },
  { id: "top-right", label: "Kanan Atas" },
  { id: "bottom-right", label: "Kanan Bawah" },
];

export function TextLogoTab({
  state,
  logoName,
  onUpdate,
  onUploadLogo,
  onClearLogo,
  brandingPresets = [],
  onSaveBrandingPreset,
  onApplyBrandingPreset,
  onOverwriteBrandingPreset,
  onDeleteBrandingPreset,
}: TextLogoTabProps) {
  const logoInputRef = useRef<HTMLInputElement>(null);

  const activeSocialCount = [
    state.socialInstagram,
    state.socialTiktok,
    state.socialFacebook,
    state.socialYoutube,
  ].filter((v) => v && v.trim().length > 0).length;

  return (
    <div className="space-y-3">
      {/* User-saved Branding Presets (independent from Quick Presets) */}
      {onSaveBrandingPreset &&
        onApplyBrandingPreset &&
        onOverwriteBrandingPreset &&
        onDeleteBrandingPreset && (
          <BrandingPresetsSection
            presets={brandingPresets}
            currentArtistName={state.artistName}
            hasCustomLogo={Boolean(logoName)}
            onSavePreset={onSaveBrandingPreset}
            onApplyPreset={onApplyBrandingPreset}
            onOverwritePreset={onOverwriteBrandingPreset}
            onDeletePreset={onDeleteBrandingPreset}
          />
        )}

      {/* Song Metadata */}
      <CollapsibleSection
        title="Judul & Metadata"
        subtitle="Judul lagu, artis & watermark"
        icon={<UserCheck className="h-3.5 w-3.5" />}
        defaultOpen={true}
        rightSlot={
          <label className="flex items-center gap-1.5 text-[11px] text-zinc-400">
            <input
              type="checkbox"
              checked={state.showSongMetadata}
              onChange={(e) => onUpdate({ showSongMetadata: e.target.checked })}
              className="h-3.5 w-3.5 accent-amber-500"
            />
            <span>Tampil</span>
          </label>
        }
        bodyClassName="space-y-3"
      >
        <label className="block space-y-1">
          <span className="text-[11px] text-zinc-400">Judul Lagu</span>
          <input
            type="text"
            value={state.songTitle}
            placeholder="Contoh: Senja di Ujung Malam"
            onChange={(e) => onUpdate({ songTitle: e.target.value })}
            className="h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] text-zinc-400">Nama Artis / Penyanyi</span>
          <input
            type="text"
            value={state.artistName}
            placeholder="Contoh: TY MUSIC STUDIO"
            onChange={(e) => onUpdate({ artistName: e.target.value })}
            className="h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] text-zinc-400">Watermark (Opsional)</span>
          <input
            type="text"
            value={state.watermark}
            placeholder="Kosongkan jika tidak perlu"
            onChange={(e) => onUpdate({ watermark: e.target.value })}
            className="h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
          />
        </label>
      </CollapsibleSection>

      {/* Social Media Badges pinned top-left on video */}
      <CollapsibleSection
        title="Akun Media Sosial"
        subtitle="Otomatis tampil di kiri atas video"
        icon={<Share2 className="h-3.5 w-3.5" />}
        variant="accent"
        badge={
          activeSocialCount > 0 ? (
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-amber-300">
              {activeSocialCount}
            </span>
          ) : undefined
        }
        rightSlot={
          <label className="flex items-center gap-1.5 text-[11px] text-zinc-300">
            <input
              type="checkbox"
              checked={state.showSocialBadges}
              onChange={(e) => onUpdate({ showSocialBadges: e.target.checked })}
              className="h-3.5 w-3.5 accent-amber-500"
            />
            <span>Aktif</span>
          </label>
        }
        defaultOpen={true}
        bodyClassName="space-y-3"
      >
        <p className="text-[10px] leading-relaxed text-zinc-400">
          Isi 1 atau lebih akun di bawah. Logo resmi Instagram, TikTok, Facebook & YouTube akan disematkan otomatis di sudut kiri atas video.
        </p>

        {/* Instagram */}
        <label className="block space-y-1">
          <span className="flex items-center gap-1.5 text-[11px] text-zinc-300">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
              <defs>
                <linearGradient id="igGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#feda75" />
                  <stop offset="45%" stopColor="#d62976" />
                  <stop offset="100%" stopColor="#4f5bd5" />
                </linearGradient>
              </defs>
              <rect width="24" height="24" rx="6" fill="url(#igGrad)" />
              <rect x="5.5" y="5.5" width="13" height="13" rx="3.5" fill="none" stroke="#fff" strokeWidth="2" />
              <circle cx="12" cy="12" r="3" fill="none" stroke="#fff" strokeWidth="2" />
              <circle cx="16" cy="8" r="1" fill="#fff" />
            </svg>
            <span>Instagram</span>
          </span>
          <input
            type="text"
            value={state.socialInstagram}
            placeholder="@tymusicstudio"
            onChange={(e) => onUpdate({ socialInstagram: e.target.value })}
            className="h-8 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
          />
        </label>

        {/* TikTok */}
        <label className="block space-y-1">
          <span className="flex items-center gap-1.5 text-[11px] text-zinc-300">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
              <rect width="24" height="24" rx="6" fill="#09090b" stroke="#3f3f46" />
              <path d="M13 6v8.5a2.5 2.5 0 1 1-2-2.45V9.5c2 0 3.2 1.2 4 2.2V9c-.9-.6-1.5-1.5-2-3z" fill="#25f4ee" transform="translate(-0.7,-0.4)" />
              <path d="M13 6v8.5a2.5 2.5 0 1 1-2-2.45V9.5c2 0 3.2 1.2 4 2.2V9c-.9-.6-1.5-1.5-2-3z" fill="#fe2c55" transform="translate(0.7,0.4)" />
              <path d="M13 6v8.5a2.5 2.5 0 1 1-2-2.45V9.5c2 0 3.2 1.2 4 2.2V9c-.9-.6-1.5-1.5-2-3z" fill="#fff" />
            </svg>
            <span>TikTok</span>
          </span>
          <input
            type="text"
            value={state.socialTiktok}
            placeholder="@tymusic.id"
            onChange={(e) => onUpdate({ socialTiktok: e.target.value })}
            className="h-8 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
          />
        </label>

        {/* Facebook */}
        <label className="block space-y-1">
          <span className="flex items-center gap-1.5 text-[11px] text-zinc-300">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
              <circle cx="12" cy="12" r="12" fill="#1877f2" />
              <path d="M13.5 19v-6.2h2.1l.3-2.4h-2.4V8.8c0-.7.2-1.2 1.2-1.2H16V5.5c-.3 0-1.1-.1-2-.1-2 0-3.3 1.2-3.3 3.4v1.6H8.6v2.4h2.1V19h2.8z" fill="#fff" />
            </svg>
            <span>Facebook</span>
          </span>
          <input
            type="text"
            value={state.socialFacebook}
            placeholder="TY Music Studio"
            onChange={(e) => onUpdate({ socialFacebook: e.target.value })}
            className="h-8 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
          />
        </label>

        {/* YouTube */}
        <label className="block space-y-1">
          <span className="flex items-center gap-1.5 text-[11px] text-zinc-300">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
              <rect x="1" y="4" width="22" height="16" rx="4.5" fill="#ff0033" />
              <polygon points="10,8.5 16.5,12 10,15.5" fill="#fff" />
            </svg>
            <span>YouTube</span>
          </span>
          <input
            type="text"
            value={state.socialYoutube}
            placeholder="@TYMusicStudio"
            onChange={(e) => onUpdate({ socialYoutube: e.target.value })}
            className="h-8 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
          />
        </label>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <div>
            <span className="mb-1 block text-[10px] text-zinc-400">Susunan</span>
            <div className="grid grid-cols-2 gap-1 rounded-md border border-zinc-800 bg-zinc-950 p-0.5">
              {(
                [
                  { id: "stack", label: "Vertikal" },
                  { id: "row", label: "Sejajar" },
                ] as Array<{ id: SocialBadgeLayout; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={state.socialBadgeLayout === opt.id}
                  onClick={() => onUpdate({ socialBadgeLayout: opt.id })}
                  className={`rounded py-1 text-[10px] font-medium transition-colors ${
                    state.socialBadgeLayout === opt.id
                      ? "bg-zinc-800 text-amber-200"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-end">
            <SliderField
              label="Ukuran Badge"
              valueLabel={`${Math.round((state.socialBadgeSize ?? 1) * 100)}%`}
              min={0.65}
              max={1.6}
              step={0.05}
              value={state.socialBadgeSize ?? 1}
              onChange={(v) => onUpdate({ socialBadgeSize: v })}
            />
          </div>
        </div>

        <PositionOffsetControls
          title="Posisi Media Sosial"
          offsetX={state.socialBadgeOffsetX ?? 0}
          offsetY={state.socialBadgeOffsetY ?? 0}
          onChangeX={(v) => onUpdate({ socialBadgeOffsetX: v })}
          onChangeY={(v) => onUpdate({ socialBadgeOffsetY: v })}
          onReset={() => onUpdate({ socialBadgeOffsetX: 0, socialBadgeOffsetY: 0 })}
          testIdPrefix="social"
          centerHint="Geser Horizontal (X) dan Vertikal (Y) dari posisi awal badge."
        />
      </CollapsibleSection>

      {/* Typography Styling */}
      <CollapsibleSection
        title="Tipografi Judul"
        subtitle="Font, warna, spasi & posisi"
        icon={<Type className="h-3.5 w-3.5" />}
        defaultOpen={false}
        bodyClassName="space-y-3.5"
      >
        <label className="block space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-zinc-400">Gaya Font</span>
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono-num text-[10px] text-amber-300">
              {FONT_OPTIONS.length}
            </span>
          </div>
          <select
            value={state.titleFont}
            onChange={(e) => onUpdate({ titleFont: e.target.value as FontOption })}
            className="h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
          >
            {FONT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-zinc-300">Warna Judul</span>
          <input
            type="color"
            value={state.titleColor}
            onChange={(e) => onUpdate({ titleColor: e.target.value })}
            className="h-7 w-14 cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5"
          />
        </div>

        <SliderField
          label="Ukuran Judul"
          valueLabel={`${state.titleSize} px`}
          min={20}
          max={86}
          step={1}
          value={state.titleSize}
          onChange={(v) => onUpdate({ titleSize: v })}
        />

        <SliderField
          label="Spasi Huruf (Tracking)"
          valueLabel={`${state.titleLetterSpacing.toFixed(2)} em`}
          min={0}
          max={0.32}
          step={0.01}
          value={state.titleLetterSpacing}
          onChange={(v) => onUpdate({ titleLetterSpacing: v })}
        />

        <SliderField
          label="Posisi Vertikal Teks"
          valueLabel={`${state.textOffsetY > 0 ? "+" : ""}${state.textOffsetY}%`}
          min={-30}
          max={30}
          step={1}
          value={state.textOffsetY}
          onChange={(v) => onUpdate({ textOffsetY: v })}
        />
      </CollapsibleSection>

      {/* Logo & Emblem */}
      <CollapsibleSection
        title="Logo & Emblem"
        subtitle="Tampil konsisten di semua mode visualizer"
        icon={<ImageIcon className="h-3.5 w-3.5" />}
        defaultOpen={true}
        bodyClassName="space-y-3.5"
      >
        <input
          ref={logoInputRef}
          type="file"
          accept=".png,.jpg,.jpeg,.webp,.svg,image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadLogo(file);
            e.target.value = "";
          }}
        />

        <button
          type="button"
          onClick={() => logoInputRef.current?.click()}
          className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md border border-zinc-700/80 bg-zinc-950 px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-800"
        >
          <Upload className="h-3.5 w-3.5 text-amber-400" />
          <span>{logoName ? "Ganti Logo (.PNG)" : "Upload Logo Transparan (.PNG)"}</span>
        </button>

        {logoName ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-zinc-800 bg-zinc-950/70 px-2.5 py-1.5 text-[11px] text-zinc-300">
            <span className="truncate">{logoName}</span>
            <button
              type="button"
              aria-label="Hapus logo kustom"
              title="Kembali ke logo default TY"
              onClick={onClearLogo}
              className="text-zinc-500 transition-colors hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 rounded-md border border-zinc-800/90 bg-zinc-950/70 px-2.5 py-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-amber-500/35 bg-white">
              <img
                src={DEFAULT_LOGO_URL}
                alt="Logo Default TY"
                className="h-full w-full object-contain p-0.5"
              />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[11px] font-medium text-zinc-200">
                Logo Default: Monogram TY
              </div>
              <div className="text-[10px] text-zinc-500">
                Unggah logo sendiri kapan saja untuk mengganti
              </div>
            </div>
          </div>
        )}

        <label className="flex items-center justify-between gap-2 rounded-md border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-2 text-xs text-zinc-300">
          <div>
            <span className="block font-medium">Tampilkan Emblem di Semua Mode</span>
            <span className="block text-[10px] text-zinc-500">
              Menampilkan monogram jika logo belum diunggah
            </span>
          </div>
          <input
            type="checkbox"
            checked={state.showCenterEmblem !== false}
            onChange={(e) => onUpdate({ showCenterEmblem: e.target.checked })}
            className="h-4 w-4 accent-amber-500"
          />
        </label>

        <div>
          <span className="mb-1.5 block text-[11px] text-zinc-400">Posisi Logo</span>
          <div className="grid grid-cols-2 gap-1.5">
            {LOGO_PLACEMENTS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={state.logoPlacement === p.id}
                onClick={() => onUpdate({ logoPlacement: p.id })}
                className={`rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                  state.logoPlacement === p.id
                    ? "border-amber-500/70 bg-zinc-800 text-amber-200"
                    : "border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-[11px] text-zinc-400">Bentuk Bingkai</span>
          <div className="grid grid-cols-3 gap-1 rounded-md border border-zinc-800 bg-zinc-950 p-0.5">
            {LOGO_SHAPES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={state.logoShape === s.id}
                onClick={() => onUpdate({ logoShape: s.id })}
                className={`rounded py-1.5 text-[11px] font-medium transition-colors ${
                  state.logoShape === s.id
                    ? "bg-zinc-800 text-amber-200"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <SliderField
          label="Ukuran Logo"
          valueLabel={`${state.logoSize} px`}
          min={60}
          max={260}
          step={2}
          value={state.logoSize}
          onChange={(v) => onUpdate({ logoSize: v })}
        />

        <PositionOffsetControls
          title="Posisi Geser Logo"
          offsetX={state.logoOffsetX ?? 0}
          offsetY={state.logoOffsetY ?? 0}
          onChangeX={(v) => onUpdate({ logoOffsetX: v })}
          onChangeY={(v) => onUpdate({ logoOffsetY: v })}
          onReset={() => onUpdate({ logoOffsetX: 0, logoOffsetY: 0 })}
          testIdPrefix="logo"
          centerHint={
            state.logoPlacement === "center"
              ? "0% menempatkan logo tepat di tengah layar."
              : "Geser halus dari sudut yang dipilih; klik Pusatkan untuk mengembalikan ke 0%."
          }
        />

        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={state.logoGlow}
              onChange={(e) => onUpdate({ logoGlow: e.target.checked })}
              className="h-4 w-4 accent-amber-500"
            />
            <span>Efek Glow Logo</span>
          </label>
          {state.logoGlow && (
            <input
              type="color"
              value={state.logoGlowColor}
              onChange={(e) => onUpdate({ logoGlowColor: e.target.value })}
              className="h-7 w-12 cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5"
            />
          )}
        </div>
      </CollapsibleSection>
    </div>
  );
}
