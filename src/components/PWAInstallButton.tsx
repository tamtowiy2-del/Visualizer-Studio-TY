import { useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  onInstalled?: () => void;
}

export function PWAInstallButton({ onInstalled }: PWAInstallButtonProps) {
  const { canInstall, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!canInstall && !isIOS)) {
    return null;
  }

  const handleClick = async () => {
    if (canInstall) {
      const accepted = await install();
      if (accepted) onInstalled?.();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        data-testid="pwa-install-button"
        title={isIOS ? "Tambahkan TY MUSIC STUDIO ke Layar Utama" : "Install TY MUSIC STUDIO ke perangkat"}
        aria-label={isIOS ? "Install di iOS" : "Install Aplikasi"}
        onClick={() => void handleClick()}
        className="inline-flex h-7.5 w-7.5 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-amber-500/40 bg-amber-500/12 px-0 text-xs font-medium text-amber-200 transition-colors hover:border-amber-400 hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 sm:h-8.5 sm:w-auto sm:px-2.5"
      >
        {isIOS ? (
          <Smartphone className="h-3.5 w-3.5 text-amber-300" />
        ) : (
          <Download className="h-3.5 w-3.5 text-amber-300" />
        )}
        <span className="hidden sm:inline">{isIOS ? "Install di iOS" : "Install Aplikasi"}</span>
      </button>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Panduan install di iOS Safari"
          className="fixed inset-0 z-[110] flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-[#121217] p-5 text-left shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  Install TY Studio di iPhone / iPad
                </h3>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Buka aplikasi lebih cepat seperti aplikasi bawaan.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup panduan"
                onClick={() => setShowIOSGuide(false)}
                className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="space-y-3 text-xs text-zinc-300">
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/20 font-mono-num text-[11px] font-semibold text-amber-300">
                  1
                </span>
                <span>
                  Ketuk tombol <strong className="inline-flex items-center gap-1 text-zinc-100">Bagikan <Share className="inline h-3.5 w-3.5 text-amber-300" /></strong> pada bilah bawah Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/20 font-mono-num text-[11px] font-semibold text-amber-300">
                  2
                </span>
                <span>
                  Gulir lalu pilih <strong className="text-zinc-100">Tambahkan ke Layar Utama</strong> (Add to Home Screen).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/20 font-mono-num text-[11px] font-semibold text-amber-300">
                  3
                </span>
                <span>
                  Ketuk <strong className="text-zinc-100">Tambah</strong> di pojok kanan atas untuk menyelesaikan pemasangan.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 h-9 w-full rounded-lg bg-amber-600 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-500"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
}
