import * as z from "zod";
import { nearestName } from "../../palette";
import type { CapabilityDef } from "../types";
import { blocks, instructionsFor, line, plural, projectPayload, uniqueBy, unknownIds } from "./shared";
import { redact, withheldNamesSchema } from "./withhold";

// palette_suggestions, a chore (docs/BRANCH_AI_PLAN.md §4.2: "AI chore (optional): suggest
// palettes from my project references returns palettes only"; §7.2, chores): Colorway
// Studio's "Suggest palettes from my references". From the colors of the student's own
// references (each picture's named palette, read by code when she saved it) and the
// project's palette, a few palettes for her colorways, each saying which references it comes
// from. Palettes only: never a recolor, never a design. Code names every color again from its
// hex (src/lib/palette.ts), so the names are Notch's, and logs the action as a chore.

const color = z.object({ name: z.string().trim().min(1).max(40), hex: z.string().regex(/^#[0-9a-fA-F]{6}$/) });

export const MIN_SUGGESTED = 3;
export const MAX_SUGGESTED = 6;
/** Colors in one suggested palette. */
export const PALETTE_COLORS = { min: 3, max: 8 } as const;

export const paletteSuggestionsInput = z.object({
  /** The student's references with the colors read from them, newest in the project first. */
  references: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        title: z.string().trim().max(200).nullable(),
        colors: z.array(color).min(1).max(8),
      }),
    )
    .min(1)
    .max(24),
  /** The project's own palette, when it has one. */
  project_palette: z.array(color).max(12).default([]),
  /** The print being recolored: its colors, so palettes can keep its light and dark balance. */
  print_colors: z.array(color).max(16).default([]),
  /** What the student asks, in her words: "warmer", "for a monsoon story". */
  request: z.string().trim().max(500).nullable().default(null),
  /** Names the student may not publish (withhold.ts). */
  withheld_names: withheldNamesSchema,
});

export type PaletteSuggestionsInput = z.infer<typeof paletteSuggestionsInput>;

export const paletteSuggestionsOutput = z.object({
  palettes: z
    .array(
      z.object({
        name: line(40).describe('A short name for the palette, in plain words: "Laterite and indigo".'),
        colors: z.array(line(7).describe('A hex color, "#8E3328".')).min(PALETTE_COLORS.min).max(PALETTE_COLORS.max),
        from_references: z.array(z.string().min(1).max(100)).min(1).max(6).describe("The ids of the references its colors come from."),
        note: line(200).describe("One line on what it draws from and how it differs from the others."),
      }),
    )
    .min(MIN_SUGGESTED)
    .max(MAX_SUGGESTED),
  // Code's field: the finished palettes with every color named by Notch. Whatever the model
  // writes here is replaced, so it can never fail the answer.
  named: z
    .array(
      z.object({
        name: z.string().max(40),
        colors: z.array(z.object({ name: z.string().max(40), hex: z.string().max(7) })).max(PALETTE_COLORS.max),
        from_references: z.array(z.string().max(100)).max(6),
        note: z.string().max(200),
      }),
    )
    .max(MAX_SUGGESTED)
    .catch([])
    .describe("Always []: Notch names the colors and fills this in."),
});

export type PaletteSuggestionsOutput = z.infer<typeof paletteSuggestionsOutput>;

/** A finished suggestion, as Colorway Studio offers it: every color named by Notch. */
export type SuggestedPalette = PaletteSuggestionsOutput["named"][number];

const RULES = `
Suggest palettes for the student's colorways from the colors of their own references (material.references, each with the colors read from that picture) and the project palette (material.project_palette).

- 3 to 6 palettes, each of 3 to 8 hex colors, most useful first. Draw every palette from the references' colors: reuse their hexes or stay close to them. List the reference ids each palette comes from in from_references.
- Make the palettes different from each other: one that stays in the references' family, one with more contrast, one quieter or lighter. Phrase anything you are unsure of as a choice for the student in the note.
- When material.print_colors is given, keep a similar spread of light and dark so the print still reads.
- Never claim a color is in trend or names a season's forecast; you have no source for that. Never say what a color means in a culture.
- Palettes only: never describe a recolored print, a garment or a design.
- named is always []: Notch names the colors.
`;

const HEX = /^#[0-9a-f]{6}$/i;

export const paletteSuggestions: CapabilityDef<PaletteSuggestionsInput, PaletteSuggestionsOutput> = {
  id: "palette_suggestions",
  promptVersion: 1,
  input: paletteSuggestionsInput,
  output: paletteSuggestionsOutput,
  needs: { vision: false, maxImages: 0 },
  reasoning: "low",
  maxOutputTokens: 2_500,
  temperature: 0.7,

  build(input, ctx) {
    const material = {
      ...projectPayload(ctx),
      references: input.references,
      project_palette: input.project_palette,
      print_colors: input.print_colors,
    };
    const request = {
      task: `Suggest ${MIN_SUGGESTED} to ${MAX_SUGGESTED} palettes from these references.`,
      student_adds: input.request,
    };
    return { instructions: instructionsFor(RULES), parts: blocks(material, request, { withheld: input.withheld_names }) };
  },

  check(output, input) {
    const issues: string[] = [];
    const known = new Set(input.references.map((reference) => reference.id));
    output.palettes.forEach((palette, i) => {
      const bad = palette.colors.filter((hex) => !HEX.test(hex.trim()));
      if (bad.length > 0) issues.push(`palettes[${i}].colors has ${bad.join(", ")}, which is not a hex color like #8E3328.`);
      const unknown = unknownIds(palette.from_references, known);
      if (unknown.length > 0) issues.push(`palettes[${i}].from_references has ${unknown.join(", ")}, which is not a reference id in material.references.`);
    });
    return issues;
  },

  /** Hexes upper case and each once, every color named from its hex, references checked, repeats dropped. */
  finish(output, input) {
    const known = new Set(input.references.map((reference) => reference.id));
    const palettes = output.palettes
      .map((palette) => {
        const hexes = [...new Set(palette.colors.map((hex) => hex.trim().toUpperCase()).filter((hex) => HEX.test(hex)))].slice(0, PALETTE_COLORS.max);
        return {
          name: palette.name.trim(),
          colors: hexes,
          from_references: [...new Set(palette.from_references.filter((id) => known.has(id)))],
          note: palette.note.trim(),
        };
      })
      .filter((palette) => palette.colors.length >= 2);
    const unique = uniqueBy(palettes, (palette) => [...palette.colors].sort().join(",")).slice(0, MAX_SUGGESTED);
    const named: SuggestedPalette[] = unique.map((palette) => ({ ...palette, colors: palette.colors.map((hex) => ({ name: nearestName(hex).name, hex })) }));
    return redact({ palettes: unique, named }, input.withheld_names);
  },

  summary(output, input) {
    return `${plural(output.palettes.length, "palette")} suggested from ${plural(input.references.length, "reference")}`;
  },
};
