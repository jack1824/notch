import { describe, expect, it } from "vitest";
import {
  formatCm,
  gradeGirths,
  isGirth,
  isPlaceholderText,
  isRemovableSize,
  letterAt,
  newMeasurement,
  nextExtraSize,
  nextFreeLetter,
  nudge,
  parseDecimal,
  sanitizeDecimal,
  startTechPack,
  techPackInput,
  withoutSize,
  withSize,
} from "./model";
import type { TechPack } from "@/lib/types";

// The mockup's pack (TechPack.dc.html:63-79), kept here so the test does not reach into mock data.
const monsoonLook3: TechPack = {
  id: "t1",
  project_id: "p1",
  look_name: "Look 3, the rain dress",
  sizes: ["XS", "S", "M", "L"],
  sample_size: "M",
  measurements: [
    { code: "A", name: "Bust, 2.5 below armhole", values: { XS: 83, S: 88, M: 93, L: 98 }, tolerance: 1 },
    { code: "B", name: "Waist", values: { XS: 67, S: 72, M: 77, L: 82 }, tolerance: 1 },
    { code: "C", name: "CB length, neck to hem", values: { XS: 103, S: 104, M: 105, L: 106 }, tolerance: 1.5 },
    { code: "D", name: "Sleeve length", values: { XS: 23.5, S: 24, M: 25, L: 25.5 }, tolerance: 0.5 },
    { code: "E", name: "Hem sweep", values: { XS: 210, S: 215, M: 220, L: 225 }, tolerance: 2 },
  ],
  bom: [],
  flats: { front: null, back: null, callouts: [] },
  updated_at: "2026-09-28T22:10:00+05:30",
};

describe("letters", () => {
  it("counts like spreadsheet columns", () => {
    expect([0, 1, 25, 26, 27].map(letterAt)).toEqual(["A", "B", "Z", "AA", "AB"]);
  });

  it("finds the first free letter", () => {
    expect(nextFreeLetter(["A", "B", "C"])).toBe("D");
    expect(nextFreeLetter(["B", "C"])).toBe("A");
    expect(nextFreeLetter([])).toBe("A");
  });

  it("gives a new point of measure the next free code", () => {
    expect(newMeasurement(monsoonLook3.measurements)).toEqual({ code: "F", name: "", values: {}, tolerance: 1 });
  });
});

describe("startTechPack", () => {
  it("starts a blank pack with the garment's points of measure", () => {
    const pack = startTechPack("p1", "trouser", "2026-09-30T10:00:00Z");
    expect(pack.look_name).toBe("Look 1");
    expect(pack.sizes).toEqual(["XS", "S", "M", "L"]);
    expect(pack.sample_size).toBe("M");
    expect(pack.measurements.map((m) => `${m.code} ${m.name}`)).toEqual([
      "A Waist",
      "B Hip",
      "C Inseam",
      "D Outseam",
      "E Leg opening",
    ]);
    expect(pack.measurements.every((m) => Object.keys(m.values).length === 0 && m.tolerance === 1)).toBe(true);
    expect(pack.bom).toEqual([{ item: "", details: "", qty: "" }]);
    expect(pack.flats.callouts).toEqual([]);
  });

  it("letters the front measure lines with the points of measure they show", () => {
    // The trouser's hip, outseam and leg opening lines: points 1, 3 and 4.
    const lines = [
      { point: 1, x: 0.8, y: 0.214 },
      { point: 3, x: 0.16, y: 0.5 },
      { point: 4, x: 0.33, y: 0.971 },
    ];
    const pack = startTechPack("p1", "trouser", "2026-09-30T10:00:00Z", lines);
    expect(pack.flats.callouts).toEqual([
      { flat: "front", x: 0.8, y: 0.214, label: "B" },
      { flat: "front", x: 0.16, y: 0.5, label: "D" },
      { flat: "front", x: 0.33, y: 0.971, label: "E" },
    ]);
    const codes = pack.measurements.map((m) => m.code);
    expect(pack.flats.callouts.every((callout) => codes.includes(callout.label))).toBe(true);
  });

  it("skips a measure line with no starter point", () => {
    const pack = startTechPack("p1", "dress", "2026-09-30T10:00:00Z", [{ point: 9, x: 0.5, y: 0.5 }]);
    expect(pack.flats.callouts).toEqual([]);
  });
});

describe("grading", () => {
  it("knows girth rows by their name", () => {
    expect(isGirth("Bust, 2.5 below armhole")).toBe(true);
    expect(isGirth("hem sweep")).toBe(true);
    expect(isGirth("Hips")).toBe(true);
    expect(isGirth("CB length, neck to hem")).toBe(false);
    expect(isGirth("Hem")).toBe(false);
  });

  it("rebuilds the mockup's girth values from size M at +5", () => {
    const cleared = monsoonLook3.measurements.map((m) => ({ ...m, values: { M: m.values.M } }));
    const { measurements, graded } = gradeGirths(cleared, monsoonLook3.sizes, "M", 5);
    expect(graded).toBe(3);
    expect(measurements[0].values).toEqual({ XS: 83, S: 88, M: 93, L: 98 });
    expect(measurements[1].values).toEqual({ XS: 67, S: 72, M: 77, L: 82 });
    expect(measurements[4].values).toEqual({ XS: 210, S: 215, M: 220, L: 225 });
    // Lengths are left alone.
    expect(measurements[2].values).toEqual({ M: 105 });
  });

  it("skips rows without a sample value and rounds to 0.1", () => {
    const { measurements, graded } = gradeGirths(
      [
        { code: "A", name: "Chest", values: { S: 90 }, tolerance: 1 },
        { code: "B", name: "Waist", values: {}, tolerance: 1 },
      ],
      ["S", "M", "L"],
      "S",
      2.25,
    );
    expect(graded).toBe(1);
    expect(measurements[0].values).toEqual({ S: 90, M: 92.3, L: 94.5 });
    expect(measurements[1].values).toEqual({});
  });

  it("leaves a size empty when the step takes it below 0 or past the store's limit", () => {
    const { measurements } = gradeGirths(
      [{ code: "A", name: "Waist", values: { XS: 1, S: 4, M: 990 }, tolerance: 1 }],
      ["XS", "S", "M", "L", "XL"],
      "S",
      8,
    );
    expect(measurements[0].values).toEqual({ S: 4, M: 12, L: 20, XL: 28 });
    const big = gradeGirths([{ code: "A", name: "Hip", values: { M: 995 }, tolerance: 1 }], ["S", "M", "L"], "M", 10);
    expect(big.measurements[0].values).toEqual({ S: 985, M: 995 });
  });
});

describe("techPackInput", () => {
  it("sends the pack as the student edits it, without its ids and date", () => {
    expect(techPackInput(monsoonLook3)).toEqual({
      look_name: monsoonLook3.look_name,
      sizes: monsoonLook3.sizes,
      sample_size: "M",
      measurements: monsoonLook3.measurements,
      bom: monsoonLook3.bom,
      flats: monsoonLook3.flats,
    });
  });
});

describe("sizes", () => {
  it("offers XL, then XXL, then nothing", () => {
    expect(nextExtraSize(["XS", "S", "M", "L"])).toBe("XL");
    expect(nextExtraSize(["XS", "S", "M", "L", "XL"])).toBe("XXL");
    expect(nextExtraSize(["XS", "S", "M", "L", "XL", "XXL"])).toBeNull();
  });

  it("keeps XL before XXL when XL comes back", () => {
    expect(withSize(["XS", "S", "M", "L", "XXL"], "XL")).toEqual(["XS", "S", "M", "L", "XL", "XXL"]);
    expect(withSize(["XS", "S", "M", "L"], "XL")).toEqual(["XS", "S", "M", "L", "XL"]);
  });

  it("removes only added sizes, never the sample size", () => {
    expect(isRemovableSize("XL", "M")).toBe(true);
    expect(isRemovableSize("XL", "XL")).toBe(false);
    expect(isRemovableSize("S", "M")).toBe(false);
  });

  it("drops a removed size's values", () => {
    const pack = withoutSize({ ...monsoonLook3, sizes: [...monsoonLook3.sizes, "XL"] }, "XS");
    expect(pack.sizes).toEqual(["S", "M", "L", "XL"]);
    expect(pack.measurements[0].values).toEqual({ S: 88, M: 93, L: 98 });
  });
});

describe("cells", () => {
  it("shows empty cells as empty, never 0", () => {
    expect(formatCm(undefined)).toBe("");
    expect(formatCm(0.1 + 0.2)).toBe("0.3");
    expect(formatCm(23.5)).toBe("23.5");
  });

  it("keeps digits and one point, reading a comma as the point", () => {
    expect(sanitizeDecimal("23,5")).toBe("23.5");
    expect(sanitizeDecimal("2a3.4.5 cm")).toBe("23.45");
    expect(sanitizeDecimal("")).toBe("");
  });

  it("parses what a student types", () => {
    expect(parseDecimal("")).toBeUndefined();
    expect(parseDecimal("23.")).toBe(23);
    expect(parseDecimal(".5")).toBe(0.5);
    expect(parseDecimal(".")).toBeNull();
    expect(parseDecimal("1e3")).toBeNull();
  });

  it("keeps nudged callouts inside the flat", () => {
    const callout = { flat: "front" as const, x: 0.995, y: 0.5, label: "A" };
    expect(nudge(callout, 0.01, -0.01)).toEqual({ ...callout, x: 1, y: 0.49 });
  });

  it("treats a bracketed value as a placeholder", () => {
    expect(isPlaceholderText("[qty]")).toBe(true);
    expect(isPlaceholderText("2.8 m")).toBe(false);
  });
});
