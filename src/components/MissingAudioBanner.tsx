import { useRef } from "react";
import { AlertTriangle, Music2, X } from "lucide-react";
import { formatAudioSize, type MissingAudioNotice } from "../utils/projectAudio";

interface MissingAudioBannerProps {
  notice: MissingAudioNotice;
  onSelectAudioFile: (file: File) => void;
  onDismiss: () => void;
}

export function MissingAudioBanner({
  notice,
  onSelectAudioFile,
  onDismiss,
}: MissingAudioBannerProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div
      role="alert"
      data-testid="missing-audio-banner"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-100 sm:px-4"
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div className="min-w-0">
          <p className="leading-snug text-amber-100">{notice.message}</p>
          {(notice.expectedName || notice.expectedSizeBytes) && (
            <p className="mt-0.5 truncate font-mono-num text-[10px] text-amber-200/80">
              {notice.expectedName ? `Referensi: ${notice.expectedName}` : ""}
              {notice.expectedSizeBytes && notice.expectedSizeBytes > 0
                ? `${notice.expectedName ? " · " : ""}${formatAudioSize(notice.expectedSizeBytes)}`
                : ""}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <input
          ref={inputRef}
          type="file"
          accept=".mp3,.wav,.m4a,.ogg,.webm,.flac,audio/*"
          className="hidden"
          data-testid="relink-audio-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onSelectAudioFile(file);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          data-testid="relink-audio-btn"
          onClick={() => inputRef.current?.click()}
          className="inline-flex h-7 items-center gap-1.5 rounded-md bg-amber-500 px-2.5 text-[11px] font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
        >
          <Music2 className="h-3.5 w-3.5" />
          <span>Pilih Ulang File Audio</span>
        </button>
        <button
          type="button"
          aria-label="Tutup peringatan audio"
          onClick={onDismiss}
          className="rounded p-1 text-amber-200/75 transition-colors hover:bg-amber-500/20 hover:text-amber-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
