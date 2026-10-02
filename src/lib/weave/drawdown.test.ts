import { describe, expect, it } from "vitest";
import { blankDraft, straightDraw } from "./draft";
import { drawdown, drawdownColors, isLifted, warpColorAt, weftColorAt } from "./drawdown";
import { presetDraft } from "./presets";
import { INDIGO, KORA, MADDER, type Draft } from "./types";

// The mockup's five weaves, exactly as its script defines them (WeaveStudio.dc.html:105-111),
// and its drawdown rule (lines 117 and 129), to check the port cell by cell.
const MOCKUP: Record<string, { shafts: number; tie: number[][]; trd: (j: number) => number }> = {
  plain: { shafts: 4, tie: [[0, 2], [1, 3]], trd: (j) => j % 2 },
  twill22: { shafts: 4, tie: [[0, 1], [1, 2], [2, 3], [3, 0]], trd: (j) => j % 4 },
  twill31: { shafts: 4, tie: [[0, 1, 2], [1, 2, 3], [2, 3, 0], [3, 0, 1]], trd: (j) => j % 4 },
  basket: { shafts: 4, tie: [[0, 1], [2, 3]], trd: (j) => Math.floor(j / 2) % 2 },
  satin5: { shafts: 5, tie: [[0], [2], [4], [1], [3]], trd: (j) => j % 5 },
};

function mockupGrid(key: string): boolean[][] {
  const cur = MOCKUP[key];
  const ends = 24;
  const picks = 24;
  const thrOf = (i: number) => i % cur.shafts;
  const grid: boolean[][] = [];
  for (let j = 0; j < picks; j++) {
    const row: boolean[] = [];
    for (let i = 0; i < ends; i++) row.push(cur.tie[cur.trd(j)].includes(thrOf(i)));
    grid.push(row);
  }
  return grid;
}

/** The mockup's draft as data, at its fixed 24 x 24. */
function mockupDraft(key: string): Draft {
  const cur = MOCKUP[key];
  return {
    shafts: cur.shafts,
    treadles: cur.tie.length,
    threading: straightDraw(24, cur.shafts),
    tieup: cur.tie.map((t) => [...t].sort((a, b) => a - b)),
    treadling: Array.from({ length: 24 }, (_, j) => cur.trd(j)),
    warp_colors: [{ hex: INDIGO, count: 6 }, { hex: MADDER, count: 2 }],
    weft_colors: [{ hex: KORA, count: 1 }],
    epi: 40,
    ppi: 36,
  };
}

const ascii = (cells: boolean[][]) => cells.map((row) => row.map((up) => (up ? "#" : ".")).join(""));

describe("drawdown", () => {
  it.each(Object.keys(MOCKUP))("matches the mockup's %s drawdown cell for cell", (key) => {
    expect(drawdown(mockupDraft(key))).toEqual(mockupGrid(key));
  });

  it("matches the library's version of the mockup weaves too", () => {
    for (const key of ["plain", "twill22", "twill31", "basket"] as const) {
      expect(drawdown(presetDraft(key))).toEqual(mockupGrid(key));
    }
  });

  it("draws a 2/2 twill stepping one end per pick (rising shed: lifted ends show warp)", () => {
    expect(ascii(drawdown(presetDraft("twill22", { ends: 8, picks: 4 })))).toEqual([
      "##..##..",
      ".##..##.",
      "..##..##",
      "#..##..#",
    ]);
  });

  it("draws plain weave as a checkerboard", () => {
    expect(ascii(drawdown(presetDraft("plain", { ends: 4, picks: 2 })))).toEqual(["#.#.", ".#.#"]);
  });

  it("lifts everything for a treadle tied to every shaft, nothing for an empty one", () => {
    const draft = { ...blankDraft({ shafts: 2, treadles: 2, ends: 3, picks: 2 }) };
    draft.threading = [0, 1, 0];
    draft.tieup = [[0, 1], []];
    draft.treadling = [0, 1];
    expect(ascii(drawdown(draft))).toEqual(["###", "..."]);
  });

  it("never lifts an end on no shaft or a pick with no treadle", () => {
    const draft = presetDraft("twill22", { ends: 4, picks: 4 });
    draft.threading[1] = null;
    draft.treadling[2] = null;
    const cells = drawdown(draft);
    expect(cells.map((row) => row[1])).toEqual([false, false, false, false]);
    expect(cells[2]).toEqual([false, false, false, false]);
  });

  it("treats a treadling past the tie-up as lifting nothing", () => {
    const draft = presetDraft("plain", { ends: 4, picks: 2 });
    draft.treadling = [7, 0];
    expect(ascii(drawdown(draft))).toEqual(["....", "#.#."]);
  });

  it("agrees with isLifted everywhere", () => {
    const draft = presetDraft("dobby");
    const cells = drawdown(draft);
    cells.forEach((row, j) => row.forEach((up, i) => expect(isLifted(draft, i, j)).toBe(up)));
    expect(isLifted(draft, 999, 0)).toBe(false);
  });

  it("handles empty drafts and a single thread", () => {
    expect(drawdown({ threading: [], tieup: [[0]], treadling: [0, 0] })).toEqual([[], []]);
    expect(drawdown({ threading: [0], tieup: [[0]], treadling: [] })).toEqual([]);
    expect(drawdown({ threading: [0], tieup: [[0]], treadling: [0] })).toEqual([[true]]);
  });

  it("computes the 400 x 400 maximum", () => {
    const cells = drawdown(presetDraft("satin8", { ends: 400, picks: 400 }));
    expect(cells).toHaveLength(400);
    expect(cells[0]).toHaveLength(400);
    expect(cells.flat().filter(Boolean)).toHaveLength((400 * 400) / 8);
  });
});

describe("drawdownColors", () => {
  it("shows the warp color where the warp is on top, the weft elsewhere (WeaveStudio.dc.html:131)", () => {
    const draft = mockupDraft("twill22");
    const colors = drawdownColors(draft);
    const cells = drawdown(draft);
    cells.forEach((row, j) =>
      row.forEach((up, i) => {
        const mockupWarp = i % 8 === 6 || i % 8 === 7 ? MADDER : INDIGO;
        expect(colors[j][i]).toBe(up ? mockupWarp : KORA);
      }),
    );
    // End 7 (index 6) is on shaft 2, lifted by treadles 1 and 2: picks 1 and 2 show madder.
    expect(colors.slice(0, 4).map((row) => row[6])).toEqual([KORA, MADDER, MADDER, KORA]);
  });

  it("repeats the weft sequence down the picks", () => {
    const draft = presetDraft("plain", {
      ends: 2,
      picks: 4,
      weft_colors: [{ hex: KORA, count: 1 }, { hex: MADDER, count: 1 }],
    });
    expect(weftColorAt(draft, 3)).toBe(MADDER);
    expect(warpColorAt({ warp_colors: [] }, 0)).toBe(INDIGO);
    expect(weftColorAt({ weft_colors: [] }, 0)).toBe(KORA);
    expect(drawdownColors(draft).map((row) => row[1])).toEqual([KORA, INDIGO, KORA, INDIGO]);
  });
});
