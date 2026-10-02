import { describe, expect, it } from "vitest";
import { colorAt, compressColors, expandRuns, isHex, normalizeHex, normalizeRuns, runsLength } from "./colors";
import { MOCKUP_WARP } from "./presets";
import { INDIGO, KORA, MADDER } from "./types";

describe("hex helpers", () => {
  it("accepts only #RRGGBB and uppercases", () => {
    expect(isHex("#8e3328")).toBe(true);
    expect(isHex("8E3328")).toBe(false);
    expect(isHex("#fff")).toBe(false);
    expect(isHex(null)).toBe(false);
    expect(normalizeHex("#8e3328")).toBe("#8E3328");
    expect(() => normalizeHex("madder")).toThrow(RangeError);
  });
});

describe("normalizeRuns", () => {
  it("merges neighbours, drops empty runs, rounds counts and uppercases", () => {
    expect(
      normalizeRuns([
        { hex: "#2e3a87", count: 3 },
        { hex: "#2E3A87", count: 2.6 },
        { hex: "#8E3328", count: 0 },
        { hex: "#8E3328", count: -2 },
        { hex: "#8e3328", count: 2 },
        { hex: "#E6DCC8", count: Number.NaN },
      ]),
    ).toEqual([
      { hex: INDIGO, count: 6 },
      { hex: MADDER, count: 2 },
    ]);
  });

  it("keeps the order, so a stripe stays aligned, and does not merge last into first", () => {
    const runs = [
      { hex: INDIGO, count: 2 },
      { hex: MADDER, count: 1 },
      { hex: INDIGO, count: 1 },
    ];
    expect(normalizeRuns(runs)).toEqual(runs);
  });

  it("throws on a malformed color", () => {
    expect(() => normalizeRuns([{ hex: "indigo", count: 1 }])).toThrow(RangeError);
  });

  it("returns nothing for nothing", () => {
    expect(normalizeRuns([])).toEqual([]);
  });
});

describe("colorAt and expandRuns", () => {
  it("reproduces the mockup's stripe: madder where i % 8 is 6 or 7 (WeaveStudio.dc.html:114)", () => {
    for (let i = 0; i < 400; i++) {
      const mockup = i % 8 === 6 || i % 8 === 7 ? MADDER : INDIGO;
      expect(colorAt(MOCKUP_WARP, i, KORA)).toBe(mockup);
    }
    expect(runsLength(MOCKUP_WARP)).toBe(8);
  });

  it("cycles for negative indexes and falls back when empty", () => {
    expect(colorAt(MOCKUP_WARP, -1, KORA)).toBe(MADDER);
    expect(colorAt(MOCKUP_WARP, -3, KORA)).toBe(INDIGO);
    expect(colorAt([], 5, KORA)).toBe(KORA);
    expect(colorAt([{ hex: INDIGO, count: 0 }], 0, KORA)).toBe(KORA);
  });

  it("expands to one color per thread", () => {
    expect(expandRuns(MOCKUP_WARP, 10, KORA)).toEqual([
      INDIGO, INDIGO, INDIGO, INDIGO, INDIGO, INDIGO, MADDER, MADDER, INDIGO, INDIGO,
    ]);
    expect(expandRuns([], 2, KORA)).toEqual([KORA, KORA]);
    expect(expandRuns(MOCKUP_WARP, 0, KORA)).toEqual([]);
  });
});

describe("compressColors", () => {
  it("finds the shortest repeat of the mockup's stripe", () => {
    expect(compressColors(expandRuns(MOCKUP_WARP, 24, KORA))).toEqual(MOCKUP_WARP);
  });

  it("finds the repeat when the last one is cut short", () => {
    const colors = expandRuns(MOCKUP_WARP, 25, KORA);
    const runs = compressColors(colors);
    expect(runs).toEqual(MOCKUP_WARP);
    expect(expandRuns(runs, 25, KORA)).toEqual(colors);
  });

  it("gives one run for one color and nothing for nothing", () => {
    expect(compressColors(["#2e3a87", "#2E3A87", "#2E3A87"])).toEqual([{ hex: INDIGO, count: 1 }]);
    expect(compressColors([])).toEqual([]);
    expect(compressColors([MADDER])).toEqual([{ hex: MADDER, count: 1 }]);
  });

  it("keeps a sequence with no repeat whole and round-trips it", () => {
    const colors = [INDIGO, MADDER, MADDER, KORA, KORA];
    const runs = compressColors(colors);
    expect(runs).toEqual([
      { hex: INDIGO, count: 1 },
      { hex: MADDER, count: 2 },
      { hex: KORA, count: 2 },
    ]);
    expect(expandRuns(runs, colors.length, KORA)).toEqual(colors);
  });

  it("sees a repeat that has only begun again at the end", () => {
    // Indigo, madder, madder, kora, then indigo again: a 4-thread repeat, cut short.
    const colors = [INDIGO, MADDER, MADDER, KORA, INDIGO];
    const runs = compressColors(colors);
    expect(runs).toEqual([
      { hex: INDIGO, count: 1 },
      { hex: MADDER, count: 2 },
      { hex: KORA, count: 1 },
    ]);
    expect(expandRuns(runs, colors.length, KORA)).toEqual(colors);
  });

  it("round-trips any sequence", () => {
    const palette = [INDIGO, MADDER, KORA];
    let seed = 7;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let trial = 0; trial < 200; trial++) {
      const n = 1 + Math.floor(random() * 60);
      const colors = Array.from({ length: n }, () => palette[Math.floor(random() * 3)]);
      expect(expandRuns(compressColors(colors), n, KORA)).toEqual(colors);
    }
  });
});
