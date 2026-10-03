import "server-only";

import type { StageKey } from "../types";
import { writeTables } from "./db";
import { appendEvent, pruneEvents, setVisitTimes, type NewEvent } from "./edits-events";

// Writing events (the event route's saves, src/app/api/events/route.ts): through the store's
// write queue like every other change, each write also dropping events past their retention
// (pruneEvents). Never revalidates: Front Row and Today read the store on each request.

/** Inserts one event now. Returns its id. */
export function recordEvent(event: NewEvent): Promise<number> {
  const now = new Date();
  return writeTables((t) => {
    pruneEvents(t, now);
    return appendEvent(t, event, now.toISOString());
  });
}

/** Adds a page view's visible time and chapter times (running totals; the larger value wins). */
export function recordLeave(eventId: number, durationMs: number, chapters: Record<StageKey, number> | undefined): Promise<boolean> {
  return writeTables((t) => setVisitTimes(t, eventId, durationMs, chapters));
}
