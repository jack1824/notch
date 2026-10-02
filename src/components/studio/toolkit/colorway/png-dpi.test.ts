import { describe, expect, it } from "vitest";
import { crc32, pixelsPerMetre, pngChunks, pngWithDpi } from "./png-dpi";

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

function chunk(type: string, data: number[]): number[] {
  const body = new Uint8Array([...type].map((c) => c.charCodeAt(0)).concat(data));
  const crc = crc32(body);
  const length = data.length;
  return [
    (length >>> 24) & 255,
    (length >>> 16) & 255,
    (length >>> 8) & 255,
    length & 255,
    ...body,
    (crc >>> 24) & 255,
    (crc >>> 16) & 255,
    (crc >>> 8) & 255,
    crc & 255,
  ];
}

/** A PNG's bytes as canvas.toBlob writes them: IHDR, IDAT and IEND, no pHYs. */
function png(extra: number[][] = []): Uint8Array {
  const ihdr = [0, 0, 0x13, 0x61, 0, 0, 0x0d, 0xb4, 8, 6, 0, 0, 0]; // 4961 x 3508, RGBA
  return new Uint8Array([...SIGNATURE, ...chunk("IHDR", ihdr), ...extra.flat(), ...chunk("IDAT", [1, 2, 3, 4]), ...chunk("IEND", [])]);
}

function u32(data: Uint8Array, at: number): number {
  return new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(at);
}

describe("png-dpi", () => {
  it("computes the CRC PNG chunks carry", () => {
    expect(crc32(new TextEncoder().encode("IEND"))).toBe(0xae426082);
  });

  it("writes 300 DPI as 11811 pixels per metre, right after IHDR", () => {
    const out = pngWithDpi(png(), 300);
    const chunks = pngChunks(out)!;
    expect(chunks.map((part) => part.type)).toEqual(["IHDR", "pHYs", "IDAT", "IEND"]);
    const phys = chunks[1];
    expect(pixelsPerMetre(300)).toBe(11811);
    expect(u32(phys.data, 0)).toBe(11811);
    expect(u32(phys.data, 4)).toBe(11811);
    expect(phys.data[8]).toBe(1);
    // The chunk's CRC covers its type and data.
    expect(u32(out, phys.end - 4)).toBe(crc32(out.subarray(phys.start + 4, phys.end - 4)));
  });

  it("keeps every other chunk byte for byte", () => {
    const source = png();
    const out = pngWithDpi(source, 300);
    expect(out.length).toBe(source.length + 21);
    const before = pngChunks(source)!;
    const after = pngChunks(out)!.filter((part) => part.type !== "pHYs");
    expect(after.map((part) => Array.from(out.subarray(part.start, part.end)))).toEqual(
      before.map((part) => Array.from(source.subarray(part.start, part.end))),
    );
  });

  it("replaces a resolution the file had", () => {
    const old = chunk("pHYs", [0, 0, 0x0b, 0x13, 0, 0, 0x0b, 0x13, 1]); // 72 DPI
    const out = pngWithDpi(png([old]), 300);
    const chunks = pngChunks(out)!;
    expect(chunks.filter((part) => part.type === "pHYs")).toHaveLength(1);
    expect(u32(chunks[1].data, 0)).toBe(11811);
  });

  it("leaves bytes that are not a PNG alone", () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
    expect(pngWithDpi(jpeg, 300)).toBe(jpeg);
    expect(pngWithDpi(png(), 0)).toEqual(png());
  });
});
