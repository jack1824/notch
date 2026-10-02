import type { VideoType } from "./formats";

// The rendered motion ad as a file: what kind of video a file really is (the store checks
// before keeping it), the part of it a player asks for (the file route answers byte ranges
// so a stored video can play and seek), and the length a WebM recording leaves out.

/** The video type a file's first bytes show, or null when it is neither WebM nor MP4. */
export function sniffVideo(bytes: Uint8Array): VideoType | null {
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return "video/webm";
  }
  if (bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    return "video/mp4";
  }
  return null;
}

/**
 * The bytes a Range header asks for, inclusive, in a file of `size` bytes: null to send the
 * whole file (no header, or one this does not serve, such as several ranges), or
 * "unsatisfiable" for a range that starts past the end (416).
 */
export function byteRange(header: string | null, size: number): { start: number; end: number } | "unsatisfiable" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, first, last] = match;
  if (first === "" && last === "") return null;
  if (first === "") {
    // The last N bytes.
    const length = Number(last);
    if (length === 0) return "unsatisfiable";
    return { start: Math.max(0, size - length), end: size - 1 };
  }
  const start = Number(first);
  if (start >= size) return "unsatisfiable";
  const end = last === "" ? size - 1 : Math.min(Number(last), size - 1);
  if (end < start) return null;
  return { start, end };
}

// ---------------------------------------------------------------------------------------
// WebM duration
// ---------------------------------------------------------------------------------------
//
// MediaRecorder writes WebM as a live stream: the Segment's size is "unknown" and its Info
// has no Duration, so players show no length and cannot seek. Once the recording is done
// its length is known, so it is written in: a Duration element added to Info (EBML, the
// Matroska container). Recordings with a SeekHead are left as they are, since moving the
// elements after Info would put its positions out (MediaRecorder writes none).

const EBML_ID = 0x1a45dfa3;
const SEGMENT_ID = 0x18538067;
const SEEK_HEAD_ID = 0x114d9b74;
const INFO_ID = 0x1549a966;
const CLUSTER_ID = 0x1f43b675;
const TIMECODE_SCALE_ID = 0x2ad7b1;
const DURATION_ID = 0x4489;

interface Element {
  id: number;
  /** Where the element starts (its ID). */
  start: number;
  /** Where its size field starts, and how many bytes it takes. */
  sizeAt: number;
  sizeLength: number;
  /** null for "unknown" (a live stream's Segment or Cluster). */
  size: number | null;
  dataStart: number;
  /** Where it ends; the end of the file for an unknown size. */
  end: number;
}

/** The length of an EBML variable-size integer from its first byte, 1 to 8; 0 when invalid. */
function vintLength(first: number): number {
  for (let length = 1; length <= 8; length++) {
    if (first & (0x80 >> (length - 1))) return length;
  }
  return 0;
}

function readElement(bytes: Uint8Array, at: number): Element | null {
  if (at >= bytes.length) return null;
  const idLength = vintLength(bytes[at]);
  if (idLength === 0 || idLength > 4 || at + idLength >= bytes.length) return null;
  let id = 0;
  for (let i = 0; i < idLength; i++) id = id * 256 + bytes[at + i];
  const sizeAt = at + idLength;
  const sizeLength = vintLength(bytes[sizeAt]);
  if (sizeLength === 0 || sizeAt + sizeLength > bytes.length) return null;
  let size = bytes[sizeAt] & (0xff >> sizeLength);
  let unknown = size === 0xff >> sizeLength;
  for (let i = 1; i < sizeLength; i++) {
    const byte = bytes[sizeAt + i];
    size = size * 256 + byte;
    if (byte !== 0xff) unknown = false;
  }
  const dataStart = sizeAt + sizeLength;
  if (unknown) return { id, start: at, sizeAt, sizeLength, size: null, dataStart, end: bytes.length };
  const end = dataStart + size;
  if (end > bytes.length) return null;
  return { id, start: at, sizeAt, sizeLength, size, dataStart, end };
}

/** `value` as an EBML size field of exactly `length` bytes, or null when it does not fit. */
function encodeSize(value: number, length: number): Uint8Array | null {
  // The all-ones value means "unknown", so the largest size is one less.
  if (length < 1 || length > 8 || value >= 2 ** (7 * length) - 1) return null;
  const out = new Uint8Array(length);
  let rest = value;
  for (let i = length - 1; i >= 0; i--) {
    out[i] = rest % 256;
    rest = Math.floor(rest / 256);
  }
  out[0] |= 0x80 >> (length - 1);
  return out;
}

/** The smallest size field for `value`. */
function minimalSize(value: number): Uint8Array {
  for (let length = 1; length <= 8; length++) {
    const encoded = encodeSize(value, length);
    if (encoded) return encoded;
  }
  throw new Error("EBML size too large");
}

function readUint(bytes: Uint8Array, from: number, to: number): number {
  let value = 0;
  for (let i = from; i < to; i++) value = value * 256 + bytes[i];
  return value;
}

/** The Duration a WebM file's Info holds, in milliseconds, or null when it has none. */
export function webmDurationMs(bytes: Uint8Array): number | null {
  const info = findInfo(bytes);
  if (!info) return null;
  let scale = 1_000_000;
  let duration: number | null = null;
  for (let at = info.element.dataStart; at < info.element.end; ) {
    const child = readElement(bytes, at);
    if (!child || child.size === null) break;
    if (child.id === TIMECODE_SCALE_ID) scale = readUint(bytes, child.dataStart, child.end);
    if (child.id === DURATION_ID) {
      const view = new DataView(bytes.buffer, bytes.byteOffset + child.dataStart, child.size);
      duration = child.size === 8 ? view.getFloat64(0) : view.getFloat32(0);
    }
    at = child.end;
  }
  return duration === null ? null : (duration * scale) / 1_000_000;
}

function findInfo(bytes: Uint8Array): { segment: Element; element: Element } | null {
  const header = readElement(bytes, 0);
  if (!header || header.id !== EBML_ID || header.size === null) return null;
  const segment = readElement(bytes, header.end);
  if (!segment || segment.id !== SEGMENT_ID) return null;
  for (let at = segment.dataStart; at < segment.end; ) {
    const element = readElement(bytes, at);
    if (!element || element.id === SEEK_HEAD_ID || element.id === CLUSTER_ID || element.size === null) return null;
    if (element.id === INFO_ID) return { segment, element };
    at = element.end;
  }
  return null;
}

/**
 * The WebM recording with its length written in, in milliseconds. Returns the bytes as they
 * were when they are not a WebM this can change safely, or already have a Duration.
 */
export function withWebmDuration(bytes: Uint8Array, durationMs: number): Uint8Array {
  if (!(durationMs > 0)) return bytes;
  const found = findInfo(bytes);
  if (!found) return bytes;
  const { segment, element: info } = found;

  let scale = 1_000_000;
  for (let at = info.dataStart; at < info.end; ) {
    const child = readElement(bytes, at);
    if (!child || child.size === null) return bytes;
    if (child.id === DURATION_ID) return bytes;
    if (child.id === TIMECODE_SCALE_ID) scale = readUint(bytes, child.dataStart, child.end) || scale;
    at = child.end;
  }

  // Duration: ID 0x4489, size 8, a big-endian float64 in timecode-scale units.
  const duration = new Uint8Array(11);
  duration.set([0x44, 0x89, 0x88]);
  new DataView(duration.buffer).setFloat64(3, (durationMs * 1_000_000) / scale);

  const infoData = bytes.subarray(info.dataStart, info.end);
  const infoSize = encodeSize(infoData.length + duration.length, info.sizeLength) ?? minimalSize(infoData.length + duration.length);
  const infoId = bytes.subarray(info.start, info.sizeAt);
  const grownBy = infoId.length + infoSize.length + infoData.length + duration.length - (info.end - info.start);

  // A Segment of known size grows by as much; one of unknown size (a live recording) stays.
  let segmentSize: Uint8Array | null = null;
  if (segment.size !== null) {
    segmentSize = encodeSize(segment.size + grownBy, segment.sizeLength);
    if (!segmentSize) return bytes;
  }

  const out = new Uint8Array(bytes.length + grownBy);
  let at = 0;
  const put = (part: Uint8Array) => {
    out.set(part, at);
    at += part.length;
  };
  put(bytes.subarray(0, segment.sizeAt));
  put(segmentSize ?? bytes.subarray(segment.sizeAt, segment.dataStart));
  put(bytes.subarray(segment.dataStart, info.start));
  put(infoId);
  put(infoSize);
  put(infoData);
  put(duration);
  put(bytes.subarray(info.end));
  return out;
}
