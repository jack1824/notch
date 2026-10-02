import { normalizeText } from "../ai/sources/quotes";
import { hasPhrase, spellingsOf } from "./aliases";
import { isOpen } from "./licence";
import { isLowSignalVenue } from "./relevance";
import { haystack } from "./sources/shared";
import { MAX_RESOURCES, RESOURCE_IDS, type ResearchPlan, type Resource, type ResourceDraft, type ResourceKind, type Scope, type SourceId, type Tier } from "./types";

// Ranking the cards (the research judge report §1.2), fixed and explainable: a prior by the kind
// of source, then points for a must-term in the title, expansion terms, fit with the intent, an
// open licence and the plan's place; the scope chip and the stage the drawer was opened from
// weight the kinds they are about. Then de-duplication (by reference, DOI, page address or
// Commons file; a record of a craft-list row's page merges into the row), diversity (at most 3
// cards from one source in the top 12, 5 from the craft list, every kind present represented
// there) and the ids R1..R24 in the final order. The same cards in any arrival order give the
// same result.

const PRIOR: Readonly<Record<Tier, number>> = {
  craft_list: 5,
  museum: 3,
  encyclopedia: 2.5,
  scholarly: 2,
  book: 2,
  archive: 1.5,
  community: 1.5,
  web: 1,
};

/** The kinds each scope chip is about. */
const SCOPE_KINDS: Readonly<Record<Scope, readonly ResourceKind[]>> = {
  all: [],
  objects: ["object", "craft"],
  images: ["image", "object"],
  read: ["text", "paper", "book", "craft"],
  watch: ["video"],
  places: ["craft"],
};

/** The kinds a stage leans on (judge §1.1, stage-aware defaults). */
function stageKinds(stage: string | null): readonly ResourceKind[] {
  switch (stage) {
    case "research":
    case "motif":
    case "craft":
      return ["craft", "object"];
    case "concept":
    case "mood":
    case "moodboard":
      return ["image", "object"];
    case "develop":
    case "materials":
    case "sampling":
    case "fabric":
    case "range":
    case "fit":
      return ["paper", "book", "video", "text"];
    case "final":
      return ["paper", "book"];
    default:
      return [];
  }
}

export interface RankOptions {
  scope: Scope;
  stage: string | null;
}

/** A card's score, and nothing else: the same card and plan always score the same. */
export function scoreOf(draft: ResourceDraft, plan: ResearchPlan, options: RankOptions): number {
  let score = PRIOR[draft.tier];
  const title = draft.title;
  if (plan.mustTerms.some((term) => spellingsOf(term).some((spelling) => hasPhrase(title, spelling)))) score += 2;
  const text = haystack(draft);
  const expansions = plan.expandTerms.filter((term) => hasPhrase(text, term)).length;
  score += Math.min(1.5, expansions * 0.3);
  const visual = plan.intent.includes("visual") || plan.intent.includes("designer");
  const process = plan.intent.includes("technique") || plan.intent.includes("material") || plan.intent.includes("paper");
  const history = plan.intent.includes("history");
  if ((visual && draft.image) || (process && ["text", "paper", "video", "book"].includes(draft.kind)) || (history && draft.date)) score += 1;
  if (draft.image && isOpen(draft.licence.code)) score += 0.3;
  if (plan.place && (hasPhrase(draft.place ?? "", plan.place) || hasPhrase(draft.title, plan.place))) score += 0.5;
  if (SCOPE_KINDS[options.scope].includes(draft.kind)) score += 1.5;
  if (stageKinds(options.stage).includes(draft.kind)) score += 0.5;
  if (draft.extra?.type === "paper" && isLowSignalVenue(draft.extra.venue)) score -= 1.5;
  if (draft.kind === "search_link") score -= 4;
  return Math.round(score * 100) / 100;
}

/** The order sources are taken in before ranking: what arrives first never decides a tie. */
const SOURCE_ORDER: readonly SourceId[] = ["curated", "vam", "met", "cleveland", "europeana", "commons", "openverse", "wikipedia", "crossref", "openlibrary", "youtube", "web", "links"];

/**
 * The cards in a fixed order: by source, each source's own order kept (its relevance). Sources
 * answer in parallel, so arrival order changes from run to run; ranking from this order instead
 * gives the same cards, ids and passages for the same answers, so the writer's cache can hit.
 */
export function bySource(drafts: readonly ResourceDraft[]): ResourceDraft[] {
  return drafts
    .map((draft, index) => ({ draft, index }))
    .sort((a, b) => SOURCE_ORDER.indexOf(a.draft.source) - SOURCE_ORDER.indexOf(b.draft.source) || a.index - b.index)
    .map((entry) => entry.draft);
}

function pageKey(url: string): string {
  return `url:${normalizeText(url.replace(/^https?:\/\/(www\.)?/, ""))}`;
}

/** The keys two cards share when they are the same thing. */
function sameKeys(draft: ResourceDraft): string[] {
  const keys = [draft.ref.toLowerCase(), pageKey(draft.pageUrl)];
  if (draft.extra?.type === "paper" && draft.extra.doi) keys.push(`doi:${draft.extra.doi.toLowerCase()}`);
  if (draft.source === "commons") keys.push(`file:${normalizeText(draft.title)}`);
  return keys;
}

/**
 * A craft-list row and a record of the same page (the V&A object, the Wikipedia article) as one
 * card: the row's checked passage, label and reference, with the record's picture (and the
 * picture's licence, since the card's licence line is about the picture), makers, date, place,
 * techniques and materials where the row has none.
 */
export function mergeRecord(row: ResourceDraft, record: ResourceDraft): ResourceDraft {
  const image = row.image ?? record.image;
  return {
    ...row,
    image,
    imageFrom: row.image ? row.imageFrom : record.image ? (record.imageFrom ?? record.source) : row.imageFrom,
    licence: !row.image && record.image ? record.licence : row.licence,
    designNote: row.designNote ?? record.designNote,
    makers: row.makers.length > 0 ? row.makers : record.makers,
    date: row.date ?? record.date,
    dateRange: row.dateRange ?? record.dateRange,
    place: row.place ?? record.place,
    techniques: row.techniques.length > 0 ? row.techniques : record.techniques,
    materials: row.materials.length > 0 ? row.materials : record.materials,
  };
}

/**
 * The cards without repeats (by reference, DOI, page address or Commons file), in bySource
 * order, the first of each kept. Two craft-list rows are distinct passages even when they share
 * a page (a policy note's two sections), so they never merge with each other; a record of a
 * craft-list row's page merges into the first row of that page.
 */
export function dedupe(drafts: readonly ResourceDraft[]): ResourceDraft[] {
  const seen = new Map<string, number>();
  const out: ResourceDraft[] = [];
  for (const draft of bySource(drafts)) {
    const keys = sameKeys(draft);
    const at = keys.map((key) => seen.get(key)).find((index) => index !== undefined);
    if (at !== undefined) {
      const kept = out[at];
      if (draft.source === "curated" && kept.source === "curated" && kept.ref !== draft.ref) {
        // A second row of the same page: its own card; the page stays with the first row.
        out.push(draft);
        seen.set(draft.ref.toLowerCase(), out.length - 1);
        continue;
      }
      if (kept.source === "curated" && draft.source !== "curated") out[at] = mergeRecord(kept, draft);
      for (const key of keys) if (!seen.has(key)) seen.set(key, at);
      continue;
    }
    out.push(draft);
    for (const key of keys) seen.set(key, out.length - 1);
  }
  return out;
}

/** At most this many cards from one source in the top 12; Notch's own checked craft list may have more. */
export const PER_SOURCE_TOP = 3;
const CURATED_TOP = 5;
const TOP = 12;

/**
 * The cards in their final order with ids R1..R24: best first, at most PER_SOURCE_TOP per source
 * in the top 12, and every kind present represented there; the rest after, best first.
 */
export function rank(drafts: readonly ResourceDraft[], plan: ResearchPlan, options: RankOptions): Resource[] {
  // Link-outs ("Look further") always come last and always keep their places.
  const unique = dedupe(drafts);
  const links = unique.filter((draft) => draft.kind === "search_link").slice(0, 3);
  const room = MAX_RESOURCES - links.length;
  const scored = unique
    .filter((draft) => draft.kind !== "search_link")
    .map((draft, index) => ({ draft, index, score: scoreOf(draft, plan, options) }))
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const top: typeof scored = [];
  const rest: typeof scored = [];
  const perSource = new Map<string, number>();
  for (const entry of scored) {
    const count = perSource.get(entry.draft.source) ?? 0;
    if (top.length < TOP && count < (entry.draft.source === "curated" ? CURATED_TOP : PER_SOURCE_TOP)) {
      top.push(entry);
      perSource.set(entry.draft.source, count + 1);
    } else {
      rest.push(entry);
    }
  }
  // Every kind that was found gets a place in the top 12: the best card of a missing kind
  // takes the place of the lowest card of a kind that has more than one there.
  for (const kind of new Set(scored.map((entry) => entry.draft.kind))) {
    if (top.some((entry) => entry.draft.kind === kind)) continue;
    const candidate = rest.find((entry) => entry.draft.kind === kind);
    if (!candidate) continue;
    if (top.length < TOP) {
      top.push(candidate);
      rest.splice(rest.indexOf(candidate), 1);
      continue;
    }
    for (let i = top.length - 1; i >= 0; i--) {
      const sameKind = top.filter((entry) => entry.draft.kind === top[i].draft.kind).length;
      if (sameKind > 1) {
        rest.unshift(top[i]);
        top[i] = candidate;
        rest.splice(rest.indexOf(candidate), 1);
        break;
      }
    }
  }
  top.sort((a, b) => b.score - a.score || a.index - b.index);
  rest.sort((a, b) => b.score - a.score || a.index - b.index);
  const ordered = [...top, ...rest].slice(0, room).map((entry) => ({ draft: entry.draft, score: entry.score }));
  for (const draft of links) ordered.push({ draft, score: scoreOf(draft, plan, options) });
  return ordered.map((entry, i) => ({ ...entry.draft, id: RESOURCE_IDS[i], score: entry.score }));
}
