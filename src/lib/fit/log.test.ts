import { describe, expect, it } from "vitest";
import { moveLook, removeLook } from "../range/looks";
import { sampleRangeLooks } from "../range/sample";
import {
  comparisonChoices,
  defaultComparison,
  fitCountLabel,
  fitCounts,
  fitName,
  fitPhotos,
  fittingsForLook,
  cleanMeasured,
  isDateString,
  logFittingLabel,
  MAX_FIT_CM,
  MAX_FIT_POINTS,
  MAX_FIT_TEXT,
  newFitting,
  nextFitNo,
  renumberFittings,
  splitNotes,
  validateFitting,
  type FittingInput,
} from "./log";
import type { Fitting } from "./types";

// Kabir's fittings as FitLog.dc.html shows them: looks 1 to 6 with 2, 3, 1, 3, 2 and 0 fits
// (:35-40), and look 4's three fittings with fit 1's issues (:74-76) and the changes in fits 2
// and 3 (:92-95). Dates are the mockup's "[date]"; these are made up.

function fit(look_no: number, fit_no: number, over: Partial<Fitting> = {}): Fitting {
  return {
    id: `fit-${look_no}-${fit_no}`,
    project_id: "indigo",
    look_no,
    fit_no,
    fitted_on: `2026-09-${String(look_no + fit_no * 5).padStart(2, "0")}`,
    photo_item_ids: [],
    issues: "",
    changes: "",
    next_steps: "",
    measured: {},
    ...over,
  };
}

const LOOK4 = [
  fit(4, 3, {
    changes: "Shoulder now sits on the shoulder point\nSleeve hangs straight; twist resolved\nFinal pocket position approved for tool reach",
  }),
  fit(4, 1, {
    issues:
      "Shoulder too wide, drops 3 cm past the shoulder point\nSleeve twists forward at the elbow\nPocket placement too low to reach tools",
    photo_item_ids: ["front-1", "side-1"],
  }),
  fit(4, 2, { changes: "- Shoulder reduced by 2 cm each side\n- Sleeve rotated 1.5 cm forward at the cap\n- Pocket raised 4 cm" }),
];

const FITTINGS: Fitting[] = [
  fit(1, 1),
  fit(1, 2),
  fit(2, 1),
  fit(2, 2),
  fit(2, 3),
  fit(3, 1),
  ...LOOK4,
  fit(5, 1),
  fit(5, 2),
];

describe("the looks pane (FitLog.dc.html:33-41)", () => {
  it("counts each look's fittings", () => {
    const counts = fitCounts(FITTINGS, 6);
    expect(counts.map((entry) => entry.count)).toEqual([2, 3, 1, 3, 2, 0]);
    expect(counts.map((entry) => fitCountLabel(entry.count))).toEqual(["2 fits", "3 fits", "1 fit", "3 fits", "2 fits", "0 fits"]);
  });

  it("lists looks past the plan that have fittings, and none for nothing", () => {
    expect(fitCounts([fit(8, 1)], 6).map((entry) => [entry.look_no, entry.count])).toEqual([
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
      [5, 0],
      [6, 0],
      [8, 1],
    ]);
    expect(fitCounts([], 0)).toEqual([]);
    expect(fitCounts([], 3).map((entry) => entry.count)).toEqual([0, 0, 0]);
  });

  it("still lists looks with fittings when the look count is not a number", () => {
    expect(fitCounts([fit(2, 1)], Number.NaN)).toEqual([{ look_no: 2, count: 1 }]);
    expect(fitCounts([fit(1, 1)], Number.POSITIVE_INFINITY)).toEqual([{ look_no: 1, count: 1 }]);
    expect(fitCounts([fit(1, 1)], -2)).toEqual([{ look_no: 1, count: 1 }]);
  });

  it("adds one row for a stray look number, and skips ones that are not looks", () => {
    expect(fitCounts([fit(1e9, 1)], 2).map((entry) => entry.look_no)).toEqual([1, 2, 1e9]);
    expect(fitCounts([fit(Number.NaN, 1), fit(0, 1)], 2).map((entry) => entry.look_no)).toEqual([1, 2]);
  });
});

describe("a look's fittings", () => {
  it("are in order", () => {
    expect(fittingsForLook(FITTINGS, 4).map((fitting) => fitName(fitting.fit_no))).toEqual(["Fit 1", "Fit 2", "Fit 3"]);
    expect(fittingsForLook(FITTINGS, 6)).toEqual([]);
  });

  it("number the next fitting (FitLog.dc.html:30, :101)", () => {
    expect(nextFitNo(FITTINGS, 4)).toBe(4);
    expect(logFittingLabel(FITTINGS, 4)).toBe("Log fitting 4");
    expect(logFittingLabel(FITTINGS, 6)).toBe("Log fitting 1");
    expect(nextFitNo([fit(2, 1), fit(2, 5)], 2)).toBe(6);
  });

  it("open the comparison on fit 1 against the latest (:89)", () => {
    const pair = defaultComparison(FITTINGS, 4);
    expect(pair?.before.fit_no).toBe(1);
    expect(pair?.after.fit_no).toBe(3);
    expect(defaultComparison(FITTINGS, 3)).toBeNull();
    expect(defaultComparison(FITTINGS, 6)).toBeNull();
  });

  it("offer the other fits to compare with (:45-49)", () => {
    expect(comparisonChoices(FITTINGS, 4, 1).map((fitting) => fitName(fitting.fit_no))).toEqual(["Fit 2", "Fit 3"]);
    expect(comparisonChoices(FITTINGS, 3, 1)).toEqual([]);
  });
});

describe("splitNotes", () => {
  it("numbers fit 1's three issues (FitLog.dc.html:74-76)", () => {
    expect(splitNotes(LOOK4[1].issues)).toEqual([
      "Shoulder too wide, drops 3 cm past the shoulder point",
      "Sleeve twists forward at the elbow",
      "Pocket placement too low to reach tools",
    ]);
  });

  it("takes off typed bullets and numbers, and drops blank lines", () => {
    expect(splitNotes(LOOK4[2].changes)).toEqual([
      "Shoulder reduced by 2 cm each side",
      "Sleeve rotated 1.5 cm forward at the cap",
      "Pocket raised 4 cm",
    ]);
    expect(splitNotes("1. One\r\n\n  2) Two  \n• Three\n* Four")).toEqual(["One", "Two", "Three", "Four"]);
  });

  it("keeps numbers that are part of the note", () => {
    expect(splitNotes("2 cm off the hem")).toEqual(["2 cm off the hem"]);
    expect(splitNotes("1.5 cm forward")).toEqual(["1.5 cm forward"]);
    expect(splitNotes("-2 cm at the hem")).toEqual(["-2 cm at the hem"]);
  });

  it("gives nothing for empty notes", () => {
    expect(splitNotes("")).toEqual([]);
    expect(splitNotes(null)).toEqual([]);
    expect(splitNotes("\n \n")).toEqual([]);
  });
});

describe("fitPhotos", () => {
  it("reads front, side and back by position", () => {
    expect(fitPhotos(LOOK4[1])).toEqual({ front: "front-1", side: "side-1", back: null });
    expect(fitPhotos(fit(1, 1))).toEqual({ front: null, side: null, back: null });
  });
});

describe("newFitting", () => {
  it("numbers itself after the look's last fitting and starts empty", () => {
    expect(newFitting({ id: "n", project_id: "indigo", look_no: 4, fitted_on: "2026-10-02" }, FITTINGS)).toEqual({
      id: "n",
      project_id: "indigo",
      look_no: 4,
      fit_no: 4,
      fitted_on: "2026-10-02",
      photo_item_ids: [],
      issues: "",
      changes: "",
      next_steps: "",
      measured: {},
    });
  });
});

describe("cleanMeasured", () => {
  it("keeps each point's cm to a hundredth, codes trimmed", () => {
    expect(cleanMeasured({ A: 93.456, " B ": 77, C: 0 })).toEqual({ A: 93.46, B: 77, C: 0 });
  });

  it("leaves out what is not a measurement", () => {
    expect(
      cleanMeasured({ A: -1, B: Number.NaN, C: Number.POSITIVE_INFINITY, D: "93", E: null, F: MAX_FIT_CM + 1, LONGER: 10, G: MAX_FIT_CM }),
    ).toEqual({ G: MAX_FIT_CM });
    for (const raw of [null, undefined, "A", 3, [93]]) expect(cleanMeasured(raw)).toEqual({});
  });

  it("keeps the first of a repeated code and at most MAX_FIT_POINTS points", () => {
    expect(cleanMeasured({ A: 90, " A": 91 })).toEqual({ A: 90 });
    const many = Object.fromEntries(Array.from({ length: MAX_FIT_POINTS + 5 }, (_, index) => [`P${index}`, index]));
    expect(Object.keys(cleanMeasured(many))).toHaveLength(MAX_FIT_POINTS);
  });
});

describe("validateFitting", () => {
  const input: FittingInput = {
    look_no: 4,
    fit_no: 4,
    fitted_on: "2026-10-02",
    photo_item_ids: ["a", "b", "c"],
    issues: "",
    changes: "",
    next_steps: "",
  };
  const problems = (over: Partial<FittingInput>, lookCount: number | null = 6) =>
    validateFitting({ ...input, ...over }, FITTINGS, lookCount).map((problem) => `${problem.field}: ${problem.message}`);

  it("passes a new fitting", () => {
    expect(problems({})).toEqual([]);
    expect(problems({ look_no: 9 }, null)).toEqual([]);
  });

  it("keeps one of each fit per look and says which number to use", () => {
    expect(problems({ fit_no: 2 })).toEqual(["fit_no: Look 4 already has fit 2. Log this one as fit 4."]);
    expect(problems({ fit_no: 0 })).toEqual(["fit_no: Number the fitting from 1."]);
    expect(problems({ fit_no: 1.5 })).toEqual(["fit_no: Number the fitting from 1."]);
  });

  it("checks the look against the range plan", () => {
    expect(problems({ look_no: 7 })).toEqual(["look_no: Pick a look from the range plan."]);
    expect(problems({ look_no: 0 }, null)).toEqual(["look_no: Pick a look from the range plan."]);
  });

  it("needs a real date", () => {
    expect(problems({ fitted_on: "2026-02-30" })).toEqual(["fitted_on: Enter the date of the fitting."]);
    expect(problems({ fitted_on: "[date]" })).toEqual(["fitted_on: Enter the date of the fitting."]);
    expect(isDateString("2028-02-29")).toBe(true);
  });

  it("takes three photos at most", () => {
    expect(problems({ photo_item_ids: ["a", "b", "c", "d"] })).toEqual([
      "photo_item_ids: Add up to three photos: front, side and back.",
    ]);
  });

  it("limits the notes", () => {
    expect(problems({ next_steps: "x".repeat(MAX_FIT_TEXT + 1) })).toEqual([
      "next_steps: Shorten the next steps to 2,000 characters or fewer.",
    ]);
    expect(problems({ issues: "x".repeat(MAX_FIT_TEXT) })).toEqual([]);
  });
});

describe("renumberFittings", () => {
  it("follows the range plan when a look is removed, keeping the removed look's log apart", () => {
    const { renumbering } = removeLook(sampleRangeLooks(), 2);
    const { fittings, orphaned } = renumberFittings(FITTINGS, renumbering);
    expect(orphaned.map((fitting) => fitting.id)).toEqual(["fit-2-1", "fit-2-2", "fit-2-3"]);
    expect(fitCounts(fittings, 5).map((entry) => entry.count)).toEqual([2, 1, 3, 2, 0]);
    expect(fittings.find((fitting) => fitting.id === "fit-4-1")?.look_no).toBe(3);
  });

  it("follows a moved look", () => {
    const { renumbering } = moveLook(sampleRangeLooks(), 4, 1);
    const { fittings, orphaned } = renumberFittings(FITTINGS, renumbering);
    expect(orphaned).toEqual([]);
    expect(fitCounts(fittings, 6).map((entry) => entry.count)).toEqual([3, 2, 3, 1, 2, 0]);
  });

  it("leaves fittings alone without changes", () => {
    const { fittings } = renumberFittings(FITTINGS, []);
    expect(fittings).toEqual(FITTINGS);
    expect(fittings[0]).toBe(FITTINGS[0]);
  });
});
