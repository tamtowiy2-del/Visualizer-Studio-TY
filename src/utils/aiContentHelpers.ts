import type {
  AiContentInput,
  AiContentResult,
  AiHandoffPayload,
  ColorPresetId,
} from "../types/phase2";

export const AI_PLATFORMS: Array<AiContentInput["targetPlatform"]> = [
  "TikTok",
  "Instagram Reels",
  "YouTube Shorts",
  "YouTube",
  "Facebook",
];

export function validateAiContentInput(input: AiContentInput): {
  valid: boolean;
  error?: string;
} {
  const hasTitle = input.songTitle.trim().length > 0;
  const hasLyrics = input.lyrics.trim().length > 0;
  const hasTheme = input.theme.trim().length > 0;

  if (!hasTitle && !hasLyrics && !hasTheme) {
    return {
      valid: false,
      error: "Isi minimal Judul Lagu, Lirik, atau Tema sebelum menjalankan AI Content Generator.",
    };
  }
  return { valid: true };
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function asStringArray(value: unknown, maxItems = 12): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function normalizeAiContentResult(
  raw: unknown,
  model: string,
  hasAudioAnalysis: boolean,
): AiContentResult {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const sa = (obj.songAnalysis ?? {}) as Record<string, unknown>;
  const eq = (obj.emotionalQuotes ?? {}) as Record<string, unknown>;
  const vi = (obj.videoIdeas ?? {}) as Record<string, unknown>;
  const sm = (obj.socialMediaContent ?? {}) as Record<string, unknown>;
  const ms = (obj.musicSegmentRecommendation ?? {}) as Record<string, unknown>;

  const rawStoryboard = Array.isArray(vi.storyboard) ? vi.storyboard : [];
  const storyboard = rawStoryboard
    .map((item, idx) => {
      const s = (item ?? {}) as Record<string, unknown>;
      const rawDur = Number(s.durationSec);
      const durationSec = Number.isFinite(rawDur) ? Math.max(2, Math.min(20, Math.round(rawDur))) : 5;
      return {
        sceneTitle: asString(s.sceneTitle, `Scene ${idx + 1}`),
        durationSec,
        overlayText: asString(s.overlayText),
        subtitle: asString(s.subtitle),
        visualDirection: asString(s.visualDirection),
        mood: asString(s.mood, "Reflektif"),
      };
    })
    .slice(0, 8);

  const basis: "audio_analysis" | "lyrics_structure" =
    hasAudioAnalysis && ms.basis === "audio_analysis" ? "audio_analysis" : "lyrics_structure";

  const startNum = Number(ms.startSec);
  const endNum = Number(ms.endSec);
  const validRange =
    basis === "audio_analysis" &&
    Number.isFinite(startNum) &&
    Number.isFinite(endNum) &&
    startNum >= 0 &&
    endNum > startNum;

  return {
    model,
    generatedAt: Date.now(),
    songAnalysis: {
      mainTheme: asString(sa.mainTheme),
      lyricMeaning: asString(sa.lyricMeaning),
      dominantEmotion: asString(sa.dominantEmotion),
      songAtmosphere: asString(sa.songAtmosphere),
      mostEmotionalPart: asString(sa.mostEmotionalPart),
    },
    emotionalQuotes: {
      shortQuotes: asStringArray(eq.shortQuotes, 6),
      touchingLines: asStringArray(eq.touchingLines, 6),
      reflectiveSentences: asStringArray(eq.reflectiveSentences, 6),
      openingHooks: asStringArray(eq.openingHooks, 6),
    },
    videoIdeas: {
      shortConcept: asString(vi.shortConcept),
      storyArc: asString(vi.storyArc),
      recommendedVisuals: asStringArray(vi.recommendedVisuals, 8),
      storyboard,
    },
    socialMediaContent: {
      youtubeCaption: asString(sm.youtubeCaption),
      tiktokCaption: asString(sm.tiktokCaption),
      instagramCaption: asString(sm.instagramCaption),
      facebookCaption: asString(sm.facebookCaption),
      hashtags: asStringArray(sm.hashtags, 20).map((tag) =>
        tag.startsWith("#") ? tag : `#${tag.replace(/\s+/g, "")}`,
      ),
    },
    musicSegmentRecommendation: {
      basis,
      startSec: validRange ? Number(startNum.toFixed(1)) : null,
      endSec: validRange ? Number(endNum.toFixed(1)) : null,
      sectionLabel: asString(ms.sectionLabel, basis === "audio_analysis" ? "Bagian Puncak Emosi" : "Perkiraan Reff / Klimaks"),
      reason: asString(ms.reason),
      confirmationNote: asString(
        ms.confirmationNote,
        basis === "audio_analysis"
          ? "Timestamp diperoleh dari analisis energi audio lokal. Dengarkan kembali untuk memastikan batas awal dan akhir sesuai selera Anda."
          : "Analisis audio belum tersedia sehingga rekomendasi didasarkan pada struktur lirik. Mohon konfirmasi titik awal dan akhir lagu secara manual di pemutar audio.",
      ),
    },
  };
}

export function inferColorPresetFromMood(moodText: string): ColorPresetId {
  const lower = moodText.toLowerCase();
  if (/gelap|sunyi|sepi|sendiri|noir|hitam|duka/.test(lower)) return "noir";
  if (/hujan|dingin|biru|rindu|pilu|melankolis|sendu|sedih/.test(lower)) return "cold_rain";
  if (/senja|hangat|nostalgia|emas|harapan|semangat|cerah/.test(lower)) return "golden_hour";
  if (/romantis|cinta|lembut|manis|malam|peluk/.test(lower)) return "dreamy_rose";
  if (/klasik|lama|kenangan|retro|vintage/.test(lower)) return "vintage_film";
  return "warm_cinema";
}

export function buildQuoteHandoffFromAi(
  input: AiContentInput,
  result: AiContentResult,
  selectedQuote: string,
): AiHandoffPayload {
  return {
    targetMode: "quote",
    label: `Quote AI · ${input.songTitle.trim() || "Lagu Baru"}`,
    headline: result.emotionalQuotes.openingHooks[0] || input.songTitle.trim() || "Momen Emosional",
    quoteText: selectedQuote.trim() || result.emotionalQuotes.shortQuotes[0] || "",
    authorLabel: input.songTitle.trim() || "TY MUSIC STUDIO",
    suggestedColorPreset: inferColorPresetFromMood(
      `${input.mood} ${result.songAnalysis.dominantEmotion} ${result.songAnalysis.songAtmosphere}`,
    ),
    recommendedStartSec: result.musicSegmentRecommendation.startSec,
    recommendedEndSec: result.musicSegmentRecommendation.endSec,
    receivedAt: Date.now(),
  };
}

export function buildStoryHandoffFromAi(
  input: AiContentInput,
  result: AiContentResult,
): AiHandoffPayload {
  return {
    targetMode: "story",
    label: `Storyboard AI · ${input.songTitle.trim() || "Lagu Baru"}`,
    storyboard: result.videoIdeas.storyboard,
    suggestedColorPreset: inferColorPresetFromMood(
      `${input.mood} ${result.songAnalysis.songAtmosphere}`,
    ),
    recommendedStartSec: result.musicSegmentRecommendation.startSec,
    recommendedEndSec: result.musicSegmentRecommendation.endSec,
    receivedAt: Date.now(),
  };
}

export function buildMoodHandoffFromAi(
  input: AiContentInput,
  result: AiContentResult,
): AiHandoffPayload {
  return {
    targetMode: "mood",
    label: `Mood AI · ${input.songTitle.trim() || "Lagu Baru"}`,
    moodTitle: input.songTitle.trim() || result.songAnalysis.mainTheme || "Suasana Lagu",
    moodSubtitle:
      result.emotionalQuotes.openingHooks[0] ||
      result.emotionalQuotes.reflectiveSentences[0] ||
      result.songAnalysis.songAtmosphere,
    suggestedColorPreset: inferColorPresetFromMood(
      `${input.mood} ${result.songAnalysis.dominantEmotion} ${result.songAnalysis.songAtmosphere}`,
    ),
    recommendedStartSec: result.musicSegmentRecommendation.startSec,
    recommendedEndSec: result.musicSegmentRecommendation.endSec,
    receivedAt: Date.now(),
  };
}

export function formatAiFullTextSummary(input: AiContentInput, result: AiContentResult): string {
  const lines: string[] = [
    `TY MUSIC STUDIO — AI Content Pack`,
    `Judul: ${input.songTitle || "-"}`,
    `Genre / Mood: ${input.genre || "-"} / ${input.mood || "-"}`,
    `Platform: ${input.targetPlatform}`,
    "",
    "=== ANALISIS LAGU ===",
    `Tema Utama: ${result.songAnalysis.mainTheme}`,
    `Makna Lirik: ${result.songAnalysis.lyricMeaning}`,
    `Emosi Dominan: ${result.songAnalysis.dominantEmotion}`,
    `Suasana: ${result.songAnalysis.songAtmosphere}`,
    `Bagian Paling Emosional: ${result.songAnalysis.mostEmotionalPart}`,
    "",
    "=== KUTIPAN EMOSIONAL ===",
    ...result.emotionalQuotes.shortQuotes.map((q) => `- ${q}`),
    ...result.emotionalQuotes.openingHooks.map((h) => `[Hook] ${h}`),
    "",
    "=== CAPTION MEDIA SOSIAL ===",
    `YouTube:\n${result.socialMediaContent.youtubeCaption}`,
    `\nTikTok:\n${result.socialMediaContent.tiktokCaption}`,
    `\nInstagram:\n${result.socialMediaContent.instagramCaption}`,
    `\nFacebook:\n${result.socialMediaContent.facebookCaption}`,
    `\nHashtags: ${result.socialMediaContent.hashtags.join(" ")}`,
  ];
  return lines.join("\n");
}
