// PNG chunks, shared by the Studio's exports (Print Studio's band-by-band writer and Colorway
// Studio's sheets): the CRC-32 every chunk carries (ISO 3309), one chunk's bytes, and the
// resolution written into a file (the pHYs chunk: pixels per metre each way), so print
// software opens an export at its real size, not at 72 DPI. The browser's canvas.toBlob writes
// no pHYs chunk; pngWithDpi adds one right after IHDR, or replaces the one there. Pure bytes in,
// bytes out, so it is tested without a browser.

export const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** CRC-32 as PNG chunks carry it (over the chunk's type and data). */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Pixels per metre for a resolution in DPI (300 DPI is 11811). */
export function pixelsPerMetre(dpi: number): number {
  return Math.round(dpi / 0.0254);
}

/** One PNG chunk: length, type, data and the CRC of type and data. */
export function pngChunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** The pHYs chunk for a resolution in DPI, in metres (the unit PNG names). */
export function physChunk(dpi: number): Uint8Array<ArrayBuffer> {
  const data = new Uint8Array(9);
  const view = new DataView(data.buffer);
  const perMetre = pixelsPerMetre(dpi);
  view.setUint32(0, perMetre);
  view.setUint32(4, perMetre);
  data[8] = 1; // the unit is the metre
  return pngChunk("pHYs", data);
}

export interface PngChunk {
  type: string;
  /** Where the chunk starts (its length field) and ends (after its CRC). */
  start: number;
  end: number;
  data: Uint8Array;
}

/** The chunks of a PNG, or null when the bytes are not a whole PNG. */
export function pngChunks(bytes: Uint8Array): PngChunk[] | null {
  if (bytes.length < PNG_SIGNATURE.length || PNG_SIGNATURE.some((value, i) => bytes[i] !== value)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: PngChunk[] = [];
  let at = PNG_SIGNATURE.length;
  while (at + 12 <= bytes.length) {
    const length = view.getUint32(at);
    const end = at + 12 + length;
    if (end > bytes.length) return null;
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    chunks.push({ type, start: at, end, data: bytes.subarray(at + 8, at + 8 + length) });
    at = end;
    if (type === "IEND") break;
  }
  return chunks.length > 0 && chunks[0].type === "IHDR" ? chunks : null;
}

/**
 * The PNG with its resolution set to `dpi`: a pHYs chunk (in metres) after IHDR, replacing
 * any there was. Bytes that are not a PNG come back unchanged.
 */
export function pngWithDpi(bytes: Uint8Array, dpi: number): Uint8Array {
  const chunks = pngChunks(bytes);
  if (!chunks || !Number.isFinite(dpi) || dpi <= 0) return bytes;
  const kept = chunks.filter((part) => part.type !== "pHYs");
  const ihdr = kept[0];
  const parts: Uint8Array[] = [bytes.subarray(0, PNG_SIGNATURE.length), bytes.subarray(ihdr.start, ihdr.end), physChunk(dpi)];
  for (const part of kept.slice(1)) parts.push(bytes.subarray(part.start, part.end));
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
