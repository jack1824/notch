import { describe, expect, it } from "vitest";
import {
  blankDraft,
  clampInt,
  draftProblems,
  draftSize,
  isValidDraft,
  loomLabel,
  normalizeDraft,
  pointAt,
  pointDraw,
  setDensity,
  setEnds,
  setPicks,
  setShafts,
  setTreadles,
  setWarpColors,
  setWeftColors,
  straightDraw,
  toggleThreading,
  toggleTieup,
  toggleTreadling,
} from "./draft";
import { presetDraft } from "./presets";
import { DEFAULT_EPI, DEFAULT_PPI, INDIGO, KORA, MADDER, type Draft, type WeaveDraft } from "./types";

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/** A saved row, to check edits keep the fields they do not touch. */
function row(): WeaveDraft {
  return {
    ...presetDraft("twill22"),
    id: "d1",
    owner_id: "o1",
    project_id: "p1",
    name: "Kora twill",
    created_at: "2026-10-02T10:00:00+05:30",
    updated_at: "2026-10-02T10:00:00+05:30",
  };
}

describe("draws and labels", () => {
  it("threads a straight draw like the mockup (i % S, WeaveStudio.dc.html:117)", () => {
    expect(straightDraw(10, 4)).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 0, 1]);
    expect(straightDraw(0, 4)).toEqual([]);
  });

  it("threads a point draw up and back", () => {
    expect(pointDraw(14, 4)).toEqual([0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1]);
    expect(pointDraw(15, 8).slice(6, 15)).toEqual([6, 7, 6, 5, 4, 3, 2, 1, 0]);
    expect(pointAt(5, 1)).toBe(0);
  });

  it("labels the loom as the library does (WeaveStudio.dc.html:106)", () => {
    expect(loomLabel(4, 2)).toBe("4 shafts, 2 treadles");
    expect(loomLabel(1, 1)).toBe("1 shaft, 1 treadle");
  });

  it("clamps and rounds whole numbers", () => {
    expect(clampInt(3.6, 2, 8)).toBe(4);
    expect(clampInt(-5, 2, 8)).toBe(2);
    expect(clampInt(99, 2, 8)).toBe(8);
    expect(clampInt(Number.NaN, 2, 8)).toBe(2);
    expect(clampInt(Number.POSITIVE_INFINITY, 2, 8)).toBe(8);
  });
});

describe("blankDraft", () => {
  it("is empty but valid, at the mockup's 24 x 24", () => {
    const draft = blankDraft();
    expect(draftSize(draft)).toEqual({ ends: 24, picks: 24 });
    expect(draft.threading.every((s) => s === null)).toBe(true);
    expect(draft.tieup).toEqual([[], [], [], []]);
    expect(draft.epi).toBe(DEFAULT_EPI);
    expect(draft.ppi).toBe(DEFAULT_PPI);
    expect(draftProblems(draft)).toEqual([]);
  });

  it("clamps sizes to the v1 limits", () => {
    const draft = blankDraft({ shafts: 20, treadles: 1, ends: 0, picks: 1000 });
    expect(draft.shafts).toBe(8);
    expect(draft.treadles).toBe(2);
    expect(draftSize(draft)).toEqual({ ends: 1, picks: 400 });
  });
});

describe("draftProblems", () => {
  const valid = () => presetDraft("twill22") as Draft;

  it("passes every library weave", () => {
    expect(isValidDraft(valid())).toBe(true);
  });

  it("enforces the plan's limits: 8 shafts, 10 treadles, 400 x 400 (§4.3)", () => {
    expect(draftProblems({ ...valid(), shafts: 9 })).toContain("Use 2 to 8 shafts.");
    expect(draftProblems({ ...valid(), shafts: 1 })).toContain("Use 2 to 8 shafts.");
    expect(draftProblems({ ...valid(), treadles: 11 })).toContain("Use 2 to 10 treadles.");
    expect(draftProblems({ ...valid(), threading: [] })).toContain("Use 1 to 400 ends.");
    expect(draftProblems({ ...valid(), threading: Array(401).fill(0) })).toContain("Use 1 to 400 ends.");
    expect(draftProblems({ ...valid(), treadling: Array(401).fill(0) })).toContain("Use 1 to 400 picks.");
  });

  it("finds indexes outside the loom", () => {
    expect(draftProblems({ ...valid(), threading: [0, 4] })).toEqual([
      "Thread every end on one of the 4 shafts, or leave it empty.",
    ]);
    expect(draftProblems({ ...valid(), threading: [0, 1.5] })).toHaveLength(1);
    expect(draftProblems({ ...valid(), treadling: [0, 4] })).toEqual([
      "Give every pick one of the 4 treadles, or leave it empty.",
    ]);
    expect(draftProblems({ ...valid(), tieup: [[0], [1], [2]] })).toEqual([
      "The tie-up needs one column for each treadle.",
    ]);
    expect(draftProblems({ ...valid(), tieup: [[0], [1], [2], [4]] })).toEqual([
      "Tie each treadle only to shafts 1 to 4, each shaft once.",
    ]);
    expect(draftProblems({ ...valid(), tieup: [[1, 0], [1], [2], [3]] })).toHaveLength(1);
    expect(draftProblems({ ...valid(), tieup: [[1, 1], [1], [2], [3]] })).toHaveLength(1);
  });

  it("checks colors and densities", () => {
    expect(draftProblems({ ...valid(), warp_colors: [] })).toEqual(["Give the warp at least one color."]);
    expect(draftProblems({ ...valid(), weft_colors: [{ hex: "kora", count: 1 }] })).toEqual([
      "Each weft color needs a hex value like #8E3328 and a count of at least 1.",
    ]);
    expect(draftProblems({ ...valid(), warp_colors: [{ hex: INDIGO, count: 0 }] })).toHaveLength(1);
    expect(draftProblems({ ...valid(), epi: 0 })).toEqual(["Ends per inch must be 1 to 500."]);
    expect(draftProblems({ ...valid(), ppi: 36.5 })).toEqual(["Picks per inch must be 1 to 500."]);
  });

  it("writes plain sentences without em dashes", () => {
    const messages = draftProblems({
      ...valid(),
      shafts: 0,
      treadles: 0,
      threading: [],
      treadling: [],
      tieup: [],
      warp_colors: [],
      weft_colors: [],
      epi: 0,
      ppi: 0,
    });
    expect(messages.length).toBeGreaterThan(5);
    for (const message of messages) {
      expect(message).not.toMatch(/—/);
      expect(message).toMatch(/^[A-Z].*\.$/);
    }
  });
});

describe("normalizeDraft", () => {
  it("turns junk into a valid draft", () => {
    const draft = normalizeDraft({} as Partial<Draft>);
    expect(isValidDraft(draft)).toBe(true);
    expect(draft.warp_colors).toEqual([{ hex: INDIGO, count: 1 }]);
    expect(draft.weft_colors).toEqual([{ hex: KORA, count: 1 }]);
  });

  it("clears out-of-range cells, sorts the tie-up and sizes it to the treadles", () => {
    const draft = normalizeDraft({
      shafts: 4,
      treadles: 3,
      threading: [0, 7, -1, 2.5, 3, null],
      tieup: [[3, 1, 1, 9], [2]],
      treadling: [0, 5, 2, null],
      warp_colors: [{ hex: "#8e3328", count: 2 }, { hex: "bad", count: 1 }],
      weft_colors: "nope" as unknown as Draft["weft_colors"],
      epi: 9000,
      ppi: Number.NaN,
    });
    expect(draft.threading).toEqual([0, null, null, null, 3, null]);
    expect(draft.tieup).toEqual([[1, 3], [2], []]);
    expect(draft.treadling).toEqual([0, null, 2, null]);
    expect(draft.warp_colors).toEqual([{ hex: MADDER, count: 2 }]);
    expect(draft.weft_colors).toEqual([{ hex: KORA, count: 1 }]);
    expect(draft.epi).toBe(500);
    expect(draft.ppi).toBe(1);
    expect(isValidDraft(draft)).toBe(true);
  });

  it("keeps the row's other fields and cuts oversize drafts", () => {
    const saved = { ...row(), threading: Array(600).fill(1), shafts: 12 };
    const draft = normalizeDraft(saved);
    expect(draft.id).toBe("d1");
    expect(draft.name).toBe("Kora twill");
    expect(draft.shafts).toBe(8);
    expect(draft.threading).toHaveLength(400);
  });
});

describe("grid toggles", () => {
  it("moves, then clears, a threading mark without touching the input", () => {
    const before = deepFreeze(row());
    const moved = toggleThreading(before, 0, 3);
    expect(moved.threading[0]).toBe(3);
    expect(moved.threading.slice(1)).toEqual(before.threading.slice(1));
    expect(moved.id).toBe("d1");
    const cleared = toggleThreading(moved, 0, 3);
    expect(cleared.threading[0]).toBeNull();
    expect(before.threading[0]).toBe(0);
  });

  it("ties and unties shafts, keeping the tie-up sorted", () => {
    const before = deepFreeze(row());
    const tied = toggleTieup(before, 0, 3);
    expect(tied.tieup[0]).toEqual([0, 1, 3]);
    expect(toggleTieup(tied, 0, 0).tieup[0]).toEqual([1, 3]);
    expect(before.tieup[0]).toEqual([0, 1]);
  });

  it("moves, then clears, a treadling mark", () => {
    const before = deepFreeze(row());
    const moved = toggleTreadling(before, 5, 0);
    expect(moved.treadling[5]).toBe(0);
    expect(toggleTreadling(moved, 5, 0).treadling[5]).toBeNull();
  });

  it("refuses cells outside the draft", () => {
    const draft = row();
    expect(() => toggleThreading(draft, 24, 0)).toThrow(RangeError);
    expect(() => toggleThreading(draft, 0, 4)).toThrow(RangeError);
    expect(() => toggleThreading(draft, -1, 0)).toThrow(RangeError);
    expect(() => toggleTieup(draft, 4, 0)).toThrow(RangeError);
    expect(() => toggleTreadling(draft, 0, 4)).toThrow(RangeError);
    expect(() => toggleTreadling(draft, 1.5, 0)).toThrow(RangeError);
  });
});

describe("shaft and treadle steppers", () => {
  it("folds higher shafts back, so a straight draw on 8 becomes one on 4", () => {
    const satin = deepFreeze({ ...row(), ...presetDraft("satin8") });
    const four = setShafts(satin, 4);
    expect(four.shafts).toBe(4);
    expect(four.threading.slice(0, 8)).toEqual([0, 1, 2, 3, 0, 1, 2, 3]);
    expect(four.tieup).toEqual([[0], [3], [], [1], [], [], [2], []]);
    expect(isValidDraft(four)).toBe(true);
    expect(four.id).toBe("d1");
  });

  it("adds empty shafts and treadles and clamps to the limits", () => {
    const draft = row();
    const more = setShafts(draft, 6);
    expect(more.threading).toEqual(draft.threading);
    expect(more.tieup).toEqual(draft.tieup);
    expect(setShafts(draft, 100).shafts).toBe(8);
    expect(setShafts(draft, 1).shafts).toBe(2);
    expect(setShafts(draft, 4)).toBe(draft);

    const wider = setTreadles(draft, 6);
    expect(wider.tieup).toEqual([...draft.tieup, [], []]);
    expect(wider.treadling).toEqual(draft.treadling);
    expect(setTreadles(draft, 12).treadles).toBe(10);
    expect(isValidDraft(setTreadles(draft, 12))).toBe(true);
  });

  it("folds higher treadles back and drops their tie-up", () => {
    const draft = deepFreeze(row());
    const two = setTreadles(draft, 2);
    expect(two.tieup).toEqual([[0, 1], [1, 2]]);
    expect(two.treadling.slice(0, 4)).toEqual([0, 1, 0, 1]);
    expect(isValidDraft(two)).toBe(true);
  });

  it("keeps unthreaded ends and empty picks empty", () => {
    const draft = { ...blankDraft({ shafts: 8, treadles: 10 }) };
    expect(setShafts(draft, 2).threading.every((s) => s === null)).toBe(true);
    expect(setTreadles(draft, 2).treadling.every((t) => t === null)).toBe(true);
  });
});

describe("ends and picks", () => {
  it("repeats the threading and treadling when growing and cuts when shrinking", () => {
    const draft = deepFreeze({ ...row(), ...presetDraft("satin5") });
    const wider = setEnds(draft, 32);
    expect(wider.threading).toHaveLength(32);
    expect(wider.threading.slice(25)).toEqual([0, 1, 2, 3, 4, 0, 1]);
    expect(setEnds(draft, 3).threading).toEqual([0, 1, 2]);
    expect(setPicks(draft, 7).treadling).toEqual([0, 1, 2, 3, 4, 0, 1]);
    expect(setPicks(draft, 27).treadling.slice(25)).toEqual([0, 1]);
  });

  it("keeps one to 400 threads", () => {
    const draft = row();
    expect(setEnds(draft, 0).threading).toHaveLength(1);
    expect(setEnds(draft, 1e6).threading).toHaveLength(400);
    expect(setPicks(draft, -3).treadling).toHaveLength(1);
    expect(setPicks(draft, 401).treadling).toHaveLength(400);
    expect(setEnds(draft, 24)).toBe(draft);
  });
});

describe("colors and density", () => {
  it("cleans color sequences and refuses an empty one", () => {
    const draft = row();
    const striped = setWarpColors(draft, [
      { hex: "#2e3a87", count: 4 },
      { hex: "#2E3A87", count: 2 },
      { hex: "#8e3328", count: 2 },
    ]);
    expect(striped.warp_colors).toEqual([
      { hex: INDIGO, count: 6 },
      { hex: MADDER, count: 2 },
    ]);
    expect(() => setWeftColors(draft, [])).toThrow("Give the weft at least one color.");
    expect(() => setWarpColors(draft, [{ hex: INDIGO, count: 0 }])).toThrow(RangeError);
    expect(setWeftColors(draft, [{ hex: "#e6dcc8", count: 1 }]).weft_colors).toEqual([{ hex: KORA, count: 1 }]);
  });

  it("sets EPI and PPI as whole numbers within 1 to 500", () => {
    const draft = row();
    expect(setDensity(draft, { epi: 60 })).toMatchObject({ epi: 60, ppi: 36 });
    expect(setDensity(draft, { ppi: 0 })).toMatchObject({ epi: 40, ppi: 1 });
    expect(setDensity(draft, { epi: 44.4, ppi: 9999 })).toMatchObject({ epi: 44, ppi: 500 });
  });
});
