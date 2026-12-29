import type { LyricLine, StudioState } from "../types/studio";

export interface EditSnapshot {
  state: StudioState;
  lyrics: LyricLine[];
  rawLyricsText: string;
}

export interface EditHistory<T> {
  past: T[];
  present: T;
  future: T[];
  lastPushAt: number;
  lastSignature: string;
}

export interface RecordHistoryOptions {
  nowMs?: number;
  coalesceMs?: number;
  maxSize?: number;
  signature?: string;
}

export const DEFAULT_HISTORY_MAX_SIZE = 50;
export const DEFAULT_HISTORY_COALESCE_MS = 450;

function stableSerialize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableSerialize(obj[k])}`).join(",")}}`;
}

export function cloneEditSnapshot(snapshot: EditSnapshot): EditSnapshot {
  return {
    state: {
      ...snapshot.state,
      eqBands10: [...snapshot.state.eqBands10] as StudioState["eqBands10"],
      metroAccents: [...snapshot.state.metroAccents],
    },
    lyrics: snapshot.lyrics.map((line) => ({
      ...line,
      words: line.words ? line.words.map((w) => ({ ...w })) : undefined,
    })),
    rawLyricsText: snapshot.rawLyricsText,
  };
}

export function computeEditSnapshotSignature(snapshot: EditSnapshot): string {
  return stableSerialize({
    state: snapshot.state,
    lyrics: snapshot.lyrics,
    rawLyricsText: snapshot.rawLyricsText,
  });
}

export function createEditHistory<T>(
  initial: T,
  signature: string,
  nowMs = 0,
): EditHistory<T> {
  return {
    past: [],
    present: initial,
    future: [],
    lastPushAt: nowMs,
    lastSignature: signature,
  };
}

export function recordEditHistory<T>(
  history: EditHistory<T>,
  next: T,
  options: RecordHistoryOptions = {},
): { history: EditHistory<T>; changed: boolean } {
  const nowMs = options.nowMs ?? Date.now();
  const coalesceMs = options.coalesceMs ?? DEFAULT_HISTORY_COALESCE_MS;
  const maxSize = options.maxSize ?? DEFAULT_HISTORY_MAX_SIZE;
  const nextSignature = options.signature ?? stableSerialize(next);

  if (nextSignature === history.lastSignature) {
    return { history, changed: false };
  }

  const canCoalesce =
    history.past.length > 0 &&
    history.lastPushAt > 0 &&
    nowMs - history.lastPushAt <= coalesceMs &&
    nowMs >= history.lastPushAt;

  if (canCoalesce) {
    return {
      history: {
        past: history.past,
        present: next,
        future: [],
        lastPushAt: nowMs,
        lastSignature: nextSignature,
      },
      changed: true,
    };
  }

  const nextPast =
    history.past.length >= maxSize
      ? [...history.past.slice(history.past.length - maxSize + 1), history.present]
      : [...history.past, history.present];

  return {
    history: {
      past: nextPast,
      present: next,
      future: [],
      lastPushAt: nowMs,
      lastSignature: nextSignature,
    },
    changed: true,
  };
}

export function undoEditHistory<T>(
  history: EditHistory<T>,
  signatureOf: (val: T) => string,
): { history: EditHistory<T>; restored: T | null } {
  if (history.past.length === 0) {
    return { history, restored: null };
  }
  const previous = history.past[history.past.length - 1];
  const nextPast = history.past.slice(0, -1);
  return {
    history: {
      past: nextPast,
      present: previous,
      future: [history.present, ...history.future],
      lastPushAt: 0,
      lastSignature: signatureOf(previous),
    },
    restored: previous,
  };
}

export function redoEditHistory<T>(
  history: EditHistory<T>,
  signatureOf: (val: T) => string,
): { history: EditHistory<T>; restored: T | null } {
  if (history.future.length === 0) {
    return { history, restored: null };
  }
  const next = history.future[0];
  const nextFuture = history.future.slice(1);
  return {
    history: {
      past: [...history.past, history.present],
      present: next,
      future: nextFuture,
      lastPushAt: 0,
      lastSignature: signatureOf(next),
    },
    restored: next,
  };
}
