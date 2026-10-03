import { MAX_CHAPTER_MS, MAX_CHAPTERS, MAX_VISIT_MS } from "../analytics/payload";
import type { AppEvent, EventSource, EventType, Profile, Project, StageKey, Timestamp, UUID, ViewerKind } from "../types";
import type { Tables } from "./tables";

// The events table's edits (docs/DATA_MODEL.md, "How events are recorded"): pure, like
// ./edits.ts. Only the event route (src/app/api/events/route.ts, through ./events.ts) and the
// /dev cleanup write them; nothing is recorded while a page renders.

/** Events older than this are dropped on every write. */
export const EVENT_RETENTION_DAYS = 400;

/** What a public page hit is about: the student whose portfolio it is, and the published project page, if any. */
export interface EventTarget {
  owner: Profile;
  /** null for the portfolio home. */
  project: Project | null;
}

/**
 * The portfolio and project a hit names, or null when there is no such student, or the slug
 * names none of their published projects (an unpublished or missing page is never counted).
 * The portfolio home counts once something is published on it: until then it is an empty page.
 */
export function eventTarget(t: Tables, username: string, slug: string | null): EventTarget | null {
  const owner = t.profiles.find((profile) => profile.username === username);
  if (!owner) return null;
  const published = t.projects.filter((candidate) => candidate.owner_id === owner.id && candidate.published_at !== null);
  if (slug === null) return published.length > 0 ? { owner, project: null } : null;
  const project = published.find((candidate) => candidate.slug === slug);
  return project ? { owner, project } : null;
}

/**
 * Who is looking, from the persona cookie (the Studio's signed-in student until M4): null for
 * the owner (their own views are never counted), "student" for another student, "anonymous"
 * without one. No cookie is never read as the owner. The client can never claim "brand".
 */
export function viewerKindOf(t: Tables, owner: Profile, personaUsername: string | null | undefined): ViewerKind | null {
  if (!personaUsername) return "anonymous";
  if (personaUsername === owner.username) return null;
  return t.profiles.some((profile) => profile.username === personaUsername) ? "student" : "anonymous";
}

export interface NewEvent {
  owner_id: UUID;
  project_id: UUID | null;
  type: EventType;
  source: EventSource | null;
  viewer_kind: ViewerKind;
}

/** Inserts one event, numbered after the last, dated now. Returns its id. */
export function appendEvent(t: Tables, event: NewEvent, now: Timestamp): number {
  const id = t.events.reduce((max, row) => Math.max(max, row.id), 0) + 1;
  t.events.push({
    id,
    owner_id: event.owner_id,
    project_id: event.project_id,
    type: event.type,
    source: event.source,
    viewer_kind: event.viewer_kind,
    viewer_meta: null,
    duration_ms: null,
    stage_ms: null,
    created_at: now,
  });
  return id;
}

const clampMs = (value: number, max: number) => (Number.isFinite(value) ? Math.min(max, Math.max(0, Math.round(value))) : 0);

/**
 * A page view's visible time, and per chapter, as its leave reports them. Leaves are sent more
 * than once (each time the page is hidden), with running totals, so every value keeps the
 * larger of what it has and what came. Views only; an unknown id or another type is left alone.
 * Returns whether a view was updated.
 */
export function setVisitTimes(t: Tables, eventId: number, durationMs: number, chapters: Record<StageKey, number> | undefined): boolean {
  const event = t.events.find((row) => row.id === eventId);
  if (!event || event.type !== "view") return false;
  event.duration_ms = Math.max(event.duration_ms ?? 0, clampMs(durationMs, MAX_VISIT_MS));
  if (chapters && event.project_id !== null) {
    const times: Record<StageKey, number> = { ...(event.stage_ms ?? {}) };
    for (const [stage, ms] of Object.entries(chapters)) {
      if (!/^[a-z0-9_]{1,40}$/.test(stage)) continue;
      if (!(stage in times) && Object.keys(times).length >= MAX_CHAPTERS) continue;
      times[stage] = Math.max(times[stage] ?? 0, clampMs(ms, MAX_CHAPTER_MS));
    }
    event.stage_ms = Object.keys(times).length > 0 ? times : null;
  }
  return true;
}

/** Drops events older than EVENT_RETENTION_DAYS. Returns how many went. */
export function pruneEvents(t: Tables, now: Date): number {
  const cutoff = now.getTime() - EVENT_RETENTION_DAYS * 86_400_000;
  const before = t.events.length;
  t.events = t.events.filter((event) => {
    const at = Date.parse(event.created_at);
    return Number.isNaN(at) || at >= cutoff;
  });
  return before - t.events.length;
}

/** /dev's "Clear recorded visits": every event goes. Returns how many there were. */
export function clearEvents(t: Tables): number {
  const count = t.events.length;
  t.events = [];
  return count;
}

/** Events of one student, for the screens that count them. */
export function eventsOf(t: Tables, ownerId: UUID): AppEvent[] {
  return t.events.filter((event) => event.owner_id === ownerId);
}
