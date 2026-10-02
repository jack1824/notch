import { describe, expect, it } from "vitest";
import { craftRow, fakeFetch, httpDeps, json, NOW, plan } from "../test-fixtures";
import type { ResearchPlan } from "../types";
import { clevelandSource } from "./cleveland";
import { commonsSource } from "./commons";
import { crossrefSource } from "./crossref";
import { curatedRowsFor, curatedSource, howToCredit, rowKind, withConflictPartners } from "./curated";
import { sourcesFor } from "./index";
import { europeanaSource, openverseSource, youtubeSource } from "./keyed";
import { linkOutsFor, linksSource } from "./links";
import { metSource } from "./met";
import { bookMatches, openLibrarySource } from "./openlibrary";
import { vamPlaceId, vamSource } from "./vam";
import { webSource } from "./web";
import { wikipediaSource } from "./wikipedia";
import type { AdapterContext, SourceAdapter } from "./types";

function ctx(over: Partial<AdapterContext> = {}): AdapterContext {
  return {
    http: httpDeps(),
    env: {},
    signal: new AbortController().signal,
    now: NOW,
    plan: plan(),
    scope: "all",
    question: "ajrakh for a resort print story",
    craftSources: [craftRow()],
    limit: 12,
    ...over,
  };
}

async function search(source: SourceAdapter, over: Partial<AdapterContext> = {}) {
  return source.search(ctx(over));
}

describe("V&A", () => {
  it("builds object cards from the search record: maker as recorded, Unknown as none, IIIF hotlinked, page preview to save", async () => {
    const found = await search(vamSource);
    expect(found.map((entry) => entry.draft.ref)).toEqual(["vam:O900001", "vam:O900002"]);
    const [sample, hanging] = found.map((entry) => entry.draft);
    expect(sample.title).toBe("Ajrakh process sample");
    expect(sample.makers).toEqual([{ name: "Test Printer One", role: "made" }]);
    expect(hanging.title).toBe("Test hanging (Hanging)");
    expect(hanging.makers).toEqual([]);
    expect(hanging.creditLine).toContain("Maker not recorded");
    expect(sample.image).toMatchObject({ display: "https://framemark.vam.ac.uk/collections/TEST0001/full/!800,800/0/default.jpg", hotlinkOnly: true, saveVia: "page_preview", saveSrc: null });
    expect(sample.pageUrl).toBe("https://collections.vam.ac.uk/item/O900001/");
    expect(sample.licence.code).toBe("museum_terms");
    expect(sample.readable).toBe(true);
    // Kept 28 days at most (the V&A's four weeks).
    expect(Date.parse(sample.cacheUntil) - Date.parse(sample.retrievedAt)).toBe(28 * 86_400_000);
    // Its search is precise: trusted even where the card does not show the word.
    expect(found.every((entry) => entry.trusted)).toBe(true);
  });

  it("asks again with the craft's own name when a long query finds nothing", async () => {
    const urls: string[] = [];
    const fetchImpl = fakeFetch({
      "api.vam.ac.uk": (url) => {
        urls.push(url.searchParams.get("q") ?? "");
        return url.searchParams.get("q") === "kanchipuram" ? { records: [] } : { records: [] };
      },
    });
    await search(vamSource, { http: httpDeps(fetchImpl), question: "Kanchipuram silk korvai", plan: plan({ queries: { ...plan().queries, museums: "Kanchipuram silk korvai" } }) });
    expect(urls).toEqual(["Kanchipuram silk korvai", "kanchipuram"]);
  });

  it("filters by place only for a general query, with Tamil Nadu's own id", () => {
    expect(vamPlaceId("Tamil Nadu")).toBe("x29843");
    expect(vamPlaceId("Chennai")).toBe("x29843");
    expect(vamPlaceId("Kutch")).toBe("x29790");
    expect(vamPlaceId("Japan")).toBeNull();
  });
});

describe("The Met", () => {
  it("reads v1.1 search and v1 records; a public-domain picture may be saved, others show none", async () => {
    const found = await search(metSource);
    const byRef = Object.fromEntries(found.map((entry) => [entry.draft.ref, entry.draft]));
    expect(byRef["met:900101"].image).toMatchObject({ saveVia: "api_image", saveSrc: "https://images.metmuseum.org/CRDImages/test/web-large/TEST-1.jpg" });
    expect(byRef["met:900101"].licence.code).toBe("CC0");
    expect(byRef["met:900102"].image).toBeNull();
    expect(byRef["met:900102"].licence.code).toBe("InC");
    // Met pages refuse servers: never read.
    expect(found.every((entry) => !entry.draft.readable)).toBe(true);
  });

  it("uses v1.1 for search", async () => {
    const fetchImpl = fakeFetch();
    await search(metSource, { http: httpDeps(fetchImpl) });
    expect(fetchImpl.calls[0].url).toContain("/public/collection/v1.1/search?");
    expect(fetchImpl.calls.slice(1).every((call) => /\/v1\/objects\/\d+$/.test(call.url))).toBe(true);
  });
});

describe("Cleveland", () => {
  it("keeps a CC0 picture and its CC0 description as a passage", async () => {
    const [entry] = await search(clevelandSource);
    expect(entry.draft.image).toMatchObject({ saveVia: "api_image", width: 800, height: 1000 });
    expect(entry.passage).toMatchObject({ kind: "museum_record", licence: "CC0" });
    expect(entry.draft.dateRange).toEqual({ from: 1700, to: 1799 });
  });
});

describe("Wikipedia", () => {
  it("keeps articles that carry a must-term, never disambiguation pages, and sends the top extract as a passage", async () => {
    const found = await search(wikipediaSource);
    expect(found.map((entry) => entry.draft.title)).toEqual(["Ajrak"]);
    expect(found[0].passage).toMatchObject({ kind: "encyclopedia", licence: "CC BY-SA 4.0" });
    expect(found[0].draft.image).toBeNull();
    expect(found[0].draft.pageUrl).toBe("https://en.wikipedia.org/wiki/Ajrak");
  });
});

describe("Wikimedia Commons", () => {
  it("credits the author and licence, strips tracking, and drops files without a free licence", async () => {
    const found = await search(commonsSource);
    expect(found).toHaveLength(1);
    const card = found[0].draft;
    expect(card.creditLine).toBe("Test Photographer, CC BY-SA 4.0, via Wikimedia Commons");
    expect(card.image?.display).not.toContain("utm_");
    expect(card.tier).toBe("community");
    expect(card.image?.saveVia).toBe("api_image");
  });
});

describe("Open Library", () => {
  it("keeps books whose title or subjects carry every topic word, with a citation and availability", async () => {
    const found = await search(openLibrarySource);
    expect(found.map((entry) => entry.draft.ref)).toEqual(["ol:OL900001W"]);
    const card = found[0].draft;
    expect(card.image?.display).toBe("https://covers.openlibrary.org/b/id/900001-M.jpg");
    expect(card.access).toBe("borrow");
    expect(card.extra).toMatchObject({ type: "book", year: 1983, isbn: "9780000000002" });
    expect(card.creditLine).toBe("Author, T. (1983). Test ajrakh and related techniques. Test Press. https://openlibrary.org/works/OL900001W");
    expect(bookMatches({ title: "The Story of a Test Committee", subject: ["Politics"] }, "ajrakh")).toBe(false);
  });
});

describe("Crossref", () => {
  it("formats citations in code, shows a CC abstract, and drops standards, health studies and dictionary entries", async () => {
    const found = await search(crossrefSource);
    expect(found.map((entry) => entry.draft.ref)).toEqual(["doi:10.9999/test.ajrakh.1"]);
    const card = found[0].draft;
    expect(card.extra).toMatchObject({
      type: "paper",
      doi: "10.9999/test.ajrakh.1",
      cite: {
        apa: "Author, T., & Writer, S. (2016). Test study of ajrakh printing in Kutch. Test Textile History, 47(2), 149-172. https://doi.org/10.9999/test.ajrakh.1",
        harvard: "Author, T. and Writer, S. (2016) 'Test study of ajrakh printing in Kutch', Test Textile History, 47(2), pp. 149-172. doi:10.9999/test.ajrakh.1.",
      },
    });
    expect(found[0].passage?.text).toContain("sequence of resist and mordant stages");
    expect(card.access).toBe("free");
  });

  it("never sends an email address: the contact rides in the User-Agent", async () => {
    const fetchImpl = fakeFetch();
    await search(crossrefSource, { http: httpDeps(fetchImpl) });
    expect(fetchImpl.calls[0].url).not.toContain("mailto");
    expect(fetchImpl.calls[0].url).not.toContain("@");
    expect((fetchImpl.calls[0].init?.headers as Record<string, string>)["user-agent"]).toBe("Notch/0.1 (research; https://github.com/jack1824/notch)");
  });
});

describe("web search (Tavily)", () => {
  it("is off without its key and sends only the planner's words, basic depth, no AI answer", async () => {
    expect(await search(webSource)).toEqual([]);
    const fetchImpl = fakeFetch();
    const found = await search(webSource, { http: httpDeps(fetchImpl), env: { TAVILY_API_KEY: "tvly-test" } });
    const body = JSON.parse(String(fetchImpl.calls[0].init?.body));
    expect(body).toMatchObject({ query: "ajrakh craft documentation", search_depth: "basic", include_answer: false, include_images: false, include_raw_content: false });
    expect(body.exclude_domains).toContain("amazon.in");
    expect((fetchImpl.calls[0].init?.headers as Record<string, string>).authorization).toBe("Bearer tvly-test");
    // The key never reaches the address (or the cache key).
    expect(fetchImpl.calls[0].url).not.toContain("tvly-test");
    const sahapedia = found.find((entry) => entry.draft.pageUrl.includes("sahapedia"));
    expect(sahapedia?.draft.readable).toBe(false);
    expect(found[0].draft.pageUrl).toBe("https://example.org/notch-fixtures/ajrakh-craft");
  });

  it("stops at the day's budget of 30", async () => {
    const http = httpDeps();
    for (let i = 0; i < 30; i++) await http.budget.take("tavily");
    await expect(search(webSource, { http, env: { TAVILY_API_KEY: "tvly-test" } })).rejects.toMatchObject({ kind: "budget" });
  });
});

describe("the keyed sources", () => {
  it("are skipped silently without their keys", async () => {
    const env = {};
    expect(sourcesFor(plan(), "all", env).map((source) => source.id)).not.toContain("youtube");
    expect(sourcesFor(plan(), "all", env).map((source) => source.id)).not.toContain("europeana");
    expect(sourcesFor(plan(), "all", env).map((source) => source.id)).not.toContain("openverse");
    expect(sourcesFor(plan(), "all", env).map((source) => source.id)).not.toContain("web");
  });

  it("YouTube: the channel credited, the key kept out of the cache key, the watch page to save", async () => {
    const fetchImpl = fakeFetch();
    const found = await search(youtubeSource, { http: httpDeps(fetchImpl), env: { YOUTUBE_API_KEY: "yt-test" }, scope: "watch" });
    expect(found[0].draft).toMatchObject({ title: "Test ajrakh printing process & dyeing", makers: [{ name: "Test Craft Channel", role: "channel" }], pageUrl: "https://www.youtube.com/watch?v=testVid0001" });
    expect(found[0].draft.image?.saveVia).toBe("page_preview");
  });

  it("Europeana: rights from the URI, URIs never taken for makers, tracking stripped", async () => {
    const found = await search(europeanaSource, { env: { EUROPEANA_API_KEY: "eu-test" } });
    expect(found[0].draft.licence.code).toBe("CC0");
    expect(found[0].draft.makers).toEqual([{ name: "Test Maker", role: null }]);
    expect(found[0].draft.pageUrl).not.toContain("utm_");
  });

  it("Openverse: a token first, then the CC picture with its attribution", async () => {
    const found = await search(openverseSource, { env: { OPENVERSE_CLIENT_ID: "id", OPENVERSE_CLIENT_SECRET: "secret" } });
    expect(found[0].draft.licence.code).toBe("CC-BY");
    expect(found[0].draft.creditLine).toContain("Test Flickr User");
  });
});

describe("the curated craft list", () => {
  it("matches the crafts a question names, GI and museum records first, and sends their passages", async () => {
    const rows = [
      craftRow({ id: "a", kind: "encyclopedia" }),
      craftRow({ id: "b", kind: "gi_registry", gi_facts: { certificate_number: "1" } }),
      craftRow({ id: "c", craft: "Toda embroidery", aliases: ["Pukhoor"] }),
      craftRow({ id: "d", status: "held" }),
    ];
    expect(curatedRowsFor(rows, "ajrakh resort print").map((row) => row.id)).toEqual(["b", "a"]);
    const found = await search(curatedSource, { craftSources: rows });
    expect(found.map((entry) => entry.draft.ref)).toEqual(["curated:b", "curated:a"]);
    expect(found[0].passage?.craftSourceId).toBe("b");
    expect(found[0].draft.extra).toMatchObject({ type: "craft", gi: { certificate_number: "1" } });
  });

  it("never sends a link-only row's text, and sends both sides of a disagreement", async () => {
    const rows = [
      craftRow({ id: "x", use: "link_only", passage: null }),
      craftRow({ id: "y", conflict_group: "test-group", notes: "Test note: the sources give different years." }),
      craftRow({ id: "z", craft: "Bandhani", aliases: [], conflict_group: "test-group" }),
    ];
    const found = await search(curatedSource, { craftSources: rows });
    expect(found.find((entry) => entry.draft.ref === "curated:x")?.passage).toBeUndefined();
    expect(withConflictPartners([rows[1]], rows).map((row) => row.id)).toEqual(["y", "z"]);
    expect(found.find((entry) => entry.draft.ref === "curated:y")?.draft.extra).toMatchObject({ conflictNote: "Test note: the sources give different years." });
  });

  it("says how to credit, from stored fields only, and reads the stored papers as papers", () => {
    expect(howToCredit(craftRow({ kind: "gi_registry", title: "GI application 1: Test" }))).toBe(
      "Credit the craft as Ajrakh, Gujarat. It is a registered GI: cite GI application 1: Test. Ask the artisans you work with how they want to be named.",
    );
    expect(rowKind(craftRow({ id: "ajrakh-tsa-dua", kind: "article" }))).toBe("paper");
    expect(rowKind(craftRow({ id: "other", kind: "article" }))).toBe("article");
  });
});

describe("Look further", () => {
  it("offers Indian craft archives for a craft, YouTube when its key is missing, at most three, never fetched", async () => {
    const p: ResearchPlan = plan({ queries: { ...plan().queries, video: "ajrakh printing process" } });
    const links = linkOutsFor(p, "all", "ajrakh", true, true).map((link) => link.archive);
    expect(links).toEqual(["YouTube", "Sahapedia", "Indian Culture"]);
    const found = await search(linksSource);
    expect(found.every((entry) => entry.draft.kind === "search_link" && !entry.draft.readable)).toBe(true);
    expect(found[0].draft.pageUrl).toMatch(/^https:\/\//);
  });
});

describe("a source that fails", () => {
  it("throws a SourceError the pipeline reports, never a crash", async () => {
    const fetchImpl = fakeFetch({ "api.vam.ac.uk": () => json({ error: "down" }, { status: 503 }) });
    await expect(search(vamSource, { http: httpDeps(fetchImpl) })).rejects.toMatchObject({ name: "SourceError", kind: "error" });
  });
});
