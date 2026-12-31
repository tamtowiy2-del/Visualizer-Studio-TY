import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createDefaultPlayback,
  createDefaultTextStyle,
  createDefaultTransform,
  createDefaultVideoEditorProject,
} from "../types/videoEditor.ts";
import {
  createDefaultExportSettings,
  createDefaultFormatCompositions,
  projectForFormatComposition,
  resolveExportDimensions,
} from "./videoEditorExportHelpers.ts";
import {
  analyzeTemplateStorageOptimization,
  auditProjectStorageAssets,
  deleteCustomExportPreset,
  estimateOutputFileSizeMb,
  getExportPresetById,
  loadCustomExportPresets,
  normalizeCustomExportPreset,
  renameCustomExportPreset,
  saveCustomExportPreset,
  TEMPLATE_EXPORT_PRESETS,
  validateTemplateRenderReadiness,
} from "./templateExportPresets.ts";
import { upsertCreatorRecord, buildDefaultElementRules, extractTemplateConfigFromProject } from "./templateCreator.ts";
import { createUserTemplateRecord } from "./templateLibraryEngine.ts";

describe("Fase 4 — Export Presets, Multi-Format Projection, Render Validation & Storage Audit", () => {
  it("resolves exact even-pixel dimensions for all 5 aspect ratios including 4:5 and 21:9", () => {
    assert.deepEqual(resolveExportDimensions("16:9", "1080p"), { width: 1920, height: 1080 });
    assert.deepEqual(resolveExportDimensions("9:16", "1080p"), { width: 1080, height: 1920 });
    assert.deepEqual(resolveExportDimensions("1:1", "1080p"), { width: 1080, height: 1080 });
    assert.deepEqual(resolveExportDimensions("4:5", "1080p"), { width: 1080, height: 1350 });
    assert.deepEqual(resolveExportDimensions("21:9", "1080p"), { width: 2520, height: 1080 });
    assert.deepEqual(resolveExportDimensions("4:5", "2k"), { width: 1440, height: 1800 });
    assert.deepEqual(resolveExportDimensions("21:9", "720p"), { width: 1680, height: 720 });
  });

  it("provides all 7 platform export presets with valid engine-supported settings", () => {
    assert.equal(TEMPLATE_EXPORT_PRESETS.length, 7);
    const ids = TEMPLATE_EXPORT_PRESETS.map((p) => p.id);
    for (const req of [
      "tiktok",
      "instagram_reels",
      "youtube_shorts",
      "youtube_landscape",
      "facebook_reels",
      "instagram_feed",
      "custom",
    ] as const) {
      assert.ok(ids.includes(req), `preset ${req} present`);
      const p = getExportPresetById(req);
      assert.ok(p.bitrateMbps > 0);
      assert.ok([24, 25, 30, 50, 60].includes(p.fps));
    }
    assert.equal(getExportPresetById("instagram_feed").aspectRatio, "4:5");
    assert.equal(getExportPresetById("youtube_shorts").fps, 60);
    assert.ok(estimateOutputFileSizeMb(10, 10, 192) > 12);
  });

  it("scales typography proportionally without stretching media or mutating source project", () => {
    const proj = createDefaultVideoEditorProject("Multi-Format Test");
    const vidTrack = proj.tracks.find((t) => t.type === "video")!;
    const txtTrack = proj.tracks.find((t) => t.type === "text")!;
    proj.clips.push(
      {
        id: "c_v",
        trackId: vidTrack.id,
        assetId: "a_1",
        kind: "video",
        label: "Main",
        startTime: 0,
        duration: 10,
        sourceIn: 0,
        sourceOut: 10,
        sourceDuration: 10,
        groupId: null,
        linkId: null,
        transform: createDefaultTransform("cover"),
        playback: createDefaultPlayback(),
        effects: [],
        transitionIn: { type: "none", durationSec: 0 },
        transitionOut: { type: "none", durationSec: 0 },
        keyframes: [],
      },
      {
        id: "c_t",
        trackId: txtTrack.id,
        assetId: null,
        kind: "text",
        label: "Title",
        startTime: 0,
        duration: 10,
        sourceIn: 0,
        sourceOut: 10,
        sourceDuration: 0,
        groupId: null,
        linkId: null,
        transform: createDefaultTransform("custom"),
        playback: createDefaultPlayback(),
        effects: [],
        transitionIn: { type: "none", durationSec: 0 },
        transitionOut: { type: "none", durationSec: 0 },
        keyframes: [],
        textStyle: { ...createDefaultTextStyle("JUDUL BESAR"), fontSize: 120 },
      },
    );

    const comps = createDefaultFormatCompositions();
    const feed = projectForFormatComposition(proj, { ...comps["1:1"], aspectRatio: "4:5" }, "720p");
    assert.equal(feed.canvasWidth, 720);
    assert.equal(feed.canvasHeight, 900);
    assert.equal(feed.clips[1].textStyle?.fontSize, 80); // 120 * (720 / 1080)
    assert.equal(proj.clips[1].textStyle?.fontSize, 120); // source untouched!
  });

  it("validates pre-render readiness and catches audio-only errors, missing assets, and 4K advisories", () => {
    const empty = createDefaultVideoEditorProject("Kosong");
    const audErr = validateTemplateRenderReadiness(empty, {
      ...createDefaultExportSettings(30),
      format: "audio",
    });
    assert.equal(audErr.ready, false);
    assert.ok(audErr.errors.length > 0);

    empty.assets.push({
      id: "a_miss",
      name: "hilang.mp4",
      originalName: "hilang.mp4",
      kind: "video",
      mimeType: "video/mp4",
      sizeBytes: 1000,
      durationSec: 5,
      width: 1920,
      height: 1080,
      folderId: null,
      createdAt: Date.now(),
      blobKey: "k_miss",
      missing: true,
    });
    const heavy = validateTemplateRenderReadiness(empty, {
      ...createDefaultExportSettings(60),
      resolution: "4k",
    });
    assert.equal(heavy.ready, true);
    assert.equal(heavy.missingAssetCount, 1);
    assert.ok(heavy.warnings.some((w) => w.includes("4K")));
  });

  it("audits missing, unused, and duplicate project assets and detects prunable template snapshots", () => {
    const proj = createDefaultVideoEditorProject("Audit Project");
    proj.assets.push(
      {
        id: "a1",
        name: "clip.mp4",
        originalName: "clip.mp4",
        kind: "video",
        mimeType: "video/mp4",
        sizeBytes: 5000,
        durationSec: 8,
        width: 1920,
        height: 1080,
        folderId: null,
        createdAt: 1,
        blobKey: "b1",
        missing: false,
      },
      {
        id: "a2",
        name: "clip.mp4",
        originalName: "clip.mp4",
        kind: "video",
        mimeType: "video/mp4",
        sizeBytes: 5000,
        durationSec: 8,
        width: 1920,
        height: 1080,
        folderId: null,
        createdAt: 2,
        blobKey: "b2",
        missing: false,
      },
      {
        id: "a3",
        name: "ghost.wav",
        originalName: "ghost.wav",
        kind: "audio",
        mimeType: "audio/wav",
        sizeBytes: 2000,
        durationSec: 3,
        width: 0,
        height: 0,
        folderId: null,
        createdAt: 3,
        blobKey: "b3",
        missing: true,
      },
    );
    const vidTrack = proj.tracks.find((t) => t.type === "video")!;
    proj.clips.push({
      id: "c1",
      trackId: vidTrack.id,
      assetId: "a1",
      kind: "video",
      label: "Used",
      startTime: 0,
      duration: 8,
      sourceIn: 0,
      sourceOut: 8,
      sourceDuration: 8,
      groupId: null,
      linkId: null,
      transform: createDefaultTransform("cover"),
      playback: createDefaultPlayback(),
      effects: [],
      transitionIn: { type: "none", durationSec: 0 },
      transitionOut: { type: "none", durationSec: 0 },
      keyframes: [],
    });

    const audit = auditProjectStorageAssets(proj);
    assert.equal(audit.totalAssets, 3);
    assert.deepEqual(audit.missingAssetIds, ["a3"]);
    assert.deepEqual(audit.unusedAssetIds, ["a2", "a3"]);
    assert.equal(audit.duplicateAssetGroups.length, 1);

    // Template storage optimizer
    const cfg = extractTemplateConfigFromProject(proj, {
      id: "t1",
      name: "Promo",
      category: "social_content",
      description: "",
    });
    const rules = buildDefaultElementRules(cfg);
    let rec = upsertCreatorRecord(undefined, cfg, rules);
    rec = upsertCreatorRecord(rec, cfg, rules);
    rec = upsertCreatorRecord(rec, cfg, rules);
    rec = upsertCreatorRecord(rec, cfg, rules);
    const tpl1 = createUserTemplateRecord(
      {
        name: "Promo",
        category: "social_content",
        subcategory: "Reels",
        description: "",
        tags: [],
        duration: 8,
        aspectRatios: ["16:9"],
        requiredMedia: 1,
        templateType: "video",
      },
      undefined,
      "t1",
    );
    const tpl2 = { ...tpl1, id: "t2" };
    const report = analyzeTemplateStorageOptimization([tpl1, tpl2], { t1: rec }, 2);
    assert.equal(report.duplicateTemplateGroups.length, 1);
    assert.equal(report.prunableSnapshotCount, 2);
    assert.ok(report.estimatedReclaimableBytes > 0);
  });

  it("supports CRUD persistence and sanitization for saved custom export presets", () => {
    const map = new Map<string, string>();
    const memStorage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };

    const emptyErr = saveCustomExportPreset(
      {
        label: "   ",
        aspectRatio: "4:5",
        settings: createDefaultExportSettings(30),
      },
      undefined,
      memStorage,
    );
    assert.equal(emptyErr.ok, false);

    const savedRes = saveCustomExportPreset(
      {
        label: "IG Feed Tajam",
        aspectRatio: "4:5",
        settings: {
          ...createDefaultExportSettings(60),
          resolution: "1080p",
          bitrateMbps: 14,
        },
      },
      undefined,
      memStorage,
    );
    assert.equal(savedRes.ok, true);
    assert.ok(savedRes.saved);
    assert.equal(loadCustomExportPresets(memStorage).length, 1);

    const renamed = renameCustomExportPreset(savedRes.saved!.id, "IG Feed Master", memStorage);
    assert.equal(renamed.ok, true);
    assert.equal(renamed.presets[0].label, "IG Feed Master");

    const updated = saveCustomExportPreset(
      {
        label: "IG Feed Master",
        aspectRatio: "21:9",
        settings: {
          ...createDefaultExportSettings(24),
          resolution: "2k",
          bitrateMbps: 999, // clamped to 80
        },
      },
      savedRes.saved!.id,
      memStorage,
    );
    assert.equal(updated.ok, true);
    assert.equal(updated.presets[0].aspectRatio, "21:9");
    assert.equal(updated.presets[0].bitrateMbps, 80);

    const badNorm = normalizeCustomExportPreset({ id: "x", label: "" });
    assert.equal(badNorm, null);

    const deleted = deleteCustomExportPreset(savedRes.saved!.id, memStorage);
    assert.equal(deleted.ok, true);
    assert.equal(deleted.presets.length, 0);
  });

  it("includes optional 4:5 and 21:9 compositions in default format compositions", () => {
    const comps = createDefaultFormatCompositions();
    assert.deepEqual(Object.keys(comps).sort(), ["16:9", "1:1", "21:9", "4:5", "9:16"]);
    assert.equal(comps["4:5"].aspectRatio, "4:5");
    assert.equal(comps["21:9"].aspectRatio, "21:9");
  });
});
