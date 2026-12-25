/**
 * Zero-dependency PKZIP STORE (method 0, no re-compression) archive builder.
 * Preserves original binary quality of MP4 videos, MP3/WAV audio, and JPEG cover art
 * while generating valid UTF-8 archives compatible with Windows, macOS, Linux, and mobile.
 */

export interface ZipBytesEntry {
  /** Relative POSIX path inside the ZIP archive, e.g. "CONTENT_PACKAGE_SONG/04_LYRICS/Lyrics.txt" */
  path: string;
  data: Uint8Array;
  modifiedAt?: Date;
}

export interface ZipEntryInput {
  path: string;
  source: Blob | Uint8Array | string;
  modifiedAt?: Date;
}

export interface ZipBuildProgress {
  phase: "collecting" | "archiving" | "done";
  currentFile: string;
  processedFiles: number;
  totalFiles: number;
  processedBytes: number;
  totalBytes: number;
  percent: number;
}

const UINT32_MAX = 0xffffffff;
const utf8Encoder = new TextEncoder();

// Precomputed IEEE 802.3 CRC-32 lookup table
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function sanitizeZipPathSegment(raw: string, fallback = "item"): string {
  const cleaned = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[._]+|[._]+$/g, "")
    .slice(0, 80);
  if (!cleaned || cleaned === "." || cleaned === "..") {
    return fallback;
  }
  return cleaned;
}

export function normalizeZipEntryPath(rawPath: string): string {
  const parts = rawPath
    .replace(/\\/g, "/")
    .split("/")
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && p !== "." && p !== "..")
    .map((part, idx, arr) => {
      // Preserve file extension cleanly on the final path segment
      if (idx === arr.length - 1) {
        const dotIdx = part.lastIndexOf(".");
        if (dotIdx > 0 && dotIdx < part.length - 1) {
          const base = sanitizeZipPathSegment(part.slice(0, dotIdx), "file");
          const ext = part
            .slice(dotIdx + 1)
            .replace(/[^a-zA-Z0-9]/g, "")
            .slice(0, 12);
          return ext ? `${base}.${ext}` : base;
        }
      }
      return sanitizeZipPathSegment(part, "folder");
    });
  return parts.join("/") || "file.bin";
}

function toDosDateTime(date: Date): { time: number; date: number } {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  return {
    time: ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f),
    date: (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f),
  };
}

function createLocalFileHeader(
  nameBytes: Uint8Array,
  size: number,
  crc: number,
  dosTime: number,
  dosDate: number,
): Uint8Array {
  const header = new Uint8Array(30 + nameBytes.length);
  const view = new DataView(header.buffer);
  view.setUint32(0, 0x04034b50, true); // Local file header signature
  view.setUint16(4, 20, true); // Version needed to extract (2.0)
  view.setUint16(6, 0x0800, true); // General purpose bit flag: UTF-8 filenames
  view.setUint16(8, 0, true); // Compression method: 0 = STORE (no recompression)
  view.setUint16(10, dosTime, true);
  view.setUint16(12, dosDate, true);
  view.setUint32(14, crc, true);
  view.setUint32(18, size, true);
  view.setUint32(22, size, true);
  view.setUint16(26, nameBytes.length, true);
  view.setUint16(28, 0, true); // Extra field length
  header.set(nameBytes, 30);
  return header;
}

function createCentralDirectoryHeader(
  nameBytes: Uint8Array,
  size: number,
  crc: number,
  offset: number,
  dosTime: number,
  dosDate: number,
): Uint8Array {
  const header = new Uint8Array(46 + nameBytes.length);
  const view = new DataView(header.buffer);
  view.setUint32(0, 0x02014b50, true); // Central directory header signature
  view.setUint16(4, 20, true); // Version made by
  view.setUint16(6, 20, true); // Version needed to extract
  view.setUint16(8, 0x0800, true); // UTF-8 flag
  view.setUint16(10, 0, true); // STORE
  view.setUint16(12, dosTime, true);
  view.setUint16(14, dosDate, true);
  view.setUint32(16, crc, true);
  view.setUint32(20, size, true);
  view.setUint32(24, size, true);
  view.setUint16(28, nameBytes.length, true);
  view.setUint16(30, 0, true); // Extra length
  view.setUint16(32, 0, true); // File comment length
  view.setUint16(34, 0, true); // Disk number start
  view.setUint16(36, 0, true); // Internal file attributes
  view.setUint32(38, 0, true); // External file attributes
  view.setUint32(42, offset, true); // Relative offset of local header
  header.set(nameBytes, 46);
  return header;
}

function createEndOfCentralDirectory(
  entryCount: number,
  centralDirSize: number,
  centralDirOffset: number,
): Uint8Array {
  const eocd = new Uint8Array(22);
  const view = new DataView(eocd.buffer);
  view.setUint32(0, 0x06054b50, true); // EOCD signature
  view.setUint16(4, 0, true); // Disk number
  view.setUint16(6, 0, true); // Disk with central dir
  view.setUint16(8, entryCount, true);
  view.setUint16(10, entryCount, true);
  view.setUint32(12, centralDirSize, true);
  view.setUint32(16, centralDirOffset, true);
  view.setUint16(20, 0, true); // Comment length
  return eocd;
}

/** Computes exact overhead bytes (local + central + EOCD) for a list of relative paths. */
export function estimateZipOverheadBytes(paths: string[]): number {
  let overhead = 22; // EOCD
  for (const raw of paths) {
    const len = utf8Encoder.encode(normalizeZipEntryPath(raw)).length;
    overhead += 30 + len + 46 + len;
  }
  return overhead;
}

/** Deduplicates conflicting ZIP entry paths by appending _2, _3, etc. before extension. */
export function deduplicateZipPaths(rawPaths: string[]): string[] {
  const seen = new Set<string>();
  return rawPaths.map((raw) => {
    const normalized = normalizeZipEntryPath(raw);
    if (!seen.has(normalized.toLowerCase())) {
      seen.add(normalized.toLowerCase());
      return normalized;
    }
    const slashIdx = normalized.lastIndexOf("/");
    const dir = slashIdx >= 0 ? normalized.slice(0, slashIdx + 1) : "";
    const file = slashIdx >= 0 ? normalized.slice(slashIdx + 1) : normalized;
    const dotIdx = file.lastIndexOf(".");
    const base = dotIdx > 0 ? file.slice(0, dotIdx) : file;
    const ext = dotIdx > 0 ? file.slice(dotIdx) : "";
    let counter = 2;
    let candidate = `${dir}${base}_${counter}${ext}`;
    while (seen.has(candidate.toLowerCase())) {
      counter += 1;
      candidate = `${dir}${base}_${counter}${ext}`;
    }
    seen.add(candidate.toLowerCase());
    return candidate;
  });
}

/** Pure synchronous builder for unit testing and compact in-memory archives. */
export function buildStoreZipBytes(entries: ZipBytesEntry[]): Uint8Array {
  const safePaths = deduplicateZipPaths(entries.map((e) => e.path));
  const chunks: Uint8Array[] = [];
  const centralDirChunks: Uint8Array[] = [];
  let offset = 0;

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const nameBytes = utf8Encoder.encode(safePaths[i]);
    const size = entry.data.byteLength;
    if (offset + 30 + nameBytes.length + size > UINT32_MAX) {
      throw new Error("Ukuran total arsip ZIP melebihi batas standar 4 GB.");
    }
    const { time, date } = toDosDateTime(entry.modifiedAt ?? new Date());
    const crc = crc32(entry.data);
    const localHeader = createLocalFileHeader(nameBytes, size, crc, time, date);
    chunks.push(localHeader, entry.data);
    centralDirChunks.push(
      createCentralDirectoryHeader(nameBytes, size, crc, offset, time, date),
    );
    offset += localHeader.byteLength + size;
  }

  let centralDirSize = 0;
  for (const c of centralDirChunks) centralDirSize += c.byteLength;
  const eocd = createEndOfCentralDirectory(entries.length, centralDirSize, offset);

  const totalSize = offset + centralDirSize + eocd.byteLength;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const c of chunks) {
    output.set(c, cursor);
    cursor += c.byteLength;
  }
  for (const c of centralDirChunks) {
    output.set(c, cursor);
    cursor += c.byteLength;
  }
  output.set(eocd, cursor);
  return output;
}

function getSourceByteLength(source: Blob | Uint8Array | string): number {
  if (source instanceof Blob) return source.size;
  if (source instanceof Uint8Array) return source.byteLength;
  return utf8Encoder.encode(source).byteLength;
}

async function resolveSourceBytes(source: Blob | Uint8Array | string): Promise<Uint8Array> {
  if (source instanceof Uint8Array) return source;
  if (typeof source === "string") return utf8Encoder.encode(source);
  const buf = await source.arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * Memory-efficient async STORE ZIP builder returning an `application/zip` Blob.
 * Keeps original Blobs un-recompressed and yields between files so React progress bars stay smooth.
 */
export async function buildStoreZipBlob(
  entries: ZipEntryInput[],
  options?: {
    onProgress?: (p: ZipBuildProgress) => void;
    signal?: AbortSignal;
  },
): Promise<Blob> {
  if (entries.length === 0) {
    throw new Error("Tidak ada file yang dipilih untuk dikemas ke dalam ZIP.");
  }

  const safePaths = deduplicateZipPaths(entries.map((e) => e.path));
  const totalBytes = entries.reduce((sum, e) => sum + getSourceByteLength(e.source), 0);
  const blobParts: BlobPart[] = [];
  const centralDirChunks: Uint8Array[] = [];
  let offset = 0;
  let processedBytes = 0;

  for (let i = 0; i < entries.length; i += 1) {
    if (options?.signal?.aborted) {
      throw new DOMException("Ekspor ZIP dibatalkan.", "AbortError");
    }
    const entry = entries[i];
    const safePath = safePaths[i];
    const nameBytes = utf8Encoder.encode(safePath);

    options?.onProgress?.({
      phase: "archiving",
      currentFile: safePath.split("/").pop() ?? safePath,
      processedFiles: i,
      totalFiles: entries.length,
      processedBytes,
      totalBytes,
      percent: totalBytes > 0 ? Math.min(96, Math.round((processedBytes / totalBytes) * 95)) : 50,
    });

    const bytes = await resolveSourceBytes(entry.source);
    const size = bytes.byteLength;
    if (offset + 30 + nameBytes.length + size > UINT32_MAX) {
      throw new Error("Ukuran total arsip ZIP melebihi batas standar 4 GB.");
    }

    const { time, date } = toDosDateTime(entry.modifiedAt ?? new Date());
    const crc = crc32(bytes);
    const localHeader = createLocalFileHeader(nameBytes, size, crc, time, date);

    // Push header and raw payload directly as BlobParts (never duplicates whole archive into one ArrayBuffer)
    blobParts.push(localHeader as BlobPart, bytes as BlobPart);
    centralDirChunks.push(
      createCentralDirectoryHeader(nameBytes, size, crc, offset, time, date),
    );
    offset += localHeader.byteLength + size;
    processedBytes += size;

    // Yield to browser paint loop between files so progress updates stay responsive
    if (typeof window !== "undefined") {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }
  }

  let centralDirSize = 0;
  for (const c of centralDirChunks) {
    blobParts.push(c as BlobPart);
    centralDirSize += c.byteLength;
  }
  const eocd = createEndOfCentralDirectory(entries.length, centralDirSize, offset);
  blobParts.push(eocd as BlobPart);

  options?.onProgress?.({
    phase: "done",
    currentFile: "",
    processedFiles: entries.length,
    totalFiles: entries.length,
    processedBytes: totalBytes,
    totalBytes,
    percent: 100,
  });

  return new Blob(blobParts, { type: "application/zip" });
}
