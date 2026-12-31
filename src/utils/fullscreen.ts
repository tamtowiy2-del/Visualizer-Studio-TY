type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: (options?: FullscreenOptions) => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
};

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  mozFullScreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  mozCancelFullScreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
};

export function getFullscreenElement(): Element | null {
  if (typeof document === "undefined") return null;
  const doc = document as FullscreenDocument;
  return (
    doc.fullscreenElement ??
    doc.webkitFullscreenElement ??
    doc.mozFullScreenElement ??
    doc.msFullscreenElement ??
    null
  );
}

export function isFullscreenDisplayMode(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.matchMedia?.("(display-mode: fullscreen)")?.matches);
}

export function isFullscreenActive(): boolean {
  return Boolean(getFullscreenElement()) || isFullscreenDisplayMode();
}

export function isStandaloneDisplayMode(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    window.matchMedia?.("(display-mode: standalone)").matches ||
      window.matchMedia?.("(display-mode: fullscreen)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true,
  );
}

export function supportsFullscreenApi(): boolean {
  if (typeof document === "undefined") return false;
  const el = document.documentElement as FullscreenElement;
  return Boolean(
    typeof el.requestFullscreen === "function" ||
      typeof el.webkitRequestFullscreen === "function" ||
      typeof el.mozRequestFullScreen === "function" ||
      typeof el.msRequestFullscreen === "function",
  );
}

/**
 * Cross-browser fullscreen request handling standard, WebKit/Safari, Firefox,
 * and IE/Edge prefixes plus synchronous throws inside sandboxed iframes.
 */
export async function requestAppFullscreen(): Promise<boolean> {
  if (typeof document === "undefined") return false;
  if (isFullscreenActive()) return true;

  const el = document.documentElement as FullscreenElement;
  const fn =
    el.requestFullscreen ??
    el.webkitRequestFullscreen ??
    el.mozRequestFullScreen ??
    el.msRequestFullscreen;

  if (typeof fn !== "function") {
    return false;
  }

  try {
    let result: Promise<void> | void;
    if (fn === el.requestFullscreen) {
      try {
        result = fn.call(el, { navigationUI: "hide" });
      } catch {
        result = fn.call(el);
      }
    } else {
      result = fn.call(el);
    }
    if (result && typeof (result as Promise<void>).then === "function") {
      await result;
    }
    return isFullscreenActive();
  } catch {
    return false;
  }
}

export async function exitAppFullscreen(): Promise<void> {
  if (typeof document === "undefined") return;
  const doc = document as FullscreenDocument;
  const fn =
    doc.exitFullscreen ??
    doc.webkitExitFullscreen ??
    doc.mozCancelFullScreen ??
    doc.msExitFullscreen;
  if (typeof fn !== "function") return;
  try {
    const result = fn.call(doc);
    if (result && typeof (result as Promise<void>).then === "function") {
      await result;
    }
  } catch {
    // ignore browser exit errors
  }
}

export function addFullscreenChangeListener(handler: () => void): () => void {
  if (typeof document === "undefined") return () => {};
  const events = [
    "fullscreenchange",
    "webkitfullscreenchange",
    "mozfullscreenchange",
    "MSFullscreenChange",
  ];
  for (const ev of events) {
    document.addEventListener(ev, handler);
  }

  const mql =
    typeof window !== "undefined"
      ? window.matchMedia?.("(display-mode: fullscreen)")
      : undefined;
  if (mql) {
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", handler);
    } else if (typeof (mql as MediaQueryList).addListener === "function") {
      (mql as MediaQueryList).addListener(handler);
    }
  }

  if (typeof window !== "undefined") {
    window.addEventListener("resize", handler);
  }

  return () => {
    for (const ev of events) {
      document.removeEventListener(ev, handler);
    }
    if (mql) {
      if (typeof mql.removeEventListener === "function") {
        mql.removeEventListener("change", handler);
      } else if (typeof (mql as MediaQueryList).removeListener === "function") {
        (mql as MediaQueryList).removeListener(handler);
      }
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("resize", handler);
    }
  };
}
