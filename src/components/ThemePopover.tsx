import { useEffect, useRef, useState } from "react";
import { Check, Moon, Palette, Sun } from "lucide-react";
import { THEME_ACCENTS } from "../constants/themes";
import type { ThemeAccentId, ThemeMode } from "../types/studio";

interface ThemePopoverProps {
  themeMode: ThemeMode;
  themeAccent: ThemeAccentId;
  onChangeMode: (mode: ThemeMode) => void;
  onChangeAccent: (accent: ThemeAccentId) => void;
}

export function ThemePopover({
  themeMode,
  themeAccent,
  onChangeMode,
  onChangeAccent,
}: ThemePopoverProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const activeAccent = THEME_ACCENTS.find((a) => a.id === themeAccent) ?? THEME_ACCENTS[0];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        title="Tema & Warna Aplikasi"
        aria-label="Pilih tema dan warna"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-7.5 items-center gap-1 whitespace-nowrap rounded-md border border-zinc-800 bg-zinc-900 px-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:h-8.5 sm:gap-1.5 sm:px-2.5"
      >
        <Palette className="h-3.5 w-3.5 text-amber-400" />
        <span
          className="h-2 w-2 rounded-full border border-white/25 sm:h-2.5 sm:w-2.5"
          style={{ backgroundColor: activeAccent.swatch }}
        />
        <span className="hidden sm:inline lg:hidden 2xl:inline">Tema</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Pengaturan tema dan warna"
          className="fixed inset-x-3 top-auto z-50 mt-2 rounded-xl border border-zinc-800 bg-[#111116] p-3.5 shadow-2xl shadow-black/50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 sm:mt-0 sm:w-72"
        >
          {/* Mode Gelap / Terang */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold text-zinc-300">Mode Tampilan</span>
            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 p-1">
              <button
                type="button"
                aria-pressed={themeMode === "dark"}
                onClick={() => onChangeMode("dark")}
                className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors ${
                  themeMode === "dark"
                    ? "bg-zinc-800 text-amber-200"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>Gelap</span>
              </button>
              <button
                type="button"
                aria-pressed={themeMode === "light"}
                onClick={() => onChangeMode("light")}
                className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors ${
                  themeMode === "light"
                    ? "bg-zinc-800 text-amber-200"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>Terang</span>
              </button>
            </div>
          </div>

          {/* 14 Pilihan Warna Tema */}
          <div className="mt-3.5 space-y-2 border-t border-zinc-800/80 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-zinc-300">
                Warna Tema ({THEME_ACCENTS.length})
              </span>
              <span className="text-[10px] font-medium text-amber-200">{activeAccent.name}</span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {THEME_ACCENTS.map((accent) => {
                const selected = accent.id === themeAccent;
                return (
                  <button
                    key={accent.id}
                    type="button"
                    title={accent.name}
                    aria-label={`Warna tema ${accent.name}`}
                    aria-pressed={selected}
                    onClick={() => onChangeAccent(accent.id)}
                    style={{ backgroundColor: accent.swatch }}
                    className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                      selected ? "scale-110 border-white shadow-md" : "border-transparent"
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5 stroke-[3] text-white drop-shadow" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
