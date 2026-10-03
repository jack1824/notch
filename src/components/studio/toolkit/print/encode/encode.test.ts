import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { crc32 } from "@/lib/png";
import { createPngWriter } from "./png";
import { createTiffWriter, tiffSize } from "./tiff";

// The banded writers: the file must read back as the rows that went in, whatever the bands,
// with its resolution recorded. PNG is read back with Node's zlib (Paeth undone here), TIFF
// by its tags.

/** A test image: each pixel's color from its place, with some transparent pixels. */
function pixels(width: number, height: number): Uint8Array {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      data.set([(x * 37 + y * 11) & 0xff, (x * 5 + y * 71) & 0xff, (x ^ y) & 0xff, (x + y) % 7 === 0 ? 0 : 255], i);
    }
  }
  return data;
}

async function writeInBands(
  writer: ReturnType<typeof createPngWriter>,
  data: Uint8Array,
  width: number,
  height: number,
  band: number,
): Promise<Uint8Array> {
  for (let y = 0; y < height; y += band) {
    const rows = Math.min(band, height - y);
    await writer.write(data.subarray(y * width * 4, (y + rows) * width * 4), rows);
  }
  return new Uint8Array(await (await writer.finish()).arrayBuffer());
}

interface Chunk {
  type: string;
  data: Uint8Array;
}

function readChunks(file: Uint8Array): Chunk[] {
  expect([...file.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const chunks: Chunk[] = [];
  let at = 8;
  while (at < file.length) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...file.subarray(at + 4, at + 8));
    const data = file.subarray(at + 8, at + 8 + length);
    expect(view.getUint32(at + 8 + length)).toBe(crc32(file.subarray(at + 4, at + 8 + length)));
    chunks.push({ type, data });
    at += 12 + length;
  }
  return chunks;
}

/** Undoes the PNG filters, row by row. */
function unfilter(raw: Uint8Array, width: number, height: number, channels: number): Uint8Array {
  const stride = width * channels;
  const out = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const value = raw[y * (stride + 1) + 1 + i];
      const a = i >= channels ? out[y * stride + i - channels] : 0;
      const b = y > 0 ? out[(y - 1) * stride + i] : 0;
      const c = i >= channels && y > 0 ? out[(y - 1) * stride + i - channels] : 0;
      let predictor = 0;
      if (filter === 1) predictor = a;
      else if (filter === 2) predictor = b;
      else if (filter === 3) predictor = Math.floor((a + b) / 2);
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        predictor = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * stride + i] = (value + predictor) & 0xff;
    }
  }
  return out;
}

describe("createPngWriter", () => {
  it("writes RGB rows in bands that read back exactly, at the DPI given", async () => {
    const width = 37;
    const height = 23;
    const data = pixels(width, height);
    const file = await writeInBands(createPngWriter(width, height, { dpi: 300 }), data, width, height, 5);
    const chunks = readChunks(file);
    expect(chunks.map((chunk) => chunk.type)).toEqual(["IHDR", "pHYs", "IDAT", "IEND"]);
    const header = new DataView(chunks[0].data.buffer, chunks[0].data.byteOffset);
    expect([header.getUint32(0), header.getUint32(4), chunks[0].data[8], chunks[0].data[9]]).toEqual([width, height, 8, 2]);
    const phys = new DataView(chunks[1].data.buffer, chunks[1].data.byteOffset);
    expect(phys.getUint32(0)).toBe(11811); // 300 DPI in pixels per metre
    expect(chunks[1].data[8]).toBe(1);
    const idat = Buffer.concat(chunks.filter((chunk) => chunk.type === "IDAT").map((chunk) => chunk.data));
    const rgb = unfilter(inflateSync(idat), width, height, 3);
    for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
      expect([rgb[j], rgb[j + 1], rgb[j + 2]]).toEqual([data[i], data[i + 1], data[i + 2]]);
    }
  });

  it("keeps the alpha channel when asked", async () => {
    const width = 9;
    const height = 4;
    const data = pixels(width, height);
    const file = await writeInBands(createPngWriter(width, height, { alpha: true }), data, width, height, 3);
    const chunks = readChunks(file);
    expect(chunks.map((chunk) => chunk.type)).toEqual(["IHDR", "IDAT", "IEND"]);
    expect(chunks[0].data[9]).toBe(6);
    const rgba = unfilter(inflateSync(Buffer.from(chunks[1].data)), width, height, 4);
    expect([...rgba]).toEqual([...data]);
  });

  it("refuses rows past the height, and a file short of rows", async () => {
    const writer = createPngWriter(2, 2);
    await expect(writer.write(new Uint8Array(2 * 3 * 4), 3)).rejects.toThrow(/2 rows high/);
    await writer.write(new Uint8Array(2 * 4), 1);
    await expect(writer.finish()).rejects.toThrow(/needs 2 rows/);
    expect(() => createPngWriter(0, 2)).toThrow(RangeError);
  });
});

describe("createTiffWriter", () => {
  it("writes uncompressed RGB strips with the resolution, transparent pixels over white", async () => {
    const width = 11;
    const height = 70; // two strips of 64 rows
    const data = pixels(width, height);
    const writer = createTiffWriter(width, height, { dpi: 300 });
    for (let y = 0; y < height; y += 32) {
      const rows = Math.min(32, height - y);
      await writer.write(data.subarray(y * width * 4, (y + rows) * width * 4), rows);
    }
    const file = new Uint8Array(await (await writer.finish()).arrayBuffer());
    expect(file.length).toBe(tiffSize(width, height));
    const view = new DataView(file.buffer);
    expect(String.fromCharCode(file[0], file[1])).toBe("II");
    expect(view.getUint16(2, true)).toBe(42);
    const ifd = view.getUint32(4, true);
    const tags = new Map<number, { type: number; count: number; value: number }>();
    const entries = view.getUint16(ifd, true);
    for (let e = 0; e < entries; e++) {
      const at = ifd + 2 + e * 12;
      const type = view.getUint16(at + 2, true);
      const count = view.getUint32(at + 4, true);
      tags.set(view.getUint16(at, true), {
        type,
        count,
        value: type === 3 && count === 1 ? view.getUint16(at + 8, true) : view.getUint32(at + 8, true),
      });
    }
    expect(tags.get(256)?.value).toBe(width);
    expect(tags.get(257)?.value).toBe(height);
    expect(tags.get(262)?.value).toBe(2);
    const xres = tags.get(282)!.value;
    expect(view.getUint32(xres, true) / view.getUint32(xres + 4, true)).toBe(300);
    const offsets = tags.get(273)!;
    expect(offsets.count).toBe(2);
    const first = view.getUint32(offsets.value, true);
    // The first pixel is opaque; pixel (0, 0) has x + y = 0, transparent, so it is white.
    expect([...file.subarray(first, first + 3)]).toEqual([255, 255, 255]);
    expect([...file.subarray(first + 3, first + 6)]).toEqual([data[4], data[5], data[6]]);
    const second = view.getUint32(offsets.value + 4, true);
    const row64 = 64 * width * 4 + 4; // pixel (1, 64)
    expect([...file.subarray(second + 3, second + 6)]).toEqual([data[row64], data[row64 + 1], data[row64 + 2]]);
  });
});
