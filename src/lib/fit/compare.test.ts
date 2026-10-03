import { describe, expect, it } from "vitest";
import { monsoonLook3 } from "../mock/tech-pack";
import type { Measurement } from "../types";
import {
  checkFit,
  checkPoint,
  compareFittings,
  comparisonLine,
  fitSummaryLine,
  formatCm,
  formatDelta,
  MOVEMENT_LABELS,
  pointAdvice,
  summarizeChecks,
  techPackForLook,
  toleranceOf,
  typedCm,
} from "./compare";
import type { FitSpec, MeasuredFit } from "./types";

// Look 4's chore coat (FitLog.dc.html:44). The mockup has no measurements, so this spec and
// the measured values are made up to follow its story: fit 1's shoulder drops past the
// shoulder point and its pocket sits too low (:74-76); fit 2 takes the shoulder in by 2 cm each
// side and raises the pocket 4 cm (:93); fit 3 settles both (:95).
const CHORE_COAT: FitSpec = {
  sample_size: "M",
  measurements: [
    { code: "A", name: "Chest", values: { S: 111, M: 116, L: 121 }, tolerance: 1 },
    { code: "B", name: "Shoulder", values: { S: 45, M: 46, L: 47 }, tolerance: 0.5 },
    { code: "C", name: "Pocket from HPS", values: { M: 48 }, tolerance: 1 },
    { code: "D", name: "CB length", values: { M: 78 }, tolerance: 1 },
    { code: "E", name: "Sleeve length", values: { S: 61, L: 63 }, tolerance: 0.5 },
  ],
};

const FIT1: MeasuredFit = { fit_no: 1, measured: { A: 116.5, B: 52, C: 52, E: 62 } };
const FIT2: MeasuredFit = { fit_no: 2, measured: { A: 117.5, B: 48, C: 48, D: 78.4 } };
const FIT3: MeasuredFit = { fit_no: 3, measured: { A: 116, B: 46.2, C: 48.5, D: 77, Z: 10 } };

describe("checkFit", () => {
  it("checks every point of the tech pack at the sample size", () => {
    const checks = checkFit(CHORE_COAT, FIT1.measured);
    expect(checks.map((check) => [check.code, check.status, check.delta])).toEqual([
      ["A", "in", 0.5],
      ["B", "over", 6],
      ["C", "over", 4],
      ["D", "not_measured", null],
      ["E", "no_spec", null],
    ]);
    expect(summarizeChecks(checks)).toEqual({
      points: 5,
      measured: 3,
      inTolerance: 1,
      outOfTolerance: 2,
      notMeasured: 1,
      noSpec: 1,
    });
    expect(fitSummaryLine(summarizeChecks(checks))).toBe("1 of 5 points in tolerance, 1 not measured, 1 with no spec");
  });

  it("ignores measured codes the tech pack does not have", () => {
    expect(checkFit(CHORE_COAT, FIT3.measured).map((check) => check.code)).toEqual(["A", "B", "C", "D", "E"]);
  });

  it("checks Monsoon's look 3 against its own tech pack, at the tolerance edges", () => {
    const checks = checkFit(monsoonLook3, { A: 93.8, B: 78.5, C: 105, D: 25.5, E: 216 });
    expect(checks.map((check) => check.status)).toEqual(["in", "over", "in", "in", "under"]);
    expect(checks[4].delta).toBe(-4);
    expect(fitSummaryLine(summarizeChecks(checks))).toBe("3 of 5 points in tolerance");
  });

  it("is empty for a tech pack with no points", () => {
    const checks = checkFit({ sample_size: "M", measurements: [] }, { A: 1 });
    expect(checks).toEqual([]);
    expect(fitSummaryLine(summarizeChecks(checks))).toBe("No points of measure in the tech pack yet");
  });
});

describe("checkPoint", () => {
  const sleeve: Measurement = { code: "D", name: "Sleeve length", values: { M: 25 }, tolerance: 0.5 };

  it("counts the tolerance edge as in, and a hundredth past it as out", () => {
    expect(checkPoint(sleeve, "M", 25.5).status).toBe("in");
    expect(checkPoint(sleeve, "M", 24.5).status).toBe("in");
    expect(checkPoint(sleeve, "M", 25.51).status).toBe("over");
    expect(checkPoint(sleeve, "M", 24.49).status).toBe("under");
  });

  it("drops float noise", () => {
    const tiny: Measurement = { code: "X", name: "Tiny", values: { M: 0.3 }, tolerance: 0 };
    expect(checkPoint(tiny, "M", 0.1 + 0.2)).toMatchObject({ delta: 0, status: "in" });
  });

  it("treats a missing or negative tolerance as 0", () => {
    expect(toleranceOf({ tolerance: -1 })).toBe(0);
    expect(toleranceOf({ tolerance: Number.NaN })).toBe(0);
    expect(checkPoint({ ...sleeve, tolerance: -1 }, "M", 25.1).status).toBe("over");
    expect(checkPoint({ ...sleeve, tolerance: -1 }, "M", 25).status).toBe("in");
  });

  it("handles a size the pack does not have, and values that are not numbers", () => {
    expect(checkPoint(sleeve, "XL", 25).status).toBe("no_spec");
    expect(checkPoint(sleeve, "M", Number.NaN).status).toBe("not_measured");
    expect(checkPoint(sleeve, "M", undefined).status).toBe("not_measured");
    expect(checkPoint(sleeve, "M", null).status).toBe("not_measured");
  });

  it("handles a zero spec and huge values", () => {
    const zero: Measurement = { code: "Z", name: "Ease", values: { M: 0 }, tolerance: 0.5 };
    expect(checkPoint(zero, "M", 0)).toMatchObject({ spec: 0, delta: 0, status: "in" });
    expect(checkPoint(sleeve, "M", 1e6)).toMatchObject({ delta: 999975, status: "over" });
  });
});

describe("compareFittings", () => {
  it("compares fit 1 with fit 3, the mockup's default pair (FitLog.dc.html:89)", () => {
    const comparison = compareFittings(CHORE_COAT, FIT1, FIT3);
    expect(comparison.before_fit_no).toBe(1);
    expect(comparison.after_fit_no).toBe(3);
    expect(comparison.points.map((point) => [point.code, point.movement, point.trend])).toEqual([
      ["A", "stayed_in", "closer"],
      ["B", "moved_in", "closer"],
      ["C", "moved_in", "closer"],
      ["D", "not_measured", null],
      ["E", "no_spec", null],
    ]);
    expect(comparison.summary).toMatchObject({ movedIn: 2, movedOut: 0, stayedIn: 1, stayedOut: 0, notMeasured: 1, noSpec: 1 });
    expect(fitSummaryLine(comparison.summary.after)).toBe("4 of 5 points in tolerance, 1 with no spec");
    expect(comparisonLine(comparison)).toBe("2 points moved into tolerance");
  });

  it("compares fit 1 with fit 2: one point in, one out, one closer but still out", () => {
    const comparison = compareFittings(CHORE_COAT, FIT1, FIT2);
    const [chest, shoulder, pocket, length] = comparison.points;
    expect(chest).toMatchObject({ movement: "moved_out", trend: "further", change: 1 });
    // "Shoulder reduced by 2 cm each side" (:93): 4 cm across.
    expect(shoulder).toMatchObject({ movement: "stayed_out", trend: "closer", change: -4 });
    // "Pocket raised 4 cm" (:93).
    expect(pocket).toMatchObject({ movement: "moved_in", change: -4 });
    expect(length).toMatchObject({ movement: "not_measured", trend: null, change: null });
    expect(comparisonLine(comparison)).toBe("1 point moved into tolerance, 1 moved out");
  });

  it("always reads forward in time", () => {
    expect(compareFittings(CHORE_COAT, FIT3, FIT1)).toEqual(compareFittings(CHORE_COAT, FIT1, FIT3));
  });

  it("says when nothing moved", () => {
    const comparison = compareFittings(CHORE_COAT, FIT2, FIT2);
    expect(comparison.points.every((point) => point.movement !== "moved_in" && point.movement !== "moved_out")).toBe(true);
    expect(comparison.points[1].trend).toBe("same");
    expect(comparisonLine(comparison)).toBe("No point moved in or out of tolerance");
    expect(comparisonLine(compareFittings(CHORE_COAT, { fit_no: 1, measured: { A: 116 } }, { fit_no: 2, measured: { A: 120 } }))).toBe(
      "1 point moved out of tolerance",
    );
  });

  it("says a point has no spec, not that it was not measured, when both fittings measured it", () => {
    // The sleeve has values for S and L only; the sample size is M.
    const comparison = compareFittings(CHORE_COAT, { fit_no: 1, measured: { E: 62 } }, { fit_no: 2, measured: { E: 61.2 } });
    const sleeve = comparison.points[4];
    expect(sleeve).toMatchObject({ code: "E", movement: "no_spec", trend: null, change: -0.8 });
    expect(MOVEMENT_LABELS[sleeve.movement]).toBe("No spec for the sample size");
    expect(pointAdvice(sleeve.before)).toBe("No spec for the sample size. Add it in the tech pack.");
    expect(comparison.summary).toMatchObject({ notMeasured: 4, noSpec: 1 });
    expect(MOVEMENT_LABELS[comparison.points[3].movement]).toBe("Not measured at both fittings");
  });

  it("handles fittings with nothing measured", () => {
    const comparison = compareFittings(CHORE_COAT, { fit_no: 1, measured: {} }, { fit_no: 2, measured: {} });
    expect(comparison.summary).toMatchObject({ notMeasured: 4, noSpec: 1 });
    expect(fitSummaryLine(comparison.summary.before)).toBe("0 of 5 points in tolerance, 4 not measured, 1 with no spec");
  });
});

describe("typedCm", () => {
  it("reads a typed measurement in cm, with a comma as the decimal point", () => {
    expect(typedCm("93")).toBe(93);
    expect(typedCm(" 93,5 ")).toBe(93.5);
    expect(typedCm("0")).toBe(0);
    expect(typedCm("1000")).toBe(1000);
  });

  it("tells an empty field from text that is not a measurement", () => {
    expect(typedCm("")).toBeUndefined();
    expect(typedCm("   ")).toBeUndefined();
    for (const text of ["abc", "-3", "1200", "9a", "Infinity"]) expect(typedCm(text), text).toBeNull();
  });
});

describe("what the screen prints", () => {
  it("formats cm and signed differences", () => {
    expect(formatCm(1.5)).toBe("1.5");
    expect(formatCm(0.1 + 0.2)).toBe("0.3");
    expect(formatDelta(1.5)).toBe("+1.5");
    expect(formatDelta(-4)).toBe("−4");
    expect(formatDelta(0.001)).toBe("0");
  });

  it("says what each point needs", () => {
    const [chest, shoulder, , length, sleeve] = checkFit(CHORE_COAT, FIT1.measured);
    expect(pointAdvice(chest)).toBe("Within tolerance (±1).");
    expect(pointAdvice(shoulder)).toBe("6 cm over the spec (±0.5). Reduce it by 6 cm.");
    expect(pointAdvice(length)).toBe("Not measured at this fitting.");
    expect(pointAdvice(sleeve)).toBe("No spec for the sample size. Add it in the tech pack.");
    const short = checkFit(CHORE_COAT, { D: 76.5 })[3];
    expect(pointAdvice(short)).toBe("1.5 cm under the spec (±1). Add 1.5 cm.");
    expect(pointAdvice(checkFit(CHORE_COAT, { A: 116 })[0])).toBe("On the spec.");
  });

  it("labels movements in plain words without em dashes", () => {
    for (const label of Object.values(MOVEMENT_LABELS)) expect(label).not.toMatch(/—/);
    expect(MOVEMENT_LABELS.moved_in).toBe("Now in tolerance");
  });
});

describe("techPackForLook", () => {
  it("finds a look's tech pack by the number its name starts with", () => {
    const packs = [{ look_name: "Look 3, the rain dress" }, { look_name: "look 12 coat" }, { look_name: "Lookbook" }];
    expect(techPackForLook(packs, 3)).toBe(packs[0]);
    expect(techPackForLook(packs, 12)).toBe(packs[1]);
    expect(techPackForLook(packs, 1)).toBeNull();
    expect(techPackForLook([monsoonLook3], 3)).toBe(monsoonLook3);
    expect(techPackForLook([{ look_name: "Look 3a" }], 3)).toBeNull();
    expect(techPackForLook([], 1)).toBeNull();
  });
});
