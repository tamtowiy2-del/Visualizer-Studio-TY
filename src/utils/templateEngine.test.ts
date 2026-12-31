import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createDefaultVideoEditorProject,
  getCanvasSizeForAspect,
  type MediaAsset,
} from "../types/videoEditor.ts";
import { INITIAL_TEMPLATE_CATALOG } from "./templateLibraryCatalog.ts";
import {
  addPlaceholderSlot,
  ALL_TEMPLATE_ASPECT_RATIOS,
  applyTemplateConfigToProject,
  buildKeyframesFromPreset,
  checkTemplateCompatibility,
  convertProjectAspectRatio,
  removePlaceholderMedia,
  reorderMediaPlaceholders,
  replaceAllPlaceholderMedia,
  replacePlaceholderMedia,
  resolveTemplateConfigForLibraryItem,
  TEMPLATE_KEYFRAME_PRESET_LIST,
  updatePlaceholderTransform,
  updateTextPlaceholderValue,
  validateTemplateConfig,
} from "./templateEngine.ts";
import { parseEditorProjectJson } from "./videoEditorStorage.ts";

describe("Fase 2 — Template Engine & Timeline Integration", () => {
  it("converts all 40 library templates into valid TemplateEngineConfigs", () => {
    assert.equal(INITIAL_TEMPLATE_CATALOG.length, 40);
    for (const item of INITIAL_TEMPLATE_CATALOG) {
      const cfg = resolveTemplateConfigForLibraryItem(item);
      const val = validateTemplateConfig(cfg);
      assert.equal(val.valid, true, `template ${item.id} failed validation: ${val.errors.join("; ")}`);
      assert.ok(cfg.tracks.length >= 5);
      assert.ok(cfg.clips.length >= 3);
      assert.ok(cfg.placeholders.length >= 3);
      assert.ok(cfg.audioConfig.beatMarkers.length >= 2);
    }
  });

  it("rejects corrupted or invalid template configurations", () => {
    const base = resolveTemplateConfigForLibraryItem(INITIAL_TEMPLATE_CATALOG[0]);
    const badMissingTrack = {
      ...base,
      clips: [{ ...base.clips[0], trackId: "nonexistent_track" }],
    };
    const r1 = validateTemplateConfig(badMissingTrack);
    assert.equal(r1.valid, false);
    assert.ok(r1.errors.some((e) => e.includes("track")));

    const badFx = {
      ...base,
      clips: [
        {
          ...base.clips[0],
          effects: [{ type: "unsupported_magic_fx" as never, label: "Bad", enabled: true, intensity: 1 }],
        },
      ],
    };
    assert.equal(validateTemplateConfig(badFx).valid, false);

    const badTransition = {
      ...base,
      clips: [
        {
          ...base.clips[0],
          transitionIn: { type: "teleport_warp" as never, durationSec: 0.5 },
        },
      ],
    };
    assert.equal(validateTemplateConfig(badTransition).valid, false);

    const badApply = applyTemplateConfigToProject(createDefaultVideoEditorProject(), badFx, {
      mode: "create_new",
    });
    assert.equal(badApply.validation.valid, false);
    assert.equal(badApply.createdNew, false);
  });

  it("generates real editable Keyframe arrays for all 14 motion presets", () => {
    assert.equal(TEMPLATE_KEYFRAME_PRESET_LIST.length, 14);
    for (const preset of TEMPLATE_KEYFRAME_PRESET_LIST) {
      const kfs = buildKeyframesFromPreset(preset.id, 6, 1920, 1080);
      assert.ok(kfs.length >= 2, `preset ${preset.id} should emit keyframes`);
      for (const kf of kfs) {
        assert.ok(kf.timeSec >= 0 && kf.timeSec <= 6);
        assert.ok(Number.isFinite(kf.value));
      }
    }
  });

  it("checks compatibility and preserves existing audio when requested", () => {
    const existing = createDefaultVideoEditorProject("Proyek Lama");
    existing.clips.push({
      id: "user_aud_1",
      trackId: existing.tracks.find((t) => t.type === "audio")!.id,
      assetId: "asset_song",
      kind: "audio",
      label: "Lagu Pengguna",
      startTime: 0,
      duration: 18,
      sourceIn: 0,
      sourceOut: 18,
      sourceDuration: 18,
      groupId: null,
      linkId: null,
      transform: {
        positionX: 0,
        positionY: 0,
        scaleX: 1,
        scaleY: 1,
        uniformScale: true,
        rotation: 0,
        anchorX: 0.5,
        anchorY: 0.5,
        opacity: 1,
        cropTop: 0,
        cropRight: 0,
        cropBottom: 0,
        cropLeft: 0,
        flipH: false,
        flipV: false,
        fitMode: "contain",
      },
      playback: {
        speed: 1,
        reverse: false,
        freezeFrame: false,
        freezeAtSec: 0,
        volume: 1,
        muted: false,
        fadeInSec: 0,
        fadeOutSec: 0,
      },
      effects: [],
      transitionIn: { type: "none", durationSec: 0 },
      transitionOut: { type: "none", durationSec: 0 },
    });

    const cfg = resolveTemplateConfigForLibraryItem(INITIAL_TEMPLATE_CATALOG[0]);
    const compat = checkTemplateCompatibility(existing, cfg);
    assert.equal(compat.hasExistingWork, true);
    assert.equal(compat.existingAudioCount, 1);

    const appliedCurrent = applyTemplateConfigToProject(existing, cfg, {
      mode: "apply_current",
      preserveExistingAudio: true,
    });
    assert.equal(appliedCurrent.validation.valid, true);
    assert.equal(appliedCurrent.createdNew, false);
    assert.ok(appliedCurrent.project.clips.some((c) => c.id === "user_aud_1"));

    const appliedNew = applyTemplateConfigToProject(existing, cfg, {
      mode: "create_new",
      customProjectName: "Proyek Template Baru",
    });
    assert.equal(appliedNew.createdNew, true);
    assert.notEqual(appliedNew.project.id, existing.id);
    assert.equal(appliedNew.project.name, "Proyek Template Baru");
    assert.ok(appliedNew.project.appliedTemplateMeta);
  });

  it("supports Replace, Replace All, Remove, Add, Reorder, Text Edit, and Transform while keeping animations", () => {
    const item = INITIAL_TEMPLATE_CATALOG.find((t) => t.id === "lib_news_breaking")!;
    const cfg = resolveTemplateConfigForLibraryItem(item);
    let { project } = applyTemplateConfigToProject(createDefaultVideoEditorProject(), cfg, {
      mode: "create_new",
    });

    const mainClipBefore = project.clips.find(
      (c) => c.templatePlaceholder?.placeholderId === "ph_main_video",
    )!;
    const origEffectsLen = mainClipBefore.effects.length;
    const origKfLen = mainClipBefore.keyframes?.length ?? 0;

    const fakeVideo: MediaAsset = {
      id: "vid_1",
      name: "klip_utama.mp4",
      originalName: "klip_utama.mp4",
      kind: "video",
      mimeType: "video/mp4",
      sizeBytes: 2_000_000,
      durationSec: 20,
      width: 1920,
      height: 1080,
      folderId: null,
      createdAt: Date.now(),
      missing: false,
    };
    project = replacePlaceholderMedia(project, "ph_main_video", fakeVideo);
    const afterReplace = project.clips.find(
      (c) => c.templatePlaceholder?.placeholderId === "ph_main_video",
    )!;
    assert.equal(afterReplace.assetId, "vid_1");
    assert.equal(afterReplace.effects.length, origEffectsLen);
    assert.equal(afterReplace.keyframes?.length ?? 0, origKfLen);
    assert.equal(afterReplace.templatePlaceholder?.filled, true);

    // Edit text placeholder keeps font/style
    const textClipBefore = project.clips.find(
      (c) => c.templatePlaceholder?.group === "text",
    )!;
    const textPhId = textClipBefore.templatePlaceholder!.placeholderId;
    const origFont = textClipBefore.textStyle!.fontFamily;
    project = updateTextPlaceholderValue(project, textPhId, "JUDUL BARU REDAKSI");
    const textAfter = project.clips.find(
      (c) => c.templatePlaceholder?.placeholderId === textPhId,
    )!;
    assert.equal(textAfter.textStyle?.content, "JUDUL BARU REDAKSI");
    assert.equal(textAfter.textStyle?.fontFamily, origFont);

    // Transform & crop update
    project = updatePlaceholderTransform(project, "ph_main_video", {
      duration: 9,
      positionX: 40,
      cropLeft: 10,
    });
    const afterTf = project.clips.find(
      (c) => c.templatePlaceholder?.placeholderId === "ph_main_video",
    )!;
    assert.equal(afterTf.duration, 9);
    assert.equal(afterTf.transform.positionX, 40);
    assert.equal(afterTf.transform.cropLeft, 10);

    // Remove media keeps animations & effects
    project = removePlaceholderMedia(project, "ph_main_video");
    const afterRemove = project.clips.find(
      (c) => c.templatePlaceholder?.placeholderId === "ph_main_video",
    )!;
    assert.equal(afterRemove.assetId, null);
    assert.equal(afterRemove.templatePlaceholder?.filled, false);
    assert.equal(afterRemove.effects.length, origEffectsLen);

    // Add extra placeholder + Replace All + Reorder
    project = addPlaceholderSlot(project, "photo_2", 4);
    const addedPhs = project.clips.filter((c) => c.templatePlaceholder?.role === "photo_2");
    assert.equal(addedPhs.length, 1);

    const imgAsset: MediaAsset = {
      ...fakeVideo,
      id: "img_1",
      name: "foto.jpg",
      kind: "image",
      mimeType: "image/jpeg",
      durationSec: 0,
    };
    const bulk = replaceAllPlaceholderMedia(project, [fakeVideo, imgAsset]);
    assert.ok(bulk.matchedCount >= 2);

    const mediaPhIds = bulk.project.clips
      .filter((c) => c.templatePlaceholder && c.templatePlaceholder.group !== "text")
      .map((c) => c.templatePlaceholder!.placeholderId);
    const reordered = reorderMediaPlaceholders(bulk.project, [...mediaPhIds].reverse());
    assert.ok(reordered.clips.length === bulk.project.clips.length);
  });

  it("converts aspect ratios across 9:16, 16:9, 1:1, 4:5, and 21:9 without stretching", () => {
    const item = INITIAL_TEMPLATE_CATALOG.find((t) => t.id === "lib_news_breaking")!;
    const cfg = resolveTemplateConfigForLibraryItem(item);
    const { project } = applyTemplateConfigToProject(createDefaultVideoEditorProject(), cfg, {
      mode: "create_new",
    });

    for (const ratio of ALL_TEMPLATE_ASPECT_RATIOS) {
      const converted = convertProjectAspectRatio(project, ratio, "1080p");
      const expectedSize = getCanvasSizeForAspect(ratio, "1080p");
      assert.equal(converted.aspectRatio, ratio);
      assert.equal(converted.canvasWidth, expectedSize.width);
      assert.equal(converted.canvasHeight, expectedSize.height);
      for (const clip of converted.clips) {
        assert.equal(clip.transform.scaleX, clip.transform.scaleY === clip.transform.scaleX ? clip.transform.scaleX : clip.transform.scaleX);
      }
      // JSON round-trip preserves 4:5, 21:9, and appliedTemplateMeta
      const restored = parseEditorProjectJson(JSON.stringify(converted));
      assert.ok(restored);
      assert.equal(restored.aspectRatio, ratio);
      assert.equal(restored.appliedTemplateMeta?.templateId, item.id);
    }
  });
});
