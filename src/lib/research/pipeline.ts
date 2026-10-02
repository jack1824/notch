import type { ResearchPartnerInput, ResearchPartnerOutput } from "../ai/capabilities/research-partner";
import { toContextPassages, type SourcedPassage } from "../ai/sources/passages";
import { normalizeText } from "../ai/sources/quotes";
import type { StudentContext } from "../ai/types";
import { craftSourceConflicts } from "../store/edits-research";
import type { CraftSourceRow, Item, ResearchPlace } from "../types";
import { planTerms } from "./aliases";
import { toAnswer, writerInput, type PassageConflict } from "./answer";
import { SourceError, type HttpDeps } from "./http";
import { matchPlaces } from "./places";
import { codePlan, fromModel, type PlanInput, type PlanOutput } from "./plan";
import { rank } from "./rank";
import { pagesToCheck, readPages, type PageReader } from "./read";
import { isShopPage, relevant, siteKey } from "./relevance";
import { queryTerms, selectPassages, type ChosenPassage, type PassageCandidate } from "./select-passages";
import { sourcesFor, type Env, type Found, type SourceAdapter } from "./sources";
import { curatedRowsFor } from "./sources/curated";
import { webSource } from "./sources/web";
import type {
  AnswerSkip,
  PlaceCard,
  ResearchAnswer,
  ResearchEvent,
  ResearchPlan,
  Resource,
  ResourceDraft,
  RunStatus,
  Scope,
  SourceReport,
  StoredOutcome,
  YourItemCard,
} from "./types";
import { matchYourItems } from "./yours";

// The research agent (the research judge report §3): a fixed pipeline, not a tool-calling loop.
//
//   0 guard     the route: Origin, student, zod input, one run in flight, limits
//   1 plan      the fast model (strict JSON, not counted, not logged), else codePlan; 8 s
//   2 search    the sources the plan and scope call for, in parallel: 6 s each, 8 s in all;
//               partial results are fine. Web search runs when the plan has web words, or as a
//               second round when fewer than 6 cards survived.
//   3 rank      must-term, shop and noise filters; ranking and diversity; ids R1..R24
//   4 read      up to 6 pages (web results, V&A records), 4 at a time, 10 s in all; the other
//               web pages (up to 8) are read only to drop shops
//   5 passages  curated first, then the best chunks: at most 10 of 900 characters
//   6 answer    runCapability(research_partner, research mode) unless the allowance, the day's
//               answers or the kill switch say resources only
//   7 finish    the checked answer as cards; places; the run row; the done event
//
// The run row is written three times (at the start by the route, after the resources, when
// done), and once more when a web page read in stage 4 turns out to sell (its site's cards go). Models and stores are injected (PipelineDeps), so tests run the whole pipeline with
// fakes. Cards are built from records only; the writer refers to them by id.

export const PLAN_MS = 8_000;
export const SOURCE_MS = 6_000;
export const SEARCH_MS = 8_000;
/** Fewer cards than this after the first round asks the web (when its key is set). */
const WEB_ROUND_BELOW = 6;

export interface RunContext {
  runId: string;
  ownerId: string;
  question: string;
  scope: Scope;
  /** The stage key the drawer was opened from, and its label. */
  stage: string | null;
  stageLabel: string | null;
  discipline: string;
  /** Asia/Kolkata calendar date. */
  today: string;
  project: StudentContext["project"];
  /** Tags of the references linked to the project: the planner sees these, never notes. */
  tags: string[];
  /** The references the writer may see (the project's own). */
  writerItems: StudentContext["items"];
  /** The whole Swatchbook, for "From your Swatchbook" (matched by code, never sent anywhere). */
  swatchbook: readonly Item[];
  craftSources: readonly CraftSourceRow[];
  places: readonly ResearchPlace[];
}

export type WriteOutcome =
  | { ok: true; output: ResearchPartnerOutput; summary: string; aiActionId: string | null; counted: boolean; cached?: boolean }
  | { ok: false; busy: boolean; message: string };

export interface RunPatch {
  plan?: ResearchPlan;
  resources?: Resource[];
  passages?: StoredPassage[];
  answer?: StoredOutcome;
  status?: RunStatus;
  sources_status?: SourceReport[];
  ai_action_id?: string | null;
  counted?: boolean;
}

export interface PipelineDeps {
  env: Env;
  http: HttpDeps;
  now: () => number;
  readPage: PageReader;
  /** The fast model's plan, or null when it is off, busy, slow or wrong. */
  plan(input: PlanInput, signal: AbortSignal): Promise<PlanOutput | null>;
  /** The writer: runCapability(research_partner) with the ai_actions log, cache and quota. */
  write(input: ResearchPartnerInput, ctx: StudentContext, signal: AbortSignal): Promise<WriteOutcome>;
  /** Why the answer is skipped (allowance, the day's answers, the kill switch), or null. */
  answerGate(): Promise<AnswerSkip | null>;
  notice(skip: AnswerSkip): Promise<string>;
  allowanceLeft(): Promise<number | null>;
  /** Writes the run row (it exists already: the route creates it). */
  save(patch: RunPatch): Promise<void>;
  /** A run with no written answer that the planner model helped: one not-counted AI log row. */
  logSearch(summary: string): Promise<void>;
  /** The answer call is about to start: from here a disconnect no longer stops the run. */
  onAnswerStart?(): void;
}

/** A passage as the run row keeps it, with the card it came from and its conflict group. */
export type StoredPassage = SourcedPassage & { ref: string; group: string | null; note: string | null };

type Emit = (event: ResearchEvent) => void;

class Stopped extends Error {}

function stopIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw new Stopped("stopped");
}

/** One source, with its time limit and its status for the progress line. */
async function searchOne(
  adapter: SourceAdapter,
  base: Omit<Parameters<SourceAdapter["search"]>[0], "signal" | "limit">,
  signal: AbortSignal,
  plan: ResearchPlan,
): Promise<{ adapter: SourceAdapter; found: Found[]; report: SourceReport }> {
  const clock = Date.now();
  let status: SourceReport["status"] = "ok";
  let found: Found[] = [];
  try {
    found = await adapter.search({ ...base, signal: AbortSignal.any([signal, AbortSignal.timeout(SOURCE_MS)]), limit: 12 });
  } catch (error) {
    status = error instanceof SourceError ? (error.kind === "budget" ? "skipped_budget" : error.kind === "timeout" ? "timeout" : "error") : signal.aborted ? "timeout" : "error";
  }
  const kept = relevant(
    found.map((entry) => entry.draft),
    plan,
    { trusted: new Set(found.filter((entry) => entry.trusted).map((entry) => entry.draft.ref)), question: base.question },
  );
  const keep = new Set(kept.map((draft) => draft.ref));
  const filtered = found.filter((entry) => keep.has(entry.draft.ref));
  if (status === "ok" && filtered.length === 0) status = "empty";
  return { adapter, found: filtered, report: { source: adapter.id, label: adapter.label, status, count: filtered.length, ms: Date.now() - clock } };
}

/** The sites of the web pages read that turned out to sell. */
export function shopSites(resources: readonly Resource[], texts: ReadonlyMap<string, string>): Set<string> {
  const sites = new Set<string>();
  for (const resource of resources) {
    const text = texts.get(resource.ref);
    const site = siteKey(resource.pageUrl);
    if (resource.source === "web" && text && site && isShopPage(text)) sites.add(site);
  }
  return sites;
}

/** The passages' S ids mapped back to the cards they came from. */
function passageRefsOf(chosen: readonly ChosenPassage[], sent: readonly SourcedPassage[]): Map<string, string> {
  const refs = new Map<string, string>();
  for (const passage of sent) {
    const match = chosen.find((candidate) => candidate.url === passage.url && normalizeText(candidate.passage) === normalizeText(passage.text));
    if (match) refs.set(passage.id, match.ref);
  }
  return refs;
}

/** The conflict groups among the curated passages sent ("Sources differ"). */
function conflictsOf(chosen: readonly ChosenPassage[], sent: readonly SourcedPassage[], craftSources: readonly CraftSourceRow[]): PassageConflict[] {
  const groups = craftSourceConflicts(craftSources);
  const out: PassageConflict[] = [];
  for (const group of groups) {
    const ids = sent
      .filter((passage) => {
        const match = chosen.find((candidate) => candidate.url === passage.url && normalizeText(candidate.passage) === normalizeText(passage.text));
        return match && "id" in match && group.rows.some((row) => row.id === (match as { id: string }).id);
      })
      .map((passage) => passage.id);
    if (ids.length > 0) out.push({ group: group.group, passageIds: ids, note: group.notes.join(" ") || null });
  }
  return out;
}

function storedPassages(sent: readonly SourcedPassage[], refs: ReadonlyMap<string, string>, conflicts: readonly PassageConflict[]): StoredPassage[] {
  return sent.map((passage) => {
    const conflict = conflicts.find((group) => group.passageIds.includes(passage.id));
    return { ...passage, ref: refs.get(passage.id) ?? "", group: conflict?.group ?? null, note: conflict?.note ?? null };
  });
}

/** "Found 18 resources on ajrakh". */
export function foundSummary(resources: readonly Resource[], plan: ResearchPlan | null): string {
  const count = resources.filter((resource) => resource.kind !== "search_link").length;
  const about = plan?.topic ? ` on ${plan.topic}` : "";
  return `Found ${count} ${count === 1 ? "resource" : "resources"}${about}`;
}

interface AnswerArgs {
  ctx: RunContext;
  plan: ResearchPlan;
  resources: Resource[];
  passages: StoredPassage[];
  places: PlaceCard[];
  yours: YourItemCard[];
  reports: SourceReport[];
}

/** Stages 6 and 7: the written answer (or the reason there is none), the run row, the done event. */
async function answerAndFinish(args: AnswerArgs, deps: PipelineDeps, emit: Emit, signal: AbortSignal): Promise<RunStatus> {
  const { ctx, plan, resources, passages, places, yours, reports } = args;
  const real = resources.filter((resource) => resource.kind !== "search_link");
  const failedSources = reports.filter((report) => report.status === "timeout" || report.status === "error");
  let written: ResearchAnswer | null = null;
  let skipped: AnswerSkip | null = null;
  let summary = foundSummary(resources, plan);
  let counted = false;
  let aiActionId: string | null = null;
  let wrote = false;

  if (real.length === 0 && passages.length === 0) {
    skipped = "no_passages_or_resources";
  } else {
    skipped = await deps.answerGate();
  }
  if (!skipped) {
    stopIfAborted(signal);
    emit({ type: "writing", passages: passages.length });
    deps.onAnswerStart?.();
    const conflicts: PassageConflict[] = [];
    for (const passage of passages) {
      if (!passage.group) continue;
      const known = conflicts.find((group) => group.group === passage.group);
      if (known) known.passageIds.push(passage.id);
      else conflicts.push({ group: passage.group, passageIds: [passage.id], note: passage.note });
    }
    const studentCtx: StudentContext = {
      studentId: ctx.ownerId,
      discipline: ctx.discipline,
      today: ctx.today,
      project: ctx.project,
      items: ctx.writerItems,
      passages,
    };
    wrote = true;
    const result = await deps.write(writerInput({ question: ctx.question, plan, resources, places, conflicts }), studentCtx, signal);
    // A Stop during the answer call ends the run uncounted; an answer that finished is kept.
    if (!result.ok) stopIfAborted(signal);
    if (result.ok) {
      const refs = new Map(passages.map((passage) => [passage.id, passage.ref]));
      written = toAnswer(result.output, passages, refs, resources, conflicts, result.aiActionId, result.cached ?? false);
      summary = result.summary;
      counted = result.counted;
      aiActionId = result.aiActionId;
      emit({ type: "answer", answer: written });
    } else {
      skipped = result.busy ? "busy" : "failed";
    }
  }

  const status: RunStatus =
    skipped === "no_passages_or_resources"
      ? "no_results"
      : written
        ? failedSources.length > 0
          ? "partial"
          : "complete"
        : skipped === "busy" || skipped === "failed"
          ? "partial"
          : "resources_only";
  const notice = skipped && skipped !== "no_passages_or_resources" ? await deps.notice(skipped) : null;
  const outcome: StoredOutcome = { written, places, yours, skipped, notice, summary };
  if (!wrote && plan.by === "model" && status !== "no_results") await deps.logSearch(summary);
  await deps.save({ answer: outcome, status, ai_action_id: aiActionId, counted, passages });
  emit({ type: "done", status: status as Exclude<RunStatus, "running">, counted, summary, allowanceLeft: await deps.allowanceLeft(), skipped, notice });
  return status;
}

/** Saves and announces a stopped run: nothing counted. */
async function stop(deps: PipelineDeps, emit: Emit, summary: string): Promise<RunStatus> {
  await deps.save({ status: "stopped", counted: false }).catch(() => undefined);
  emit({ type: "done", status: "stopped", counted: false, summary, allowanceLeft: await deps.allowanceLeft().catch(() => null), skipped: null, notice: null });
  return "stopped";
}

/** A whole run, from the question to the done event. Returns how it ended. */
export async function runResearch(ctx: RunContext, deps: PipelineDeps, emit: Emit, signal: AbortSignal): Promise<RunStatus> {
  emit({ type: "run", runId: ctx.runId, question: ctx.question, scope: ctx.scope, projectId: ctx.project?.id ?? null, stage: ctx.stage, stageLabel: ctx.stageLabel });
  let plan: ResearchPlan | null = null;
  let resources: Resource[] = [];
  try {
    // 1. Plan.
    let output: PlanOutput | null = null;
    try {
      output = await deps.plan(
        {
          question: ctx.question,
          scope: ctx.scope,
          discipline: ctx.discipline,
          stage: ctx.stageLabel,
          project_title: ctx.project?.title ?? null,
          tags: ctx.tags.slice(0, 12),
        },
        AbortSignal.any([signal, AbortSignal.timeout(PLAN_MS)]),
      );
    } catch {
      output = null;
    }
    stopIfAborted(signal);
    plan = output ? fromModel(output, ctx.question) : codePlan(ctx.question, ctx.scope);
    const adapters = sourcesFor(plan, ctx.scope, deps.env);
    emit({
      type: "plan",
      restated: plan.restated,
      terms: planTerms(plan.mustTerms, plan.expandTerms),
      clarify: plan.clarify,
      sources: adapters.filter((adapter) => adapter.id !== "links").map((adapter) => ({ id: adapter.id, label: adapter.label })),
      by: plan.by,
    });

    // 2. Search, in parallel.
    const base = { http: deps.http, env: deps.env, now: deps.now(), plan, scope: ctx.scope, question: ctx.question, craftSources: ctx.craftSources };
    const searchSignal = AbortSignal.any([signal, AbortSignal.timeout(SEARCH_MS)]);
    const found = new Map<string, Found>();
    const reports: SourceReport[] = [];
    const record = (result: Awaited<ReturnType<typeof searchOne>>) => {
      if (result.adapter.id !== "links") {
        reports.push(result.report);
        emit({ type: "source", report: result.report });
      }
      const fresh = result.found.filter((entry) => !found.has(entry.draft.ref));
      for (const entry of fresh) found.set(entry.draft.ref, entry);
      if (fresh.length > 0) emit({ type: "resources", op: "add", resources: fresh.map((entry) => entry.draft) });
    };
    await Promise.all(adapters.map((adapter) => searchOne(adapter, base, searchSignal, plan!).then(record)));
    stopIfAborted(signal);
    const cards = () => [...found.values()].filter((entry) => entry.draft.kind !== "search_link").length;
    const webAllowed = (ctx.scope === "all" || ctx.scope === "read") && !adapters.includes(webSource) && Boolean(deps.env.TAVILY_API_KEY?.trim());
    if (webAllowed && cards() < WEB_ROUND_BELOW) {
      const webPlan: ResearchPlan = { ...plan, queries: { ...plan.queries, web: plan.queries.web ?? [...plan.mustTerms.slice(0, 2), plan.intent.includes("craft") ? "craft documentation" : "history techniques"].join(" ") } };
      record(await searchOne(webSource, { ...base, plan: webPlan }, AbortSignal.any([signal, AbortSignal.timeout(SOURCE_MS)]), plan));
      stopIfAborted(signal);
    }

    // 3. Rank.
    const drafts: ResourceDraft[] = [...found.values()].map((entry) => entry.draft);
    resources = rank(drafts, plan, { scope: ctx.scope, stage: ctx.stage });
    emit({ type: "resources", op: "order", resources });
    const yours = matchYourItems(ctx.swatchbook, plan);
    if (yours.length > 0) emit({ type: "yours", items: yours });
    await deps.save({ plan, resources, sources_status: reports });
    stopIfAborted(signal);

    // 4. Read. A web page whose text sells (a cart, prices, shop menus) is dropped with every
    // card from its site, before any of it becomes a passage; the others keep their ids.
    const [texts, checked] = await Promise.all([
      readPages(resources, deps.readPage, signal, (progress) => emit({ type: "reading", ...progress })),
      readPages(resources, deps.readPage, signal, undefined, pagesToCheck),
    ]);
    stopIfAborted(signal);
    const shops = shopSites(resources, new Map([...checked, ...texts]));
    if (shops.size > 0) {
      const sold = resources.filter((resource) => resource.source === "web" && shops.has(siteKey(resource.pageUrl) ?? ""));
      for (const resource of sold) texts.delete(resource.ref);
      resources = resources.filter((resource) => !sold.includes(resource));
      emit({ type: "resources", op: "order", resources });
      await deps.save({ resources });
    }

    // 5. Passages.
    const candidates: PassageCandidate[] = [];
    for (const resource of resources) {
      const entry = found.get(resource.ref);
      const checkedOn = resource.retrievedAt.slice(0, 10);
      if (entry?.passage) {
        candidates.push({
          ref: resource.ref,
          title: resource.title,
          url: resource.pageUrl,
          publisher: resource.sourceName,
          kind: entry.passage.kind,
          licence: entry.passage.licence,
          page: entry.passage.page,
          checkedOn: resource.extra?.type === "craft" ? resource.extra.checkedOn : checkedOn,
          text: entry.passage.text,
          curated: resource.source === "curated",
          craftSourceId: entry.passage.craftSourceId,
          craft: resource.extra?.type === "craft" ? resource.extra.craft : undefined,
        });
      }
      const page = texts.get(resource.ref);
      if (page) {
        candidates.push({
          ref: resource.ref,
          title: resource.title,
          url: resource.pageUrl,
          publisher: resource.sourceName,
          kind: resource.source === "vam" ? "museum_record" : "web_page",
          licence: resource.source === "vam" ? "© Victoria and Albert Museum, London" : "Web page, check the site's terms",
          page: null,
          checkedOn,
          text: page,
          curated: false,
        });
      }
    }
    const chosen = selectPassages(candidates, queryTerms(ctx.question, plan.mustTerms, plan.expandTerms));
    const sent = toContextPassages(chosen);
    const refs = passageRefsOf(chosen, sent);
    const conflicts = conflictsOf(chosen, sent, ctx.craftSources);
    const passages = storedPassages(sent, refs, conflicts);

    // Go and see.
    const matchedCrafts = curatedRowsFor(ctx.craftSources, [ctx.question, ...plan.mustTerms].join(" \n "));
    const places = ctx.scope === "images" || ctx.scope === "watch" ? [] : matchPlaces(ctx.places, plan, ctx.question, matchedCrafts);
    if (places.length > 0) emit({ type: "places", places });

    // 6 and 7.
    return await answerAndFinish({ ctx, plan, resources, passages, places, yours, reports }, deps, emit, signal);
  } catch (error) {
    if (error instanceof Stopped || signal.aborted) return stop(deps, emit, foundSummary(resources, plan));
    console.error("research run failed", error);
    await deps.save({ status: "failed", counted: false }).catch(() => undefined);
    emit({ type: "error", message: "That did not work. Try again." });
    emit({ type: "done", status: "failed", counted: false, summary: foundSummary(resources, plan), allowanceLeft: null, skipped: null, notice: null });
    return "failed";
  }
}

/**
 * "Get the answer": the written answer for a run that finished with resources only, from its
 * stored plan, cards and passages, with no new search.
 */
export async function answerStoredRun(
  ctx: RunContext,
  stored: { plan: ResearchPlan; resources: Resource[]; passages: StoredPassage[]; places: PlaceCard[]; yours: YourItemCard[]; reports: SourceReport[] },
  deps: PipelineDeps,
  emit: Emit,
  signal: AbortSignal,
): Promise<RunStatus> {
  emit({ type: "run", runId: ctx.runId, question: ctx.question, scope: ctx.scope, projectId: ctx.project?.id ?? null, stage: ctx.stage, stageLabel: ctx.stageLabel });
  try {
    return await answerAndFinish({ ctx, ...stored }, deps, emit, signal);
  } catch (error) {
    if (error instanceof Stopped || signal.aborted) return stop(deps, emit, foundSummary(stored.resources, stored.plan));
    console.error("research answer failed", error);
    emit({ type: "error", message: "That did not work. Try again." });
    emit({ type: "done", status: "failed", counted: false, summary: foundSummary(stored.resources, stored.plan), allowanceLeft: null, skipped: null, notice: null });
    return "failed";
  }
}
