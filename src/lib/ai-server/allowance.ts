import { aiStatus, readAiConfig, type Env } from "../ai/config";
import { aiAllowance, resetDayLabel } from "../store/edits-ai";
import type { Tables } from "../store/tables";
import type { AllowanceView } from "./reply";

// The month's allowance as the drawer shows it ("62 of 100 left this month",
// Assistant.dc.html:84; docs/BRANCH_AI_PLAN.md §7.4). The limit is AI_MONTHLY_FREE_ACTIONS,
// never a number in code; the month is the calendar month in Asia/Kolkata; only finished,
// counted actions use it up (a mock-jury session once, cache hits and failures never).

export function allowanceView(t: Tables, ownerId: string, env: Env, now: Date, simulation: "allowance" | "off" | null = null): AllowanceView {
  const config = readAiConfig(env);
  const allowance = aiAllowance(t, ownerId, config.limits.monthlyFreeActions, now);
  const used = simulation === "allowance" ? allowance.limit : allowance.used;
  return {
    on: simulation !== "off" && aiStatus(config).on,
    used,
    left: Math.max(0, allowance.limit - used),
    limit: allowance.limit,
    resetsOn: allowance.resetsOn,
    resetLabel: resetDayLabel(allowance.resetsOn),
  };
}

/** The sentence for an allowance that is used up, with the day it comes back. */
export function allowanceUsedMessage(allowance: Pick<AllowanceView, "limit" | "resetLabel">): string {
  return `You have used this month's ${allowance.limit} Assistant actions. They reset on ${allowance.resetLabel}.`;
}
