import { describe, expect, it } from "vitest";
import { smoothDepth, smoothingFor } from "./smooth";

/** A 9 x 9 map: a near square (255) in the middle of a far wall (0). */
function square(): Uint8Array {
  const map = new Uint8Array(81);
  for (let y = 3; y <= 5; y++) for (let x = 3; x <= 5; x++) map[y * 9 + x] = 255;
  return map;
}

describe("smoothDepth", () => {
  it("grows the near parts", () => {
    const grown = smoothDepth(square(), 9, 9, { grow: 1, blur: 0 });
    expect(grown[2 * 9 + 2]).toBe(255);
    expect(grown[1 * 9 + 1]).toBe(0);
  });

  it("blurs the step into a slope", () => {
    const blurred = smoothDepth(square(), 9, 9, { grow: 0, blur: 1 });
    const middle = blurred[4 * 9 + 4];
    const edge = blurred[4 * 9 + 2];
    expect(middle).toBeGreaterThan(edge);
    expect(edge).toBeGreaterThan(0);
    expect(blurred[0]).toBe(0);
  });

  it("keeps a flat map flat and leaves the input alone", () => {
    const flat = new Uint8Array(20).fill(120);
    const smoothed = smoothDepth(flat, 5, 4, { grow: 2, blur: 2 });
    expect(Array.from(smoothed)).toEqual(Array.from(flat));
    expect(smoothed).not.toBe(flat);
    const input = square();
    smoothDepth(input, 9, 9, { grow: 1, blur: 1 });
    expect(Array.from(input)).toEqual(Array.from(square()));
  });

  it("refuses data of the wrong size", () => {
    expect(() => smoothDepth(new Uint8Array(10), 3, 3, { grow: 1, blur: 1 })).toThrow();
  });
});

describe("smoothingFor", () => {
  it("follows the map's size", () => {
    expect(smoothingFor(768, 576)).toEqual({ grow: 3, blur: 4 });
    expect(smoothingFor(100, 60)).toEqual({ grow: 1, blur: 1 });
  });
});
