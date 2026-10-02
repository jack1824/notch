import * as z from "zod";
import { normalizeText } from "../sources/quotes";
import type { CapabilityDef, StudentContext } from "../types";
import {
  blocks,
  instructionsFor,
  itemIds,
  itemsPayload,
  line,
  noteSchema,
  plural,
  projectPayload,
  stageRefSchema,
  uniqueBy,
  unknownIds,
} from "./shared";
import { redact, withheldNamesSchema, withholdNames } from "./withhold";

// provocations (docs/BRANCH_AI_PLAN.md §7.2, N4): 5 to 8 prompts that push the student's
// thinking in the Concept, Ideation, Motif and Mood stages, each a question, constraint,
// combination or reversal, grounded in the student's own references. Never images, never
// garment descriptions presented as designs. Text mode for now: sketches are read through
// their titles and notes until a vision route is configured.

export const PROVOCATION_TYPES = ["question", "constraint", "combination", "reversal"] as const;

export type ProvocationType = (typeof PROVOCATION_TYPES)[number];

export const MIN_PROVOCATIONS = 5;
export const MAX_PROVOCATIONS = 8;

export const provocationsInput = z.object({
  /** The stage the student is in: "Mood and color". */
  stage: stageRefSchema,
  /** The research summary and stage notes: what the student has written so far. */
  notes: z.array(noteSchema).max(30).default([]),
  /** The project palette by name: "Madder red", "Laterite". */
  palette: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  /** What the student wants pushed, in their words. */
  focus: z.string().trim().max(500).nullable().default(null),
  /** Names the student may not publish (withhold.ts). */
  withheld_names: withheldNamesSchema,
});

export type ProvocationsInput = z.infer<typeof provocationsInput>;

export const provocationsOutput = z.object({
  provocations: z
    .array(
      z.object({
        type: z.enum(PROVOCATION_TYPES),
        text: line(240).describe("One prompt for the student to think with. Questions end with a question mark."),
        grounded_in: z.array(z.string().min(1).max(100)).max(4).describe("Item ids or note refs it comes from; [] if none."),
      }),
    )
    .min(MIN_PROVOCATIONS)
    .max(MAX_PROVOCATIONS),
});

export type ProvocationsOutput = z.infer<typeof provocationsOutput>;

const RULES = `
Write provocations that push the student's own thinking at the stage request.stage names: prompts to think and sketch with, never designs. Take request.focus into account when the student gives one.

- 5 to 8 provocations, mixing the four types: question (an open question about their work), constraint (a limit to try, phrased as an invitation: "What if every look used one rectangle of cloth?"), combination (two of their references or ideas put together), reversal (turn one of their assumptions around).
- Ground each in the student's references (material.items), notes (material.notes) or palette, and list the item ids or note refs in grounded_in. When the material is thin, keep them general, leave grounded_in [], and make one of them ask for more references.
- Be specific to this project: name the reference, color, motif or constraint you mean, in the student's terms.
- Never describe a finished garment, look, motif, print or collection, and never redraw or redesign anything; if the student asks for finished looks, give provocations instead.
- Never say what a motif or craft symbol means. Never state craft facts or history.
`;

/** What provocations may be grounded in: the items sent and the refs of the notes sent. */
function groundIds(input: ProvocationsInput, ctx: StudentContext): Set<string> {
  return new Set([...itemIds(ctx), ...input.notes.map((note) => note.ref)]);
}

export const provocations: CapabilityDef<ProvocationsInput, ProvocationsOutput> = {
  id: "provocations",
  promptVersion: 1,
  input: provocationsInput,
  output: provocationsOutput,
  needs: { vision: false, maxImages: 0 },
  reasoning: "low",
  maxOutputTokens: 3_000,
  temperature: 0.9,

  build(input, ctx) {
    const material = { ...projectPayload(ctx), palette: input.palette, notes: input.notes, items: itemsPayload(ctx.items) };
    const request = {
      task: `Write ${MIN_PROVOCATIONS} to ${MAX_PROVOCATIONS} provocations for this stage.`,
      stage: input.stage,
      focus: input.focus,
    };
    return { instructions: instructionsFor(RULES), parts: blocks(material, request, { withheld: input.withheld_names }) };
  },

  check(output, input, ctx) {
    const issues: string[] = [];
    const list = output.provocations;
    if (list.length < MIN_PROVOCATIONS || list.length > MAX_PROVOCATIONS) {
      issues.push(`Write ${MIN_PROVOCATIONS} to ${MAX_PROVOCATIONS} provocations, not ${list.length}.`);
    }
    if (new Set(list.map((provocation) => provocation.type)).size < 2) issues.push("Mix the types: use at least two of question, constraint, combination and reversal.");
    const known = groundIds(input, ctx);
    list.forEach((provocation, i) => {
      const unknown = unknownIds(provocation.grounded_in, known);
      if (unknown.length > 0) issues.push(`provocations[${i}].grounded_in has ${unknown.join(", ")}, which is not an item id or note ref in material.`);
      if (provocation.type === "question" && !provocation.text.trim().endsWith("?")) issues.push(`provocations[${i}] is a question: end it with a question mark.`);
    });
    if (known.size > 0) {
      const grounded = list.filter((provocation) => provocation.grounded_in.some((id) => known.has(id))).length;
      if (grounded * 2 < list.length) issues.push("Ground at least half of the provocations in the student's references or notes (grounded_in).");
    }
    return issues;
  },

  finish(output, input, ctx) {
    const known = groundIds(input, ctx);
    const finished = {
      provocations: uniqueBy(
        output.provocations.map((provocation) => ({
          type: provocation.type,
          text: provocation.text.trim(),
          grounded_in: [...new Set(provocation.grounded_in.filter((id) => known.has(id)))],
        })),
        (provocation) => normalizeText(provocation.text),
      ).slice(0, MAX_PROVOCATIONS),
    };
    return redact(finished, input.withheld_names);
  },

  summary(output, input) {
    return `${plural(output.provocations.length, "provocation")} for ${withholdNames(input.stage.label, input.withheld_names)}`;
  },
};
