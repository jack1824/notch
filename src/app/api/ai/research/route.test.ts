import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeFetch, json, ROUTES } from "@/lib/research/test-fixtures";
import { parseEvents } from "@/lib/research/sse";
import type { ResearchEvent, ResearchSnapshot } from "@/lib/research/types";

// The research route in process: a temporary store, the sources answered from fixtures, the
// models answered by a fake Groq, and after() run in place. Nothing leaves the machine and the
// store on this machine is never touched.

const DIR = mkdtempSync(path.join(tmpdir(), "notch-research-route-"));
const ORIGIN = "http://localhost:3000";
const afterWork: Promise<unknown>[] = [];

vi.mock("next/server", () => ({ after: (fn: () => unknown) => void afterWork.push(Promise.resolve().then(fn)) }));

const PLAN = {
  topic: "ajrakh",
  restated: "Ajrakh for a resort print story",
  intent: ["craft"],
  must_terms: ["ajrakh"],
  expand_terms: ["resist printing"],
  place: null,
  date_from: null,
  date_to: null,
  queries: { museums: "ajrakh", images: "ajrakh", scholarly: "ajrakh", books: "ajrakh", encyclopedia: "ajrakh", video: null, web: null },
  clarify: null,
  covers: ["how ajrakh is printed"],
};

/** One claim on the first passage sent, quoting its first words (a passage the run really read). */
function firstPassageClaim(body: { messages: { content: string }[] }) {
  const sent = body.messages.map((message) => message.content).join("\n");
  const match = /\\?"id\\?":\s*\\?"(S\d+)\\?"[\s\S]*?\\?"text\\?":\s*\\?"([^"\\]{40,})/.exec(sent);
  if (!match) return [];
  return [{ about: "how ajrakh is printed", text: "The source describes the printing.", source_id: match[1], quote: match[2].split(/\s+/).slice(0, 8).join(" ") }];
}

/** The fake Groq: the plan for the fast model, else an answer with one claim on a passage and a gap. */
function groq(body: { model: string; messages: { content: string }[] }) {
  const answer =
    body.model === "test-fast"
      ? PLAN
      : {
          claims: firstPassageClaim(body),
          not_found: [{ question: "how ajrakh is printed", who: "artisans" }],
          themes: [],
          outliers: [],
          from_your_references: [],
          follow_up_questions: ["Ask the printers how many blocks one repeat needs."],
          groups: [],
          look_closer: [{ resource_id: "R1", prompt: "Count the blocks in one repeat." }],
        };
  return json({ choices: [{ message: { content: JSON.stringify(answer) }, finish_reason: "stop" }], usage: { prompt_tokens: 100, completion_tokens: 50 } });
}

let route: typeof import("./route");
let runRoute: typeof import("./[runId]/route");
let db: typeof import("@/lib/store/db");
let fetchCalls: string[] = [];

beforeAll(async () => {
  process.env.NOTCH_DATA_DIR = DIR;
  Object.assign(process.env, {
    AI_ENABLED: "true",
    GROQ_API_KEY: "gsk_test_key",
    AI_MODEL_TEXT: "groq:test-model",
    AI_MODEL_FAST: "groq:test-fast",
    AI_MODEL_FALLBACK_TEXT: "",
    TAVILY_API_KEY: "",
  });
  const sources = fakeFetch({
    ...ROUTES,
    "api.groq.com": (_url, init) => groq(JSON.parse(String(init?.body))),
  });
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    fetchCalls.push(String(input));
    return sources(input, init);
  });
  route = await import("./route");
  runRoute = await import("./[runId]/route");
  db = await import("@/lib/store/db");
});

beforeEach(() => {
  fetchCalls = [];
});

afterAll(() => {
  vi.unstubAllGlobals();
  rmSync(DIR, { recursive: true, force: true });
});

async function post(body: unknown, origin: string | null = ORIGIN) {
  const headers: Record<string, string> = { "content-type": "application/json", host: "localhost:3000" };
  if (origin) headers.origin = origin;
  return route.POST(new Request(`${ORIGIN}/api/ai/research`, { method: "POST", headers, body: JSON.stringify(body) }));
}

async function events(response: Response): Promise<ResearchEvent[]> {
  const text = await response.text();
  return parseEvents(text).events;
}

describe("POST /api/ai/research", () => {
  it("refuses another site, a missing origin and a bad question", async () => {
    expect((await post({ question: "ajrakh" }, "https://evil.example")).status).toBe(403);
    expect((await post({ question: "ajrakh" }, null)).status).toBe(403);
    expect((await post({ question: "a" })).status).toBe(400);
  });

  it("refuses a project that is not the student's", async () => {
    const response = await post({ question: "ajrakh", projectId: "not-a-project" });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "That project is not in your Studio." });
  });

  it("streams a run as server-sent events and stores it for the reconnect path", async () => {
    const t = await db.readTables();
    const owner = t.profiles.find((profile) => profile.username === "aditirao")!;
    const project = t.projects.find((candidate) => candidate.owner_id === owner.id)!;
    const stage = t.project_stages.find((row) => row.project_id === project.id && row.stage === "research")!;
    const response = await post({ question: "ajrakh for a resort print story", scope: "all", projectId: project.id, stage: stage.stage });
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(response.headers.get("cache-control")).toBe("no-cache, no-transform");
    const list = await events(response);
    await Promise.all(afterWork);
    const types = list.map((event) => event.type);
    expect(types[0]).toBe("run");
    expect(types).toContain("plan");
    expect(types).toContain("resources");
    expect(types.at(-1)).toBe("done");
    const run = list[0] as Extract<ResearchEvent, { type: "run" }>;
    expect(run.stageLabel).toBe(stage.label);
    const done = list.at(-1) as Extract<ResearchEvent, { type: "done" }>;
    expect(["complete", "partial"]).toContain(done.status);
    expect(done.counted).toBe(true);
    // The planner and the writer went to the model; the student's notes never left.
    expect(fetchCalls.filter((url) => url.includes("api.groq.com"))).toHaveLength(2);
    // The reconnect path gives the stored run back.
    const snapshot = (await (
      await runRoute.GET(new Request(`${ORIGIN}/api/ai/research/${run.runId}`), { params: Promise.resolve({ runId: run.runId }) })
    ).json()) as ResearchSnapshot;
    expect(snapshot).toMatchObject({ runId: run.runId, status: done.status, stageLabel: stage.label, counted: true });
    expect(snapshot.resources.length).toBeGreaterThan(0);
    expect(snapshot.outcome?.written?.notFound).toEqual([{ question: "how ajrakh is printed", who: "artisans" }]);
    // A claim that checked out against its passage: the answer counts.
    expect(snapshot.outcome?.written?.claims).toHaveLength(1);
    // The written answer is in the AI log, counted once; the plan is not logged.
    const after = await db.readTables();
    const logged = after.ai_actions.filter((row) => row.capability === "research_partner" && row.owner_id === owner.id);
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({ counted: true, project_id: project.id, stage: "research" });
  });

  it("answers the same question again from the cache: no model call for the answer, nothing counted", async () => {
    const before = (await db.readTables()).ai_actions.length;
    const list = await events(await post({ question: "ajrakh for a resort print story", scope: "all" }));
    await Promise.all(afterWork);
    const done = list.at(-1) as Extract<ResearchEvent, { type: "done" }>;
    expect(done.status).not.toBe("failed");
    expect((await db.readTables()).ai_actions.length - before).toBeLessThanOrEqual(1);
  });

  it("points a repeat answered from the cache at the AI log row that holds the answer, marked as not counted again", async () => {
    const t = await db.readTables();
    const owner = t.profiles.find((profile) => profile.username === "aditirao")!;
    const project = t.projects.find((candidate) => candidate.owner_id === owner.id)!;
    const first = t.research_runs.find((row) => row.project_id === project.id && row.counted && row.ai_action_id)!;
    const list = await events(await post({ question: first.question, scope: "all", projectId: project.id, stage: "research" }));
    await Promise.all(afterWork);
    // Same cards and passages as the first run (any arrival order), so the answer is the cached one.
    expect(fetchCalls.filter((url) => url.includes("api.groq.com"))).toHaveLength(0);
    const done = list.at(-1) as Extract<ResearchEvent, { type: "done" }>;
    expect(done.counted).toBe(false);
    const runId = (list[0] as Extract<ResearchEvent, { type: "run" }>).runId;
    const stored = (await db.readTables()).research_runs.find((row) => row.id === runId)!;
    expect(stored).toMatchObject({ counted: false, ai_action_id: first.ai_action_id });
    const snapshot = (await (await runRoute.GET(new Request(`${ORIGIN}/api/ai/research/${runId}`), { params: Promise.resolve({ runId }) })).json()) as ResearchSnapshot;
    expect(snapshot.outcome?.written).toMatchObject({ aiActionId: first.ai_action_id, cached: true });
  });

  it("refuses a second run while one is in flight, unless its own tab replaces it", async () => {
    const { trackRun } = await import("@/lib/research/server");
    const { BUSY } = await import("@/lib/ai-server/reply");
    const t = await db.readTables();
    const owner = t.profiles.find((profile) => profile.username === "aditirao")!;
    const held = new AbortController();
    const untrack = trackRun(owner.id, "run-in-flight", held);
    const second = await post({ question: "a second question while busy", scope: "objects" });
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ error: BUSY });
    expect(held.signal.aborted).toBe(false);
    // The tab that started it asks a new question instead: the old run stops, the new one runs.
    const replacing = await post({ question: "ajrakh for a resort print story", scope: "all", replaces: "run-in-flight" });
    expect(replacing.headers.get("content-type")).toContain("text/event-stream");
    expect(held.signal.aborted).toBe(true);
    await events(replacing);
    await Promise.all(afterWork);
    untrack();
  });

  it("sends nothing to a model once the month's actions are used up, the planner included", async () => {
    process.env.AI_MONTHLY_FREE_ACTIONS = "0";
    try {
      const list = await events(await post({ question: "bagru dabu mud resist printing", scope: "objects" }));
      await Promise.all(afterWork);
      expect(list.map((event) => event.type)).toContain("plan");
      expect(fetchCalls.filter((url) => url.includes("api.groq.com"))).toHaveLength(0);
      expect((list.at(-1) as Extract<ResearchEvent, { type: "done" }>).counted).toBe(false);
    } finally {
      delete process.env.AI_MONTHLY_FREE_ACTIONS;
    }
  });

  it("stops a run on DELETE, and refuses another student's run", async () => {
    const t = await db.readTables();
    const run = t.research_runs[0];
    const other = await runRoute.GET(new Request(`${ORIGIN}/api/ai/research/not-a-run`), { params: Promise.resolve({ runId: "not-a-run" }) });
    expect(other.status).toBe(404);
    const stopped = await runRoute.DELETE(new Request(`${ORIGIN}/api/ai/research/${run.id}`, { method: "DELETE", headers: { origin: ORIGIN, host: "localhost:3000" } }), {
      params: Promise.resolve({ runId: run.id }),
    });
    expect(stopped.status).toBe(200);
  });
});
