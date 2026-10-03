import type { CraftSourceRow } from "../types";
import { mentionsCraft } from "./aliases";

// The two questions the research drawer offers to start from (the research judge report §6,
// "Idle"; J35.1), built from data, never from one student's project: the crafts Notch's craft
// list knows that the project already names (its title, description and the student's own
// stage text), else two crafts from that list, picked by the project so each one sees its own.
// A suggestion only fills the field: asking is still the student's tap.

/** How many suggestions the drawer shows. */
export const MAX_SUGGESTIONS = 2;

/** "Patola (double ikat)" as a question starts: "Patola". */
function craftName(craft: string): string {
  return craft.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
}

/** A small stable number from a text (the project id), to pick crafts by. */
function seedOf(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

export function researchSuggestions(args: { texts: readonly string[]; rows: readonly CraftSourceRow[]; seed: string }): string[] {
  const live = args.rows.filter((row) => row.status === "live");
  const crafts: { name: string; craft: string; aliases: string[] }[] = [];
  for (const row of live) {
    const name = craftName(row.craft);
    if (name && !crafts.some((known) => known.name.toLowerCase() === name.toLowerCase())) crafts.push({ name, craft: row.craft, aliases: row.aliases });
  }
  if (crafts.length === 0) return [];

  const text = args.texts.join("\n");
  const named = crafts.filter((craft) => mentionsCraft(text, craft.craft, craft.aliases));
  const picked = named.slice(0, MAX_SUGGESTIONS);
  if (picked.length < MAX_SUGGESTIONS) {
    const rest = crafts.filter((craft) => !picked.includes(craft));
    const start = seedOf(args.seed) % Math.max(rest.length, 1);
    for (let i = 0; i < rest.length && picked.length < MAX_SUGGESTIONS; i += 1) picked.push(rest[(start + i) % rest.length]);
  }

  const [first, second] = picked;
  if (!second) return [`${first.name}: objects with dates and makers`, `${first.name}: techniques, and where to see them`];
  return [`${first.name}: objects with dates and makers`, `${second.name}: techniques, and where to see them`];
}
