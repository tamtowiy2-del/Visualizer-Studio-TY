import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_EMBED_AUDIO_JSON_BYTES,
  buildAudioAssetIdFromSamples,
  buildMissingAudioNotice,
  dataUrlToAudioFile,
  estimateJsonAudioBytes,
  evaluateAudioStorageFit,
  formatAudioSize,
  parseProjectAudioPayload,
} from "./projectAudio";

test("buildAudioAssetIdFromSamples produces identical id for identical audio and different id for different bytes", () => {
  const sampleA = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const sampleACopy = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const sampleB = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 9]);

  const id1 = buildAudioAssetIdFromSamples({ size: 1024, type: "audio/mpeg", samples: sampleA });
  const id2 = buildAudioAssetIdFromSamples({ size: 1024, type: "audio/mpeg", samples: sampleACopy });
  const id3 = buildAudioAssetIdFromSamples({ size: 1024, type: "audio/mpeg", samples: sampleB });
  const id4 = buildAudioAssetIdFromSamples({ size: 2048, type: "audio/mpeg", samples: sampleA });

  assert.equal(id1, id2);
  assert.notEqual(id1, id3);
  assert.notEqual(id1, id4);
});

test("evaluateAudioStorageFit handles json limits, deduplication, and browser quota", () => {
  assert.equal(
    evaluateAudioStorageFit({ fileSizeBytes: 2 * 1024 * 1024, mode: "json" }).level,
    "ok",
  );
  assert.equal(
    evaluateAudioStorageFit({ fileSizeBytes: 12 * 1024 * 1024, mode: "json" }).level,
    "warning",
  );
  assert.equal(
    evaluateAudioStorageFit({ fileSizeBytes: MAX_EMBED_AUDIO_JSON_BYTES + 1, mode: "json" }).level,
    "blocked",
  );

  const dedup = evaluateAudioStorageFit({
    fileSizeBytes: 30 * 1024 * 1024,
    mode: "library",
    alreadyDeduplicated: true,
  });
  assert.equal(dedup.level, "ok");
  assert.equal(dedup.estimatedBytes, 0);

  const quotaBlocked = evaluateAudioStorageFit({
    fileSizeBytes: 20 * 1024 * 1024,
    mode: "library",
    quotaBytes: 100 * 1024 * 1024,
    usageBytes: 90 * 1024 * 1024,
  });
  assert.equal(quotaBlocked.level, "blocked");

  assert.equal(estimateJsonAudioBytes(3000) > 4000, true);
  assert.equal(formatAudioSize(1536), "1.5 KB");
});

test("dataUrlToAudioFile round-trips binary bytes and metadata", async () => {
  const bytes = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00]);
  const b64 = Buffer.from(bytes).toString("base64");
  const dataUrl = `data:audio/mpeg;base64,${b64}`;
  const file = dataUrlToAudioFile(dataUrl, {
    name: "track-test.mp3",
    type: "audio/mpeg",
    lastModified: 1700000000000,
  });

  assert.equal(file.name, "track-test.mp3");
  assert.equal(file.type, "audio/mpeg");
  assert.equal(file.size, bytes.length);
  const roundTripped = new Uint8Array(await file.arrayBuffer());
  assert.deepEqual(roundTripped, bytes);
});

test("buildMissingAudioNotice and parseProjectAudioPayload stay compatible with legacy projects", () => {
  const legacyParsed = parseProjectAudioPayload({
    version: 2,
    savedAt: "2026-01-01T00:00:00.000Z",
    state: {},
    rawLyricsText: "[00:01.00]Halo",
  });
  assert.equal(legacyParsed.embeddedAudio, null);
  assert.equal(legacyParsed.audioMeta, null);
  assert.equal(legacyParsed.includeAudio, undefined);

  assert.equal(
    buildMissingAudioNotice({
      source: "library",
      projectName: "Lagu A",
      hasResolvedAudio: true,
    }),
    null,
  );

  const missing = buildMissingAudioNotice({
    source: "library",
    projectName: "Lagu A",
    hadAudioFlag: true,
    legacyAudioName: "lagu-a.mp3",
    hasResolvedAudio: false,
  });
  assert.equal(missing?.reason, "missing");
  assert.match(missing?.message ?? "", /lagu-a\.mp3/);

  const excluded = buildMissingAudioNotice({
    source: "json",
    projectName: "Lagu B",
    includeAudio: false,
    audioMeta: { name: "lagu-b.wav", size: 5_000_000, type: "audio/wav", lastModified: 1 },
    hasResolvedAudio: false,
  });
  assert.equal(excluded?.reason, "excluded");
  assert.match(excluded?.message ?? "", /lagu-b\.wav/);

  const legacy = buildMissingAudioNotice({
    source: "json",
    projectName: "Proyek Lama",
    hasResolvedAudio: false,
  });
  assert.equal(legacy?.reason, "legacy");
});
