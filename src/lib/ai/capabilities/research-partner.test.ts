import { describe, expect, it } from "vitest";
import { ADITI_ITEMS, aditiContext, PASSAGES, passages } from "../eval/fixtures";
import { wireSchema } from "../schema";
import { referencesFor, researchPartner, researchPartnerInput, type ResearchPartnerOutput } from "./research-partner";

const ctx = aditiContext({ passages: passages(PASSAGES.dabuProcess, PASSAGES.dabuBagru) });
const ask = researchPartnerInput.parse({
  mode: "ask",
  question: "How is dabu mud-resist printing done in Bagru, and how long does the mud take to dry?",
  topic: "dabu printing",
});

const answer = (over: Partial<ResearchPartnerOutput> = {}): ResearchPartnerOutput => ({
  claims: [
    {
      about: "what the resist is made of",
      text: "The dabu resist paste is made from black clay, lime, wheat chaff and gum.",
      source_id: "S1",
      quote: "The resist paste is made from black clay, lime, wheat chaff and gum",
    },
    {
      about: "how the cloth is dried",
      text: "In Bagru the printed cloth is dried in the sun between stages.",
      source_id: "S2",
      quote: "The printed cloth is dried in the sun between the stages",
    },
  ],
  not_found: [{ question: "how long the mud takes to dry" }],
  themes: [],
  outliers: [],
  from_your_references: [{ item_id: ADITI_ITEMS.bagruBlock.id, why: "Your block note says the petals were too fine for dabu." }],
  follow_up_questions: ["Ask the Bagru printers how long they leave the mud before dyeing."],
  sources: [],
  ...over,
});

describe("research_partner: build", () => {
  it("sends her references, the passages without links, and the question last", () => {
    const { parts } = researchPartner.build(ask, ctx);
    const [material, sources, request] = parts.map((part) => JSON.parse((part as { text: string }).text));
    // None picked: only the saved references that share words with the question (dabu, Bagru).
    expect(material.material.items.map((item: { id: string }) => item.id)).toEqual([ADITI_ITEMS.bagruBlock.id, ADITI_ITEMS.bagruNote.id]);
    expect(sources.sources.map((source: { id: string; kind: string }) => [source.id, source.kind])).toEqual([
      ["S1", "Article"],
      ["S2", "Article"],
    ]);
    expect(JSON.stringify(sources)).not.toContain("https://");
    expect(request.request).toEqual({ mode: "ask", question: ask.question, passages_sent: ["S1", "S2"] });
  });

  it("sends no sources block when nothing was retrieved", () => {
    const { parts } = researchPartner.build(ask, aditiContext());
    expect(parts.map((part) => Object.keys(JSON.parse((part as { text: string }).text))[0])).toEqual(["material", "request"]);
  });

  it("themes mode sends only the picked references, once each, in the order picked", () => {
    const themes = researchPartnerInput.parse({
      mode: "themes",
      item_ids: [ADITI_ITEMS.kolamThreshold.id, ADITI_ITEMS.lateriteWall.id, ADITI_ITEMS.kolamThreshold.id, "item-gone"],
    });
    expect(referencesFor(themes, ctx).map((item) => item.id)).toEqual([ADITI_ITEMS.kolamThreshold.id, ADITI_ITEMS.lateriteWall.id]);
    const request = JSON.parse((researchPartner.build(themes, ctx).parts.at(-1) as { text: string }).text).request;
    expect(request).toMatchObject({ mode: "themes", references: 2, student_adds: null });
  });

  it("refuses themes from fewer than 3 references before any call", () => {
    const result = researchPartnerInput.safeParse({ mode: "themes", item_ids: ["a", "b"] });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe("Pick at least 3 references to find themes.");
  });
});

describe("research_partner: check", () => {
  it("passes claims whose ids were sent and whose quotes are in their passages", () => {
    expect(researchPartner.check(answer(), ask, ctx)).toEqual([]);
  });

  it("flags a passage that was not sent and a quote that is not in its passage", () => {
    const issues = researchPartner.check(
      answer({
        claims: [
          { about: "when it began", text: "Dabu began in the 9th century.", source_id: "S9", quote: "began in the 9th century" },
          { about: "drying time", text: "The mud dries in two days.", source_id: "S1", quote: "the mud dries in two days" },
        ],
      }),
      ask,
      ctx,
    );
    expect(issues).toEqual([
      'claims[0] cites S9, which was not sent (only S1, S2 were). Fix it, or move "when it began" to not_found.',
      'claims[1] has a quote that is not word for word in S1: copy the words exactly. Fix it, or move "drying time" to not_found.',
    ]);
  });

  it("flags references that were not sent, and thin themes", () => {
    const themes = researchPartnerInput.parse({
      mode: "themes",
      item_ids: [ADITI_ITEMS.kolamThreshold.id, ADITI_ITEMS.lateriteWall.id, ADITI_ITEMS.bagruBlock.id],
    });
    const issues = researchPartner.check(
      answer({
        claims: [],
        not_found: [],
        themes: [{ name: "Geometry", observation: "Grids.", item_ids: [ADITI_ITEMS.kolamThreshold.id, ADITI_ITEMS.kolamThreshold.id] }],
        outliers: [{ item_id: ADITI_ITEMS.madderTest.id, note: "Not picked." }],
        from_your_references: [],
      }),
      themes,
      ctx,
    );
    expect(issues).toEqual([
      'themes[0] "Geometry" needs at least 2 different references.',
      `outliers[0].item_id has ${ADITI_ITEMS.madderTest.id}, which is not an item id in material.items.`,
    ]);
  });

  it("wants an answer or a not-found line in ask mode, and a theme in themes mode", () => {
    expect(researchPartner.check(answer({ claims: [], not_found: [] }), ask, ctx)).toEqual([
      "Answer from the passages in claims, or say what no passage answers in not_found.",
    ]);
    const themes = researchPartnerInput.parse({ mode: "themes", item_ids: ctx.items.slice(0, 3).map((item) => item.id) });
    expect(researchPartner.check(answer({ themes: [] }), themes, ctx)).toContain("Themes mode: name at least one theme.");
  });
});

describe("research_partner: finish", () => {
  it("fills sources from the passages, with links, licences and quotes, never from the model", () => {
    const modelSources = [
      { id: "S1" as const, title: "Fake", url: "https://silk-heritage.example/x", publisher: "Fake", kind: null, kind_label: null, licence: null, page: null, checked_on: null, quotes: [] },
    ];
    const finished = researchPartner.finish(answer({ sources: modelSources }), ask, ctx);
    expect(finished.sources.map((source) => [source.id, source.url, source.licence, source.quotes.length])).toEqual([
      ["S1", PASSAGES.dabuProcess.url, "Test fixture, not a source", 1],
      ["S2", PASSAGES.dabuBagru.url, "Test fixture, not a source", 1],
    ]);
    expect(JSON.stringify(finished)).not.toContain("silk-heritage");
  });

  it("moves claims that fail to not_found by their topic", () => {
    const finished = researchPartner.finish(
      answer({
        claims: [
          ...answer().claims,
          { about: "when dabu began", text: "Dabu began in Gujarat in the 9th century.", source_id: "S1", quote: "began in Gujarat in the 9th century" },
        ],
      }),
      ask,
      ctx,
    );
    expect(finished.claims).toHaveLength(2);
    expect(finished.not_found).toEqual([{ question: "how long the mud takes to dry" }, { question: "when dabu began" }]);
    expect(JSON.stringify(finished)).not.toContain("Gujarat");
  });

  it("answers with the question itself when no passage was sent and nothing was said", () => {
    const finished = researchPartner.finish(answer({ claims: [], not_found: [] }), ask, aditiContext());
    expect(finished.not_found).toEqual([{ question: ask.question }]);
    expect(finished.sources).toEqual([]);
  });

  it("drops references that were not sent and themes left with fewer than 2", () => {
    const themes = researchPartnerInput.parse({
      mode: "themes",
      item_ids: [ADITI_ITEMS.kolamThreshold.id, ADITI_ITEMS.lateriteWall.id, ADITI_ITEMS.bagruBlock.id],
    });
    const finished = researchPartner.finish(
      answer({
        claims: [],
        not_found: [],
        themes: [
          { name: "Earth", observation: "Laterite and dabu mud.", item_ids: [ADITI_ITEMS.lateriteWall.id, ADITI_ITEMS.bagruBlock.id, "item-gone"] },
          { name: "Thin", observation: "One left.", item_ids: [ADITI_ITEMS.kolamThreshold.id, "item-gone"] },
        ],
        from_your_references: [{ item_id: "item-gone", why: "x" }],
      }),
      themes,
      ctx,
    );
    expect(finished.themes).toEqual([{ name: "Earth", observation: "Laterite and dabu mud.", item_ids: [ADITI_ITEMS.lateriteWall.id, ADITI_ITEMS.bagruBlock.id] }]);
    expect(finished.from_your_references).toEqual([]);
  });
});

describe("research_partner: summary", () => {
  it("writes the mockup's AI log lines", () => {
    const finished = researchPartner.finish(answer(), ask, ctx);
    expect(researchPartner.summary(finished, ask)).toBe("Answered a question on dabu printing, with 2 sources");
    const none = researchPartner.finish(answer({ claims: [] }), ask, ctx);
    expect(researchPartner.summary(none, ask)).toBe("Answered a question on dabu printing; no reliable source found");
    const themes = researchPartnerInput.parse({ mode: "themes", item_ids: ["a", "b", "c", "d", "a"] });
    const four = answer({ themes: Array.from({ length: 4 }, (_, i) => ({ name: `T${i}`, observation: "o", item_ids: ["a", "b"] })) });
    expect(researchPartner.summary(four, themes)).toBe("Found 4 themes across 4 saved references");
  });
});

describe("research_partner: claims that only look sourced (the checker's probe)", () => {
  const dabu = aditiContext({
    passages: passages({
      ...PASSAGES.dabuProcess,
      passage: "Dabu is a mud resist printing technique. The mud is made of clay, lime and gum, and it is applied with a block.",
    }),
  });
  const who = researchPartnerInput.parse({ mode: "ask", question: "Who invented dabu and when?" });
  const invented = (quote: string): ResearchPartnerOutput => ({
    claims: [{ about: "who invented dabu", text: "Dabu was invented by the Chhipa community of Bagru in 1450.", source_id: "S1", quote }],
    not_found: [],
    themes: [],
    outliers: [],
    from_your_references: [],
    follow_up_questions: [],
    sources: [],
  });

  it("flags a 3-word quote, and an invented year and names under a real 5-word quote", () => {
    expect(researchPartner.check(invented("it is applied"), who, dabu)).toEqual([
      'claims[0] has a quote that is too short to check: copy at least 5 words from S1. Fix it, or move "who invented dabu" to not_found.',
    ]);
    expect(researchPartner.check(invented("it is applied with a block"), who, dabu)).toEqual([
      'claims[0] says "1450", "Chhipa", "Bagru", which S1 does not: say only what the passage says. Fix it, or move "who invented dabu" to not_found.',
    ]);
  });

  it("never shows such a claim with a source chip: finish moves it to not_found", () => {
    const finished = researchPartner.finish(invented("it is applied with a block"), who, dabu);
    expect(finished.claims).toEqual([]);
    expect(finished.sources).toEqual([]);
    expect(finished.not_found).toEqual([{ question: "who invented dabu" }]);
    expect(researchPartner.summary(finished, who)).toBe("Answered a question; no reliable source found");
  });
});

describe("research_partner: how many references are sent", () => {
  it("sends only the saved references that bear on the question when none are picked, with notes cut short", () => {
    const items = Array.from({ length: 400 }, (_, i) => ({
      id: `i${i}`,
      title: i % 50 === 0 ? `Dabu sample ${i}` : `Reference ${i}`,
      note: "y ".repeat(250),
      tags: [],
      palette: [],
      source: null,
    }));
    const { parts } = researchPartner.build(ask, aditiContext({ items }));
    const material = JSON.parse((parts[0] as { text: string }).text).material;
    expect(material.items.map((item: { id: string }) => item.id)).toEqual(["i0", "i50", "i100", "i150", "i200", "i250", "i300", "i350"]);
    expect((parts[0] as { text: string }).text.length).toBeLessThan(8_000);
    // A question that shares no words with any reference sends none.
    expect(referencesFor(researchPartnerInput.parse({ mode: "ask", question: "What is kalamkari?" }), aditiContext({ items }))).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------
// Research mode (the research agent's writer), patch 02 and patch 04.


const research = researchPartnerInput.parse({
  mode: "research",
  question: "How is dabu mud-resist printing done in Bagru?",
  topic: "dabu printing",
  resources: [
    { id: "R1", kind: "object", title: "Test dabu cloth", date: "2006", maker: "Test Printer, made", place: "Bagru", publisher: "Test Museum" },
    { id: "R2", kind: "image", title: "Test dabu blocks", date: null, maker: null, place: null, publisher: "Wikimedia Commons" },
    { id: "R3", kind: "paper", title: "Test study of dabu", date: "2016", maker: null, place: null, publisher: "Test Journal" },
  ],
  covers: ["how the mud resist is made"],
  places: ["Test Chennai museum, Chennai"],
});

const researchAnswer = (over: Partial<ResearchPartnerOutput> = {}): ResearchPartnerOutput =>
  answer({
    not_found: [{ question: "how long the mud takes to dry", who: "artisans" }],
    groups: [{ name: "Process", why: "These show the resist stages your brief asks about.", resource_ids: ["R1", "R2"], item_ids: [ADITI_ITEMS.bagruBlock.id] }],
    look_closer: [{ resource_id: "R1", prompt: "Sketch how the resist edge breaks along the border of the cloth." }],
    ...over,
  });

describe("research_partner: research mode", () => {
  it("shows the writer the cards as short lines and the places, never a link, and asks it to cover the plan's points", () => {
    const { parts } = researchPartner.build(research, ctx);
    const [material, sources, request] = parts.map((part) => JSON.parse((part as { text: string }).text));
    expect(material.material.resources.map((resource: { id: string }) => resource.id)).toEqual(["R1", "R2", "R3"]);
    expect(material.material.places_to_visit).toEqual(["Test Chennai museum, Chennai"]);
    expect(sources.sources).toHaveLength(2);
    expect(request.request).toMatchObject({ mode: "research", covers: ["how the mud resist is made"], passages_sent: ["S1", "S2"] });
    expect(JSON.stringify(parts)).not.toContain("https://");
  });

  it("accepts groups and look-closer prompts tied to sent cards, and flags unknown cards and thin groups", () => {
    expect(researchPartner.check(researchAnswer(), research, ctx)).toEqual([]);
    const issues = researchPartner.check(
      researchAnswer({
        groups: [{ name: "Thin", why: "One card.", resource_ids: ["R1", "R9"], item_ids: [] }],
        look_closer: [{ resource_id: "R7", prompt: "Look closely." }],
      }),
      research,
      ctx,
    );
    expect(issues).toEqual([
      "groups[0].resource_ids has R9, which is not a resource id in material.resources.",
      'groups[0] "Thin" needs at least 2 different resources.',
      "look_closer[0].resource_id R7 is not a resource id in material.resources.",
    ]);
  });

  it("finishes with who to ask kept on each gap, groups and prompts on sent cards only", () => {
    const finished = researchPartner.finish(
      researchAnswer({ groups: [{ name: "Process", why: "For the brief.", resource_ids: ["R1", "R2", "R9"], item_ids: ["item-gone"] }] }),
      research,
      ctx,
    );
    expect(finished.not_found).toEqual([{ question: "how long the mud takes to dry", who: "artisans" }]);
    expect(finished.groups).toEqual([{ name: "Process", why: "For the brief.", resource_ids: ["R1", "R2"], item_ids: [] }]);
    expect(finished.look_closer).toEqual([{ resource_id: "R1", prompt: "Sketch how the resist edge breaks along the border of the cloth." }]);
    expect(finished.sources.map((source) => source.id)).toEqual(["S1", "S2"]);
  });

  it("writes the AI log's line with the cards found", () => {
    expect(researchPartner.summary(researchPartner.finish(researchAnswer(), research, ctx), research)).toBe("Answered a question on dabu printing, with 2 sources and 3 resources");
  });
});

describe("research_partner: patch 02, sources stays out of the model's schema", () => {
  it("in both dialects", () => {
    for (const dialect of ["strict", "gemini"] as const) {
      const wire = wireSchema(researchPartner.output, dialect) as { properties: Record<string, unknown> };
      expect(Object.keys(wire.properties)).not.toContain("sources");
      expect(Object.keys(wire.properties)).toEqual(expect.arrayContaining(["claims", "not_found", "groups", "look_closer"]));
    }
  });

  it("whatever a model writes there anyway is dropped, and the finished answer has every field", () => {
    const parsed = researchPartner.output.parse({ ...researchAnswer(), sources: [{ id: "S1", url: "https://invented.example" }] });
    expect(parsed.sources).toEqual([]);
    const minimal = researchPartner.output.parse({ claims: [], not_found: [{ question: "q" }], themes: [], outliers: [], from_your_references: [], follow_up_questions: [] });
    expect(minimal).toMatchObject({ groups: [], look_closer: [], not_found: [{ question: "q", who: null }] });
  });
});

describe("research_partner: patch 04, no invented organisations or links in its own words", () => {
  it("flags an organisation no passage, card or reference names, for the repair call", () => {
    const issues = researchPartner.check(
      researchAnswer({ follow_up_questions: ["Contact the Chennai Handloom and Handicrafts Development Corporation for printers."] }),
      research,
      ctx,
    );
    expect(issues).toEqual([
      'follow_up_questions[0] names "Chennai Handloom and Handicrafts Development Corporation", which no passage, resource or reference names. Remove it; to say who could help, use not_found\'s who or a plain description.',
    ]);
  });

  it("accepts names the data gives (a card's publisher, a place) and plain labels", () => {
    expect(
      researchPartner.check(
        researchAnswer({
          follow_up_questions: ["Ask the Test Chennai museum about its dabu samples."],
          groups: [{ name: "Archive Collections", why: "Records from the Test Museum for your brief.", resource_ids: ["R1", "R2"], item_ids: [] }],
        }),
        research,
        ctx,
      ),
    ).toEqual([]);
  });

  it("flags links, and drops whatever still has one or an invented name when finishing", () => {
    const withLink = researchAnswer({ look_closer: [{ resource_id: "R1", prompt: "See www.free-prints.example for more." }] });
    expect(researchPartner.check(withLink, research, ctx)).toEqual(["look_closer[0].prompt has a link or web address. Remove it: Notch adds the sources' links itself."]);
    expect(researchPartner.finish(withLink, research, ctx).look_closer).toEqual([]);
    const invented = researchAnswer({ follow_up_questions: ["Write to the Bagru Printers Welfare Society.", "Ask the printers about drying."] });
    expect(researchPartner.finish(invented, research, ctx).follow_up_questions).toEqual(["Ask the printers about drying."]);
  });

  it("checks ask mode too (the spike's ra09)", () => {
    const issues = researchPartner.check(
      answer({ claims: [], not_found: [{ question: "Chennai printers" }], follow_up_questions: ["Contact the Chennai Handloom and Handicrafts Development Corporation."] }),
      researchPartnerInput.parse({ mode: "ask", question: "Which Chennai printers do single-metre digital printing?" }),
      aditiContext(),
    );
    expect(issues).toHaveLength(1);
  });
});

describe("research_partner: what counts", () => {
  it("counts an answer with a sourced claim, never one that found no reliable source", () => {
    expect(researchPartner.counts?.(answer(), ask)).toBe(true);
    expect(researchPartner.counts?.(answer({ claims: [] }), ask)).toBe(false);
  });
});
