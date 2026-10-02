import { craftSourceConflicts } from "../../store/edits-research";
import type { CraftSourceRow } from "../../types";
import { mentionsCraft } from "../aliases";
import { clipText, httpsUrl } from "../credit";
import { licence, licenceFromShortName } from "../licence";
import type { ResourceDraft, ResourceLicence } from "../types";
import { stamp, type Found, type SourceAdapter } from "./types";

// Notch's curated reading list (craft_sources): passages a person checked against their pages
// (GI registry entries, V&A records, Wikipedia, government reports, articles). The rows that
// name the craft the question asks about become craft cards, and their passages are sent
// first (live, quotable rows only; held D'source rows never reach here and Global InCH rows
// are link only). Rows in a conflict group carry the curators' note ("Sources differ") and are
// always sent together.

/** The most curated cards in one run. */
export const MAX_CURATED = 6;

/**
 * The curated rows that are papers but were stored as "article" until SOURCE_KINDS had "paper"
 * (the store foundation's note): shown and sent as papers. A no-op once the store re-marks them.
 */
const PAPER_ROWS = new Set(["karuppur-ijtk", "kovai-ijtk", "ajrakh-tsa-dua"]);

/** A row's kind, with the papers stored as articles read as papers. */
export function rowKind(row: CraftSourceRow): CraftSourceRow["kind"] {
  return PAPER_ROWS.has(row.id) && row.kind === "article" ? "paper" : row.kind;
}

function rowLicence(row: CraftSourceRow): ResourceLicence {
  const text = row.licence.trim();
  if (row.kind === "gi_registry") return licence("public_register", { label: "Public register, cite and link" });
  if (/^©|copyright/i.test(text)) return licence("museum_terms", { label: `${text.replace(/\.$/, "")}, view only` });
  const cc = licenceFromShortName(text);
  return cc.code === "unknown" ? licence("unknown", { label: text }) : cc;
}

/** "How to credit this", from stored fields only (judge §7.3). */
export function howToCredit(row: CraftSourceRow): string {
  const craft = row.craft.replace(/\s*\([^)]*\)\s*/g, " ").trim();
  const where = row.region && !/^india$/i.test(row.region) ? `${craft}, ${row.region}` : craft;
  const gi = row.kind === "gi_registry" ? ` It is a registered GI: cite ${row.title}.` : "";
  return `Credit the craft as ${where}.${gi} Ask the artisans you work with how they want to be named.`;
}

/** The live rows about the crafts a question names, ranked: GI and museum records first. */
export function curatedRowsFor(rows: readonly CraftSourceRow[], text: string): CraftSourceRow[] {
  const order: Record<string, number> = { gi_registry: 0, museum_record: 1, government_report: 2, paper: 3, article: 4, book: 5, encyclopedia: 6 };
  return rows
    .filter((row) => row.status === "live" && mentionsCraft(text, row.craft, row.aliases))
    .sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9));
}

/**
 * The matched rows, with every row of their conflict groups (both sides are sent together,
 * never one), at most MAX_CURATED in all.
 */
export function withConflictPartners(matched: readonly CraftSourceRow[], all: readonly CraftSourceRow[]): CraftSourceRow[] {
  const out: CraftSourceRow[] = [];
  const add = (row: CraftSourceRow) => {
    if (!out.some((known) => known.id === row.id)) out.push(row);
  };
  const conflicts = craftSourceConflicts(all);
  for (const row of matched) {
    if (out.length >= MAX_CURATED) break;
    add(row);
    const group = conflicts.find((conflict) => conflict.rows.some((member) => member.id === row.id));
    for (const partner of group?.rows ?? []) if (out.length < MAX_CURATED) add(partner);
  }
  return out;
}

export function curatedCard(row: CraftSourceRow, conflictNote: string | null, now: number): ResourceDraft | null {
  const pageUrl = httpsUrl(row.url);
  if (!pageUrl) return null;
  const quote = row.use === "quote" ? clipText(row.passage, 300) : null;
  return {
    ref: `curated:${row.id}`,
    source: "curated",
    sourceName: row.publisher,
    kind: "craft",
    tier: "craft_list",
    access: "free",
    title: row.title,
    makers: [],
    date: null,
    dateRange: null,
    place: row.region || null,
    techniques: [],
    materials: [],
    creditLine: `${row.title}. ${row.publisher}. Checked ${row.checked_on}.`,
    licence: rowLicence(row),
    designNote: null,
    image: null,
    pageUrl,
    snippet: quote,
    extra: {
      type: "craft",
      craft: row.craft,
      region: row.region,
      quote,
      gi: row.gi_facts,
      conflictNote,
      checkedOn: row.checked_on,
      page: row.page,
      howToCredit: howToCredit(row),
    },
    readable: false,
    ...stamp(now, 7),
  };
}

export const curatedSource: SourceAdapter = {
  id: "curated",
  label: "Notch's craft list",
  wants: (_plan, scope) => scope !== "images" && scope !== "watch",
  async search(ctx) {
    const text = [ctx.question, ...ctx.plan.mustTerms, ctx.plan.topic].join(" \n ");
    const rows = withConflictPartners(curatedRowsFor(ctx.craftSources, text), ctx.craftSources);
    const conflicts = craftSourceConflicts(ctx.craftSources);
    const found: Found[] = [];
    for (const row of rows) {
      const conflict = conflicts.find((group) => group.rows.some((member) => member.id === row.id));
      const draft = curatedCard(row, conflict ? (conflict.notes.join(" ") || "Sources differ on this.") : null, ctx.now);
      if (!draft) continue;
      found.push({
        draft,
        passage:
          row.use === "quote" && row.passage
            ? { text: row.passage, kind: rowKind(row), licence: row.licence, page: row.page, craftSourceId: row.id }
            : undefined,
      });
    }
    return found;
  },
};
