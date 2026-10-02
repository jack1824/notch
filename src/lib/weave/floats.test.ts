import { describe, expect, it } from "vitest";
import { blankDraft, setEnds, setPicks, straightDraw, toggleThreading } from "./draft";
import { drawdown, type Drawdown } from "./drawdown";
import { checkFloats, drawdownRepeat, floatCells, longestFloats } from "./floats";
import { presetDraft, WEAVE_PRESETS } from "./presets";
import { INDIGO, KORA, type Draft } from "./types";

// The mockup's float rule, verbatim (WeaveStudio.dc.html:137-141), for comparison.
function mockupMaxFloat(grid: boolean[][], ends: number, picks: number): number {
  let maxFloat = 0;
  for (let j = 0; j < picks; j++) {
    let run = 1;
    for (let i = 1; i < ends * 2; i++) {
      if (grid[j][i % ends] === grid[j][(i - 1) % ends]) {
        run++;
        maxFloat = Math.max(maxFloat, run);
      } else run = 1;
    }
  }
  for (let i = 0; i < ends; i++) {
    let run = 1;
    for (let j = 1; j < picks * 2; j++) {
      if (grid[j % picks][i] === grid[(j - 1) % picks][i]) {
        run++;
        maxFloat = Math.max(maxFloat, run);
      } else run = 1;
    }
  }
  return Math.min(maxFloat, 24);
}

/** The mockup's 24 x 24 straight-draw drafts (WeaveStudio.dc.html:105-113). */
function mockup24(shafts: number, tie: number[][], trd: (j: number) => number): Draft {
  return {
    shafts,
    treadles: tie.length,
    threading: straightDraw(24, shafts),
    tieup: tie,
    treadling: Array.from({ length: 24 }, (_, j) => trd(j)),
    warp_colors: [{ hex: INDIGO, count: 1 }],
    weft_colors: [{ hex: KORA, count: 1 }],
    epi: 40,
    ppi: 36,
  };
}

const fromAscii = (rows: string[]): Drawdown => rows.map((row) => [...row].map((c) => c === "#"));

describe("the mockup's numbers", () => {
  it("2/2 twill: 2 threads, within the limit, with the mockup's message", () => {
    const check = checkFloats(drawdown(presetDraft("twill22")));
    expect(check.longest).toBe(2);
    expect(check.title).toBe("Longest float: 2 threads");
    expect(check.ok).toBe(true);
    expect(check.level).toBe("ok");
    expect(check.message).toBe("Within the 7-thread limit, so the cloth will hold together well.");
  });

  it("3/1 twill: 3; basket: 2", () => {
    expect(checkFloats(drawdown(presetDraft("twill31"))).longest).toBe(3);
    expect(checkFloats(drawdown(presetDraft("basket"))).longest).toBe(2);
  });

  it("5-end satin cut at 24 ends, joined at the drawn edges as the mockup does: 8 threads and its warning", () => {
    const draft = mockup24(5, [[0], [2], [4], [1], [3]], (j) => j % 5);
    const cells = drawdown(draft);
    expect(mockupMaxFloat(cells, 24, 24)).toBe(8);
    const check = checkFloats(cells, { wrap: true });
    expect(check.longest).toBe(8);
    expect(check.ok).toBe(false);
    expect(check.level).toBe("warning");
    expect(check.title).toBe("Longest float: 8 threads");
    expect(check.message).toBe("Longer than 7 threads. Floats this long can snag; consider a tie-down.");
    // The float runs across the drawn edge: ends 21 to 24 then 1 to 4.
    expect(check.weft).toMatchObject({ thread: 2, start: 20, length: 8, side: "face", unbound: false });
  });

  it("the same 24 x 24 satin read around its 5-end repeat (the default): 4, no warning", () => {
    const cells = drawdown(mockup24(5, [[0], [2], [4], [1], [3]], (j) => j % 5));
    expect(drawdownRepeat(cells)).toEqual({ ends: 5, picks: 5 });
    const check = checkFloats(cells);
    expect(check.longest).toBe(4);
    expect(check.ok).toBe(true);
  });

  it("the same satin in whole repeats (the library's 25 ends): 4, so no warning", () => {
    const check = checkFloats(drawdown(presetDraft("satin5")));
    expect(check.longest).toBe(4);
    expect(check.ok).toBe(true);
  });

  it("plain weave: 1 thread (the mockup's script says 0, see floats.ts)", () => {
    const cells = drawdown(presetDraft("plain"));
    expect(mockupMaxFloat(cells, 24, 24)).toBe(0);
    const check = checkFloats(cells);
    expect(check.longest).toBe(1);
    expect(check.title).toBe("Longest float: 1 thread");
  });

  it("agrees with the mockup on random 24 x 24 drafts when joined at the drawn edges, apart from plain weave's 0", () => {
    let seed = 42;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let trial = 0; trial < 300; trial++) {
      const shafts = 2 + Math.floor(random() * 7);
      const treadles = 2 + Math.floor(random() * 9);
      const tie = Array.from({ length: treadles }, () =>
        Array.from({ length: shafts }, (_, s) => s).filter(() => random() < 0.5),
      );
      const draft: Draft = {
        ...mockup24(shafts, tie, () => 0),
        threading: Array.from({ length: 24 }, () => Math.floor(random() * shafts)),
        treadling: Array.from({ length: 24 }, () => Math.floor(random() * treadles)),
      };
      const cells = drawdown(draft);
      expect(checkFloats(cells, { wrap: true }).longest).toBe(Math.max(1, mockupMaxFloat(cells, 24, 24)));
    }
  });
});

describe("each library weave", () => {
  const expected: Record<string, number> = {
    plain: 1,
    twill21: 2,
    twill22: 2,
    twill31: 3,
    basket: 2,
    satin5: 4,
    satin8: 7,
    dobby: 3,
  };
  it.each(WEAVE_PRESETS.map((p) => p.id))("%s has its textbook float and passes the default limit", (id) => {
    const check = checkFloats(drawdown(presetDraft(id)));
    expect(check.longest).toBe(expected[id]);
    expect(check.ok).toBe(true);
    // At any size made of whole repeats, the float does not change.
    expect(checkFloats(drawdown(presetDraft(id, { ends: 100, picks: 60 }))).longest).toBe(expected[id]);
  });
});

describe("which float, and on which side", () => {
  it("3/1 twill: warp floats over 3 picks on the face, weft floats under 3 ends on the back", () => {
    const { warp, weft } = longestFloats(drawdown(presetDraft("twill31")));
    expect(warp).toMatchObject({ system: "warp", side: "face", length: 3 });
    expect(weft).toMatchObject({ system: "weft", side: "back", length: 3 });
  });

  it("8-end satin: 7 is fine at the default limit, warns at a limit of 6 (the limit is configurable)", () => {
    const cells = drawdown(presetDraft("satin8"));
    const { weft, warp } = longestFloats(cells);
    expect(weft).toMatchObject({ side: "face", length: 7 });
    expect(warp).toMatchObject({ side: "back", length: 7 });
    expect(checkFloats(cells).ok).toBe(true);
    const strict = checkFloats(cells, { limit: 6 });
    expect(strict.ok).toBe(false);
    expect(strict.message).toBe("Longer than 6 threads. Floats this long can snag; consider a tie-down.");
    expect(checkFloats(cells, { limit: 1 }).message).toContain("Longer than 1 thread.");
  });

  it("breaks ties by the lowest thread, then the earliest start", () => {
    const { warp, weft } = longestFloats(drawdown(presetDraft("twill22")));
    // End 1 is on shaft 1, lifted on picks 1, 4, 5, 8...: under picks 2 and 3 first.
    expect(warp).toMatchObject({ thread: 0, start: 1, length: 2, side: "back" });
    expect(weft).toMatchObject({ thread: 0, start: 0, length: 2, side: "back" });
  });

  it("reports the worst of the two, the warp on a tie", () => {
    const check = checkFloats(fromAscii(["#..", "#.#", "#.#", ".#."]), { wrap: false });
    expect(check.warp).toMatchObject({ thread: 0, length: 3, side: "face" });
    expect(check.weft).toMatchObject({ thread: 0, length: 2, side: "face" });
    expect(check.worst).toBe(check.warp);
  });
});

describe("wrapping", () => {
  it("joins the edges of a draft that is its own repeat (the default)", () => {
    // No row or column repeats inside the draft, so the draft is the repeat.
    const cells = fromAscii(["##..#", "..##.", "#..#."]);
    expect(drawdownRepeat(cells)).toEqual({ ends: 5, picks: 3 });
    // Row 1 is "##..#": the last end and the first two make a run of 3.
    const { weft, warp } = longestFloats(cells);
    expect(weft).toMatchObject({ thread: 0, start: 4, length: 3, side: "back", repeat: 5 });
    // Column 1 is "#.#": pick 3 and pick 1 join.
    expect(warp).toMatchObject({ thread: 0, start: 2, length: 2, repeat: 3 });
    expect(floatCells(weft!, 5, 3)).toEqual([
      [4, 0],
      [0, 0],
      [1, 0],
    ]);
    expect(floatCells(warp!, 5, 3)).toEqual([
      [0, 2],
      [0, 0],
    ]);
  });

  // Rows repeat every 2 picks and columns every 4 ends, both cut short.
  const cut = fromAscii(["##..#", "..##.", "##..#"]);

  it("reads a draft cut mid-repeat around its repeat, not its drawn edges", () => {
    expect(drawdownRepeat(cut)).toEqual({ ends: 4, picks: 2 });
    const { weft, warp } = longestFloats(cut);
    expect(weft).toMatchObject({ thread: 0, start: 0, length: 2, repeat: 4 });
    expect(warp).toMatchObject({ length: 1, repeat: 2 });
  });

  it("joins the drawn edges with wrap: true, as the mockup does", () => {
    const { weft, warp } = longestFloats(cut, { wrap: true });
    expect(weft).toMatchObject({ thread: 0, start: 4, length: 3, repeat: 5 });
    expect(warp).toMatchObject({ thread: 0, start: 2, length: 2, repeat: 3 });
  });

  it("measures a finished piece with wrap: false", () => {
    const { weft, warp } = longestFloats(cut, { wrap: false });
    expect(weft).toMatchObject({ thread: 0, start: 0, length: 2 });
    expect(warp).toMatchObject({ length: 1 });
  });

  it("finds the drawdown's repeat, cut short or not", () => {
    expect(drawdownRepeat([])).toEqual({ ends: 0, picks: 0 });
    expect(drawdownRepeat([[]])).toEqual({ ends: 0, picks: 0 });
    expect(drawdownRepeat([[true]])).toEqual({ ends: 1, picks: 1 });
    expect(drawdownRepeat(drawdown(presetDraft("twill22", { ends: 24, picks: 24 })))).toEqual({ ends: 4, picks: 4 });
    expect(drawdownRepeat(drawdown(setEnds(presetDraft("twill22"), 26)))).toEqual({ ends: 4, picks: 4 });
    // Plain weave on 4 shafts: shafts 1 and 3 lift together, so the cloth repeats every 2 ends.
    expect(drawdownRepeat(drawdown(presetDraft("plain")))).toEqual({ ends: 2, picks: 2 });
    expect(drawdownRepeat(drawdown(presetDraft("dobby")))).toEqual({ ends: 14, picks: 14 });
  });

  it("highlights a float that passes the drawn edge from the start of its repeat", () => {
    // A 5-end satin on 6 ends (end 6 is end 1 again), pick 1 lifting shaft 3: the weft floats
    // over ends 4, 5 and 6, then on over end 2 of the next repeat, which is not drawn. End 2
    // of the drawn repeat holds the same cell.
    const draft = { ...setEnds(presetDraft("satin5"), 6), treadling: [1, 2, 3, 4, 0] };
    const cells = drawdown(draft);
    expect(drawdownRepeat(cells)).toEqual({ ends: 5, picks: 5 });
    const { weft } = longestFloats(cells);
    expect(weft).toMatchObject({ thread: 0, start: 3, length: 4, side: "face", repeat: 5 });
    expect(floatCells(weft!, 6, 5)).toEqual([
      [3, 0],
      [4, 0],
      [5, 0],
      [1, 0],
    ]);
    for (const [end, pick] of floatCells(weft!, 6, 5)) expect(cells[pick][end]).toBe(false);
  });
});

describe("drafts cut mid-repeat by the ends and picks steppers", () => {
  it("reads the weave, not a float made up where the drawn edges meet", () => {
    // Joining the drawn edges gave 11, 8, 4, 4 and 2 here, and warned for both satins.
    const cases: [string, Draft, number][] = [
      ["8-end satin, 20 ends", setEnds(presetDraft("satin8"), 20), 7],
      ["5-end satin, 24 ends", setEnds(presetDraft("satin5"), 24), 4],
      ["2/2 twill, 26 ends", setEnds(presetDraft("twill22"), 26), 2],
      ["2/2 twill, 26 picks", setPicks(presetDraft("twill22"), 26), 2],
      ["plain weave, 25 ends", setEnds(presetDraft("plain"), 25), 1],
      ["8-end satin, 12 x 9", setPicks(setEnds(presetDraft("satin8"), 12), 9), 7],
    ];
    for (const [label, draft, expected] of cases) {
      const check = checkFloats(drawdown(draft));
      expect([label, check.longest, check.ok]).toEqual([label, expected, true]);
    }
    expect(checkFloats(drawdown(setEnds(presetDraft("satin8"), 20)), { wrap: true }).longest).toBe(11);
  });

  it("gives each library weave its own float at every size of one repeat or more", () => {
    const expected: Record<string, number> = { plain: 1, twill21: 2, twill22: 2, twill31: 3, basket: 2, satin5: 4, satin8: 7, dobby: 3 };
    for (const p of WEAVE_PRESETS) {
      const base = presetDraft(p.id);
      for (let ends = p.repeat.ends; ends <= 2 * p.repeat.ends + 2; ends++) {
        for (const picks of [p.repeat.picks, p.repeat.picks + 1, 2 * p.repeat.picks - 1, 2 * p.repeat.picks + 3]) {
          const check = checkFloats(drawdown(setPicks(setEnds(base, ends), picks)));
          expect([p.id, ends, picks, check.longest, check.ok]).toEqual([p.id, ends, picks, expected[p.id], true]);
        }
      }
    }
  });

  it("still finds a long float the student drew inside a cut draft", () => {
    // A 2/2 twill cut at 26 ends, with ends 7 and 8 moved to shaft 1: ends 5 to 10 are on
    // shafts 1, 2, 1, 1, 1, 2, so the picks lifting shafts 3 and 4 pass under all six.
    const draft = toggleThreading(toggleThreading(setEnds(presetDraft("twill22"), 26), 6, 0), 7, 0);
    const check = checkFloats(drawdown(draft));
    expect(check.longest).toBe(6);
    expect(check.weft).toMatchObject({ start: 4, length: 6 });
    expect(checkFloats(drawdown(draft), { limit: 5 }).ok).toBe(false);
    expect(checkFloats(drawdown(draft), { wrap: false }).longest).toBe(6);
  });

  it("does not double the turning pick of a point treadling written 1 2 3 4 3 2 1", () => {
    const draft: Draft = { ...presetDraft("twill22"), treadling: [0, 1, 2, 3, 2, 1, 0] };
    expect(drawdownRepeat(drawdown(draft)).picks).toBe(6);
    // A point twill floats 3 at its turns: end 2 passes under picks 3 to 5, and over picks
    // 6, 1 and 2 of the next repeat (a tie, so the earlier start is reported).
    expect(checkFloats(drawdown(draft)).warp).toMatchObject({ thread: 1, start: 2, length: 3, side: "back", repeat: 6 });
    // Joined at the drawn edges, picks 7 and 1 both use treadle 1, and the float grows to 4.
    expect(checkFloats(drawdown(draft), { wrap: true }).longest).toBe(4);
  });
});

describe("threads that never interlace", () => {
  it("flags an end on no shaft, with the end number from 1 and what to do", () => {
    const draft = presetDraft("twill22");
    draft.threading[4] = null;
    const check = checkFloats(drawdown(draft));
    expect(check.ok).toBe(false);
    expect(check.level).toBe("warning");
    expect(check.warp).toMatchObject({ thread: 4, length: 24, unbound: true, side: "back" });
    expect(check.worst).toBe(check.warp);
    expect(check.title).toBe("End 5 never crosses the weft");
    expect(check.message).toBe(
      "This end would hang loose in the cloth. Thread it on a shaft that lifts on some picks and not on others.",
    );
    expect(floatCells(check.worst!, 24, 24)).toEqual(Array.from({ length: 24 }, (_, j) => [4, j]));
  });

  it("flags a pick with no treadle", () => {
    const draft = presetDraft("twill22");
    draft.treadling[0] = null;
    const check = checkFloats(drawdown(draft));
    expect(check.weft).toMatchObject({ thread: 0, length: 24, unbound: true, side: "face" });
    expect(check.worst).toBe(check.weft);
    expect(check.title).toBe("Pick 1 never crosses the warp");
    expect(check.message).toBe("This pick would lie loose in the cloth. Give it a treadle that lifts some shafts but not all.");
  });

  it("points title, message and highlight at the loose thread even when another float is longer", () => {
    // 24 ends, 10 picks; end 4 on no shaft; treadle 2 lifts every shaft, so picks 2, 6 and 10
    // pass under all ends but end 4, a weft float of 23.
    const draft = setPicks(presetDraft("twill22"), 10);
    draft.threading[3] = null;
    draft.tieup[1] = [0, 1, 2, 3];
    const check = checkFloats(drawdown(draft));
    expect(check.weft).toMatchObject({ length: 23, unbound: false });
    expect(check.warp).toMatchObject({ thread: 3, length: 10, unbound: true });
    expect(check.longest).toBe(23);
    expect(check.worst).toBe(check.warp);
    expect(check.title).toBe("End 4 never crosses the weft");
    expect(check.message).toMatch(/^This end would hang loose/);
    expect(floatCells(check.worst!, 24, 10).every(([end]) => end === 3)).toBe(true);
  });

  it("names the longer loose thread when ends and picks both float loose", () => {
    const wide = checkFloats(drawdown(blankDraft({ ends: 30, picks: 12 })));
    expect(wide.title).toBe("Pick 1 never crosses the warp");
    expect(wide.worst).toMatchObject({ system: "weft", length: 30 });
    const square = checkFloats(drawdown(blankDraft()));
    expect(square.title).toBe("End 1 never crosses the weft");
  });

  it("flags a blank draft", () => {
    const check = checkFloats(drawdown(blankDraft()));
    expect(check.ok).toBe(false);
    expect(check.longest).toBe(24);
  });

  it("treats a single thread as never interlacing", () => {
    expect(longestFloats([[true]]).warp).toMatchObject({ length: 1, unbound: true });
    expect(checkFloats([[true]]).ok).toBe(false);
  });
});

describe("edges", () => {
  it("says there are no floats yet for an empty drawdown", () => {
    for (const cells of [[], [[]]]) {
      const check = checkFloats(cells);
      expect(check).toMatchObject({ longest: 0, ok: true, level: "ok", warp: null, weft: null, worst: null });
      expect(check.title).toBe("No floats yet");
    }
  });

  it("rejects a limit that is not a whole number of threads", () => {
    const cells = drawdown(presetDraft("plain"));
    expect(() => checkFloats(cells, { limit: 0 })).toThrow(RangeError);
    expect(() => checkFloats(cells, { limit: 2.5 })).toThrow(RangeError);
  });

  it("handles odd widths and the 400 x 400 maximum", () => {
    const odd = presetDraft("twill21", { ends: 7, picks: 5 });
    expect(odd.threading).toHaveLength(6);
    expect(checkFloats(drawdown(odd)).ok).toBe(true);
    const big = checkFloats(drawdown(presetDraft("dobby", { ends: 400, picks: 400 })));
    expect(big.longest).toBe(3);
  });

  it("uses no em dashes in its messages", () => {
    const messages = [
      checkFloats(drawdown(presetDraft("twill22"))).message,
      checkFloats(drawdown(presetDraft("twill22")), { limit: 1 }).message,
      checkFloats(drawdown(blankDraft())).message,
      checkFloats(drawdown(blankDraft())).title,
      checkFloats(drawdown({ ...blankDraft(), threading: straightDraw(24, 4) })).title,
      checkFloats([]).message,
    ];
    for (const message of messages) expect(message).not.toMatch(/—/);
  });
});
