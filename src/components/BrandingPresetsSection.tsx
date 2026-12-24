import { useState } from "react";
import { BookmarkPlus, Check, Image as ImageIcon, RefreshCw, Trash2 } from "lucide-react";
import { countActiveSocialAccounts } from "../utils/brandingPresets";
import type { SavedBrandingPreset } from "../utils/studioStorage";
import { CollapsibleSection } from "./CollapsibleSection";

interface BrandingPresetsSectionProps {
  presets: SavedBrandingPreset[];
  currentArtistName: string;
  hasCustomLogo: boolean;
  onSavePreset: (name: string) => Promise<boolean>;
  onApplyPreset: (id: string) => Promise<void>;
  onOverwritePreset: (id: string, name: string) => Promise<void>;
  onDeletePreset: (id: string) => Promise<void>;
}

export function BrandingPresetsSection({
  presets,
  currentArtistName,
  hasCustomLogo,
  onSavePreset,
  onApplyPreset,
  onOverwritePreset,
  onDeletePreset,
}: BrandingPresetsSectionProps) {
  const [nameInput, setNameInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = async () => {
    const trimmed = nameInput.trim() || currentArtistName.trim() || "Branding Baru";
    setErrorMsg(null);
    setSaving(true);
    try {
      const ok = await onSavePreset(trimmed);
      if (ok) setNameInput("");
    } catch {
      setErrorMsg("Gagal menyimpan preset branding di browser.");
    } finally {
      setSaving(false);
    }
  };

  const handleApply = async (id: string) => {
    setErrorMsg(null);
    setBusyId(id);
    try {
      await onApplyPreset(id);
    } catch {
      setErrorMsg("Gagal menerapkan preset branding.");
    } finally {
      setBusyId(null);
    }
  };

  const handleOverwrite = async (id: string, name: string) => {
    setErrorMsg(null);
    setBusyId(id);
    try {
      await onOverwritePreset(id, name);
    } catch {
      setErrorMsg("Gagal memperbarui preset branding.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    setBusyId(id);
    try {
      await onDeletePreset(id);
    } catch {
      setErrorMsg("Gagal menghapus preset branding.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <CollapsibleSection
      title="Preset Branding"
      subtitle="Simpan logo, watermark, gaya judul & medsos"
      icon={<BookmarkPlus className="h-3.5 w-3.5" />}
      badge={
        presets.length > 0 ? (
          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-amber-300">
            {presets.length}
          </span>
        ) : undefined
      }
      variant="accent"
      defaultOpen={true}
      bodyClassName="space-y-3"
    >
      <p className="text-[10px] leading-relaxed text-zinc-400">
        Terpisah dari Quick Presets — menerapkan preset branding tidak mengubah mode visualizer, potongan audio, atau lirik lagu.
      </p>

      <div className="flex gap-1.5">
        <input
          type="text"
          value={nameInput}
          aria-label="Nama preset branding baru"
          placeholder={`Contoh: ${currentArtistName || "TY Official"}`}
          onChange={(e) => setNameInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleSave();
            }
          }}
          className="h-8 min-w-0 flex-1 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
        />
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-amber-600 px-3 text-[11px] font-semibold transition-colors hover:bg-amber-500 disabled:opacity-50"
        >
          <BookmarkPlus className="h-3.5 w-3.5" />
          <span>{saving ? "Menyimpan..." : "Simpan"}</span>
        </button>
      </div>

      <div className="text-[10px] text-zinc-500">
        Logo yang disimpan:{" "}
        <span className="text-zinc-300">
          {hasCustomLogo ? "Logo kustom aktif" : "Logo default TY"}
        </span>
      </div>

      {errorMsg && (
        <p className="rounded border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200">
          {errorMsg}
        </p>
      )}

      {presets.length === 0 ? (
        <div className="rounded-md border border-dashed border-zinc-800 bg-zinc-950/50 px-3 py-3 text-center text-[11px] text-zinc-500">
          Belum ada preset branding tersimpan. Atur nama artis, watermark, logo, atau medsos lalu klik Simpan.
        </div>
      ) : (
        <div className="space-y-1.5">
          {presets.map((preset) => {
            const socialCount = countActiveSocialAccounts(preset.config);
            const isBusy = busyId === preset.id;
            return (
              <div
                key={preset.id}
                className="flex flex-col gap-2 rounded-md border border-zinc-800 bg-zinc-950/70 p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-zinc-100">
                      {preset.name}
                    </p>
                    <p className="truncate text-[10px] text-zinc-400">
                      {preset.config.artistName || "Tanpa nama artis"}
                      {socialCount > 0 ? ` · ${socialCount} medsos` : ""}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[9px] text-zinc-400">
                    <ImageIcon className="h-2.5 w-2.5 text-amber-400" />
                    <span>{preset.hasLogo ? "Logo kustom" : "Default TY"}</span>
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    aria-label={`Terapkan branding ${preset.name}`}
                    onClick={() => void handleApply(preset.id)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-amber-500/50 bg-amber-500/15 px-2 py-1 text-[10px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 disabled:opacity-50"
                  >
                    <Check className="h-3 w-3" />
                    <span>Terapkan</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    title="Perbarui dengan pengaturan branding saat ini"
                    aria-label={`Perbarui branding ${preset.name}`}
                    onClick={() => void handleOverwrite(preset.id, preset.name)}
                    className="inline-flex items-center justify-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[10px] text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Timpa</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    title="Hapus preset branding"
                    aria-label={`Hapus branding ${preset.name}`}
                    onClick={() => void handleDelete(preset.id)}
                    className="inline-flex items-center justify-center rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-[10px] text-zinc-400 transition-colors hover:border-red-500/50 hover:text-red-300 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </CollapsibleSection>
  );
}
