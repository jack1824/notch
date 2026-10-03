import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ID } from "@/lib/mock";
import { SHOWCASE_ID } from "@/lib/mock/showcase";

// The Assistant's routes end to end on a store in a temporary folder, as the default student
// (Aditi; no request cookie), with the providers replaced by a fake fetch: the checks before
// anything is spent, the cache, the allowance, the rate, the log, the mock-jury session and
// its uncounted feedback turns. No real provider is called.

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const ORIGIN = "http://localhost:3000";
const ENV = {
  AI_ENABLED: "true",
  GROQ_API_KEY: "gsk_test_key_123",
  AI_MODEL_TEXT: "groq:openai/gpt-oss-120b",
  AI_MODEL_FAST: "groq:openai/gpt-oss-20b",
  AI_MODEL_FALLBACK_TEXT: "",
  AI_MONTHLY_FREE_ACTIONS: "100",
  AI_RATE_PER_MINUTE: "50",
  AI_CACHE_DAYS: "7",
};

const DRAFT = {
  draft: "I kept to four natural dyes so the Bagru printers could reproduce every print.",
  based_on: [{ kind: "stage", ref: "mood", quote: "I kept to four natural dyes" }],
  gaps: ["Which wash test results can you share?"],
  placeholders_kept: [],
};

const QUESTIONS = {
  questions: [
    ...["Tell us about your collection in one minute.", "Why khadi?"].map((text) => ({ level: "warm_up", text, covers: "The theme and the material, briefly.", grounded_in: [] })),
    ...["Where did the palette come from?", "How did the printers change your designs?", "What did the dye tests show?", "Who is this for?"].map((text) => ({
      level: "core",
      text,
      covers: "A concrete decision and why it was made.",
      grounded_in: [],
    })),
    ...["What makes this sustainable, honestly?", "What would you change?"].map((text) => ({ level: "hard", text, covers: "Real process choices and their limits.", grounded_in: [] })),
  ],
};

const FEEDBACK = { strong: "You named a specific process change.", missing: "Say what you would do differently.", follow_up: null };

type Answer = { status?: number; body?: unknown; wait?: Promise<void> };

let dir: string;
let calls: { model: string; schema: string }[] = [];
let answers: Answer[] = [];
let db: typeof import("@/lib/store/db");
let writing: typeof import("./writing/route");
let brief: typeof import("./brief_decoder/route");
let jury: typeof import("./mock_jury/route");
let allowance: typeof import("./allowance/route");
let provocations: typeof import("./provocations/route");
let critic: typeof import("./range_critic/route");
let checker: typeof import("./technical_checker/route");
let palettes: typeof import("./palette_suggestions/route");

/** The fake provider: answers in order from `answers`, else by the schema asked for. */
const fakeFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
  const body = JSON.parse(String(init?.body)) as { model: string; response_format: { json_schema: { name: string } } };
  const schema = body.response_format.json_schema.name;
  calls.push({ model: body.model, schema });
  const next = answers.shift();
  if (next?.wait) await next.wait;
  if (next?.status && next.status !== 200) return new Response(JSON.stringify({ error: { message: "down" } }), { status: next.status });
  const content =
    next?.body ?? (schema === "writing" ? DRAFT : schema === "mock_jury" && body.model === "openai/gpt-oss-20b" ? FEEDBACK : schema === "mock_jury" ? QUESTIONS : {});
  return Response.json({
    choices: [{ message: { content: JSON.stringify(content) }, finish_reason: "stop" }],
    usage: { prompt_tokens: 1200, completion_tokens: 300, completion_tokens_details: { reasoning_tokens: 50 } },
  });
});

function post(url: string, body: unknown, headers: Record<string, string> = { origin: ORIGIN, "sec-fetch-site": "same-origin" }) {
  return new Request(`${ORIGIN}${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", host: "localhost:3000", ...headers } });
}

async function json(response: Response) {
  return (await response.json()) as Record<string, unknown> & { ok: boolean; failure?: string; message?: string; actionId?: string; allowance?: { left: number; used: number } };
}

const rows = async () => (await db.readTables()).ai_actions;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "notch-ai-routes-"));
  process.env.NOTCH_DATA_DIR = dir;
  db = await import("@/lib/store/db");
  writing = await import("./writing/route");
  brief = await import("./brief_decoder/route");
  jury = await import("./mock_jury/route");
  allowance = await import("./allowance/route");
  provocations = await import("./provocations/route");
  critic = await import("./range_critic/route");
  checker = await import("./technical_checker/route");
  palettes = await import("./palette_suggestions/route");
  vi.stubGlobal("fetch", fakeFetch);
});

afterAll(async () => {
  vi.unstubAllGlobals();
  delete process.env.NOTCH_DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

beforeEach(async () => {
  calls = [];
  answers = [];
  Object.assign(process.env, ENV);
  await db.resetStore();
});

describe("Assistant routes: before anything is spent", () => {
  it("refuses a request from another site, or with no Origin at all", async () => {
    const body = { projectId: ID.project.monsoon, stage: "mood", target: "caption" };
    expect((await writing.POST(post("/api/ai/writing", body, { origin: "https://evil.example", "sec-fetch-site": "cross-site" }))).status).toBe(403);
    expect((await writing.POST(post("/api/ai/writing", body, {}))).status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it("refuses a body it does not know", async () => {
    const response = await writing.POST(post("/api/ai/writing", { projectId: ID.project.monsoon, target: "novel" }));
    expect(response.status).toBe(400);
    expect(await json(response)).toMatchObject({ ok: false, failure: "bad_request" });
  });

  it("says the Assistant is off when AI_ENABLED is not true, and sends nothing", async () => {
    process.env.AI_ENABLED = "false";
    const response = await writing.POST(post("/api/ai/writing", { projectId: ID.project.monsoon, stage: "mood", target: "caption" }));
    expect(response.status).toBe(503);
    expect(await json(response)).toMatchObject({ ok: false, failure: "off", allowance: { on: false } });
    expect(calls).toHaveLength(0);
  });

  it("refuses another student's project", async () => {
    const response = await writing.POST(post("/api/ai/writing", { projectId: SHOWCASE_ID.project.kabirIndigo, stage: null, target: "caption" }));
    expect(response.status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it("asks for a brief before decoding one, without a call", async () => {
    await db.writeTables((t) => {
      const stage = t.project_stages.find((row) => row.project_id === ID.project.monsoon && row.stage === "brief")!;
      stage.body = "Too short.";
    });
    const response = await brief.POST(post("/api/ai/brief_decoder", { projectId: ID.project.monsoon, stage: "brief" }));
    expect(response.status).toBe(422);
    expect(await json(response)).toMatchObject({ failure: "needs_input", message: "Write or paste your brief in the Brief stage first, then decode it." });
    expect(calls).toHaveLength(0);
  });
});

describe("Assistant routes: a writing draft", () => {
  it("drafts from her notes, logs one counted row and answers the allowance after it", async () => {
    const response = await writing.POST(post("/api/ai/writing", { projectId: ID.project.monsoon, stage: "mood", target: "caption" }));
    const reply = await json(response);
    expect(response.status).toBe(200);
    expect(reply).toMatchObject({ ok: true, cached: false, output: { draft: DRAFT.draft }, allowance: { used: 1, left: 99 } });
    expect(calls).toEqual([{ model: "openai/gpt-oss-120b", schema: "writing" }]);
    const logged = await rows();
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({ id: reply.actionId, capability: "writing", stage: "mood", status: "ok", counted: true, project_id: ID.project.monsoon });
  });

  it("answers the same request again from its row: no call, no new row, not counted", async () => {
    const body = { projectId: ID.project.monsoon, stage: "mood", target: "caption" };
    const first = await json(await writing.POST(post("/api/ai/writing", body)));
    const again = await json(await writing.POST(post("/api/ai/writing", body)));
    expect(again).toMatchObject({ ok: true, cached: true, actionId: first.actionId, allowance: { used: 1 } });
    expect(calls).toHaveLength(1);
    expect(await rows()).toHaveLength(1);
  });

  it("says try again when the provider is down, logs the failure uncounted and keeps the allowance", async () => {
    answers = [{ status: 503 }, { status: 503 }];
    const response = await writing.POST(post("/api/ai/writing", { projectId: ID.project.monsoon, stage: "mood", target: "bio" }));
    expect(response.status).toBe(502);
    expect(await json(response)).toMatchObject({ ok: false, failure: "unavailable", message: "That did not work. Try again.", allowance: { used: 0 } });
    expect(await rows()).toEqual([expect.objectContaining({ status: "failed", counted: false, output: null })]);
  });

  it("stops at the month's allowance with the day it comes back", async () => {
    process.env.AI_MONTHLY_FREE_ACTIONS = "1";
    await writing.POST(post("/api/ai/writing", { projectId: ID.project.monsoon, stage: "mood", target: "caption" }));
    const response = await writing.POST(post("/api/ai/writing", { projectId: ID.project.monsoon, stage: "mood", target: "bio" }));
    expect(response.status).toBe(429);
    const reply = await json(response);
    expect(reply).toMatchObject({ ok: false, failure: "allowance_used", allowance: { left: 0 } });
    expect(reply.message).toMatch(/^You have used this month's 1 Assistant actions\. They reset on \d{1,2} [A-Z][a-z]+\.$/);
    expect(calls).toHaveLength(1);
  });

  it("asks her to wait past the per-minute rate", async () => {
    process.env.AI_RATE_PER_MINUTE = "1";
    await writing.POST(post("/api/ai/writing", { projectId: ID.project.monsoon, stage: "mood", target: "caption" }));
    const response = await writing.POST(post("/api/ai/writing", { projectId: ID.project.monsoon, stage: "mood", target: "bio" }));
    expect(response.status).toBe(429);
    expect(await json(response)).toMatchObject({ failure: "too_many_requests", message: "That is a lot at once. Wait a minute, then try again." });
  });

  it("runs one action per student at a time", async () => {
    let release!: () => void;
    answers = [{ wait: new Promise<void>((resolve) => (release = resolve)) }];
    const first = writing.POST(post("/api/ai/writing", { projectId: ID.project.monsoon, stage: "mood", target: "caption" }));
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    const second = await writing.POST(post("/api/ai/writing", { projectId: ID.project.monsoon, stage: "mood", target: "bio" }));
    expect(second.status).toBe(409);
    expect(await json(second)).toMatchObject({ failure: "busy" });
    release();
    expect((await first).status).toBe(200);
  });
});

describe("Assistant routes: a mock jury session", () => {
  it("counts the questions once and each feedback turn not at all, on the fast model", async () => {
    const session = await json(await jury.POST(post("/api/ai/mock_jury", { mode: "questions", projectId: ID.project.monsoon, stage: "final" })));
    expect(session).toMatchObject({ ok: true, allowance: { used: 1 } });
    const turn = await json(
      await jury.POST(post("/api/ai/mock_jury", { mode: "feedback", projectId: ID.project.monsoon, stage: "final", sessionId: session.actionId, question: 3, answer: "The printers showed me my motif was too fine." })),
    );
    expect(turn).toMatchObject({ ok: true, output: FEEDBACK, allowance: { used: 1 } });
    expect(calls.map((call) => call.model)).toEqual(["openai/gpt-oss-120b", "openai/gpt-oss-20b"]);
    const logged = await rows();
    expect(logged.map((row) => [row.summary, row.counted])).toEqual([
      ["Practice session, 8 questions", true],
      ["Practice session, feedback on answer 1", false],
    ]);
  });

  it("gives today's session back when asked again (not counted), and a new one only when asked for", async () => {
    const start = { mode: "questions", projectId: ID.project.monsoon, stage: "final" };
    const first = await json(await jury.POST(post("/api/ai/mock_jury", start)));
    await jury.POST(post("/api/ai/mock_jury", { mode: "feedback", projectId: ID.project.monsoon, stage: "final", sessionId: first.actionId, question: 0, answer: "Monsoon, in khadi." }));
    const again = await json(await jury.POST(post("/api/ai/mock_jury", start)));
    expect(again).toMatchObject({ ok: true, cached: true, actionId: first.actionId, allowance: { used: 1 } });
    const fresh = await json(await jury.POST(post("/api/ai/mock_jury", { ...start, fresh: true })));
    expect(fresh).toMatchObject({ ok: true, cached: false, allowance: { used: 2 } });
    expect(fresh.actionId).not.toBe(first.actionId);
    expect(calls.map((call) => call.model)).toEqual(["openai/gpt-oss-120b", "openai/gpt-oss-20b", "openai/gpt-oss-120b"]);
  });

  it("takes the question from the stored session and refuses a session that is not hers or a question it does not have", async () => {
    const session = await json(await jury.POST(post("/api/ai/mock_jury", { mode: "questions", projectId: ID.project.monsoon, stage: "final" })));
    const missing = await jury.POST(post("/api/ai/mock_jury", { mode: "feedback", projectId: ID.project.monsoon, sessionId: "not-a-session", question: 0, answer: "An answer." }));
    expect(missing.status).toBe(404);
    const beyond = await jury.POST(post("/api/ai/mock_jury", { mode: "feedback", projectId: ID.project.monsoon, sessionId: session.actionId, question: 11, answer: "An answer." }));
    expect(beyond.status).toBe(404);
    const empty = await jury.POST(post("/api/ai/mock_jury", { mode: "feedback", projectId: ID.project.monsoon, sessionId: session.actionId, question: 1, answer: "   " }));
    expect(empty.status).toBe(422);
    expect(calls).toHaveLength(1);
  });
});

describe("Assistant routes: provocations", () => {
  it("pushes her thinking in the stage she is in, from her own notes, and logs the action", async () => {
    answers = [
      {
        body: {
          provocations: [
            { type: "question", text: "What if the print faded the way the laterite wall does after rain?", grounded_in: ["mood"] },
            { type: "constraint", text: "What if every colorway used only two of the four dyes?", grounded_in: ["mood"] },
            { type: "combination", text: "What happens when the kolam threshold meets the Bagru flower?", grounded_in: ["motif"] },
            { type: "reversal", text: "What if the background carried the motif and the flower stayed plain?", grounded_in: [] },
            { type: "question", text: "Which of your references is closest to the monsoon sky?", grounded_in: [] },
          ],
        },
      },
    ];
    const response = await provocations.POST(post("/api/ai/provocations", { projectId: ID.project.monsoon, stage: "mood", focus: "The palette feels safe" }));
    const reply = await json(response);
    expect(response.status).toBe(200);
    expect(reply).toMatchObject({ ok: true, summary: expect.stringMatching(/^5 provocations/) });
    expect(calls).toEqual([{ model: "openai/gpt-oss-120b", schema: "provocations" }]);
    expect((await rows())[0]).toMatchObject({ capability: "provocations", stage: "mood", counted: true });
  });

  it("needs a stage", async () => {
    expect((await provocations.POST(post("/api/ai/provocations", { projectId: ID.project.monsoon }))).status).toBe(400);
  });

  it("asks for her own material first on a project with nothing in it, before any call", async () => {
    await db.writeTables((t) => {
      const project = t.projects.find((row) => row.id === ID.project.monsoon)!;
      project.palette = [];
      project.description = "";
      for (const stage of t.project_stages.filter((row) => row.project_id === project.id)) stage.body = null;
      t.project_items = t.project_items.filter((link) => link.project_id !== project.id);
    });
    const response = await provocations.POST(post("/api/ai/provocations", { projectId: ID.project.monsoon, stage: "mood" }));
    expect(response.status).toBe(422);
    expect(await json(response)).toMatchObject({ ok: false, failure: "needs_input", message: expect.stringContaining("Save a few references") });
    expect(calls).toHaveLength(0);
    expect(await rows()).toHaveLength(0);
  });
});

describe("Assistant routes: the allowance", () => {
  it("answers the month's allowance and whether the Assistant is on", async () => {
    const request = new Request(`${ORIGIN}/api/ai/allowance`, { headers: { host: "localhost:3000", "sec-fetch-site": "same-origin" } });
    const reply = await json(await allowance.GET(request));
    expect(reply).toMatchObject({ ok: true, allowance: { on: true, used: 0, left: 100, limit: 100 } });
    const elsewhere = new Request(`${ORIGIN}/api/ai/allowance`, { headers: { host: "localhost:3000", "sec-fetch-site": "cross-site", origin: "https://evil.example" } });
    expect((await allowance.GET(elsewhere)).status).toBe(403);
  });
});

describe("Assistant routes: the tool capabilities", () => {
  const LOOK = {
    name: null,
    cells: {
      top: { sketch_item_id: null, category: "Kurta", length: "knee", color: { name: "Indigo", hex: "#2E3A87" }, fabric: "Khadi", material_id: null },
      bottom: { sketch_item_id: null, category: "Pant", length: "ankle", color: null, fabric: "Khadi", material_id: null },
      dress: null,
      outerwear: null,
      accessory: null,
    },
  } as const;

  it("asks for a range plan first, then reads it and logs a Range Critic action", async () => {
    await db.writeTables((t) => {
      t.range_plans = t.range_plans.filter((plan) => plan.project_id !== ID.project.monsoon);
    });
    const empty = await critic.POST(post("/api/ai/range_critic", { projectId: ID.project.monsoon }));
    expect(empty.status).toBe(422);
    expect(calls).toHaveLength(0);
    await db.writeTables((t) => {
      const owner = t.projects.find((project) => project.id === ID.project.monsoon)!.owner_id;
      t.range_plans.push({ owner_id: owner, project_id: ID.project.monsoon, looks: [structuredClone(LOOK), structuredClone(LOOK)] as never, updated_at: new Date().toISOString() });
    });
    answers = [
      {
        body: {
          observations: [{ area: "silhouette", finding: "Both looks end at the ankle.", looks: [1, 2], suggestion: "Could one look break that line?" }],
        },
      },
    ];
    const reply = await json(await critic.POST(post("/api/ai/range_critic", { projectId: ID.project.monsoon, request: null })));
    expect(reply).toMatchObject({ ok: true, output: { observations: [{ area: "silhouette", looks: [1, 2] }] } });
    expect(calls).toEqual([{ model: "openai/gpt-oss-120b", schema: "range_critic" }]);
    const [row] = await rows();
    expect(row).toMatchObject({ capability: "range_critic", project_id: ID.project.monsoon, counted: true, status: "ok" });
  });

  it("checks the tech pack with Notch's own rules first, keeping every rule's severity", async () => {
    await db.writeTables((t) => {
      t.tech_packs = t.tech_packs.filter((pack) => pack.project_id !== ID.project.monsoon);
      t.tech_packs.push({
        id: "pack-test",
        project_id: ID.project.monsoon,
        look_name: "Look 1, the kurta",
        sizes: ["S", "M"],
        sample_size: "XL",
        measurements: [{ code: "A", name: "Bust", values: { S: 88, M: 93 }, tolerance: 1 }],
        bom: [{ item: "Khadi", details: "", qty: "2.8 m" }],
        flats: { front: null, back: null, callouts: [{ flat: "front", x: 0.5, y: 0.5, label: "A" }] },
        updated_at: new Date().toISOString(),
      });
    });
    answers = [
      {
        body: {
          explanations: [{ rule_id: "sample_size", plain_language: "The factory cuts the sample in a size you have not listed.", suggested_fix: "Make M the sample size." }],
          extra_issues: [],
          issues: [],
        },
      },
    ];
    const reply = await json(await checker.POST(post("/api/ai/technical_checker", { projectId: ID.project.monsoon, subject: "tech_pack" })));
    expect(reply.ok).toBe(true);
    const issues = (reply.output as { issues: { rule_id: string | null; severity: string; explanation: string | null }[] }).issues;
    expect(issues[0]).toMatchObject({ rule_id: "sample_size", severity: "error", explanation: expect.stringContaining("sample") });
    expect((await rows())[0]).toMatchObject({ capability: "technical_checker", counted: true });
  });

  it("checks the repeat, never the tech pack, when asked from the stage that makes repeats", async () => {
    const t = await db.readTables();
    const repeatStage = t.project_stages.find((stage) => stage.project_id === ID.project.monsoon && stage.stage === "develop")!;
    expect(t.tech_packs.some((pack) => pack.project_id === ID.project.monsoon)).toBe(true);
    // The seed's repeat was saved before the print check ran with every save.
    await db.writeTables((tables) => {
      for (const repeat of tables.repeats) if (repeat.project_id === ID.project.monsoon) repeat.preflight = null;
    });
    const reply = await json(await checker.POST(post("/api/ai/technical_checker", { projectId: ID.project.monsoon, stage: repeatStage.stage })));
    expect(reply).toMatchObject({ ok: false, failure: "needs_input" });
    expect(reply.message).toMatch(/Repeat Maker/);
    expect(calls).toHaveLength(0);
  });

  it("suggests palettes from her references and logs the chore as a chore", async () => {
    const t = await db.readTables();
    const refs = t.items.filter((item) => item.palette.length > 0 && t.project_items.some((link) => link.item_id === item.id && link.project_id === ID.project.monsoon));
    expect(refs.length).toBeGreaterThan(0);
    answers = [
      {
        body: {
          palettes: [0, 1, 2].map((n) => ({
            name: `Palette ${n + 1}`,
            colors: ["#9A4A26", "#2E3A87", n === 0 ? "#E8E4D8" : n === 1 ? "#6C7FA8" : "#3B2F2A"],
            from_references: [refs[0].id],
            note: "From the references.",
          })),
          named: [],
        },
      },
    ];
    const reply = await json(await palettes.POST(post("/api/ai/palette_suggestions", { projectId: ID.project.monsoon, printColors: [{ hex: "#2E3A87" }] })));
    expect(reply.ok).toBe(true);
    const named = (reply.output as { named: { colors: { name: string; hex: string }[] }[] }).named;
    expect(named).toHaveLength(3);
    expect(named[0].colors[0].name.length).toBeGreaterThan(0);
    const [row] = await rows();
    expect(row).toMatchObject({ capability: "chore", summary: expect.stringContaining("palettes suggested"), counted: true });
    // The same request again answers from the chore's row: no call, no new row.
    answers = [];
    const again = await json(await palettes.POST(post("/api/ai/palette_suggestions", { projectId: ID.project.monsoon, printColors: [{ hex: "#2E3A87" }] })));
    expect(again).toMatchObject({ ok: true, cached: true });
    expect(calls).toHaveLength(1);
    expect(await rows()).toHaveLength(1);
  });
});
