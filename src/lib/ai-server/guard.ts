import "server-only";

import type { Env } from "../ai/config";
import type { QuotaDecision } from "../ai/run";
import { TOO_MANY } from "./reply";

// What every Assistant route checks before it spends anything (docs/BRANCH_AI_PLAN.md §7.4):
// the request comes from a Notch page, its body is small JSON, and the student has no other
// action running. Plus the development-only simulations used to check the drawer's states.

/** The host the request came to, as Next reads it for server actions: x-forwarded-host, then host. */
function hostsOf(request: Request): string[] {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = request.headers.get("host") ?? new URL(request.url).host;
  return forwarded ? [forwarded, host] : [host];
}

/**
 * A request a Notch page made with fetch: Sec-Fetch-Site same-origin where the browser sends
 * it, and an Origin naming this host. Route handlers get none of the checks server actions
 * have, and these routes spend money, so a request with no Origin at all (curl, another
 * server) is refused too.
 */
export function fromNotchPage(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = request.headers.get("origin");
  if (!origin) return request.method === "GET" && site === "same-origin";
  try {
    return hostsOf(request).includes(new URL(origin).host);
  } catch {
    return false;
  }
}

/** The largest request body read: a 20,000-character brief with room to spare. */
export const MAX_BODY_BYTES = 96 * 1024;

/** The JSON body, or null when it is missing, too large or not JSON. */
export async function readJson(request: Request): Promise<unknown | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return null;
  let text: string;
  try {
    text = await request.text();
  } catch {
    return null;
  }
  if (text.length > MAX_BODY_BYTES) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

// One action per student at a time, in this server process. The prototype runs one process
// (next dev, or one Vercel function per request with the store on disk); with accounts (M4)
// the lock moves to the database with the rest of ai_actions.
const running = new Set<string>();

/** Takes the student's slot, or false when an action of theirs is still running. */
export function startAction(studentId: string): boolean {
  if (running.has(studentId)) return false;
  running.add(studentId);
  return true;
}

export function endAction(studentId: string): void {
  running.delete(studentId);
}

// ---------------------------------------------------------------------------------------
// Development simulations. The drawer's states (off, allowance used up, rate limited, a
// provider failing) are checked in the browser without touching .env.local or the store's
// counts: a `notch-ai-sim` cookie, read only when NODE_ENV is development (never in a build,
// never on Vercel), picks one. Anything else is ignored.

export const SIMULATION_COOKIE = "notch-ai-sim";

export type AiSimulation = "off" | "allowance" | "rate" | "fail";

const SIMULATIONS = new Set<AiSimulation>(["off", "allowance", "rate", "fail"]);

/** The simulation a development request asked for, or null (always null outside development). */
export function simulationOf(request: Request, env: Env): AiSimulation | null {
  if ((env.NODE_ENV ?? "").trim() !== "development" || env.VERCEL_ENV) return null;
  const cookie = request.headers.get("cookie") ?? "";
  const match = new RegExp(`(?:^|;\\s*)${SIMULATION_COOKIE}=([a-z]+)`).exec(cookie);
  const value = match?.[1] as AiSimulation | undefined;
  return value && SIMULATIONS.has(value) ? value : null;
}

/** The env a simulation runs with: "off" turns AI_ENABLED off for this request only. */
export function simulatedEnv(env: Env, simulation: AiSimulation | null): Env {
  return simulation === "off" ? { ...env, AI_ENABLED: "false" } : env;
}

/** The quota answer a simulation forces, or null to check the real one. */
export function simulatedQuota(simulation: AiSimulation | null, allowanceMessage: string): QuotaDecision | null {
  if (simulation === "allowance") return { ok: false, failure: "allowance_used", message: allowanceMessage };
  if (simulation === "rate") return { ok: false, failure: "too_many_requests", message: TOO_MANY };
  return null;
}

/** A provider that is down: every call answers 503, so the pipeline retries, falls back and fails. */
export const failingFetch: typeof fetch = async () =>
  new Response(JSON.stringify({ error: { message: "Simulated outage (notch-ai-sim=fail)" } }), {
    status: 503,
    headers: { "Content-Type": "application/json" },
  });
