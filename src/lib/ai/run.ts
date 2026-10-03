import "server-only";
import { createHash } from "node:crypto";
import { aiStatus, readAiConfig, routeFor, type AiLimits, type Env, type RoutePlan, type TextSlot } from "./config";
import { formatZodIssues, repairInstructions, stableStringify, validateOutput, type Validation } from "./json";
import { buildSystemPrompt, wrapData } from "./principles";
import { wireSchema } from "./schema";
import { PROVIDERS } from "./providers";
import { CallTimeoutError, classifyThrown, isRetryable, retryDelayMs } from "./retry";
import {
  AiError,
  type AiErrorKind,
  type AiRequest,
  type AiResponse,
  type CapabilityDef,
  type CapabilityId,
  type LoggedCapability,
  loggedCapability,
  type ModelRoute,
  type Part,
  type ProviderAdapter,
  type ProviderId,
  type StudentContext,
  type Usage,
} from "./types";

// =============================================================================================
// The AI studio assistant's core (docs/BRANCH_AI_PLAN.md §7, N3). Server only: providers are
// called over REST with fetch, with keys from env, never from the browser.
//
// Files in src/lib/ai/
//   types.ts        the contract: AiRequest, AiResponse, ProviderAdapter, CapabilityDef...
//   config.ts       env → limits, keys and the route (provider:model) of each capability
//   principles.ts   the six §7.1 principles verbatim, tutor voice, Indian context, injection
//                   guard; wrapData() puts untrusted text in a <student_data> block
//   schema.ts       zod → wire schema per dialect: Groq strict json_schema, Gemini's subset
//   json.ts         extract JSON, validate (zod + capability.check), the repair prompt
//   retry.ts        status/body → AiErrorKind, retry-after, backoff with jitter
//   providers/      openai-compat.ts (Groq; NVIDIA for dev evals), gemini.ts (Interactions
//                   API, store:false always), index.ts (registry and key variables)
//   capabilities/   one CapabilityDef per capability (built separately)
//   run.ts          runCapability(): the pipeline below
//
// Env (server only, never NEXT_PUBLIC_; model ids only ever in env, read config.ts):
//   AI_ENABLED=true
//   GROQ_API_KEY=...   GEMINI_API_KEY=...   (free keys for the prototype; paid tiers before real
//   students' unpublished work goes through)   NVIDIA_API_KEY= (development only)
//   AI_MODEL_TEXT=groq:<model id>          AI_MODEL_FAST=groq:<smaller model id>
//   AI_MODEL_VISION=gemini:<model id>      (empty turns reading pictures off)
//   AI_MODEL_VISION_STRONG=gemini:<model id>   AI_MODEL_FALLBACK_TEXT=<provider:model or empty>
//   AI_MODEL_<CAPABILITY>=, AI_FALLBACK_<CAPABILITY>=   (optional overrides)
//   AI_MONTHLY_FREE_ACTIONS=100  AI_RATE_PER_MINUTE=6  AI_CACHE_DAYS=7  AI_TIMEOUT_MS=45000
//   AI_MAX_IMAGES_PER_CALL=50
//
// runCapability(def, input, ctx, deps, options):
//   1. AI on? (AI_ENABLED, no fatal misconfiguration)          else failure "off"
//   2. def.input validates the input                           else failure "invalid_input"
//   3. def.build(input, ctx) gives the instructions and parts; pictures only if def.needs.vision,
//      at most min(def.needs.maxImages, AI_MAX_IMAGES_PER_CALL)
//   4. config.routeFor picks the primary and fallback routes (vision needs a provider that reads
//      pictures; nvidia is refused in production)            else failure "off"
//   5. system = principles + capability instructions (stable prefix); every text part is wrapped
//      in a <student_data> block, so nothing the student or the web wrote is ever an instruction
//   6. inputHash = sha256(capability, prompt version, model, owner, system, parts with image
//      digests, input); deps.cache.get → a hit returns at once: no call, no row, not counted
//      (options.fresh skips the lookup: a new answer asked for on purpose)
//   7. deps.quota.check (monthly allowance, per-minute rate)  else "allowance_used" / "too_many_requests"
//   8. call the primary; on rate_limited or unavailable retry once after a backoff (honouring
//      retry-after up to 5 s; a longer retry-after skips straight to the fallback), then the
//      fallback once. Never retried: refused, unauthorized, safety. A model that is gone (404,
//      retired, blocked for the key) skips the retry and goes to the fallback. Time: AI_TIMEOUT_MS
//      is the whole action's budget (routes have maxDuration=60), and a call that something is
//      planned after (the fallback, or the only route's retry) may use at most half of what is
//      left, so a hung primary still leaves the fallback half the budget. After such a timeout
//      the fallback is tried at once (no same-route retry, which would starve it); with no
//      fallback the route is retried. No call starts with under MIN_CALL_MS left, and no
//      backoff is slept when no call is left to make
//   9. parse and validate (zod + def.check); on failure ONE repair call to the route that
//      answered, with the issues and its previous answer as data blocks (json.ts). At most 3
//      provider calls per action; no time left for the repair is an invalid_output failure
//  10. def.finish (code fills dates, sources, order), def.summary (the one-line log text)
//  11. deps.cache.set, deps.log(ai_actions row): status ok, counted unless options.counts is
//      false (mock-jury feedback turns). Failures after a provider call are logged too, with
//      status failed and counted false; cache hits, failures, retries and repairs never count
//
// Routes (src/app/api/ai/<capability>/route.ts, later) check the Origin and the student, build
// the StudentContext from the store, and pass deps: { env: process.env, fetch, now: Date.now,
// sleep, cache, quota, log, signal: request.signal } backed by the ai_actions table.
// =============================================================================================

export type RunFailure = AiErrorKind | "invalid_input" | "allowance_used" | "too_many_requests";

/** What identifies a cached answer; notBefore is the oldest acceptable created_at (AI_CACHE_DAYS). */
export interface CacheLookup {
  inputHash: string;
  ownerId: string;
  /** As ai_actions records it: "chore" for a chore (the input hash still names the chore). */
  capability: LoggedCapability;
  notBefore: string;
}

export interface QuotaRequest {
  ownerId: string;
  capability: CapabilityId;
  /** Whether this action uses up one of the month's free actions. */
  counts: boolean;
  limits: Pick<AiLimits, "monthlyFreeActions" | "ratePerMinute">;
  now: Date;
}

export type QuotaDecision =
  | { ok: true }
  | { ok: false; failure: "allowance_used" | "too_many_requests"; message: string };

/** One ai_actions row (docs/DATA_MODEL.md plus the columns judge.md adds), snake_case like the table. */
export interface AiActionLog {
  owner_id: string;
  project_id: string | null;
  /** The capability, or "chore" for a chore such as palette suggestions (loggedCapability). */
  capability: LoggedCapability;
  stage: string | null;
  summary: string;
  input_hash: string;
  output: unknown;
  tokens_in: number;
  /**
   * Gemini's raw_prompt_token summed over the action's calls (system instruction and schema
   * included), next to tokens_in; null when no call reported it (Groq). Not a column yet: the
   * logger prints it (src/lib/ai-server), and logAiAction does not store it.
   */
  tokens_in_raw?: number | null;
  tokens_out: number;
  tokens_reasoning: number;
  provider: ProviderId | null;
  model: string | null;
  status: "ok" | "failed";
  counted: boolean;
  prompt_version: number;
  latency_ms: number;
  created_at: string;
  /** Why it failed (not a column yet; keep it in a log, or drop it when storing). */
  error: RunFailure | null;
}

export interface RunDeps {
  env: Env;
  fetch: typeof fetch;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  cache: {
    get(lookup: CacheLookup): Promise<unknown>;
    /** Optional: an ai_actions-backed cache needs nothing beyond the log row. */
    set?(entry: CacheLookup & { output: unknown }): Promise<void>;
  };
  quota: { check(request: QuotaRequest): Promise<QuotaDecision> };
  log(row: AiActionLog): Promise<void>;
  /** The student's request; aborting it stops the action. */
  signal?: AbortSignal;
  /** Jitter source for backoff (tests pass a fixed one). */
  random?: () => number;
  /** Test seam: adapters to use instead of the registry's. */
  providers?: Partial<Record<ProviderId, ProviderAdapter>>;
  /** Test seam: the signal that ends one call after `ms` (default AbortSignal.timeout). */
  timeoutSignal?: (ms: number) => AbortSignal;
}

export interface RunOptions {
  /** "fast" for short calls such as mock-jury feedback (AI_MODEL_FAST). */
  slot?: TextSlot;
  /** false when the action is part of one already counted (a mock-jury session's feedback). */
  counts?: boolean;
  /**
   * true when the student asked for a new answer on purpose ("Start a new session" of a practice
   * jury): the cache is not read, so the action runs and counts as usual. Its answer is logged
   * and becomes the one the next identical request gets.
   */
  fresh?: boolean;
}

interface RunMeta {
  inputHash: string | null;
  /** The route that gave the final answer, or the last one tried. */
  route: ModelRoute | null;
  /** Summed over every provider call of the action, including failed and repair calls. */
  usage: Usage;
  latencyMs: number;
  calls: number;
  cached: boolean;
  counted: boolean;
  repaired: boolean;
  fellBack: boolean;
  promptVersion: number;
}

/** `message` is for server logs (it can name env variables); show the student plain copy instead. */
export type RunResult<O> =
  | ({ ok: true; value: O; summary: string } & RunMeta)
  | ({ ok: false; failure: RunFailure; message: string } & RunMeta);

export const MAX_CALLS_PER_ACTION = 3;
/** A call is not started with less time than this left in the action's budget. */
export const MIN_CALL_MS = 3_000;
const DAY_MS = 86_400_000;

function zeroUsage(): Usage {
  return { input: 0, output: 0, reasoning: 0, cached: 0 };
}

function addUsage(total: Usage, more: Usage): void {
  total.input += more.input;
  total.output += more.output;
  total.reasoning += more.reasoning;
  total.cached += more.cached;
  // Gemini's raw prompt count (patch 05): summed only over the calls that reported one.
  if (more.rawInput !== undefined) total.rawInput = (total.rawInput ?? 0) + more.rawInput;
}

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

/** The cache key of an action: everything that decides what the model is asked. */
export function actionHash(args: {
  capability: CapabilityId;
  promptVersion: number;
  route: ModelRoute;
  ownerId: string;
  input: unknown;
  system: string;
  parts: Part[];
}): string {
  const parts = args.parts.map((p) =>
    p.kind === "text" ? { text: p.text } : { image: sha256(p.base64), mime: p.mime, detail: p.detail, itemId: p.itemId },
  );
  return sha256(
    stableStringify({
      v: 1,
      capability: args.capability,
      promptVersion: args.promptVersion,
      model: `${args.route.provider}:${args.route.model}`,
      owner: args.ownerId,
      input: args.input,
      system: args.system,
      parts,
    }),
  );
}

function label(id: CapabilityId): string {
  const words = id.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The time limit of one call: half of what is left when another call is planned after it. */
export function callLimitMs(remainingMs: number, keepTimeForNext: boolean): number {
  return Math.floor(keepTimeForNext ? Math.max(MIN_CALL_MS, remainingMs / 2) : remainingMs);
}

/**
 * Runs one capability end to end. Never throws for provider, config or quota problems: see
 * RunResult. Throws only for bugs in the capability itself (a SchemaError from an output schema
 * no provider can take, or an exception from its build, check, finish or summary).
 */
export async function runCapability<I, O>(
  def: CapabilityDef<I, O>,
  input: unknown,
  ctx: StudentContext,
  deps: RunDeps,
  options: RunOptions = {},
): Promise<RunResult<O>> {
  const started = deps.now();
  const random = deps.random ?? Math.random;
  const counts = options.counts ?? true;
  const usage = zeroUsage();
  const meta: Omit<RunMeta, "latencyMs"> = {
    inputHash: null,
    route: null,
    usage,
    calls: 0,
    cached: false,
    counted: false,
    repaired: false,
    fellBack: false,
    promptVersion: def.promptVersion,
  };
  const elapsed = () => Math.max(0, deps.now() - started);
  const failNow = (failure: RunFailure, message: string): RunResult<O> => ({
    ok: false,
    failure,
    message,
    ...meta,
    counted: false,
    latencyMs: elapsed(),
  });

  // 1. On at all?
  const config = readAiConfig(deps.env);
  const status = aiStatus(config);
  if (!status.on) return failNow("off", status.reason);

  // A schema no provider can take is a bug in the capability: fail loudly, before any call (and
  // never as a retryable provider error). Both dialects, since a fallback may cross providers.
  wireSchema(def.output, "strict");
  wireSchema(def.output, "gemini");

  // 2. Input.
  const parsed = def.input.safeParse(input);
  if (!parsed.success) return failNow("invalid_input", formatZodIssues(parsed.error).join("; "));
  const value = parsed.data;

  // 3. Build.
  const built = def.build(value, ctx);
  const imageCount = built.parts.filter((p) => p.kind === "image").length;
  if (imageCount > 0 && !def.needs.vision) {
    return failNow("invalid_input", `${def.id} does not read pictures, but ${imageCount} were sent.`);
  }
  const maxImages = Math.min(def.needs.maxImages, config.limits.maxImagesPerCall);
  if (imageCount > maxImages) {
    return failNow("invalid_input", `Too many pictures: ${imageCount}, at most ${maxImages}.`);
  }

  // 4. Route.
  const adapterFor = (id: ProviderId): ProviderAdapter => deps.providers?.[id] ?? PROVIDERS[id];
  let plan: RoutePlan;
  try {
    plan = routeFor(config, def.id, { images: imageCount > 0, slot: options.slot }, (id) => adapterFor(id).supportsImages);
  } catch (error) {
    if (error instanceof AiError) return failNow(error.kind, error.message);
    throw error;
  }

  // 5. Prompt: principles first, every text part as data.
  const system = buildSystemPrompt(built.instructions);
  const parts: Part[] = built.parts.map((p) => (p.kind === "text" ? { kind: "text", text: wrapData(p.text) } : p));

  // 6. Cache.
  const inputHash = actionHash({
    capability: def.id,
    promptVersion: def.promptVersion,
    route: plan.primary,
    ownerId: ctx.studentId,
    input: value,
    system,
    parts,
  });
  meta.inputHash = inputHash;
  const lookup: CacheLookup = {
    inputHash,
    ownerId: ctx.studentId,
    capability: loggedCapability(def.id),
    notBefore: new Date(started - config.limits.cacheDays * DAY_MS).toISOString(),
  };
  if (config.limits.cacheDays > 0 && !options.fresh) {
    const hit = await deps.cache.get(lookup);
    if (hit !== null && hit !== undefined) {
      const cachedValue = hit as O;
      return {
        ok: true,
        value: cachedValue,
        summary: def.summary(cachedValue, value),
        ...meta,
        cached: true,
        counted: false,
        latencyMs: elapsed(),
      };
    }
  }

  // 7. Quota.
  const decision = await deps.quota.check({
    ownerId: ctx.studentId,
    capability: def.id,
    counts,
    limits: { monthlyFreeActions: config.limits.monthlyFreeActions, ratePerMinute: config.limits.ratePerMinute },
    now: new Date(started),
  });
  if (!decision.ok) return failNow(decision.failure, decision.message);

  // 8. Calls.
  const deadline = started + config.limits.timeoutMs;
  const timeLeft = () => deadline - deps.now();
  const makeTimeout = deps.timeoutSignal ?? ((ms: number) => AbortSignal.timeout(ms));
  const call = async (route: ModelRoute, callParts: Part[], keepTimeForNext: boolean): Promise<AiResponse> => {
    const key = config.keys[route.provider];
    if (!key) throw new AiError("off", `No API key for ${route.provider}.`);
    const limitMs = callLimitMs(timeLeft(), keepTimeForNext);
    const timer = makeTimeout(Math.max(1, limitMs));
    meta.calls += 1;
    meta.route = route;
    const request: AiRequest = {
      route,
      system,
      parts: callParts,
      schemaName: def.id,
      schema: def.output,
      reasoning: def.reasoning,
      maxOutputTokens: def.maxOutputTokens,
      temperature: def.temperature,
      signal: deps.signal ? AbortSignal.any([deps.signal, timer]) : timer,
    };
    try {
      const response = await adapterFor(route.provider).call(request, key, deps.fetch);
      addUsage(usage, response.usage);
      return response;
    } catch (error) {
      const classified = classifyThrown(route.provider, error, key);
      const ownTimeout = (timer.aborted || classified instanceof CallTimeoutError) && !deps.signal?.aborted;
      throw ownTimeout ? new CallTimeoutError(route.provider, limitMs) : classified;
    }
  };

  const logFailure = async (failure: RunFailure, message: string): Promise<RunResult<O>> => {
    const result = failNow(failure, message);
    if (meta.calls > 0) await deps.log(row(def, ctx, result, null, `${label(def.id)} did not finish`, started, failure));
    return result;
  };

  const routes = plan.fallback ? [plan.primary, plan.fallback] : [plan.primary];
  let response: AiResponse | null = null;
  let lastError: AiError | null = null;
  let outOfTime = false;
  let repairFrom: { route: ModelRoute; issues: string[]; previous: string | null } | null = null;

  routes: for (const [index, route] of routes.entries()) {
    const hasNextRoute = index < routes.length - 1;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (meta.calls >= MAX_CALLS_PER_ACTION) break routes;
      if (timeLeft() < MIN_CALL_MS) {
        outOfTime = true;
        break routes;
      }
      try {
        // Something is planned after this call: the fallback, or the only route's retry.
        const keepTimeForNext = hasNextRoute || (attempt === 0 && routes.length === 1);
        response = await call(route, parts, keepTimeForNext);
        meta.fellBack = index > 0;
        break routes;
      } catch (error) {
        lastError = classifyThrown(route.provider, error);
        if (deps.signal?.aborted) break routes;
        if (lastError.kind === "invalid_output") {
          // The provider itself rejected the answer against the schema: use the repair call.
          repairFrom = { route, issues: [lastError.message], previous: null };
          break routes;
        }
        if (!isRetryable(lastError)) break routes;
        // The one retry on this route, unless it was the retry already, no call is left for it,
        // a timeout already took half the budget and the fallback is waiting, or the provider
        // asked to wait too long or the model is gone (retryDelayMs is null).
        if (attempt > 0 || meta.calls >= MAX_CALLS_PER_ACTION) break;
        if (lastError instanceof CallTimeoutError && hasNextRoute) break;
        const delay = retryDelayMs(lastError, random);
        if (delay === null || deps.now() + delay + MIN_CALL_MS > deadline) break;
        await deps.sleep(delay);
      }
    }
  }

  // 9. Validate, and repair once.
  let outcome: Validation<O> | null = null;
  if (response) {
    if (response.finish === "safety") return logFailure("safety", `${response.route.provider} blocked the answer for safety.`);
    outcome = validateOutput(def, response.text, value, ctx);
    if (!outcome.ok) {
      if (response.finish === "length") {
        return logFailure("truncated", `The answer was cut off at ${def.maxOutputTokens} output tokens.`);
      }
      repairFrom = { route: response.route, issues: outcome.issues, previous: response.text };
    }
  }
  if (repairFrom) {
    const issues = repairFrom.issues.join("; ");
    if (meta.calls >= MAX_CALLS_PER_ACTION) {
      return logFailure("invalid_output", `The answer did not match the schema: ${issues}`);
    }
    if (timeLeft() < MIN_CALL_MS) {
      return logFailure("invalid_output", `The answer did not match the schema, and no time was left to repair it: ${issues}`);
    }
    // The repair note is the one unwrapped text: fixed sentences, with the issues and the
    // previous answer in their own data blocks (json.ts).
    const repairParts: Part[] = [...parts, { kind: "text", text: repairInstructions(repairFrom.issues, repairFrom.previous) }];
    let repaired: AiResponse;
    try {
      repaired = await call(repairFrom.route, repairParts, false);
    } catch (error) {
      const e = classifyThrown(repairFrom.route.provider, error);
      return logFailure(e.kind, e.message);
    }
    meta.repaired = true;
    if (repaired.finish === "safety") return logFailure("safety", `${repaired.route.provider} blocked the answer for safety.`);
    outcome = validateOutput(def, repaired.text, value, ctx);
    if (!outcome.ok) {
      const kind = repaired.finish === "length" ? "truncated" : "invalid_output";
      return logFailure(kind, `The repaired answer still failed: ${outcome.issues.join("; ")}`);
    }
  }
  if (!outcome || !outcome.ok) {
    const error = lastError ?? new AiError("unavailable", outOfTime ? "The time budget ran out before any call." : "No provider answered.");
    const note = lastError && outOfTime ? " (no time was left for another call)" : "";
    return logFailure(error.kind, `${error.message}${note}`);
  }

  // 10. Finish, 11. store and log.
  const finished = def.finish(outcome.value, value, ctx);
  const summary = def.summary(finished, value);
  meta.counted = counts && (def.counts?.(finished, value) ?? true);
  const result: RunResult<O> = { ok: true, value: finished, summary, ...meta, latencyMs: elapsed() };
  if (config.limits.cacheDays > 0) await deps.cache.set?.({ ...lookup, output: finished });
  await deps.log(row(def, ctx, result, finished, summary, started, null));
  return result;
}

function row<I, O>(
  def: CapabilityDef<I, O>,
  ctx: StudentContext,
  result: RunResult<O>,
  output: O | null,
  summary: string,
  started: number,
  error: RunFailure | null,
): AiActionLog {
  return {
    owner_id: ctx.studentId,
    project_id: ctx.project?.id ?? null,
    capability: loggedCapability(def.id),
    stage: ctx.project?.stage ?? null,
    summary,
    input_hash: result.inputHash ?? "",
    output,
    tokens_in: result.usage.input,
    tokens_in_raw: result.usage.rawInput ?? null,
    tokens_out: result.usage.output,
    tokens_reasoning: result.usage.reasoning,
    provider: result.route?.provider ?? null,
    model: result.route?.model ?? null,
    status: result.ok ? "ok" : "failed",
    counted: result.ok ? result.counted : false,
    prompt_version: def.promptVersion,
    latency_ms: result.latencyMs,
    created_at: new Date(started).toISOString(),
    error,
  };
}
