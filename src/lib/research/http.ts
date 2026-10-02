import { createHash } from "node:crypto";
import type { Budget, BudgetKey, ResearchCache } from "./cache";
import type { SourceId } from "./types";

// Calls to the research sources' APIs (the research judge report §2 and §3): every request goes
// to a host on its source's allowlist, says who Notch is with a contact (Wikimedia's 200 a
// minute, Open Library's 3 a second and Crossref's polite pool need it), has a time limit and a
// size cap, honours a short Retry-After once, keeps to the per-host pace (the V&A asks for at
// most one request a second; Crossref allows three at a time), is cached for the source's days
// and counts against the source's budget only when it really goes out. Keys travel in headers
// or in parameters the cache key leaves out, so a key is never written to the cache.
//
// API hosts are fixed per source, so plain fetch is enough here; pages found by search (the read
// stage, ./read.ts) go through link-preview's SSRF-safe safeGet instead.

/** The address Notch gives as its contact: the project, never anyone's email (DECISIONS.md). */
export const DEFAULT_CONTACT = "https://github.com/jack1824/notch";

export function userAgent(contact: string): string {
  return `Notch/0.1 (research; ${contact})`;
}

/** Each source's API hosts. A request to any other host is refused before it is made. */
export const SOURCE_HOSTS: Readonly<Record<SourceId, readonly string[]>> = {
  curated: [],
  vam: ["api.vam.ac.uk"],
  met: ["collectionapi.metmuseum.org"],
  cleveland: ["openaccess-api.clevelandart.org"],
  wikipedia: ["en.wikipedia.org"],
  commons: ["commons.wikimedia.org"],
  openlibrary: ["openlibrary.org"],
  crossref: ["api.crossref.org"],
  web: ["api.tavily.com"],
  youtube: ["www.googleapis.com"],
  europeana: ["api.europeana.eu"],
  openverse: ["api.openverse.org"],
  links: [],
};

/** Requests a host may have in flight at once, and the least time between two starts. */
const PACE: Readonly<Record<string, { concurrent: number; gapMs: number }>> = {
  "api.vam.ac.uk": { concurrent: 1, gapMs: 1_000 },
  "api.crossref.org": { concurrent: 1, gapMs: 340 },
  "openlibrary.org": { concurrent: 2, gapMs: 350 },
  "commons.wikimedia.org": { concurrent: 2, gapMs: 0 },
  "en.wikipedia.org": { concurrent: 3, gapMs: 0 },
  "collectionapi.metmuseum.org": { concurrent: 8, gapMs: 0 },
};

export class SourceError extends Error {
  constructor(
    readonly kind: "timeout" | "error" | "budget" | "refused",
    message: string,
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = "SourceError";
  }
}

export interface HttpDeps {
  fetch: typeof fetch;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  cache: ResearchCache;
  budget: Budget;
  contact: string;
}

export interface ApiRequest {
  source: SourceId;
  url: string;
  method?: "GET" | "POST";
  /** JSON body for a POST. */
  body?: unknown;
  /** Extra headers (an API key's Authorization). Never part of the cache key. */
  headers?: Record<string, string>;
  /** Query parameters that are secrets (YouTube's key): left out of the cache key. */
  secretParams?: readonly string[];
  signal: AbortSignal;
  /** Days to cache the answer (0: never). */
  cacheDays: number;
  /** The budget a real call takes from. */
  budget?: BudgetKey;
  /** The most bytes read from the body. Default 1.5 MB. */
  maxBytes?: number;
  /** Bump to throw away cached answers when an adapter changes what it asks. */
  version?: number;
}

export const DEFAULT_MAX_BYTES = 1_500_000;

// Per-host pacing state, for this server process.
const inFlight = new Map<string, number>();
const lastStart = new Map<string, number>();
const waiting = new Map<string, (() => void)[]>();

async function paced<T>(host: string, deps: Pick<HttpDeps, "now" | "sleep">, signal: AbortSignal, work: () => Promise<T>): Promise<T> {
  const pace = PACE[host];
  if (!pace) return work();
  while ((inFlight.get(host) ?? 0) >= pace.concurrent) {
    await new Promise<void>((resolve) => waiting.set(host, [...(waiting.get(host) ?? []), resolve]));
    if (signal.aborted) throw new SourceError("timeout", `${host} took too long`);
  }
  inFlight.set(host, (inFlight.get(host) ?? 0) + 1);
  try {
    const gap = (lastStart.get(host) ?? 0) + pace.gapMs - deps.now();
    if (gap > 0) await deps.sleep(gap);
    if (signal.aborted) throw new SourceError("timeout", `${host} took too long`);
    lastStart.set(host, deps.now());
    return await work();
  } finally {
    inFlight.set(host, Math.max(0, (inFlight.get(host) ?? 1) - 1));
    waiting.get(host)?.shift()?.();
  }
}

/** The cache key of a request: source, method, address without its secrets, body, version. */
export function cacheKey(request: Pick<ApiRequest, "source" | "url" | "method" | "body" | "secretParams" | "version">): string {
  const url = new URL(request.url);
  for (const name of request.secretParams ?? []) url.searchParams.delete(name);
  url.searchParams.sort();
  const body = request.body === undefined ? "" : JSON.stringify(request.body);
  return `research:v${request.version ?? 1}:${request.source}:${request.method ?? "GET"}:${url.href}:${createHash("sha256").update(body).digest("hex").slice(0, 16)}`;
}

async function readCapped(response: Response, maxBytes: number): Promise<string> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw new SourceError("error", "response too large");
  if (!response.body) return response.text();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new SourceError("error", "response too large");
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))));
}

function retryAfterMs(response: Response): number | null {
  const value = response.headers.get("retry-after");
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return seconds * 1000;
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, at - Date.now());
}

/**
 * One API call, as JSON: cached, budgeted, paced and capped. Throws SourceError ("timeout" when
 * the signal ends it, "budget" when the source's budget is used up, "refused" for a host off
 * the allowlist, "error" otherwise).
 */
export async function apiJson(request: ApiRequest, deps: HttpDeps): Promise<unknown> {
  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    throw new SourceError("refused", "not an address");
  }
  if (url.protocol !== "https:" || !SOURCE_HOSTS[request.source].includes(url.hostname)) {
    throw new SourceError("refused", `${url.hostname} is not one of ${request.source}'s hosts`);
  }
  const key = cacheKey(request);
  if (request.cacheDays > 0) {
    const hit = await deps.cache.get(key);
    if (hit !== undefined) return hit;
  }
  // A run stopped before the call goes out spends nothing.
  if (request.signal.aborted) throw new SourceError("timeout", `${request.source} took too long`);
  if (request.budget && !(await deps.budget.take(request.budget))) {
    throw new SourceError("budget", `${request.source} is over today's budget`);
  }
  if (request.budget) {
    // A paid search, once sent, is paid for: it finishes on its own time limit and lands in the
    // cache even when the run stops or the source's time is up, so asking again does not pay
    // twice. The run itself stops waiting at once.
    const work = fetchAndCache({ ...request, signal: AbortSignal.timeout(BUDGETED_MS) }, url, key, deps);
    work.catch(() => undefined);
    return untilAborted(work, request.signal, request.source);
  }
  return fetchAndCache(request, url, key, deps);
}

/** The longest a paid call may run once sent, apart from the run. */
export const BUDGETED_MS = 15_000;

function untilAborted<T>(work: Promise<T>, signal: AbortSignal, source: SourceId): Promise<T> {
  if (signal.aborted) return Promise.reject(new SourceError("timeout", `${source} took too long`));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new SourceError("timeout", `${source} took too long`));
    signal.addEventListener("abort", onAbort, { once: true });
    work.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

async function fetchAndCache(request: ApiRequest, url: URL, key: string, deps: HttpDeps): Promise<unknown> {
  const call = async (): Promise<Response> => {
    try {
      return await deps.fetch(url, {
        method: request.method ?? "GET",
        headers: {
          accept: "application/json",
          "user-agent": userAgent(deps.contact),
          ...(request.body === undefined ? {} : { "content-type": "application/json" }),
          ...request.headers,
        },
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        signal: request.signal,
        redirect: "follow",
        cache: "no-store",
      });
    } catch (error) {
      if (request.signal.aborted) throw new SourceError("timeout", `${request.source} took too long`);
      throw new SourceError("error", (error as Error)?.message ?? "network error");
    }
  };

  const value = await paced(url.hostname, deps, request.signal, async () => {
    let response = await call();
    if (response.status === 429 || response.status === 503) {
      // One short wait when asked, then give up: a source never holds up the run.
      const wait = retryAfterMs(response) ?? 800;
      await response.body?.cancel().catch(() => undefined);
      if (wait > 2_000) throw new SourceError("error", `${request.source} asked to wait`, response.status);
      await deps.sleep(wait);
      if (request.signal.aborted) throw new SourceError("timeout", `${request.source} took too long`);
      response = await call();
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new SourceError("error", `${request.source} answered ${response.status}`, response.status);
    }
    // A redirect may only land on the same source's hosts.
    if (response.url) {
      const landed = new URL(response.url);
      if (landed.protocol !== "https:" || !SOURCE_HOSTS[request.source].includes(landed.hostname)) {
        await response.body?.cancel().catch(() => undefined);
        throw new SourceError("refused", `${request.source} redirected off its hosts`);
      }
    }
    let text: string;
    try {
      text = await readCapped(response, request.maxBytes ?? DEFAULT_MAX_BYTES);
    } catch (error) {
      if (error instanceof SourceError) throw error;
      if (request.signal.aborted) throw new SourceError("timeout", `${request.source} took too long`);
      throw new SourceError("error", "could not read the answer");
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new SourceError("error", `${request.source} did not answer in JSON`);
    }
  });

  if (request.cacheDays > 0) await deps.cache.set(key, value, request.cacheDays);
  return value;
}

/** A query string from parameters, leaving out empty ones. */
export function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") continue;
    search.set(name, String(value));
  }
  return search.toString();
}
