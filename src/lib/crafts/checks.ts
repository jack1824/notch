import { hiddenNameIn, hiddenNames } from "./names";
import { findPlaceholders, hasOwnText, isUnfilled } from "./placeholders";
import type { Artisan, CraftDoc } from "./types";

// What has to be true before a craft study goes on the portfolio ("Add to portfolio as a
// chapter", CraftDoc.dc.html:35; docs/BRANCH_AI_PLAN.md §4.5, lines 130-134; docs/SCREENS.md
// §19, lines 260-266). Checks come in the plan's three levels (§6.1, line 181): errors block
// publishing, warnings and notes do not. Every message says what to do (CLAUDE.md copy rules).
//
// The rules:
// - Nothing that would show publicly may still be a placeholder or empty where it is needed:
//   the craft, region and cluster; every step's title and notes; every motif's name and its
//   meaning as told. Placeholders in tools and interventions block too; leaving them empty
//   does not.
// - Credit: every artisan with recorded consent needs how they want to be credited. Their role
//   may be empty but not a placeholder. Artisans without consent are never shown, so their
//   own fields never block; a note says they will be left out. But their names must not
//   appear in any text that shows publicly (notes, titles, tools, motifs, interventions, the
//   other artisans' credits): each place one does is an error (names.ts).
// - A field the student has written in but that still holds bracketed text, or a lone
//   bracket, asks them to finish or delete the bracketed text, not to write it again.
// - Never push the student to invent: a meaning the artisans did not share can be written as
//   such (MEANING_NOT_SHARED), which counts as filled.
// - Warnings: no visit date, a visit date after today, no artisans, or no artisan with consent.

export type CheckLevel = "error" | "warning" | "info";

/** The tab a check belongs to (CraftDoc.dc.html:38-44), plus the header's details. */
export type CraftSection = "details" | "process" | "artisans" | "tools" | "motifs" | "interventions";

export interface CraftCheck {
  /** Stable, for React keys: "step-2-notes". */
  id: string;
  level: CheckLevel;
  section: CraftSection;
  /** The field to point at: "craft", "steps.1.notes", "artisans.0.credit_as". */
  field: string;
  message: string;
}

/** 0 → "01": steps are numbered as the mockup numbers them (CraftDoc.dc.html:47). */
export function stepNumber(index: number): string {
  return String(index + 1).padStart(2, "0");
}

/** How a message names an artisan: their name once it is written, else "artisan 2". */
function who(artisan: Artisan, index: number): string {
  return isUnfilled(artisan.name) ? `artisan ${index + 1}` : artisan.name.trim();
}

/** How a message names a motif: its name once it is written, else "motif 2". */
function motifCalled(name: string, index: number): string {
  return isUnfilled(name) ? `motif ${index + 1}` : name.trim();
}

/** The message for an unfilled field: `write` when nothing is written yet, else finish the brackets. */
function unfilledMessage(text: string, where: string, write: string): string {
  return hasOwnText(text) ? `Finish or delete the text in square brackets in ${where}.` : write;
}

export interface CheckOptions {
  /** Today in the student's time zone, "2026-10-02", for the visit date check. */
  today?: string;
}

/** Every check on a craft study, errors first, in the order of the page. */
export function craftChecks(doc: CraftDoc, { today }: CheckOptions = {}): CraftCheck[] {
  const checks: CraftCheck[] = [];
  const add = (check: CraftCheck) => checks.push(check);

  if (isUnfilled(doc.craft)) {
    add({ id: "craft", level: "error", section: "details", field: "craft", message: unfilledMessage(doc.craft, "the craft name", "Write the name of the craft.") });
  }
  if (isUnfilled(doc.region)) {
    add({ id: "region", level: "error", section: "details", field: "region", message: unfilledMessage(doc.region, "the region", "Write the region the cluster is in.") });
  }
  if (isUnfilled(doc.cluster)) {
    add({
      id: "cluster",
      level: "error",
      section: "details",
      field: "cluster",
      message: unfilledMessage(doc.cluster, "the cluster", "Write the cluster or village you visited."),
    });
  }
  if (doc.visited_on === null) {
    add({ id: "visited-on", level: "warning", section: "details", field: "visited_on", message: "Add the date of your visit." });
  } else if (today && doc.visited_on > today) {
    add({ id: "visited-on", level: "warning", section: "details", field: "visited_on", message: "The visit date is after today. Check it." });
  }

  // Process
  if (doc.steps.length === 0) {
    add({ id: "steps", level: "error", section: "process", field: "steps", message: "Add at least one step of the process." });
  }
  doc.steps.forEach((step, i) => {
    const n = stepNumber(i);
    if (isUnfilled(step.title)) {
      add({
        id: `step-${i}-title`,
        level: "error",
        section: "process",
        field: `steps.${i}.title`,
        message: unfilledMessage(step.title, `the title of step ${n}`, `Give step ${n} a title.`),
      });
    }
    if (isUnfilled(step.notes)) {
      add({
        id: `step-${i}-notes`,
        level: "error",
        section: "process",
        field: `steps.${i}.notes`,
        message: unfilledMessage(step.notes, `step ${n}`, `Write what the artisans showed or told you in step ${n}.`),
      });
    }
  });

  // Artisans
  const consented = doc.artisans.filter((artisan) => artisan.consent);
  doc.artisans.forEach((artisan, i) => {
    if (!artisan.consent) return;
    if (isUnfilled(artisan.credit_as)) {
      add({
        id: `artisan-${i}-credit`,
        level: "error",
        section: "artisans",
        field: `artisans.${i}.credit_as`,
        message: unfilledMessage(artisan.credit_as, `the credit for ${who(artisan, i)}`, `Ask ${who(artisan, i)} how they want to be credited, and write it in.`),
      });
    }
    if (findPlaceholders(artisan.role).length > 0) {
      add({
        id: `artisan-${i}-role`,
        level: "error",
        section: "artisans",
        field: `artisans.${i}.role`,
        message: `Write the role of ${who(artisan, i)}, or leave it empty.`,
      });
    }
  });
  if (doc.artisans.length === 0) {
    add({
      id: "artisans",
      level: "warning",
      section: "artisans",
      field: "artisans",
      message: "Add the artisans you worked with and record their consent, so you can credit them.",
    });
  } else if (consented.length === 0) {
    add({
      id: "artisans",
      level: "warning",
      section: "artisans",
      field: "artisans",
      message: "No artisan has consent recorded, so your portfolio will not name anyone. Record consent where they gave it.",
    });
  }
  const hidden = doc.artisans.length - consented.length;
  if (hidden > 0 && consented.length > 0) {
    add({
      id: "artisans-hidden",
      level: "info",
      section: "artisans",
      field: "artisans",
      message: `${hidden} ${hidden === 1 ? "artisan" : "artisans"} without recorded consent will not appear on your portfolio.`,
    });
  }

  // Tools and materials, interventions: optional, but never a placeholder.
  if (findPlaceholders(doc.tools).length > 0) {
    add({
      id: "tools",
      level: "error",
      section: "tools",
      field: "tools",
      message: "Replace the text in square brackets in tools and materials, or delete it.",
    });
  }

  // Motifs
  doc.motifs.forEach((motif, i) => {
    if (isUnfilled(motif.name)) {
      add({
        id: `motif-${i}-name`,
        level: "error",
        section: "motifs",
        field: `motifs.${i}.name`,
        message: unfilledMessage(motif.name, `the name of motif ${i + 1}`, `Name motif ${i + 1}, or remove it.`),
      });
    }
    if (isUnfilled(motif.meaning_as_told)) {
      const called = motifCalled(motif.name, i);
      add({
        id: `motif-${i}-meaning`,
        level: "error",
        section: "motifs",
        field: `motifs.${i}.meaning_as_told`,
        message: unfilledMessage(
          motif.meaning_as_told,
          `the meaning of ${called}`,
          `Write the meaning of ${called} as the artisans told it, or note that they did not share one.`,
        ),
      });
    }
  });

  if (findPlaceholders(doc.interventions).length > 0) {
    add({
      id: "interventions",
      level: "error",
      section: "interventions",
      field: "interventions",
      message: "Replace the text in square brackets in your design interventions, or delete it.",
    });
  }

  // Artisans without consent, named in text that shows publicly.
  const names = hiddenNames(doc.artisans);
  if (names.length > 0) {
    for (const place of publicTexts(doc)) {
      const named = new Set<number>();
      for (const name of names) {
        if (named.has(name.artisan) || hiddenNameIn(place.text, [name]) === null) continue;
        named.add(name.artisan);
        add({
          id: `hidden-${name.artisan}-${place.field}`,
          level: "error",
          section: place.section,
          field: place.field,
          message: `Remove ${name.name} from ${place.where}, or record their consent.`,
        });
      }
    }
  }

  const rank: Record<CheckLevel, number> = { error: 0, warning: 1, info: 2 };
  // Stable sort: within a level, the page's order.
  return checks.sort((a, b) => rank[a.level] - rank[b.level]);
}

/** One text that shows on public pages, where it is, and how a message names the place. */
interface PublicText {
  field: string;
  section: CraftSection;
  where: string;
  text: string;
}

/** Every text of the study that public pages show, in the order of the page. */
function publicTexts(doc: CraftDoc): PublicText[] {
  return [
    { field: "craft", section: "details", where: "the craft name", text: doc.craft },
    { field: "region", section: "details", where: "the region", text: doc.region },
    { field: "cluster", section: "details", where: "the cluster", text: doc.cluster },
    ...doc.steps.flatMap((step, i): PublicText[] => [
      { field: `steps.${i}.title`, section: "process", where: `the title of step ${stepNumber(i)}`, text: step.title },
      { field: `steps.${i}.notes`, section: "process", where: `step ${stepNumber(i)}`, text: step.notes },
    ]),
    ...doc.artisans.flatMap((artisan, i): PublicText[] =>
      artisan.consent
        ? [
            { field: `artisans.${i}.credit_as`, section: "artisans", where: `the credit for ${who(artisan, i)}`, text: artisan.credit_as },
            { field: `artisans.${i}.role`, section: "artisans", where: `the role of ${who(artisan, i)}`, text: artisan.role },
          ]
        : [],
    ),
    { field: "tools", section: "tools", where: "tools and materials", text: doc.tools },
    ...doc.motifs.flatMap((motif, i): PublicText[] => [
      { field: `motifs.${i}.name`, section: "motifs", where: `the name of motif ${i + 1}`, text: motif.name },
      { field: `motifs.${i}.meaning_as_told`, section: "motifs", where: `the meaning of ${motifCalled(motif.name, i)}`, text: motif.meaning_as_told },
    ]),
    { field: "interventions", section: "interventions", where: "your design interventions", text: doc.interventions },
  ];
}

/** Whether the craft study can go on the portfolio: no errors. */
export function canPublish(checks: readonly CraftCheck[]): boolean {
  return !checks.some((check) => check.level === "error");
}

/** The line above the checks: "Ready for your portfolio", "1 thing to fix", "4 things to fix". */
export function checksSummary(checks: readonly CraftCheck[]): string {
  const errors = checks.filter((check) => check.level === "error").length;
  if (errors === 0) return "Ready for your portfolio";
  return `${errors} ${errors === 1 ? "thing" : "things"} to fix`;
}

/** How many errors each tab has, for a count beside its name. */
export function errorsBySection(checks: readonly CraftCheck[]): Record<CraftSection, number> {
  const counts: Record<CraftSection, number> = { details: 0, process: 0, artisans: 0, tools: 0, motifs: 0, interventions: 0 };
  for (const check of checks) if (check.level === "error") counts[check.section] += 1;
  return counts;
}
