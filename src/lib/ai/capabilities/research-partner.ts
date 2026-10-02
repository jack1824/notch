import * as z from "zod";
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

// research_partner (docs/BRANCH_AI_PLAN.md §7.2): two modes, one answer shape.
// - ask: a question answered only from the passages Notch retrieved (sources/), each claim
//   with the id of a passage that was sent and a quote of at least 5 words copied from it. The
//   model never sees or writes a URL. Code keeps a claim only when its quote is really in its
//   passage and every number and name in the claim is in that passage too (claimProblem),
//   puts the source's title, link and licence on it, and turns everything else into "No
//   reliable source found" (not_found[]). When the student picks no references, only the
//   saved ones that share words with the question are sent (relevantItems), at most 12.
// - themes: the student's selected references (titles, notes, tags, palette names; pictures
//   once a vision route is configured) read for what connects them.

const itemId = z.string().trim().min(1).max(100);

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
    mode: z.literal("themes"),
    item_ids: z.array(itemId).min(3, "Pick at least 3 references to find themes.").max(40),
    question: z.string().trim().max(500).nullable().default(null),
    /** Names the student may not publish (withhold.ts). */
    withheld_names: withheldNamesSchema,
  }),
]);

export type ResearchPartnerInput = z.infer<typeof researchPartnerInput>;

const passageId = z.enum(PASSAGE_IDS);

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

export const researchPartnerOutput = z.object({
  claims: z
    .array(
      z.object({
        about: line(120).describe('What part of the question this answers, as a short phrase: "how the mud resist is made".'),
        text: line(300).describe("One sentence the passage supports."),
        source_id: passageId.describe("The id of the passage in the sources block that says it."),
        quote: line(300).describe("5 to 30 words copied exactly from that passage, one continuous span."),
      }),
    )
    .max(8),
  not_found: z
    .array(z.object({ question: line(200).describe("A part of the question no passage answers, as a short phrase.") }))
    .max(6),
  themes: z
    .array(
      z.object({
        name: line(60),
        observation: line(300).describe("What connects these references, from their notes, tags and palettes."),
        item_ids: z.array(z.string().min(1).max(100)).min(2).max(20),
      }),
    )
    .max(6),
  outliers: z.array(z.object({ item_id: z.string().min(1).max(100), note: line(200) })).max(6),
  from_your_references: z.array(z.object({ item_id: z.string().min(1).max(100), why: line(200) })).max(6),
  follow_up_questions: z.array(line(200)).max(4),
  // Code's field: whatever the model writes here is replaced, so it can never fail the answer.
  sources: z.array(citedSource).max(12).catch([]).describe("Always []: Notch fills this in from your source_id values."),
});

export type ResearchPartnerOutput = z.infer<typeof researchPartnerOutput>;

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
- themes and outliers: [].

Themes mode, the student's references:
- Read the references in material.items: titles, notes, tags, palette names and where they were saved from. Name 2 to 5 themes that connect at least 2 references each, each with an observation grounded in what those references say. Never make up a theme no reference supports.
- If the references cluster tightly, say so with one or two themes, and suggest in follow_up_questions what is missing.
- outliers: references that fit no theme, with a short note.
- Never identify a person shown or mentioned in a reference unless its note names them, and then only as the note does.
- Work with notes in other languages as written; never claim to translate them.
- claims and not_found: [] unless there is a sources block.

Both modes: sources is always []; code fills it in from your source_id values.
`;

/** Saved references sent in ask mode when the student picks none: those nearest the question. */
export const ASK_ITEMS = 12;

/**
 * The references sent: the picked ones (in the order picked); in ask mode with none picked,
 * the saved ones that share the most words with the question, at most ASK_ITEMS.
 */
export function referencesFor(input: ResearchPartnerInput, ctx: StudentContext): StudentContext["items"] {
  if (input.item_ids.length === 0) return input.mode === "ask" ? relevantItems(ctx.items, input.question, ASK_ITEMS) : [];
  const byId = new Map(ctx.items.map((item) => [item.id, item]));
  return [...new Set(input.item_ids)].flatMap((id) => byId.get(id) ?? []);
}

/** The request block: the mode, the student's words and, in ask mode, the passage ids sent. */
function requestFor(input: ResearchPartnerInput, ctx: StudentContext, references: number) {
  if (input.mode === "themes") {
    return { mode: "themes", task: "Find the themes that connect the references in material.items.", references, student_adds: input.question };
  }
  return {
    mode: "ask",
    question: input.question,
    passages_sent: ctx.passages.map((passage) => passage.id),
  };
}

export const researchPartner: CapabilityDef<ResearchPartnerInput, ResearchPartnerOutput> = {
  id: "research_partner",
  // 2: claims need 5-word quotes, and every number and name in a claim must be in its passage.
  promptVersion: 2,
  input: researchPartnerInput,
  output: researchPartnerOutput,
  needs: { vision: false, maxImages: 0 },
  reasoning: "low",
  maxOutputTokens: 3_500,
  temperature: 0.2,

  build(input, ctx) {
    const references = referencesFor(input, ctx);
    const material = { ...projectPayload(ctx), items: itemsPayload(references, references.length) };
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
    if (input.mode === "ask" && output.claims.length === 0 && output.not_found.length === 0) {
      issues.push("Answer from the passages in claims, or say what no passage answers in not_found.");
    }
    if (input.mode === "themes" && output.themes.length === 0) issues.push("Themes mode: name at least one theme.");
    return issues;
  },

  finish(output, input, ctx) {
    const answer = applyNotFoundRule(
      { claims: output.claims, not_found: output.not_found },
      ctx.passages,
      input.mode === "ask" ? input.question : null,
    );
    const claims = uniqueBy(
      answer.claims.map((claim) => ({ about: claim.about.trim(), text: claim.text.trim(), source_id: claim.source_id, quote: claim.quote.trim() })),
      (claim) => `${claim.source_id}:${normalizeText(claim.text)}`,
    );
    const known = new Set(referencesFor(input, ctx).map((item) => item.id));
    const themes = output.themes
      .map((theme) => ({
        name: theme.name.trim(),
        observation: theme.observation.trim(),
        item_ids: [...new Set(theme.item_ids.filter((id) => known.has(id)))],
      }))
      .filter((theme) => theme.item_ids.length >= 2);
    const finished: ResearchPartnerOutput = {
      claims,
      not_found: answer.not_found,
      themes,
      outliers: uniqueBy(output.outliers.filter((outlier) => known.has(outlier.item_id)), (outlier) => outlier.item_id),
      from_your_references: uniqueBy(
        output.from_your_references.filter((reference) => known.has(reference.item_id)),
        (reference) => reference.item_id,
      ),
      follow_up_questions: uniqueText(output.follow_up_questions).slice(0, 4),
      // Never the model's: built from the passages behind the claims that checked out.
      sources: citedSources(claims, ctx.passages).filter((source): source is CitedSource & { id: PassageId } => isPassageId(source.id)),
    };
    return redact(finished, input.withheld_names);
  },

  /** As the mockup's AI log writes them (Assistant.dc.html:131-132). */
  summary(output, input) {
    if (input.mode === "themes") {
      return `Found ${plural(output.themes.length, "theme")} across ${plural(new Set(input.item_ids).size, "saved reference")}`;
    }
    const about = input.topic ? ` on ${withholdNames(input.topic, input.withheld_names)}` : "";
    return output.sources.length === 0
      ? `Answered a question${about}; no reliable source found`
      : `Answered a question${about}, with ${plural(output.sources.length, "source")}`;
  },
};
