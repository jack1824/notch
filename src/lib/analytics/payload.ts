import * as z from "zod";
import { isValidUsername } from "../constants";

// What the visit tracker posts to POST /api/events (docs/DATA_MODEL.md, "How events are
// recorded"): JSON in a text/plain body (CORS-safelisted, so navigator.sendBeacon works), at
// most MAX_EVENT_BODY bytes. A view names the portfolio (u) and the project page (p, null for
// the portfolio home), the visit's source (s, on the landing view only) and a key per page
// view (k); a leave sends the visible time on that page view (d) and per chapter (c).

export const MAX_EVENT_BODY = 2048;

/** The longest a page view is timed (2 h) and a chapter (30 min), in ms. */
export const MAX_VISIT_MS = 7_200_000;
export const MAX_CHAPTER_MS = 1_800_000;
export const MAX_CHAPTERS = 20;

const Username = z.string().max(30).refine(isValidUsername);
const Slug = z.string().regex(/^[a-z0-9-]{1,120}$/);
const Key = z.string().min(8).max(64).regex(/^[A-Za-z0-9-]+$/);
const Source = z.enum(["instagram", "qr", "linkedin", "search", "other", "direct"]);
const StageKey = z.string().regex(/^[a-z0-9_]{1,40}$/);

const Hit = z.object({
  u: Username,
  p: Slug.nullable(),
  s: Source.nullable(),
  k: Key,
});

export const EventPayload = z.discriminatedUnion("t", [
  Hit.extend({ t: z.literal("view") }),
  Hit.extend({ t: z.literal("pdf_download") }),
  Hit.extend({ t: z.literal("contact_click") }),
  z.object({
    t: z.literal("leave"),
    k: Key,
    d: z.number().int().min(0).max(MAX_VISIT_MS),
    c: z
      .record(StageKey, z.number().int().min(0).max(MAX_CHAPTER_MS))
      .refine((chapters) => Object.keys(chapters).length <= MAX_CHAPTERS)
      .optional(),
  }),
]);

export type EventPayload = z.infer<typeof EventPayload>;

/** The payload in a body, or null when it is not one. */
export function parseEventPayload(body: string): EventPayload | null {
  if (body.length > MAX_EVENT_BODY) return null;
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return null;
  }
  const result = EventPayload.safeParse(json);
  return result.success ? result.data : null;
}
