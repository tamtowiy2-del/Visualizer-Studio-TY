import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getFullscreenElement,
  isFullscreenActive,
  isFullscreenDisplayMode,
  requestAppFullscreen,
  supportsFullscreenApi,
} from "./fullscreen";

function mockDomEnv(overrides: {
  fullscreenElement?: Element | null;
  webkitFullscreenElement?: Element | null;
  displayModeFullscreen?: boolean;
  requestFullscreen?: (opts?: FullscreenOptions) => Promise<void> | void;
  webkitRequestFullscreen?: () => Promise<void> | void;
}) {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;

  const docEl: Record<string, unknown> = {};
  if (overrides.requestFullscreen !== undefined) {
    docEl.requestFullscreen = overrides.requestFullscreen;
  }
  if (overrides.webkitRequestFullscreen !== undefined) {
    docEl.webkitRequestFullscreen = overrides.webkitRequestFullscreen;
  }

  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      documentElement: docEl,
      fullscreenElement: overrides.fullscreenElement ?? null,
      webkitFullscreenElement: overrides.webkitFullscreenElement ?? null,
    },
  });

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      navigator: {},
      matchMedia: (query: string) => ({
        matches: query === "(display-mode: fullscreen)" && Boolean(overrides.displayModeFullscreen),
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    },
  });

  return () => {
    Object.defineProperty(globalThis, "document", { configurable: true, value: prevDoc });
    Object.defineProperty(globalThis, "window", { configurable: true, value: prevWin });
  };
}

describe("fullscreen utilities", () => {
  it("reports false when neither fullscreenElement nor display-mode fullscreen is active", () => {
    const restore = mockDomEnv({});
    try {
      assert.equal(getFullscreenElement(), null);
      assert.equal(isFullscreenDisplayMode(), false);
      assert.equal(isFullscreenActive(), false);
      assert.equal(supportsFullscreenApi(), false);
    } finally {
      restore();
    }
  });

  it("detects vendor-prefixed fullscreenElement and display-mode: fullscreen", () => {
    const fakeEl = {} as Element;
    const restore1 = mockDomEnv({ webkitFullscreenElement: fakeEl });
    try {
      assert.equal(getFullscreenElement(), fakeEl);
      assert.equal(isFullscreenActive(), true);
    } finally {
      restore1();
    }

    const restore2 = mockDomEnv({ displayModeFullscreen: true });
    try {
      assert.equal(isFullscreenDisplayMode(), true);
      assert.equal(isFullscreenActive(), true);
    } finally {
      restore2();
    }
  });

  it("returns true when requestFullscreen succeeds and falls back gracefully when rejected", async () => {
    let called = false;
    const restoreOk = mockDomEnv({
      requestFullscreen: async () => {
        called = true;
        (globalThis.document as unknown as { fullscreenElement: Element }).fullscreenElement =
          {} as Element;
      },
    });
    try {
      assert.equal(supportsFullscreenApi(), true);
      const ok = await requestAppFullscreen();
      assert.equal(called, true);
      assert.equal(ok, true);
    } finally {
      restoreOk();
    }

    const restoreFail = mockDomEnv({
      requestFullscreen: async () => {
        throw new Error("Blocked by sandbox");
      },
    });
    try {
      const ok = await requestAppFullscreen();
      assert.equal(ok, false);
    } finally {
      restoreFail();
    }
  });

  it("returns true immediately if already in fullscreen display mode", async () => {
    let called = false;
    const restore = mockDomEnv({
      displayModeFullscreen: true,
      requestFullscreen: async () => {
        called = true;
      },
    });
    try {
      const ok = await requestAppFullscreen();
      assert.equal(ok, true);
      assert.equal(called, false);
    } finally {
      restore();
    }
  });
});
