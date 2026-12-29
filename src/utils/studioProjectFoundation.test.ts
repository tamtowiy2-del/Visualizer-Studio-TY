import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_STUDIO_STATE } from "../constants/presets.ts";
import {
  buildActiveProjectManifest,
  summarizeProjectReadiness,
} from "./studioProjectFoundation.ts";

describe("studioProjectFoundation", () => {
  it("builds a non-destructive manifest when project is empty", () => {
    const state = { ...DEFAULT_STUDIO_STATE, songTitle: "", artistName: "TY MUSIC STUDIO" };
    const manifest = buildActiveProjectManifest({
      state,
      lyrics: [],
      rawLyricsText: "",
      audioName: null,
      audioSizeBytes: 0,
      durationSec: 0,
      bgImageName: null,
      bgVideoName: null,
      logoName: null,
      renderedVideos: {},
    });

    assert.equal(manifest.schemaVersion, 1);
    assert.equal(manifest.projectTitle, "Proyek Tanpa Judul");
    assert.equal(manifest.sharedAssets.audio.available, false);
    assert.equal(manifest.sharedAssets.lyrics.available, false);
    assert.equal(manifest.sharedAssets.render.available, false);
    assert.equal(manifest.lyricLineCount, 0);
    assert.equal(manifest.renderedRatios.length, 0);
    // Does not mutate input state
    assert.equal(state.songTitle, "");
  });

  it("captures all seven shared asset categories and computes readiness items", () => {
    const manifest = buildActiveProjectManifest({
      state: {
        ...DEFAULT_STUDIO_STATE,
        songTitle: "Senja di Studio",
        artistName: "TY MUSIC STUDIO",
        aspectRatio: "9:16",
        socialInstagram: "@tymusicstudio",
        socialYoutube: "@tymusicstudio",
        trimEnabled: true,
        trimStart: 10,
        trimEnd: 40,
      },
      lyrics: [
        { id: "1", time: 12, text: "Lampu kota menyala" },
        { id: "2", time: 16, text: "Nada tetap bernyawa" },
      ],
      rawLyricsText: "[00:12.00] Lampu kota menyala\n[00:16.00] Nada tetap bernyawa",
      audioName: "senja.mp3",
      audioSizeBytes: 4200000,
      durationSec: 180,
      bgImageName: "cover-senja.jpg",
      bgVideoName: "loop.mp4",
      logoName: "logo-ty.png",
      renderedVideos: {
        "9:16": {
          aspectRatio: "9:16",
          blob: new Blob([new Uint8Array([1, 2, 3])], { type: "video/mp4" }),
          filename: "senja-9x16.mp4",
          durationSec: 30,
          width: 1080,
          height: 1920,
          fps: 60,
          extension: "mp4",
          signature: "sig-1",
          renderedAt: Date.now(),
        },
      },
    });

    assert.equal(manifest.projectTitle, "Senja di Studio");
    assert.equal(manifest.hasCustomTrim, true);
    assert.equal(manifest.lyricsSynced, true);
    assert.equal(manifest.socialCount, 2);
    assert.deepEqual(manifest.renderedRatios, ["9:16"]);
    assert.equal(manifest.sharedAssets.audio.available, true);
    assert.equal(manifest.sharedAssets.video.available, true);
    assert.equal(manifest.sharedAssets.image.available, true);
    assert.equal(manifest.sharedAssets.lyrics.available, true);
    assert.equal(manifest.sharedAssets.render.available, true);
    assert.equal(manifest.sharedAssets.promotion.available, true);

    const readiness = summarizeProjectReadiness(manifest);
    assert.equal(readiness.length, 6);
    assert.ok(readiness.every((item) => item.ready));
  });
});
