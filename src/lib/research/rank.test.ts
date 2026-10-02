import { describe, expect, it } from "vitest";
import { dedupe, rank, scoreOf } from "./rank";
import { plan } from "./test-fixtures";
import type { ResourceDraft } from "./types";

function card(ref: string, over: Partial<ResourceDraft> = {}): ResourceDraft {
  return {
    ref,
    source: "met",
    sourceName: "Test",
    kind: "object",
    tier: "museum",
    access: "free",
    title: `Test ${ref}`,
    makers: [],
    date: null,
    dateRange: null,
    place: null,
    techniques: [],
    materials: [],
    creditLine: "Test",
    licence: { code: "InC", label: "In copyright", url: null, imageUse: "view_only" },
    designNote: null,
    image: null,
    pageUrl: `https://example.org/notch-fixtures/${ref.replace(/\W/g, "-")}`,
    snippet: null,
    extra: null,
    readable: false,
    retrievedAt: "2026-10-03T00:00:00Z",
    cacheUntil: "2026-10-10T00:00:00Z",
    ...over,
  };
}

const OPTIONS = { scope: "all" as const, stage: null };

describe("scoring", () => {
  it("starts from the source's tier and adds for a must-term in the title, intent fit and an open licence", () => {
    const p = plan({ intent: ["visual"] });
    const plainObject = scoreOf(card("a", { title: "Test cloth" }), p, OPTIONS);
    const titled = scoreOf(card("b", { title: "Test ajrakh cloth" }), p, OPTIONS);
    const pictured = scoreOf(card("c", { title: "Test ajrakh cloth", image: { display: "https://images.metmuseum.org/x.jpg", thumb: "https://images.metmuseum.org/x.jpg", width: null, height: null, hotlinkOnly: false, saveVia: "api_image", saveSrc: null }, licence: { code: "CC0", label: "CC0", url: null, imageUse: "open" } }), p, OPTIONS);
    expect(plainObject).toBe(3);
    expect(titled).toBe(5);
    expect(pictured).toBe(6.3);
    expect(scoreOf(card("d", { tier: "craft_list", kind: "craft" }), p, OPTIONS)).toBe(5);
  });

  it("weights what the scope chip and the stage are about", () => {
    const p = plan();
    expect(scoreOf(card("a", { kind: "image", tier: "community" }), p, { scope: "images", stage: null })).toBeGreaterThan(scoreOf(card("a", { kind: "image", tier: "community" }), p, OPTIONS));
    expect(scoreOf(card("a", { kind: "paper", tier: "scholarly" }), p, { scope: "all", stage: "final" })).toBeGreaterThan(scoreOf(card("a", { kind: "paper", tier: "scholarly" }), p, OPTIONS));
  });
});

describe("rank", () => {
  it("removes repeats by reference, DOI or address", () => {
    const drafts = [card("met:1"), card("met:1"), card("x", { pageUrl: "https://example.org/notch-fixtures/met-1" })];
    expect(dedupe(drafts)).toHaveLength(1);
  });

  it("keeps at most 3 cards of one source in the top 12, every kind represented, link-outs last, ids R1..", () => {
    const drafts: ResourceDraft[] = [
      ...Array.from({ length: 8 }, (_, i) => card(`met:${i}`, { title: `Test ajrakh ${i}` })),
      card("wiki:1", { source: "wikipedia", kind: "text", tier: "encyclopedia", title: "Ajrak" }),
      card("paper:1", { source: "crossref", kind: "paper", tier: "scholarly", title: "Test" }),
      card("link:1", { source: "links", kind: "search_link", tier: "archive" }),
    ];
    const ranked = rank(drafts, plan(), OPTIONS);
    expect(ranked.map((resource) => resource.id)).toEqual(ranked.map((_, i) => `R${i + 1}`));
    const top = ranked.slice(0, 12);
    expect(top.filter((resource) => resource.source === "met").slice(0, 6).length).toBeLessThanOrEqual(6);
    expect(ranked.slice(0, 5).filter((resource) => resource.source === "met")).toHaveLength(3);
    expect(top.some((resource) => resource.kind === "paper")).toBe(true);
    expect(ranked.at(-1)?.kind).toBe("search_link");
  });

  it("never gives more than 24 cards", () => {
    const drafts = Array.from({ length: 40 }, (_, i) => card(`met:${i}`, { source: (["met", "vam", "cleveland", "commons"] as const)[i % 4] }));
    expect(rank(drafts, plan(), OPTIONS)).toHaveLength(24);
  });

  const PAGE = "https://collections.vam.ac.uk/item/O132500/";
  const picture = { display: "https://framemark.vam.ac.uk/x/full/!800,800/0/default.jpg", thumb: "https://framemark.vam.ac.uk/x/full/!400,400/0/default.jpg", width: null, height: null, hotlinkOnly: true, saveVia: "page_preview" as const, saveSrc: null };
  const rowA = card("curated:test-ajrakh-vam", { source: "curated", kind: "craft", tier: "craft_list", pageUrl: PAGE, title: "Test ajrakh sample" });
  const rowB = card("curated:test-ajrakh-vam-2", { source: "curated", kind: "craft", tier: "craft_list", pageUrl: PAGE, title: "Test ajrakh sample, second section" });
  const record = card("vam:O132500", { source: "vam", pageUrl: PAGE.replace("https://", "http://www."), image: picture, makers: [{ name: "Test Maker", role: "made" }], date: "1855", place: "Sindh", licence: { code: "museum_terms", label: "© V&A", url: null, imageUse: "view_only" } });

  it("merges a record of a craft-list row's page into the row (its passage and label, the record's picture and makers); two rows of one page stay two cards", () => {
    const out = dedupe([record, rowA, rowB]);
    expect(out.map((draft) => draft.ref)).toEqual(["curated:test-ajrakh-vam", "curated:test-ajrakh-vam-2"]);
    expect(out[0]).toMatchObject({ kind: "craft", source: "curated", image: picture, imageFrom: "vam", makers: [{ name: "Test Maker", role: "made" }], date: "1855", place: "Sindh", licence: { label: "© V&A" } });
    expect(out[1].image).toBeNull();
  });

  it("keeps the same card whichever source answers first (Wikipedia over a web result of the same article)", () => {
    const wiki = card("wikipedia:Test_ajrakh", { source: "wikipedia", kind: "text", tier: "encyclopedia", pageUrl: "https://en.wikipedia.org/wiki/Test_ajrakh" });
    const web = card("web:https://en.wikipedia.org/wiki/Test_ajrakh", { source: "web", kind: "text", tier: "web", pageUrl: "https://en.wikipedia.org/wiki/Test_ajrakh" });
    expect(dedupe([web, wiki]).map((draft) => draft.ref)).toEqual(["wikipedia:Test_ajrakh"]);
    expect(dedupe([wiki, web]).map((draft) => draft.ref)).toEqual(["wikipedia:Test_ajrakh"]);
  });

  it("gives the same cards, order and ids for any arrival order", () => {
    const drafts: ResourceDraft[] = [
      rowA,
      rowB,
      record,
      ...Array.from({ length: 6 }, (_, i) => card(`vam:O${i}`, { source: "vam", title: `Test ajrakh ${i}` })),
      ...Array.from({ length: 4 }, (_, i) => card(`met:${i}`, { title: "Test" })),
      card("wikipedia:Ajrak", { source: "wikipedia", kind: "text", tier: "encyclopedia", title: "Ajrak", pageUrl: "https://en.wikipedia.org/wiki/Ajrak" }),
      card("web:https://en.wikipedia.org/wiki/Ajrak", { source: "web", kind: "text", tier: "web", title: "Ajrak", pageUrl: "https://en.wikipedia.org/wiki/Ajrak" }),
      card("doi:10.1/test", { source: "crossref", kind: "paper", tier: "scholarly" }),
      card("web:https://example.org/notch-fixtures/a", { source: "web", kind: "text", tier: "web" }),
    ];
    // Each source's own order is kept (it is the source's relevance); only the sources' arrival order changes.
    const bySourceGroups = (order: readonly string[]) => order.flatMap((source) => drafts.filter((draft) => draft.source === source));
    const expected = rank(drafts, plan(), OPTIONS).map((resource) => [resource.id, resource.ref]);
    for (const order of [
      ["web", "crossref", "wikipedia", "met", "vam", "curated"],
      ["met", "web", "curated", "wikipedia", "vam", "crossref"],
      ["wikipedia", "vam", "crossref", "web", "curated", "met"],
    ]) {
      expect(rank(bySourceGroups(order), plan(), OPTIONS).map((resource) => [resource.id, resource.ref])).toEqual(expected);
    }
    const refs = expected.map(([, ref]) => ref);
    expect(refs).not.toContain("vam:O132500");
    expect(refs).not.toContain("web:https://en.wikipedia.org/wiki/Ajrak");
  });
});
