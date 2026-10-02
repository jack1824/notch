import { describe, expect, it } from "vitest";
import { rangeCriticInput as planToCriticInput, sampleRangeLooks } from "@/lib/range";
import { ADITI_BRIEF, aditiContext, goldenCase, kabirContext, PASSAGES, passages } from "../eval";
import type { CapabilityDef, StudentContext } from "../types";
import { CAPABILITIES, mockJuryFeedback } from ".";
import { redact, replacementFor, WITHHELD, withheldNamesSchema, withholdNames } from "./withhold";

// Names the student may not publish never reach a provider, the finished answer or the AI log,
// in any capability (judge.md §5, "Send artisans without recorded consent by role, not name").

const NAME = "Rukhsana Bano";
const LEAK = /rukhsana|bano/i;

type Def = CapabilityDef<unknown, unknown>;

/** A context that names her everywhere the store could: the project's title and description, item titles and notes. */
function namedContext(base: StudentContext): StudentContext {
  return {
    ...base,
    project: base.project
      ? { ...base.project, title: `${base.project.title} with ${NAME}`, description: `${base.project.description} Printed with ${NAME} in Bagru.` }
      : null,
    items: base.items.map((item, i) => (i < 2 ? { ...item, title: `${NAME} at her table`, note: `${item.note ?? ""} ${NAME} carved this.` } : item)),
  };
}

const fixtureOf = (id: string) => goldenCase(id).fixture!;

/** Each definition with an input that names her in its own free text too. */
function cases(): { name: string; def: Def; input: Record<string, unknown>; ctx: StudentContext }[] {
  const as = (def: unknown) => def as Def;
  const range = planToCriticInput(sampleRangeLooks());
  return [
    {
      name: "writing",
      def: as(CAPABILITIES.writing),
      input: { target: "caption", notes: [{ kind: "stage", ref: "research", label: `Visit to ${NAME}`, text: `${NAME} showed me the dabu.` }], request: `Thank ${NAME}.` },
      ctx: aditiContext(),
    },
    { name: "brief_decoder", def: as(CAPABILITIES.brief_decoder), input: { ...(fixtureOf("bd01").input as object), brief: `${ADITI_BRIEF}\nCluster contact: ${NAME}.` }, ctx: fixtureOf("bd01").ctx },
    {
      name: "mock_jury",
      def: as(CAPABILITIES.mock_jury),
      input: { ...(fixtureOf("mj01").input as object), request: `Ask about ${NAME}.`, ai_log: [`Caption drafted from your ${NAME} notes`] },
      ctx: fixtureOf("mj01").ctx,
    },
    { name: "mock_jury feedback", def: as(mockJuryFeedback), input: { ...(fixtureOf("jf01").input as object), answer: `${NAME} taught me the resist.` }, ctx: fixtureOf("jf01").ctx },
    {
      name: "research_partner ask",
      def: as(CAPABILITIES.research_partner),
      input: { mode: "ask", question: `What did ${NAME} mean about dabu drying?`, topic: `dabu with ${NAME}` },
      ctx: aditiContext({ passages: passages(PASSAGES.dabuProcess) }),
    },
    { name: "research_partner themes", def: as(CAPABILITIES.research_partner), input: { ...(fixtureOf("rt03").input as object), question: `Themes for ${NAME}?` }, ctx: fixtureOf("rt03").ctx },
    {
      name: "provocations",
      def: as(CAPABILITIES.provocations),
      input: { stage: { key: "mood", label: `Mood with ${NAME}` }, focus: `What ${NAME} said about rain.` },
      ctx: aditiContext(),
    },
    {
      name: "range_critic",
      def: as(CAPABILITIES.range_critic),
      input: { ...range, looks: range.looks.map((look, i) => (i === 0 ? { ...look, title: `For ${NAME}` } : look)), concept: `Workwear for ${NAME}'s dye yard.` },
      ctx: kabirContext(),
    },
    {
      name: "technical_checker",
      def: as(CAPABILITIES.technical_checker),
      input: {
        subject: "tech_pack",
        data: { maker: NAME, sizes: ["S", "M"] },
        rules: [{ id: "grading", status: "warning", title: "Grading", message: `Sizes checked by ${NAME} skip M.` }],
        use: `Apron for ${NAME}`,
      },
      ctx: kabirContext(),
    },
  ];
}

describe("withholdNames and redact", () => {
  it("replaces a name with its role, longer names first, whole words only", () => {
    const names = withheldNamesSchema.parse(["Ramesh", { name: "Ramesh Chhipa", role: "the master printer" }]);
    expect(withholdNames("Ramesh Chhipa and RAMESH, not Rameshwaram.", names)).toBe(`[the master printer] and ${WITHHELD}, not Rameshwaram.`);
    expect(replacementFor({ name: "x", role: null })).toBe(WITHHELD);
  });

  it("redacts every word at any depth and leaves ids, refs, keys and links alone", () => {
    const value = { id: NAME, title: NAME, notes: [{ ref: NAME, text: `By ${NAME}` }], item_ids: [NAME], url: `https://x.example/${NAME}`, n: 3 };
    expect(redact(value, [NAME])).toEqual({ id: NAME, title: WITHHELD, notes: [{ ref: NAME, text: `By ${WITHHELD}` }], item_ids: [NAME], url: `https://x.example/${NAME}`, n: 3 });
    expect(redact(value, [])).toBe(value);
  });
});

describe("withheld names in every capability", () => {
  for (const { name, def, input, ctx } of cases()) {
    it(`${name}: no name in what is sent, though she is named in the context and the input`, () => {
      const named = namedContext(ctx);
      const parsed = def.input.parse({ ...input, withheld_names: [NAME] });
      const sent = def.build(parsed, named).parts.map((part) => (part as { text: string }).text).join("\n");
      expect(sent).not.toMatch(LEAK);
      expect(sent).toContain(WITHHELD);
      // Without the name listed, the same request does carry it: the redaction is what removes it.
      const open = def.build(def.input.parse(input), named).parts.map((part) => (part as { text: string }).text).join("\n");
      expect(open).toMatch(LEAK);
    });
  }

  it("finish() takes a name the model wrote out of every capability's answer, and summary() never shows one", () => {
    const named = (def: Def, input: Record<string, unknown>, ctx: StudentContext, output: unknown) => {
      const parsed = def.input.parse({ ...input, withheld_names: [NAME] });
      const finished = def.finish(def.output.parse(output), parsed, ctx);
      expect(JSON.stringify(finished)).not.toMatch(LEAK);
      expect(def.summary(finished, parsed)).not.toMatch(LEAK);
    };
    const [writing, brief, jury, feedback, ask, , provocations, range, technical] = cases();
    named(writing.def, writing.input, writing.ctx, { draft: `${NAME} showed me.`, based_on: [], gaps: [`Ask ${NAME}`], placeholders_kept: [] });
    named(brief.def, brief.input, brief.ctx, {
      requirements: [`Work with ${NAME}`],
      deliverables: [],
      constraints: [],
      questions_for_faculty: [],
      dates_in_brief: [],
      milestones: [{ week_from: 1, week_to: 2, task: `Visit ${NAME}`, stage: null, starts_on: null, ends_on: null }],
      checklist_additions: [],
      unreadable: null,
    });
    named(jury.def, jury.input, jury.ctx, {
      questions: Array.from({ length: 8 }, (_, i) => ({ level: i === 0 ? "warm_up" : i === 7 ? "hard" : "core", text: `How did ${NAME} help, part ${i}?`, covers: "Credit.", grounded_in: [] })),
    });
    named(feedback.def, feedback.input, feedback.ctx, { strong: `You credited ${NAME}.`, missing: null, follow_up: null });
    named(ask.def, ask.input, ask.ctx, {
      claims: [],
      not_found: [{ question: `what ${NAME} said` }],
      themes: [],
      outliers: [],
      from_your_references: [],
      follow_up_questions: [`Ask ${NAME} again.`],
      sources: [],
    });
    named(provocations.def, provocations.input, provocations.ctx, {
      provocations: Array.from({ length: 5 }, (_, i) => ({ type: i % 2 ? "question" : "reversal", text: `What would ${NAME} change ${i}?`, grounded_in: [] })),
    });
    named(range.def, range.input, range.ctx, { observations: [{ area: "cohesion", finding: `Look 1 is for ${NAME}.`, looks: [1], suggestion: "Is that the point?" }] });
    named(technical.def, technical.input, technical.ctx, { explanations: [{ rule_id: "grading", plain_language: `${NAME} skipped M.`, suggested_fix: "Grade M." }], extra_issues: [], issues: [] });
  });
});
