import { beforeEach, describe, expect, it } from "vitest";
import { studentOf } from "../data/studio";
import { ID } from "../mock";
import { EditError, type EditContext } from "../store/edits";
import { logAiAction, type AiActionInput } from "../store/edits-ai";
import { buildSeed } from "../store/seed";
import type { Tables } from "../store/tables";
import type { Profile } from "../types";
import { allowanceUsedMessage, allowanceView } from "./allowance";
import { briefDecoder, type BriefDecoderOutput } from "../ai/capabilities/brief-decoder";
import { applyBriefDecode, briefChoiceSchema } from "./apply";
import { assistantScope, checklistOf, ownTextOf, stageNotes, studentContext, studioToday, withheldNamesOf } from "./context";
import { logLine } from "./deps";
import { foldPractice } from "./log-fold";
import { fromNotchPage, simulatedEnv, simulatedQuota, simulationOf } from "./guard";
import { briefInputFor, eventDateInBrief, feedbackInputFor, juryInputFor, NeedsInput, practiceSession, provocationsInputFor, writingInputFor } from "./inputs";
import { allowanceLine, failureCopy } from "./reply";

// The Assistant's server glue on a fresh copy of the seed: what each capability is given from
// the store, what accepting a result adds, the session rules of a practice jury, the request
// guards and the allowance line. Pure functions only; the routes are tested in
// src/app/api/ai/routes.test.ts.

let t: Tables;
let aditi: Profile;
let kabir: Profile;
let ids = 0;
const ctx: EditContext = { now: "2026-10-03T10:00:00.000Z", newId: () => `row-${++ids}` };
const NOW = new Date(ctx.now);
const MONSOON = ID.project.monsoon;

function logged(over: Partial<AiActionInput> = {}): string {
  const row: AiActionInput = {
    owner_id: aditi.id,
    project_id: MONSOON,
    capability: "brief_decoder",
    stage: "brief",
    summary: "Brief decoded into 3 deliverables, 2 constraints, 6 milestones",
    input_hash: "hash",
    output: {},
    tokens_in: 1000,
    tokens_out: 200,
    tokens_reasoning: 0,
    provider: "groq",
    model: "openai/gpt-oss-120b",
    status: "ok",
    counted: true,
    prompt_version: 2,
    latency_ms: 900,
    created_at: ctx.now,
    ...over,
  };
  return logAiAction(t, aditi, row, ctx).id;
}

beforeEach(() => {
  t = buildSeed();
  aditi = studentOf(t, "aditirao");
  kabir = studentOf(t, "kabirmenon");
});

describe("context", () => {
  it("builds the StudentContext from the project, the stage and its references, with today in India", () => {
    const scope = assistantScope(t, aditi, MONSOON, "mood");
    const context = studentContext(scope, new Date("2026-10-02T20:00:00.000Z"));
    expect(context).toMatchObject({
      studentId: aditi.id,
      discipline: "textile_design",
      today: "2026-10-03",
      project: { id: MONSOON, title: "Monsoon, reworked in khadi", stage: "mood" },
      passages: [],
    });
    expect(context.items.length).toBeGreaterThan(0);
    // Palette names travel as the palette, never twice as tags.
    for (const item of context.items) for (const name of item.palette) expect(item.tags).not.toContain(name);
    expect(studioToday(new Date("2026-10-02T18:29:00.000Z"))).toBe("2026-10-02");
  });

  it("refuses another student's project and a stage the project does not have", () => {
    expect(() => assistantScope(t, kabir, MONSOON, null)).toThrow(EditError);
    expect(() => assistantScope(t, aditi, MONSOON, "range")).toThrow("That stage is not in this project.");
  });

  it("withholds artisans without recorded consent, by full and first name, with their role", () => {
    const doc = t.craft_docs.find((row) => row.project_id === MONSOON)!;
    doc.artisans = [
      { name: "Ramesh Chhipa", role: "Master printer", consent: false, credit_as: "" },
      { name: "Sunita Devi", role: "Dyer", consent: true, credit_as: "Sunita Devi, dyer" },
      { name: "[Artisan name]", role: "Block carver", consent: false, credit_as: "" },
    ];
    expect(withheldNamesOf(t, aditi, assistantScope(t, aditi, MONSOON, null).project)).toEqual([
      { name: "Ramesh Chhipa", role: "master printer" },
      { name: "Ramesh", role: "master printer" },
    ]);
  });
});

describe("inputs", () => {
  it("drafts from her stage notes, the stage she is in first, and adds her bio only for a bio", () => {
    const input = writingInputFor(assistantScope(t, aditi, MONSOON, "mood"), { target: "caption", tone: "plain", request: "  for Instagram " });
    expect(input.notes[0]).toMatchObject({ kind: "stage", ref: "mood", label: "Mood and color" });
    expect(input.notes.some((note) => note.kind === "profile")).toBe(false);
    expect(input.request).toBe("for Instagram");
    const bio = writingInputFor(assistantScope(t, aditi, MONSOON, "mood"), { target: "bio", tone: "plain", request: null });
    expect(bio.notes[0]).toMatchObject({ kind: "profile", ref: "profile" });
  });

  it("never drafts from the brief, the faculty's words, as if it were hers (the checker's row 9e2e9512)", () => {
    const stages = t.project_stages.filter((row) => row.project_id === MONSOON);
    for (const stage of stages) stage.body = stage.stage === "brief" ? "Minimum 6 fabric developments with one craft cluster." : null;
    t.project_items = t.project_items.filter((link) => link.project_id !== MONSOON);
    expect(() => writingInputFor(assistantScope(t, aditi, MONSOON, "mood"), { target: "concept_note", tone: "plain", request: null })).toThrow(
      "Write a few lines in this stage first.",
    );
    stages.find((stage) => stage.stage === "mood")!.body = "Indigo and rust from the four dye tests.";
    const input = writingInputFor(assistantScope(t, aditi, MONSOON, "brief"), { target: "concept_note", tone: "plain", request: null });
    expect(input.notes.map((note) => note.ref)).toEqual(["mood"]);
    // Provocations may push on the brief: it is not written in her voice.
    expect(stageNotes(assistantScope(t, aditi, MONSOON, "mood")).map((note) => note.ref)).toEqual(["brief", "mood"]);
  });

  it("leaves out what the Assistant put in a stage's text: research answers, and drafts or provocations added unedited", () => {
    const draft = "For my graduation project I am reworking monsoon motifs.\n\nI will work with a craft cluster.";
    logged({ capability: "writing", stage: "mood", summary: "Concept note drafted from your notes", output: { draft, based_on: [], gaps: [], placeholders_kept: [] } });
    logged({ capability: "provocations", stage: "mood", summary: "5 provocations", output: { provocations: [{ type: "question", text: "What if the rust came first?" }] } });
    const mood = t.project_stages.find((row) => row.project_id === MONSOON && row.stage === "mood")!;
    mood.body = [
      "Indigo and rust from the four dye tests.",
      draft,
      "- What if the rust came first?\n- My own question: does indigo fade on khadi?",
      'Research (Assistant): How is ajrakh printed?\n- Ajrakh is resist printed [S1] "resist"',
      "Sources:\nS1. Ajrakh, V&A, CC BY-SA. https://example.org",
      "I will work with a craft cluster in Kutch, and I changed this line.",
    ].join("\n\n");
    const notes = stageNotes(assistantScope(t, aditi, MONSOON, "mood"));
    expect(notes.find((note) => note.ref === "mood")?.text).toBe(
      "Indigo and rust from the four dye tests.\n\n- My own question: does indigo fade on khadi?\n\nI will work with a craft cluster in Kutch, and I changed this line.",
    );
    expect(ownTextOf("Sources: my own list of dye houses.", new Set())).toBe("Sources: my own list of dye houses.");
  });

  it("asks for notes before drafting from nothing", () => {
    for (const stage of t.project_stages.filter((row) => row.project_id === MONSOON)) stage.body = null;
    t.project_items = t.project_items.filter((link) => link.project_id !== MONSOON);
    expect(() => writingInputFor(assistantScope(t, aditi, MONSOON, "mood"), { target: "caption", tone: "plain", request: null })).toThrow(NeedsInput);
  });

  it("decodes the Brief stage's text against the project's jury date and stages", () => {
    const brief = t.project_stages.find((row) => row.project_id === MONSOON && row.stage === "brief")!;
    brief.body = "Graduation project, Textile Design. Minimum 6 fabric developments. Jury: [jury date].";
    t.projects.find((row) => row.id === MONSOON)!.due_date = "2026-12-18";
    const input = briefInputFor(assistantScope(t, aditi, MONSOON, "brief"));
    expect(input).toMatchObject({ brief: brief.body, jury_date: "2026-12-18", mid_review_date: null });
    expect(input.stages.map((stage) => stage.key)).toEqual(["brief", "research", "mood", "motif", "develop", "sampling", "application", "final"]);
    brief.body = "  ";
    expect(() => briefInputFor(assistantScope(t, aditi, MONSOON, "brief"))).toThrow("Write or paste your brief in the Brief stage first, then decode it.");
  });

  it("reads the jury and mid review dates the brief writes in full, by code, when the project has none", () => {
    const brief = t.project_stages.find((row) => row.project_id === MONSOON && row.stage === "brief")!;
    brief.body = "Graduation project, Textile Design. Minimum 6 fabric developments.\nMid review: 13 November 2026.\nJury: 18th Dec, 2026.";
    t.projects.find((row) => row.id === MONSOON)!.due_date = null;
    expect(briefInputFor(assistantScope(t, aditi, MONSOON, "brief"))).toMatchObject({ jury_date: "2026-12-18", mid_review_date: "2026-11-13" });
    expect(eventDateInBrief("Jury: [jury date]. Mid review: [mid review date].", "jury")).toBeNull();
    expect(eventDateInBrief("Jury on 11 December 2026 or 18 December 2026.", "jury")).toBeNull();
    expect(eventDateInBrief("Jury and mid review dates: 13/11/2026.", "jury")).toBeNull();
    expect(eventDateInBrief("Final display - ஜூரி முன் 3 நிமிடம், 18/12/2026", "jury")).toBe("2026-12-18");
  });

  it("asks for something of her own before provocations, rather than spend an action on nothing (the checker's row 194ec3e7)", () => {
    const project = t.projects.find((row) => row.id === MONSOON)!;
    for (const stage of t.project_stages.filter((row) => row.project_id === MONSOON)) stage.body = null;
    t.project_items = t.project_items.filter((link) => link.project_id !== MONSOON);
    project.palette = [];
    project.description = "  ";
    expect(() => provocationsInputFor(assistantScope(t, aditi, MONSOON, "mood"), null)).toThrow(NeedsInput);
    project.description = "Monsoon motifs reworked in khadi.";
    expect(provocationsInputFor(assistantScope(t, aditi, MONSOON, "mood"), null).notes).toEqual([]);
  });

  it("gives the jury the same request after a practice session, so today's session comes back from the cache (the checker's probe)", () => {
    const before = juryInputFor(assistantScope(t, aditi, MONSOON, "final"));
    logged({ summary: "Practice session, 10 questions", capability: "mock_jury" });
    logged({ summary: "Practice session, feedback on answer 1", capability: "mock_jury", counted: false });
    expect(juryInputFor(assistantScope(t, aditi, MONSOON, "final"))).toEqual(before);
  });

  it("gives the jury every stage with its status, the project's other records and the AI log, practice left out", () => {
    logged({ summary: "Concept note drafted from your notes", capability: "writing" });
    logged({ summary: "Practice session, 10 questions", capability: "mock_jury" });
    logged({ summary: "Practice session, feedback on answer 1", capability: "mock_jury", counted: false });
    const input = juryInputFor(assistantScope(t, aditi, MONSOON, "final"), { count: 30 });
    expect(input.count).toBe(12);
    expect(input.stages[0]).toMatchObject({ key: "brief", status: "done" });
    expect(input.stages.find((stage) => stage.key === "application")).toMatchObject({ status: "in_progress" });
    expect(input.ai_log).toEqual(["Concept note drafted from your notes"]);
    expect(input.extra.some((note) => note.label.startsWith("Sample:"))).toBe(true);
    expect(input.extra.some((note) => note.label.startsWith("Craft study:"))).toBe(true);
  });
});

describe("practice sessions", () => {
  const questions = [{ level: "core", text: "Why khadi?", covers: "The material choice.", grounded_in: [] }];

  it("runs a turn on the stored question, numbered by the turns already taken", () => {
    const session = logged({ capability: "mock_jury", stage: "final", summary: "Practice session, 8 questions", output: { questions } });
    logged({ capability: "mock_jury", stage: "final", summary: "Practice session, feedback on answer 1", counted: false, output: {} });
    const scope = assistantScope(t, aditi, MONSOON, "final");
    const practice = practiceSession(scope, session, NOW);
    expect(practice.turnsUsed).toBe(1);
    const input = feedbackInputFor(scope, practice, 0, "  Because it breathes.  ");
    expect(input).toMatchObject({ session: { action_id: session, turn: 2 }, question: { text: "Why khadi?" }, answer: "Because it breathes." });
    expect(() => feedbackInputFor(scope, practice, 4, "An answer")).toThrow("That question is not in this practice session.");
  });

  it("refuses a session that is someone else's, another capability, old or used up", () => {
    const scope = assistantScope(t, aditi, MONSOON, "final");
    const decode = logged();
    expect(() => practiceSession(scope, decode, NOW)).toThrow("That practice session is not in this project. Start a new one.");
    const session = logged({ capability: "mock_jury", summary: "Practice session, 8 questions", output: { questions } });
    expect(() => practiceSession(scope, session, new Date(NOW.getTime() + 25 * 3_600_000))).toThrow("That practice session has ended.");
    for (let turn = 1; turn <= 12; turn += 1) logged({ capability: "mock_jury", summary: `Practice session, feedback on answer ${turn}`, counted: false });
    expect(() => practiceSession(scope, session, NOW)).toThrow("This session has had feedback on 12 answers.");
  });
});

describe("accepting a brief decode", () => {
  const choice = (over: Partial<ReturnType<typeof briefChoiceSchema.parse>> = {}) =>
    briefChoiceSchema.parse({
      milestones: [
        { task: "Cluster visit, craft study", starts_on: "2026-10-03", ends_on: "2026-10-16" },
        { task: "Mid review", starts_on: null, ends_on: null },
      ],
      checklist: [
        { stage: "develop", label: "6 fabric developments" },
        { stage: "develop", label: "6 Fabric developments " },
      ],
      ...over,
    });

  it("puts dated milestones on the calendar and items on their stage's list, once, and marks the result applied", () => {
    const action = logged();
    const before = t.calendar_entries.length;
    const applied = applyBriefDecode(t, aditi, MONSOON, action, choice(), ctx);
    expect(applied).toEqual({ calendar: 1, checklist: 1, skipped: 2 });
    expect(t.calendar_entries.slice(before)).toEqual([
      { id: expect.any(String), owner_id: aditi.id, date: "2026-10-16", title: "Monsoon, reworked in khadi: Cluster visit, craft study", kind: "personal" },
    ]);
    const develop = t.project_stages.find((row) => row.project_id === MONSOON && row.stage === "develop")!;
    expect(develop.checklist.at(-1)).toEqual({ label: "6 fabric developments", done: false });
    expect(t.ai_actions.find((row) => row.id === action)?.applied_at).toBe(ctx.now);
    // Again: nothing new to add.
    expect(() => applyBriefDecode(t, aditi, MONSOON, action, choice(), ctx)).toThrow("All of that is already in your calendar and checklists.");
  });

  it("puts the mid review and the jury on the calendar on the brief's own dates, not their weeks' last days (the checker's finding)", () => {
    const brief = t.project_stages.find((row) => row.project_id === MONSOON && row.stage === "brief")!;
    brief.body = "Graduation project, Textile Design. Minimum 6 fabric developments.\nMid review: 13 November 2026.\nJury: 18 December 2026.";
    t.projects.find((row) => row.id === MONSOON)!.due_date = null;
    const scope = assistantScope(t, aditi, MONSOON, "brief");
    const input = briefInputFor(scope);
    const context = studentContext(scope, new Date("2026-10-03T06:00:00.000Z")); // today 3 October: the mid review is in week 6 (8 to 14 November)
    const model: BriefDecoderOutput = {
      requirements: [],
      deliverables: [{ text: "6 fabric developments, minimum", count: 6, unit: "fabric developments" }],
      constraints: [],
      questions_for_faculty: [],
      dates_in_brief: [],
      milestones: [
        { week_from: 6, week_to: 6, task: "Mid review", stage: null, starts_on: null, ends_on: null },
        { week_from: 11, week_to: 11, task: "Final jury", stage: null, starts_on: null, ends_on: null },
      ],
      checklist_additions: [],
      unreadable: null,
    };
    expect(briefDecoder.check(model, input, context)).toEqual([]);
    const card = briefDecoder.finish(model, input, context);
    const before = t.calendar_entries.length;
    applyBriefDecode(t, aditi, MONSOON, logged(), briefChoiceSchema.parse({ milestones: card.milestones }), ctx);
    expect(t.calendar_entries.slice(before).map((entry) => [entry.date, entry.title])).toEqual([
      ["2026-11-13", "Monsoon, reworked in khadi: Mid review"],
      ["2026-12-18", "Monsoon, reworked in khadi: Final jury"],
    ]);
  });

  it("keeps a stage's template list when it gains an item", () => {
    const action = logged();
    const project = t.projects.find((row) => row.id === MONSOON)!;
    const final = t.project_stages.find((row) => row.project_id === MONSOON && row.stage === "final")!;
    final.checklist = [];
    final.completed_at = null;
    const template = checklistOf(project, final);
    applyBriefDecode(t, aditi, MONSOON, action, choice({ milestones: [], checklist: [{ stage: "final", label: "Sample book" }] }), ctx);
    expect(final.checklist).toEqual([...template, { label: "Sample book", done: false }]);
  });

  it("refuses another capability's result, another project's and another student's", () => {
    const draft = logged({ capability: "writing", summary: "Caption drafted from your notes" });
    expect(() => applyBriefDecode(t, aditi, MONSOON, draft, choice(), ctx)).toThrow(EditError);
    const decode = logged();
    expect(() => applyBriefDecode(t, aditi, ID.project.kolam, decode, choice(), ctx)).toThrow(EditError);
    expect(() => applyBriefDecode(t, kabir, MONSOON, decode, choice(), ctx)).toThrow("That project is not in your Studio.");
    const failed = logged({ status: "failed" });
    expect(() => applyBriefDecode(t, aditi, MONSOON, failed, choice(), ctx)).toThrow(EditError);
  });
});

describe("guards", () => {
  const request = (headers: Record<string, string>, method = "POST") => new Request("http://localhost:3000/api/ai/writing", { method, headers: { host: "localhost:3000", ...headers } });

  it("takes requests from Notch's own pages only", () => {
    expect(fromNotchPage(request({ origin: "http://localhost:3000", "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(fromNotchPage(request({ origin: "http://localhost:3000" }))).toBe(true);
    expect(fromNotchPage(request({ origin: "https://evil.example" }))).toBe(false);
    expect(fromNotchPage(request({ origin: "http://localhost:3000", "sec-fetch-site": "same-site" }))).toBe(false);
    expect(fromNotchPage(request({}))).toBe(false);
    expect(fromNotchPage(request({ "sec-fetch-site": "same-origin" }, "GET"))).toBe(true);
    // Behind a proxy the forwarded host counts, as Next counts it for server actions.
    expect(fromNotchPage(request({ origin: "https://notch.example", "x-forwarded-host": "notch.example" }))).toBe(true);
  });

  it("simulates the drawer's states in development only", () => {
    const sim = request({ cookie: "a=b; notch-ai-sim=allowance" });
    expect(simulationOf(sim, { NODE_ENV: "development" })).toBe("allowance");
    expect(simulationOf(sim, { NODE_ENV: "production" })).toBeNull();
    expect(simulationOf(sim, { NODE_ENV: "development", VERCEL_ENV: "preview" })).toBeNull();
    expect(simulationOf(request({ cookie: "notch-ai-sim=delete" }), { NODE_ENV: "development" })).toBeNull();
    expect(simulatedEnv({ AI_ENABLED: "true" }, "off")).toEqual({ AI_ENABLED: "false" });
    expect(simulatedQuota("rate", "x")).toMatchObject({ ok: false, failure: "too_many_requests" });
    expect(simulatedQuota(null, "x")).toBeNull();
  });
});

describe("allowance and copy", () => {
  it("says what is left this month, and when a used-up allowance comes back", () => {
    logged();
    logged({ counted: false, summary: "Practice session, feedback on answer 1" });
    const view = allowanceView(t, aditi.id, { AI_ENABLED: "true", AI_MODEL_TEXT: "groq:x", GROQ_API_KEY: "gsk_abc", AI_MONTHLY_FREE_ACTIONS: "100" }, NOW);
    expect(view).toEqual({ on: true, used: 1, left: 99, limit: 100, resetsOn: "2026-11-01", resetLabel: "1 November" });
    expect(allowanceLine(view)).toBe("99 of 100 left this month");
    expect(allowanceUsedMessage(view)).toBe("You have used this month's 100 Assistant actions. They reset on 1 November.");
    // No actions this month at all (AI_MONTHLY_FREE_ACTIONS=0): no "0 Assistant actions".
    expect(allowanceUsedMessage({ ...view, limit: 0 })).toBe("You have used this month's Assistant actions. They reset on 1 November.");
    expect(allowanceView(t, aditi.id, { AI_ENABLED: "false" }, NOW).on).toBe(false);
    expect(failureCopy("unavailable")).toBe("That did not work. Try again.");
  });

  it("logs tokens, Gemini's raw prompt count included, and never the content", () => {
    const line = logLine(
      {
        owner_id: "o",
        project_id: null,
        capability: "writing",
        stage: null,
        summary: "Caption drafted from your notes",
        input_hash: "h",
        output: { draft: "SECRET DRAFT" },
        tokens_in: 1801,
        tokens_in_raw: 3241,
        tokens_out: 825,
        tokens_reasoning: 0,
        provider: "gemini",
        model: "gemini-3.5-flash-lite",
        status: "ok",
        counted: true,
        prompt_version: 2,
        latency_ms: 2100,
        created_at: ctx.now,
        error: null,
      },
      "row-1",
    );
    expect(line).toBe("[assistant] writing ok, gemini:gemini-3.5-flash-lite, in 1801 (raw 3241), out 825, reasoning 0, 2100 ms, counted, row row-1");
    expect(line).not.toContain("SECRET");
  });
});

describe("practice folded in the log", () => {
  const entry = (summary: string) => ({ capabilityLabel: "Mock jury", summary });

  it("folds feedback turns into the session they follow, in either order", () => {
    const oldest = [
      entry("Brief decoded into 3 deliverables, 2 constraints, 6 milestones"),
      entry("Practice session, 10 questions"),
      entry("Practice session, feedback on answer 1"),
      entry("Practice session, feedback on answer 2"),
      entry("Practice session, 8 questions"),
      entry("Practice session, feedback on answer 1"),
    ];
    expect(foldPractice(oldest, "oldest_first").map((row) => row.summary)).toEqual([
      "Brief decoded into 3 deliverables, 2 constraints, 6 milestones",
      "Practice session, 10 questions, 2 answers with feedback",
      "Practice session, 8 questions, 1 answer with feedback",
    ]);
    expect(foldPractice([...oldest].reverse(), "newest_first").map((row) => row.summary)).toEqual([
      "Practice session, 8 questions, 1 answer with feedback",
      "Practice session, 10 questions, 2 answers with feedback",
      "Brief decoded into 3 deliverables, 2 constraints, 6 milestones",
    ]);
    expect(foldPractice([entry("Practice session, feedback on answer 3")], "oldest_first")).toEqual([]);
  });
});
