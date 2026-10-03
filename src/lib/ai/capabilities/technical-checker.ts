import * as z from "zod";
import { normalizeText } from "../sources/quotes";
import type { CapabilityDef } from "../types";
import { blocks, instructionsFor, line, noteSchema, pictureParts, plural, projectPayload, uniqueBy, withPictures } from "./shared";
import { redact, withheldNamesSchema } from "./withhold";

// technical_checker (docs/BRANCH_AI_PLAN.md §7.2, N4 for Fashion Design tech packs, N5 for
// Textile Design repeats and weave drafts): deterministic checks run first (src/lib/preflight,
// the tech pack's missing fields and grading); the Assistant explains each rule result in
// plain words and catches what rules miss (notes that contradict the flats, mixed units).
// Code keeps every rule result at the severity the rule gave it: the model can explain a
// result, never drop or downgrade it. With pictures in the context (the route reads the
// student's own flats or the repeat's tile when a vision model is configured) it reads them
// too, on Gemini, to catch notes that contradict the drawing; without them it is text mode.

export const CHECK_SUBJECTS = {
  tech_pack: "Tech pack",
  repeat: "Repeat file",
  weave_draft: "Weave draft",
} as const;

export type CheckSubject = keyof typeof CHECK_SUBJECTS;

const SUBJECT_KEYS = Object.keys(CHECK_SUBJECTS) as [CheckSubject, ...CheckSubject[]];

export const SEVERITIES = ["error", "warning", "info"] as const;

export type Severity = (typeof SEVERITIES)[number];

const SEVERITY_RANK: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

export const technicalCheckerInput = z.object({
  subject: z.enum(SUBJECT_KEYS),
  /** The tech pack, repeat settings or weave draft as plain JSON. */
  data: z.json(),
  /** The deterministic results (a preflight check's id, status, title and message). */
  rules: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(60),
        status: z.enum(["pass", "info", "warning", "error"]),
        title: z.string().trim().min(1).max(120),
        message: z.string().trim().max(400),
        /** Where it is: "Look 3, size M, bust", "tile edge, top". */
        location: z.string().trim().max(80).nullable().default(null),
      }),
    )
    .max(40),
  /** The student's notes for the stage: construction notes, fabric choices. */
  notes: z.array(noteSchema).max(20).default([]),
  /** What the piece is for, when it changes the advice: "stole", "upholstery". */
  use: z.string().trim().max(120).nullable().default(null),
  /** Item ids of the pictures that may be read with it: the flats, or the repeat's tile. */
  picture_item_ids: z.array(z.string().max(100)).max(4).default([]),
  /** Names the student may not publish (withhold.ts). */
  withheld_names: withheldNamesSchema,
});

/** The most pictures read in one check (front and back flats, or a tile). */
export const MAX_CHECK_PICTURES = 4;

export type TechnicalCheckerInput = z.infer<typeof technicalCheckerInput>;

/** One line of the merged list the card shows. Filled by code, never by the model. */
const issue = z.object({
  from: z.enum(["rule", "assistant"]),
  rule_id: z.string().max(60).nullable(),
  severity: z.enum(SEVERITIES),
  location: z.string().max(80).nullable(),
  finding: z.string().min(1).max(400),
  explanation: z.string().max(300).nullable(),
  suggested_fix: z.string().max(240).nullable(),
});

export const technicalCheckerOutput = z.object({
  explanations: z
    .array(
      z.object({
        rule_id: z.string().min(1).max(60).describe("The id of a rule result in material.rules."),
        plain_language: line(300).describe("What the result means for this piece, in plain words."),
        suggested_fix: line(240),
      }),
    )
    .max(40),
  extra_issues: z
    .array(
      z.object({
        severity: z.enum(SEVERITIES),
        location: line(80),
        finding: line(300).describe("What the rules missed, from the data and the notes."),
        suggested_fix: line(240),
      }),
    )
    .max(10),
  // Code's field: whatever the model writes here is replaced, so it can never fail the answer.
  issues: z.array(issue).max(50).catch([]).describe("Always []: Notch merges the rule results and your notes here."),
});

export type TechnicalCheckerOutput = z.infer<typeof technicalCheckerOutput>;

const RULES = `
Help the student understand the technical check of their tech pack, repeat file or weave draft (material.subject, material.data), and catch what the rules missed.

- explanations: one for every rule result in material.rules that is not a pass: what it means for this piece in plain words, and a practical fix. Use the numbers the rule gives; never invent new measurements, sizes or values.
- extra_issues: up to 10 things the rules could not see, such as notes that contradict the flats or the bill of materials ("French seams" in the notes, overlock on the flat), mixed units, or a value that does not fit the piece's use. Each with a severity, where it is, the finding and a fix. Suggest checking rather than asserting when you are not sure.
- If everything passes and nothing else stands out, say nothing: explanations and extra_issues can be [].
- Never change a rule result's severity and never leave one out: code keeps them as the rules gave them.
- Never redesign the piece. Fixes are checks and corrections, not new design decisions.
- issues is always []: code merges the results.
- When material.pictures_attached lists item ids, the pictures after the material are those (the tech pack's front and back flats, or the repeat's tile), in that order. Use them to catch what the data contradicts, such as a seam or closure in the notes that the flat does not show; never redesign from them, and never describe a picture that was not attached.
`;

type Rule = TechnicalCheckerInput["rules"][number];

function openRules(input: TechnicalCheckerInput): Rule[] {
  return input.rules.filter((rule) => rule.status !== "pass");
}

export const technicalChecker: CapabilityDef<TechnicalCheckerInput, TechnicalCheckerOutput> = {
  id: "technical_checker",
  promptVersion: 2,
  input: technicalCheckerInput,
  output: technicalCheckerOutput,
  needs: { vision: true, maxImages: MAX_CHECK_PICTURES },
  reasoning: "low",
  maxOutputTokens: 4_000,
  temperature: 0.2,

  build(input, ctx) {
    const pictures = pictureParts(ctx, input.picture_item_ids, MAX_CHECK_PICTURES);
    const material = {
      ...projectPayload(ctx),
      subject: CHECK_SUBJECTS[input.subject],
      use: input.use,
      rules: input.rules,
      data: input.data,
      notes: input.notes,
      pictures_attached: pictures.map((picture) => picture.itemId),
    };
    const open = openRules(input);
    const request = {
      task:
        open.length > 0
          ? `Explain the ${plural(open.length, "rule result")} that did not pass, and add what the rules missed.`
          : "Every rule passed. Add only what the rules missed, if anything.",
      to_explain: open.map((rule) => rule.id),
    };
    return { instructions: instructionsFor(RULES), parts: withPictures(blocks(material, request, { withheld: input.withheld_names }), pictures) };
  },

  check(output, input) {
    const issues: string[] = [];
    const open = openRules(input);
    const ids = new Set(open.map((rule) => rule.id));
    output.explanations.forEach((explanation, i) => {
      if (!ids.has(explanation.rule_id)) issues.push(`explanations[${i}].rule_id "${explanation.rule_id}" is not a rule result that needs explaining (${[...ids].join(", ") || "none"}).`);
    });
    const explained = new Set(output.explanations.map((explanation) => explanation.rule_id));
    for (const rule of open) {
      if (rule.status !== "info" && !explained.has(rule.id)) issues.push(`Explain the rule result "${rule.id}" (${rule.title}).`);
    }
    return issues;
  },

  /** Rule results first, at the rules' own severity, then what the Assistant added. */
  finish(output, input) {
    const open = openRules(input);
    const explanations = uniqueBy(
      output.explanations.filter((explanation) => open.some((rule) => rule.id === explanation.rule_id)),
      (explanation) => explanation.rule_id,
    ).map((explanation) => ({
      rule_id: explanation.rule_id,
      plain_language: explanation.plain_language.trim(),
      suggested_fix: explanation.suggested_fix.trim(),
    }));
    const extra_issues = uniqueBy(
      output.extra_issues.map((extra) => ({ ...extra, location: extra.location.trim(), finding: extra.finding.trim(), suggested_fix: extra.suggested_fix.trim() })),
      (extra) => normalizeText(extra.finding),
    );
    const fromRules = open
      .map((rule, index) => ({ rule, index }))
      .sort((a, b) => SEVERITY_RANK[a.rule.status as Severity] - SEVERITY_RANK[b.rule.status as Severity] || a.index - b.index)
      .map(({ rule }) => {
        const explanation = explanations.find((candidate) => candidate.rule_id === rule.id);
        return {
          from: "rule" as const,
          rule_id: rule.id,
          severity: rule.status as Severity,
          location: rule.location,
          finding: rule.message || rule.title,
          explanation: explanation?.plain_language ?? null,
          suggested_fix: explanation?.suggested_fix ?? null,
        };
      });
    const fromAssistant = extra_issues
      .map((extra, index) => ({ extra, index }))
      .sort((a, b) => SEVERITY_RANK[a.extra.severity] - SEVERITY_RANK[b.extra.severity] || a.index - b.index)
      .map(({ extra }) => ({
        from: "assistant" as const,
        rule_id: null,
        severity: extra.severity,
        location: extra.location,
        finding: extra.finding,
        explanation: null,
        suggested_fix: extra.suggested_fix,
      }));
    return redact({ explanations, extra_issues, issues: [...fromRules, ...fromAssistant] }, input.withheld_names);
  },

  summary(output, input) {
    const counts = SEVERITIES.map((severity) => ({
      severity,
      count: output.issues.filter((entry) => entry.severity === severity && severity !== "info").length,
    })).filter((entry) => entry.count > 0);
    const found = counts.map((entry) => plural(entry.count, entry.severity)).join(", ");
    return `${CHECK_SUBJECTS[input.subject]} checked: ${found || "nothing to fix"}`;
  },
};
