import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildStoreZipBytes,
  crc32,
  deduplicateZipPaths,
  estimateZipOverheadBytes,
  normalizeZipEntryPath,
  sanitizeZipPathSegment,
} from "./zipBuilder.ts";

describe("zipBuilder (PKZIP STORE method 0)", () => {
  it("computes standard IEEE 802.3 CRC-32 for known ASCII payload", () => {
    const bytes = new TextEncoder().encode("123456789");
    assert.equal(crc32(bytes), 0xcbf43926);
  });

  it("sanitizes unsafe path segments and deduplicates collisions", () => {
    assert.equal(sanitizeZipPathSegment(' Lagu: "Senja" / 2026? '), "Lagu_Senja_2026");
    assert.equal(normalizeZipEntryPath("../01_VIDEO/Video:YouTube?.mp4"), "01_VIDEO/Video_YouTube.mp4");
    const deduped = deduplicateZipPaths([
      "PKG/04_LYRICS/Lyrics.txt",
      "PKG/04_LYRICS/lyrics.txt",
      "PKG/04_LYRICS/Lyrics.txt",
    ]);
    assert.deepEqual(deduped, [
      "PKG/04_LYRICS/Lyrics.txt",
      "PKG/04_LYRICS/lyrics_2.txt",
      "PKG/04_LYRICS/Lyrics_3.txt",
    ]);
  });

  it("builds a valid PKZIP STORE archive with exact signatures, sizes, and CRCs", () => {
    const textBytes = new TextEncoder().encode("Halo TY Music Studio");
    const binBytes = new Uint8Array([0x00, 0x01, 0x02, 0xff, 0xfe]);
    const zip = buildStoreZipBytes([
      { path: "CONTENT_PACKAGE_TEST/04_LYRICS/Lyrics.txt", data: textBytes },
      { path: "CONTENT_PACKAGE_TEST/02_AUDIO/Original_Audio.mp3", data: binBytes },
    ]);

    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    // Local file header signature
    assert.equal(view.getUint32(0, true), 0x04034b50);
    // UTF-8 flag + STORE method (0)
    assert.equal(view.getUint16(6, true), 0x0800);
    assert.equal(view.getUint16(8, true), 0);
    // CRC-32 & uncompressed == compressed size
    assert.equal(view.getUint32(14, true), crc32(textBytes));
    assert.equal(view.getUint32(18, true), textBytes.byteLength);
    assert.equal(view.getUint32(22, true), textBytes.byteLength);

    // EOCD signature at end of archive
    const eocdOffset = zip.byteLength - 22;
    assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
    assert.equal(view.getUint16(eocdOffset + 10, true), 2); // 2 entries

    // Exact overhead estimate matches actual size minus payload
    const overhead = estimateZipOverheadBytes([
      "CONTENT_PACKAGE_TEST/04_LYRICS/Lyrics.txt",
      "CONTENT_PACKAGE_TEST/02_AUDIO/Original_Audio.mp3",
    ]);
    assert.equal(zip.byteLength, textBytes.byteLength + binBytes.byteLength + overhead);
  });
});
