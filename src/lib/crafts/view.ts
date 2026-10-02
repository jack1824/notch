import { hiddenNameIn, hiddenNames } from "./names";
import { isUnfilled, PLACEHOLDER } from "./placeholders";
import type { Artisan, CraftDoc } from "./types";

// What the craft study page shows (docs/mockups/CraftDoc.dc.html; docs/SCREENS.md §19) and what
// the public portfolio may see of it. The mockup's script is empty (lines 73-77), so this ports
// its markup: the header's lines (31-33), the tabs (38-44), the consent badges (57-59) and the
// two notes (52, 60). The public view answers docs/DATA_MODEL.md's open question (lines
// 261-263): row level security cannot hide one artisan inside the `artisans` array, so public
// pages read a craft study only through publicCraftDoc(), which drops every artisan without
// recorded consent, never shows the private name, only how they asked to be credited, and
// leaves out any text that still names an artisan without consent (names.ts).

/** The separator the mockups put between facts. */
export const META_SEPARATOR = "  |  ";

/** The tabs, in the mockup's order (CraftDoc.dc.html:39-43). */
export const CRAFT_SECTIONS = [
  { key: "process", label: "Process" },
  { key: "artisans", label: "Artisans" },
  { key: "tools", label: "Tools and materials" },
  { key: "motifs", label: "Motifs" },
  { key: "interventions", label: "Design interventions" },
] as const;

/** Under the artisans list (CraftDoc.dc.html:60). */
export const CONSENT_NOTE = "Artisans without recorded consent are never shown on your public portfolio.";

/** Under the process steps (CraftDoc.dc.html:52). */
export const WRITING_NOTE =
  "Write what the artisans told you, in their words where you can. The Assistant can help structure notes, but it will never fill in motif meanings or process details for you.";

/** "Dabu mud-resist printing, Bagru" (CraftDoc.dc.html:32); "Untitled craft study" before either is written. */
export function craftTitle(doc: Pick<CraftDoc, "craft" | "cluster">): string {
  const parts = [doc.craft, doc.cluster].filter((part) => !isUnfilled(part)).map((part) => part.trim());
  return parts.length > 0 ? parts.join(", ") : "Untitled craft study";
}

/** "2026-03-14" → "Mar 14, 2026". */
export function visitDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** "3 artisans", "1 artisan", "No artisans yet". */
export function artisanCount(n: number): string {
  if (n === 0) return "No artisans yet";
  return `${n} ${n === 1 ? "artisan" : "artisans"}`;
}

/**
 * The mono line under the title (CraftDoc.dc.html:33): "Rajasthan  |  Visited [date]  |  3
 * artisans". The date stays a placeholder until it is set; an unwritten region is left out.
 */
export function craftMeta(doc: Pick<CraftDoc, "region" | "visited_on" | "artisans">): string[] {
  return [
    isUnfilled(doc.region) ? null : doc.region.trim(),
    `Visited ${doc.visited_on ? visitDate(doc.visited_on) : PLACEHOLDER.date}`,
    artisanCount(doc.artisans.length),
  ].filter((part): part is string => part !== null);
}

/**
 * The line above the title (CraftDoc.dc.html:31): "Craft study  |  Linked to Monsoon, Research
 * and craft study stage". The project is named by its title up to the first comma.
 */
export function craftContext(projectTitle: string | null | undefined, stageLabel?: string | null): string {
  if (!projectTitle?.trim()) return `Craft study${META_SEPARATOR}Not linked to a project`;
  const short = projectTitle.split(",")[0].trim() || projectTitle.trim();
  const stage = stageLabel?.trim();
  return `Craft study${META_SEPARATOR}Linked to ${short}${stage ? `, ${stage} stage` : ""}`;
}

export interface ConsentStatus {
  label: "Consent given" | "No consent yet";
  /** The status colors (README-v2.md, lines 40-41): success #2F6B3A, warning text #8A5A00. */
  tone: "success" | "warning";
}

/** The badge beside each artisan (CraftDoc.dc.html:57-59). */
export function consentStatus(artisan: Pick<Artisan, "consent">): ConsentStatus {
  return artisan.consent ? { label: "Consent given", tone: "success" } : { label: "No consent yet", tone: "warning" };
}

/** An artisan as the public sees them: how they asked to be credited, and their role. */
export interface PublicArtisan {
  credit: string;
  role: string;
}

/** A craft study as public pages may read it. No owner, no private names, no placeholders. */
export interface PublicCraftDoc {
  id: string;
  project_id: string;
  craft: string;
  region: string;
  cluster: string;
  visited_on: string | null;
  artisans: PublicArtisan[];
  tools: string;
  steps: { title: string; notes: string; photo_item_ids: string[] }[];
  motifs: { item_id: string | null; name: string; meaning_as_told: string }[];
  interventions: string;
}

/**
 * The craft study for public pages. Only artisans with recorded consent and a written credit,
 * shown by that credit; any text still holding a placeholder, or naming an artisan without
 * consent, comes out empty, so neither reaches the public even if the publish checks
 * (checks.ts) were skipped. Publish only when canPublish(craftChecks(doc)) is true.
 */
export function publicCraftDoc(doc: CraftDoc): PublicCraftDoc {
  const hidden = hiddenNames(doc.artisans);
  const filled = (text: string) => (isUnfilled(text) || hiddenNameIn(text, hidden) !== null ? "" : text.trim());
  return {
    id: doc.id,
    project_id: doc.project_id,
    craft: filled(doc.craft),
    region: filled(doc.region),
    cluster: filled(doc.cluster),
    visited_on: doc.visited_on,
    artisans: doc.artisans
      .filter((artisan) => artisan.consent)
      .map((artisan) => ({ credit: filled(artisan.credit_as), role: filled(artisan.role) }))
      .filter((artisan) => artisan.credit !== ""),
    tools: filled(doc.tools),
    steps: doc.steps.map((step) => ({ title: filled(step.title), notes: filled(step.notes), photo_item_ids: [...step.photo_item_ids] })),
    motifs: doc.motifs.map((motif) => ({ item_id: motif.item_id, name: filled(motif.name), meaning_as_told: filled(motif.meaning_as_told) })),
    interventions: filled(doc.interventions),
  };
}
