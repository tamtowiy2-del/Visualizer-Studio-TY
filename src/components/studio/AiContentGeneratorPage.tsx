import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Film,
  FolderOpen,
  Heart,
  Layers,
  Loader2,
  Music2,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  AiContentInput,
  AiContentResult,
  AiHandoffPayload,
  AiSavedDraft,
} from "../../types/phase2";
import {
  AI_PLATFORMS,
  buildMoodHandoffFromAi,
  buildQuoteHandoffFromAi,
  buildStoryHandoffFromAi,
  formatAiFullTextSummary,
  normalizeAiContentResult,
  validateAiContentInput,
} from "../../utils/aiContentHelpers";
import { analyzeAudioFileHighlights } from "../../utils/autoHighlight";
import { formatTime, stripToPlainText } from "../../utils/lrc";
import { deleteAiDraft, listAiDrafts, saveAiDraft } from "../../utils/phase2Storage";
import type { StudioRouteId } from "../../utils/studioRoutes";

interface AiContentGeneratorPageProps {
  songTitle: string;
  rawLyricsText: string;
  projectAudioFile: File | null;
  projectAudioName: string | null;
  projectAudioDurationSec: number;
  onSendToEmotionalCreator: (payload: AiHandoffPayload) => void;
  onResultChange?: (result: AiContentResult | null) => void;
  onDraftsChange?: (drafts: AiSavedDraft[]) => void;
  onNavigate: (route: StudioRouteId) => void;
  onNotify: (msg: string) => void;
}

type ResultTabId = "analysis" | "quotes" | "video" | "social" | "segment";

const RESULT_TABS: Array<{ id: ResultTabId; label: string }> = [
  { id: "analysis", label: "Song Analysis" },
  { id: "quotes", label: "Emotional Quotes" },
  { id: "video", label: "Video Ideas" },
  { id: "social", label: "Social Captions" },
  { id: "segment", label: "Music Segment" },
];

export function AiContentGeneratorPage({
  songTitle,
  rawLyricsText,
  projectAudioFile,
  projectAudioName,
  projectAudioDurationSec,
  onSendToEmotionalCreator,
  onResultChange,
  onDraftsChange,
  onNavigate,
  onNotify,
}: AiContentGeneratorPageProps) {
  const [input, setInput] = useState<AiContentInput>(() => ({
    songTitle: songTitle || "",
    lyrics: rawLyricsText ? stripToPlainText(rawLyricsText) : "",
    theme: "",
    genre: "Pop Ballad",
    mood: "Melankolis & Reflektif",
    targetPlatform: "TikTok",
    durationSec: projectAudioDurationSec || 0,
    audioName: projectAudioName ?? null,
    hasAudioAnalysis: false,
    audioHighlights: [],
  }));

  const [result, setResult] = useState<AiContentResult | null>(null);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ResultTabId>("analysis");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isAnalyzingAudio, setIsAnalyzingAudio] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [savedDrafts, setSavedDrafts] = useState<AiSavedDraft[]>([]);
  const [showDrafts, setShowDrafts] = useState(false);

  // Sync metadata hints when user opens page without overwriting manual edits
  useEffect(() => {
    setInput((prev) => ({
      ...prev,
      durationSec: projectAudioDurationSec || prev.durationSec,
      audioName: projectAudioName ?? prev.audioName,
    }));
  }, [projectAudioDurationSec, projectAudioName]);

  useEffect(() => {
    void listAiDrafts().then((rows) => {
      setSavedDrafts(rows);
      onDraftsChange?.(rows);
    });
  }, [onDraftsChange]);

  useEffect(() => {
    onResultChange?.(result);
  }, [result, onResultChange]);

  const handleCopy = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify(`${label} disalin ke clipboard.`);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1600);
    } catch {
      onNotify("Gagal menyalin teks ke clipboard.");
    }
  };

  const handlePullFromProject = () => {
    const plain = rawLyricsText ? stripToPlainText(rawLyricsText) : "";
    setInput((prev) => ({
      ...prev,
      songTitle: songTitle || prev.songTitle,
      lyrics: plain || prev.lyrics,
      durationSec: projectAudioDurationSec || prev.durationSec,
      audioName: projectAudioName ?? prev.audioName,
    }));
    onNotify("Metadata & lirik diambil dari proyek aktif.");
  };

  const handleAnalyzeAudioLocal = async () => {
    if (!projectAudioFile) {
      onNotify("Belum ada audio di proyek aktif. Upload audio lewat Music Visualizer terlebih dahulu.");
      return;
    }
    setIsAnalyzingAudio(true);
    try {
      const analysis = await analyzeAudioFileHighlights(projectAudioFile, 15, null, 3);
      const highlights = analysis.candidates.map((c, idx) => ({
        startSec: Number(c.startSec.toFixed(1)),
        endSec: Number(c.endSec.toFixed(1)),
        score: Number((c.score / 100).toFixed(2)),
        label: c.label || (idx === 0 ? "Puncak Energi Utama" : `Bagian Kuat #${idx + 1}`),
      }));
      setInput((prev) => ({
        ...prev,
        durationSec: analysis.envelope.durationSec || prev.durationSec,
        audioName: projectAudioFile.name,
        hasAudioAnalysis: highlights.length > 0,
        audioHighlights: highlights,
      }));
      onNotify(
        highlights.length > 0
          ? `${highlights.length} kandidat segmen energi audio berhasil dianalisis secara lokal.`
          : "Analisis audio selesai, namun puncak energi belum cukup tegas.",
      );
    } catch {
      onNotify("Gagal menganalisis file audio secara lokal.");
    } finally {
      setIsAnalyzingAudio(false);
    }
  };

  const handleGenerate = async () => {
    const check = validateAiContentInput(input);
    if (!check.valid) {
      setErrorMsg(check.error ?? "Lengkapi input terlebih dahulu.");
      return;
    }

    setErrorMsg(null);
    setIsGenerating(true);

    try {
      const resp = await fetch("/api/ai/generate-content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        error?: string;
        result?: unknown;
        model?: string;
        hasAudioAnalysis?: boolean;
      };

      if (!resp.ok || !data.result) {
        setErrorMsg(
          data.error ||
            "Layanan AI gagal menghasilkan konten saat ini. Periksa koneksi atau coba beberapa saat lagi.",
        );
        return;
      }

      const normalized = normalizeAiContentResult(
        data.result,
        data.model || "gemini-helium",
        Boolean(data.hasAudioAnalysis),
      );
      setResult(normalized);
      setActiveTab("analysis");
      onNotify("Konten AI berhasil dibuat dan siap Anda edit.");
    } catch {
      setErrorMsg(
        "Tidak dapat terhubung ke server AI. Pastikan server aplikasi aktif dan koneksi stabil.",
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!result) return;
    const draft: AiSavedDraft = {
      id: activeDraftId || `ai-${Date.now().toString(36)}`,
      title: input.songTitle.trim() || result.songAnalysis.mainTheme.slice(0, 48) || "Draft Konten AI",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      input,
      result,
    };
    const saved = await saveAiDraft(draft);
    setActiveDraftId(saved.id);
    const nextList = await listAiDrafts();
    setSavedDrafts(nextList);
    onDraftsChange?.(nextList);
    onNotify(`Draft "${saved.title}" disimpan.`);
  };

  const handleLoadDraft = (draft: AiSavedDraft) => {
    setActiveDraftId(draft.id);
    setInput(draft.input);
    setResult(draft.result);
    setShowDrafts(false);
    onNotify(`Draft "${draft.title}" dimuat kembali.`);
  };

  const handleDeleteDraft = async (id: string) => {
    await deleteAiDraft(id);
    if (activeDraftId === id) setActiveDraftId(null);
    const nextList = await listAiDrafts();
    setSavedDrafts(nextList);
    onDraftsChange?.(nextList);
    onNotify("Draft AI dihapus.");
  };

  const updateQuoteList = (
    key: keyof AiContentResult["emotionalQuotes"],
    index: number,
    value: string,
  ) => {
    setResult((prev) => {
      if (!prev) return prev;
      const arr = [...prev.emotionalQuotes[key]];
      arr[index] = value;
      return {
        ...prev,
        emotionalQuotes: { ...prev.emotionalQuotes, [key]: arr },
      };
    });
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-zinc-800/80 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <button
              type="button"
              onClick={() => onNavigate("dashboard")}
              className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Dashboard</span>
            </button>
            <span aria-hidden="true">·</span>
            <span className="text-amber-400">AI Content Generator</span>
          </div>
          <h1 className="font-display-serif text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
            AI Content Generator
          </h1>
          <p className="text-xs leading-relaxed text-zinc-400 sm:text-sm">
            Asisten kreatif berbasis Gemini AI di server untuk menganalisis lagu, menyusun kutipan emosional, storyboard video, caption lintas platform, dan rekomendasi segmen musik. Seluruh hasil dapat diedit bebas dan dikirim langsung ke Emotional Content Creator.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="ai-open-drafts-btn"
            onClick={() => setShowDrafts((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Draft Tersimpan ({savedDrafts.length})</span>
          </button>

          {result && (
            <button
              type="button"
              data-testid="ai-save-draft-btn"
              onClick={() => void handleSaveDraft()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:border-amber-500/60 hover:text-amber-200"
            >
              <Save className="h-3.5 w-3.5 text-amber-400" />
              <span>Save Draft</span>
            </button>
          )}
        </div>
      </div>

      {/* Saved Drafts Drawer */}
      {showDrafts && (
        <section className="rounded-xl border border-zinc-800 bg-[#101014] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-zinc-200">Draft AI Tersimpan</h2>
            <button
              type="button"
              onClick={() => setShowDrafts(false)}
              className="text-xs text-zinc-400 hover:text-zinc-100"
            >
              Tutup
            </button>
          </div>
          {savedDrafts.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Belum ada draft AI yang disimpan. Generate konten lalu klik <strong>Save Draft</strong>.
            </p>
          ) : (
            <div className="divide-y divide-zinc-800/70">
              {savedDrafts.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-zinc-100">{d.title}</div>
                    <div className="text-[11px] text-zinc-500">
                      {d.input.targetPlatform} · {d.input.genre || "Bebas"} ·{" "}
                      {new Date(d.updatedAt).toLocaleDateString("id-ID")}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleLoadDraft(d)}
                      className="h-7 rounded border border-zinc-700 bg-zinc-900 px-2.5 text-[11px] font-medium text-zinc-200 hover:border-amber-500/60"
                    >
                      Buka
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus draft ${d.title}`}
                      onClick={() => void handleDeleteDraft(d.id)}
                      className="flex h-7 w-7 items-center justify-center rounded border border-zinc-800 text-zinc-400 hover:border-red-500/50 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Main Split Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
        {/* Left: Input Form */}
        <section className="space-y-4 rounded-xl border border-zinc-800/80 bg-[#101014] p-4 sm:p-5 h-fit">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-zinc-100">Input Kreatif Lagu</h2>
            <button
              type="button"
              onClick={handlePullFromProject}
              className="text-[11px] font-medium text-amber-400 hover:text-amber-300"
            >
              Ambil dari Proyek Aktif
            </button>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Judul Lagu</span>
              <input
                type="text"
                data-testid="ai-input-title"
                placeholder="Mis. Hujan di Ujung Malam"
                value={input.songTitle}
                onChange={(e) => setInput((p) => ({ ...p, songTitle: e.target.value }))}
                className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 text-xs text-zinc-100 placeholder:text-zinc-600"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1 text-xs text-zinc-400">
                <span>Genre</span>
                <input
                  type="text"
                  value={input.genre}
                  onChange={(e) => setInput((p) => ({ ...p, genre: e.target.value }))}
                  className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                />
              </label>

              <label className="block space-y-1 text-xs text-zinc-400">
                <span>Target Platform</span>
                <select
                  value={input.targetPlatform}
                  onChange={(e) =>
                    setInput((p) => ({
                      ...p,
                      targetPlatform: e.target.value as AiContentInput["targetPlatform"],
                    }))
                  }
                  className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-100"
                >
                  {AI_PLATFORMS.map((pl) => (
                    <option key={pl} value={pl}>
                      {pl}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Mood / Suasana</span>
              <input
                type="text"
                placeholder="Mis. Melankolis, hangat, penuh harap"
                value={input.mood}
                onChange={(e) => setInput((p) => ({ ...p, mood: e.target.value }))}
                className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 text-xs text-zinc-100"
              />
            </label>

            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Tema Cerita</span>
              <input
                type="text"
                placeholder="Mis. Merelakan seseorang yang sudah pergi"
                value={input.theme}
                onChange={(e) => setInput((p) => ({ ...p, theme: e.target.value }))}
                className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 text-xs text-zinc-100"
              />
            </label>

            <label className="block space-y-1 text-xs text-zinc-400">
              <span>Lirik Lagu (opsional tapi disarankan)</span>
              <textarea
                rows={6}
                data-testid="ai-input-lyrics"
                placeholder="Tempel lirik lagu di sini..."
                value={input.lyrics}
                onChange={(e) => setInput((p) => ({ ...p, lyrics: e.target.value }))}
                className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-600"
              />
            </label>

            {/* Connected Audio Box */}
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 font-medium text-zinc-300">
                  <Music2 className="h-3.5 w-3.5 text-amber-400" />
                  <span>Referensi Audio</span>
                </span>
                {input.durationSec > 0 && (
                  <span className="font-mono-num text-[11px] text-zinc-400">
                    {formatTime(input.durationSec)}
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-zinc-400">
                {projectAudioFile ? projectAudioFile.name : "Belum ada audio di Music Visualizer."}
              </p>
              {projectAudioFile && (
                <button
                  type="button"
                  disabled={isAnalyzingAudio}
                  onClick={() => void handleAnalyzeAudioLocal()}
                  className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded border border-zinc-700 bg-zinc-900 px-2 text-[11px] font-medium text-zinc-200 hover:border-amber-500/60 disabled:opacity-50"
                >
                  {isAnalyzingAudio && <Loader2 className="h-3 w-3 animate-spin" />}
                  <span>
                    {input.hasAudioAnalysis
                      ? `Energi Audio Dianalisis (${input.audioHighlights.length} segmen)`
                      : "Analisis Puncak Energi Audio (Lokal)"}
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              data-testid="ai-generate-btn"
              disabled={isGenerating}
              onClick={() => void handleGenerate()}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-500 disabled:opacity-60"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Menganalisis & Menyusun Ide...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>{result ? "REGENERATE" : "GENERATE"}</span>
                </>
              )}
            </button>

            <p className="text-[10px] leading-relaxed text-zinc-500">
              Rekomendasi disusun sebagai bantuan kreatif untuk diedit sesuai karakter lagu Anda dan tidak menjanjikan hasil viral otomatis.
            </p>
          </div>
        </section>

        {/* Right: AI Output & Editing Area */}
        <section className="space-y-4">
          {errorMsg && (
            <div
              role="alert"
              data-testid="ai-error-banner"
              className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <div className="space-y-1">
                <p className="font-medium">Gagal menghubungi layanan AI</p>
                <p className="text-red-200/90">{errorMsg}</p>
              </div>
            </div>
          )}

          {!result && !isGenerating && (
            <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-[#101014] px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-sm font-semibold text-zinc-200">
                Siap membantu merancang cerita lagu Anda
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
                Isi judul, lirik, atau tema di sebelah kiri lalu klik <strong>GENERATE</strong>. Hasilnya mencakup analisis lagu, kutipan emosional, storyboard video, caption sosial media, serta rekomendasi segmen lagu yang terhubung langsung ke server AI.
              </p>
            </div>
          )}

          {isGenerating && !result && (
            <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-zinc-800 bg-[#101014] px-6 py-12 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
              <p className="mt-3 text-sm font-medium text-zinc-200">
                Sedang menghasilkan analisis & ide kreatif...
              </p>
              <p className="mt-1 text-xs text-zinc-400">
                Memproses melalui Gemini AI di server TY MUSIC STUDIO.
              </p>
            </div>
          )}

          {result && (
            <div className="space-y-4 rounded-xl border border-zinc-800/80 bg-[#101014] p-4 sm:p-5">
              {/* Result Toolbar */}
              <div className="flex flex-col gap-3 border-b border-zinc-800/80 pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {RESULT_TABS.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`h-8 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                        activeTab === tab.id
                          ? "border-amber-500/60 bg-amber-500/15 text-amber-200"
                          : "border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(formatAiFullTextSummary(input, result), "all", "Seluruh hasil AI")
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-[11px] text-zinc-200 hover:bg-zinc-800"
                  >
                    {copiedKey === "all" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>Copy All</span>
                  </button>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => void handleGenerate()}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 text-[11px] text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${isGenerating ? "animate-spin" : ""}`} />
                    <span>Regenerate</span>
                  </button>
                </div>
              </div>

              {/* TAB: SONG ANALYSIS */}
              {activeTab === "analysis" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(
                    [
                      ["mainTheme", "Tema Utama"],
                      ["dominantEmotion", "Emosi Dominan"],
                      ["songAtmosphere", "Suasana Lagu"],
                      ["mostEmotionalPart", "Bagian Paling Emosional"],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="block space-y-1 text-xs text-zinc-400">
                      <span>{label}</span>
                      <textarea
                        rows={2}
                        value={result.songAnalysis[field]}
                        onChange={(e) =>
                          setResult((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  songAnalysis: { ...prev.songAnalysis, [field]: e.target.value },
                                }
                              : prev,
                          )
                        }
                        className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100"
                      />
                    </label>
                  ))}

                  <label className="block space-y-1 text-xs text-zinc-400 sm:col-span-2">
                    <span>Makna Lirik</span>
                    <textarea
                      rows={4}
                      value={result.songAnalysis.lyricMeaning}
                      onChange={(e) =>
                        setResult((prev) =>
                          prev
                            ? {
                                ...prev,
                                songAnalysis: { ...prev.songAnalysis, lyricMeaning: e.target.value },
                              }
                            : prev,
                        )
                      }
                      className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100"
                    />
                  </label>
                </div>
              )}

              {/* TAB: EMOTIONAL QUOTES */}
              {activeTab === "quotes" && (
                <div className="space-y-4">
                  {(
                    [
                      ["shortQuotes", "Kutipan Singkat"],
                      ["touchingLines", "Kata-Kata Menyentuh"],
                      ["reflectiveSentences", "Kalimat Reflektif"],
                      ["openingHooks", "Opening Hook"],
                    ] as const
                  ).map(([key, heading]) => (
                    <div key={key} className="space-y-2">
                      <div className="text-xs font-semibold text-zinc-200">{heading}</div>
                      {result.emotionalQuotes[key].map((line, idx) => (
                        <div key={`${key}-${idx}`} className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
                          <input
                            type="text"
                            value={line}
                            onChange={(e) => updateQuoteList(key, idx, e.target.value)}
                            className="h-9 flex-1 rounded-md border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                          />
                          <div className="flex shrink-0 gap-1">
                            <button
                              type="button"
                              onClick={() => void handleCopy(line, `${key}-${idx}`, heading)}
                              className="inline-flex h-8 items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 text-[10px] text-zinc-300 hover:bg-zinc-800"
                            >
                              <Copy className="h-3 w-3" />
                              <span>Copy</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onSendToEmotionalCreator(buildQuoteHandoffFromAi(input, result, line))
                              }
                              className="inline-flex h-8 items-center gap-1 rounded bg-amber-600/90 px-2.5 text-[10px] font-semibold text-zinc-950 hover:bg-amber-500"
                            >
                              <Heart className="h-3 w-3" />
                              <span>Kirim ke Quote</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* TAB: VIDEO IDEAS & STORYBOARD */}
              {activeTab === "video" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="block space-y-1 text-xs text-zinc-400">
                      <span>Konsep Video Pendek</span>
                      <textarea
                        rows={3}
                        value={result.videoIdeas.shortConcept}
                        onChange={(e) =>
                          setResult((prev) =>
                            prev
                              ? { ...prev, videoIdeas: { ...prev.videoIdeas, shortConcept: e.target.value } }
                              : prev,
                          )
                        }
                        className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100"
                      />
                    </label>
                    <label className="block space-y-1 text-xs text-zinc-400">
                      <span>Alur Cerita (Story Arc)</span>
                      <textarea
                        rows={3}
                        value={result.videoIdeas.storyArc}
                        onChange={(e) =>
                          setResult((prev) =>
                            prev
                              ? { ...prev, videoIdeas: { ...prev.videoIdeas, storyArc: e.target.value } }
                              : prev,
                          )
                        }
                        className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100"
                      />
                    </label>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-200">
                        Storyboard ({result.videoIdeas.storyboard.length} Scene)
                      </span>
                      <button
                        type="button"
                        onClick={() => onSendToEmotionalCreator(buildStoryHandoffFromAi(input, result))}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-zinc-950 hover:bg-amber-500"
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>Send to Story Video</span>
                      </button>
                    </div>

                    {result.videoIdeas.storyboard.map((sc, idx) => (
                      <div key={idx} className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-zinc-300">
                          <span className="font-semibold">{sc.sceneTitle}</span>
                          <span className="font-mono-num text-[11px] text-amber-400">
                            {sc.durationSec} dtk · {sc.mood}
                          </span>
                        </div>
                        <input
                          type="text"
                          value={sc.overlayText}
                          onChange={(e) =>
                            setResult((prev) => {
                              if (!prev) return prev;
                              const nextSb = [...prev.videoIdeas.storyboard];
                              nextSb[idx] = { ...nextSb[idx], overlayText: e.target.value };
                              return { ...prev, videoIdeas: { ...prev.videoIdeas, storyboard: nextSb } };
                            })
                          }
                          className="h-8 w-full rounded border border-zinc-700 bg-zinc-900 px-2 text-xs text-zinc-100"
                        />
                        <p className="text-[11px] text-zinc-400">Visual: {sc.visualDirection}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB: SOCIAL CAPTIONS */}
              {activeTab === "social" && (
                <div className="space-y-3">
                  {(
                    [
                      ["youtubeCaption", "Caption YouTube"],
                      ["tiktokCaption", "Caption TikTok"],
                      ["instagramCaption", "Caption Instagram"],
                      ["facebookCaption", "Caption Facebook"],
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-zinc-300">{label}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopy(result.socialMediaContent[field], field, label)}
                          className="inline-flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300"
                        >
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={result.socialMediaContent[field]}
                        onChange={(e) =>
                          setResult((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  socialMediaContent: {
                                    ...prev.socialMediaContent,
                                    [field]: e.target.value,
                                  },
                                }
                              : prev,
                          )
                        }
                        className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-100"
                      />
                    </div>
                  ))}

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-300">Hashtags</span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(result.socialMediaContent.hashtags.join(" "), "tags", "Hashtags")
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300"
                      >
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      value={result.socialMediaContent.hashtags.join(" ")}
                      onChange={(e) =>
                        setResult((prev) =>
                          prev
                            ? {
                                ...prev,
                                socialMediaContent: {
                                  ...prev.socialMediaContent,
                                  hashtags: e.target.value.split(/\s+/).filter(Boolean),
                                },
                              }
                            : prev,
                        )
                      }
                      className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                    />
                  </div>
                </div>
              )}

              {/* TAB: MUSIC SEGMENT RECOMMENDATION */}
              {activeTab === "segment" && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-zinc-100">
                        {result.musicSegmentRecommendation.sectionLabel}
                      </span>
                      <span className="text-[11px] text-amber-400">
                        {result.musicSegmentRecommendation.basis === "audio_analysis"
                          ? "Berdasarkan analisis energi audio"
                          : "Berdasarkan struktur lirik"}
                      </span>
                    </div>

                    {result.musicSegmentRecommendation.startSec !== null &&
                    result.musicSegmentRecommendation.endSec !== null ? (
                      <div className="font-mono-num text-lg font-semibold text-amber-300">
                        {formatTime(result.musicSegmentRecommendation.startSec)} –{" "}
                        {formatTime(result.musicSegmentRecommendation.endSec)}
                      </div>
                    ) : (
                      <div className="text-xs text-zinc-400">
                        Timestamp audio belum ditentukan otomatis. Silakan konfirmasi bagian lagu secara manual di pemutar audio.
                      </div>
                    )}

                    <p className="text-xs leading-relaxed text-zinc-300">
                      {result.musicSegmentRecommendation.reason}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {result.musicSegmentRecommendation.confirmationNote}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onSendToEmotionalCreator(buildMoodHandoffFromAi(input, result))
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-zinc-950 hover:bg-amber-500"
                    >
                      <Film className="h-3.5 w-3.5" />
                      <span>Send to Mood Video</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSendToEmotionalCreator(
                          buildQuoteHandoffFromAi(
                            input,
                            result,
                            result.emotionalQuotes.shortQuotes[0] || "",
                          ),
                        )
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-4 text-xs font-medium text-zinc-200 hover:border-amber-500/60"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Send to Quote Video</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="border-t border-zinc-800/70 pt-2 text-[10px] text-zinc-500">
                Model: {result.model} · Dibuat{" "}
                {new Date(result.generatedAt).toLocaleTimeString("id-ID", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
