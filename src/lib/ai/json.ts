import type * as z from "zod";
import { PREVIOUS_ANSWER_TAG, PROBLEMS_TAG, wrapData } from "./principles";
import { jsonSchemaOf, stripNullOptionals } from "./schema";
import type { CapabilityDef, StudentContext } from "./types";

// Turning a model's raw text into a checked capability output: extract the JSON (models
// sometimes wrap it in a code fence or a sentence despite the schema), validate it with the
// capability's zod schema, then run the capability's own semantic check(). Every problem
// becomes one plain line for the single repair call run.ts may make (repairInstructions).

export type Extracted = { ok: true; value: unknown } | { ok: false; error: string };

/** Parses the JSON in a model's answer: plain, in a ```json fence, or inside stray prose. */
export function extractJson(text: string): Extracted {
  const trimmed = text.replace(/^﻿/, "").trim();
  if (!trimmed) return { ok: false, error: "The answer was empty." };

  const candidates: string[] = [trimmed];
  const fence = /```(?:json|JSON)?\s*\n?([\s\S]*?)\n?\s*```/.exec(trimmed);
  if (fence) candidates.push(fence[1].trim());
  const start = trimmed.search(/[{[]/);
  if (start >= 0) {
    const close = trimmed[start] === "{" ? "}" : "]";
    const end = trimmed.lastIndexOf(close);
    if (end > start) candidates.push(trimmed.slice(start, end + 1));
  }

  let firstError = "";
  for (const candidate of candidates) {
    try {
      return { ok: true, value: JSON.parse(candidate) };
    } catch (error) {
      firstError ||= error instanceof Error ? error.message : String(error);
    }
  }
  return { ok: false, error: `The answer was not valid JSON (${firstError}).` };
}

/** One line per zod issue: "questions.3.level: Invalid option: expected one of ...". */
export function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.map(String).join(".");
    return path ? `${path}: ${issue.message}` : issue.message;
  });
}

export type Validation<O> = { ok: true; value: O } | { ok: false; issues: string[] };

const MAX_ISSUES = 20;

/** Extract, schema-validate and check() a raw answer. The issues read as repair instructions. */
export function validateOutput<I, O>(
  def: Pick<CapabilityDef<I, O>, "output" | "check">,
  text: string,
  input: I,
  ctx: StudentContext,
): Validation<O> {
  const extracted = extractJson(text);
  if (!extracted.ok) return { ok: false, issues: [extracted.error] };

  const cleaned = stripNullOptionals(extracted.value, jsonSchemaOf(def.output));
  const parsed = def.output.safeParse(cleaned);
  if (!parsed.success) return { ok: false, issues: formatZodIssues(parsed.error).slice(0, MAX_ISSUES) };

  const issues = def.check(parsed.data, input, ctx).filter((s) => s.trim());
  if (issues.length > 0) return { ok: false, issues: issues.slice(0, MAX_ISSUES) };
  return { ok: true, value: parsed.data };
}

/** The repair request's longest echo of the previous answer, in characters. */
export const MAX_PREVIOUS_ANSWER = 12_000;

/**
 * The text of the one repair call. Only fixed sentences sit outside the data blocks: the issues
 * (zod messages, check() strings and JSON.parse errors, which quote the model's answer and so may
 * echo student text or an injected instruction) go in an <answer_problems> block, and the
 * previous answer in a <previous_answer> block. The guard (principles.ts) says both are data.
 */
export function repairInstructions(issues: string[], previousAnswer: string | null): string {
  const lines = [
    `Your previous answer could not be used. The problems found in it are listed in the ${PROBLEMS_TAG} block below. Fix each of them and answer again.`,
    wrapData(issues.map((issue) => `- ${issue}`).join("\n"), PROBLEMS_TAG),
  ];
  if (previousAnswer && previousAnswer.trim()) {
    const echo =
      previousAnswer.length > MAX_PREVIOUS_ANSWER
        ? `${previousAnswer.slice(0, MAX_PREVIOUS_ANSWER)}\n[cut off here]`
        : previousAnswer;
    lines.push(
      "",
      `Your previous answer is in the ${PREVIOUS_ANSWER_TAG} block below. Keep what was right and change only what these problems need.`,
      wrapData(echo, PREVIOUS_ANSWER_TAG),
    );
  }
  lines.push("", "Return only the corrected JSON object, matching the schema exactly.");
  return lines.join("\n");
}

/** JSON with object keys sorted at every level: the same value always gives the same string. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(sortKeys(value)) ?? "null";
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) out[key] = sortKeys(v);
    }
    return out;
  }
  return value;
}
