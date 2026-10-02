import { describe, expect, it } from "vitest";
import { encodeEvent, parseEvents, SSE_PADDING, SSE_PING } from "./sse";
import type { ResearchEvent } from "./types";

describe("server-sent events", () => {
  it("open with about 1 KB of comment and round-trip every event", () => {
    expect(SSE_PADDING.length).toBeGreaterThanOrEqual(1024);
    const events: ResearchEvent[] = [
      { type: "run", runId: "r1", question: "ajrakh\nprint", scope: "all", projectId: null, stage: null, stageLabel: null },
      { type: "source", report: { source: "vam", label: "V&A", status: "ok", count: 6, ms: 300 } },
      { type: "done", status: "complete", counted: true, summary: "Answered", allowanceLeft: 61, skipped: null, notice: null },
    ];
    const stream = SSE_PADDING + events.map(encodeEvent).join(SSE_PING);
    expect(parseEvents(stream)).toEqual({ events, rest: "" });
  });

  it("keeps a half-arrived event for the next chunk, and skips junk", () => {
    const full = encodeEvent({ type: "writing", passages: 9 });
    const { events, rest } = parseEvents(`data: not json\n\n${full.slice(0, 10)}`);
    expect(events).toEqual([]);
    expect(parseEvents(rest + full.slice(10)).events).toEqual([{ type: "writing", passages: 9 }]);
    expect(parseEvents('data: {"type":"hack"}\n\n').events).toEqual([]);
  });
});
