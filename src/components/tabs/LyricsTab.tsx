import { useState } from "react";
import {
  Check,
  Code2,
  Crosshair,
  Download,
  ListMusic,
  Loader2,
  Minus,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { FONT_OPTIONS, LYRIC_ANIMATIONS } from "../../constants/presets";
import type {
  FontOption,
  LyricLine,
  LyricPosition,
  LyricWordMode,
  StudioState,
} from "../../types/studio";
import {
  findActiveLyricIndex,
  formatLrcTimestamp,
  hasWordLevelTimestamps,
  isLyricLineActiveWindow,
  stripToPlainText,
} from "../../utils/lrc";
import { CollapsibleSection } from "../CollapsibleSection";
import { SliderField } from "./VisualTab";

interface LyricsTabProps {
  state: StudioState;
  lyrics: LyricLine[];
  rawLyricsText: string;
  currentTime: number;
  vocalLevel: number;
  hasUploadedAudio: boolean;
  aiStatus: "idle" | "converting" | "analyzing" | "success" | "error";
  aiMessage: string | null;
  onUpdate: (patch: Partial<StudioState>) => void;
  onRawLyricsChange: (text: string) => void;
  onApplyRawLyrics: () => void;
  onApplyPlainLyrics: (plainText: string) => void;
  onShiftLine: (id: string, delta: number) => void;
  onTapSyncLine: (id: string) => void;
  onDeleteLine: (id: string) => void;
  onEditLineText: (id: string, nextText: string) => void;
  onGlobalOffset: (offset: number) => void;
  onSeekToLine: (time: number) => void;
  onDownloadLrc: () => void;
  onRunAiSync: (mode: "transcribe" | "guided", wordLevel: boolean) => void;
}

const WORD_MODES: Array<{ id: LyricWordMode; label: string; desc: string }> = [
  { id: "highlight", label: "Sorot", desc: "Terangi kata saat dinyanyikan" },
  { id: "reveal", label: "Muncul", desc: "Sembunyi hingga suara tiba" },
  { id: "bounce", label: "Bounce", desc: "Kata terangkat mengikuti vokal" },
];

const POSITIONS: Array<{ id: LyricPosition; label: string }> = [
  { id: "top", label: "Atas" },
  { id: "center", label: "Tengah" },
  { id: "bottom", label: "Bawah" },
];

export function LyricsTab({
  state,
  lyrics,
  rawLyricsText,
  currentTime,
  vocalLevel,
  hasUploadedAudio,
  aiStatus,
  aiMessage,
  onUpdate,
  onRawLyricsChange,
  onApplyRawLyrics,
  onApplyPlainLyrics,
  onShiftLine,
  onTapSyncLine,
  onDeleteLine,
  onEditLineText,
  onGlobalOffset,
  onSeekToLine,
  onDownloadLrc,
  onRunAiSync,
}: LyricsTabProps) {
  const [aiMode, setAiMode] = useState<"transcribe" | "guided">("transcribe");
  const [aiWordLevel, setAiWordLevel] = useState<boolean>(true);
  const [editorView, setEditorView] = useState<"lines" | "raw">("lines");
  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState<string>("");
  const [plainLyricsDraft, setPlainLyricsDraft] = useState<string>("");

  const activeIdx = findActiveLyricIndex(lyrics, currentTime);
  const isShowingNow =
    state.showLyrics &&
    activeIdx >= 0 &&
    (!state.lyricHideBeforeVoice || isLyricLineActiveWindow(lyrics, activeIdx, currentTime));
  const activeLine = isShowingNow ? lyrics[activeIdx] : null;
  const isAiBusy = aiStatus === "converting" || aiStatus === "analyzing";
  const hasManualText = stripToPlainText(rawLyricsText).length > 0;
  const plainLineCount = plainLyricsDraft
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean).length;
  const unsetCount = lyrics.filter((l) => l.timeUnset).length;
  const wordTagged = hasWordLevelTimestamps(lyrics);
  const vocalPct = Math.round(Math.max(0, Math.min(1, vocalLevel)) * 100);
  const gatePct = Math.round(Math.max(0, Math.min(1, state.lyricVocalGate)) * 100);

  const startEditLine = (line: LyricLine) => {
    setEditingLineId(line.id);
    setEditingDraft(line.text);
  };

  const commitEditLine = (id: string) => {
    const trimmed = editingDraft.trim();
    if (trimmed) {
      onEditLineText(id, trimmed);
    }
    setEditingLineId(null);
    setEditingDraft("");
  };

  return (
    <div className="space-y-3">
      {/* AI Auto-Sync Panel */}
      <CollapsibleSection
        title="AI Auto-Sync & Transkripsi"
        subtitle="Timestamp otomatis dengan Gemini AI"
        icon={<Sparkles className="h-3.5 w-3.5" />}
        variant="accent"
        defaultOpen={true}
        bodyClassName="space-y-3"
      >

        <div className="grid grid-cols-2 gap-1 rounded-md border border-zinc-800 bg-zinc-950 p-0.5">
          <button
            type="button"
            disabled={isAiBusy}
            aria-pressed={aiMode === "transcribe"}
            onClick={() => setAiMode("transcribe")}
            className={`rounded py-1.5 text-[11px] font-medium transition-colors ${
              aiMode === "transcribe"
                ? "bg-zinc-800 text-amber-200"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Transkripsi Otomatis
          </button>
          <button
            type="button"
            disabled={isAiBusy}
            aria-pressed={aiMode === "guided"}
            onClick={() => setAiMode("guided")}
            className={`rounded py-1.5 text-[11px] font-medium transition-colors ${
              aiMode === "guided"
                ? "bg-zinc-800 text-amber-200"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Guided Sync
          </button>
        </div>

        <label className="flex items-center justify-between gap-2 text-[11px] text-zinc-300">
          <span>Timestamp Per Kata (Enhanced LRC)</span>
          <input
            type="checkbox"
            checked={aiWordLevel}
            disabled={isAiBusy}
            onChange={(e) => setAiWordLevel(e.target.checked)}
            className="h-3.5 w-3.5 accent-amber-500"
          />
        </label>

        <button
          type="button"
          disabled={isAiBusy}
          onClick={() => onRunAiSync(aiMode, aiWordLevel)}
          className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-amber-600 px-3 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isAiBusy ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>
                {aiStatus === "converting"
                  ? "Mengonversi audio..."
                  : "Menganalisis vokal dengan Gemini AI..."}
              </span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {aiMode === "guided"
                  ? "Sinkronkan Lirik Saya dengan AI"
                  : "Transkripsi Otomatis dengan AI"}
              </span>
            </>
          )}
        </button>

        {!hasUploadedAudio && aiStatus === "idle" && (
          <p className="text-[11px] text-zinc-400">
            Unggah file audio (.mp3, .wav, .m4a, .ogg) untuk mengaktifkan analisis AI.
          </p>
        )}

        {aiMode === "guided" && !hasManualText && aiStatus === "idle" && (
          <p className="text-[11px] text-amber-300/80">
            Tempelkan teks lirik Anda di kotak bawah terlebih dahulu untuk mode Guided Sync.
          </p>
        )}

        {aiMessage && (
          <div
            role="status"
            className={`rounded-md border px-2.5 py-1.5 text-[11px] ${
              aiStatus === "error"
                ? "border-red-500/40 bg-red-500/10 text-red-200"
                : aiStatus === "success"
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                  : "border-zinc-700 bg-zinc-900 text-zinc-300"
            }`}
          >
            {aiMessage}
          </div>
        )}
      </CollapsibleSection>

      {/* Per-Word Vocal Sensitivity & Strict Gating */}
      <CollapsibleSection
        title="Sensitivitas Lirik Per Kata"
        subtitle="Reaktif vokal & sembunyikan saat intro"
        badge={
          wordTagged ? (
            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-num text-[10px] text-amber-300">
              LRC+
            </span>
          ) : undefined
        }
        defaultOpen={false}
        bodyClassName="space-y-3"
      >

        <div className="space-y-2.5">
          <label className="flex items-start justify-between gap-2 text-xs text-zinc-300">
            <div>
              <span className="block">Sembunyikan Sebelum Suara Penyanyi</span>
              <span className="block text-[10px] text-zinc-500">
                Lirik tidak muncul saat intro atau jeda vokal
              </span>
            </div>
            <input
              type="checkbox"
              aria-label="Sembunyikan lirik sebelum suara penyanyi"
              checked={state.lyricHideBeforeVoice}
              onChange={(e) => onUpdate({ lyricHideBeforeVoice: e.target.checked })}
              className="mt-0.5 h-4 w-4 shrink-0 accent-amber-500"
            />
          </label>

          <label className="flex items-start justify-between gap-2 text-xs text-zinc-300">
            <div>
              <span className="block">Aktifkan Reaktif Per Kata</span>
              <span className="block text-[10px] text-zinc-500">
                Sinkronkan sorotan kata dengan suara penyanyi
              </span>
            </div>
            <input
              type="checkbox"
              aria-label="Aktifkan reaktif lirik per kata"
              checked={state.lyricWordSync}
              onChange={(e) => onUpdate({ lyricWordSync: e.target.checked })}
              className="mt-0.5 h-4 w-4 shrink-0 accent-amber-500"
            />
          </label>
        </div>

        {state.lyricWordSync && (
          <div className="space-y-3 rounded-md border border-zinc-800/90 bg-zinc-950/70 p-2.5">
            <div>
              <span className="mb-1.5 block text-[11px] text-zinc-400">
                Gaya Kemunculan Kata
              </span>
              <div className="grid grid-cols-3 gap-1">
                {WORD_MODES.map((m) => {
                  const active = state.lyricWordMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      title={m.desc}
                      aria-pressed={active}
                      onClick={() => onUpdate({ lyricWordMode: m.id })}
                      className={`rounded border py-1.5 text-[11px] font-medium transition-colors ${
                        active
                          ? "border-amber-500/70 bg-amber-500/15 text-amber-200"
                          : "border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <SliderField
              label="Sensitivitas Vokal Per Kata"
              valueLabel={`${state.lyricVocalSensitivity.toFixed(2)}×`}
              min={0.2}
              max={2.5}
              step={0.05}
              value={state.lyricVocalSensitivity}
              onChange={(v) => onUpdate({ lyricVocalSensitivity: v })}
            />

            <SliderField
              label="Ambang Gate Vokal"
              valueLabel={`${gatePct}%`}
              min={0}
              max={0.45}
              step={0.01}
              value={state.lyricVocalGate}
              onChange={(v) => onUpdate({ lyricVocalGate: v })}
            />

            {/* Live Vocal Signal Meter with Gate Marker */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] text-zinc-400">
                <span>Sinyal Vokal (300–3400 Hz)</span>
                <span className="font-mono-num text-zinc-300">{vocalPct}%</span>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-amber-500 transition-[width] duration-75"
                  style={{ width: `${vocalPct}%` }}
                />
                <div
                  aria-hidden="true"
                  className="absolute top-0 h-full w-0.5 bg-zinc-100"
                  style={{ left: `${gatePct}%` }}
                />
              </div>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span>Tema Latar Lirik</span>
            <div className="grid grid-cols-2 gap-1 rounded-md border border-zinc-800 bg-zinc-950 p-0.5">
              {(["dark", "light"] as const).map((theme) => {
                const active = (state.lyricBackdropTheme ?? "dark") === theme;
                return (
                  <button
                    key={theme}
                    type="button"
                    aria-pressed={active}
                    data-testid={`lyric-backdrop-${theme}`}
                    onClick={() => onUpdate({ lyricBackdropTheme: theme })}
                    className={`rounded px-2.5 py-1 text-[10px] font-medium transition-colors ${
                      active
                        ? "bg-zinc-800 text-amber-200"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {theme === "dark" ? "Gelap" : "Terang"}
                  </button>
                );
              })}
            </div>
          </div>

          <SliderField
            label={`Opasitas Latar ${state.lyricBackdropTheme === "light" ? "Terang" : "Gelap"} Lirik`}
            valueLabel={`${Math.round(state.lyricBackdropOpacity * 100)}%`}
            min={0}
            max={0.85}
            step={0.05}
            value={state.lyricBackdropOpacity}
            onChange={(v) => onUpdate({ lyricBackdropOpacity: v })}
          />
        </div>

        <label className="flex items-center justify-between gap-2 text-xs text-zinc-300">
          <span>Pratinjau Baris Berikutnya</span>
          <input
            type="checkbox"
            checked={state.lyricShowNextLine}
            onChange={(e) => onUpdate({ lyricShowNextLine: e.target.checked })}
            className="h-4 w-4 accent-amber-500"
          />
        </label>
      </CollapsibleSection>

      {/* Line-by-Line Lyric Display & Editor */}
      <CollapsibleSection
        title="Daftar Lirik"
        subtitle="Edit per baris atau kode .LRC"
        icon={<ListMusic className="h-3.5 w-3.5" />}
        badge={
          <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono-num text-[10px] text-zinc-300">
            {lyrics.length}
          </span>
        }
        rightSlot={
          <label className="flex items-center gap-1.5 text-[11px] text-zinc-400">
            <input
              type="checkbox"
              checked={state.showLyrics}
              onChange={(e) => onUpdate({ showLyrics: e.target.checked })}
              className="h-3.5 w-3.5 accent-amber-500"
            />
            <span>Tampil</span>
          </label>
        }
        defaultOpen={true}
        bodyClassName="space-y-3"
      >

        {/* View Toggle: Line-by-Line vs Raw .LRC */}
        <div className="grid grid-cols-2 gap-1 rounded-md border border-zinc-800 bg-zinc-950 p-0.5">
          <button
            type="button"
            aria-pressed={editorView === "lines"}
            onClick={() => setEditorView("lines")}
            className={`inline-flex items-center justify-center gap-1.5 rounded py-1.5 text-[11px] font-medium transition-colors ${
              editorView === "lines"
                ? "bg-zinc-800 text-amber-200"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <ListMusic className="h-3.5 w-3.5" />
            <span>Per Baris</span>
          </button>
          <button
            type="button"
            aria-pressed={editorView === "raw"}
            onClick={() => setEditorView("raw")}
            className={`inline-flex items-center justify-center gap-1.5 rounded py-1.5 text-[11px] font-medium transition-colors ${
              editorView === "raw"
                ? "bg-zinc-800 text-amber-200"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Kode .LRC</span>
          </button>
        </div>

        {/* Live Single-Line Active Indicator matching the video canvas */}
        <div
          data-testid="active-lyric-banner"
          className="rounded-md border border-amber-500/30 bg-zinc-950/90 px-3 py-2"
        >
          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <span>Sedang tayang di video</span>
            {activeLine ? (
              <span className="font-mono-num text-amber-300">
                Baris {String(activeIdx + 1).padStart(2, "0")} / {String(lyrics.length).padStart(2, "0")}
              </span>
            ) : (
              <span className="font-mono-num text-zinc-500">Menunggu vokal</span>
            )}
          </div>
          <p
            className={`mt-1 truncate text-xs font-medium ${
              activeLine ? "text-amber-100" : "italic text-zinc-500"
            }`}
          >
            {activeLine ? activeLine.text : "Lirik disembunyikan sebelum suara penyanyi masuk."}
          </p>
        </div>

        {editorView === "lines" ? (
          <div className="space-y-2.5">
            {/* Full-Song Plain Lyrics Input (without timestamps) */}
            <div className="space-y-2 rounded-md border border-zinc-800 bg-zinc-950/75 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-zinc-200">
                  Input Lirik Utuh (Tanpa Waktu)
                </span>
                <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono-num text-[10px] text-zinc-300">
                  {plainLineCount} baris
                </span>
              </div>
              <textarea
                rows={4}
                value={plainLyricsDraft}
                data-testid="plain-lyrics-input"
                onChange={(e) => setPlainLyricsDraft(e.target.value)}
                placeholder={"Tempel lirik lagu utuh tanpa timestamp:\nBaris pertama lagu\nBaris kedua lagu\nBaris ketiga lagu"}
                className="studio-scroll w-full rounded-md border border-zinc-800 bg-zinc-950 p-2 text-[11px] leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] leading-tight text-zinc-500">
                  Otomatis dibagi per baris; timestamp dipilih manual di daftar bawah.
                </span>
                <button
                  type="button"
                  disabled={plainLineCount === 0}
                  data-testid="apply-plain-lyrics-btn"
                  onClick={() => {
                    onApplyPlainLyrics(plainLyricsDraft);
                    setPlainLyricsDraft("");
                  }}
                  className="shrink-0 rounded-md border border-amber-500/50 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 transition-colors hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Terapkan per Baris
                </button>
              </div>
            </div>

            {unsetCount > 0 && (
              <div
                data-testid="unset-lyrics-summary"
                className="flex items-center justify-between rounded-md border border-amber-500/30 bg-amber-500/[0.07] px-2.5 py-1.5 text-[10px] text-amber-200"
              >
                <span>{unsetCount} baris belum ditentukan waktunya</span>
                <span className="font-medium text-amber-300">Klik Set Waktu</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={lyrics.length === 0}
                  onClick={() => onGlobalOffset(-1.0)}
                  title="Geser semua timestamp -1.0 detik"
                  className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-1 font-mono-num text-[10px] text-zinc-300 transition-colors hover:border-zinc-600 hover:text-zinc-100 disabled:opacity-40"
                >
                  -1.0s
                </button>
                <button
                  type="button"
                  disabled={lyrics.length === 0}
                  onClick={() => onGlobalOffset(1.0)}
                  title="Geser semua timestamp +1.0 detik"
                  className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-1 font-mono-num text-[10px] text-zinc-300 transition-colors hover:border-zinc-600 hover:text-zinc-100 disabled:opacity-40"
                >
                  +1.0s
                </button>
              </div>
              <button
                type="button"
                disabled={lyrics.length === 0}
                onClick={onDownloadLrc}
                className="inline-flex h-7 items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 text-[11px] font-medium text-amber-200 transition-colors hover:bg-zinc-800 disabled:opacity-40"
              >
                <Download className="h-3 w-3" />
                <span>Unduh .LRC</span>
              </button>
            </div>

            {lyrics.length === 0 ? (
              <p className="rounded-md border border-dashed border-zinc-800 py-6 text-center text-xs text-zinc-500">
                Belum ada baris lirik. Tempel lirik utuh di atas, impor .lrc, atau jalankan Transkripsi AI.
              </p>
            ) : (
              <div
                data-testid="lyric-lines-list"
                className="studio-scroll max-h-96 space-y-1.5 overflow-y-auto pr-1"
              >
                {lyrics.map((line, index) => {
                  const isActive = isShowingNow && index === activeIdx;
                  const isEditing = editingLineId === line.id;
                  const isUnset = Boolean(line.timeUnset);
                  return (
                    <div
                      key={line.id}
                      data-testid="lyric-row"
                      aria-current={isActive ? "true" : undefined}
                      className={`rounded-md border p-2 transition-colors ${
                        isActive
                          ? "border-amber-500/80 border-l-2 bg-amber-500/12"
                          : isUnset
                            ? "border-dashed border-zinc-700/90 bg-zinc-900/40 hover:border-amber-500/50"
                            : "border-zinc-800/90 bg-zinc-900/50 hover:border-zinc-700"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span
                          className={`mt-0.5 shrink-0 font-mono-num text-[10px] font-semibold ${
                            isActive ? "text-amber-300" : "text-zinc-500"
                          }`}
                        >
                          {String(index + 1).padStart(2, "0")}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            {isUnset ? (
                              <span className="inline-flex items-center gap-1.5">
                                <span className="font-mono-num text-[11px] font-medium text-zinc-500">
                                  [--:--.--]
                                </span>
                                <span
                                  data-testid="lyric-unset-badge"
                                  className="rounded border border-amber-500/35 bg-amber-500/12 px-1 py-px text-[9px] font-semibold text-amber-300"
                                >
                                  Belum diatur
                                </span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onSeekToLine(line.time)}
                                title="Lompat ke waktu baris ini"
                                className="font-mono-num text-[11px] font-medium text-amber-300 hover:text-amber-200 hover:underline"
                              >
                                [{formatLrcTimestamp(line.time)}]
                              </button>
                            )}
                            <div className="flex items-center gap-0.5">
                              {!isEditing && (
                                <button
                                  type="button"
                                  aria-label={`Edit baris ${index + 1}`}
                                  onClick={() => startEditLine(line)}
                                  className="shrink-0 p-1 text-zinc-500 transition-colors hover:text-amber-200"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                aria-label={`Hapus baris "${line.text}"`}
                                onClick={() => onDeleteLine(line.id)}
                                className="shrink-0 p-1 text-zinc-500 transition-colors hover:text-red-400"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>

                          {isEditing ? (
                            <div className="mt-1 flex items-center gap-1">
                              <input
                                type="text"
                                autoFocus
                                value={editingDraft}
                                onChange={(e) => setEditingDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") commitEditLine(line.id);
                                  if (e.key === "Escape") {
                                    setEditingLineId(null);
                                    setEditingDraft("");
                                  }
                                }}
                                aria-label={`Teks baris ${index + 1}`}
                                className="h-7 min-w-0 flex-1 rounded border border-amber-500/60 bg-zinc-950 px-2 text-xs text-zinc-100 focus:outline-none"
                              />
                              <button
                                type="button"
                                aria-label="Simpan baris"
                                onClick={() => commitEditLine(line.id)}
                                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label="Batal edit baris"
                                onClick={() => {
                                  setEditingLineId(null);
                                  setEditingDraft("");
                                }}
                                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSeekToLine(line.time)}
                              className="mt-0.5 block w-full break-words text-left text-xs leading-snug text-zinc-100"
                            >
                              {line.text}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-2 flex items-center gap-1 pl-5">
                        <button
                          type="button"
                          aria-label={`Geser baris ${index + 1} mundur 0.5 detik`}
                          onClick={() => onShiftLine(line.id, -0.5)}
                          className="inline-flex h-6 items-center gap-0.5 rounded border border-zinc-700/80 bg-zinc-950 px-1.5 font-mono-num text-[10px] text-zinc-300 transition-colors hover:border-zinc-500"
                        >
                          <Minus className="h-2.5 w-2.5" />
                          <span>0.5s</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Geser baris ${index + 1} maju 0.5 detik`}
                          onClick={() => onShiftLine(line.id, 0.5)}
                          className="inline-flex h-6 items-center gap-0.5 rounded border border-zinc-700/80 bg-zinc-950 px-1.5 font-mono-num text-[10px] text-zinc-300 transition-colors hover:border-zinc-500"
                        >
                          <Plus className="h-2.5 w-2.5" />
                          <span>0.5s</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Tap to Sync baris ${index + 1}`}
                          onClick={() => onTapSyncLine(line.id)}
                          className={`ml-auto inline-flex h-6 items-center gap-1 rounded border px-2 text-[10px] font-medium transition-colors ${
                            isUnset
                              ? "border-amber-500/70 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30"
                              : "border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20"
                          }`}
                        >
                          <Crosshair className="h-2.5 w-2.5" />
                          <span>{isUnset ? "Set Waktu" : "Tap to Sync"}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <p className="text-[10px] leading-relaxed text-zinc-500">
              Klik baris untuk melompat ke detik lagu. Pada video, hanya 1 baris aktif yang tampil mengikuti suara penyanyi.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <textarea
              rows={7}
              value={rawLyricsText}
              onChange={(e) => onRawLyricsChange(e.target.value)}
              placeholder={"Tempel lirik biasa atau format .lrc:\n[00:12.00] Lampu kota meredup\n[00:17.50] Menyisakan bayangmu"}
              className="studio-scroll w-full rounded-md border border-zinc-800 bg-zinc-950 p-2.5 font-mono-num text-[11px] leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
            />
            <p className="text-[10px] leading-relaxed text-zinc-500">
              Teks paragraf panjang otomatis dipecah menjadi baris-baris kalimat pendek saat diterapkan.
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onApplyRawLyrics();
                  setEditorView("lines");
                }}
                className="h-8 flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800"
              >
                Terapkan & Lihat Per Baris
              </button>
              <button
                type="button"
                disabled={lyrics.length === 0}
                onClick={onDownloadLrc}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-amber-200 transition-colors hover:bg-zinc-800 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                <span>.LRC</span>
              </button>
            </div>
          </div>
        )}
      </CollapsibleSection>

      {/* Lyric Styling */}
      <CollapsibleSection
        title="Tampilan Lirik"
        subtitle="Posisi, animasi karaoke & font"
        defaultOpen={false}
        bodyClassName="space-y-3"
      >

        <div>
          <span className="mb-1.5 block text-[11px] text-zinc-400">Posisi Layar</span>
          <div className="grid grid-cols-3 gap-1 rounded-md border border-zinc-800 bg-zinc-950 p-0.5">
            {POSITIONS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={state.lyricPosition === p.id}
                onClick={() => onUpdate({ lyricPosition: p.id })}
                className={`rounded py-1.5 text-[11px] font-medium transition-colors ${
                  state.lyricPosition === p.id
                    ? "bg-zinc-800 text-amber-200"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] text-zinc-400">Animasi Transisi</span>
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono-num text-[10px] text-amber-300">
              {LYRIC_ANIMATIONS.length}
            </span>
          </div>
          <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
            {LYRIC_ANIMATIONS.map((a) => {
              const active = state.lyricAnimation === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdate({ lyricAnimation: a.id })}
                  className={`rounded-md border px-2 py-1.5 text-left transition-colors ${
                    active
                      ? "border-amber-500/70 bg-amber-500/12 text-amber-200"
                      : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
                  }`}
                >
                  <div className="text-[11px] font-medium leading-tight">{a.label}</div>
                  <div className="mt-0.5 line-clamp-1 text-[10px] leading-tight text-zinc-500">
                    {a.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {(state.lyricAnimation === "scroll_up" || state.lyricAnimation === "credit_roll") && (
          <p className="rounded-md border border-amber-500/25 bg-amber-500/[0.06] px-2.5 py-2 text-[11px] leading-relaxed text-amber-200">
            {state.lyricAnimation === "scroll_up"
              ? "Mode Scroll Naik menampilkan beberapa baris sekaligus yang bergulir halus dari bawah ke atas mengikuti timestamp lagu."
              : "Mode Kredit Film menggulir lirik secara kontinu dari bawah ke atas seperti kredit penutup bioskop."}
          </p>
        )}

        {state.lyricAnimation === "karaoke" && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-amber-500/30 bg-amber-500/[0.06] px-2.5 py-2">
            <div>
              <span className="block text-[11px] font-medium text-amber-200">
                Warna Sorotan Karaoke
              </span>
              <span className="block text-[10px] text-zinc-400">
                Warna sapuan aktif kiri ke kanan
              </span>
            </div>
            <input
              type="color"
              aria-label="Warna Sorotan Karaoke"
              value={state.karaokeHighlightColor}
              onChange={(e) => onUpdate({ karaokeHighlightColor: e.target.value })}
              className="h-7 w-12 shrink-0 cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5"
            />
          </div>
        )}

        <label className="block space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-zinc-400">Font Lirik</span>
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono-num text-[10px] text-amber-300">
              {FONT_OPTIONS.length}
            </span>
          </div>
          <select
            value={state.lyricFont}
            onChange={(e) => onUpdate({ lyricFont: e.target.value as FontOption })}
            className="h-9 w-full rounded-md border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-100 focus:border-amber-500 focus:outline-none"
          >
            {FONT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={state.lyricItalic}
              onChange={(e) => onUpdate({ lyricItalic: e.target.checked })}
              className="h-4 w-4 accent-amber-500"
            />
            <span>Gaya Miring (Italic)</span>
          </label>
          <input
            type="color"
            value={state.lyricColor}
            onChange={(e) => onUpdate({ lyricColor: e.target.value })}
            className="h-7 w-12 cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5"
          />
        </div>

        <SliderField
          label="Ukuran Huruf Lirik"
          valueLabel={`${state.lyricSize} px`}
          min={18}
          max={75}
          step={1}
          value={state.lyricSize}
          onChange={(v) => onUpdate({ lyricSize: v })}
        />
      </CollapsibleSection>
    </div>
  );
}
