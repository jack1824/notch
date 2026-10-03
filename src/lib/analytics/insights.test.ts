import { describe, expect, it } from "vitest";
import { insightsFor, NOTHING_YET, shortTitle, thisWeekLines, timesWord, type InsightFacts } from "./insights";

const href = (id: string) => `/studio/tools/tech-pack/${id}`;

function facts(partial: Partial<InsightFacts> = {}): InsightFacts {
  return {
    published: [
      { id: "a", title: "Monsoon, reworked in khadi", sortOrder: 1, hasTechPack: true },
      { id: "b", title: "Chettinad tiles, a print study", sortOrder: 2, hasTechPack: false },
      { id: "c", title: "Kora cotton, woven", sortOrder: 3, hasTechPack: false },
    ],
    viewsByProject: {},
    chapterTimes: { techPack: { avgMs: 0, samples: 0 }, others: [] },
    visitsBySource: {},
    ...partial,
  };
}

describe("rule 1, the lead project", () => {
  it("fires at exactly two times, not at 1.9, and words the number", () => {
    const [lead] = insightsFor(facts({ viewsByProject: { b: 10, a: 5 } }), "front_row", href);
    expect(lead.text).toBe("Chettinad tiles gets two times more attention than your other work. Put it first.");
    expect(lead.action).toMatchObject({ kind: "move_to_front", projectId: "b", label: "Reorder portfolio", doneTitle: "Chettinad tiles is first on your portfolio" });
    expect(insightsFor(facts({ viewsByProject: { b: 19, a: 10 } }), "front_row", href)[0].rule).toBe(4);
    expect(insightsFor(facts({ viewsByProject: { b: 50, a: 5 } }), "today", href)[0]).toMatchObject({
      text: "Chettinad tiles gets 10 times more attention than your other work. Put it first.",
      action: { label: "Move it to the top" },
    });
  });

  it("says all the attention when nothing else was viewed, and stays quiet when the lead is first or alone", () => {
    expect(insightsFor(facts({ viewsByProject: { c: 6 } }), "front_row", href)[0].text).toBe("Kora cotton gets all the attention so far. Put it first.");
    expect(insightsFor(facts({ viewsByProject: { a: 40, b: 2 } }), "front_row", href)[0].rule).toBe(4);
    expect(insightsFor(facts({ viewsByProject: { b: 4 } }), "front_row", href)[0].rule).toBe(4);
    expect(insightsFor(facts({ published: facts().published.slice(0, 1), viewsByProject: { a: 40 } }), "front_row", href)[0].rule).toBe(4);
  });
});

describe("rule 2, tech packs", () => {
  it("needs five samples, the longest average and a project missing its pack, and links the first missing", () => {
    const times = { techPack: { avgMs: 30_000, samples: 5 }, others: [{ stage: "mood", avgMs: 20_000, samples: 9 }, { stage: "final", avgMs: 90_000, samples: 2 }] };
    const [insight] = insightsFor(facts({ chapterTimes: times }), "front_row", href);
    expect(insight).toMatchObject({ rule: 2, text: "Visitors spend the longest on your tech pack pages.", action: { kind: "link", href: href("b"), label: "Add a tech pack to Chettinad tiles" } });
    expect(insightsFor(facts({ chapterTimes: { ...times, techPack: { avgMs: 30_000, samples: 4 } } }), "front_row", href)[0].rule).toBe(4);
    expect(insightsFor(facts({ chapterTimes: { ...times, others: [{ stage: "mood", avgMs: 40_000, samples: 5 }] } }), "front_row", href)[0].rule).toBe(4);
    const allHavePacks = facts().published.map((project) => ({ ...project, hasTechPack: true }));
    expect(insightsFor(facts({ published: allHavePacks, chapterTimes: times }), "front_row", href)[0].rule).toBe(4);
  });
});

describe("rule 3, the best source", () => {
  it("counts shared links only, from three visits, in each source's words", () => {
    expect(insightsFor(facts({ visitsBySource: { qr: 6, instagram: 2, direct: 40 } }), "front_row", href)[0]).toMatchObject({
      text: "Your QR cards brought 6 visits.",
      action: { kind: "copy_link", ref: "qr", label: "Copy your QR card link" },
    });
    expect(insightsFor(facts({ visitsBySource: { linkedin: 3 } }), "front_row", href)[0].text).toBe("LinkedIn brought 3 visits.");
    expect(insightsFor(facts({ visitsBySource: { other: 4 } }), "front_row", href)[0]).toMatchObject({ text: "Other sites brought 4 visits.", action: { ref: null } });
    // Too few for rule 3: the fallback still counts the visits rather than "start seeing who looks".
    expect(insightsFor(facts({ visitsBySource: { instagram: 2, search: 30 } }), "front_row", href)).toEqual([
      {
        rule: 4,
        text: "Your Instagram link brought 2 visits. Keep sharing it to see more of who looks.",
        action: { kind: "copy_link", ref: "instagram", label: "Copy your Instagram link" },
      },
    ]);
    expect(insightsFor(facts({ visitsBySource: { instagram: 1 } }), "today", href)[0].text).toBe(
      "Your Instagram link brought 1 visit. Keep sharing it to see more of who looks.",
    );
    expect(insightsFor(facts({ visitsBySource: { direct: 1 } }), "today", href)[0]).toMatchObject({
      rule: 4,
      text: "Your portfolio has had 1 visit so far. Share your link to see more of who looks.",
      action: NOTHING_YET.action,
    });
  });
});

describe("together", () => {
  it("gives at most three in priority order, and the nothing yet insight only alone", () => {
    const all = insightsFor(
      facts({
        viewsByProject: { c: 20, a: 3 },
        chapterTimes: { techPack: { avgMs: 9_000, samples: 6 }, others: [] },
        visitsBySource: { instagram: 12 },
      }),
      "front_row",
      href,
    );
    expect(all.map((insight) => insight.rule)).toEqual([1, 2, 3]);
    expect(insightsFor(facts(), "today", href)).toEqual([NOTHING_YET]);
  });

  it("words numbers and short titles", () => {
    expect([2, 9, 10].map(timesWord)).toEqual(["two", "nine", "10"]);
    expect(shortTitle("Monsoon, reworked in khadi")).toBe("Monsoon");
    expect(shortTitle("Untitled")).toBe("Untitled");
  });
});

describe("thisWeekLines", () => {
  it("takes the first two that apply, with their singulars", () => {
    expect(thisWeekLines({ contactClicks: 1, pdfDownloads: 3, visits: 9, topProject: null })).toEqual(["Get in touch was clicked once", "Download PDF was used 3 times"]);
    expect(thisWeekLines({ contactClicks: 0, pdfDownloads: 0, visits: 1, topProject: { title: "Kora cotton, woven", views: 1 } })).toEqual([
      "1 visit to your portfolio",
      "Kora cotton was viewed once",
    ]);
    expect(thisWeekLines({ contactClicks: 0, pdfDownloads: 0, visits: 0, topProject: null })).toEqual([]);
  });
});
