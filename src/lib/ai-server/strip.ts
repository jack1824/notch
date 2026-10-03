import { PNG_SIGNATURE, pngChunks } from "../png";

// A picture as the Assistant may send it (docs/BRANCH_AI_PLAN.md §7.4; src/lib/ai/types.ts,
// Part "image": "stripped of metadata"): the same pixels, without what a camera or an app
// wrote beside them (EXIF with its place and time, XMP, IPTC, comments, text chunks). Pure
// bytes in, bytes out, so it is tested without files. Nothing is decoded or re-encoded:
//   - JPEG: APP1 (EXIF, XMP), APP3 to APP13, APP15 and COM segments go. APP0 (JFIF), APP2
//     when it is an ICC profile, and APP14 (Adobe, which says how the colors are stored) stay.
//   - PNG: only the chunks that draw the picture stay (IHDR, PLTE, IDAT, IEND, tRNS, gAMA,
//     cHRM, sRGB, iCCP, sBIT); text, eXIf, tIME and the rest go.
//   - WebP: the EXIF and XMP chunks go, and VP8X's flags for them are cleared.
// Anything else, or a file that does not parse, is null: the Assistant reads that picture by
// its title instead.

export type PictureMime = "image/jpeg" | "image/png" | "image/webp";

export interface StrippedPicture {
  mime: PictureMime;
  bytes: Uint8Array;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const ascii = (bytes: Uint8Array, start: number, length: number) => String.fromCharCode(...bytes.subarray(start, start + length));

function stripJpeg(bytes: Uint8Array): Uint8Array | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    // Start of scan: the picture itself, to the end of the file.
    if (marker === 0xda) {
      parts.push(bytes.subarray(at));
      return concat(parts);
    }
    if (marker === 0xd9) return null;
    const length = view.getUint16(at + 2);
    const end = at + 2 + length;
    if (length < 2 || end > bytes.length) return null;
    const app = marker >= 0xe0 && marker <= 0xef;
    const keep =
      !app && marker !== 0xfe
        ? true
        : marker === 0xe0 || marker === 0xee || (marker === 0xe2 && ascii(bytes, at + 4, 11) === "ICC_PROFILE");
    if (keep) parts.push(bytes.subarray(at, end));
    at = end;
  }
  return null;
}

const PNG_KEPT = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT"]);

function stripPng(bytes: Uint8Array): Uint8Array | null {
  const chunks = pngChunks(bytes);
  if (!chunks || chunks[chunks.length - 1].type !== "IEND") return null;
  return concat([PNG_SIGNATURE, ...chunks.filter((chunk) => PNG_KEPT.has(chunk.type)).map((chunk) => bytes.subarray(chunk.start, chunk.end))]);
}

function stripWebp(bytes: Uint8Array): Uint8Array | null {
  if (bytes.length < 20 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WEBP") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts: Uint8Array[] = [];
  let at = 12;
  while (at + 8 <= bytes.length) {
    const type = ascii(bytes, at, 4);
    const size = view.getUint32(at + 4, true);
    const end = at + 8 + size + (size % 2);
    if (end > bytes.length + (size % 2)) return null;
    const chunk = bytes.slice(at, Math.min(end, bytes.length));
    // VP8X flags: bit 3 says an EXIF chunk follows, bit 2 an XMP one.
    if (type === "VP8X" && chunk.length > 8) chunk[8] &= ~0x0c;
    if (type !== "EXIF" && type !== "XMP ") parts.push(chunk);
    at = end;
  }
  if (parts.length === 0) return null;
  const body = concat(parts);
  const header = new Uint8Array(12);
  header.set(bytes.subarray(0, 12));
  new DataView(header.buffer).setUint32(4, body.length + 4, true);
  return concat([header, body]);
}

/** The picture without its metadata, or null when it is not a JPEG, PNG or WebP that parses. */
export function stripPicture(bytes: Uint8Array): StrippedPicture | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    const out = stripJpeg(bytes);
    return out ? { mime: "image/jpeg", bytes: out } : null;
  }
  if (bytes.length >= 8 && PNG_SIGNATURE.every((value, i) => bytes[i] === value)) {
    const out = stripPng(bytes);
    return out ? { mime: "image/png", bytes: out } : null;
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    const out = stripWebp(bytes);
    return out ? { mime: "image/webp", bytes: out } : null;
  }
  return null;
}
