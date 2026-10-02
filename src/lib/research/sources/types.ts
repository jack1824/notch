import type { SourceKind } from "../../ai/sources/record";
import type { CraftSourceRow } from "../../types";
import type { HttpDeps } from "../http";
import type { ResearchPlan, ResourceDraft, Scope, SourceId } from "../types";

// The contract every research source adapter keeps (the research judge report §9,
// src/lib/research/sources/<id>.ts): an id and label, the keys it needs (a keyed source is
// skipped silently while its key is missing), which plans and scopes call for it, and a search
// that maps the plan to the source's own parameters and its records to cards. Cards are built
// only from the record's fields; an adapter never invents a maker, date, licence or link.

export type Env = Readonly<Record<string, string | undefined>>;

export interface AdapterContext {
  http: HttpDeps;
  env: Env;
  /** Ends the search (the source's 6 s, the run's 8 s, or the student's Stop). */
  signal: AbortSignal;
  now: number;
  plan: ResearchPlan;
  scope: Scope;
  question: string;
  /** The curated reading list as the store holds it (live and link-only rows). */
  craftSources: readonly CraftSourceRow[];
  /** The most cards this source should return. */
  limit: number;
}

/** Text a card's record carries that the writer may quote: a CC0 description, an encyclopedia extract, a CC abstract. */
export interface FoundPassage {
  text: string;
  kind: SourceKind;
  /** The text's own licence ("CC0", "CC BY-SA 4.0"). */
  licence: string;
  page: string | null;
  /** The curated row's id when the text is a checked craft_sources passage. */
  craftSourceId?: string;
}

export interface Found {
  draft: ResourceDraft;
  passage?: FoundPassage;
  /** The source's own search is precise (the V&A's): the record matched the query even where its card does not show the word. */
  trusted?: boolean;
}

export interface SourceAdapter {
  id: SourceId;
  /** As the progress lines and "did not answer" say it: "V&A", "The Met". */
  label: string;
  /** Env variables that must all be set, or the source is off (and not shown). */
  keys?: readonly string[];
  /** Whether this plan and scope call for it. */
  wants(plan: ResearchPlan, scope: Scope): boolean;
  search(ctx: AdapterContext): Promise<Found[]>;
}

/** A card's dates: when it was fetched, and how long it may be kept. */
export function stamp(now: number, days: number): { retrievedAt: string; cacheUntil: string } {
  return { retrievedAt: new Date(now).toISOString(), cacheUntil: new Date(now + days * 86_400_000).toISOString() };
}

/** The words a source is searched with: the plan's query for it, else its must-terms. */
export function queryFor(plan: ResearchPlan, field: keyof ResearchPlan["queries"]): string {
  const own = plan.queries[field];
  if (own && own.trim()) return own.trim();
  return plan.mustTerms.slice(0, 2).join(" ") || plan.topic;
}

/** Whether the source's keys are all set. */
export function hasKeys(adapter: SourceAdapter, env: Env): boolean {
  return (adapter.keys ?? []).every((name) => Boolean(env[name]?.trim()));
}
