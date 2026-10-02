import { afterEach, describe, expect, it, vi } from "vitest";
import type { ResearchAnswer, ResearchEvent, ResearchSnapshot } from "@/lib/research/types";
import { INITIAL, LAST_RUN_MS, readLastRun, reduce, type ResearchState } from "./useResearchStream";

function play(events: ResearchEvent[], start: ResearchState = reduce(INITIAL, { type: "start", question: "ajrakh", scope: "all" })): ResearchState {
  return events.reduce((state, event) => reduce(state, { type: "event", event }), start);
}

describe("the research stream's state", () => {
  it("moves through planning, searching, reading and writing to done", () => {
    let state = reduce(INITIAL, { type: "start", question: "ajrakh", scope: "images" });
    expect(state).toMatchObject({ phase: "starting", question: "ajrakh", scope: "images" });
    state = play([{ type: "run", runId: "r1", question: "ajrakh", scope: "images", projectId: "p", stage: "research", stageLabel: "Research and craft study" }], state);
    expect(state).toMatchObject({ phase: "planning", runId: "r1", stageLabel: "Research and craft study" });
    state = play([{ type: "plan", restated: "Ajrakh", terms: ["ajrakh"], clarify: null, sources: [{ id: "vam", label: "V&A" }], by: "model" }], state);
    expect(state.phase).toBe("searching");
    state = play(
      [
        { type: "source", report: { source: "vam", label: "V&A", status: "ok", count: 2, ms: 10 } },
        { type: "source", report: { source: "vam", label: "V&A", status: "ok", count: 3, ms: 12 } },
        { type: "reading", done: 1, total: 4, title: "Test", publisher: "V&A" },
        { type: "writing", passages: 7 },
      ],
      state,
    );
    expect(state.reports).toHaveLength(1);
    expect(state).toMatchObject({ phase: "writing", passages: 7, reading: { done: 1, total: 4 } });
    state = play([{ type: "done", status: "complete", counted: true, summary: "s", allowanceLeft: 61, skipped: null, notice: null }], state);
    expect(state.phase).toBe("done");
  });

  it("keeps streamed cards once each", () => {
    const draft = { ref: "met:1" } as never;
    const state = play([
      { type: "resources", op: "add", resources: [draft] },
      { type: "resources", op: "add", resources: [draft] },
    ]);
    expect(state.drafts).toHaveLength(1);
  });

  it("catches up from a stored run after a dropped stream", () => {
    const snapshot: ResearchSnapshot = {
      runId: "r1",
      question: "ajrakh",
      scope: "all",
      projectId: "p",
      stage: "research",
      stageLabel: "Research and craft study",
      status: "resources_only",
      plan: { restated: "Ajrakh", topic: "ajrakh", mustTerms: ["ajrakh", "ajrak"], expandTerms: ["indigo"], clarify: null, by: "code" },
      resources: [],
      sources: [],
      outcome: { written: null, places: [], yours: [], skipped: "off", notice: "Resources only.", summary: "Found 0 resources" },
      counted: false,
      createdAt: "2026-10-03T00:00:00Z",
    };
    let state = reduce(play([]), { type: "reconnecting" });
    expect(state.phase).toBe("reconnecting");
    state = reduce(state, { type: "snapshot", snapshot });
    expect(state).toMatchObject({ phase: "done", done: { status: "resources_only", notice: "Resources only.", skipped: "off" } });
    expect(state.plan?.terms).toEqual(["ajrakh", "indigo"]);
    expect(reduce(state, { type: "snapshot", snapshot: { ...snapshot, status: "running" } }).phase).toBe("reconnecting");
  });

  it("opens a stored run again (the drawer closed, another tab, a reload): nothing of the last run carries over", () => {
    const answer = { claims: [], sources: [], notFound: [], groups: [], lookCloser: [], nextQuestions: [], fromYours: [], aiActionId: "a1", cached: false } as ResearchAnswer;
    const previous = play([
      { type: "resources", op: "order", resources: [{ id: "R1" } as never] },
      { type: "answer", answer },
      { type: "done", status: "complete", counted: true, summary: "", allowanceLeft: 80, skipped: null, notice: null },
    ]);
    const opening = reduce(previous, { type: "restore", runId: "r2", question: "Test Kanchipuram silk korvai" });
    expect(opening).toMatchObject({ phase: "restoring", runId: "r2", question: "Test Kanchipuram silk korvai", resources: [], answer: null, done: null });
    const stored: ResearchSnapshot = {
      runId: "r2",
      question: "Test Kanchipuram silk korvai",
      scope: "all",
      projectId: "p",
      stage: "research",
      stageLabel: "Research and craft study",
      status: "complete",
      plan: null,
      resources: [{ id: "R1" } as never],
      sources: [],
      outcome: { written: answer, places: [], yours: [], skipped: null, notice: null, summary: "Found 1 resource" },
      counted: true,
      createdAt: "2026-10-03T00:00:00Z",
    };
    const opened = reduce(opening, { type: "snapshot", snapshot: stored });
    expect(opened).toMatchObject({ phase: "done", answer: { aiActionId: "a1" }, done: { status: "complete", counted: true, allowanceLeft: null } });
  });

  it("offers no retry for a refusal that would be refused again (the hour's searches)", () => {
    const refused = reduce(reduce(INITIAL, { type: "start", question: "ajrakh", scope: "all" }), { type: "failed", message: "That is 20 searches in the last hour.", retry: false });
    expect(refused).toMatchObject({ phase: "error", errorRetry: false });
    expect(reduce(INITIAL, { type: "failed", message: "That did not work. Try again." }).errorRetry).toBe(true);
    expect(reduce(refused, { type: "start", question: "ajrakh", scope: "all" }).errorRetry).toBe(true);
  });

  it("keeps the cards while Get the answer writes", () => {
    const done = play([{ type: "done", status: "partial", counted: false, summary: "", allowanceLeft: null, skipped: "busy", notice: "n" }]);
    const writing = reduce(done, { type: "start", question: "ajrakh", scope: "all", keep: { ...done, resources: [{ id: "R1" } as never] } });
    expect(writing).toMatchObject({ phase: "writing", done: null, resources: [{ id: "R1" }] });
  });
});

describe("the last run, remembered for the browser tab", () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubStorage(entries: Record<string, string>) {
    vi.stubGlobal("window", { sessionStorage: { getItem: (key: string) => entries[key] ?? null, setItem: () => undefined, removeItem: () => undefined } });
  }

  it("is opened again for its project and stage, not after half a day", () => {
    const at = Date.UTC(2026, 9, 3, 10);
    stubStorage({ "notch-research-last:p1:research": JSON.stringify({ runId: "r1", question: "Test ajrakh", at }) });
    expect(readLastRun("p1", "research", at + 1000)).toEqual({ runId: "r1", question: "Test ajrakh", at });
    expect(readLastRun("p1", null, at + 1000)).toBeNull();
    expect(readLastRun("p2", "research", at + 1000)).toBeNull();
    expect(readLastRun("p1", "research", at + LAST_RUN_MS + 1)).toBeNull();
  });

  it("is simply not there when storage is blocked", () => {
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
      },
    });
    expect(readLastRun("p1", "research")).toBeNull();
  });
});
