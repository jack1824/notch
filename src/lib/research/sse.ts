import type { ResearchEvent } from "./types";

// Server-sent events for a research run (the research judge report §5): POST /api/ai/research
// answers text/event-stream, read with fetch (EventSource cannot POST). Each event is one JSON
// object on one data line, with its type also as the event name. The stream opens with about
// 1 KB of comment, because Safari holds a stream back until 1,024 bytes have arrived, and a
// ": ping" comment every 10 s keeps proxies from closing it. Browser-safe: the drawer's hook
// parses with the same code.

export const PING_MS = 10_000;

/** About 1 KB of comment, sent first. */
export const SSE_PADDING = `: ${" ".repeat(1024)}\n\n`;

export const SSE_PING = ": ping\n\n";

export function encodeEvent(event: ResearchEvent): string {
  // JSON never contains a raw line break, so one data line holds the whole event.
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

const TYPES = new Set(["run", "plan", "source", "resources", "yours", "reading", "queued", "writing", "answer", "places", "done", "error"]);

/**
 * The events in a buffer of stream text, and what is left over (an event still arriving).
 * Comments, pings and lines that are not a known event are skipped.
 */
export function parseEvents(buffer: string): { events: ResearchEvent[]; rest: string } {
  const normalized = buffer.replace(/\r\n?/g, "\n");
  const blocks = normalized.split("\n\n");
  const rest = blocks.pop() ?? "";
  const events: ResearchEvent[] = [];
  for (const block of blocks) {
    const data = block
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).replace(/^ /, ""))
      .join("\n");
    if (!data) continue;
    try {
      const value = JSON.parse(data) as { type?: unknown };
      if (value && typeof value === "object" && typeof value.type === "string" && TYPES.has(value.type)) events.push(value as ResearchEvent);
    } catch {
      // A malformed event is skipped; the snapshot path catches up.
    }
  }
  return { events, rest };
}
