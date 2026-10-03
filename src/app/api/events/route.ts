import type { NextRequest } from "next/server";
import { isBot } from "@/lib/analytics/bots";
import { addressOf, EventGuard, fromOwnPage } from "@/lib/analytics/guard";
import { MAX_EVENT_BODY, parseEventPayload } from "@/lib/analytics/payload";
import { PERSONA_COOKIE } from "@/lib/data/persona";
import { readTables } from "@/lib/store/db";
import { eventTarget, viewerKindOf } from "@/lib/store/edits-events";
import { recordEvent, recordLeave } from "@/lib/store/events";

// POST /api/events: the public pages' visit tracker records views, Download PDF and Get in
// touch clicks, and the time spent on a page (docs/DATA_MODEL.md, "How events are recorded").
// No visitor cookie and no stored address: a salted in-memory hash (EventGuard) only rate
// limits and dedupes. Bots, Do Not Track and Global Privacy Control are honoured by recording
// nothing, and the owner's own views (their persona cookie) are never counted. Every accepted
// or ignored post answers 204 with no body and no cookie; only a post from another site (403),
// an oversized body (413) or a malformed one (400) answers otherwise.

const guard: EventGuard = ((globalThis as { __notchEventGuard?: EventGuard }).__notchEventGuard ??= new EventGuard());

function answer(status: number): Response {
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest): Promise<Response> {
  if (!fromOwnPage(request)) return answer(403);
  if (Number(request.headers.get("content-length") ?? "0") > MAX_EVENT_BODY) return answer(413);
  const body = await request.text().catch(() => null);
  if (body === null) return answer(400);
  if (body.length > MAX_EVENT_BODY) return answer(413);
  const payload = parseEventPayload(body);
  if (!payload) return answer(400);

  const userAgent = request.headers.get("user-agent") ?? "";
  if (isBot(userAgent)) return answer(204);
  if (request.headers.get("dnt") === "1" || request.headers.get("sec-gpc") === "1") return answer(204);
  const visitor = guard.visitor(addressOf(request), userAgent);
  if (!guard.allow(visitor)) return answer(204);

  try {
    if (payload.t === "leave") {
      const visit = guard.visitOf(payload.k);
      if (visit) await recordLeave(visit.eventId, payload.d, payload.c);
      return answer(204);
    }

    const t = await readTables();
    const target = eventTarget(t, payload.u, payload.p);
    if (!target) return answer(204);
    const viewer = viewerKindOf(t, target.owner, request.cookies.get(PERSONA_COOKIE)?.value);
    if (viewer === null) return answer(204);
    const projectId = target.project?.id ?? null;

    if (payload.t === "view") {
      const seen = guard.recentView(visitor, target.owner.id, projectId);
      if (seen !== null) {
        // The same visitor on the same page within 30 minutes: one view, whose leave still counts.
        guard.rememberVisit(payload.k, { eventId: seen, ownerId: target.owner.id });
        return answer(204);
      }
      const id = await recordEvent({ owner_id: target.owner.id, project_id: projectId, type: "view", source: payload.s, viewer_kind: viewer });
      guard.rememberView(visitor, target.owner.id, projectId, id);
      guard.rememberVisit(payload.k, { eventId: id, ownerId: target.owner.id });
      return answer(204);
    }

    if (guard.repeatedClick(payload.k, payload.t)) return answer(204);
    await recordEvent({ owner_id: target.owner.id, project_id: projectId, type: payload.t, source: payload.s, viewer_kind: viewer });
  } catch (error) {
    // A visit that could not be recorded is not the visitor's problem.
    console.error(error);
  }
  return answer(204);
}
