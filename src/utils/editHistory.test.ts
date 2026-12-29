import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_STUDIO_STATE } from "../constants/presets";
import {
  cloneEditSnapshot,
  computeEditSnapshotSignature,
  createEditHistory,
  recordEditHistory,
  redoEditHistory,
  undoEditHistory,
  type EditSnapshot,
} from "./editHistory";

function makeSnap(title: string, eq0 = 0, lyricText = ""): EditSnapshot {
  const state = {
    ...DEFAULT_STUDIO_STATE,
    songTitle: title,
    eqBands10: [eq0, 0, 0, 0, 0, 0, 0, 0, 0, 0] as typeof DEFAULT_STUDIO_STATE.eqBands10,
  };
  return cloneEditSnapshot({
    state,
    lyrics: lyricText ? [{ id: "l1", time: 0, text: lyricText }] : [],
    rawLyricsText: lyricText ? `[00:00.00] ${lyricText}` : "",
  });
}

describe("editHistory (Undo / Redo)", () => {
  it("records edits and navigates undo/redo accurately", () => {
    const s0 = makeSnap("A");
    const s1 = makeSnap("B");
    const s2 = makeSnap("C", 3, "Hello");

    let h = createEditHistory(s0, computeEditSnapshotSignature(s0), 1000);
    h = recordEditHistory(h, s1, { nowMs: 2000, signature: computeEditSnapshotSignature(s1) }).history;
    h = recordEditHistory(h, s2, { nowMs: 3000, signature: computeEditSnapshotSignature(s2) }).history;

    assert.equal(h.past.length, 2);
    assert.equal(h.future.length, 0);

    const u1 = undoEditHistory(h, computeEditSnapshotSignature);
    assert.equal(u1.restored?.state.songTitle, "B");
    assert.equal(u1.history.past.length, 1);
    assert.equal(u1.history.future.length, 1);

    const u2 = undoEditHistory(u1.history, computeEditSnapshotSignature);
    assert.equal(u2.restored?.state.songTitle, "A");
    assert.equal(u2.history.past.length, 0);

    const uEmpty = undoEditHistory(u2.history, computeEditSnapshotSignature);
    assert.equal(uEmpty.restored, null);

    const r1 = redoEditHistory(u2.history, computeEditSnapshotSignature);
    assert.equal(r1.restored?.state.songTitle, "B");
    assert.equal(r1.history.future.length, 1);

    const r2 = redoEditHistory(r1.history, computeEditSnapshotSignature);
    assert.equal(r2.restored?.state.songTitle, "C");
    assert.equal(r2.restored?.lyrics[0]?.text, "Hello");
    assert.equal(r2.history.future.length, 0);
  });

  it("ignores duplicate identical snapshots and clears future on a new edit after undo", () => {
    const s0 = makeSnap("One");
    const s1 = makeSnap("Two");
    const s2 = makeSnap("Branch");

    let h = createEditHistory(s0, computeEditSnapshotSignature(s0), 1000);
    const dup = recordEditHistory(h, makeSnap("One"), {
      nowMs: 2000,
      signature: computeEditSnapshotSignature(makeSnap("One")),
    });
    assert.equal(dup.changed, false);
    assert.equal(dup.history.past.length, 0);

    h = recordEditHistory(h, s1, { nowMs: 2000, signature: computeEditSnapshotSignature(s1) }).history;
    h = undoEditHistory(h, computeEditSnapshotSignature).history;
    assert.equal(h.future.length, 1);

    h = recordEditHistory(h, s2, { nowMs: 3000, signature: computeEditSnapshotSignature(s2) }).history;
    assert.equal(h.future.length, 0);
    assert.equal(h.past.length, 1);
    assert.equal(h.present.state.songTitle, "Branch");
  });

  it("coalesces rapid slider/typing bursts into a single undo step", () => {
    const base = makeSnap("Start", 0);
    const step1 = makeSnap("Start", 2);
    const step2 = makeSnap("Start", 5);
    const step3 = makeSnap("Start", 8);

    let h = createEditHistory(base, computeEditSnapshotSignature(base), 1000);
    h = recordEditHistory(h, step1, { nowMs: 2000, coalesceMs: 450, signature: computeEditSnapshotSignature(step1) }).history;
    h = recordEditHistory(h, step2, { nowMs: 2150, coalesceMs: 450, signature: computeEditSnapshotSignature(step2) }).history;
    h = recordEditHistory(h, step3, { nowMs: 2300, coalesceMs: 450, signature: computeEditSnapshotSignature(step3) }).history;

    assert.equal(h.past.length, 1);
    assert.equal(h.present.state.eqBands10[0], 8);

    const undone = undoEditHistory(h, computeEditSnapshotSignature);
    assert.equal(undone.restored?.state.eqBands10[0], 0);
  });

  it("enforces max history capacity without throwing", () => {
    const s0 = makeSnap("0");
    let h = createEditHistory(s0, computeEditSnapshotSignature(s0), 0);
    for (let i = 1; i <= 10; i += 1) {
      const next = makeSnap(String(i));
      h = recordEditHistory(h, next, {
        nowMs: i * 1000,
        maxSize: 4,
        signature: computeEditSnapshotSignature(next),
      }).history;
    }
    assert.equal(h.past.length, 4);
    assert.equal(h.past[0].state.songTitle, "6");
    assert.equal(h.present.state.songTitle, "10");
  });
});
