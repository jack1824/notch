import { DISCIPLINES } from "@/lib/disciplines";
import { sidebarTools, TOOLS } from "@/lib/tools";

// What the discipline step shows for each branch (Onboarding.dc.html, its script block): a
// name, a line about the work, and "Your tools", built from the same registry as the sidebar
// so the preview always matches what the Studio then shows. Plain data, so the server page
// builds it and the client form only renders it.

/** The one line under each branch's name, as Onboarding.dc.html writes it. */
const DESCRIPTIONS: Record<string, string> = {
  fashion_design: "Range planning, fittings, tech packs",
  textile_design: "Repeats, colorways, weaves, samples",
};

/** Shown under the choices when Continue is pressed with nothing chosen. */
export const CHOICE_MISSING = "Choose your branch to continue.";

/** Shown under the name field when Continue is pressed without a name. */
export const NAME_MISSING = "Write your name to continue.";

export interface BranchChoice {
  /** The stored key, e.g. "textile_design". */
  key: string;
  /** Sentence case: "Textile design". */
  label: string;
  description: string;
  /** The sidebar's tools for this branch, as one sentence. */
  tools: string;
}

/** "a", "a and b", "a, b and c": plain English, no serial comma, as the rest of the copy. */
function listOf(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/**
 * "Range Planner, Fit Log and Tech pack builder, plus Portfolio generator, 3D motion ads and
 * Print Studio.": the branch's own tools, then the shared ones, as the sidebar groups them.
 */
export function toolsSentence(disciplineKey: string): string {
  const { branch, shared } = sidebarTools(disciplineKey);
  const own = listOf(branch.map((id) => TOOLS[id].label));
  const common = listOf(shared.map((id) => TOOLS[id].label));
  return own ? `${own}, plus ${common}.` : `${common}.`;
}

/** The branches a student can choose now, in the DISCIPLINES order (Fashion design first). */
export function branchChoices(): BranchChoice[] {
  return DISCIPLINES.filter((discipline) => discipline.available).map((discipline) => ({
    key: discipline.key,
    label: discipline.label,
    description: DESCRIPTIONS[discipline.key] ?? "",
    tools: toolsSentence(discipline.key),
  }));
}

/** The branches listed as coming soon: not selectable yet. */
export function comingSoonLabels(): string[] {
  return DISCIPLINES.filter((discipline) => !discipline.available).map((discipline) => discipline.label);
}
