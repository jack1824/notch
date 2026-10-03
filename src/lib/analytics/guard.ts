// The event route's in-memory guards (docs/DATA_MODEL.md, "How events are recorded"): no
// cookie and no stored IP. A visitor is a salted hash of their address and user agent, kept in
// memory only, for the rate limit and the 30-minute view dedupe; the salt is random per
// process and changes every 24 hours, and the hash is never stored or logged. The visit map
// remembers which event a page view's key wrote, for 2 hours, so its "leave" can add the time.
// One instance per server process; the clock is injectable for the tests.

import { createHash, randomBytes } from "node:crypto";

export const RATE_PER_MINUTE = 60;
export const VIEW_DEDUPE_MS = 30 * 60_000;
export const CLICK_DEDUPE_MS = 10_000;
export const VISIT_TTL_MS = 2 * 60 * 60_000;
export const VISIT_MAP_MAX = 10_000;
export const SALT_TTL_MS = 24 * 60 * 60_000;

export interface VisitRef {
  eventId: number;
  ownerId: string;
}

export class EventGuard {
  private salt = randomBytes(16).toString("hex");
  private saltSince: number;
  private readonly requests = new Map<string, number[]>();
  private readonly views = new Map<string, { at: number; eventId: number }>();
  private readonly clicks = new Map<string, number>();
  private readonly visits = new Map<string, VisitRef & { at: number }>();

  constructor(private readonly clock: () => number = Date.now) {
    this.saltSince = clock();
  }

  /** The visitor's hash: salt, address and user agent. A new salt every 24 hours. */
  visitor(ip: string, userAgent: string): string {
    const now = this.clock();
    if (now - this.saltSince >= SALT_TTL_MS) {
      this.salt = randomBytes(16).toString("hex");
      this.saltSince = now;
      // Old hashes mean nothing under the new salt.
      this.requests.clear();
      this.views.clear();
    }
    return createHash("sha256").update(`${this.salt}|${ip}|${userAgent}`).digest("hex");
  }

  /** Counts a request; false once the visitor has made more than RATE_PER_MINUTE in the last minute. */
  allow(visitor: string): boolean {
    const now = this.clock();
    const recent = (this.requests.get(visitor) ?? []).filter((at) => at > now - 60_000);
    recent.push(now);
    this.requests.set(visitor, recent);
    if (this.requests.size > VISIT_MAP_MAX) this.purge(now);
    return recent.length <= RATE_PER_MINUTE;
  }

  /** The event a view by this visitor of this page already wrote in the last 30 minutes, if any. */
  recentView(visitor: string, ownerId: string, projectId: string | null): number | null {
    const seen = this.views.get(`${visitor}|${ownerId}|${projectId ?? ""}`);
    return seen && seen.at > this.clock() - VIEW_DEDUPE_MS ? seen.eventId : null;
  }

  rememberView(visitor: string, ownerId: string, projectId: string | null, eventId: number): void {
    this.views.set(`${visitor}|${ownerId}|${projectId ?? ""}`, { at: this.clock(), eventId });
  }

  /** Whether the same page view already sent this click in the last 10 seconds (records it when not). */
  repeatedClick(key: string, type: string): boolean {
    const now = this.clock();
    const id = `${key}|${type}`;
    const at = this.clicks.get(id);
    this.clicks.set(id, now);
    if (this.clicks.size > VISIT_MAP_MAX) this.purge(now);
    return at !== undefined && at > now - CLICK_DEDUPE_MS;
  }

  /** Remembers which event a page view's key wrote, for its leave. */
  rememberVisit(key: string, visit: VisitRef): void {
    const now = this.clock();
    this.visits.set(key, { ...visit, at: now });
    if (this.visits.size > VISIT_MAP_MAX) this.purge(now);
  }

  /** The event a page view's key wrote, while it is under 2 hours old. */
  visitOf(key: string): VisitRef | null {
    const visit = this.visits.get(key);
    if (!visit || visit.at <= this.clock() - VISIT_TTL_MS) return null;
    return { eventId: visit.eventId, ownerId: visit.ownerId };
  }

  /** Drops what has expired; when a map is still over its cap, its oldest entries go. */
  private purge(now: number): void {
    for (const [key, visit] of this.visits) if (visit.at <= now - VISIT_TTL_MS) this.visits.delete(key);
    for (const [key, view] of this.views) if (view.at <= now - VIEW_DEDUPE_MS) this.views.delete(key);
    for (const [key, at] of this.clicks) if (at <= now - CLICK_DEDUPE_MS) this.clicks.delete(key);
    for (const [key, times] of this.requests) if (times.every((at) => at <= now - 60_000)) this.requests.delete(key);
    for (const map of [this.visits, this.views, this.clicks, this.requests] as Map<string, unknown>[]) {
      // Maps keep insertion order: the first keys are the oldest.
      for (const key of map.keys()) {
        if (map.size <= VISIT_MAP_MAX) break;
        map.delete(key);
      }
    }
  }
}

/** The hosts a request came to, as Next reads them for server actions: x-forwarded-host, then host. */
function hostsOf(request: Request): string[] {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = request.headers.get("host") ?? new URL(request.url).host;
  return forwarded ? [forwarded, host] : [host];
}

/**
 * Whether a post came from this site's own pages: Sec-Fetch-Site "same-origin" when the browser
 * sends it, else an Origin on this host. Neither header: refused (a script, not a page).
 */
export function fromOwnPage(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return hostsOf(request).includes(new URL(origin).host);
  } catch {
    return false;
  }
}

/** The visitor's address, used only inside the hash: the first x-forwarded-for entry, x-real-ip, else "local". */
export function addressOf(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip")?.trim() || "local";
}
