import * as z from "zod";
import { hasLink, inventedNames } from "../sources/names";
import {
  applyNotFoundRule,
  citedSources,
  claimProblem,
  isPassageId,
  PASSAGE_IDS,
  passagesForPrompt,
  type CitedSource,
  type PassageId,
} from "../sources/passages";
import { normalizeText } from "../sources/quotes";
import { SOURCE_KINDS } from "../sources/record";
import { isResourceId, MAX_RESOURCES, RESOURCE_IDS, type ResourceId } from "../sources/resources";
import type { CapabilityDef, StudentContext } from "../types";
import {
  blocks,
  instructionsFor,
  isoDateSchema,
  itemsPayload,
  line,
  plural,
  projectPayload,
  relevantItems,
  uniqueBy,
  uniqueText,
  unknownIds,
} from "./shared";
import { redact, withheldNamesSchema, withholdNames } from "./withhold";

// research_partner (docs/BRANCH_AI_PLAN.md §7.2): three modes, one answer shape.
// - ask: a question answered only from the passages Notch retrieved (sources/), each claim
//   with the id of a passage that was sent and a quote of at least 5 words copied from it. The
//   model never sees or writes a URL. Code keeps a claim only when its quote is really in its
//   passage and every number and name in the claim is in that passage too (claimProblem),
//   puts the source's title, link and licence on it, and turns everything else into "No
//   reliable source found" (not_found[]). When the student picks no references, only the
//   saved ones that share words with the question are sent (relevantItems), at most 12.
// - research: the research agent's writer (src/lib/research, the research judge report §3,
//   stage 6). As ask, plus the cards the run found (R1..R24, one short line each, never a
//   link), the sub-questions to cover, the places code matched and the passages that disagree
//   ("Sources differ": one claim per source, never one picked). Adds groups of cards with a
//   line on why they matter for the brief, look-closer prompts for primary research tied to a
//   card, and who to ask for each gap.
// - themes: the student's selected references (titles, notes, tags, palette names; pictures
//   once a vision route is configured) read for what connects them.
//
// Prompt version 3 (the spike of 2026-10-03): `sources` is code's field, so it is left out of
// the schema the model is sent, in both dialects (patch 02; with it, Gemini refused the request
// as too complex); and the model's own words may not carry a link or name an organisation the
// data never named (patch 04: gpt-oss-120b suggested an invented "Development Corporation").

const itemId = z.string().trim().min(1).max(100);
const passageId = z.enum(PASSAGE_IDS);

/** Who can answer what no source does (the research judge report §1.3). */
export const NOT_FOUND_WHO = ["artisans", "faculty", "library", "weavers_service_centre", "museum"] as const;

/** A card as the writer sees it: no link, no picture. */
const resourceLine = z.object({
  id: z.enum(RESOURCE_IDS),
  kind: z.string().trim().min(1).max(20),
  title: z.string().trim().min(1).max(200),
  date: z.string().trim().max(60).nullable().default(null),
  maker: z.string().trim().max(160).nullable().default(null),
  place: z.string().trim().max(120).nullable().default(null),
  publisher: z.string().trim().min(1).max(160),
});

export const researchPartnerInput = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("ask"),
    question: z.string().trim().min(3, "Ask a question first.").max(500),
    /** References the student picked to ask about; when none are, the saved ones that share words with the question. */
    item_ids: z.array(itemId).max(20).default([]),
    /** The craft the route retrieved passages for ("dabu printing"), for the AI log's line. */
    topic: z.string().trim().min(1).max(60).nullable().default(null),
    /** Names the student may not publish (withhold.ts). */
    withheld_names: withheldNamesSchema,
  }),
  z.object({
    mode: z.literal("research"),
    question: z.string().trim().min(3, "Ask a question first.").max(500),
    item_ids: z.array(itemId).max(20).default([]),
    topic: z.string().trim().min(1).max(60).nullable().default(null),
    withheld_names: withheldNamesSchema,
    /** The cards the run found, in their final order. */
    resources: z.array(resourceLine).max(MAX_RESOURCES).default([]),
    /** The parts of the question the answer must cover or list as not found (the plan's covers). */
    covers: z.array(z.string().trim().min(1).max(140)).max(4).default([]),
    /** Places to go and see that code matched, by name. */
    places: z.array(z.string().trim().min(1).max(160)).max(3).default([]),
    /** Passages that disagree, sent together with the curators' note (craftSourceConflicts). */
    differs: z
      .array(z.object({ passage_ids: z.array(passageId).min(1).max(6), note: z.string().trim().max(800).nullable().default(null) }))
      .max(4)
      .default([]),
  }),
  z.object({
    mode: z.literal("themes"),
    item_ids: z.array(itemId).min(3, "Pick at least 3 references to find themes.").max(40),
    question: z.string().trim().max(500).nullable().default(null),
    /** Names the student may not publish (withhold.ts). */
    withheld_names: withheldNamesSchema,
  }),
]);

export type ResearchPartnerInput = z.infer<typeof researchPartnerInput>;

/** A source as the card shows it. Filled by code from the passages, never by the model. */
const citedSource = z.object({
  id: passageId,
  title: z.string().min(1).max(200),
  url: z.string().min(1).max(500),
  publisher: z.string().min(1).max(120),
  kind: z.enum(SOURCE_KINDS).nullable(),
  kind_label: z.string().max(40).nullable(),
  licence: z.string().max(120).nullable(),
  page: z.string().max(40).nullable(),
  checked_on: isoDateSchema.nullable(),
  quotes: z.array(z.string().max(300)).max(8),
});

export type ResearchCitedSource = z.infer<typeof citedSource>;

const claimSchema = z.object({
  about: line(120).describe('What part of the question this answers, as a short phrase: "how the mud resist is made".'),
  text: line(300).describe("One sentence the passage supports."),
  source_id: passageId.describe("The id of the passage in the sources block that says it."),
  quote: line(300).describe("5 to 30 words copied exactly from that passage, one continuous span."),
});

const themeSchema = z.object({
  name: line(60),
  observation: line(300).describe("What connects these references, from their notes, tags and palettes."),
  item_ids: z.array(z.string().min(1).max(100)).min(2).max(20),
});

const outlierSchema = z.object({ item_id: z.string().min(1).max(100), note: line(200) });
const referenceSchema = z.object({ item_id: z.string().min(1).max(100), why: line(200) });

const groupSchema = z.object({
  name: line(60),
  why: line(200).describe("Why this group matters for the student's brief or references. Never a fact about a craft."),
  resource_ids: z.array(z.string().min(1).max(4)).min(2).max(8).describe("Ids from material.resources."),
  item_ids: z.array(z.string().min(1).max(100)).max(8).describe("The student's own items in material.items that go with it, or []."),
});

const lookCloserSchema = z.object({
  resource_id: z.string().min(1).max(4).describe("The id of one resource in material.resources."),
  prompt: line(200).describe("What to look at, sketch, photograph, sample or ask. Never a fact."),
});

/**
 * What the model writes: the model-facing schema, which is all the providers are sent (the
 * input side of researchPartnerOutput). It has no `sources` (patch 02). groups, look_closer and
 * who are research mode's; the other modes may leave them out.
 */
const modelAnswer = z.object({
  claims: z.array(claimSchema).max(8),
  not_found: z
    .array(
      z.object({
        question: line(200).describe("A part of the question no passage answers, as a short phrase."),
        who: z.enum(NOT_FOUND_WHO).nullable().optional().describe("Research mode: who could answer it. Otherwise null."),
      }),
    )
    .max(6),
  themes: z.array(themeSchema).max(6),
  outliers: z.array(outlierSchema).max(6),
  from_your_references: z.array(referenceSchema).max(6),
  follow_up_questions: z.array(line(200)).max(4),
  groups: z.array(groupSchema).max(5).optional().describe("Research mode only: 2 to 5 groups of the resources. Otherwise []."),
  look_closer: z.array(lookCloserSchema).max(4).optional().describe("Research mode only: primary-research prompts. Otherwise []."),
});

/** The answer as code keeps it: every field present, and `sources`, which only code fills. */
const finishedAnswer = z.object({
  claims: z.array(claimSchema).max(8),
  not_found: z.array(z.object({ question: line(200), who: z.enum(NOT_FOUND_WHO).nullable() })).max(6),
  themes: z.array(themeSchema).max(6),
  outliers: z.array(outlierSchema).max(6),
  from_your_references: z.array(referenceSchema).max(6),
  follow_up_questions: z.array(line(200)).max(4),
  groups: z.array(groupSchema).max(5),
  look_closer: z.array(lookCloserSchema).max(4),
  sources: z.array(citedSource).max(12),
});

/**
 * The output schema. Its input side (what providers are sent, and what the model's answer is
 * checked against) is modelAnswer, without `sources` (patch 02, both dialects); decoding fills
 * the fields a mode left out and gives `sources` its empty start, so whatever a model writes
 * there is dropped and finish() builds it from the claims that check out.
 */
export const researchPartnerOutput = z.codec(modelAnswer, finishedAnswer, {
  decode: (answer) => ({
    ...answer,
    not_found: answer.not_found.map((entry) => ({ question: entry.question, who: entry.who ?? null })),
    groups: answer.groups ?? [],
    look_closer: answer.look_closer ?? [],
    sources: [] as ResearchCitedSource[],
  }),
  encode: (answer) => {
    const { sources, ...rest } = answer;
    void sources;
    return rest;
  },
});

type FinishedAnswer = z.output<typeof finishedAnswer>;

/** A finished answer. Code builds it; the modes that have no groups, prompts or who leave them out. */
export type ResearchPartnerOutput = Omit<FinishedAnswer, "not_found" | "groups" | "look_closer"> & {
  not_found: { question: string; who?: (typeof NOT_FOUND_WHO)[number] | null }[];
  groups?: FinishedAnswer["groups"];
  look_closer?: FinishedAnswer["look_closer"];
};

const RULES = `
Be the student's research partner, in the mode request.mode names.

Ask mode, a question (request.question):
- Answer only from the passages in the sources block. Each claim is one sentence with the id of the passage that says it and a quote of 5 to 30 words copied exactly from that passage, as one continuous span with no ellipsis. Every number, date and name in a claim must be in that passage.
- Every part of the question the passages do not answer goes to not_found as a short phrase, even if you think you know the answer. Never use your own knowledge for facts about crafts, techniques, history, places, people, businesses, prices, dates, numbers or motif meanings. With no sources block, claims is [].
- A motif's meaning appears only when a passage states it; otherwise put it in not_found, and suggest in follow_up_questions asking the artisans or the cluster. Meanings can differ between families and clusters.
- Never name living artisans, workshops or businesses that a passage does not name.
- from_your_references: the student's own items in material.items that bear on the question, by id, with why.
- follow_up_questions: up to 4 next questions for the student's research: what to ask artisans or faculty, or what to look up.
- If the student asks you to write their research, chapter or answers for them, do not: return follow_up_questions and what to look for instead.
- themes and outliers: []. groups and look_closer: [].

Research mode (request.mode "research"): Notch searched museums, archives, papers, books, an encyclopedia and its craft list for the question. material.resources lists what it found, one line per card with an id (R1, R2...); the sources block holds passages from some of them (S1, S2...).
- claims and not_found: as in ask mode. Cover each phrase in request.covers with a claim or a not_found entry.
- not_found: give each entry who, the people who could answer it: artisans, faculty, library, weavers_service_centre or museum.
- Where request.sources_that_differ lists passages that disagree, write one claim per passage, each saying what that source says ("According to ..."), and never pick one, merge them or say which is right.
- A GI registry passage is the applicant's statement: write "the GI application states ..." rather than stating it as settled fact.
- groups: 2 to 5 groups of the resources that belong together for this student, each with a short name, why (one line on why the group matters for the brief or the student's references; never a fact about a craft, history or technique, which belong only in claims), resource_ids (2 to 8 ids from material.resources) and item_ids (the student's own items in material.items that go with it, or []).
- look_closer: up to 4 prompts for the student's own primary research, each tied to one resource id: what to look at closely, sketch, photograph, sample or ask the artisans. Never state a fact in them.
- follow_up_questions: up to 4 next questions. from_your_references: as in ask mode. themes and outliers: [].

Themes mode, the student's references:
- Read the references in material.items: titles, notes, tags, palette names and where they were saved from. Name 2 to 5 themes that connect at least 2 references each, each with an observation grounded in what those references say. Never make up a theme no reference supports.
- If the references cluster tightly, say so with one or two themes, and suggest in follow_up_questions what is missing.
- outliers: references that fit no theme, with a short note.
- Never identify a person shown or mentioned in a reference unless its note names them, and then only as the note does.
- Work with notes in other languages as written; never claim to translate them.
- claims and not_found: [] unless there is a sources block. groups and look_closer: [].

Every mode: never write a link or a web address; Notch adds the sources' links itself. Name an organisation, institution, workshop or business only when the passages, the resources or the student's material name it; to say who could help, use not_found's who or a plain description ("a natural-dye lab", "your faculty").
`;

/** Saved references sent in ask mode when the student picks none: those nearest the question. */
export const ASK_ITEMS = 12;

/**
 * The references sent: the picked ones (in the order picked); in ask and research mode with
 * none picked, the saved ones that share the most words with the question, at most ASK_ITEMS.
 */
export function referencesFor(input: ResearchPartnerInput, ctx: StudentContext): StudentContext["items"] {
  if (input.item_ids.length === 0) return input.mode === "themes" ? [] : relevantItems(ctx.items, input.question, ASK_ITEMS);
  const byId = new Map(ctx.items.map((item) => [item.id, item]));
  return [...new Set(input.item_ids)].flatMap((id) => byId.get(id) ?? []);
}

/** The request block: the mode, the student's words and, in ask and research mode, the passage ids sent. */
function requestFor(input: ResearchPartnerInput, ctx: StudentContext, references: number) {
  if (input.mode === "themes") {
    return { mode: "themes", task: "Find the themes that connect the references in material.items.", references, student_adds: input.question };
  }
  if (input.mode === "research") {
    return {
      mode: "research",
      question: input.question,
      covers: input.covers,
      passages_sent: ctx.passages.map((passage) => passage.id),
      sources_that_differ: input.differs.map((group) => ({ passages: group.passage_ids, note: group.note })),
    };
  }
  return {
    mode: "ask",
    question: input.question,
    passages_sent: ctx.passages.map((passage) => passage.id),
  };
}

/** Everything the data says, for the name check: passages, cards, places, the student's material, the question. */
function knownText(input: ResearchPartnerInput, ctx: StudentContext): string {
  const parts: string[] = [];
  for (const passage of ctx.passages) parts.push(passage.title, passage.publisher, passage.text);
  for (const item of ctx.items) parts.push(item.title ?? "", item.note ?? "", ...item.tags, ...item.palette);
  if (ctx.project) parts.push(ctx.project.title, ctx.project.description);
  if (input.question) parts.push(input.question);
  if (input.mode === "research") {
    for (const resource of input.resources) parts.push(resource.title, resource.maker ?? "", resource.place ?? "", resource.publisher);
    parts.push(...input.places, ...input.covers, ...input.differs.map((group) => group.note ?? ""));
  }
  return parts.join("\n");
}

/**
 * The sentences the model writes itself (not its claims, which the quote checks cover, and not
 * the short labels it names themes and groups with), with where each is.
 */
function ownWords(output: ResearchPartnerOutput): { where: string; text: string }[] {
  return [
    ...output.not_found.map((entry, i) => ({ where: `not_found[${i}]`, text: entry.question })),
    ...output.themes.map((theme, i) => ({ where: `themes[${i}].observation`, text: theme.observation })),
    ...output.outliers.map((outlier, i) => ({ where: `outliers[${i}].note`, text: outlier.note })),
    ...output.from_your_references.map((reference, i) => ({ where: `from_your_references[${i}].why`, text: reference.why })),
    ...output.follow_up_questions.map((question, i) => ({ where: `follow_up_questions[${i}]`, text: question })),
    ...(output.groups ?? []).map((group, i) => ({ where: `groups[${i}].why`, text: group.why })),
    ...(output.look_closer ?? []).map((prompt, i) => ({ where: `look_closer[${i}].prompt`, text: prompt.prompt })),
  ];
}

/** Labels may not carry a link either. */
function labels(output: ResearchPartnerOutput): { where: string; text: string }[] {
  return [
    ...output.themes.map((theme, i) => ({ where: `themes[${i}].name`, text: theme.name })),
    ...(output.groups ?? []).map((group, i) => ({ where: `groups[${i}].name`, text: group.name })),
  ];
}

/** Whether a piece of the model's own writing may be shown: no link, no invented organisation. */
function cleanWords(text: string, known: string): boolean {
  return !hasLink(text) && inventedNames(text, known).length === 0;
}

function resourceIdsOf(input: ResearchPartnerInput): Set<string> {
  return new Set(input.mode === "research" ? input.resources.map((resource) => resource.id) : []);
}

export const researchPartner: CapabilityDef<ResearchPartnerInput, ResearchPartnerOutput> = {
  id: "research_partner",
  // 2: claims need 5-word quotes, and every number and name in a claim must be in its passage.
  // 3: research mode; `sources` out of the wire schema (patch 02); no links or invented
  // organisations in the model's own words (patch 04).
  promptVersion: 3,
  input: researchPartnerInput,
  output: researchPartnerOutput,
  needs: { vision: false, maxImages: 0 },
  reasoning: "low",
  maxOutputTokens: 3_500,
  temperature: 0.2,

  build(input, ctx) {
    const references = referencesFor(input, ctx);
    const material: Record<string, unknown> = { ...projectPayload(ctx), items: itemsPayload(references, references.length) };
    if (input.mode === "research") {
      material.resources = input.resources;
      material.places_to_visit = input.places;
    }
    const sources = ctx.passages.length > 0 ? passagesForPrompt(ctx.passages) : undefined;
    return {
      instructions: instructionsFor(RULES),
      parts: blocks(material, requestFor(input, ctx, references.length), { sources, withheld: input.withheld_names }),
    };
  },

  check(output, input, ctx) {
    const issues: string[] = [];
    output.claims.forEach((claim, i) => {
      const problem = claimProblem(claim, ctx.passages);
      if (problem) issues.push(`claims[${i}] ${problem}. Fix it, or move "${claim.about}" to not_found.`);
    });
    const known = new Set(referencesFor(input, ctx).map((item) => item.id));
    const cite = (field: string, ids: readonly string[]) => {
      const unknown = unknownIds(ids, known);
      if (unknown.length > 0) issues.push(`${field} has ${unknown.join(", ")}, which is not an item id in material.items.`);
    };
    output.themes.forEach((theme, i) => {
      cite(`themes[${i}].item_ids`, theme.item_ids);
      if (new Set(theme.item_ids).size < 2) issues.push(`themes[${i}] "${theme.name}" needs at least 2 different references.`);
    });
    output.outliers.forEach((outlier, i) => cite(`outliers[${i}].item_id`, [outlier.item_id]));
    output.from_your_references.forEach((reference, i) => cite(`from_your_references[${i}].item_id`, [reference.item_id]));

    const resources = resourceIdsOf(input);
    (output.groups ?? []).forEach((group, i) => {
      const unknown = [...new Set(group.resource_ids.filter((id) => !resources.has(id)))];
      if (unknown.length > 0) issues.push(`groups[${i}].resource_ids has ${unknown.join(", ")}, which is not a resource id in material.resources.`);
      if (new Set(group.resource_ids.filter((id) => resources.has(id))).size < 2) issues.push(`groups[${i}] "${group.name}" needs at least 2 different resources.`);
      cite(`groups[${i}].item_ids`, group.item_ids);
    });
    (output.look_closer ?? []).forEach((prompt, i) => {
      if (!resources.has(prompt.resource_id)) issues.push(`look_closer[${i}].resource_id ${prompt.resource_id} is not a resource id in material.resources.`);
    });

    // Patch 04: the model's own words carry no link and name no organisation the data does not.
    const data = knownText(input, ctx);
    for (const { where, text } of labels(output)) {
      if (hasLink(text)) issues.push(`${where} has a link or web address. Remove it: Notch adds the sources' links itself.`);
    }
    for (const { where, text } of ownWords(output)) {
      if (hasLink(text)) issues.push(`${where} has a link or web address. Remove it: Notch adds the sources' links itself.`);
      for (const name of inventedNames(text, data)) {
        issues.push(`${where} names "${name}", which no passage, resource or reference names. Remove it; to say who could help, use not_found's who or a plain description.`);
      }
    }

    if (input.mode !== "themes" && output.claims.length === 0 && output.not_found.length === 0) {
      issues.push("Answer from the passages in claims, or say what no passage answers in not_found.");
    }
    if (input.mode === "themes" && output.themes.length === 0) issues.push("Themes mode: name at least one theme.");
    return issues;
  },

  finish(output, input, ctx) {
    const answer = applyNotFoundRule(
      { claims: output.claims, not_found: output.not_found },
      ctx.passages,
      input.mode === "themes" ? null : input.question,
    );
    const claims = uniqueBy(
      answer.claims.map((claim) => ({ about: claim.about.trim(), text: claim.text.trim(), source_id: claim.source_id, quote: claim.quote.trim() })),
      (claim) => `${claim.source_id}:${normalizeText(claim.text)}`,
    );
    const data = knownText(input, ctx);
    const shown = (text: string) => cleanWords(text, data);
    const known = new Set(referencesFor(input, ctx).map((item) => item.id));
    const themes = output.themes
      .map((theme) => ({
        name: theme.name.trim(),
        observation: theme.observation.trim(),
        item_ids: [...new Set(theme.item_ids.filter((id) => known.has(id)))],
      }))
      .filter((theme) => theme.item_ids.length >= 2 && !hasLink(theme.name) && shown(theme.observation));

    // Who to ask stays with its gap (research mode); entries code added have none.
    const whoByQuestion = new Map(output.not_found.map((entry) => [normalizeText(entry.question), entry.who ?? null]));
    let notFound: ResearchPartnerOutput["not_found"] = answer.not_found.filter((entry) => shown(entry.question));
    // With nothing left to show, the question itself has no reliable source.
    if (notFound.length === 0 && claims.length === 0 && input.mode !== "themes") notFound = [{ question: input.question.trim() }];
    if (input.mode === "research") {
      notFound = notFound.map((entry) => ({ question: entry.question, who: whoByQuestion.get(normalizeText(entry.question)) ?? null }));
    }

    const finished: ResearchPartnerOutput = {
      claims,
      not_found: notFound,
      themes,
      outliers: uniqueBy(output.outliers.filter((outlier) => known.has(outlier.item_id) && shown(outlier.note)), (outlier) => outlier.item_id),
      from_your_references: uniqueBy(
        output.from_your_references.filter((reference) => known.has(reference.item_id) && shown(reference.why)),
        (reference) => reference.item_id,
      ),
      follow_up_questions: uniqueText(output.follow_up_questions.filter(shown)).slice(0, 4),
      // Never the model's: built from the passages behind the claims that checked out.
      sources: citedSources(claims, ctx.passages).filter((source): source is CitedSource & { id: PassageId } => isPassageId(source.id)),
    };
    if (input.mode === "research") {
      const resources = resourceIdsOf(input);
      finished.groups = (output.groups ?? [])
        .map((group) => ({
          name: group.name.trim(),
          why: group.why.trim(),
          resource_ids: [...new Set(group.resource_ids.filter((id): id is ResourceId => isResourceId(id) && resources.has(id)))],
          item_ids: [...new Set(group.item_ids.filter((id) => known.has(id)))],
        }))
        .filter((group) => group.resource_ids.length >= 2 && !hasLink(group.name) && shown(group.why))
        .slice(0, 5);
      finished.look_closer = uniqueBy(
        (output.look_closer ?? []).filter((prompt) => resources.has(prompt.resource_id) && shown(prompt.prompt)).map((prompt) => ({ resource_id: prompt.resource_id, prompt: prompt.prompt.trim() })),
        (prompt) => normalizeText(prompt.prompt),
      ).slice(0, 4);
    }
    return redact(finished, input.withheld_names);
  },

  /**
   * An answer counts when it has at least one claim that checked out against its source; one
   * that found no reliable source for any of it does not use up an action (themes always count).
   */
  counts(output, input) {
    return input.mode === "themes" || output.claims.length > 0;
  },

  /** As the mockup's AI log writes them (Assistant.dc.html:131-132). */
  summary(output, input) {
    if (input.mode === "themes") {
      return `Found ${plural(output.themes.length, "theme")} across ${plural(new Set(input.item_ids).size, "saved reference")}`;
    }
    const about = input.topic ? ` on ${withholdNames(input.topic, input.withheld_names)}` : "";
    if (input.mode === "research") {
      const found = plural(input.resources.length, "resource");
      return output.sources.length === 0
        ? `Answered a question${about} with ${found}; no reliable source found`
        : `Answered a question${about}, with ${plural(output.sources.length, "source")} and ${found}`;
    }
    return output.sources.length === 0
      ? `Answered a question${about}; no reliable source found`
      : `Answered a question${about}, with ${plural(output.sources.length, "source")}`;
  },
};
