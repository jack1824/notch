import { crc32 } from "./crc32";
import type { RasterWriter, RasterWriterOptions } from "./raster";

// A PNG written band by band (docs/BRANCH_AI_PLAN.md §4.1: real-size exports at the chosen DPI,
// "large exports rendered in a Web Worker"). A 112 cm wide length of fabric at 300 DPI is
// 13,228 px across: one canvas that size would pass most browsers' limits, and its pixels
// would fill a phone's memory. So the export draws a band of rows at a time and hands each
// band here: every row is filtered (Paeth, the filter that compresses photographs and flat
// prints best on average), streamed through the browser's own zlib (CompressionStream
// "deflate", which is exactly what PNG's IDAT holds) and the compressed bytes are kept as
// they come. Only the compressed file is ever whole.
//
// The file says its resolution in a pHYs chunk (pixels per metre), so print software opens it
// at its real size, 28 cm wide, not "3307 px at 72 DPI".
//
// Pixels arrive as RGBA (getImageData). An opaque export is written as RGB (color type 2), a
// third smaller; with `alpha` it keeps the alpha channel (color type 6), so a transparent
// part prints as the base cloth, with no ink.

const SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
/** Compressed bytes are gathered into IDAT chunks of about this size. */
const IDAT_SIZE = 1 << 20;

export function createPngWriter(width: number, height: number, options: RasterWriterOptions = {}): RasterWriter {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError(`A PNG needs a whole number of pixels each way, not ${width} x ${height}.`);
  }
  const channels = options.alpha ? 4 : 3;
  const stride = width * channels;
  const stream = new CompressionStream("deflate");
  const input = stream.writable.getWriter();
  const compressed: Uint8Array[] = [];
  // Read while writing: the stream holds back writes until its output is taken.
  const reading = (async () => {
    const reader = stream.readable.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      compressed.push(value);
    }
  })();
  let previous = new Uint8Array(stride);
  let current = new Uint8Array(stride);
  let written = 0;
  let finished = false;

  return {
    async write(rgba, rows) {
      if (finished) throw new Error("The PNG is already finished.");
      if (rows <= 0) return;
      if (written + rows > height) throw new RangeError(`The PNG is ${height} rows high; got ${written + rows}.`);
      if (rgba.length < rows * width * 4) throw new RangeError("The band has fewer pixels than its rows need.");
      const band = new Uint8Array(rows * (stride + 1));
      for (let row = 0; row < rows; row++) {
        // The row's raw bytes (RGB or RGBA).
        let from = row * width * 4;
        if (channels === 4) {
          current.set(rgba.subarray(from, from + stride));
        } else {
          for (let x = 0, to = 0; x < width; x++, from += 4, to += 3) {
            current[to] = rgba[from];
            current[to + 1] = rgba[from + 1];
            current[to + 2] = rgba[from + 2];
          }
        }
        const out = row * (stride + 1);
        band[out] = 4; // Paeth
        for (let i = 0; i < stride; i++) {
          const a = i >= channels ? current[i - channels] : 0;
          const b = previous[i];
          const c = i >= channels ? previous[i - channels] : 0;
          band[out + 1 + i] = (current[i] - paeth(a, b, c)) & 0xff;
        }
        [previous, current] = [current, previous];
      }
      written += rows;
      await input.write(band);
    },

    async finish() {
      if (finished) throw new Error("The PNG is already finished.");
      if (written !== height) throw new RangeError(`The PNG needs ${height} rows; got ${written}.`);
      finished = true;
      await input.close();
      await reading;
      const header = new Uint8Array(13);
      const view = new DataView(header.buffer);
      view.setUint32(0, width);
      view.setUint32(4, height);
      header[8] = 8; // bit depth
      header[9] = channels === 4 ? 6 : 2; // RGBA or RGB
      // compression 0, filter 0, interlace 0
      const parts: BlobPart[] = [SIGNATURE, chunk("IHDR", header)];
      if (options.dpi && options.dpi > 0) {
        const phys = new Uint8Array(9);
        const perMetre = Math.round(options.dpi / 0.0254);
        new DataView(phys.buffer).setUint32(0, perMetre);
        new DataView(phys.buffer).setUint32(4, perMetre);
        phys[8] = 1; // the unit is the metre
        parts.push(chunk("pHYs", phys));
      }
      for (const data of gather(compressed, IDAT_SIZE)) parts.push(chunk("IDAT", data));
      parts.push(chunk("IEND", new Uint8Array(0)));
      return new Blob(parts, { type: "image/png" });
    },
  };
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/** One PNG chunk: length, type, data and the CRC of type and data. */
function chunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** The compressed pieces joined into chunks of about `size` bytes (a stream gives many small ones). */
function gather(pieces: readonly Uint8Array[], size: number): Uint8Array[] {
  const out: Uint8Array[] = [];
  let group: Uint8Array[] = [];
  let length = 0;
  const flush = () => {
    if (length === 0) return;
    const joined = new Uint8Array(length);
    let at = 0;
    for (const piece of group) {
      joined.set(piece, at);
      at += piece.length;
    }
    out.push(joined);
    group = [];
    length = 0;
  };
  for (const piece of pieces) {
    group.push(piece);
    length += piece.length;
    if (length >= size) flush();
  }
  flush();
  return out;
}
