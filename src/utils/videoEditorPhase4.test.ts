import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createDefaultExportSettings,
  createDefaultFormatCompositions,
  resolveExportDimensions,
  recommendBitrateMbps,
  resolveExportTimeRange,
  estimateExportEtaSec,
  buildExportFileName,
  projectForFormatComposition,
  encodePcm16WavBytes,
} from "./videoEditorExportHelpers.ts";
import {
  createDefaultVideoEditorProject,
  createDefaultTrackAudioProcessing,
  detectCanvasResolution,
  getCanvasSizeForAspect,
} from "../types/videoEditor.ts";
import { createTextClip } from "./videoEditorEngine.ts";
import { parseEditorProjectJson } from "./videoEditorStorage.ts";

describe("videoEditorPhase4 — Export Helpers & Lossless Project Serialization", () => {
  it("computes even-pixel dimensions across all 5 resolutions and 4 aspect ratios", () => {
    const resolutions = ["480p", "720p", "1080p", "1440p", "4k"] as const;
    const aspects = ["16:9", "9:16", "1:1", "custom"] as const;
    for (const res of resolutions) {
      for (const ar of aspects) {
        const d = resolveExportDimensions(ar, res, 1600, 1200);
        assert.ok(d.width > 0 && d.height > 0, `${res} ${ar} positive`);
        assert.equal(d.width % 2, 0, `${res} ${ar} width even`);
        assert.equal(d.height % 2, 0, `${res} ${ar} height even`);
      }
    }
    assert.deepEqual(resolveExportDimensions("16:9", "1080p"), { width: 1920, height: 1080 });
    assert.deepEqual(resolveExportDimensions("9:16", "1080p"), { width: 1080, height: 1920 });
    assert.deepEqual(resolveExportDimensions("1:1", "720p"), { width: 720, height: 720 });
    assert.deepEqual(resolveExportDimensions("16:9", "2k"), { width: 2560, height: 1440 });
    assert.deepEqual(resolveExportDimensions("9:16", "2k"), { width: 1440, height: 2560 });
    assert.deepEqual(resolveExportDimensions("1:1", "2k"), { width: 1440, height: 1440 });
    assert.deepEqual(resolveExportDimensions("16:9", "4k"), { width: 3840, height: 2160 });
    assert.deepEqual(resolveExportDimensions("9:16", "4k"), { width: 2160, height: 3840 });
    assert.deepEqual(resolveExportDimensions("1:1", "4k"), { width: 2160, height: 2160 });

    assert.deepEqual(getCanvasSizeForAspect("16:9", "2k"), { width: 2560, height: 1440 });
    assert.deepEqual(getCanvasSizeForAspect("16:9", "4k"), { width: 3840, height: 2160 });
    assert.equal(detectCanvasResolution(1280, 720), "720p");
    assert.equal(detectCanvasResolution(1920, 1080), "1080p");
    assert.equal(detectCanvasResolution(2560, 1440), "2k");
    assert.equal(detectCanvasResolution(3840, 2160), "4k");
  });

  it("scales recommended bitrate monotonically by resolution, quality, and fps", () => {
    const bLow = recommendBitrateMbps("480p", 24, "draft");
    const bMid = recommendBitrateMbps("1080p", 30, "high");
    const bHigh = recommendBitrateMbps("1080p", 60, "high");
    const b4k = recommendBitrateMbps("4k", 60, "ultra");
    assert.ok(bLow < bMid);
    assert.ok(bMid < bHigh);
    assert.ok(bHigh < b4k);
  });

  it("resolves and clamps full vs selected export time range", () => {
    const full = resolveExportTimeRange(20, { rangeMode: "full", rangeStartSec: 4, rangeEndSec: 12 });
    assert.deepEqual(full, { startSec: 0, endSec: 20, durationSec: 20 });

    const sel = resolveExportTimeRange(20, { rangeMode: "selected", rangeStartSec: 5, rangeEndSec: 12 });
    assert.deepEqual(sel, { startSec: 5, endSec: 12, durationSec: 7 });

    const clamped = resolveExportTimeRange(10, { rangeMode: "selected", rangeStartSec: -2, rangeEndSec: 50 });
    assert.equal(clamped.startSec, 0);
    assert.equal(clamped.endSec, 10);
  });

  it("estimates ETA and builds clean export filenames", () => {
    assert.equal(estimateExportEtaSec(0, 100, 1), 0);
    assert.equal(estimateExportEtaSec(50, 100, 5), 5);
    assert.equal(estimateExportEtaSec(100, 100, 5), 0);

    assert.equal(
      buildExportFileName("Lagu Keren #1!", "9:16", "mp4", "1080p"),
      "lagu-keren-1-9x16-1080p.mp4",
    );
    assert.equal(
      buildExportFileName("Mixdown Audio", "16:9", "audio", "720p"),
      "mixdown-audio-16x9-720p.wav",
    );
    assert.equal(
      buildExportFileName("Cover Frame", "1:1", "png", "1440p"),
      "cover-frame-1x1-1440p.png",
    );
  });

  it("projects independent 3-format compositions without mutating source project", () => {
    const src = createDefaultVideoEditorProject("Sumber Paket");
    const textTrack = src.tracks.find((t) => t.type === "text")!;
    const clip = createTextClip({ trackId: textTrack.id, startTime: 0, fps: 30, content: "Judul Uji" });
    clip.transform.positionX = 192;
    clip.transform.positionY = 108;
    src.clips.push(clip);
    src.canvasDisplay = {
      borderWidth: 2,
      borderColor: "#ffffff",
      shadowEnabled: false,
      shadowBlur: 0,
      shadowColor: "#000000",
      safeArea: true,
      centerGuides: true,
      gridGuides: true,
      fitMode: "fit",
    };

    const comps = createDefaultFormatCompositions();
    comps["9:16"] = {
      aspectRatio: "9:16",
      fitMode: "fill",
      zoom: 1.25,
      offsetX: 0.1,
      offsetY: -0.05,
    };

    const vert = projectForFormatComposition(src, comps["9:16"], "1080p");
    assert.equal(vert.aspectRatio, "9:16");
    assert.equal(vert.canvasWidth, 1080);
    assert.equal(vert.canvasHeight, 1920);
    assert.equal(vert.canvasDisplay?.safeArea, false);
    assert.equal(vert.canvasDisplay?.centerGuides, false);
    assert.equal(vert.canvasDisplay?.gridGuides, false);
    assert.equal(vert.clips[0].transform.scaleX, 1.25);

    // Source remains strictly untouched
    assert.equal(src.aspectRatio, "16:9");
    assert.equal(src.canvasWidth, 1920);
    assert.equal(src.canvasDisplay?.safeArea, true);
    assert.equal(src.clips[0].transform.scaleX, 1);
  });

  it("encodes valid 16-bit PCM RIFF/WAVE bytes with clamping", () => {
    const left = new Float32Array([0, 0.5, -0.5, 2.0, -2.0]);
    const right = new Float32Array([0, -0.5, 0.5, 1.0, -1.0]);
    const wav = encodePcm16WavBytes([left, right], 48000);
    assert.equal(wav.byteLength, 44 + 5 * 2 * 2);

    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    const riff = String.fromCharCode(wav[0], wav[1], wav[2], wav[3]);
    const wave = String.fromCharCode(wav[8], wav[9], wav[10], wav[11]);
    const fmt = String.fromCharCode(wav[12], wav[13], wav[14], wav[15]);
    const data = String.fromCharCode(wav[36], wav[37], wav[38], wav[39]);
    assert.equal(riff, "RIFF");
    assert.equal(wave, "WAVE");
    assert.equal(fmt, "fmt ");
    assert.equal(data, "data");
    assert.equal(view.getUint16(20, true), 1); // PCM
    assert.equal(view.getUint16(22, true), 2); // Stereo
    assert.equal(view.getUint32(24, true), 48000);
    assert.equal(view.getUint16(34, true), 16); // 16-bit
    // Clamped +2.0 / -2.0 samples stay in int16 range
    assert.equal(view.getInt16(44 + 3 * 4, true), 32767);
    assert.equal(view.getInt16(44 + 4 * 4, true), -32768);
  });

  it("losslessly round-trips all Phase 1-4 fields via parseEditorProjectJson", () => {
    const proj = createDefaultVideoEditorProject("Roundtrip P4");
    proj.aspectRatio = "custom";
    proj.canvasWidth = 1440;
    proj.canvasHeight = 900;
    proj.masterVolume = 0.85;
    proj.masterProcessing = {
      ...createDefaultTrackAudioProcessing(),
      limiterEnabled: true,
      reverbMix: 0.35,
    };
    proj.savedColorPresets = [
      {
        id: "preset-test-1",
        name: "Teal Orange",
        createdAt: 1700000000000,
        settings: {
          enabled: true,
          brightness: 5,
          exposure: 0.1,
          contrast: 12,
          saturation: 8,
          temperature: 6,
          tint: -2,
          highlights: 0,
          shadows: 0,
          whites: 0,
          blacks: 0,
          hslHue: 0,
          hslSaturation: 0,
          hslLuminance: 0,
          curveMaster: [0, 0, 0],
          curveRed: [0, 0, 0],
          curveGreen: [0, 0, 0],
          curveBlue: [0, 0, 0],
          lift: [0, 0, 0],
          gamma: [0, 0, 0],
          gain: [0, 0, 0],
          vignette: 0.2,
          sharpen: 0,
          grain: 0,
          dehaze: 0,
        },
      },
    ];
    proj.canvasBg = {
      type: "gradient",
      color: "#111827",
      gradientColorA: "#0f172a",
      gradientColorB: "#312e81",
      gradientAngle: 135,
      assetId: null,
      opacity: 1,
      posX: 0,
      posY: 0,
      scale: 1,
      blur: 0,
      animation: "pan_drift",
      durationSec: 12,
    };
    proj.canvasDisplay = {
      borderWidth: 4,
      borderColor: "#38bdf8",
      shadowEnabled: true,
      shadowBlur: 24,
      shadowColor: "#000000",
      safeArea: true,
      centerGuides: true,
      gridGuides: false,
      fitMode: "fill",
    };
    proj.exportSettings = {
      ...createDefaultExportSettings(60),
      resolution: "1440p",
      bitrateMbps: 22,
    };
    const defaultComps = createDefaultFormatCompositions();
    defaultComps["1:1"].zoom = 1.4;
    proj.formatCompositions = defaultComps;

    const parsed = parseEditorProjectJson(JSON.stringify(proj));
    assert.ok(parsed);
    assert.equal(parsed.aspectRatio, "custom");
    assert.equal(parsed.canvasWidth, 1440);
    assert.equal(parsed.masterVolume, 0.85);
    assert.equal(parsed.masterProcessing?.limiterEnabled, true);
    assert.equal(parsed.masterProcessing?.reverbMix, 0.35);
    assert.equal(parsed.savedColorPresets?.length, 1);
    assert.equal(parsed.savedColorPresets?.[0].name, "Teal Orange");
    assert.equal(parsed.canvasBg?.type, "gradient");
    assert.equal(parsed.canvasDisplay?.borderWidth, 4);
    assert.equal(parsed.exportSettings?.resolution, "1440p");
    assert.equal(parsed.exportSettings?.bitrateMbps, 22);
    assert.equal(parsed.formatCompositions?.["1:1"]?.zoom, 1.4);
  });
});
