import { describe, expect, it } from "vitest";
import { expandRuns } from "./colors";
import { blankDraft, draftProblems } from "./draft";
import { drawdown } from "./drawdown";
import { defaultDraft, presetDraft, WEAVE_PRESETS } from "./presets";
import { INDIGO, KORA, MADDER, type Draft, type NamedDraft } from "./types";
import { parseWif, wifFileName, writeWif, type WifImport } from "./wif";

const tiny: NamedDraft = {
  name: "Tiny plain",
  shafts: 2,
  treadles: 2,
  threading: [0, 1, 0, 1],
  tieup: [[0], [1]],
  treadling: [0, 1],
  warp_colors: [{ hex: INDIGO, count: 1 }],
  weft_colors: [{ hex: KORA, count: 1 }],
  epi: 40,
  ppi: 36,
};

function ok(result: WifImport) {
  if (!result.ok) throw new Error(`Expected a draft, got: ${result.error}`);
  return result;
}

/** Same cloth: structure, densities and the color of every thread. */
function expectSameCloth(a: Draft, b: Draft) {
  expect(b.shafts).toBe(a.shafts);
  expect(b.treadles).toBe(a.treadles);
  expect(b.threading).toEqual(a.threading);
  expect(b.tieup).toEqual(a.tieup);
  expect(b.treadling).toEqual(a.treadling);
  expect(b.epi).toBe(a.epi);
  expect(b.ppi).toBe(a.ppi);
  expect(expandRuns(b.warp_colors, b.threading.length, KORA)).toEqual(expandRuns(a.warp_colors, a.threading.length, KORA));
  expect(expandRuns(b.weft_colors, b.treadling.length, KORA)).toEqual(expandRuns(a.weft_colors, a.treadling.length, KORA));
}

/** A WIF file from sections, LF line ends, with [WIF] and [CONTENTS] filled in. */
function wif(sections: Record<string, string[]>, contents = Object.keys(sections)): string {
  const head = [
    "[WIF]",
    "Version=1.1",
    "Date=April 20, 1997",
    "Developers=wif@mhsoft.com",
    "Source Program=Test",
    "",
    "[CONTENTS]",
    ...contents.map((name) => `${name}=true`),
  ];
  const body = Object.entries(sections).flatMap(([name, lines]) => ["", `[${name}]`, ...lines]);
  return [...head, ...body].join("\n");
}

const numbered = (values: (number | string)[]) => values.map((v, k) => `${k + 1}=${v}`);

describe("writeWif", () => {
  it("writes the WIF 1.1 text exactly", () => {
    const expected = [
      "[WIF]",
      "Version=1.1",
      "Date=April 20, 1997",
      "Developers=wif@mhsoft.com",
      "Source Program=Notch",
      "Source Version=1.0",
      "",
      "[CONTENTS]",
      "COLOR PALETTE=true",
      "TEXT=true",
      "WEAVING=true",
      "WARP=true",
      "WEFT=true",
      "COLOR TABLE=true",
      "THREADING=true",
      "TIEUP=true",
      "TREADLING=true",
      "WARP COLORS=true",
      "WEFT COLORS=true",
      "",
      "[COLOR PALETTE]",
      "Entries=2",
      "Range=0,255",
      "",
      "[TEXT]",
      "Title=Tiny plain",
      "",
      "[WEAVING]",
      "Shafts=2",
      "Treadles=2",
      "Rising Shed=true",
      "",
      "[WARP]",
      "Threads=4",
      "Color=1",
      "Units=Inches",
      "Spacing=0.025",
      "",
      "[WEFT]",
      "Threads=2",
      "Color=2",
      "Units=Inches",
      "Spacing=0.02777778",
      "",
      "[COLOR TABLE]",
      "1=46,58,135",
      "2=230,220,200",
      "",
      "[THREADING]",
      "1=1",
      "2=2",
      "3=1",
      "4=2",
      "",
      "[TIEUP]",
      "1=1",
      "2=2",
      "",
      "[TREADLING]",
      "1=1",
      "2=2",
      "",
      "[WARP COLORS]",
      "1=1",
      "2=1",
      "3=1",
      "4=1",
      "",
      "[WEFT COLORS]",
      "1=2",
      "2=2",
      "",
    ].join("\r\n");
    expect(writeWif(tiny)).toBe(expected);
  });

  it("lists every section it writes in [CONTENTS], and only those", () => {
    const text = writeWif({ ...presetDraft("twill22"), name: "" });
    const sections = [...text.matchAll(/^\[(.+)\]\r$/gm)].map((m) => m[1]);
    const contents = text.split("[CONTENTS]\r\n")[1].split("\r\n\r\n")[0].split("\r\n");
    expect(sections.slice(0, 2)).toEqual(["WIF", "CONTENTS"]);
    expect(contents).toEqual(sections.slice(2).map((name) => `${name}=true`));
    expect(sections).not.toContain("TEXT");
  });

  it("writes the stripe as a color per end, and leaves out unused cells", () => {
    const draft = presetDraft("twill22", { ends: 8, picks: 4 });
    draft.threading[2] = null;
    draft.treadling[3] = null;
    draft.tieup[1] = [];
    const text = writeWif(draft);
    expect(text).toContain("[COLOR TABLE]\r\n1=46,58,135\r\n2=142,51,40\r\n3=230,220,200\r\n");
    expect(text).toContain("[WARP COLORS]\r\n1=1\r\n2=1\r\n3=1\r\n4=1\r\n5=1\r\n6=1\r\n7=2\r\n8=2\r\n");
    expect(text).toContain("[THREADING]\r\n1=1\r\n2=2\r\n4=4\r\n");
    expect(text).toContain("[TIEUP]\r\n1=1,2\r\n3=3,4\r\n4=1,4\r\n");
    expect(text).toContain("[TREADLING]\r\n1=1\r\n2=2\r\n3=3\r\n\r\n");
  });

  it("keeps the title on one line and adds an author when given", () => {
    const text = writeWif({ ...tiny, name: "  Kora\r\ntwill " }, { author: "Aditi Rao" });
    expect(text).toContain("[TEXT]\r\nTitle=Kora twill\r\nAuthor=Aditi Rao\r\n");
  });

  it("refuses a draft that is not valid", () => {
    expect(() => writeWif({ ...tiny, shafts: 9 })).toThrow("This draft cannot be exported yet. Use 2 to 8 shafts.");
    expect(() => writeWif({ ...tiny, threading: [] })).toThrow(RangeError);
  });
});

describe("round trip", () => {
  it.each(WEAVE_PRESETS.map((p) => p.id))("%s comes back as the same cloth", (id) => {
    const draft = presetDraft(id);
    const result = ok(parseWif(writeWif(draft)));
    expect(result.warnings).toEqual([]);
    expect(result.draft.name).toBe(draft.name);
    expectSameCloth(draft, result.draft);
    expect(result.draft.warp_colors).toEqual(draft.warp_colors);
    expect(draftProblems(result.draft)).toEqual([]);
  });

  it("keeps unthreaded ends, empty picks, untied treadles and unused shafts", () => {
    const draft: NamedDraft = {
      ...presetDraft("twill22", { ends: 8, picks: 4 }),
      shafts: 8,
      treadles: 6,
      tieup: [[0, 1], [], [2, 3], [0, 3], [], []],
    };
    draft.threading[0] = null;
    draft.treadling[2] = null;
    const result = ok(parseWif(writeWif(draft)));
    expect(result.warnings).toEqual([]);
    expectSameCloth(draft, result.draft);
  });

  it("reopens a draft with no treadled pick: a blank draft, or one with its treadling cleared", () => {
    const blank = blankDraft();
    const result = ok(parseWif(writeWif(blank)));
    expect(result.warnings).toEqual([]);
    expectSameCloth(blank, result.draft);
    expect(result.draft.treadling).toEqual(Array.from({ length: 24 }, () => null));
    expect(draftProblems(result.draft)).toEqual([]);

    const cleared = { ...defaultDraft(), treadling: defaultDraft().treadling.map(() => null) };
    const back = ok(parseWif(writeWif(cleared)));
    expect(back.warnings).toEqual([]);
    expectSameCloth(cleared, back.draft);

    // A sinking-shed file with nothing treadled keeps its tie-up, flipped.
    const sinking = ok(
      parseWif(
        wif({
          WEAVING: ["Shafts=4", "Treadles=2"],
          WARP: ["Threads=4"],
          WEFT: ["Threads=3"],
          THREADING: numbered([1, 2, 3, 4]),
          TIEUP: ["1=1,2", "2=3,4"],
          TREADLING: [],
        }),
      ),
    );
    expect(sinking.draft).toMatchObject({ treadles: 2, tieup: [[2, 3], [0, 1]], treadling: [null, null, null] });
  });

  it("keeps any whole EPI and PPI from 1 to 500", () => {
    for (const [epi, ppi] of [
      [1, 500],
      [37, 41],
      [499, 3],
      [120, 96],
    ]) {
      const result = ok(parseWif(writeWif({ ...tiny, epi, ppi })));
      expect([result.draft.epi, result.draft.ppi]).toEqual([epi, ppi]);
    }
  });

  it("keeps odd colors, odd sizes and 400 x 400", () => {
    const draft = presetDraft("dobby", {
      ends: 400,
      picks: 400,
      warp_colors: [
        { hex: "#010203", count: 3 },
        { hex: MADDER, count: 5 },
        { hex: "#FFFFFF", count: 1 },
      ],
      weft_colors: [
        { hex: "#000000", count: 7 },
        { hex: KORA, count: 2 },
      ],
    });
    const result = ok(parseWif(writeWif(draft)));
    expectSameCloth(draft, result.draft);
    const one: NamedDraft = { ...tiny, threading: [1], treadling: [0] };
    expectSameCloth(one, ok(parseWif(writeWif(one))).draft);
  });
});

describe("parseWif: the spec's reading rules", () => {
  it("ignores case, order, comments, blank lines and line-end style", () => {
    const text = [
      "﻿; exported for a test",
      "[treadling]",
      "1=1 ; first pick",
      "2=2",
      "[Weaving]",
      "RISING SHED=Yes ; rising",
      "shafts=2",
      "Treadles = 2",
      "[contents]",
      "Weaving=1",
      "threading=on",
      "TieUp=true",
      "Treadling=yes",
      "warp=true",
      "weft=true",
      "[wif]",
      "version=1.1",
      "[THREADING]",
      "4=2",
      "1=1",
      "3=1",
      "2=2",
      "[TIEUP]",
      "2=2",
      "1=1",
      "[WARP]",
      "Threads=4",
      "[WEFT]",
      "Threads=2",
    ];
    for (const eol of ["\n", "\r\n", "\r"]) {
      const result = ok(parseWif(text.join(eol)));
      expect(result.warnings).toEqual([]);
      expect(result.draft).toMatchObject({
        shafts: 2,
        treadles: 2,
        threading: [0, 1, 0, 1],
        tieup: [[0], [1]],
        treadling: [0, 1],
        name: "Imported draft",
        epi: 40,
        ppi: 36,
      });
    }
  });

  it("fills sparse data from the defaults in [WARP] and [WEFT]", () => {
    const result = ok(
      parseWif(
        wif({
          WEAVING: ["Shafts=2", "Treadles=2", "Rising Shed=true"],
          WARP: ["Threads=6", "Color=1"],
          WEFT: ["Threads=2", "Color=3"],
          "COLOR PALETTE": ["Entries=3", "Range=0,255"],
          "COLOR TABLE": ["1=46,58,135", "2=142,51,40", "3=230,220,200"],
          THREADING: numbered([1, 2, 1, 2, 1, 2]),
          TIEUP: ["1=1", "2=2"],
          TREADLING: ["1=1", "2=2"],
          "WARP COLORS": ["5=2", "6=2"],
        }),
      ),
    );
    expect(result.draft.warp_colors).toEqual([
      { hex: INDIGO, count: 4 },
      { hex: MADDER, count: 2 },
    ]);
    expect(result.draft.weft_colors).toEqual([{ hex: KORA, count: 1 }]);
  });

  it("reads a missing Rising Shed as false (a sinking shed) and flips the tie-up", () => {
    // Sinking shed: treadle 1 sinks shaft 2, so shaft 1 rises; the cloth is plain weave.
    const sections = {
      WEAVING: ["Shafts=2", "Treadles=2"],
      WARP: ["Threads=4"],
      WEFT: ["Threads=2"],
      THREADING: numbered([1, 2, 1, 2]),
      TIEUP: ["1=2", "2=1"],
      TREADLING: ["1=1", "2=2"],
    };
    const result = ok(parseWif(wif(sections)));
    expect(result.draft.tieup).toEqual([[0], [1]]);
    expect(drawdown(result.draft)).toEqual(drawdown(tiny));
    expect(result.warnings).toEqual([
      "This draft was made for a sinking shed. It was turned into a rising shed, so the cloth looks the same.",
    ]);
    const explicit = ok(parseWif(wif({ ...sections, WEAVING: ["Shafts=2", "Treadles=2", "Rising Shed=no"] })));
    expect(explicit.draft.tieup).toEqual([[0], [1]]);
  });

  it("leaves an untied, unused treadle empty in a sinking shed, but not one a pick presses", () => {
    const result = ok(
      parseWif(
        wif({
          WEAVING: ["Shafts=2", "Treadles=4", "Rising Shed=false"],
          THREADING: numbered([1, 2]),
          TIEUP: ["1=2", "2=1", "4=0"],
          TREADLING: ["1=1", "2=2", "3=3"],
        }),
      ),
    );
    // Treadle 3 has no tie-up but pick 3 presses it: nothing sinks, so both shafts rise.
    expect(result.draft.tieup).toEqual([[0], [1], [0, 1], []]);
  });

  it("gives the same cloth for a draft written rising and the same draft written sinking", () => {
    const draft = presetDraft("twill31", { ends: 12, picks: 12 });
    const rising = writeWif(draft);
    const sinking = rising
      .replace("Rising Shed=true", "Rising Shed=false")
      .replace(/\[TIEUP\]\r\n[\s\S]*?\r\n\r\n/, () => {
        const lines = draft.tieup.map(
          (lifts, t) => `${t + 1}=${[0, 1, 2, 3].filter((s) => !lifts.includes(s)).map((s) => s + 1).join(",")}`,
        );
        return `[TIEUP]\r\n${lines.join("\r\n")}\r\n\r\n`;
      });
    expect(sinking).not.toBe(rising);
    expect(drawdown(ok(parseWif(sinking)).draft)).toEqual(drawdown(draft));
  });

  it("only reads sections [CONTENTS] does not mark false", () => {
    const sections = {
      WEAVING: ["Shafts=2", "Treadles=2", "Rising Shed=true"],
      WARP: ["Threads=2"],
      WEFT: ["Threads=1"],
      THREADING: ["1=1", "2=2"],
      TIEUP: ["1=1"],
      TREADLING: ["1=1"],
      TEXT: ["Title=Hidden"],
    };
    const text = wif(sections, Object.keys(sections).filter((name) => name !== "TEXT")).replace(
      "[CONTENTS]",
      "[CONTENTS]\nTEXT=false",
    );
    expect(ok(parseWif(text)).draft.name).toBe("Imported draft");
    // Present but left out of [CONTENTS]: still read, since writers forget.
    expect(ok(parseWif(wif(sections, Object.keys(sections).filter((name) => name !== "TEXT")))).draft.name).toBe("Hidden");
  });

  it("scales other palette ranges to 0-255", () => {
    const base = {
      WEAVING: ["Shafts=2", "Treadles=2", "Rising Shed=true"],
      WARP: ["Threads=2", "Color=1"],
      WEFT: ["Threads=2", "Color=2"],
      THREADING: ["1=1", "2=2"],
      TIEUP: ["1=1", "2=2"],
      TREADLING: ["1=1", "2=2"],
    };
    const thousand = ok(
      parseWif(wif({ ...base, "COLOR PALETTE": ["Entries=2", "Range=0,999"], "COLOR TABLE": ["1=999,0,500", "2=0,999,999"] })),
    );
    expect(thousand.draft.warp_colors).toEqual([{ hex: "#FF0080", count: 1 }]);
    expect(thousand.draft.weft_colors).toEqual([{ hex: "#00FFFF", count: 1 }]);
    const wide = ok(
      parseWif(wif({ ...base, "COLOR PALETTE": ["Entries=2", "Range=0,65535"], "COLOR TABLE": ["1=11822,14906,34695", "2=0,0,0"] })),
    );
    expect(wide.draft.warp_colors).toEqual([{ hex: INDIGO, count: 1 }]);
  });

  it("uses the RGB in [WARP] Color when there is no color table, and defaults without either", () => {
    const result = ok(
      parseWif(
        wif({
          WEAVING: ["Shafts=2", "Treadles=2", "Rising Shed=true"],
          WARP: ["Threads=2", "Color=1,142,51,40"],
          WEFT: ["Threads=2"],
          THREADING: ["1=1", "2=2"],
          TIEUP: ["1=1", "2=2"],
          TREADLING: ["1=1", "2=2"],
        }),
      ),
    );
    expect(result.draft.warp_colors).toEqual([{ hex: MADDER, count: 1 }]);
    expect(result.draft.weft_colors).toEqual([{ hex: KORA, count: 1 }]);
  });

  it("reads spacing in inches, centimeters and decipoints", () => {
    const base = {
      WEAVING: ["Shafts=2", "Treadles=2", "Rising Shed=true"],
      THREADING: ["1=1", "2=2"],
      TIEUP: ["1=1", "2=2"],
      TREADLING: ["1=1", "2=2"],
    };
    const read = (warp: string[], weft: string[]) => ok(parseWif(wif({ ...base, WARP: ["Threads=2", ...warp], WEFT: ["Threads=2", ...weft] }))).draft;
    expect(read(["Units=Centimeters", "Spacing=0.0635"], ["Units=decipoints", "Spacing=20"])).toMatchObject({ epi: 40, ppi: 36 });
    expect(read(["Units=Inches", "Spacing=0.0833"], ["Units=inches", "Spacing=0.1"])).toMatchObject({ epi: 12, ppi: 10 });
    // No units, or a spacing of 0: the studio's defaults.
    expect(read(["Spacing=0.1"], ["Units=Inches", "Spacing=0"])).toMatchObject({ epi: 40, ppi: 36 });
  });

  it("opens an EPI or PPI outside 1 to 500 at the nearest it takes, and says so", () => {
    const base = {
      WEAVING: ["Shafts=2", "Treadles=2", "Rising Shed=true"],
      THREADING: ["1=1", "2=2"],
      TIEUP: ["1=1", "2=2"],
      TREADLING: ["1=1", "2=2"],
    };
    const read = (warp: string[], weft: string[]) =>
      ok(parseWif(wif({ ...base, WARP: ["Threads=2", ...warp], WEFT: ["Threads=2", ...weft] })));
    const dense = read(["Units=Inches", "Spacing=0.0001"], ["Units=Centimeters", "Spacing=0.001"]);
    expect([dense.draft.epi, dense.draft.ppi]).toEqual([500, 500]);
    expect(dense.warnings).toEqual([
      "This draft has 10000 ends per inch, more than the studio takes. It opens with 500, so set the ends per inch you need.",
      "This draft has 2540 picks per inch, more than the studio takes. It opens with 500, so set the picks per inch you need.",
    ]);
    const sparse = read(["Units=Inches", "Spacing=4"], ["Units=Inches", "Spacing=2"]);
    // 0.5 picks per inch rounds to 1, which the studio takes; 0.25 ends per inch does not.
    expect([sparse.draft.epi, sparse.draft.ppi]).toEqual([1, 1]);
    expect(sparse.warnings).toEqual([
      "This draft has 0.25 ends per inch, fewer than the studio takes. It opens with 1, so set the ends per inch you need.",
    ]);
    // At the edges, and rounding within them, nothing to say.
    expect(read(["Units=Inches", "Spacing=0.002"], ["Units=Inches", "Spacing=0.0333"]).warnings).toEqual([]);
    for (const message of [...dense.warnings, ...sparse.warnings]) expect(message).not.toMatch(/—/);
  });

  it("joins multi-line titles", () => {
    const result = ok(
      parseWif(
        wif({
          TEXT: ["Title=Monsoon//rib study"],
          WEAVING: ["Shafts=2", "Treadles=2", "Rising Shed=true"],
          THREADING: ["1=1", "2=2"],
          TIEUP: ["1=1", "2=2"],
          TREADLING: ["1=1", "2=2"],
        }),
      ),
    );
    expect(result.draft.name).toBe("Monsoon rib study");
    // No [WARP] or [WEFT] counts: taken from the data.
    expect(result.draft.threading).toHaveLength(2);
    expect(result.draft.treadling).toHaveLength(2);
  });
});

describe("parseWif: what other loom software writes", () => {
  it("turns a liftplan into a tie-up and treadling, one treadle per different lift", () => {
    const result = ok(
      parseWif(
        wif({
          WEAVING: ["Shafts=4", "Treadles=0", "Rising Shed=true"],
          WARP: ["Threads=8"],
          WEFT: ["Threads=4"],
          THREADING: numbered([1, 2, 3, 4, 1, 2, 3, 4]),
          LIFTPLAN: ["1=1,2", "2=2,3", "3=1,2", "4=0"],
        }),
      ),
    );
    expect(result.draft.tieup).toEqual([[0, 1], [1, 2]]);
    expect(result.draft.treadling).toEqual([0, 1, 0, null]);
    expect(result.draft.treadles).toBe(2);
    expect(result.warnings).toEqual([
      "This draft lifts shafts directly (a liftplan), so each different lift became a treadle.",
    ]);
  });

  it("prefers the treadling when a file has both", () => {
    const result = ok(
      parseWif(
        wif({
          WEAVING: ["Shafts=2", "Treadles=2", "Rising Shed=true"],
          THREADING: ["1=1", "2=2"],
          TIEUP: ["1=1", "2=2"],
          TREADLING: ["1=2", "2=1"],
          LIFTPLAN: ["1=1", "2=1"],
        }),
      ),
    );
    expect(result.draft.treadling).toEqual([1, 0]);
  });

  it("refuses a liftplan with more than 10 different lifts", () => {
    const lifts = ["1", "2", "3", "4", "5", "6", "7", "8", "1,2", "2,3", "3,4"];
    const result = parseWif(
      wif({
        WEAVING: ["Shafts=8", "Treadles=0", "Rising Shed=true"],
        THREADING: numbered([1, 2, 3, 4, 5, 6, 7, 8]),
        LIFTPLAN: numbered(lifts),
      }),
    );
    expect(result).toEqual({
      ok: false,
      error:
        "This draft needs 11 different lifts, more than the 10 treadles the studio works with for now. Choose a draft with 10 treadles or fewer.",
    });
  });

  it("combines treadles pressed together on one pick", () => {
    const result = ok(
      parseWif(
        wif({
          WEAVING: ["Shafts=4", "Treadles=4", "Rising Shed=true"],
          THREADING: numbered([1, 2, 3, 4]),
          TIEUP: ["1=1", "2=2", "3=3", "4=4"],
          TREADLING: ["1=1,3", "2=2", "3=2,4", "4=1,3"],
        }),
      ),
    );
    expect(result.draft.tieup).toEqual([[0, 2], [1], [1, 3]]);
    expect(result.draft.treadling).toEqual([0, 1, 2, 0]);
    expect(result.draft.treadles).toBe(3);
    expect(result.warnings).toEqual(["Some picks pressed more than one treadle. Each combination became a treadle of its own."]);
    expect(drawdown(result.draft).map((row) => row.map(Number).join(""))).toEqual(["1010", "0100", "0101", "1010"]);
  });

  it("combines sinking-shed treadles pressed together: shafts rise only if no pressed treadle sinks them", () => {
    const result = ok(
      parseWif(
        wif({
          WEAVING: ["Shafts=3", "Treadles=2", "Rising Shed=false"],
          THREADING: numbered([1, 2, 3]),
          TIEUP: ["1=1", "2=2"],
          TREADLING: ["1=1,2", "2=1"],
        }),
      ),
    );
    expect(drawdown(result.draft).map((row) => row.map(Number).join(""))).toEqual(["001", "011"]);
  });

  it("merges treadles with the same tie-up when a draft has more than 10", () => {
    const tieup = numbered(["1", "2", "1", "2", "1", "2", "1", "2", "1", "2", "1", "2"]);
    const result = ok(
      parseWif(
        wif({
          WEAVING: ["Shafts=2", "Treadles=12", "Rising Shed=true"],
          THREADING: ["1=1", "2=2"],
          TIEUP: tieup,
          TREADLING: numbered([1, 12, 3, 4]),
        }),
      ),
    );
    expect(result.draft.treadles).toBe(2);
    expect(result.draft.treadling).toEqual([0, 1, 0, 1]);
    expect(result.warnings).toEqual(["This draft used 12 treadles, so treadles that lift the same shafts were combined."]);
  });

  it("drops unused treadles past 10 without merging", () => {
    const result = ok(
      parseWif(
        wif({
          WEAVING: ["Shafts=2", "Treadles=16", "Rising Shed=true"],
          THREADING: ["1=1", "2=2"],
          TIEUP: ["1=1", "2=2", "16=1,2"],
          TREADLING: ["1=1", "2=2"],
        }),
      ),
    );
    expect(result.draft.treadles).toBe(2);
    expect(result.draft.tieup).toEqual([[0], [1]]);
    expect(result.warnings).toEqual(["This draft was set up for 16 treadles but uses 2, so it opens with 2."]);
  });

  it("keeps the first shaft of an end on two shafts, and says so", () => {
    const result = ok(
      parseWif(
        wif({
          WEAVING: ["Shafts=4", "Treadles=2", "Rising Shed=true"],
          THREADING: ["1=1,3", "2=2"],
          TIEUP: ["1=1", "2=2"],
          TREADLING: ["1=1", "2=2"],
        }),
      ),
    );
    expect(result.draft.threading).toEqual([0, 1]);
    expect(result.warnings).toEqual([
      "Some ends were threaded on more than one shaft. Each kept only its first shaft, so check the drawdown.",
    ]);
  });
});

describe("parseWif: a file from another program", () => {
  // What pyweaving's writer (Python's ConfigParser) produces: "key = value" with spaces,
  // Python booleans, empty lines for untied treadles, no spacing, and sections in its own order.
  const pyweaving = (weft: string[], weaving: string[]) =>
    [
      "[CONTENTS]",
      "WEAVING = 1",
      "TEXT = 1",
      "COLOR TABLE = 1",
      "COLOR PALETTE = 1",
      "WARP = 1",
      "WARP COLORS = 1",
      "WEFT = 1",
      "WEFT COLORS = 1",
      "THREADING = 1",
      weft[0],
      ...(weft[0].startsWith("TREADLING") ? ["TIEUP = 1"] : []),
      "",
      "[WIF]",
      "Date = April 20, 1997",
      "Version = 1.1",
      "Developers = storborg@gmail.com",
      "Source Program = PyWeaving",
      "Source Version = 0.0.8",
      "",
      "[WEAVING]",
      ...weaving,
      "",
      "[TEXT]",
      "Title = Kora twill",
      "Author = None",
      "",
      "[COLOR TABLE]",
      "1 = 230,220,200",
      "2 = 46,58,135",
      "",
      "[COLOR PALETTE]",
      "Form = RGB",
      "Range = 0,255",
      "",
      "[WARP]",
      "Threads = 8",
      "Units = Inches",
      "",
      "[WARP COLORS]",
      ...numbered([2, 2, 2, 2, 2, 2, 2, 2]).map((line) => line.replace("=", " = ")),
      "",
      "[WEFT]",
      "Threads = 4",
      "Units = Inches",
      "",
      "[WEFT COLORS]",
      ...numbered([1, 1, 1, 1]).map((line) => line.replace("=", " = ")),
      "",
      "[THREADING]",
      ...numbered([1, 2, 3, 4, 1, 2, 3, 4]).map((line) => line.replace("=", " = ")),
      "",
      ...weft.slice(1),
      "",
    ].join("\n");

  const expected = presetDraft("twill22", { ends: 8, picks: 4, warp_colors: [{ hex: INDIGO, count: 1 }] });

  it("reads its treadled draft", () => {
    const text = pyweaving(
      [
        "TREADLING = 1",
        "[TREADLING]",
        "1 = 1",
        "2 = 2",
        "3 = 3",
        "4 = 4",
        "",
        "[TIEUP]",
        "1 = 1,2",
        "2 = 2,3",
        "3 = 3,4",
        "4 = 4,1",
        "5 = ",
      ],
      ["Rising Shed = True", "Shafts = 4", "Treadles = 5"],
    );
    const result = ok(parseWif(text));
    expect(result.warnings).toEqual([]);
    expect(result.draft.name).toBe("Kora twill");
    expect(result.draft.treadles).toBe(5);
    expect(result.draft.tieup[4]).toEqual([]);
    expect(drawdown(result.draft)).toEqual(drawdown(expected));
    expect(result.draft.warp_colors).toEqual([{ hex: INDIGO, count: 1 }]);
    expect(result.draft.weft_colors).toEqual([{ hex: KORA, count: 1 }]);
    expect([result.draft.epi, result.draft.ppi]).toEqual([40, 36]);
  });

  it("reads its liftplan draft (Treadles = 0)", () => {
    const text = pyweaving(
      ["LIFTPLAN = 1", "[LIFTPLAN]", "1 = 1,2", "2 = 2,3", "3 = 3,4", "4 = 4,1"],
      ["Rising Shed = True", "Shafts = 4", "Treadles = 0"],
    );
    const result = ok(parseWif(text));
    expect(result.draft.treadles).toBe(4);
    expect(drawdown(result.draft)).toEqual(drawdown(expected));
  });
});

describe("parseWif: limits and broken files", () => {
  const base = {
    WEAVING: ["Shafts=4", "Treadles=2", "Rising Shed=true"],
    TIEUP: ["1=1,3", "2=2,4"],
    TREADLING: ["1=1", "2=2"],
  };

  it("refuses ends on more than 8 shafts", () => {
    const result = parseWif(
      wif({ ...base, WEAVING: ["Shafts=12", "Treadles=2", "Rising Shed=true"], THREADING: numbered([1, 12]) }),
    );
    expect(result).toEqual({
      ok: false,
      error:
        "This draft threads ends on 12 shafts. The studio works with up to 8 for now, so choose a draft with 8 shafts or fewer.",
    });
  });

  it("opens a draft set up for more shafts than it threads", () => {
    const result = ok(
      parseWif(wif({ ...base, WEAVING: ["Shafts=16", "Treadles=2", "Rising Shed=true"], THREADING: numbered([1, 2, 3, 4]) })),
    );
    expect(result.draft.shafts).toBe(4);
    expect(result.warnings).toEqual(["This draft was set up for 16 shafts but uses 4, so it opens with 4."]);
  });

  it("cuts drafts over 400 ends or picks, and says so", () => {
    const result = ok(
      parseWif(
        wif({
          ...base,
          WARP: ["Threads=640"],
          WEFT: ["Threads=500"],
          THREADING: numbered(Array.from({ length: 640 }, (_, i) => (i % 4) + 1)),
          TREADLING: numbered(Array.from({ length: 500 }, (_, j) => (j % 2) + 1)),
        }),
      ),
    );
    expect(result.draft.threading).toHaveLength(400);
    expect(result.draft.treadling).toHaveLength(400);
    expect(result.warnings).toEqual([
      "This draft has 640 ends. The first 400 came in, the most the studio takes for now.",
      "This draft has 500 picks. The first 400 came in, the most the studio takes for now.",
    ]);
  });

  it("skips lines it cannot read, and counts them", () => {
    const result = ok(
      parseWif(wif({ ...base, THREADING: ["1=1", "2=two", "x=3", "0=1", "3=3", "4=4,", "no equals"] })),
    );
    expect(result.draft.threading).toEqual([0, null, 2]);
    expect(result.warnings).toEqual(["4 lines in the file could not be read and were skipped."]);
  });

  it("explains files it cannot use", () => {
    expect(parseWif("")).toEqual({ ok: false, error: "This file is empty. Choose a .wif file saved from loom software." });
    expect(parseWif("hello\nworld")).toEqual({
      ok: false,
      error: "This is not a WIF weaving file. Choose a .wif file saved from loom software.",
    });
    expect(parseWif(wif({ WEAVING: ["Shafts=2", "Treadles=2"] }))).toEqual({
      ok: false,
      error: "This file has no warp ends. Save the draft again with its threading.",
    });
    expect(parseWif(wif({ THREADING: ["1=1"], TIEUP: ["1=1"] }))).toEqual({
      ok: false,
      error: "This file has no treadling or liftplan, so there is no cloth to draw. Save the draft again with its treadling.",
    });
  });

  it("opens a file with picks but no treadling with the picks empty, and says so", () => {
    const result = ok(
      parseWif(
        wif({
          WEAVING: ["Shafts=2", "Treadles=2", "Rising Shed=true"],
          WEFT: ["Threads=6"],
          THREADING: ["1=1", "2=2"],
          TIEUP: ["1=1", "2=2"],
        }),
      ),
    );
    expect(result.draft.treadling).toEqual([null, null, null, null, null, null]);
    expect(result.draft.tieup).toEqual([[0], [1]]);
    expect(result.warnings).toEqual([
      "This file has no treadling, so the drawdown starts empty. Choose a treadle for each pick in the treadling grid.",
    ]);
    expect(draftProblems(result.draft)).toEqual([]);
  });

  it("writes every message as plain sentences without em dashes", () => {
    const messages = [
      parseWif(""),
      parseWif("x"),
      parseWif(wif({ THREADING: ["1=1"] })),
      parseWif(wif({ ...base, WEAVING: ["Shafts=12"], THREADING: numbered([12]) })),
    ].map((r) => (r.ok ? "" : r.error));
    for (const message of messages) {
      expect(message).not.toMatch(/—/);
      expect(message).toMatch(/^[A-Z].*\.$/);
    }
  });

  it("brings in a valid draft from any readable file", () => {
    const result = ok(parseWif(wif({ ...base, WEAVING: ["Shafts=1", "Treadles=1"], THREADING: ["1=1"], TREADLING: ["1=1"] })));
    expect(draftProblems(result.draft)).toEqual([]);
    expect(result.draft.shafts).toBe(2);
    expect(result.draft.treadles).toBe(2);
  });
});

describe("wifFileName", () => {
  it("makes a plain file name", () => {
    expect(wifFileName("Kora twill")).toBe("kora-twill.wif");
    expect(wifFileName("  Monsoon / rib, v2! ")).toBe("monsoon-rib-v2.wif");
    expect(wifFileName("Café crêpe")).toBe("cafe-crepe.wif");
    expect(wifFileName("")).toBe("weave-draft.wif");
    expect(wifFileName("!!!")).toBe("weave-draft.wif");
    expect(wifFileName("a".repeat(100))).toBe(`${"a".repeat(60)}.wif`);
  });
});
