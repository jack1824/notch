import { isUnfilled, MEANING_NOT_SHARED, type CraftCheck, type CraftDoc, type CraftSection } from "@/lib/crafts";

// The craft study page's state helpers, kept apart from React so they can be tested: what a
// save sends, list edits, where a check points, the worst level of the checks, and the
// public-safe line about artisans left out. The rules themselves (placeholders, consent,
// checks, the public view) are the engine's (src/lib/crafts).

/** The fields the page edits and a save sends (saveCraftStudy). */
export type CraftFields = Pick<
  CraftDoc,
  "craft" | "region" | "cluster" | "visited_on" | "artisans" | "tools" | "steps" | "motifs" | "interventions"
>;

export function fieldsOf(doc: CraftDoc): CraftFields {
  const { craft, region, cluster, visited_on, artisans, tools, steps, motifs, interventions } = doc;
  return { craft, region, cluster, visited_on, artisans, tools, steps, motifs, interventions };
}

/** A copy of the list with item `index` changed. */
export function updateAt<T>(list: readonly T[], index: number, patch: Partial<T>): T[] {
  return list.map((item, i) => (i === index ? { ...item, ...patch } : item));
}

/** A copy of the list without item `index`. */
export function removeAt<T>(list: readonly T[], index: number): T[] {
  return list.filter((_, i) => i !== index);
}

/** The ids of each list's add button, where the cursor goes when its last item is removed. */
export const ADD_BUTTON_ID = {
  steps: "craft-add-step",
  artisans: "craft-add-artisan",
  motifs: "craft-add-motif",
} as const;

/**
 * Where the cursor goes once item `index` of a list is removed: the item that took its place,
 * else the one before it, or null when the list is now empty (the list's add button).
 */
export function focusIndexAfterRemove(index: number, remaining: number): number | null {
  if (remaining <= 0) return null;
  return Math.min(Math.max(index, 0), remaining - 1);
}

/** The id of a field's control, from a check's field ("steps.1.notes" → "craft-steps-1-notes"). */
export function fieldId(field: string): string {
  return `craft-${field.replace(/[^a-z0-9_]+/gi, "-")}`;
}

/** The tab a check opens; "details" is the header's sheet. */
export function tabOf(section: CraftSection): Exclude<CraftSection, "details"> | null {
  return section === "details" ? null : section;
}

export type WorstLevel = "error" | "warning" | "info" | "ok";

/** The most serious level among the checks, "ok" when there are none. */
export function worstLevel(checks: readonly Pick<CraftCheck, "level">[]): WorstLevel {
  if (checks.some((check) => check.level === "error")) return "error";
  if (checks.some((check) => check.level === "warning")) return "warning";
  if (checks.some((check) => check.level === "info")) return "info";
  return "ok";
}

/**
 * Artisans without recorded consent, as the Studio may mention them beside the public view:
 * by role only ("Block carver"), never by name, and "An artisan" when the role is not
 * written. Public pages leave them out altogether (publicCraftDoc).
 */
export function leftOutRoles(doc: Pick<CraftDoc, "artisans">): string[] {
  return doc.artisans
    .filter((artisan) => !artisan.consent)
    .map((artisan) => (isUnfilled(artisan.role) ? "An artisan" : artisan.role.trim()));
}

/** "Meaning: [as told by the artisan]" until one is written, then how many are. */
export function meaningsLine(doc: Pick<CraftDoc, "motifs">): { written: number; total: number } {
  const total = doc.motifs.length;
  const written = doc.motifs.filter((motif) => !isUnfilled(motif.meaning_as_told)).length;
  return { written, total };
}

/** Whether a motif's meaning is the honest "not shared" note. */
export function meaningNotShared(meaning: string): boolean {
  return meaning.trim() === MEANING_NOT_SHARED;
}

/** Whether removing a step loses something the student wrote or added. */
export function stepHasContent(step: CraftDoc["steps"][number]): boolean {
  return step.title.trim() !== "" || step.notes.trim() !== "" || step.photo_item_ids.length > 0;
}

/** "1 photo", "3 photos". */
export function photoCount(n: number): string {
  return `${n} photo${n === 1 ? "" : "s"}`;
}

export interface PortfolioPlace {
  /** The student added the study to the page (craft_docs.added_to_portfolio). */
  added: boolean;
  /** It passes the publish checks (canPublish): nothing to fix. */
  ready: boolean;
  /** Its project, short title and whether its page is published; null without one. */
  project: { title: string; published: boolean } | null;
  /** Artisans with consent recorded. */
  consented: number;
}

/**
 * Where the study stands on the portfolio, in plain words: whether its chapter shows on the
 * project's page now, and if not, what stops it (the checks, an unpublished project, no
 * project). The public page shows a study only when all three allow it (addedCraftStudies).
 */
export function portfolioLines({ added, ready, project, consented }: PortfolioPlace): string[] {
  if (!project) return ["This study has no project, so there is no portfolio page to show it on."];
  const lines = [
    !added
      ? ready
        ? `Not on your portfolio page. Added, it shows as a chapter after the research chapter of ${project.title}.`
        : "Fix what the check lists before it can go on your portfolio page."
      : !ready
        ? "Added to your portfolio page, but hidden until you fix what the check lists."
        : project.published
          ? `On your portfolio page, as a chapter after the research chapter of ${project.title}.`
          : `Added to your portfolio page. It shows once you publish ${project.title}.`,
  ];
  if (ready && consented === 0) lines.push("No artisan has consent recorded, so the chapter names no one.");
  return lines;
}
