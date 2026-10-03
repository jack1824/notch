import { beforeEach, describe, expect, it } from "vitest";
import type { AiActionInput } from "./edits-ai";
import { studentOf } from "../data/studio";
import { ID } from "../mock";
import type { Profile } from "../types";
import { EditError, type EditContext } from "./edits";
import {
  aiActionsLastMinute,
  aiActionsThisMonth,
  aiAllowance,
  allowanceResetsOn,
  cacheNotBefore,
  checkAiQuota,
  findCachedAiAction,
  logAiAction,
  MAX_ACTION_AGE_MS,
  markAiApplied,
  ownAiAction,
  resetDayLabel,
  setShowAiLog,
  studioMonth,
} from "./edits-ai";
import { buildSeed } from "./seed";
import type { Tables } from "./tables";

// The AI log on a fresh copy of the seed: what is written, what counts, the month in
// Asia/Kolkata, the per-minute rate and the cache.

let t: Tables;
let aditi: Profile;
let kabir: Profile;
let ids = 0;
const ctx: EditContext = { now: "2026-10-03T10:00:00.000Z", newId: () => `ai-${++ids}` };

beforeEach(() => {
  t = buildSeed();
  aditi = studentOf(t, "aditirao");
  kabir = studentOf(t, "kabirmenon");
});

function log(fields: Partial<AiActionInput> = {}): AiActionInput {
  return {
    owner_id: ID.aditi,
    project_id: ID.project.monsoon,
    capability: "brief_decoder",
    stage: "brief",
    summary: "Brief decoded",
    input_hash: "hash-1",
    output: { deliverables: ["Six looks"] },
    tokens_in: 1200,
    tokens_out: 340,
    tokens_reasoning: 80,
    provider: "groq",
    model: "openai/gpt-oss-120b",
    status: "ok",
    counted: true,
    prompt_version: 1,
    latency_ms: 2100,
    created_at: "2026-10-03T09:59:30.000Z",
    error: null,
    ...fields,
  };
}

/** Logs `fields` as an action that ran at `time` (the store's clock then). */
function logAt(owner: Profile, time: string, fields: Partial<AiActionInput> = {}) {
  return logAiAction(t, owner, log({ created_at: time, ...fields }), { ...ctx, now: time });
}

describe("logAiAction", () => {
  it("writes the row with the §7.3 columns, and not the error", () => {
    const row = logAiAction(t, aditi, log(), ctx);
    expect(row).toEqual({
      id: "ai-1",
      owner_id: ID.aditi,
      project_id: ID.project.monsoon,
      capability: "brief_decoder",
      stage: "brief",
      summary: "Brief decoded",
      input_hash: "hash-1",
      output: { deliverables: ["Six looks"] },
      tokens_in: 1200,
      tokens_in_raw: null,
      tokens_out: 340,
      tokens_reasoning: 80,
      provider: "groq",
      model: "openai/gpt-oss-120b",
      status: "ok",
      counted: true,
      prompt_version: 1,
      latency_ms: 2100,
      applied_at: null,
      created_at: "2026-10-03T09:59:30.000Z",
    });
    expect(t.ai_actions).toEqual([row]);
  });

  it("never counts a failed action and keeps no output for it", () => {
    const row = logAiAction(t, aditi, log({ status: "failed", counted: true, error: "unavailable" }), ctx);
    expect(row).toMatchObject({ status: "failed", counted: false, output: null });
  });

  it("refuses another student's action or project, and an unknown capability", () => {
    expect(() => logAiAction(t, aditi, log({ owner_id: kabir.id }), ctx)).toThrow(EditError);
    expect(() => logAiAction(t, kabir, log({ owner_id: kabir.id }), ctx)).toThrow("That project is not in your Studio.");
    expect(() => logAiAction(t, aditi, log({ capability: "image_generation" as never }), ctx)).toThrow(EditError);
    expect(t.ai_actions).toEqual([]);
  });

  it("dates a row when its action started, never further back than MAX_ACTION_AGE_MS, never ahead", () => {
    expect(MAX_ACTION_AGE_MS).toBe(15 * 60_000);
    // Started 14 minutes ago: kept.
    expect(logAiAction(t, aditi, log({ created_at: "2026-10-03T09:46:00.000Z" }), ctx).created_at).toBe("2026-10-03T09:46:00.000Z");
    // Backdated out of the month and the minute, dated tomorrow, or not a time: dated now.
    for (const created_at of ["2020-01-01T00:00:00.000Z", "2026-10-03T09:44:59.000Z", "2026-10-04T00:00:00.000Z", "yesterday"]) {
      expect(logAiAction(t, aditi, log({ created_at }), ctx).created_at, created_at).toBe(ctx.now);
    }
    // A backdated row still counts this month and in the last minute.
    expect(aiActionsThisMonth(t, aditi.id, ctx.now)).toBe(5);
    expect(aiActionsLastMinute(t, aditi.id, ctx.now)).toBe(4);
  });

  it("logs a chore and an action outside a project, and drops a malformed stage", () => {
    expect(logAiAction(t, aditi, log({ capability: "chore", project_id: null, stage: "Not a key" }), ctx)).toMatchObject({
      capability: "chore",
      project_id: null,
      stage: null,
    });
  });
});

describe("markAiApplied and setShowAiLog", () => {
  it("marks a result applied once, and only the student's finished ones", () => {
    const row = logAiAction(t, aditi, log(), ctx);
    expect(markAiApplied(t, aditi, row.id, ctx).applied_at).toBe(ctx.now);
    expect(markAiApplied(t, aditi, row.id, { ...ctx, now: "2026-10-04T00:00:00.000Z" }).applied_at).toBe(ctx.now);
    expect(() => markAiApplied(t, kabir, row.id, ctx)).toThrow("That Assistant result is not in your Studio.");
    const failed = logAiAction(t, aditi, log({ status: "failed" }), ctx);
    expect(() => markAiApplied(t, aditi, failed.id, ctx)).toThrow(/did not finish/);
    expect(ownAiAction(t, aditi, row.id)).toBe(row);
  });

  it("turns the portfolio's AI log off and on for the student's own project", () => {
    expect(setShowAiLog(t, aditi, ID.project.monsoon, false, ctx).show_ai_log).toBe(false);
    expect(t.projects.find((project) => project.id === ID.project.monsoon)?.updated_at).toBe(ctx.now);
    expect(() => setShowAiLog(t, kabir, ID.project.monsoon, true, ctx)).toThrow(EditError);
  });
});

describe("the allowance", () => {
  it("counts the calendar month in Asia/Kolkata", () => {
    // 18:45 UTC on 31 October is 00:15 on 1 November in Kolkata.
    expect(studioMonth("2026-10-31T18:45:00.000Z")).toBe("2026-11");
    expect(studioMonth("2026-10-31T18:00:00.000Z")).toBe("2026-10");
    expect(allowanceResetsOn("2026-10-03T10:00:00.000Z")).toBe("2026-11-01");
    expect(allowanceResetsOn("2026-12-31T19:00:00.000Z")).toBe("2027-02-01");
    expect(resetDayLabel("2026-11-01")).toBe("1 November");
  });

  it("counts only finished actions that counted, this month, of this student", () => {
    logAt(aditi, "2026-10-01T00:00:00.000Z");
    logAt(aditi, "2026-09-30T18:29:00.000Z"); // 23:59 on 30 September in Kolkata
    logAiAction(t, aditi, log({ counted: false }), ctx);
    logAiAction(t, aditi, log({ status: "failed" }), ctx);
    logAiAction(t, kabir, log({ owner_id: kabir.id, project_id: null }), ctx);
    expect(aiActionsThisMonth(t, aditi.id, "2026-10-03T10:00:00.000Z")).toBe(1);
    expect(aiAllowance(t, aditi.id, 100, new Date("2026-10-03T10:00:00.000Z"))).toEqual({
      used: 1,
      left: 99,
      limit: 100,
      resetsOn: "2026-11-01",
    });
    expect(aiAllowance(t, aditi.id, 0, "2026-10-03T10:00:00.000Z").left).toBe(0);
  });

  it("counts every logged action of the last minute for the rate", () => {
    logAiAction(t, aditi, log({ created_at: "2026-10-03T09:59:01.000Z" }), ctx);
    logAiAction(t, aditi, log({ created_at: "2026-10-03T09:58:59.000Z" }), ctx);
    logAiAction(t, aditi, log({ status: "failed", created_at: "2026-10-03T09:59:59.000Z" }), ctx);
    expect(aiActionsLastMinute(t, aditi.id, "2026-10-03T10:00:00.000Z")).toBe(2);
  });

  it("answers the pipeline's quota check: the rate first, then the month for counted actions", () => {
    const limits = { monthlyFreeActions: 2, ratePerMinute: 2 };
    const now = new Date("2026-10-03T10:00:00.000Z");
    const request = { ownerId: aditi.id, capability: "writing" as const, counts: true, limits, now };
    expect(checkAiQuota(t, request)).toEqual({ ok: true });
    logAt(aditi, "2026-10-02T10:00:00.000Z");
    logAt(aditi, "2026-10-02T11:00:00.000Z");
    expect(checkAiQuota(t, request)).toMatchObject({ ok: false, failure: "allowance_used" });
    expect(checkAiQuota(t, { ...request, counts: false })).toEqual({ ok: true });
    const message = (checkAiQuota(t, request) as { message: string }).message;
    expect(message).toBe("You have used this month's 2 Assistant actions. They reset on 1 November.");
    logAiAction(t, aditi, log({ counted: false, created_at: "2026-10-03T09:59:40.000Z" }), ctx);
    logAiAction(t, aditi, log({ counted: false, created_at: "2026-10-03T09:59:50.000Z" }), ctx);
    expect(checkAiQuota(t, { ...request, counts: false })).toMatchObject({ ok: false, failure: "too_many_requests" });
  });
});

describe("the cache", () => {
  it("finds the newest finished action with the same hash, student and capability, within the days", () => {
    logAt(aditi, "2026-09-20T10:00:00.000Z", { output: { old: true } });
    const fresh = logAt(aditi, "2026-10-01T10:00:00.000Z", { output: { fresh: true } });
    logAt(aditi, "2026-10-02T10:00:00.000Z", { status: "failed" });
    const lookup = { inputHash: "hash-1", ownerId: aditi.id, capability: "brief_decoder" as const, notBefore: cacheNotBefore("2026-10-03T10:00:00.000Z", 7) };
    expect(lookup.notBefore).toBe("2026-09-26T10:00:00.000Z");
    expect(findCachedAiAction(t, lookup)).toBe(fresh);
    expect(findCachedAiAction(t, { ...lookup, inputHash: "other" })).toBeNull();
    expect(findCachedAiAction(t, { ...lookup, ownerId: kabir.id })).toBeNull();
    expect(findCachedAiAction(t, { ...lookup, capability: "writing" })).toBeNull();
    expect(findCachedAiAction(t, { ...lookup, notBefore: "2026-10-02T00:00:00.000Z" })).toBeNull();
  });
});
