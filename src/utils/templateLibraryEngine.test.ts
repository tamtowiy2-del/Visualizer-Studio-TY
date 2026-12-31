import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EDITING_ELEMENT_CATEGORIES,
  EDITING_ELEMENTS_CATALOG,
  INITIAL_TEMPLATE_CATALOG,
  RECOMMENDED_COLLECTIONS,
  TEMPLATE_CATEGORIES,
} from "./templateLibraryCatalog.ts";
import {
  countTemplatesByCategory,
  createDefaultFilterState,
  createUserTemplateRecord,
  deleteUserTemplateRecord,
  duplicateUserTemplateRecord,
  filterAndSortTemplates,
  filterEditingElements,
  formatTemplateDuration,
  incrementUsageCount,
  mergeCatalogWithPersisted,
  selectFeaturedTemplates,
  selectPopularTemplates,
  selectRecentlyAddedTemplates,
  selectTrendingTemplates,
  toggleFavoriteId,
  updateUserTemplateRecord,
} from "./templateLibraryEngine.ts";
import { createEmptyPersistedState } from "./templateLibraryStorage.ts";
import { VIDEO_EDITOR_TEMPLATES } from "./videoEditorTemplates.ts";

describe("templateLibraryCatalog & Engine", () => {
  it("defines exactly 10 main categories and 7 editing element categories", () => {
    assert.equal(TEMPLATE_CATEGORIES.length, 10);
    assert.equal(EDITING_ELEMENT_CATEGORIES.length, 7);
    for (const cat of TEMPLATE_CATEGORIES) {
      assert.ok(cat.subcategories.length >= 3, `category ${cat.id} should have subcategories`);
    }
    const catCounts = countTemplatesByCategory(INITIAL_TEMPLATE_CATALOG);
    for (const cat of TEMPLATE_CATEGORIES) {
      assert.ok(catCounts[cat.id] >= 3, `category ${cat.id} should have templates`);
    }
  });

  it("uses standardized schema fields and valid local asset paths only", () => {
    const ids = new Set<string>();
    const editorIds = new Set(VIDEO_EDITOR_TEMPLATES.map((t) => t.id));
    for (const tpl of INITIAL_TEMPLATE_CATALOG) {
      assert.equal(ids.has(tpl.id), false, `duplicate template id: ${tpl.id}`);
      ids.add(tpl.id);
      assert.ok(tpl.name.length > 0);
      assert.ok(tpl.thumbnail.startsWith("/assets/") || tpl.thumbnail.startsWith("/src/assets/"));
      assert.equal(tpl.thumbnail.includes("http"), false);
      assert.ok(tpl.duration > 0);
      assert.ok(tpl.aspectRatios.length > 0);
      assert.ok(Array.isArray(tpl.tags));
      assert.ok(tpl.version.length > 0);
      if (tpl.editorTemplateId) {
        assert.ok(
          editorIds.has(tpl.editorTemplateId),
          `missing linked VideoEditorTemplate: ${tpl.editorTemplateId}`,
        );
      }
    }
    assert.ok(RECOMMENDED_COLLECTIONS.length >= 4);
    for (const col of RECOMMENDED_COLLECTIONS) {
      for (const id of col.templateIds) {
        assert.ok(ids.has(id), `collection ${col.id} references unknown template ${id}`);
      }
    }
  });

  it("populates all 7 Editing Elements categories from real studio libraries", () => {
    for (const cat of EDITING_ELEMENT_CATEGORIES) {
      const items = EDITING_ELEMENTS_CATALOG.filter((e) => e.category === cat.id);
      assert.ok(items.length >= 6, `editing element category ${cat.id} should be populated`);
    }
    const transitionCount = EDITING_ELEMENTS_CATALOG.filter((e) => e.category === "transitions").length;
    const effectCount = EDITING_ELEMENTS_CATALOG.filter((e) => e.category === "effects").length;
    const overlayCount = EDITING_ELEMENTS_CATALOG.filter((e) => e.category === "overlays").length;
    assert.equal(transitionCount, 35);
    assert.equal(effectCount, 35);
    assert.equal(overlayCount, 40);
  });

  it("searches across name, category, tags, and description", () => {
    const byName = filterAndSortTemplates(INITIAL_TEMPLATE_CATALOG, {
      ...createDefaultFilterState(),
      searchQuery: "karaoke",
    });
    assert.ok(byName.some((t) => t.id === "lib_music_karaoke"));

    const byCategory = filterAndSortTemplates(INITIAL_TEMPLATE_CATALOG, {
      ...createDefaultFilterState(),
      searchQuery: "gaming",
    });
    assert.ok(byCategory.length >= 4);

    const byTag = filterAndSortTemplates(INITIAL_TEMPLATE_CATALOG, {
      ...createDefaultFilterState(),
      searchQuery: "ticker",
    });
    assert.ok(byTag.some((t) => t.id === "lib_news_breaking"));
  });

  it("filters by aspect ratio, duration, media count, template type, and favorites", () => {
    const persisted = {
      ...createEmptyPersistedState(),
      favoriteIds: ["lib_music_release", "lib_reels_viral"],
    };
    const merged = mergeCatalogWithPersisted(INITIAL_TEMPLATE_CATALOG, persisted);

    const favOnly = filterAndSortTemplates(merged, {
      ...createDefaultFilterState(),
      favoritesOnly: true,
    });
    assert.equal(favOnly.length, 2);

    const longOnly = filterAndSortTemplates(merged, {
      ...createDefaultFilterState(),
      duration: "long",
    });
    assert.ok(longOnly.every((t) => t.duration > 20));
    assert.ok(longOnly.length >= 3);

    const noMedia = filterAndSortTemplates(merged, {
      ...createDefaultFilterState(),
      mediaCount: "none",
    });
    assert.ok(noMedia.every((t) => t.requiredMedia === 0));

    const ratio45 = filterAndSortTemplates(merged, {
      ...createDefaultFilterState(),
      aspectRatio: "4:5",
    });
    assert.ok(ratio45.every((t) => t.aspectRatios.includes("4:5")));

    const lyricType = filterAndSortTemplates(merged, {
      ...createDefaultFilterState(),
      templateType: "lyric",
    });
    assert.ok(lyricType.every((t) => t.templateType === "lyric"));
  });

  it("supports all 5 sort modes and dashboard selectors", () => {
    const alpha = filterAndSortTemplates(INITIAL_TEMPLATE_CATALOG, {
      ...createDefaultFilterState(),
      sortBy: "alphabetical",
    });
    assert.ok(alpha[0].name.localeCompare(alpha[1].name, "id") <= 0);

    const dur = filterAndSortTemplates(INITIAL_TEMPLATE_CATALOG, {
      ...createDefaultFilterState(),
      sortBy: "duration",
    });
    assert.ok(dur[0].duration <= dur[dur.length - 1].duration);

    const mostUsed = filterAndSortTemplates(INITIAL_TEMPLATE_CATALOG, {
      ...createDefaultFilterState(),
      sortBy: "most_used",
    });
    assert.ok(mostUsed[0].usageCount >= mostUsed[1].usageCount);

    assert.ok(selectFeaturedTemplates(INITIAL_TEMPLATE_CATALOG).length >= 3);
    assert.ok(selectTrendingTemplates(INITIAL_TEMPLATE_CATALOG).length === 6);
    assert.ok(selectRecentlyAddedTemplates(INITIAL_TEMPLATE_CATALOG).length === 6);
    assert.ok(selectPopularTemplates(INITIAL_TEMPLATE_CATALOG).length === 6);
    assert.equal(formatTemplateDuration(12), "12d");
    assert.equal(formatTemplateDuration(75), "1m 15d");
  });

  it("handles favorites, usage count, editing elements search, and My Templates CRUD", () => {
    const fav1 = toggleFavoriteId([], "lib_music_release");
    assert.deepEqual(fav1, ["lib_music_release"]);
    assert.deepEqual(toggleFavoriteId(fav1, "lib_music_release"), []);

    const sample = INITIAL_TEMPLATE_CATALOG[0];
    const counts = incrementUsageCount({}, sample);
    assert.equal(counts[sample.id], sample.usageCount + 1);

    const fxResults = filterEditingElements(EDITING_ELEMENTS_CATALOG, "effects", "glitch");
    assert.ok(fxResults.some((e) => e.name.toLowerCase().includes("glitch")));

    const created = createUserTemplateRecord(
      {
        name: "Template Promo Kafe",
        category: "business_product",
        subcategory: "Kuliner",
        description: "Template promo akhir pekan.",
        tags: ["kafe", "promo"],
        duration: 15,
        aspectRatios: ["9:16"],
        requiredMedia: 3,
        templateType: "promo",
      },
      "2026-12-30T00:00:00.000Z",
      "user_1",
    );
    const updated = updateUserTemplateRecord(
      [created],
      "user_1",
      { name: "Promo Kopi Spesial", duration: 18 },
      "2026-12-30T01:00:00.000Z",
    );
    assert.equal(updated[0].name, "Promo Kopi Spesial");
    assert.equal(updated[0].duration, 18);

    const dup = duplicateUserTemplateRecord(updated[0], "2026-12-30T02:00:00.000Z", "user_2");
    assert.equal(dup.name, "Promo Kopi Spesial (Salinan)");
    assert.equal(dup.isUserCreated, true);

    const afterDelete = deleteUserTemplateRecord([...updated, dup], "user_1");
    assert.equal(afterDelete.length, 1);
    assert.equal(afterDelete[0].id, "user_2");
  });
});
