import type { RasterWriter, RasterWriterOptions } from "./raster";

// A baseline TIFF written band by band (docs/BRANCH_AI_PLAN.md §4.1, "PNG and TIFF at chosen
// DPI"): uncompressed 8-bit RGB in strips, little-endian, with its resolution in dots per
// inch, which RIP software for textile printers reads without fuss. Every offset is known
// before the first row (the strips are a fixed number of rows), so the header goes first and
// each band is appended as it comes; nothing is held but the file itself.
//
// TIFF here has no alpha: a transparent pixel is laid over white, the unprinted cloth, as
// printers read white in a print file (no ink).

/** Rows per strip: about 64 KB to 1 MB a strip for the widths the tools export. */
const ROWS_PER_STRIP = 64;
const HEADER_SIZE = 8;
const ENTRY_COUNT = 13;
const IFD_SIZE = 2 + ENTRY_COUNT * 12 + 4;

/** The bytes a TIFF of this size takes, to warn before making one that will not keep (MAX_EXPORT_BYTES). */
export function tiffSize(width: number, height: number): number {
  const strips = Math.ceil(height / ROWS_PER_STRIP);
  return HEADER_SIZE + IFD_SIZE + 6 + 16 + strips * 8 + width * height * 3;
}

export function createTiffWriter(width: number, height: number, options: RasterWriterOptions = {}): RasterWriter {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError(`A TIFF needs a whole number of pixels each way, not ${width} x ${height}.`);
  }
  const strips = Math.ceil(height / ROWS_PER_STRIP);
  const stripBytes = ROWS_PER_STRIP * width * 3;
  const bitsAt = HEADER_SIZE + IFD_SIZE;
  const xResAt = bitsAt + 6;
  const yResAt = xResAt + 8;
  const offsetsAt = yResAt + 8;
  const countsAt = offsetsAt + strips * 4;
  const dataAt = countsAt + strips * 4;

  const head = new Uint8Array(dataAt);
  const view = new DataView(head.buffer);
  head.set([0x49, 0x49]); // "II", little-endian
  view.setUint16(2, 42, true);
  view.setUint32(4, HEADER_SIZE, true);
  view.setUint16(HEADER_SIZE, ENTRY_COUNT, true);
  let entry = HEADER_SIZE + 2;
  const tag = (id: number, type: number, count: number, value: number) => {
    view.setUint16(entry, id, true);
    view.setUint16(entry + 2, type, true);
    view.setUint32(entry + 4, count, true);
    // A single SHORT sits in the first two bytes of the value field.
    if (type === SHORT && count === 1) view.setUint16(entry + 8, value, true);
    else view.setUint32(entry + 8, value, true);
    entry += 12;
  };
  // Tags in ascending order, as TIFF requires.
  tag(256, LONG, 1, width); // ImageWidth
  tag(257, LONG, 1, height); // ImageLength
  tag(258, SHORT, 3, bitsAt); // BitsPerSample 8, 8, 8
  tag(259, SHORT, 1, 1); // Compression: none
  tag(262, SHORT, 1, 2); // PhotometricInterpretation: RGB
  tag(273, LONG, strips, strips === 1 ? dataAt : offsetsAt); // StripOffsets
  tag(277, SHORT, 1, 3); // SamplesPerPixel
  tag(278, LONG, 1, ROWS_PER_STRIP); // RowsPerStrip
  tag(279, LONG, strips, strips === 1 ? width * height * 3 : countsAt); // StripByteCounts
  tag(282, RATIONAL, 1, xResAt); // XResolution
  tag(283, RATIONAL, 1, yResAt); // YResolution
  tag(284, SHORT, 1, 1); // PlanarConfiguration: chunky
  tag(296, SHORT, 1, 2); // ResolutionUnit: inch
  view.setUint32(entry, 0, true); // no next IFD
  for (let i = 0; i < 3; i++) view.setUint16(bitsAt + i * 2, 8, true);
  const dpi = options.dpi && options.dpi > 0 ? options.dpi : 72;
  for (const at of [xResAt, yResAt]) {
    view.setUint32(at, Math.round(dpi * 100), true);
    view.setUint32(at + 4, 100, true);
  }
  for (let strip = 0; strip < strips; strip++) {
    const rows = Math.min(ROWS_PER_STRIP, height - strip * ROWS_PER_STRIP);
    view.setUint32(offsetsAt + strip * 4, dataAt + strip * stripBytes, true);
    view.setUint32(countsAt + strip * 4, rows * width * 3, true);
  }

  const parts: BlobPart[] = [head];
  let written = 0;
  let finished = false;

  return {
    async write(rgba, rows) {
      if (finished) throw new Error("The TIFF is already finished.");
      if (rows <= 0) return;
      if (written + rows > height) throw new RangeError(`The TIFF is ${height} rows high; got ${written + rows}.`);
      if (rgba.length < rows * width * 4) throw new RangeError("The band has fewer pixels than its rows need.");
      const band = new Uint8Array(rows * width * 3);
      for (let from = 0, to = 0; to < band.length; from += 4, to += 3) {
        const alpha = rgba[from + 3];
        if (alpha === 255) {
          band[to] = rgba[from];
          band[to + 1] = rgba[from + 1];
          band[to + 2] = rgba[from + 2];
        } else {
          // Over white, the unprinted cloth.
          const a = alpha / 255;
          band[to] = Math.round(rgba[from] * a + 255 * (1 - a));
          band[to + 1] = Math.round(rgba[from + 1] * a + 255 * (1 - a));
          band[to + 2] = Math.round(rgba[from + 2] * a + 255 * (1 - a));
        }
      }
      parts.push(band);
      written += rows;
    },

    async finish() {
      if (finished) throw new Error("The TIFF is already finished.");
      if (written !== height) throw new RangeError(`The TIFF needs ${height} rows; got ${written}.`);
      finished = true;
      return new Blob(parts, { type: "image/tiff" });
    },
  };
}

const SHORT = 3;
const LONG = 4;
const RATIONAL = 5;
