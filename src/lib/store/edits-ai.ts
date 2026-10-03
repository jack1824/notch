import type { AiActionLog, CacheLookup, QuotaDecision, QuotaRequest } from "../ai/run";
import { allowanceUsedMessage } from "../ai-server/reply";
import { STUDIO_TIME_ZONE } from "../dates";
import type { AiAction, AiActionCapability, DateString, Profile, Project, Timestamp, UUID } from "../types";
import { EditError, ownProject, short, touch, type EditContext } from "./edits";
import type { Tables } from "./tables";

// The AI transparency log (docs/BRANCH_AI_PLAN.md §7.3 and §7.4): every Assistant action that
// reached a provider is an ai_actions row. Pure, like ./edits.ts. The routes (src/app/api/ai)
// log through logAiAction inside writeTables, read the allowance, the per-minute count and the
// cache from the same rows, and the student marks a result applied ("Add milestones", "Add to
// stage notes") and chooses whether the log shows on their portfolio.
//
// What counts (§7.4): each action the student starts counts once (counted on its row); cache
// hits write no row, and failures, retries and repair calls never count. The month is the
// calendar month in Asia/Kolkata.

const CAPABILITIES: readonly AiActionCapability[] = [
  "brief_decoder",
  "research_partner",
  "provocations",
  "range_critic",
  "technical_checker",
  "writing",
  "mock_jury",
  "chore",
];

const STAGE_KEY = /^[a-z0-9_]{1,40}$/;
const MAX_SUMMARY = 200;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
/** The longest an action runs before it is logged: a row may be dated this far back (when it started), no further. */
export const MAX_ACTION_AGE_MS = 15 * MINUTE_MS;

const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : 0);

/** A row's time as a number, or NaN for a malformed one (which then matches nothing). */
const timeOf = (value: Timestamp) => Date.parse(value);

/** What logAiAction takes: the pipeline's AiActionLog (src/lib/ai/run.ts), or a "chore" written the same way. */
export type AiActionInput = Omit<AiActionLog, "capability" | "error"> & {
  capability: AiActionCapability;
  /** For server logs only; never stored. */
  error?: AiActionLog["error"];
};

/**
 * When the row is dated: the time the action started (the pipeline's created_at) when that is
 * within MAX_ACTION_AGE_MS before now, else now. A row can never be dated into another month
 * or out of the last minute, so it always counts against the allowance and the rate.
 */
function loggedAt(createdAt: unknown, now: Timestamp): Timestamp {
  const end = timeOf(now);
  const at = typeof createdAt === "string" ? timeOf(createdAt) : Number.NaN;
  return !Number.isNaN(at) && at <= end && at >= end - MAX_ACTION_AGE_MS ? new Date(at).toISOString() : now;
}

/**
 * Writes one action to the log for the signed-in student, on their own project or none. Its
 * `error` is for server logs and is not stored. Returns the row, dated by loggedAt.
 */
export function logAiAction(t: Tables, owner: Profile, log: AiActionInput, ctx: EditContext): AiAction {
  if (log.owner_id !== owner.id) throw new EditError("That Assistant action belongs to another student.");
  if (!CAPABILITIES.includes(log.capability)) throw new EditError("That is not something the Assistant does.");
  const project = log.project_id === null ? null : ownProject(t, owner, log.project_id);
  const stage = log.stage !== null && STAGE_KEY.test(log.stage) ? log.stage : null;
  const row: AiAction = {
    id: ctx.newId(),
    owner_id: owner.id,
    project_id: project?.id ?? null,
    capability: log.capability,
    stage,
    summary: short(log.summary, MAX_SUMMARY) ?? "Assistant",
    input_hash: typeof log.input_hash === "string" ? log.input_hash.slice(0, 128) : "",
    output: log.status === "ok" ? structuredClone(log.output ?? null) : null,
    tokens_in: count(log.tokens_in),
    tokens_in_raw: typeof log.tokens_in_raw === "number" && Number.isFinite(log.tokens_in_raw) && log.tokens_in_raw >= 0 ? Math.round(log.tokens_in_raw) : null,
    tokens_out: count(log.tokens_out),
    tokens_reasoning: count(log.tokens_reasoning),
    provider: log.provider,
    model: log.model === null ? null : log.model.slice(0, 120),
    status: log.status === "ok" ? "ok" : "failed",
    // A failed action never counts, whatever the caller says.
    counted: log.status === "ok" && log.counted === true,
    prompt_version: count(log.prompt_version),
    latency_ms: count(log.latency_ms),
    applied_at: null,
    created_at: loggedAt(log.created_at, ctx.now),
  };
  t.ai_actions.push(row);
  return row;
}

/** The student's own logged action, or an EditError. */
export function ownAiAction(t: Tables, owner: Profile, actionId: UUID): AiAction {
  const action = t.ai_actions.find((row) => row.id === actionId && row.owner_id === owner.id);
  if (!action) throw new EditError("That Assistant result is not in your Studio.");
  return action;
}

/**
 * The student added the result to their work ("Add milestones and checklists", "Add to stage
 * notes"). Keeps the first time it was applied.
 */
export function markAiApplied(t: Tables, owner: Profile, actionId: UUID, ctx: EditContext): AiAction {
  const action = ownAiAction(t, owner, actionId);
  if (action.status !== "ok") throw new EditError("That Assistant result did not finish, so there is nothing to add.");
  action.applied_at ??= ctx.now;
  return action;
}

/** "Show on my portfolio": whether "How AI was used" appears on the public project page. */
export function setShowAiLog(t: Tables, owner: Profile, projectId: UUID, show: boolean, ctx: EditContext): Project {
  const project = ownProject(t, owner, projectId);
  project.show_ai_log = show;
  touch(project, ctx);
  return project;
}

// ---------------------------------------------------------------------------------------
// The allowance, the rate limit and the cache
// ---------------------------------------------------------------------------------------

const MONTH = new Intl.DateTimeFormat("en-CA", { timeZone: STUDIO_TIME_ZONE, year: "numeric", month: "2-digit" });

/** "2026-10": the calendar month in Asia/Kolkata. */
export function studioMonth(time: Date | Timestamp): string {
  const date = typeof time === "string" ? new Date(time) : time;
  return MONTH.format(date).slice(0, 7);
}

/** The first day of the next Asia/Kolkata month, when the allowance resets: "2026-11-01". */
export function allowanceResetsOn(now: Date | Timestamp): DateString {
  const [year, month] = studioMonth(now).split("-").map(Number);
  return month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
}

/** Actions that used one of the month's free actions, this Asia/Kolkata month. */
export function aiActionsThisMonth(t: Tables, ownerId: UUID, now: Date | Timestamp): number {
  const month = studioMonth(now);
  return t.ai_actions.filter(
    (row) => row.owner_id === ownerId && row.counted && row.status === "ok" && !Number.isNaN(timeOf(row.created_at)) && studioMonth(row.created_at) === month,
  ).length;
}

export interface AiAllowance {
  used: number;
  /** Never below 0. */
  left: number;
  limit: number;
  /** "2026-11-01" */
  resetsOn: DateString;
}

/** "62 of 100 left this month" (Assistant.dc.html). `limit` is AI_MONTHLY_FREE_ACTIONS. */
export function aiAllowance(t: Tables, ownerId: UUID, limit: number, now: Date | Timestamp): AiAllowance {
  const used = aiActionsThisMonth(t, ownerId, now);
  return { used, left: Math.max(0, limit - used), limit, resetsOn: allowanceResetsOn(now) };
}

/** Every logged action of the student in the 60 seconds before `now`, finished or failed: the per-minute rate. */
export function aiActionsLastMinute(t: Tables, ownerId: UUID, now: Date | Timestamp): number {
  const end = typeof now === "string" ? timeOf(now) : now.getTime();
  return t.ai_actions.filter((row) => {
    if (row.owner_id !== ownerId) return false;
    const at = timeOf(row.created_at);
    return at > end - MINUTE_MS && at <= end;
  }).length;
}

/** "1 November": the reset day as the drawer says it. */
export function resetDayLabel(day: DateString): string {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

/**
 * The pipeline's quota check (run.ts, RunDeps.quota) on the log: the per-minute rate first,
 * then, for an action that counts, the month's allowance.
 */
export function checkAiQuota(t: Tables, request: QuotaRequest): QuotaDecision {
  if (aiActionsLastMinute(t, request.ownerId, request.now) >= request.limits.ratePerMinute) {
    return { ok: false, failure: "too_many_requests", message: "That is a lot at once. Wait a minute, then try again." };
  }
  if (request.counts) {
    const allowance = aiAllowance(t, request.ownerId, request.limits.monthlyFreeActions, request.now);
    if (allowance.left <= 0) {
      return {
        ok: false,
        failure: "allowance_used",
        message: allowanceUsedMessage({ limit: allowance.limit, resetLabel: resetDayLabel(allowance.resetsOn) }),
      };
    }
  }
  return { ok: true };
}

/**
 * The newest finished action with the same input hash, student and capability, no older than
 * lookup.notBefore (now minus AI_CACHE_DAYS): its output answers again, with no call and no
 * new row. null when there is none.
 */
export function findCachedAiAction(t: Tables, lookup: CacheLookup): AiAction | null {
  const notBefore = timeOf(lookup.notBefore);
  let best: AiAction | null = null;
  for (const row of t.ai_actions) {
    if (row.owner_id !== lookup.ownerId || row.capability !== lookup.capability || row.input_hash !== lookup.inputHash) continue;
    if (row.status !== "ok" || !lookup.inputHash) continue;
    const at = timeOf(row.created_at);
    if (Number.isNaN(at) || at < notBefore) continue;
    if (!best || at > timeOf(best.created_at)) best = row;
  }
  return best;
}

/** now minus `days`, as the ISO time CacheLookup.notBefore takes. */
export function cacheNotBefore(now: Date | Timestamp, days: number): Timestamp {
  const end = typeof now === "string" ? timeOf(now) : now.getTime();
  return new Date(end - days * DAY_MS).toISOString();
}
