import { describe, expect, it } from "vitest";
import { formatBits, MAX_QR_BYTES, qrMatrix, qrPath, reedSolomon } from "./qr";

// The reference matrix below was made by python-qrcode 8.2 (byte mode, level M, mask 3, no
// border), as 841 bits in hex, rows first.
const REFERENCE_TEXT = "http://localhost:3000/aditirao?ref=qr";
const REFERENCE_HEX =
  "fef2bbfc1636106e812abb7593a5dba2fdaec1051907faaaafe011d900b74f7a5d2283bc5b9c92ccdb9e67976714861a4efd0d6ca8d5ecadb452860025900d2a29a9e24b5812b2fe46edc7fe005b4c7ffbb26b505f2313ba52cfa5d7ba2e6ea5875304f932afea72890";

const bitsOf = (hex: string, length: number) =>
  [...hex]
    .map((digit) => parseInt(digit, 16).toString(2).padStart(4, "0"))
    .join("")
    .slice(0, length);

const flat = (modules: boolean[][]) => modules.flat().map((dark) => (dark ? "1" : "0")).join("");

describe("reedSolomon", () => {
  it("gives the error correction codewords of the standard's HELLO WORLD example (1-M)", () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(reedSolomon(data, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });
});

describe("formatBits", () => {
  it("masks level M's BCH code as the standard's table does", () => {
    expect(formatBits(0).toString(2).padStart(15, "0")).toBe("101010000010010");
    expect(formatBits(3).toString(2).padStart(15, "0")).toBe("101101101001011");
  });
});

describe("qrMatrix", () => {
  it("matches a reference encoder module for module", () => {
    const matrix = qrMatrix(REFERENCE_TEXT, 3);
    expect(matrix.size).toBe(29);
    expect(flat(matrix.modules)).toBe(bitsOf(REFERENCE_HEX, 29 * 29));
  });

  it("picks the smallest version that holds the text", () => {
    expect(qrMatrix("https://notch.app/a").size).toBe(25);
    expect(qrMatrix(REFERENCE_TEXT).size).toBe(29);
    expect(qrMatrix("x".repeat(MAX_QR_BYTES)).size).toBe(57);
  });

  it("chooses a mask on its own and keeps the finders and timing in place", () => {
    const { size, modules } = qrMatrix(REFERENCE_TEXT);
    for (const [x, y] of [
      [0, 0],
      [size - 7, 0],
      [0, size - 7],
    ]) {
      expect(modules[y][x]).toBe(true);
      expect(modules[y + 1][x + 1]).toBe(false);
      expect(modules[y + 3][x + 3]).toBe(true);
    }
    expect(modules[6].slice(8, size - 8).map((dark, i) => dark === (i % 2 === 0)).every(Boolean)).toBe(true);
    expect(modules[size - 8][8]).toBe(true);
  });

  it("refuses text too long for version 10", () => {
    expect(() => qrMatrix("x".repeat(MAX_QR_BYTES + 1))).toThrow(RangeError);
  });
});

describe("qrPath", () => {
  it("draws each run of dark modules as one rectangle, inside the quiet zone", () => {
    const path = qrPath({ size: 3, modules: [[true, true, false], [false, false, false], [false, false, true]] }, 4);
    expect(path).toBe("M4 4h2v1h-2zM6 6h1v1h-1z");
  });
});
