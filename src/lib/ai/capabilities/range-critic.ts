import * as z from "zod";
import type { RangeCriticInput, RangeCriticObservation } from "@/lib/range/critic";
import { GARMENT_LENGTHS, GARMENT_SLOTS, RANGE_AREAS } from "@/lib/range/types";
import { normalizeText } from "../sources/quotes";
import type { CapabilityDef } from "../types";
import { blocks, instructionsFor, line, pictureParts, plural, projectPayload, uniqueBy, withPictures } from "./shared";
import { redact, withheldNamesSchema } from "./withhold";

// range_critic (docs/BRANCH_AI_PLAN.md §7.2, N4; the Range Critic panel in
// docs/mockups/RangePlanner.dc.html:62-73): observations about the range plan, each with its
// area, what it noticed, the looks involved and a suggestion phrased as a question. It
// describes and never redraws. Its input is rangeCriticInput's (src/lib/range/critic.ts:
// the looks, the counted summary and what the rules already found) and its observations are
// RangeCriticObservation, which the panel renders. With pictures in the context (the route
// reads the plan's sketches from the student's own files when a vision model is configured)
// it reads the sketches too, on Gemini; without them it is text mode, and sketches are counted,
// never guessed at.

const color = z.object({ name: z.string().min(1).max(60), hex: z.string().regex(/^#[0-9a-fA-F]{6}$/) });

export const rangeCriticInput = z.object({
  looks: z
    .array(
      z.object({
        no: z.int().min(1).max(60),
        title: z.string().trim().min(1).max(120),
        pieces: z
          .array(
            z.object({
              slot: z.enum(GARMENT_SLOTS),
              category: z.string().max(80),
              length: z.enum(GARMENT_LENGTHS).nullable(),
              color: color.nullable(),
              fabric: z.string().max(80).nullable(),
              sketch_item_id: z.string().max(100).nullable(),
            }),
          )
          .max(GARMENT_SLOTS.length),
      }),
    )
    .min(1)
    .max(60),
  summary: z.object({
    looks: z.int().min(0),
    pieces: z.int().min(0),
    sketches: z.int().min(0),
    slots: z.record(z.enum(GARMENT_SLOTS), z.int().min(0)),
    lengths: z.array(z.object({ length: z.enum(GARMENT_LENGTHS), count: z.int().min(0) })),
    look_ends: z.array(z.object({ look_no: z.int().min(1), end: z.enum(GARMENT_LENGTHS).nullable() })),
    colors: z.array(z.object({ name: z.string(), hex: z.string(), percent: z.number(), looks: z.array(z.int()) })),
    fabrics: z.array(z.object({ fabric: z.string(), percent: z.number(), looks: z.array(z.int()) })),
  }),
  checks: z
    .array(
      z.object({
        area: z.enum(RANGE_AREAS),
        level: z.enum(["warning", "note"]),
        finding: z.string().max(300),
        looks: z.array(z.int()),
      }),
    )
    .max(40),
  sketch_item_ids: z.array(z.string().max(100)).max(120),
  /** The concept note, so cohesion can be read against what the student says the range is. */
  concept: z.string().trim().max(4_000).nullable().default(null),
  /** What the student asks, in their words: "fix my range" still gets observations, not changes. */
  request: z.string().trim().max(500).nullable().default(null),
  /** Names the student may not publish (withhold.ts). */
  withheld_names: withheldNamesSchema,
}) satisfies z.ZodType<RangeCriticInput & { concept: string | null; request: string | null }>;

export type RangeCriticCapabilityInput = z.infer<typeof rangeCriticInput>;

export const MAX_OBSERVATIONS = 6;

/** The most sketches read in one critique. */
export const MAX_SKETCHES_READ = 12;

export const rangeCriticOutput = z.object({
  observations: z
    .array(
      z.object({
        area: z.enum(RANGE_AREAS),
        finding: line(300).describe('What you noticed, specifically: "Five of six looks end at the ankle."'),
        looks: z.array(z.int().min(1).max(60)).max(60).describe("The look numbers involved."),
        suggestion: line(240).describe("A question for the student to think about, never a fix or a redraw."),
      }),
    )
    .min(1)
    .max(MAX_OBSERVATIONS),
  // Code's field: how many sketches were attached and read (finish()). Whatever the model
  // writes here is replaced, so it can never fail the answer.
  sketches_read: z.int().min(0).max(120).catch(0).describe("Always 0: Notch fills this in."),
}) satisfies z.ZodType<{ observations: RangeCriticObservation[] }>;

export type RangeCriticOutput = z.infer<typeof rangeCriticOutput>;

const RULES = `
Read the student's range plan (material.looks, its counted summary and the rule checks) like a studio tutor and write observations to think about, not changes. Read the range against material.concept when there is one.

- 1 to 6 observations, most useful first. Each has an area (cohesion, gaps, color, proportion, silhouette or fabric), a specific finding with numbers where they help ("Five of six looks end at the ankle"), the look numbers involved, and a suggestion phrased as a question ("Is that rhythm intentional, or could one look break it?").
- Build on the rule checks in material.checks: do not repeat them word for word; say what they mean for this range, or notice what they miss. A concept the range is meant to show (zero waste, a craft) belongs under cohesion.
- When the range is balanced, say what works in one or two observations; never invent problems.
- Respect the garments as the student names them (saree, blouse, kurta, dupatta, lungi): no assumptions that every range is western.
- sketches_read is always 0: Notch fills it in.
- Never rearrange, add or remove looks, never describe a redesigned look, and never redraw anything, even if the student asks you to fix the range.
- Looks with no sketch: note that the sketch is missing; never guess what it shows.
- When material.sketches_attached lists item ids, the pictures after the material are those sketches, in that order; each belongs to the piece whose sketch_item_id it is. Read their silhouettes, proportions and details as the student drew them, and name the look when you refer to one. Never describe a sketch that was not attached.
`;

/** The panel's opening line (RangePlanner.dc.html:65), from the plan, not the model. */
export function criticIntro(input: RangeCriticCapabilityInput, sketchesRead: boolean): string {
  const looks = plural(input.looks.length, "look");
  const read = sketchesRead && input.summary.sketches > 0 ? `your ${looks} and ${plural(input.summary.sketches, "sketch", "sketches")}` : `your ${looks}`;
  return `Read ${read}. These are observations to think about, not changes.`;
}

export const rangeCritic: CapabilityDef<RangeCriticCapabilityInput, RangeCriticOutput> = {
  id: "range_critic",
  promptVersion: 2,
  input: rangeCriticInput,
  output: rangeCriticOutput,
  needs: { vision: true, maxImages: MAX_SKETCHES_READ },
  reasoning: "low",
  maxOutputTokens: 3_500,
  temperature: 0.4,

  build(input, ctx) {
    const pictures = pictureParts(ctx, input.sketch_item_ids, MAX_SKETCHES_READ);
    const material = {
      ...projectPayload(ctx),
      concept: input.concept,
      looks: input.looks,
      summary: input.summary,
      checks: input.checks,
      sketches_attached: pictures.map((picture) => picture.itemId),
    };
    const request = {
      task: "Read this range and write observations, most useful first.",
      looks: input.looks.length,
      student_adds: input.request,
    };
    return { instructions: instructionsFor(RULES), parts: withPictures(blocks(material, request, { withheld: input.withheld_names }), pictures) };
  },

  check(output, input) {
    const issues: string[] = [];
    const numbers = new Set(input.looks.map((look) => look.no));
    output.observations.forEach((observation, i) => {
      const unknown = observation.looks.filter((no) => !numbers.has(no));
      if (unknown.length > 0) issues.push(`observations[${i}].looks has ${unknown.join(", ")}, which is not a look in this range (1 to ${input.looks.length}).`);
      if (!observation.suggestion.trim().endsWith("?")) issues.push(`observations[${i}].suggestion must be a question for the student, ending with a question mark.`);
    });
    return issues;
  },

  finish(output, input, ctx) {
    const numbers = new Set(input.looks.map((look) => look.no));
    const finished = {
      sketches_read: pictureParts(ctx, input.sketch_item_ids, MAX_SKETCHES_READ).length,
      observations: uniqueBy(
        output.observations.map((observation) => ({
          area: observation.area,
          finding: observation.finding.trim(),
          looks: [...new Set(observation.looks.filter((no) => numbers.has(no)))].sort((a, b) => a - b),
          suggestion: observation.suggestion.trim(),
        })),
        (observation) => normalizeText(observation.finding),
      ).slice(0, MAX_OBSERVATIONS),
    };
    return redact(finished, input.withheld_names);
  },

  summary(output, input) {
    return `Range read: ${plural(output.observations.length, "observation")} across ${plural(input.looks.length, "look")}`;
  },
};
