import "server-only";

import { researchPartner } from "../ai/capabilities/research-partner";
import { runCapability, type AiActionLog, type RunDeps } from "../ai/run";
import type { StudentContext } from "../ai/types";
import { visibleText } from "../ai/sources/visible-text";
import { htmlText, MAX_HTML_BYTES, nodeTransport, safeGet, systemResolve, type Transport } from "../link-preview";
import { readTables, writeTables } from "../store/db";
import { editContext } from "../store/edits";
import { checkAiQuota, findCachedAiAction, logAiAction } from "../store/edits-ai";
import { saveResearchRun } from "../store/edits-research";
import type { Tables } from "../store/tables";
import type { Item, Profile, ResearchRun } from "../types";
import { studioDay, type ResearchCache } from "./cache";
import { fileBudget, fileCache } from "./cache-file";
import { DEFAULT_CONTACT, userAgent, type HttpDeps } from "./http";
import { allowanceLeft, answerSkip, skipNotice } from "./limits";
import type { PipelineDeps, RunContext, RunPatch, WriteOutcome } from "./pipeline";
import { researchPlanner, type PlanOutput } from "./plan";
import type { PageReader } from "./read";
import type { Scope } from "./types";

// The research agent's server glue (the research judge report §3–5): the run's context from the
// store, the sources' HTTP with the file cache and budgets, the SSRF-safe page reader, and the
// two model calls through runCapability with the ai_actions log, cache and quota. The route
// (src/app/api/ai/research/route.ts) checks the request and streams; this file does the rest.
//
// What the models see: the planner gets the question, the discipline, the stage's label, the
// project's title and the tags of the project's references, never notes; the writer gets the
// project, the project's own references (never the whole Swatchbook), the cards as short lines
// and the passages. "From your Swatchbook" is matched in code and never leaves Notch.

const env = process.env;

/** Notch's contact for the sources: AI_SOURCES_CONTACT when it is a web address, else the project's (never an email). */
export function sourcesContact(value: string | undefined = env.AI_SOURCES_CONTACT): string {
  const text = value?.trim();
  return text && /^https:\/\/[^\s@]+$/.test(text) ? text : DEFAULT_CONTACT;
}

const searchCache: ResearchCache = fileCache();
const budget = fileBudget();

export function sourceHttp(): HttpDeps {
  return {
    fetch: (input, init) => fetch(input, init),
    now: Date.now,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    cache: searchCache,
    budget,
    contact: sourcesContact(),
  };
}

/** The link-preview transport with the research User-Agent (Wikimedia and Open Library want a contact). */
const researchTransport: Transport = (url, options) =>
  nodeTransport(url, { ...options, headers: { ...options.headers, "user-agent": userAgent(sourcesContact()) } });

const PAGE_CACHE_DAYS = 7;

/**
 * A page's visible text, through safeGet (http(s) on 80 and 443 only, private addresses refused,
 * redirects checked, a 2 MB cap), cached 7 days by address for every student (public pages).
 */
export const readPage: PageReader = async (url, signal) => {
  const key = `page:v1:${url}`;
  const hit = await searchCache.get(key);
  if (typeof hit === "string") return hit;
  const response = await safeGet(new URL(url), {
    accept: "text/html,application/xhtml+xml;q=0.9,text/plain;q=0.5",
    maxBytes: MAX_HTML_BYTES,
    truncate: true,
    signal,
    resolve: systemResolve,
    transport: researchTransport,
  });
  if (response.status !== 200) return null;
  const type = String(response.headers["content-type"] ?? "");
  if (!/text\/html|application\/xhtml|text\/plain/i.test(type)) return null;
  const html = htmlText(response.body, type);
  const text = /text\/plain/i.test(type) ? html : visibleText(html);
  const clean = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 60_000);
  if (clean.length >= 80) await searchCache.set(key, clean, PAGE_CACHE_DAYS);
  return clean.length >= 80 ? clean : null;
};

// ---------------------------------------------------------------------------------------
// The run's context
// ---------------------------------------------------------------------------------------

export class ResearchRequestError extends Error {}

function itemForModel(item: Item): StudentContext["items"][number] {
  return {
    id: item.id,
    title: item.title,
    note: item.note,
    tags: item.tags,
    palette: item.palette.map((color) => color.name),
    source: item.source_label ?? item.source,
  };
}

/** What a run needs from the store, checked: the student's own project and stage, or none. */
export function runContextFor(
  t: Tables,
  owner: Profile,
  input: { runId: string; question: string; scope: Scope; projectId: string | null; stage: string | null },
  now: number,
): RunContext {
  const project = input.projectId ? t.projects.find((candidate) => candidate.id === input.projectId && candidate.owner_id === owner.id) : null;
  if (input.projectId && !project) throw new ResearchRequestError("That project is not in your Studio.");
  const stageRow = project && input.stage ? t.project_stages.find((row) => row.project_id === project.id && row.stage === input.stage) : null;
  if (input.stage && !stageRow) throw new ResearchRequestError("That stage is not in this project.");
  const linked = project ? new Set(t.project_items.filter((link) => link.project_id === project.id).map((link) => link.item_id)) : new Set<string>();
  const own = t.items.filter((item) => item.owner_id === owner.id);
  const projectItems = own.filter((item) => linked.has(item.id));
  return {
    runId: input.runId,
    ownerId: owner.id,
    question: input.question,
    scope: input.scope,
    stage: stageRow?.stage ?? null,
    stageLabel: stageRow?.label ?? null,
    discipline: project?.discipline ?? owner.discipline,
    today: studioDay(now),
    project: project
      ? { id: project.id, title: project.title, description: project.description, stage: stageRow?.stage ?? null, juryDate: project.due_date }
      : null,
    tags: [...new Set(projectItems.flatMap((item) => item.tags))].slice(0, 12),
    writerItems: projectItems.map(itemForModel),
    swatchbook: own,
    craftSources: t.craft_sources,
    places: t.research_places,
  };
}

// ---------------------------------------------------------------------------------------
// Runs in flight: one per student; Stop aborts it.
// ---------------------------------------------------------------------------------------

const inFlight = new Map<string, { runId: string; controller: AbortController }>();

/** Starts tracking a run, stopping the student's previous one (the route lets only its own tab replace it). */
export function trackRun(ownerId: string, runId: string, controller: AbortController): () => void {
  inFlight.get(ownerId)?.controller.abort();
  inFlight.set(ownerId, { runId, controller });
  return () => {
    if (inFlight.get(ownerId)?.runId === runId) inFlight.delete(ownerId);
  };
}

/**
 * The student's run in flight here, or null: one already stopping (its tab moved on, Stop) does
 * not count. A second question meanwhile is refused (BUSY), unless it comes from the tab that
 * started this run and replaces it (the route's `replaces`).
 */
export function runningRun(ownerId: string): string | null {
  const running = inFlight.get(ownerId);
  return running && !running.controller.signal.aborted ? running.runId : null;
}

/** Stops the student's run with this id, if it is running here. */
export function stopRun(ownerId: string, runId: string): boolean {
  const running = inFlight.get(ownerId);
  if (!running || running.runId !== runId) return false;
  running.controller.abort();
  return true;
}

// ---------------------------------------------------------------------------------------
// The pipeline's dependencies
// ---------------------------------------------------------------------------------------

function ownerIn(t: Tables, ownerId: string): Profile {
  const owner = t.profiles.find((profile) => profile.id === ownerId);
  if (!owner) throw new Error("The student is not in the store");
  return owner;
}

/** Writes one patch of the run row. */
export async function saveRun(ownerId: string, runId: string, patch: RunPatch | Parameters<typeof saveResearchRun>[2]): Promise<ResearchRun> {
  return writeTables((t) => saveResearchRun(t, ownerIn(t, ownerId), { id: runId, ...(patch as object) }, editContext()));
}

/**
 * runCapability's dependencies for one student: the ai_actions log, cache and quota. A cache hit
 * reports the row it came from, so the run points at the row that holds its answer.
 */
function aiDeps(ownerId: string, signal: AbortSignal, onLogged: (row: { id: string; counted: boolean }) => void, onCached: (rowId: string) => void = () => {}): RunDeps {
  return {
    env,
    fetch: (input, init) => fetch(input, init),
    now: Date.now,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    cache: {
      async get(lookup) {
        const row = findCachedAiAction(await readTables(), lookup);
        if (row) onCached(row.id);
        return row?.output ?? null;
      },
    },
    quota: {
      async check(request) {
        return checkAiQuota(await readTables(), request);
      },
    },
    async log(row: AiActionLog) {
      const saved = await writeTables((t) => logAiAction(t, ownerIn(t, ownerId), row, editContext()));
      onLogged({ id: saved.id, counted: saved.counted });
    },
    signal,
  };
}

/** The planner's dependencies: its own 7-day cache (per student), no log; it runs only while the allowance lasts (pipelineDeps.plan). */
function planDeps(signal: AbortSignal): RunDeps {
  return {
    env,
    fetch: (input, init) => fetch(input, init),
    now: Date.now,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    cache: {
      async get(lookup) {
        return (await searchCache.get(`plan:${lookup.inputHash}`)) ?? null;
      },
      async set(entry) {
        await searchCache.set(`plan:${entry.inputHash}`, entry.output, 7);
      },
    },
    quota: { check: async () => ({ ok: true }) },
    log: async () => undefined,
    signal,
  };
}

export function pipelineDeps(ownerId: string, runId: string, hooks: { onAnswerStart?: () => void } = {}): PipelineDeps {
  return {
    env,
    http: sourceHttp(),
    now: Date.now,
    readPage,
    async plan(input, signal) {
      // With the month's actions used up nothing goes to a model, the planner included: the
      // run plans from the question's own words, as it does with no keys.
      if (allowanceLeft(await readTables(), ownerId, Date.now(), env) <= 0) return null;
      const ctx: StudentContext = { studentId: ownerId, discipline: input.discipline, today: studioDay(Date.now()), project: null, items: [], passages: [] };
      const result = await runCapability(researchPlanner, input, ctx, planDeps(signal), { slot: "fast", counts: false });
      return result.ok ? (result.value as PlanOutput) : null;
    },
    async write(input, ctx, signal): Promise<WriteOutcome> {
      let logged: { id: string; counted: boolean } | null = null;
      let cachedFrom: string | null = null;
      const deps = aiDeps(ownerId, signal, (row) => (logged = row), (rowId) => (cachedFrom = rowId));
      const result = await runCapability(researchPartner, input, ctx, deps, { counts: true });
      if (!result.ok) {
        console.error(`research answer failed (${result.failure}): ${result.message}`);
        return { ok: false, busy: result.failure === "rate_limited" || result.failure === "unavailable" || result.failure === "too_many_requests", message: result.message };
      }
      const row = logged as { id: string; counted: boolean } | null;
      if (result.cached) return { ok: true, output: result.value, summary: result.summary, aiActionId: cachedFrom, counted: false, cached: true };
      return { ok: true, output: result.value, summary: result.summary, aiActionId: row?.id ?? null, counted: row?.counted ?? false, cached: false };
    },
    async answerGate() {
      return answerSkip(await readTables(), ownerId, Date.now(), env);
    },
    async notice(skip) {
      return skipNotice(skip, await readTables(), ownerId, Date.now(), env);
    },
    async allowanceLeft() {
      return allowanceLeft(await readTables(), ownerId, Date.now(), env);
    },
    async save(patch) {
      await saveRun(ownerId, runId, patch);
    },
    async logSearch(summary) {
      const now = new Date().toISOString();
      await writeTables((t) => {
        const run = t.research_runs.find((candidate) => candidate.id === runId);
        logAiAction(
          t,
          ownerIn(t, ownerId),
          {
            owner_id: ownerId,
            project_id: run?.project_id ?? null,
            capability: "research_partner",
            stage: run?.stage ?? null,
            summary,
            input_hash: "",
            output: null,
            tokens_in: 0,
            tokens_in_raw: null,
            tokens_out: 0,
            tokens_reasoning: 0,
            provider: null,
            model: null,
            status: "ok",
            counted: false,
            prompt_version: researchPlanner.promptVersion,
            latency_ms: 0,
            created_at: now,
          },
          editContext(),
        );
      });
    },
    onAnswerStart: hooks.onAnswerStart,
  };
}
