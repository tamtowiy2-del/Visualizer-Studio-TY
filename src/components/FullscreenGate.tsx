import { Lock, Maximize2 } from "lucide-react";
import { DEFAULT_LOGO_URL } from "../constants/presets";

interface FullscreenGateProps {
  onEnterFullscreen: () => void;
  blockedMessage?: string | null;
}

export function FullscreenGate({
  onEnterFullscreen,
  blockedMessage = null,
}: FullscreenGateProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mode layar penuh wajib"
      data-testid="fullscreen-gate"
      onClick={onEnterFullscreen}
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#09090b] px-6 text-center select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-md flex-col items-center gap-5 rounded-2xl border border-amber-500/35 bg-[#101014] p-7 shadow-2xl shadow-black/90 sm:p-8"
      >
        <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-amber-500/40 bg-white shadow-lg">
          <img
            src={DEFAULT_LOGO_URL}
            alt="TY MUSIC STUDIO"
            className="h-full w-full object-contain p-1.5"
          />
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-semibold tracking-wide text-zinc-100">
            TY MUSIC STUDIO
          </h2>
          <p className="text-[11px] font-medium text-amber-300/90">
            Create Music. Tell Stories. Inspire Emotions.
          </p>
          <p className="inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
            <Lock className="h-3.5 w-3.5" />
            <span>Mode Layar Penuh Wajib</span>
          </p>
          <p className="text-xs leading-relaxed text-zinc-300">
            Seluruh halaman aplikasi hanya dapat diakses dalam mode{" "}
            <span className="font-semibold text-amber-200">Layar Penuh (Fullscreen)</span>.
            Sentuh layar atau klik tombol di bawah untuk melanjutkan.
          </p>
        </div>

        {blockedMessage && (
          <p
            data-testid="fullscreen-blocked-msg"
            className="w-full rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] leading-snug text-amber-200"
          >
            {blockedMessage}
          </p>
        )}

        <button
          type="button"
          autoFocus
          data-testid="enter-fullscreen-btn"
          onClick={onEnterFullscreen}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <Maximize2 className="h-4 w-4" />
          <span>Aktifkan Layar Penuh</span>
        </button>

        <p className="text-[11px] leading-relaxed text-zinc-500">
          Di komputer, Anda juga dapat menekan tombol <span className="font-mono text-zinc-300">F11</span> atau <span className="font-mono text-zinc-300">F</span> untuk mengaktifkan layar penuh.
        </p>
      </div>
    </div>
  );
}
