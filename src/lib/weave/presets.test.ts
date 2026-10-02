import { describe, expect, it } from "vitest";
import { draftProblems, toggleThreading } from "./draft";
import {
  applyPreset,
  DEFAULT_PRESET_ID,
  defaultDraft,
  fitToRepeat,
  matchPreset,
  MOCKUP_WARP,
  MOCKUP_WEFT,
  presetById,
  presetDraft,
  WEAVE_PRESETS,
} from "./presets";
import { blankDraft } from "./draft";
import { INDIGO, KORA, MADDER, type WeaveDraft } from "./types";

const sets = (tie: number[][]) => tie.map((lifts) => [...lifts].sort((a, b) => a - b));

describe("the library", () => {
  it("lists the plan's eight weaves (§4.3, line 120) in the mockup's order", () => {
    expect(WEAVE_PRESETS.map((p) => [p.id, p.name, p.meta])).toEqual([
      ["plain", "Plain weave", "4 shafts, 2 treadles"],
      ["twill21", "2/1 twill", "3 shafts, 3 treadles"],
      ["twill22", "2/2 twill", "4 shafts, 4 treadles"],
      ["twill31", "3/1 twill", "4 shafts, 4 treadles"],
      ["basket", "Basket 2/2", "4 shafts, 2 treadles"],
      ["satin5", "5-end satin", "5 shafts, 5 treadles"],
      ["satin8", "8-end satin", "8 shafts, 8 treadles"],
      ["dobby", "Basic dobby", "8 shafts, 8 treadles"],
    ]);
  });

  it("keeps the mockup's five weaves exactly (WeaveStudio.dc.html:106-110)", () => {
    const mockup = {
      plain: { tie: [[0, 2], [1, 3]], trd: (j: number) => j % 2 },
      twill22: { tie: [[0, 1], [1, 2], [2, 3], [3, 0]], trd: (j: number) => j % 4 },
      twill31: { tie: [[0, 1, 2], [1, 2, 3], [2, 3, 0], [3, 0, 1]], trd: (j: number) => j % 4 },
      basket: { tie: [[0, 1], [2, 3]], trd: (j: number) => Math.floor(j / 2) % 2 },
      satin5: { tie: [[0], [2], [4], [1], [3]], trd: (j: number) => j % 5 },
    };
    for (const [id, m] of Object.entries(mockup)) {
      const p = presetById(id)!;
      expect(p.tieup).toEqual(sets(m.tie));
      for (let j = 0; j < 48; j++) expect(p.treadleAt(j)).toBe(m.trd(j));
      expect(p.threading(24)).toEqual(Array.from({ length: 24 }, (_, i) => i % p.shafts));
    }
  });

  it("defines the plan's three added weaves", () => {
    expect(presetById("twill21")!.tieup).toEqual([[0, 1], [1, 2], [0, 2]]);
    // 8-end satin, move 3: one shaft per pick, each 3 on from the last.
    expect(presetById("satin8")!.tieup).toEqual([[0], [3], [6], [1], [4], [7], [2], [5]]);
    const dobby = presetById("dobby")!;
    expect(dobby.tieup[0]).toEqual([0, 1, 3, 5]);
    expect(dobby.threading(15)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0]);
    expect(Array.from({ length: 15 }, (_, j) => dobby.treadleAt(j))).toEqual(dobby.threading(15));
    expect(dobby.repeat).toEqual({ ends: 14, picks: 14 });
  });

  it("gives every weave a valid draft at the default size", () => {
    for (const p of WEAVE_PRESETS) {
      const draft = presetDraft(p.id);
      expect(draftProblems(draft)).toEqual([]);
      expect(draft.name).toBe(p.name);
      expect(draft.threading.length % p.repeat.ends).toBe(0);
      expect(draft.treadling.length % p.repeat.picks).toBe(0);
    }
  });

  it("repeats: the threading and treadling come round again after one repeat", () => {
    for (const p of WEAVE_PRESETS) {
      const n = p.repeat.ends;
      const threading = p.threading(3 * n);
      expect(threading.slice(n, 2 * n)).toEqual(threading.slice(0, n));
      for (let j = 0; j < p.repeat.picks; j++) expect(p.treadleAt(j + p.repeat.picks)).toBe(p.treadleAt(j));
    }
  });

  it("finds weaves by id", () => {
    expect(presetById("satin5")?.name).toBe("5-end satin");
    expect(presetById("jacquard")).toBeUndefined();
    expect(() => presetDraft("jacquard" as never)).toThrow('There is no weave called "jacquard" in the library.');
  });
});

describe("sizes", () => {
  it("rounds to the nearest whole repeat, at least one, at most the limit", () => {
    expect(fitToRepeat(24, 4, 400)).toBe(24);
    expect(fitToRepeat(24, 5, 400)).toBe(25);
    expect(fitToRepeat(24, 14, 400)).toBe(28);
    expect(fitToRepeat(22, 5, 400)).toBe(20);
    expect(fitToRepeat(1, 5, 400)).toBe(5);
    expect(fitToRepeat(0, 3, 400)).toBe(3);
    expect(fitToRepeat(400, 14, 400)).toBe(392);
    expect(fitToRepeat(10_000, 4, 400)).toBe(400);
    expect(fitToRepeat(5, 500, 400)).toBe(500);
  });

  it("opens at the mockup's 24 x 24, except where that cuts a repeat", () => {
    const sizes = Object.fromEntries(
      WEAVE_PRESETS.map((p) => {
        const d = presetDraft(p.id);
        return [p.id, [d.threading.length, d.treadling.length]];
      }),
    );
    expect(sizes).toEqual({
      plain: [24, 24],
      twill21: [24, 24],
      twill22: [24, 24],
      twill31: [24, 24],
      basket: [24, 24],
      satin5: [25, 25],
      satin8: [24, 24],
      dobby: [28, 28],
    });
  });

  it("takes other sizes", () => {
    const draft = presetDraft("twill31", { ends: 48, picks: 9 });
    expect(draft.threading).toHaveLength(48);
    expect(draft.treadling).toHaveLength(8);
    // Halfway rounds up: 10 picks of a 4-pick repeat is 2.5 repeats, so 3.
    expect(presetDraft("twill31", { picks: 10 }).treadling).toHaveLength(12);
    expect(presetDraft("satin5", { ends: 1e6, picks: 1e6 }).threading).toHaveLength(400);
  });
});

describe("defaults", () => {
  it("opens like the mockup: 2/2 twill, indigo warp with a madder stripe, kora weft, 40 x 36", () => {
    const draft = defaultDraft();
    expect(DEFAULT_PRESET_ID).toBe("twill22");
    expect(draft.name).toBe("2/2 twill");
    expect(draft.warp_colors).toEqual([
      { hex: INDIGO, count: 6 },
      { hex: MADDER, count: 2 },
    ]);
    expect(draft.weft_colors).toEqual([{ hex: KORA, count: 1 }]);
    expect(draft.epi).toBe(40);
    expect(draft.ppi).toBe(36);
  });

  it("does not share color arrays between drafts", () => {
    const a = defaultDraft();
    a.warp_colors[0].count = 99;
    expect(MOCKUP_WARP[0].count).toBe(6);
    expect(defaultDraft().warp_colors[0].count).toBe(6);
    expect(MOCKUP_WEFT).toHaveLength(1);
  });
});

describe("applyPreset", () => {
  const saved = (): WeaveDraft => ({
    ...presetDraft("twill22", { ends: 40, picks: 30, weft_colors: [{ hex: MADDER, count: 1 }], epi: 60 }),
    id: "d1",
    owner_id: "o1",
    project_id: "p1",
    name: "Kora study",
    created_at: "2026-10-02T10:00:00+05:30",
    updated_at: "2026-10-02T10:00:00+05:30",
  });

  it("swaps the structure and keeps colors, densities, name and id", () => {
    const next = applyPreset(saved(), "satin5");
    expect(next).toMatchObject({ id: "d1", name: "Kora study", epi: 60, shafts: 5, treadles: 5 });
    expect(next.weft_colors).toEqual([{ hex: MADDER, count: 1 }]);
    expect(next.threading).toHaveLength(40);
    expect(next.treadling).toHaveLength(30);
    expect(draftProblems(next)).toEqual([]);
  });

  it("rounds the size to whole repeats of the new weave", () => {
    const next = applyPreset(saved(), "dobby");
    expect(next.threading).toHaveLength(42);
    expect(next.treadling).toHaveLength(28);
  });
});

describe("matchPreset", () => {
  it("recognises every library weave at any size", () => {
    for (const p of WEAVE_PRESETS) {
      expect(matchPreset(presetDraft(p.id))).toBe(p.id);
      expect(matchPreset(presetDraft(p.id, { ends: 100, picks: 7 }))).toBe(p.id);
    }
  });

  it("lets go once a cell changes, and never matches a blank draft", () => {
    const draft = presetDraft("twill22");
    expect(matchPreset(toggleThreading(draft, 3, 0))).toBeNull();
    expect(matchPreset(blankDraft())).toBeNull();
    expect(matchPreset({ ...draft, tieup: [[0, 1], [1, 2], [2, 3], [0]] })).toBeNull();
  });
});
