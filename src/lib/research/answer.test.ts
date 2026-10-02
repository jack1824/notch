import { describe, expect, it } from "vitest";
import type { ResearchPartnerOutput } from "../ai/capabilities/research-partner";
import { toContextPassages } from "../ai/sources/passages";
import { answerAsNotes, toAnswer, writerInput } from "./answer";
import { plan } from "./test-fixtures";
import type { Resource } from "./types";

const resources = [
  { id: "R1", ref: "met:1", kind: "object", tier: "museum", title: "Test cloth", date: "1855", makers: [{ name: "Test Maker", role: "made" }], place: "Sindh", sourceName: "The Met", pageUrl: "https://example.org/notch-fixtures/1" },
  { id: "R2", ref: "link:x", kind: "search_link", tier: "archive", title: "Search Sahapedia", date: null, makers: [], place: null, sourceName: "Sahapedia", pageUrl: "https://example.org/notch-fixtures/2" },
] as unknown as Resource[];

const passages = toContextPassages([
  { title: "Test page", url: "https://example.org/notch-fixtures/p", publisher: "example.org", kind: "web_page", passage: "First test passage text about ajrakh printing and resist stages.", page: null, licence: "Web page", checked_on: "2026-10-03" },
  { title: "Test page", url: "https://example.org/notch-fixtures/p", publisher: "example.org", kind: "web_page", passage: "Second test passage text about indigo vats and washing the cloth.", page: null, licence: "Web page", checked_on: "2026-10-03" },
  { title: "GI application 1: Test", url: "https://example.org/notch-fixtures/gi", publisher: "GI Registry", kind: "gi_registry", passage: "The test applicant states this craft is very old indeed and practised widely.", page: "p. 3", licence: "Public register", checked_on: "2026-10-03" },
]);

describe("writerInput", () => {
  it("shows the writer each card as a short line, never a link, and leaves link-outs out", () => {
    const input = writerInput({ question: "ajrakh?", plan: plan(), resources, places: [], conflicts: [{ group: "g", passageIds: ["S1", "S9x"], note: "Test note" }] });
    expect(input.mode).toBe("research");
    if (input.mode !== "research") return;
    expect(input.resources).toEqual([{ id: "R1", kind: "object", title: "Test cloth", date: "1855", maker: "Test Maker, made", place: "Sindh", publisher: "The Met" }]);
    expect(JSON.stringify(input)).not.toContain("https://");
    expect(input.differs).toEqual([{ passage_ids: ["S1"], note: "Test note" }]);
  });
});

describe("toAnswer", () => {
  const output: ResearchPartnerOutput = {
    claims: [
      { about: "a", text: "Ajrakh is printed in stages.", source_id: "S1", quote: "about ajrakh printing and resist stages" },
      { about: "b", text: "The cloth is washed.", source_id: "S2", quote: "indigo vats and washing the cloth" },
    ],
    not_found: [{ question: "how long it takes", who: "artisans" }],
    themes: [],
    outliers: [],
    from_your_references: [],
    follow_up_questions: ["Ask the printers about the river."],
    groups: [{ name: "Objects", why: "For your brief.", resource_ids: ["R1", "R9"], item_ids: [] }],
    look_closer: [{ resource_id: "R1", prompt: "Look at the border." }],
    sources: [
      { id: "S1", title: "Test page", url: "https://example.org/notch-fixtures/p", publisher: "example.org", kind: "web_page", kind_label: "Web page", licence: "Web page", page: null, checked_on: "2026-10-03", quotes: ["q1"] },
      { id: "S2", title: "Test page", url: "https://example.org/notch-fixtures/p", publisher: "example.org", kind: "web_page", kind_label: "Web page", licence: "Web page", page: null, checked_on: "2026-10-03", quotes: ["q2"] },
      { id: "S3", title: "GI application 1: Test", url: "https://example.org/notch-fixtures/gi", publisher: "GI Registry", kind: "gi_registry", kind_label: "GI registry", licence: "Public register", page: "p. 3", checked_on: "2026-10-03", quotes: ["q3"] },
    ],
  };

  it("merges two passages of one page into one source, ties sources to cards, marks GI text and keeps who to ask", () => {
    const answer = toAnswer(output, passages, new Map([["S1", "met:1"], ["S2", "met:1"]]), resources, [], "action-1");
    expect(answer.sources.map((source) => [source.id, source.ids, source.quotes, source.resourceId, source.applicantStatement])).toEqual([
      ["S1", ["S1", "S2"], ["q1", "q2"], "R1", false],
      ["S3", ["S3"], ["q3"], null, true],
    ]);
    expect(answer.notFound).toEqual([{ question: "how long it takes", who: "artisans" }]);
    expect(answer.groups[0].resourceIds).toEqual(["R1"]);
    expect(answer.aiActionId).toBe("action-1");
  });

  it("writes stage notes with the quotes and every source's licence and link (CC BY-SA needs the credit), numbered as the drawer numbers them", () => {
    const notes = answerAsNotes(toAnswer(output, passages, new Map(), resources, [], null), "How is ajrakh printed?");
    expect(notes).toContain("Research (Assistant): How is ajrakh printed?");
    expect(notes).toContain('- Ajrakh is printed in stages. [1] "about ajrakh printing and resist stages"');
    // S2 was merged into its page's source (S1): the claim cites that source's number, which is listed.
    expect(notes).toContain('- The cloth is washed. [1] "indigo vats and washing the cloth"');
    expect(notes).toContain("- No reliable source found for: how long it takes");
    expect(notes).toContain("1. Test page, example.org, Web page. https://example.org/notch-fixtures/p");
    expect(notes).toContain("2. GI application 1: Test, GI Registry, Public register. https://example.org/notch-fixtures/gi");
    expect(notes).not.toMatch(/\bS\d/);
  });

  it("marks an answer served from the cache", () => {
    expect(toAnswer(output, passages, new Map(), resources, [], "action-0", true)).toMatchObject({ aiActionId: "action-0", cached: true });
    expect(toAnswer(output, passages, new Map(), resources, [], "action-1").cached).toBe(false);
  });
});
