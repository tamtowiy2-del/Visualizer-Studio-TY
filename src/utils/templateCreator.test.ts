import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createDefaultPlayback,
  createDefaultTextStyle,
  createDefaultTransform,
  createDefaultVideoEditorProject,
} from "../types/videoEditor.ts";
import {
  applyElementRulesToConfig,
  buildDefaultElementRules,
  buildTemplateExportPackage,
  bumpTemplateVersion,
  checkProjectForTemplateExport,
  duplicateVersionAsNewTemplate,
  extractTemplateConfigFromProject,
  instantiateImportedPackage,
  migrateTemplateConfig,
  restoreTemplateVersion,
  upsertCreatorRecord,
  validateAndParseTemplatePackage,
} from "./templateCreator.ts";
import { createUserTemplateRecord } from "./templateLibraryEngine.ts";

describe("Fase 3 — Template Creator & Customization Engine", () => {
  const buildSampleProject = () => {
    const p = createDefaultVideoEditorProject("Proyek Promo Kopi");
    const vidTrack = p.tracks.find((t) => t.type === "video")!;
    const txtTrack = p.tracks.find((t) => t.type === "text")!;
    const audTrack = p.tracks.find((t) => t.type === "audio")!;
    p.clips.push(
      {
        id: "c_vid",
        trackId: vidTrack.id,
        assetId: null,
        kind: "video",
        label: "Main Video",
        startTime: 0,
        duration: 8,
        sourceIn: 0,
        sourceOut: 8,
        sourceDuration: 8,
        groupId: null,
        linkId: null,
        transform: createDefaultTransform("cover"),
        playback: createDefaultPlayback(),
        effects: [{ id: "fx1", type: "vignette", label: "Vignette", enabled: true, intensity: 0.4 }],
        transitionIn: { type: "fade", durationSec: 0.5, intensity: 1 },
        transitionOut: { type: "none", durationSec: 0 },
        keyframes: [{ id: "k1", property: "scaleX", timeSec: 0, value: 1, easing: "linear" }],
      },
      {
        id: "c_txt",
        trackId: txtTrack.id,
        assetId: null,
        kind: "text",
        label: "Judul Promo",
        startTime: 0,
        duration: 8,
        sourceIn: 0,
        sourceOut: 8,
        sourceDuration: 0,
        groupId: null,
        linkId: null,
        transform: createDefaultTransform("custom"),
        playback: createDefaultPlayback(),
        effects: [],
        transitionIn: { type: "none", durationSec: 0 },
        transitionOut: { type: "none", durationSec: 0 },
        keyframes: [],
        textStyle: createDefaultTextStyle("PROMO AKHIR PEKAN"),
      },
      {
        id: "c_aud",
        trackId: audTrack.id,
        assetId: null,
        kind: "audio",
        label: "Background Music",
        startTime: 0,
        duration: 8,
        sourceIn: 0,
        sourceOut: 8,
        sourceDuration: 8,
        groupId: null,
        linkId: null,
        transform: createDefaultTransform("custom"),
        playback: { ...createDefaultPlayback(), volume: 0.8, fadeInSec: 0.3, fadeOutSec: 0.6 },
        effects: [],
        transitionIn: { type: "none", durationSec: 0 },
        transitionOut: { type: "none", durationSec: 0 },
        keyframes: [],
      },
    );
    return p;
  };

  it("checks project compatibility and extracts full editable template config", () => {
    const proj = buildSampleProject();
    const compat = checkProjectForTemplateExport(proj);
    assert.equal(compat.compatible, true);
    assert.equal(compat.clipCount, 3);
    assert.equal(compat.audioClipCount, 1);

    const cfg = extractTemplateConfigFromProject(proj, {
      id: "tpl_coffee",
      name: "Promo Kopi Kustom",
      category: "business_product",
      description: "Template promo kopi buatan pengguna.",
    });
    assert.equal(cfg.tracks.length, proj.tracks.length);
    assert.equal(cfg.clips.length, 3);
    assert.equal(cfg.placeholders.length, 3);
    assert.equal(cfg.clips[0].effects?.[0]?.type, "vignette");
    assert.equal(cfg.clips[0].keyframes?.length, 1);
  });

  it("enforces per-element access modes (editable / replaceable / locked / hidden)", () => {
    const cfg = extractTemplateConfigFromProject(buildSampleProject(), {
      id: "tpl_rules",
      name: "Rules Test",
      category: "social_content",
      description: "Testing element rules",
    });
    const rules = buildDefaultElementRules(cfg);
    assert.ok(rules.some((r) => r.elementKind === "background" && r.accessMode === "replaceable"));
    assert.ok(rules.some((r) => r.elementKind === "animation" && r.accessMode === "locked"));

    // Lock the title and hide the music placeholder
    const modified = rules.map((r) => {
      if (r.elementKind === "title") return { ...r, accessMode: "locked" as const };
      if (r.elementKind === "music") return { ...r, accessMode: "hidden" as const };
      return r;
    });
    const applied = applyElementRulesToConfig(cfg, modified);
    assert.equal(
      applied.placeholders.find((p) => p.role === "main_title")?.accessMode,
      "locked",
    );
    assert.equal(
      applied.placeholders.find((p) => p.role === "background_music")?.accessMode,
      "hidden",
    );
  });

  it("maintains immutable version history, restore, and duplicate-version isolation", () => {
    const cfg = extractTemplateConfigFromProject(buildSampleProject(), {
      id: "tpl_ver",
      name: "Versioned Template",
      category: "cinematic",
      description: "V1",
    });
    const rules = buildDefaultElementRules(cfg);
    const v1 = upsertCreatorRecord(undefined, cfg, rules, { versionNote: "Initial" });
    assert.equal(v1.version, "1.0.0");
    assert.equal(v1.versions.length, 1);

    const updatedCfg = { ...v1.config, name: "Versioned Template Edited" };
    const v2 = upsertCreatorRecord(v1, updatedCfg, rules, { versionNote: "Edit title" });
    assert.equal(v2.version, "1.1.0");
    assert.equal(v2.versions.length, 2);
    // Original v1 snapshot stays untouched!
    assert.equal(v2.versions[1].config.name, "Versioned Template");

    const restored = restoreTemplateVersion(v2, "1.0.0");
    assert.ok(restored);
    assert.equal(restored!.version, "1.2.0");
    assert.equal(restored!.config.name, "Versioned Template");

    const libItem = createUserTemplateRecord({
      name: "Versioned Template",
      category: "cinematic",
      subcategory: "Trailer",
      description: "V1",
      tags: ["cinema"],
      duration: 8,
      aspectRatios: ["16:9"],
      requiredMedia: 1,
      templateType: "video",
    }, undefined, "tpl_ver");
    const dup = duplicateVersionAsNewTemplate(v2, libItem, "1.0.0");
    assert.notEqual(dup.libraryItem.id, libItem.id);
    assert.equal(dup.record.version, "1.0.0");
    assert.ok(dup.libraryItem.name.includes("Salinan"));
    assert.equal(bumpTemplateVersion("2.3.4", "patch"), "2.3.5");
  });

  it("exports, validates, blocks malicious scripts, and re-imports safe template packages", () => {
    const cfg = extractTemplateConfigFromProject(buildSampleProject(), {
      id: "tpl_pkg",
      name: "Paket Ekspor Test",
      category: "business_product",
      description: "Package roundtrip",
    });
    const rules = buildDefaultElementRules(cfg);
    const lib = createUserTemplateRecord(
      {
        name: "Paket Ekspor Test",
        category: "business_product",
        subcategory: "Product Ad",
        description: "Package roundtrip",
        tags: ["promo", "kopi"],
        duration: 8,
        aspectRatios: ["16:9"],
        requiredMedia: 1,
        templateType: "promo",
      },
      undefined,
      "tpl_pkg",
    );

    const pkg = buildTemplateExportPackage(lib, cfg, rules, {
      thumbnailDataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
    });
    assert.equal(pkg.format, "ty-template-package");
    assert.ok(pkg.checksum.startsWith("fnv1a_"));
    assert.ok(pkg.effectReferences.includes("vignette"));

    const parsed = validateAndParseTemplatePackage(JSON.stringify(pkg));
    assert.equal(parsed.valid, true);
    assert.ok(parsed.packageData);
    const imported = instantiateImportedPackage(parsed.packageData!);
    assert.notEqual(imported.libraryItem.id, lib.id);
    assert.equal(imported.libraryItem.hasCreatorConfig, true);
    assert.equal(imported.record.config.clips.length, 3);

    // Block malicious script injection!
    const poisoned = JSON.stringify({
      ...pkg,
      metadata: { ...pkg.metadata, name: "<script>alert(1)</script>" },
    });
    const rejected = validateAndParseTemplatePackage(poisoned);
    assert.equal(rejected.valid, false);
    assert.ok(rejected.errors.some((e) => e.toLowerCase().includes("skrip")));

    // Block corrupted JSON
    assert.equal(validateAndParseTemplatePackage("{not-json").valid, false);

    // Verify migration of partial older config
    const migrated = migrateTemplateConfig({ id: "old_1", name: "Old" });
    assert.equal(migrated.defaultAspectRatio, "16:9");
    assert.equal(migrated.version, "1.0.0");
  });
});
