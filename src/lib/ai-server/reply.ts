import type { RunFailure } from "../ai/run";

// What the Assistant's routes (src/app/api/ai/<capability>/route.ts) answer, and the student's
// copy for each way an action can stop. Plain types and strings only, no server code: the
// drawer (src/components/studio/assistant) imports this file too. Everything else in
// src/lib/ai-server is server only.

/** The month's allowance as the drawer shows it ("62 of 100 left this month"). */
export interface AllowanceView {
  /** The Assistant is on (AI_ENABLED, a usable configuration). */
  on: boolean;
  used: number;
  left: number;
  limit: number;
  /** "2026-11-01", the first day of the next Asia/Kolkata month. */
  resetsOn: string;
  /** "1 November" */
  resetLabel: string;
}

/** Why a route answered without a result: the pipeline's failures plus the route's own. */
export type ReplyFailure =
  | RunFailure
  /** The request came from another site, or not from a Notch page. */
  | "forbidden"
  /** The body was not JSON, or not a request this route takes. */
  | "bad_request"
  /** The project, stage or session is not the student's, or does not exist. */
  | "not_found"
  /** Another Assistant action of this student is still running. */
  | "busy"
  /** Something the student has to do first: write the brief, write some notes. */
  | "needs_input";

export type AssistantReply<O> =
  | {
      ok: true;
      /** The ai_actions row that holds this result (a cache hit gives the row it came from). */
      actionId: string | null;
      output: O;
      /** The AI log's line: "Brief decoded into 3 deliverables, 2 constraints, 6 milestones". */
      summary: string;
      /** Answered from an identical request in the last AI_CACHE_DAYS: not counted. */
      cached: boolean;
      allowance: AllowanceView;
    }
  | {
      ok: false;
      failure: ReplyFailure;
      /** A sentence for the student, never the server's reason. */
      message: string;
      allowance: AllowanceView | null;
    };

/** The drawer's error line (docs/SCREENS.md §13): any provider or pipeline problem. */
export const TRY_AGAIN = "That did not work. Try again.";
export const AI_OFF = "The Assistant is off right now. Your work is all here, and nothing was sent.";
export const TOO_MANY = "That is a lot at once. Wait a minute, then try again.";
export const BUSY = "The Assistant is still working on your last request. Try again when it has finished.";
export const FORBIDDEN = "Notch takes Assistant requests from its own pages only.";
export const BAD_REQUEST = "That is not something the Assistant can do here. Reload the page and try again.";

/** The sentence for a failure; allowance_used and needs_input carry their own (they name dates and stages). */
export function failureCopy(failure: ReplyFailure): string {
  switch (failure) {
    case "off":
      return AI_OFF;
    case "too_many_requests":
      return TOO_MANY;
    case "busy":
      return BUSY;
    case "forbidden":
      return FORBIDDEN;
    case "bad_request":
    case "invalid_input":
      return BAD_REQUEST;
    case "not_found":
      return "That project is not in your Studio.";
    case "allowance_used":
      return "You have used this month's Assistant actions.";
    case "needs_input":
      return "Add a little more to this stage first.";
    default:
      return TRY_AGAIN;
  }
}

/** "62 of 100 left this month" */
export function allowanceLine(allowance: Pick<AllowanceView, "left" | "limit">): string {
  return `${allowance.left} of ${allowance.limit} left this month`;
}

/**
 * The sentence for an allowance that is used up, with the day it comes back: "You have used
 * this month's 100 Assistant actions. They reset on 1 November." With no actions this month at
 * all (a limit of 0), the number is left out.
 */
export function allowanceUsedMessage(allowance: Pick<AllowanceView, "limit" | "resetLabel">): string {
  const actions = allowance.limit > 0 ? `${allowance.limit} Assistant actions` : "Assistant actions";
  return `You have used this month's ${actions}. They reset on ${allowance.resetLabel}.`;
}
