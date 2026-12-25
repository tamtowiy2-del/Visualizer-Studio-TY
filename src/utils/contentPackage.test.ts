import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_STUDIO_STATE } from "../constants/presets.ts";
import {
  buildPackageRootName,
  buildProjectMetadataJson,
  computeProjectRenderSignature,
  evaluateVideoAvailability,
  formatSrtTimestamp,
  generatePromotionTexts,
  inferAudioExtension,
  lyricsToPlainText,
  lyricsToSrt,
} from "./contentPackage.ts";

describe("contentPackage pure helpers", () => {
  it("builds safe CONTENT_PACKAGE folder names and preserves audio extensions", () => {
    assert.equal(buildPackageRootName("Senja di Kota!"), "CONTENT_PACKAGE_SENJA_DI_KOTA");
    assert.equal(inferAudioExtension({ name: "lagu.wav", type: "audio/wav" }), "wav");
    assert.equal(inferAudioExtension({ name: "lagu.flac", type: "" }), "flac");
    assert.equal(inferAudioExtension({ name: "tanpa_ext", type: "audio/ogg" }), "ogg");
  });

  it("formats SRT timestamps and generates sequential non-overlapping SRT blocks", () => {
    assert.equal(formatSrtTimestamp(0), "00:00:00,000");
    assert.equal(formatSrtTimestamp(65.432), "00:01:05,432");
    assert.equal(formatSrtTimestamp(3723.5), "01:02:03,500");

    const srt = lyricsToSrt(
      [
        { id: "1", time: 10, text: "Baris pertama" },
        { id: "2", time: 14.5, text: "Baris kedua" },
      ],
      30,
    );
    assert.match(srt, /1\n00:00:10,000 --> 00:00:14,500\nBaris pertama/);
    assert.match(srt, /2\n00:00:14,500 --> 00:00:19,500\nBaris kedua/);
    assert.equal(lyricsToSrt([], 30), "");
    assert.equal(
      lyricsToPlainText([{ id: "1", time: 1, text: "Halo dunia" }], "[00:01.00]Halo dunia"),
      "Halo dunia",
    );
  });

  it("ignores aspectRatio in render signature so rendered videos are reused across formats, and flags stale renders", () => {
    const sig16 = computeProjectRenderSignature({
      state: { ...DEFAULT_STUDIO_STATE, aspectRatio: "16:9", songTitle: "Lagu A" },
      rawLyricsText: "[00:01.00]Halo",
      audioName: "song.mp3",
      audioSizeBytes: 1000,
      resolution: "1080p",
      fps: 60,
    });
    const sig9 = computeProjectRenderSignature({
      state: { ...DEFAULT_STUDIO_STATE, aspectRatio: "9:16", songTitle: "Lagu A" },
      rawLyricsText: "[00:01.00]Halo",
      audioName: "song.mp3",
      audioSizeBytes: 1000,
      resolution: "1080p",
      fps: 60,
    });
    const sigChanged = computeProjectRenderSignature({
      state: { ...DEFAULT_STUDIO_STATE, aspectRatio: "16:9", songTitle: "Lagu B" },
      rawLyricsText: "[00:01.00]Halo",
      audioName: "song.mp3",
      audioSizeBytes: 1000,
      resolution: "1080p",
      fps: 60,
    });
    assert.equal(sig16, sig9);
    assert.notEqual(sig16, sigChanged);

    const mockArtifact = {
      aspectRatio: "16:9" as const,
      blob: new Blob([new Uint8Array([1, 2, 3])], { type: "video/mp4" }),
      filename: "a.mp4",
      durationSec: 120,
      width: 1920,
      height: 1080,
      fps: 60,
      extension: "mp4" as const,
      signature: sig16,
      renderedAt: Date.now(),
    };
    assert.equal(evaluateVideoAvailability("16:9", mockArtifact, sig9).status, "ready");
    assert.equal(evaluateVideoAvailability("16:9", mockArtifact, sigChanged).status, "stale");
    assert.equal(evaluateVideoAvailability("1:1", undefined, sig9).status, "missing");
  });

  it("generates promotion texts and valid project metadata JSON", () => {
    const promo = generatePromotionTexts({
      songTitle: "Malam Tenang",
      artistName: "TY MUSIC STUDIO",
      durationSec: 215,
      hasLyrics: true,
      lyricPreviewLines: ["Di bawah langit malam", "Ku simpan rindu ini"],
      socialInstagram: "@tymusicstudio",
    });
    assert.match(promo.youtubeDescription, /Malam Tenang/);
    assert.match(promo.instagramCaption, /@|Malam Tenang/);
    assert.match(promo.hashtags, /#MalamTenang/);

    const metaRaw = buildProjectMetadataJson({
      projectName: "Malam Tenang",
      packageRootName: "CONTENT_PACKAGE_MALAM_TENANG",
      exportedAtIso: "2026-12-25T12:00:00.000Z",
      state: { ...DEFAULT_STUDIO_STATE, songTitle: "Malam Tenang" },
      durationSec: 215,
      resolution: "1080p",
      fps: 60,
      audioName: "malam.mp3",
      audioSizeBytes: 5000000,
      lyricLineCount: 24,
      includedFiles: [{ path: "CONTENT_PACKAGE_MALAM_TENANG/02_AUDIO/Original_Audio.mp3", sizeBytes: 5000000 }],
      videoFormatsIncluded: ["16:9"],
      skippedComponents: [],
    });
    const parsed = JSON.parse(metaRaw);
    assert.equal(parsed.songTitle, "Malam Tenang");
    assert.equal(parsed.durationFormatted, "03:35");
    assert.deepEqual(parsed.videoSettings.formatsIncluded, ["16:9"]);
  });
});
