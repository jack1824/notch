import { aiStatus, readAiConfig, type Env } from "../ai/config";
import { aiAllowance, resetDayLabel } from "../store/edits-ai";
import type { Tables } from "../store/tables";
import { studioDay } from "./cache";
import type { AnswerSkip } from "./types";

// Per-student limits on research (the research judge report §4), pure over the tables: one run
// in flight (kept by the route), RESEARCH_RUNS_PER_HOUR runs an hour (20), and before the written
// answer RESEARCH_ANSWERS_PER_DAY answers a day (8, the Asia/Kolkata day) and the month's
// Assistant allowance (AI_MONTHLY_FREE_ACTIONS). Resources never count: a run past an answer
// limit finishes as "resources only".

export const DEFAULT_RUNS_PER_HOUR = 20;
export const DEFAULT_ANSWERS_PER_DAY = 8;
const HOUR_MS = 3_600_000;

function intFrom(value: string | undefined, fallback: number, max: number): number {
  const n = Number(value?.trim());
  return Number.isInteger(n) && n >= 0 && n <= max ? n : fallback;
}

export function researchLimits(env: Env): { runsPerHour: number; answersPerDay: number } {
  return {
    runsPerHour: intFrom(env.RESEARCH_RUNS_PER_HOUR, DEFAULT_RUNS_PER_HOUR, 1_000),
    answersPerDay: intFrom(env.RESEARCH_ANSWERS_PER_DAY, DEFAULT_ANSWERS_PER_DAY, 1_000),
  };
}

/** Runs the student started in the hour before `now`. */
export function runsLastHour(t: Tables, ownerId: string, now: number): number {
  return t.research_runs.filter((run) => run.owner_id === ownerId && now - Date.parse(run.created_at) < HOUR_MS && Date.parse(run.created_at) <= now).length;
}

/** Written answers (counted runs) the student had today, the Asia/Kolkata day. */
export function answersToday(t: Tables, ownerId: string, now: number): number {
  const today = studioDay(now);
  return t.research_runs.filter((run) => run.owner_id === ownerId && run.counted && studioDay(Date.parse(run.created_at)) === today).length;
}

/** Why a new run may not start, as a sentence, or null when it may. */
export function runRefusal(t: Tables, ownerId: string, now: number, env: Env): string | null {
  const { runsPerHour } = researchLimits(env);
  if (runsLastHour(t, ownerId, now) >= runsPerHour) return `That is ${runsPerHour} searches in the last hour. Wait a little, then ask again.`;
  return null;
}

/** Why the written answer is skipped (resources only), or null when it may be written. */
export function answerSkip(t: Tables, ownerId: string, now: number, env: Env): AnswerSkip | null {
  if (!aiStatus(readAiConfig(env)).on) return "off";
  const config = readAiConfig(env);
  if (aiAllowance(t, ownerId, config.limits.monthlyFreeActions, new Date(now)).left <= 0) return "allowance_used";
  if (answersToday(t, ownerId, now) >= researchLimits(env).answersPerDay) return "daily_answers_used";
  return null;
}

/** What the drawer says when there is no written answer. */
export function skipNotice(skip: AnswerSkip, t: Tables, ownerId: string, now: number, env: Env): string {
  switch (skip) {
    case "allowance_used": {
      const allowance = aiAllowance(t, ownerId, readAiConfig(env).limits.monthlyFreeActions, new Date(now));
      return `Resources only. Written answers reset on ${resetDayLabel(allowance.resetsOn)}.`;
    }
    case "daily_answers_used":
      return "Resources only today. Written answers are back tomorrow.";
    case "off":
      return "Resources only. Written answers are off for now.";
    case "busy":
      return "The written answer is not ready. Your resources are below.";
    case "failed":
      return "The written answer did not work. Your resources are below.";
    case "no_passages_or_resources":
      return "Nothing was found to write an answer from.";
  }
}

/** The month's Assistant actions left, for the done event. */
export function allowanceLeft(t: Tables, ownerId: string, now: number, env: Env): number {
  return aiAllowance(t, ownerId, readAiConfig(env).limits.monthlyFreeActions, new Date(now)).left;
}
