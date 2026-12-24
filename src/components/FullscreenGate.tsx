import { Maximize2 } from "lucide-react";
import { DEFAULT_LOGO_URL } from "../constants/presets";

interface FullscreenGateProps {
  onEnterFullscreen: () => void;
  fallbackAllowed: boolean;
  onContinueWithoutFullscreen: () => void;
}

export function FullscreenGate({
  onEnterFullscreen,
  fallbackAllowed,
  onContinueWithoutFullscreen,
}: FullscreenGateProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mode layar penuh wajib"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#09090b]/96 px-6 text-center backdrop-blur-md"
    >
      <div className="flex max-w-md flex-col items-center gap-5 rounded-2xl border border-amber-500/30 bg-[#101014] p-8 shadow-2xl shadow-black/80">
        <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-amber-500/40 bg-white shadow-lg">
          <img
            src={DEFAULT_LOGO_URL}
            alt="TY Visualizer Studio"
            className="h-full w-full object-contain p-1.5"
          />
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-semibold tracking-wide text-zinc-100">
            TY Visualizer Studio
          </h2>
          <p className="text-xs leading-relaxed text-zinc-400">
            Aplikasi ini berjalan optimal dalam mode <span className="font-medium text-amber-200">Layar Penuh (Fullscreen)</span> agar ruang editing, kanvas visualizer, dan audio console tampil utuh.
          </p>
        </div>

        <button
          type="button"
          autoFocus
          onClick={onEnterFullscreen}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <Maximize2 className="h-4 w-4" />
          <span>Aktifkan Layar Penuh</span>
        </button>

        {fallbackAllowed && (
          <button
            type="button"
            onClick={onContinueWithoutFullscreen}
            className="text-[11px] text-zinc-500 underline-offset-4 transition-colors hover:text-zinc-300 hover:underline"
          >
            Browser membatasi fullscreen — lanjutkan di jendela ini
          </button>
        )}
      </div>
    </div>
  );
}
