import "server-only";

import type { Env } from "../ai/config";
import type { AiActionLog, QuotaDecision, RunDeps } from "../ai/run";
import { readTables, writeTables } from "../store/db";
import { editContext } from "../store/edits";
import { checkAiQuota, findCachedAiAction, logAiAction } from "../store/edits-ai";
import type { Profile } from "../types";

// The pipeline's dependencies (src/lib/ai/run.ts, RunDeps) on the local store: the cache, the
// quota and the log all live in ai_actions (src/lib/store/edits-ai.ts), so one table answers
// "62 of 100 left", "wait a minute" and "answered before". Server only.
//
// - cache.get: the newest finished row with the same input hash, student and capability,
//   within AI_CACHE_DAYS (findCachedAiAction). A hit answers with no call and no new row.
// - quota.check: the per-minute rate, then the month's allowance (checkAiQuota).
// - log: one ai_actions row per action that reached a provider (logAiAction), and one line in
//   the server log with the tokens (Gemini's raw prompt count next to the input count, patch
//   05 of the spike), the route and the latency. Never the output, the prompt or a key.
// The quota check and the log are two writes apart, so two actions of one student at once
// could both pass the check: the routes run one action per student at a time (guard.ts).

export interface StoreRunDeps {
  deps: RunDeps;
  /** The ai_actions row this action wrote, or the cached row it answered from; null before either. */
  actionId(): string | null;
}

export interface StoreRunDepsOptions {
  owner: Profile;
  env: Env;
  fetch?: typeof fetch;
  signal?: AbortSignal;
  /** Replaces the quota check (development simulations, tests). */
  quota?: () => QuotaDecision | null;
  /** Where the server log line goes (console.info by default). */
  print?: (line: string) => void;
}

/** One line for the server log: what ran, on which route, the tokens and the time. No content. */
export function logLine(row: AiActionLog, actionId: string | null): string {
  const raw = typeof row.tokens_in_raw === "number" ? ` (raw ${row.tokens_in_raw})` : "";
  const route = row.provider ? `${row.provider}:${row.model}` : "no route";
  return [
    `[assistant] ${row.capability} ${row.status}${row.error ? ` (${row.error})` : ""}`,
    route,
    `in ${row.tokens_in}${raw}`,
    `out ${row.tokens_out}`,
    `reasoning ${row.tokens_reasoning}`,
    `${row.latency_ms} ms`,
    row.counted ? "counted" : "not counted",
    actionId ? `row ${actionId}` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

export function storeRunDeps(options: StoreRunDepsOptions): StoreRunDeps {
  let actionId: string | null = null;
  const print = options.print ?? ((line: string) => console.info(line));
  const deps: RunDeps = {
    env: options.env,
    fetch: options.fetch ?? fetch,
    now: Date.now,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    signal: options.signal,
    cache: {
      async get(lookup) {
        const row = findCachedAiAction(await readTables(), lookup);
        if (!row) return null;
        actionId = row.id;
        return row.output;
      },
    },
    quota: {
      async check(request) {
        const simulated = options.quota?.();
        if (simulated) return simulated;
        return checkAiQuota(await readTables(), request);
      },
    },
    async log(row) {
      try {
        const saved = await writeTables((t) => logAiAction(t, options.owner, row, editContext()));
        actionId = saved.id;
        print(logLine(row, saved.id));
      } catch (error) {
        // The answer still reaches the student; a lost log row is a server problem to see here.
        print(`${logLine(row, null)}, NOT LOGGED: ${error instanceof Error ? error.message : String(error)}`);
      }
    },
  };
  return { deps, actionId: () => actionId };
}
