import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPresetSelection,
  buildSmartSelection,
  buildStoryboardExportBundle,
  findAudioAssetReferences,
  toggleCategorySelection,
  validateExportCandidates,
  verifyZipIntegrity,
} from "./packageValidation.ts";
import { buildStoreZipBytes } from "./zipBuilder.ts";

describe("packageValidation", () => {
  it("verifies a valid PKZIP STORE archive end-to-end with CRC-32 checks", () => {
    const zipBytes = buildStoreZipBytes([
      { path: "CONTENT_PACKAGE_SENJA/04_LYRICS/Lyrics.txt", data: new TextEncoder().encode("Halo dunia") },
      { path: "CONTENT_PACKAGE_SENJA/PROJECT_INFO/Project_Metadata.json", data: new TextEncoder().encode('{"ok":true}') },
    ]);

    const report = verifyZipIntegrity(zipBytes);
    assert.equal(report.valid, true);
    assert.equal(report.entryCount, 2);
    assert.equal(report.errors.length, 0);
    assert.ok(report.entries.every((e) => e.crcOk));
  });

  it("detects corrupted ZIP payload bytes via CRC-32 mismatch", () => {
    const zipBytes = buildStoreZipBytes([
      { path: "PKG/04_LYRICS/Lyrics.txt", data: new TextEncoder().encode("Original content") },
    ]);
    // Flip a byte inside the stored file payload right after the 30-byte local header + filename
    const nameLen = "PKG/04_LYRICS/Lyrics.txt".length;
    zipBytes[30 + nameLen] ^= 0xff;

    const report = verifyZipIntegrity(zipBytes);
    assert.equal(report.valid, false);
    assert.ok(report.errors.some((e) => e.includes("CRC-32")));
  });

  it("rejects truncated or empty bytes cleanly", () => {
    const report = verifyZipIntegrity(new Uint8Array([1, 2, 3, 4]));
    assert.equal(report.valid, false);
    assert.ok(report.errors.length > 0);
  });

  it("validates pre-flight export candidates for empty files, stale renders, inaccessible items, and duplicates", () => {
    const report = validateExportCandidates([
      { id: "a", label: "Video 16:9", path: "PKG/01_VIDEO/video.mp4", sizeBytes: 1000, available: true },
      { id: "b", label: "Video Dup", path: "PKG/01_VIDEO/video.mp4", sizeBytes: 500, available: true },
      { id: "c", label: "Empty", path: "PKG/04_LYRICS/empty.txt", sizeBytes: 0, available: true },
      { id: "d", label: "Stale", path: "PKG/01_VIDEO/old.mp4", sizeBytes: 200, available: true, isStale: true },
      { id: "e", label: "Locked", path: "PKG/02_AUDIO/a.mp3", sizeBytes: 100, available: true, accessible: false },
    ]);

    assert.equal(report.ready, false); // inaccessible item produces an error
    assert.equal(report.validCount, 2);
    assert.equal(report.totalBytes, 1500);
    assert.equal(report.duplicatePaths.length, 1);
    assert.equal(report.emptyItems.length, 1);
    assert.equal(report.staleItems.length, 1);
    assert.equal(report.inaccessibleItems.length, 1);
  });

  it("builds Smart Export and Preset selections using only available assets", () => {
    const availability = {
      video16x9: true,
      video9x16: false,
      video1x1: true,
      originalAudio: true,
      trimmedAudio: false,
      coverArt: true,
      lyricsTxt: true,
      lyricsSrt: false,
      promoYoutube: true,
      promoHashtags: true,
      storyboardTxt: false,
      projectMetadata: true,
    };

    const smart = buildSmartSelection(availability);
    assert.equal(smart.video16x9, true);
    assert.equal(smart.video9x16, false);
    assert.equal(smart.trimmedAudio, false);
    assert.equal(smart.lyricsSrt, false);

    const promo = buildPresetSelection("social_promo", availability);
    assert.equal(promo.video16x9, false);
    assert.equal(promo.video1x1, true);
    assert.equal(promo.promoYoutube, true);
    assert.equal(promo.originalAudio, false);

    const toggledOff = toggleCategorySelection(smart, "video", false);
    assert.equal(toggledOff.video16x9, false);
    assert.equal(toggledOff.video1x1, false);
  });

  it("builds Storyboard TXT and JSON bundle from AI and Emotional scenes", () => {
    const bundle = buildStoryboardExportBundle({
      songTitle: "Rindu Senja",
      aiResult: null,
      emotionalProject: {
        id: "emo-1",
        name: "Story Senja",
        mode: "story",
        aspectRatio: "9:16",
        resolution: "1080p",
        fps: 30,
        updatedAt: Date.now(),
        audio: {
          source: "none",
          name: "",
          trimStartSec: 0,
          trimEndSec: 15,
          fadeInSec: 0.5,
          fadeOutSec: 1,
          volume: 1,
        },
        quote: {} as never,
        mood: {} as never,
        watermarkText: "TY MUSIC STUDIO",
        story: {
          scenes: [
            {
              id: "s1",
              title: "Pembuka",
              durationSec: 5,
              overlayText: "Malam turun perlahan",
              subtitle: "Lampu kota menyala",
              transition: "fade",
              textAnimation: "fade",
              media: null,
              bgBlur: 0,
              bgBrightness: 100,
              colorPreset: "cold_rain",
            },
          ],
          font: "serif",
          overlaySize: 44,
          subtitleSize: 24,
          textColor: "#fff",
          accentColor: "#f59e0b",
          vignette: 0.4,
          filmGrain: 0,
          showSceneTitles: false,
        },
      },
    });

    assert.ok(bundle);
    assert.ok(bundle.txt.includes("Pembuka"));
    const parsed = JSON.parse(bundle.json);
    assert.equal(parsed.emotionalStoryScenes.length, 1);
  });

  it("tracks shared audio asset references across multiple projects", () => {
    const projects = [
      { id: "p1", name: "Senja v1", audioAssetId: "aud-123" },
      { id: "p2", name: "Senja Copy", audioAssetId: "aud-123" },
      { id: "p3", name: "Pagi", audioAssetId: "aud-999" },
    ];
    const shared = findAudioAssetReferences("aud-123", projects);
    assert.equal(shared?.sharedCount, 2);
    assert.equal(shared?.isSharedAcrossProjects, true);

    const unique = findAudioAssetReferences("aud-999", projects);
    assert.equal(unique?.sharedCount, 1);
    assert.equal(unique?.isSharedAcrossProjects, false);
  });
});
