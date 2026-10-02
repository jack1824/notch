import * as z from "zod";

// Names that must not leave Notch (docs/BRANCH_AI_PLAN.md §4.5; judge.md §5, "Guards": "Send
// artisans without recorded consent by role, not name"). The route reads them from the
// student's consent records and passes them in every capability's input as withheld_names,
// each a name or { name, role }. Every capability then:
// - sends the material and the request with each name replaced (blocks(), shared.ts), so a
//   name in a note, a label, an item title, the project title or the student's own question
//   never reaches a provider;
// - compares quotes and as-written copies against the same replaced text it sent;
// - replaces them again in its finished answer (finish) and in its ai_actions summary, which
//   the portfolio's public "How AI was used" can show.
// A name with a role becomes "[the master printer]"; one without becomes "[name withheld]".
// Names match whole, case and spacing ignored. Only the forms listed are matched, so the route
// lists the forms a student uses ("Ramesh Chhipa", "Ramesh"); a community or craft name
// ("Chhipa printers") is never split out of a full name, because it is not a person.

/** What a name the student may not publish becomes when no role is given. */
export const WITHHELD = "[name withheld]";

export interface WithheldName {
  name: string;
  /** How to refer to the person instead: "the master printer". */
  role: string | null;
}

const withheldName = z
  .union([
    z.string().trim().min(2).max(80),
    z.object({ name: z.string().trim().min(2).max(80), role: z.string().trim().min(2).max(60).nullable().default(null) }),
  ])
  .transform((value): WithheldName => (typeof value === "string" ? { name: value, role: null } : value));

/** The withheld_names field every capability's input has. */
export const withheldNamesSchema = z.array(withheldName).max(30).default([]);

type NameLike = string | WithheldName;

function asName(value: NameLike): WithheldName {
  return typeof value === "string" ? { name: value, role: null } : value;
}

/** What a withheld name is replaced with: its role in brackets, or "[name withheld]". */
export function replacementFor(name: NameLike): string {
  const { role } = asName(name);
  return role ? `[${role.replace(/[[\]]/g, "")}]` : WITHHELD;
}

/** Replaces each withheld name, whole words, case and spacing ignored. Longer names first. */
export function withholdNames(text: string, names: readonly NameLike[]): string {
  if (names.length === 0 || text === "") return text;
  const ordered = names.map(asName).sort((a, b) => b.name.length - a.name.length);
  let out = text;
  for (const entry of ordered) {
    const words = entry.name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (words.length === 0) continue;
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${words.join("\\s+")}(?![\\p{L}\\p{N}])`, "giu");
    out = out.replace(pattern, replacementFor(entry));
  }
  return out;
}

/**
 * Keys whose values are ids, links or codes, never words: left as they are, so the ids the
 * model copies back still match. Every other string, at any depth, is redacted.
 */
const KEPT_KEYS = new Set([
  "id",
  "ref",
  "key",
  "stage",
  "current_stage",
  "source_id",
  "item_id",
  "item_ids",
  "grounded_in",
  "sketch_item_id",
  "sketch_item_ids",
  "rule_id",
  "url",
  "passages_sent",
  "to_explain",
  "hex",
]);

/** A JSON-like value with every withheld name replaced in its words (see KEPT_KEYS). */
export function redact<T>(value: T, names: readonly NameLike[]): T {
  if (names.length === 0) return value;
  const walk = (node: unknown, key: string | null): unknown => {
    const kept = key !== null && KEPT_KEYS.has(key);
    if (typeof node === "string") return kept ? node : withholdNames(node, names);
    if (Array.isArray(node)) return node.map((entry) => (kept && typeof entry === "string" ? entry : walk(entry, key)));
    if (node && typeof node === "object") {
      return Object.fromEntries(Object.entries(node).map(([childKey, child]) => [childKey, walk(child, childKey)]));
    }
    return node;
  };
  return walk(value, null) as T;
}
