import test from "node:test";
import assert from "node:assert/strict";
import { patchMp4Duration, patchWebmDuration } from "./videoDurationFix";

function fourCC(str: string): Uint8Array {
  return new Uint8Array([
    str.charCodeAt(0),
    str.charCodeAt(1),
    str.charCodeAt(2),
    str.charCodeAt(3),
  ]);
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function makeBox(type: string, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + payload.length);
  new DataView(out.buffer).setUint32(0, out.length, false);
  out.set(fourCC(type), 4);
  out.set(payload, 8);
  return out;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const part of parts) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

function buildSyntheticMp4V0(movieScale: number, trackScale: number): Uint8Array {
  const ftyp = makeBox("ftyp", new Uint8Array(8));

  const mvhdPayload = new Uint8Array(100);
  const mvhdView = new DataView(mvhdPayload.buffer);
  mvhdView.setUint8(0, 0); // version 0
  mvhdView.setUint32(12, movieScale, false);
  mvhdView.setUint32(16, 0, false); // duration = 0 (like MediaRecorder)
  const mvhd = makeBox("mvhd", mvhdPayload);

  const mehdPayload = new Uint8Array(8);
  const mehdView = new DataView(mehdPayload.buffer);
  mehdView.setUint8(0, 0);
  mehdView.setUint32(4, 0, false);
  const mvex = makeBox("mvex", makeBox("mehd", mehdPayload));

  const tkhdPayload = new Uint8Array(84);
  const tkhdView = new DataView(tkhdPayload.buffer);
  tkhdView.setUint8(0, 0); // version 0
  tkhdView.setUint32(20, 0, false); // duration offset for tkhd v0 is +20
  const tkhd = makeBox("tkhd", tkhdPayload);

  const mdhdPayload = new Uint8Array(24);
  const mdhdView = new DataView(mdhdPayload.buffer);
  mdhdView.setUint8(0, 0);
  mdhdView.setUint32(12, trackScale, false);
  mdhdView.setUint32(16, 0, false);
  const mdia = makeBox("mdia", makeBox("mdhd", mdhdPayload));

  const trak = makeBox("trak", concatBytes([tkhd, mdia]));
  const moov = makeBox("moov", concatBytes([mvhd, mvex, trak]));
  const mdat = makeBox("mdat", new Uint8Array([1, 2, 3, 4]));
  return concatBytes([ftyp, moov, mdat]);
}

function buildSyntheticMp4V1(movieScale: number, trackScale: number): Uint8Array {
  const ftyp = makeBox("ftyp", new Uint8Array(8));

  const mvhdPayload = new Uint8Array(112);
  const mvhdView = new DataView(mvhdPayload.buffer);
  mvhdView.setUint8(0, 1); // version 1
  mvhdView.setUint32(20, movieScale, false);
  mvhdView.setBigUint64(24, 0n, false);
  const mvhd = makeBox("mvhd", mvhdPayload);

  const mehdPayload = new Uint8Array(12);
  const mehdView = new DataView(mehdPayload.buffer);
  mehdView.setUint8(0, 1);
  mehdView.setBigUint64(4, 0n, false);
  const mvex = makeBox("mvex", makeBox("mehd", mehdPayload));

  const tkhdPayload = new Uint8Array(96);
  const tkhdView = new DataView(tkhdPayload.buffer);
  tkhdView.setUint8(0, 1); // version 1
  tkhdView.setBigUint64(28, 0n, false); // duration offset for tkhd v1 is +28
  const tkhd = makeBox("tkhd", tkhdPayload);

  const mdhdPayload = new Uint8Array(36);
  const mdhdView = new DataView(mdhdPayload.buffer);
  mdhdView.setUint8(0, 1);
  mdhdView.setUint32(20, trackScale, false);
  mdhdView.setBigUint64(24, 0n, false);
  const mdia = makeBox("mdia", makeBox("mdhd", mdhdPayload));

  const trak = makeBox("trak", concatBytes([tkhd, mdia]));
  const moov = makeBox("moov", concatBytes([mvhd, mvex, trak]));
  return concatBytes([ftyp, moov]);
}

function findFourCCOffset(bytes: Uint8Array, tag: string): number {
  const needle = fourCC(tag);
  for (let i = 0; i <= bytes.length - 4; i += 1) {
    if (
      bytes[i] === needle[0] &&
      bytes[i + 1] === needle[1] &&
      bytes[i + 2] === needle[2] &&
      bytes[i + 3] === needle[3]
    ) {
      return i;
    }
  }
  return -1;
}

test("patchMp4Duration updates v0 mvhd, mehd, tkhd (+20), and mdhd without shifting bytes", () => {
  const raw = buildSyntheticMp4V0(1000, 48000);
  const res = patchMp4Duration(toArrayBuffer(raw), 125_500);
  assert.equal(res.patched, true);
  assert.equal(res.buffer.byteLength, raw.byteLength);

  const outBytes = new Uint8Array(res.buffer);
  const view = new DataView(res.buffer);
  const mvhdPayload = findFourCCOffset(outBytes, "mvhd") + 4;
  const mehdPayload = findFourCCOffset(outBytes, "mehd") + 4;
  const tkhdPayload = findFourCCOffset(outBytes, "tkhd") + 4;
  const mdhdPayload = findFourCCOffset(outBytes, "mdhd") + 4;

  assert.equal(view.getUint32(mvhdPayload + 16, false), 125_500);
  assert.equal(view.getUint32(mehdPayload + 4, false), 125_500);
  assert.equal(view.getUint32(tkhdPayload + 20, false), 125_500);
  assert.equal(view.getUint32(mdhdPayload + 16, false), Math.round(125.5 * 48000));
});

test("patchMp4Duration updates v1 64-bit boxes at exact offsets", () => {
  const raw = buildSyntheticMp4V1(1000, 44100);
  const res = patchMp4Duration(toArrayBuffer(raw), 60_000);
  assert.equal(res.patched, true);
  assert.equal(res.buffer.byteLength, raw.byteLength);

  const outBytes = new Uint8Array(res.buffer);
  const view = new DataView(res.buffer);
  const mvhdPayload = findFourCCOffset(outBytes, "mvhd") + 4;
  const mehdPayload = findFourCCOffset(outBytes, "mehd") + 4;
  const tkhdPayload = findFourCCOffset(outBytes, "tkhd") + 4;
  const mdhdPayload = findFourCCOffset(outBytes, "mdhd") + 4;

  assert.equal(view.getBigUint64(mvhdPayload + 24, false), 60_000n);
  assert.equal(view.getBigUint64(mehdPayload + 4, false), 60_000n);
  assert.equal(view.getBigUint64(tkhdPayload + 28, false), 60_000n);
  assert.equal(view.getBigUint64(mdhdPayload + 24, false), BigInt(60 * 44100));
});

test("patchWebmDuration overwrites existing Duration in-place respecting TimecodeScale", () => {
  const ebmlHeader = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x81, 0x00]); // size 1
  // Segment (unknown size 0x01FFFFFFFFFFFFFF)
  const segmentHeader = new Uint8Array([
    0x18, 0x53, 0x80, 0x67,
    0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
  ]);
  // TimecodeScale = 500_000 ns (0.5 ms/tick -> 10_000 ms = 20_000 ticks)
  const tcScale = new Uint8Array([0x2a, 0xd7, 0xb1, 0x83, 0x07, 0xa1, 0x20]);
  const existingDur = new Uint8Array([0x44, 0x89, 0x88, 0, 0, 0, 0, 0, 0, 0, 0]);
  const infoBody = concatBytes([tcScale, existingDur]);
  const info = concatBytes([
    new Uint8Array([0x15, 0x49, 0xa9, 0x66, 0x80 | infoBody.length]),
    infoBody,
  ]);
  const cluster = new Uint8Array([0x1f, 0x43, 0xb6, 0x75, 0x81, 0x00]);
  const raw = concatBytes([ebmlHeader, segmentHeader, info, cluster]);

  const res = patchWebmDuration(toArrayBuffer(raw), 10_000);
  assert.equal(res.patched, true);
  assert.equal(res.buffer.byteLength, raw.byteLength);

  const view = new DataView(res.buffer);
  const durDataOffset = ebmlHeader.length + segmentHeader.length + 5 + tcScale.length + 3;
  assert.equal(view.getFloat64(durDataOffset, false), 20_000);
});

test("patchWebmDuration inserts Duration cleanly into unknown-size Info before Tracks", () => {
  const ebmlHeader = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x81, 0x00]);
  const segmentHeader = new Uint8Array([
    0x18, 0x53, 0x80, 0x67,
    0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
  ]);
  const infoHeader = new Uint8Array([
    0x15, 0x49, 0xa9, 0x66,
    0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
  ]);
  const tcScale = new Uint8Array([0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40]); // 1_000_000 ns
  const tracks = new Uint8Array([0x16, 0x54, 0xae, 0x6b, 0x81, 0xaa]);
  const raw = concatBytes([ebmlHeader, segmentHeader, infoHeader, tcScale, tracks]);

  const res = patchWebmDuration(toArrayBuffer(raw), 42_500);
  assert.equal(res.patched, true);
  assert.equal(res.buffer.byteLength, raw.byteLength + 11);

  const outBytes = new Uint8Array(res.buffer);
  const view = new DataView(res.buffer);
  const insertAt = ebmlHeader.length + segmentHeader.length + infoHeader.length + tcScale.length;
  assert.equal(outBytes[insertAt], 0x44);
  assert.equal(outBytes[insertAt + 1], 0x89);
  assert.equal(outBytes[insertAt + 2], 0x88);
  assert.equal(view.getFloat64(insertAt + 3, false), 42_500);
  // Tracks immediately follows inserted 11-byte Duration
  assert.equal(outBytes[insertAt + 11], 0x16);
  assert.equal(outBytes[insertAt + 12], 0x54);
});

test("patchWebmDuration inserts Duration and updates explicit Info size when Segment is unknown-size", () => {
  const ebmlHeader = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x81, 0x00]);
  const segmentHeader = new Uint8Array([
    0x18, 0x53, 0x80, 0x67,
    0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
  ]);
  const tcScale = new Uint8Array([0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40]); // 7 bytes
  const infoHeader = new Uint8Array([0x15, 0x49, 0xa9, 0x66, 0x80 | tcScale.length]);
  const cluster = new Uint8Array([0x1f, 0x43, 0xb6, 0x75, 0x81, 0x55]);
  const raw = concatBytes([ebmlHeader, segmentHeader, infoHeader, tcScale, cluster]);

  const res = patchWebmDuration(toArrayBuffer(raw), 15_000);
  assert.equal(res.patched, true);
  assert.equal(res.buffer.byteLength, raw.byteLength + 11);

  const outBytes = new Uint8Array(res.buffer);
  const view = new DataView(res.buffer);
  const infoSizePos = ebmlHeader.length + segmentHeader.length + 4;
  // Updated Info size: 7 + 11 = 18 (0x80 | 18)
  assert.equal(outBytes[infoSizePos], 0x80 | 18);
  const insertAt = infoSizePos + 1 + tcScale.length;
  assert.equal(view.getFloat64(insertAt + 3, false), 15_000);
  assert.equal(outBytes[insertAt + 11], 0x1f); // Cluster preserved
});

test("patchers safely return patched=false on invalid or empty input", () => {
  const tiny = new Uint8Array(10).buffer;
  assert.equal(patchMp4Duration(tiny, 5000).patched, false);
  assert.equal(patchWebmDuration(tiny, 5000).patched, false);
  const validMp4 = buildSyntheticMp4V0(1000, 48000);
  assert.equal(patchMp4Duration(toArrayBuffer(validMp4), 0).patched, false);
});
