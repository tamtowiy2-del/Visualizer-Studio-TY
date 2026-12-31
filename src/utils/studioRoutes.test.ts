import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BRAND_NAME,
  BRAND_TAGLINE,
  buildDocumentTitle,
  isWorkspaceRoute,
  LIBRARY_MENU_ORDER,
  parseRouteFromHash,
  routeToHash,
  STUDIO_ROUTES,
  WORKSPACE_ORDER,
} from "./studioRoutes.ts";

describe("studioRoutes", () => {
  it("exposes exact TY MUSIC STUDIO branding constants", () => {
    assert.equal(BRAND_NAME, "TY MUSIC STUDIO");
    assert.equal(BRAND_TAGLINE, "Create Music. Tell Stories. Inspire Emotions.");
  });

  it("parses standard hashes, aliases, and falls back safely to dashboard", () => {
    assert.equal(parseRouteFromHash(""), "dashboard");
    assert.equal(parseRouteFromHash("#/"), "dashboard");
    assert.equal(parseRouteFromHash("#/dashboard"), "dashboard");
    assert.equal(parseRouteFromHash("#/visualizer"), "visualizer");
    assert.equal(parseRouteFromHash("#/video-editor"), "video-editor");
    assert.equal(parseRouteFromHash("#/editor"), "video-editor");
    assert.equal(parseRouteFromHash("#/videoeditor"), "video-editor");
    assert.equal(parseRouteFromHash("#/emotional"), "emotional");
    assert.equal(parseRouteFromHash("#/ai-generator"), "ai-generator");
    assert.equal(parseRouteFromHash("#/content-package"), "content-package");
    assert.equal(parseRouteFromHash("#/projects"), "projects");
    assert.equal(parseRouteFromHash("#/templates"), "templates");
    assert.equal(parseRouteFromHash("#/template"), "templates");
    assert.equal(parseRouteFromHash("#/template-library"), "templates");
    assert.equal(parseRouteFromHash("#/media-library"), "media-library");
    assert.equal(parseRouteFromHash("#/settings"), "settings");
    assert.equal(parseRouteFromHash("#/help"), "help");
    assert.equal(parseRouteFromHash("#/ai"), "ai-generator");
    assert.equal(parseRouteFromHash("#/media"), "media-library");
    assert.equal(parseRouteFromHash("#/guide"), "help");
    assert.equal(parseRouteFromHash("#/visualizer?autostart=1"), "visualizer");
    assert.equal(parseRouteFromHash("#/nonexistent-route"), "dashboard");
  });

  it("defines all five workspaces and four library menu items cleanly", () => {
    assert.deepEqual(WORKSPACE_ORDER, [
      "visualizer",
      "video-editor",
      "emotional",
      "ai-generator",
      "content-package",
    ]);
    assert.deepEqual(LIBRARY_MENU_ORDER, [
      "projects",
      "templates",
      "media-library",
      "settings",
      "help",
    ]);
    for (const id of WORKSPACE_ORDER) {
      assert.equal(isWorkspaceRoute(id), true);
      assert.equal(STUDIO_ROUTES[id].section, "workspace");
      assert.equal(parseRouteFromHash(routeToHash(id)), id);
    }
    assert.equal(isWorkspaceRoute("dashboard"), false);
    assert.equal(isWorkspaceRoute("settings"), false);
  });

  it("builds document titles consistently", () => {
    assert.equal(buildDocumentTitle("dashboard"), "TY MUSIC STUDIO");
    assert.equal(buildDocumentTitle("visualizer"), "Music Visualizer — TY MUSIC STUDIO");
    assert.equal(buildDocumentTitle("projects"), "My Projects — TY MUSIC STUDIO");
    assert.equal(buildDocumentTitle("templates"), "Template Library — TY MUSIC STUDIO");
  });
});
