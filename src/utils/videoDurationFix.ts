/**
 * Patches recorded MP4 (ISO BMFF) and WebM (EBML/Matroska) containers so that
 * players and mobile/desktop devices read the exact full duration instead of 0s/1s.
 *
 * Works purely client-side without re-encoding, preserving original video/audio quality.
 */

function readUint32BE(view: DataView, offset: number): number {
  return view.getUint32(offset, false);
}

function writeUint32BE(view: DataView, offset: number, value: number): void {
  view.setUint32(offset, Math.max(0, Math.min(0xffffffff, Math.round(value))), false);
}

function writeUint64BE(view: DataView, offset: number, value: number): void {
  const safe = BigInt(Math.max(0, Math.round(value)));
  view.setBigUint64(offset, safe, false);
}

function readFourCC(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3]
  );
}

interface Mp4Box {
  type: string;
  start: number;
  headerSize: number;
  size: number;
  end: number;
}

function iterateMp4Boxes(
  bytes: Uint8Array,
  view: DataView,
  start: number,
  end: number
): Mp4Box[] {
  const boxes: Mp4Box[] = [];
  let pos = start;
  while (pos + 8 <= end) {
    let size = readUint32BE(view, pos);
    const type = readFourCC(bytes, pos + 4);
    let headerSize = 8;

    if (size === 1) {
      if (pos + 16 > end) break;
      const hi = readUint32BE(view, pos + 8);
      const lo = readUint32BE(view, pos + 12);
      size = hi * 0x100000000 + lo;
      headerSize = 16;
    } else if (size === 0) {
      size = end - pos;
    }

    if (size < headerSize || pos + size > end) break;
    boxes.push({ type, start: pos, headerSize, size, end: pos + size });
    pos += size;
  }
  return boxes;
}

function patchMvhdBox(view: DataView, box: Mp4Box, durationMs: number): number | null {
  const p = box.start + box.headerSize;
  if (p + 20 > box.end) return null;
  const version = view.getUint8(p);
  if (version === 1) {
    if (p + 32 > box.end) return null;
    const timescale = readUint32BE(view, p + 20);
    if (timescale === 0) return null;
    writeUint64BE(view, p + 24, (durationMs / 1000) * timescale);
    return timescale;
  }
  const timescale = readUint32BE(view, p + 12);
  if (timescale === 0) return null;
  writeUint32BE(view, p + 16, (durationMs / 1000) * timescale);
  return timescale;
}

function patchTkhdBox(view: DataView, box: Mp4Box, durationMs: number, movieTimescale: number): boolean {
  const p = box.start + box.headerSize;
  if (p + 24 > box.end || movieTimescale === 0) return false;
  const version = view.getUint8(p);
  const scaled = (durationMs / 1000) * movieTimescale;
  if (version === 1) {
    if (p + 36 > box.end) return false;
    writeUint64BE(view, p + 28, scaled);
    return true;
  }
  writeUint32BE(view, p + 20, scaled);
  return true;
}

function patchMdhdBox(view: DataView, box: Mp4Box, durationMs: number): boolean {
  const p = box.start + box.headerSize;
  if (p + 20 > box.end) return false;
  const version = view.getUint8(p);
  if (version === 1) {
    if (p + 32 > box.end) return false;
    const trackScale = readUint32BE(view, p + 20);
    if (trackScale === 0) return false;
    writeUint64BE(view, p + 24, (durationMs / 1000) * trackScale);
    return true;
  }
  const trackScale = readUint32BE(view, p + 12);
  if (trackScale === 0) return false;
  writeUint32BE(view, p + 16, (durationMs / 1000) * trackScale);
  return true;
}

function patchMehdBox(view: DataView, box: Mp4Box, durationMs: number, movieTimescale: number): boolean {
  const p = box.start + box.headerSize;
  if (p + 8 > box.end || movieTimescale === 0) return false;
  const version = view.getUint8(p);
  const scaled = (durationMs / 1000) * movieTimescale;
  if (version === 1) {
    if (p + 12 > box.end) return false;
    writeUint64BE(view, p + 4, scaled);
    return true;
  }
  writeUint32BE(view, p + 4, scaled);
  return true;
}

/**
 * Patches an MP4 ArrayBuffer in-place so mvhd, mehd, tkhd, and mdhd all carry exact duration.
 * Never shifts byte offsets, keeping every moof/mdat chunk reference 100% intact.
 */
export function patchMp4Duration(buffer: ArrayBuffer, durationMs: number): { patched: boolean; buffer: ArrayBuffer } {
  if (!Number.isFinite(durationMs) || durationMs <= 0 || buffer.byteLength < 16) {
    return { patched: false, buffer };
  }
  const copy = buffer.slice(0);
  const bytes = new Uint8Array(copy);
  const view = new DataView(copy);
  const topBoxes = iterateMp4Boxes(bytes, view, 0, bytes.byteLength);
  const moov = topBoxes.find((b) => b.type === "moov");
  if (!moov) return { patched: false, buffer };

  const moovChildren = iterateMp4Boxes(bytes, view, moov.start + moov.headerSize, moov.end);
  const mvhd = moovChildren.find((b) => b.type === "mvhd");
  if (!mvhd) return { patched: false, buffer };

  const movieTimescale = patchMvhdBox(view, mvhd, durationMs);
  if (!movieTimescale) return { patched: false, buffer };

  let patched = true;

  for (const child of moovChildren) {
    if (child.type === "mvex") {
      const mvexChildren = iterateMp4Boxes(bytes, view, child.start + child.headerSize, child.end);
      const mehd = mvexChildren.find((b) => b.type === "mehd");
      if (mehd) patchMehdBox(view, mehd, durationMs, movieTimescale);
    } else if (child.type === "trak") {
      const trakChildren = iterateMp4Boxes(bytes, view, child.start + child.headerSize, child.end);
      const tkhd = trakChildren.find((b) => b.type === "tkhd");
      if (tkhd) patched = patchTkhdBox(view, tkhd, durationMs, movieTimescale) || patched;
      const mdia = trakChildren.find((b) => b.type === "mdia");
      if (mdia) {
        const mdiaChildren = iterateMp4Boxes(bytes, view, mdia.start + mdia.headerSize, mdia.end);
        const mdhd = mdiaChildren.find((b) => b.type === "mdhd");
        if (mdhd) patched = patchMdhdBox(view, mdhd, durationMs) || patched;
      }
    }
  }

  return { patched, buffer: copy };
}

// --- EBML / WebM helpers ---

function readEbmlVint(
  bytes: Uint8Array,
  offset: number,
  stripMarker: boolean
): { value: number; length: number; unknown: boolean } | null {
  if (offset >= bytes.length) return null;
  const first = bytes[offset];
  if (first === 0) return null;

  let length = 1;
  let mask = 0x80;
  while (length <= 8 && (first & mask) === 0) {
    length += 1;
    mask >>= 1;
  }
  if (length > 8 || offset + length > bytes.length) return null;

  const firstVal = stripMarker ? first & (mask - 1) : first;
  let value = firstVal;
  let allOnes = stripMarker ? firstVal === mask - 1 : false;

  for (let i = 1; i < length; i += 1) {
    const b = bytes[offset + i];
    value = value * 256 + b;
    if (stripMarker && b !== 0xff) allOnes = false;
  }
  return { value, length, unknown: stripMarker && allOnes };
}

function encodeEbmlSizeVint(value: number, width: number): Uint8Array {
  const out = new Uint8Array(width);
  let rem = Math.max(0, Math.floor(value));
  for (let i = width - 1; i >= 0; i -= 1) {
    out[i] = rem & 0xff;
    rem = Math.floor(rem / 256);
  }
  out[0] |= 1 << (8 - width);
  return out;
}

function minimalVintWidth(value: number): number {
  for (let w = 1; w <= 8; w += 1) {
    const max = Math.pow(2, 7 * w) - 2; // reserve all-ones for unknown
    if (value <= max) return w;
  }
  return 8;
}

/**
 * Patches WebM (Matroska/EBML) Segment Info Duration element so devices read full duration.
 */
export function patchWebmDuration(buffer: ArrayBuffer, durationMs: number): { patched: boolean; buffer: ArrayBuffer } {
  if (!Number.isFinite(durationMs) || durationMs <= 0 || buffer.byteLength < 32) {
    return { patched: false, buffer };
  }
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // Confirm EBML header (0x1A45DFA3)
  const ebmlId = readEbmlVint(bytes, 0, false);
  if (!ebmlId || ebmlId.value !== 0x1a45dfa3) return { patched: false, buffer };
  const ebmlSize = readEbmlVint(bytes, ebmlId.length, true);
  if (!ebmlSize) return { patched: false, buffer };

  let pos = ebmlId.length + ebmlSize.length + ebmlSize.value;

  // Locate Segment (0x18538067)
  const segId = readEbmlVint(bytes, pos, false);
  if (!segId || segId.value !== 0x18538067) return { patched: false, buffer };
  const segSize = readEbmlVint(bytes, pos + segId.length, true);
  if (!segSize) return { patched: false, buffer };

  const segBodyStart = pos + segId.length + segSize.length;
  const segBodyEnd = segSize.unknown ? bytes.length : Math.min(bytes.length, segBodyStart + segSize.value);

  // Scan top-level Segment children to find Info (0x1549A966)
  let infoOffset = -1;
  let infoSizePos = -1;
  let infoSizeInfo: { value: number; length: number; unknown: boolean } | null = null;
  let scan = segBodyStart;

  while (scan < segBodyEnd) {
    const id = readEbmlVint(bytes, scan, false);
    if (!id) break;
    const sz = readEbmlVint(bytes, scan + id.length, true);
    if (!sz) break;
    const bodyStart = scan + id.length + sz.length;

    if (id.value === 0x1549a966) {
      infoOffset = scan;
      infoSizePos = scan + id.length;
      infoSizeInfo = sz;
      break;
    }
    if (sz.unknown || id.value === 0x1f43b675) break; // stop at Cluster
    scan = bodyStart + sz.value;
  }

  if (infoOffset < 0 || !infoSizeInfo) return { patched: false, buffer };

  const infoBodyStart = infoSizePos + infoSizeInfo.length;
  const infoBodyEnd = infoSizeInfo.unknown
    ? segBodyEnd
    : Math.min(bytes.length, infoBodyStart + infoSizeInfo.value);

  // Scan Info children for TimecodeScale (0x2AD7B1) & existing Duration (0x4489)
  let timecodeScaleNs = 1_000_000; // Matroska default: 1ms per tick
  let durationDataOffset = -1;
  let durationDataLength = 0;
  let infoInsertOffset = infoBodyEnd;
  let inner = infoBodyStart;

  while (inner < infoBodyEnd) {
    const id = readEbmlVint(bytes, inner, false);
    if (!id) break;
    const sz = readEbmlVint(bytes, inner + id.length, true);
    if (!sz) break;
    const dataStart = inner + id.length + sz.length;
    if (infoSizeInfo.unknown && (id.value === 0x1654ae6b || id.value === 0x1f43b675 || id.value === 0x1c53bb6b)) {
      infoInsertOffset = inner;
      break;
    }
    if (id.value === 0x2ad7b1 && sz.value >= 1 && sz.value <= 8 && dataStart + sz.value <= bytes.length) {
      let val = 0;
      for (let i = 0; i < sz.value; i += 1) {
        val = val * 256 + bytes[dataStart + i];
      }
      if (val > 0) timecodeScaleNs = val;
    } else if (id.value === 0x4489 && (sz.value === 4 || sz.value === 8)) {
      durationDataOffset = dataStart;
      durationDataLength = sz.value;
    }
    if (sz.unknown) break;
    inner = dataStart + sz.value;
  }

  const durationInTicks = (durationMs * 1_000_000) / timecodeScaleNs;

  // Case 1: Duration element already exists -> overwrite strictly in-place (zero offset shift!)
  if (durationDataOffset >= 0) {
    const copy = buffer.slice(0);
    const copyView = new DataView(copy);
    if (durationDataLength === 8) {
      copyView.setFloat64(durationDataOffset, durationInTicks, false);
    } else {
      copyView.setFloat32(durationDataOffset, durationInTicks, false);
    }
    return { patched: true, buffer: copy };
  }

  // Case 2: Duration missing -> insert 11-byte Duration element [0x44, 0x89, 0x88, float64]
  const durEl = new Uint8Array(11);
  durEl[0] = 0x44;
  durEl[1] = 0x89;
  durEl[2] = 0x88; // VINT size = 8
  new DataView(durEl.buffer).setFloat64(3, durationInTicks, false);

  if (infoSizeInfo.unknown) {
    const out = new Uint8Array(bytes.length + durEl.length);
    out.set(bytes.subarray(0, infoInsertOffset), 0);
    out.set(durEl, infoInsertOffset);
    out.set(bytes.subarray(infoInsertOffset), infoInsertOffset + durEl.length);
    return { patched: true, buffer: out.buffer };
  }

  // Explicit Info size: update Info size VINT and only insert if Segment size is unknown
  // (avoids breaking SeekHead/Cues offsets on explicit-size muxed files)
  if (!segSize.unknown) {
    return { patched: false, buffer };
  }

  const newInfoBodyLen = infoSizeInfo.value + durEl.length;
  const newSizeWidth = Math.max(infoSizeInfo.length, minimalVintWidth(newInfoBodyLen));
  const encodedNewSize = encodeEbmlSizeVint(newInfoBodyLen, newSizeWidth);
  const delta = durEl.length + (newSizeWidth - infoSizeInfo.length);

  const out = new Uint8Array(bytes.length + delta);
  let cursor = 0;
  // Before Info size VINT
  out.set(bytes.subarray(0, infoSizePos), cursor);
  cursor += infoSizePos;
  // New Info size VINT
  out.set(encodedNewSize, cursor);
  cursor += encodedNewSize.length;
  // Original Info body
  out.set(bytes.subarray(infoBodyStart, infoBodyEnd), cursor);
  cursor += infoBodyEnd - infoBodyStart;
  // Inserted Duration element
  out.set(durEl, cursor);
  cursor += durEl.length;
  // Remainder of file (Tracks, Clusters, etc.)
  out.set(bytes.subarray(infoBodyEnd), cursor);

  void view;
  return { patched: true, buffer: out.buffer };
}

/**
 * Fixes recorded MediaRecorder video Blob duration metadata for both MP4 and WebM.
 * Falls back safely to the original Blob if anything unexpected occurs.
 */
export async function fixRecordedVideoDuration(
  blob: Blob,
  ext: "mp4" | "webm",
  durationMs: number
): Promise<Blob> {
  if (!Number.isFinite(durationMs) || durationMs <= 0 || blob.size < 32) {
    return blob;
  }
  try {
    const rawBuffer = await blob.arrayBuffer();
    const res =
      ext === "mp4"
        ? patchMp4Duration(rawBuffer, durationMs)
        : patchWebmDuration(rawBuffer, durationMs);
    if (!res.patched) return blob;
    return new Blob([res.buffer], { type: blob.type || (ext === "mp4" ? "video/mp4" : "video/webm") });
  } catch {
    return blob;
  }
}
