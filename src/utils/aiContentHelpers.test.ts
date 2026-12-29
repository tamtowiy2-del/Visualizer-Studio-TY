import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildMoodHandoffFromAi,
  buildQuoteHandoffFromAi,
  buildStoryHandoffFromAi,
  formatAiFullTextSummary,
  inferColorPresetFromMood,
  normalizeAiContentResult,
  validateAiContentInput,
} from "./aiContentHelpers";
import type { AiContentInput } from "../types/phase2";

const SAMPLE_INPUT: AiContentInput = {
  songTitle: "Hujan di Ujung Malam",
  lyrics: "Lampu jalanan memudar perlahan\nKu masih menunggu di sini",
  theme: "Rindu dan keikhlasan",
  genre: "Pop Ballad",
  mood: "Melankolis hujan",
  targetPlatform: "TikTok",
  durationSec: 185,
  audioName: "hujan.mp3",
  hasAudioAnalysis: true,
  audioHighlights: [{ startSec: 64.2, endSec: 79.2, score: 0.92, label: "Reff Emosional" }],
};

describe("aiContentHelpers", () => {
  it("validates required creative inputs cleanly", () => {
    const empty = validateAiContentInput({
      ...SAMPLE_INPUT,
      songTitle: "",
      lyrics: "",
      theme: "",
    });
    assert.equal(empty.valid, false);
    assert.ok(empty.error);

    assert.equal(validateAiContentInput(SAMPLE_INPUT).valid, true);
  });

  it("normalizes AI JSON and enforces lyrics_structure when audio analysis is absent", () => {
    const normalizedNoAudio = normalizeAiContentResult(
      {
        songAnalysis: { mainTheme: "Keikhlasan" },
        emotionalQuotes: { shortQuotes: ["Hujan selalu tahu cara menyembunyikan rindu."] },
        videoIdeas: {
          storyboard: [
            { sceneTitle: "Pembuka", durationSec: 5, overlayText: "Malam itu..." },
            { sceneTitle: "Puncak", durationSec: 60, overlayText: "Rindu ini..." },
          ],
        },
        socialMediaContent: { hashtags: ["musikindonesia", "#lagugalau"] },
        musicSegmentRecommendation: {
          basis: "audio_analysis",
          startSec: 40,
          endSec: 55,
        },
      },
      "gemini-helium",
      false,
    );

    assert.equal(normalizedNoAudio.musicSegmentRecommendation.basis, "lyrics_structure");
    assert.equal(normalizedNoAudio.musicSegmentRecommendation.startSec, null);
    assert.equal(normalizedNoAudio.videoIdeas.storyboard[1].durationSec, 20);
    assert.deepEqual(normalizedNoAudio.socialMediaContent.hashtags, ["#musikindonesia", "#lagugalau"]);
  });

  it("builds handoff payloads for all three Emotional Content Creator modes", () => {
    const res = normalizeAiContentResult(
      {
        songAnalysis: { dominantEmotion: "Melankolis", songAtmosphere: "Hujan malam" },
        emotionalQuotes: {
          shortQuotes: ["Ada rindu yang cukup didengarkan lewat lagu."],
          openingHooks: ["Pernah tidak, lagu tiba-tiba terasa terlalu dekat?"],
        },
        videoIdeas: {
          storyboard: [{ sceneTitle: "Scene 1", durationSec: 5, overlayText: "Hai" }],
        },
        musicSegmentRecommendation: {
          basis: "audio_analysis",
          startSec: 64.2,
          endSec: 79.2,
        },
      },
      "gemini-helium",
      true,
    );

    const qh = buildQuoteHandoffFromAi(SAMPLE_INPUT, res, "Kutipan pilihan");
    assert.equal(qh.targetMode, "quote");
    assert.equal(qh.quoteText, "Kutipan pilihan");
    assert.equal(qh.suggestedColorPreset, "cold_rain");
    assert.equal(qh.recommendedStartSec, 64.2);

    const sh = buildStoryHandoffFromAi(SAMPLE_INPUT, res);
    assert.equal(sh.targetMode, "story");
    assert.equal(sh.storyboard?.length, 1);

    const mh = buildMoodHandoffFromAi(SAMPLE_INPUT, res);
    assert.equal(mh.targetMode, "mood");
    assert.equal(inferColorPresetFromMood("sunyi gelap noir"), "noir");

    const summary = formatAiFullTextSummary(SAMPLE_INPUT, res);
    assert.ok(summary.includes("Hujan di Ujung Malam"));
  });
});
