import test from "node:test";
import assert from "node:assert/strict";
import {
  buildBatchExportItems,
  computeOverallBatchPercent,
  formatBatchFilename,
  orderRatiosCanonical,
} from "./batchExport";

test("orderRatiosCanonical deduplicates and sorts into 16:9, 9:16, 1:1", () => {
  assert.deepEqual(
    orderRatiosCanonical(["1:1", "9:16", "1:1", "16:9"]),
    ["16:9", "9:16", "1:1"],
  );
  assert.deepEqual(orderRatiosCanonical(["1:1"]), ["1:1"]);
});

test("formatBatchFilename produces clean ratio-specific filenames with trim suffix", () => {
  assert.equal(
    formatBatchFilename("Senja di Malam!", "9:16", "1080p", true, "mp4"),
    "senja-di-malam-9x16-1080p-clip.mp4",
  );
  assert.equal(
    formatBatchFilename("", "16:9", "4k", false, "webm"),
    "visualizer-16x9-4k.webm",
  );
});

test("buildBatchExportItems generates accurate dimensions and metadata per ratio", () => {
  const items = buildBatchExportItems(["9:16", "16:9", "1:1"], "1080p", "TY Track", false, "mp4");
  assert.equal(items.length, 3);
  assert.equal(items[0].aspectRatio, "16:9");
  assert.equal(items[0].width, 1920);
  assert.equal(items[0].height, 1080);

  assert.equal(items[1].aspectRatio, "9:16");
  assert.equal(items[1].width, 1080);
  assert.equal(items[1].height, 1920);

  assert.equal(items[2].aspectRatio, "1:1");
  assert.equal(items[2].width, 1080);
  assert.equal(items[2].height, 1080);
  assert.ok(items.every((i) => i.status === "pending" && i.percent === 0));
});

test("computeOverallBatchPercent computes smooth aggregate progress", () => {
  const items = buildBatchExportItems(["16:9", "9:16", "1:1"], "1080p", "Demo", false);
  assert.equal(computeOverallBatchPercent(items), 0);
  items[0].status = "done";
  items[0].percent = 100;
  items[1].status = "rendering";
  items[1].percent = 50;
  assert.equal(computeOverallBatchPercent(items), 50);
  items[1].status = "done";
  items[2].status = "done";
  assert.equal(computeOverallBatchPercent(items), 100);
  assert.equal(computeOverallBatchPercent([]), 0);
});
