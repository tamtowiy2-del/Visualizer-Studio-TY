import { Maximize2 } from "lucide-react";
import { DEFAULT_LOGO_URL } from "../constants/presets";

interface FullscreenGateProps {
  onEnterFullscreen: () => void;
  fallbackAllowed: boolean;
  onContinueWithoutFullscreen: () => void;
  blockedMessage?: string | null;
}

export function FullscreenGate({
  onEnterFullscreen,
  fallbackAllowed,
  onContinueWithoutFullscreen,
  blockedMessage = null,
}: FullscreenGateProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mode layar penuh wajib"
      data-testid="fullscreen-gate"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#09090b]/96 px-6 text-center backdrop-blur-md"
    >
      <div className="flex max-w-md flex-col items-center gap-5 rounded-2xl border border-amber-500/30 bg-[#101014] p-8 shadow-2xl shadow-black/80">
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
          <p className="text-xs leading-relaxed text-zinc-400">
            Aplikasi ini berjalan optimal dalam mode <span className="font-medium text-amber-200">Layar Penuh (Fullscreen)</span> agar dashboard, kanvas visualizer, dan audio console tampil utuh.
          </p>
        </div>

        {blockedMessage && (
          <p
            data-testid="fullscreen-blocked-msg"
            className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-snug text-amber-200"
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

        {fallbackAllowed && (
          <button
            type="button"
            data-testid="continue-without-fullscreen-btn"
            onClick={onContinueWithoutFullscreen}
            className="text-[11px] text-zinc-400 underline-offset-4 transition-colors hover:text-zinc-200 hover:underline"
          >
            Browser/jendela ini membatasi fullscreen — lanjutkan tanpa layar penuh
          </button>
        )}
      </div>
    </div>
  );
}
