import type { CraftSource } from "../ai/sources/record";
import { cleanPageUrl } from "../page-url";
import { MAX_TEXT } from "../saving";
import type { CraftSourceRow, Item, Profile, ResearchRun, ResearchRunStatus, StageKey, Timestamp, UUID } from "../types";
import { EditError, MAX_SOURCE_TEXT, ownProject, short, type EditContext, type NewItemInput } from "./edits";
import type { Tables } from "./tables";

// The research agent's store (the research judge report §8; docs/DATA_MODEL.md): runs kept 28
// days, then removed; the curated craft sources as passages; and items saved from a resource.
// Pure, like ./edits.ts. The research route writes a run three times (at the start, after the
// resources, when done) through saveResearchRun; saving a resource reads it back from the
// student's own run (ownResearchRun) and never trusts what the browser sends.
//
// An item saved from research keeps the resource's page, title, publisher, credit line,
// licence and reference; the student's note, description (alt_text) and tags stay theirs and
// are never filled in.

/** Days a run is kept: the V&A's limit on storing what its API returns (4 weeks). */
export const RESEARCH_RUN_DAYS = 28;

const DAY_MS = 86_400_000;
const STAGE_KEY = /^[a-z0-9_]{1,40}$/;
const MAX_QUESTION = 500;
const SCOPES = ["all", "objects", "images", "read", "watch", "places"] as const;
const STATUSES: readonly ResearchRunStatus[] = ["running", "complete", "partial", "no_results", "resources_only", "stopped", "failed"];

/** created_at plus RESEARCH_RUN_DAYS. */
export function researchExpiry(createdAt: Timestamp): Timestamp {
  return new Date(Date.parse(createdAt) + RESEARCH_RUN_DAYS * DAY_MS).toISOString();
}

/** What a write of a run carries. The first write needs the question; later writes carry results. */
export interface ResearchRunInput {
  /** Omit on the first write for a new id, or pass the id the stream announced. */
  id?: UUID;
  /** First write only: where the drawer was opened. */
  project_id?: UUID | null;
  stage?: StageKey | null;
  question?: string;
  /** "all" (default), "objects", "images", "read", "watch", "places". */
  scope?: string;
  // Results, on any write; each replaces what the run had.
  plan?: unknown;
  resources?: unknown[];
  passages?: unknown[];
  answer?: unknown;
  status?: ResearchRunStatus;
  sources_status?: unknown;
  ai_action_id?: UUID | null;
  counted?: boolean;
}

function isExpired(run: ResearchRun, now: Timestamp): boolean {
  return Date.parse(run.expires_at) <= Date.parse(now);
}

/**
 * The student's own run, still kept. Another student's run and an unknown id are "not in your
 * Studio"; an expired one asks for the question again.
 */
export function ownResearchRun(t: Tables, owner: Profile, runId: UUID, now: Timestamp): ResearchRun {
  const run = t.research_runs.find((candidate) => candidate.id === runId && candidate.owner_id === owner.id);
  if (!run) throw new EditError("That research is not in your Studio.");
  if (isExpired(run, now)) throw new EditError("That research has expired. Ask the question again.");
  return run;
}

function results(run: ResearchRun, input: ResearchRunInput, t: Tables, owner: Profile): void {
  if (input.plan !== undefined) run.plan = structuredClone(input.plan);
  if (input.resources !== undefined) {
    if (!Array.isArray(input.resources)) throw new EditError("Those resources could not be saved.");
    run.resources = structuredClone(input.resources);
  }
  if (input.passages !== undefined) {
    if (!Array.isArray(input.passages)) throw new EditError("Those passages could not be saved.");
    run.passages = structuredClone(input.passages);
  }
  if (input.answer !== undefined) run.answer = structuredClone(input.answer);
  if (input.status !== undefined) {
    if (!STATUSES.includes(input.status)) throw new EditError("That research status is not one Notch knows.");
    run.status = input.status;
  }
  if (input.sources_status !== undefined) run.sources_status = structuredClone(input.sources_status);
  if (input.ai_action_id !== undefined) {
    if (input.ai_action_id !== null && !t.ai_actions.some((row) => row.id === input.ai_action_id && row.owner_id === owner.id)) {
      throw new EditError("That Assistant result is not in your Studio.");
    }
    run.ai_action_id = input.ai_action_id;
  }
  if (input.counted !== undefined) run.counted = input.counted === true;
}

/**
 * Writes a research run: creates it on the first write (with the question, on the student's
 * own project and stage or none, kept RESEARCH_RUN_DAYS), and on later writes replaces only
 * the results it carries. Where it was asked and what was asked never change. Each new run
 * first removes every run past its expiry (expireResearchRuns), so nothing is kept longer
 * than RESEARCH_RUN_DAYS after the next question anyone asks.
 */
export function saveResearchRun(t: Tables, owner: Profile, input: ResearchRunInput, ctx: EditContext): ResearchRun {
  const existing = input.id ? t.research_runs.find((run) => run.id === input.id) : undefined;
  if (existing) {
    if (existing.owner_id !== owner.id) throw new EditError("That research is not in your Studio.");
    if (isExpired(existing, ctx.now)) throw new EditError("That research has expired. Ask the question again.");
    results(existing, input, t, owner);
    return existing;
  }

  const question = short(input.question, MAX_QUESTION);
  if (!question) throw new EditError("Ask a question first.");
  expireResearchRuns(t, ctx.now);
  const project = input.project_id ? ownProject(t, owner, input.project_id) : null;
  let stage: StageKey | null = null;
  if (input.stage) {
    if (!project) throw new EditError("Pick a project before you pick a stage.");
    if (!STAGE_KEY.test(input.stage) || !t.project_stages.some((row) => row.project_id === project.id && row.stage === input.stage)) {
      throw new EditError("That stage is not in this project.");
    }
    stage = input.stage;
  }
  const scope = SCOPES.includes(input.scope as (typeof SCOPES)[number]) ? (input.scope as string) : "all";
  const run: ResearchRun = {
    id: input.id ?? ctx.newId(),
    owner_id: owner.id,
    project_id: project?.id ?? null,
    stage,
    question,
    scope,
    plan: null,
    resources: [],
    passages: [],
    answer: null,
    status: "running",
    sources_status: null,
    ai_action_id: null,
    counted: false,
    created_at: ctx.now,
    expires_at: researchExpiry(ctx.now),
  };
  results(run, input, t, owner);
  t.research_runs.push(run);
  return run;
}

/** Removes every run past its expiry, any student's. Returns how many went. */
export function expireResearchRuns(t: Tables, now: Timestamp): number {
  const before = t.research_runs.length;
  t.research_runs = t.research_runs.filter((run) => !isExpired(run, now));
  return before - t.research_runs.length;
}

// ---------------------------------------------------------------------------------------
// Craft sources as passages
// ---------------------------------------------------------------------------------------

/**
 * The curated rows that may be quoted, as passages for research_partner (src/lib/ai/sources):
 * live, quote, with a passage. Held rows and link-only rows never reach a model.
 */
export function craftSourcePassages(rows: readonly CraftSourceRow[]): CraftSource[] {
  return rows
    .filter((row): row is CraftSourceRow & { passage: string } => row.status === "live" && row.use === "quote" && row.passage !== null)
    .map((row) => ({
      id: row.id,
      craft: row.craft,
      title: row.title,
      url: row.url,
      publisher: row.publisher,
      kind: row.kind,
      passage: row.passage,
      page: row.page,
      licence: row.licence,
      checked_on: row.checked_on,
    }));
}

/** Curated rows a student may see as cards or links: live ones, link-only included. */
export function liveCraftSources(rows: readonly CraftSourceRow[]): CraftSourceRow[] {
  return rows.filter((row) => row.status === "live");
}

/** A disagreement between curated sources ("Sources differ"; the research judge report §4). */
export interface CraftSourceConflict {
  /** The rows' conflict_group: "kovai-kora-gi-year". */
  group: string;
  /** The group's live rows (quotable and link-only), in stored order: send them together, never pick one. */
  rows: CraftSourceRow[];
  /** The curators' notes on the disagreement, from those rows: what each side says, including a side that is not in the store. */
  notes: string[];
  /**
   * Fewer than two live rows: the other side is held (D'source) or a page not on the list, so
   * only the notes say what it says. Show the note with the row; never present its claim as settled.
   */
  oneSided: boolean;
}

/**
 * The disagreements among the live curated rows, one per conflict_group. A group whose only
 * live row carries no note is left out: its other side is held and nothing in the store says
 * what it disagrees about (kanchipuram-weaver-counts until the D'source rows are released).
 */
export function craftSourceConflicts(rows: readonly CraftSourceRow[]): CraftSourceConflict[] {
  const groups = new Map<string, CraftSourceRow[]>();
  for (const row of liveCraftSources(rows)) {
    if (row.conflict_group === null) continue;
    groups.set(row.conflict_group, [...(groups.get(row.conflict_group) ?? []), row]);
  }
  const conflicts: CraftSourceConflict[] = [];
  for (const [group, members] of groups) {
    const notes = members.flatMap((row) => (row.notes && row.notes.trim() ? [row.notes.trim()] : []));
    const oneSided = members.length < 2;
    if (oneSided && notes.length === 0) continue;
    conflicts.push({ group, rows: members, notes, oneSided });
  }
  return conflicts;
}

// ---------------------------------------------------------------------------------------
// Items saved from research
// ---------------------------------------------------------------------------------------

/**
 * What an item saved from a resource keeps, built on the server from the student's own run
 * (src/lib/research turns a resource into these). Nothing here is the student's own words.
 */
export interface ResearchItemFields {
  /** The resource's page, http(s) as for any saved link; cleanResearchFields removes the fragment and share tracking (cleanPageUrl). */
  url: string;
  title: string;
  /** The publisher or institution: "Victoria and Albert Museum". */
  source_label: string;
  /** The ready credit line, up to 300 characters. */
  credit: string;
  /** The licence label, up to 120 characters: "CC0", "© V&A, non-commercial". */
  licence: string;
  /** The stable reference: "vam:O132500". */
  source_ref: string;
}

/**
 * The fields checked: an http(s) page without credentials and a reference are required; the
 * page loses its fragment and share tracking (cleanPageUrl), and text is cut to the item's
 * limits.
 */
export function cleanResearchFields(fields: ResearchItemFields): ResearchItemFields {
  let url: URL;
  try {
    url = new URL(fields.url);
  } catch {
    throw new EditError("That resource has no page to save.");
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) {
    throw new EditError("That resource has no page to save.");
  }
  const ref = short(fields.source_ref, MAX_SOURCE_TEXT.source_ref);
  if (!ref) throw new EditError("That resource could not be saved. Search again.");
  return {
    url: cleanPageUrl(url).slice(0, MAX_TEXT.link),
    title: short(fields.title, MAX_TEXT.title) ?? url.hostname,
    source_label: short(fields.source_label, 120) ?? url.hostname,
    credit: short(fields.credit, MAX_SOURCE_TEXT.credit) ?? "",
    licence: short(fields.licence, MAX_SOURCE_TEXT.licence) ?? "",
    source_ref: ref,
  };
}

/**
 * The new item for a research save (edits.addItem's input), a picture when its file was
 * saved, else a link. Source "research"; no note, no description, no tags of the student's.
 */
export function researchItemInput(
  fields: ResearchItemFields,
  picture: { id: UUID; storage_path: string; width?: number; height?: number } | { id?: UUID; storage_path?: null },
): NewItemInput {
  const clean = cleanResearchFields(fields);
  const image = typeof picture.storage_path === "string";
  return {
    id: picture.id,
    kind: image ? "image" : "link",
    title: clean.title,
    note: null,
    alt_text: null,
    storage_path: image ? picture.storage_path : null,
    url: clean.url,
    source: "research",
    source_label: clean.source_label,
    credit: clean.credit || null,
    licence: clean.licence || null,
    source_ref: clean.source_ref,
    tags: [],
    width: "width" in picture ? picture.width : undefined,
    height: "height" in picture ? picture.height : undefined,
    canvas: null,
  };
}

/** The student's item already saved from this resource (its source_ref), for "In your Swatchbook". */
export function savedResearchItem(t: Tables, owner: Profile, sourceRef: string): Item | null {
  return t.items.find((item) => item.owner_id === owner.id && item.source === "research" && item.source_ref === sourceRef) ?? null;
}
