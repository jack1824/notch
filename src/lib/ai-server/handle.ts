import "server-only";

import { revalidatePath } from "next/cache";
import type * as z from "zod";
import { aiStatus, readAiConfig, type Env } from "../ai/config";
import { runCapability, type RunOptions, type RunResult } from "../ai/run";
import type { CapabilityDef, CapabilityId, StudentContext } from "../ai/types";
import { currentStudentUsername } from "../data/persona";
import { studentOf } from "../data/studio";
import { readTables } from "../store/db";
import { EditError } from "../store/edits";
import type { Tables } from "../store/tables";
import type { Profile } from "../types";
import { allowanceUsedMessage, allowanceView } from "./allowance";
import { storeRunDeps } from "./deps";
import { endAction, failingFetch, fromNotchPage, readJson, simulatedEnv, simulatedQuota, simulationOf, startAction } from "./guard";
import { NeedsInput } from "./inputs";
import { AI_OFF, BAD_REQUEST, BUSY, FORBIDDEN, TOO_MANY, TRY_AGAIN, type AllowanceView, type AssistantReply, type ReplyFailure } from "./reply";

// The body every Assistant route shares (src/app/api/ai/<capability>/route.ts; docs/BRANCH_AI_PLAN.md
// §7.2 and §7.4). In order, before anything is spent:
//   1. the request comes from a Notch page (Origin, Sec-Fetch-Site), else 403;
//   2. its body is small JSON that the route's zod schema accepts, else 400;
//   3. the Assistant is on (AI_ENABLED and a usable configuration), else 503 "off";
//   4. the project, stage or practice session is the signed-in student's, else 404, and there
//      is enough of her own material to work from, else 422 with what to add;
//   5. she has no other action running (one at a time per student), else 409;
// then runCapability (src/lib/ai/run.ts) with the store's cache, quota and log (deps.ts): an
// identical request in the last AI_CACHE_DAYS answers from its row, the per-minute rate and
// the month's allowance are checked against ai_actions, and every action that reached a
// provider is logged. A result the log could not record is not shown: the AI log must hold
// everything the Assistant gave her.
//
// Answers are AssistantReply JSON (reply.ts) with the month's allowance after the action. The
// student sees plain copy; the pipeline's own reason (which can name env variables, never
// values) goes to the server log only. Routes set maxDuration = 60: AI_TIMEOUT_MS (45 s) is
// the action's whole budget.

/** What a route runs for one parsed request (made with prepared(), which keeps input and definition matched). */
export interface Prepared {
  def: CapabilityDef<unknown, unknown>;
  input: unknown;
  ctx: StudentContext;
  options?: RunOptions;
}

/** A run of `def` on `input`: typed here, so a route cannot pair a definition with another's input. */
export function prepared<I, O>(def: CapabilityDef<I, O>, input: I, ctx: StudentContext, options?: RunOptions): Prepared {
  // runCapability validates the input against def.input again before anything is sent.
  return { def: def as unknown as CapabilityDef<unknown, unknown>, input, ctx, options };
}

export interface AssistantRoute<B> {
  capability: CapabilityId;
  body: z.ZodType<B>;
  /**
   * Builds the run from the store for the signed-in student. Throws EditError when something
   * is not theirs (404) and NeedsInput when there is not enough of their own to work from (422).
   * May be async: a vision capability reads the student's pictures from her files here.
   */
  prepare(args: { t: Tables; owner: Profile; body: B; now: Date; env: Env }): Prepared | Promise<Prepared>;
}

const STATUS: Partial<Record<ReplyFailure, number>> = {
  forbidden: 403,
  bad_request: 400,
  invalid_input: 400,
  not_found: 404,
  needs_input: 422,
  busy: 409,
  off: 503,
  allowance_used: 429,
  too_many_requests: 429,
};

export function reply<O>(body: AssistantReply<O>): Response {
  const status = body.ok ? 200 : (STATUS[body.failure] ?? 502);
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function refuse(failure: ReplyFailure, message: string, allowance: AllowanceView | null = null): Response {
  return reply({ ok: false, failure, message, allowance });
}

/** The student's sentence for a run that stopped; the reason itself goes to the server log. */
function runFailureMessage(result: Extract<RunResult<unknown>, { ok: false }>): string {
  switch (result.failure) {
    case "off":
      return AI_OFF;
    case "allowance_used":
      // checkAiQuota's own sentence names the limit and the day it resets.
      return result.message;
    case "too_many_requests":
      return TOO_MANY;
    case "invalid_input":
      return BAD_REQUEST;
    default:
      return TRY_AGAIN;
  }
}

/** The signed-in student and the tables, read once for the request. */
async function session(): Promise<{ t: Tables; owner: Profile }> {
  const [t, username] = await Promise.all([readTables(), currentStudentUsername()]);
  return { t, owner: studentOf(t, username) };
}

export async function handleAssistant<B>(request: Request, route: AssistantRoute<B>): Promise<Response> {
  const baseEnv: Env = process.env;
  const simulation = simulationOf(request, baseEnv);
  const env = simulatedEnv(baseEnv, simulation);

  if (!fromNotchPage(request)) return refuse("forbidden", FORBIDDEN);
  const json = await readJson(request);
  const parsed = json === null ? null : route.body.safeParse(json);
  if (!parsed || !parsed.success) return refuse("bad_request", BAD_REQUEST);

  const now = new Date();
  const { t, owner } = await session();
  const allowance = allowanceView(t, owner.id, env, now, simulation === "allowance" || simulation === "off" ? simulation : null);
  const status = aiStatus(readAiConfig(env));
  if (!status.on) {
    if (simulation !== "off") console.warn(`[assistant] ${route.capability} refused: ${status.reason}`);
    return refuse("off", AI_OFF, allowance);
  }

  let job: Prepared;
  try {
    job = await route.prepare({ t, owner, body: parsed.data, now, env });
  } catch (error) {
    if (error instanceof NeedsInput) return refuse("needs_input", error.message, allowance);
    if (error instanceof EditError) return refuse("not_found", error.message, allowance);
    throw error;
  }

  if (!startAction(owner.id)) return refuse("busy", BUSY, allowance);
  let result: RunResult<unknown>;
  let actionId: string | null;
  try {
    const run = storeRunDeps({
      owner,
      env,
      fetch: simulation === "fail" ? failingFetch : fetch,
      signal: request.signal,
      quota: () => simulatedQuota(simulation, allowanceUsedMessage(allowance)),
    });
    result = await runCapability(job.def, job.input, job.ctx, run.deps, job.options);
    actionId = run.actionId();
  } finally {
    endAction(owner.id);
  }

  const after = allowanceView(await readTables(), owner.id, env, new Date(), simulation === "allowance" ? "allowance" : null);
  if (!result.ok) {
    if (result.failure !== "allowance_used" && result.failure !== "too_many_requests") {
      console.warn(`[assistant] ${route.capability} failed (${result.failure}): ${result.message}`);
    }
    return refuse(result.failure, runFailureMessage(result), after);
  }
  if (!result.cached && actionId === null) {
    console.error(`[assistant] ${route.capability} answered but its ai_actions row was not written; the answer was not shown.`);
    return refuse("unavailable", TRY_AGAIN, after);
  }
  // The AI log tab and "How AI was used" read ai_actions.
  if (!result.cached) revalidatePath("/", "layout");
  return reply({ ok: true, actionId, output: result.value, summary: result.summary, cached: result.cached, allowance: after });
}
