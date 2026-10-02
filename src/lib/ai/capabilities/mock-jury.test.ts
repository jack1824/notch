import { describe, expect, it } from "vitest";
import { ADITI_ITEMS, aditiContext, goldenCase } from "../eval";
import { MAX_ITEMS_SENT } from "./shared";
import {
  coversAnswerProblem,
  JURY_LEVEL_LABELS,
  juryOwnTexts,
  MAX_FEEDBACK_TURNS,
  mockJury,
  mockJuryFeedback,
  mockJuryFeedbackInput,
  mockJuryInput,
  type JuryLevel,
  type MockJuryOutput,
} from "./mock-jury";

const ctx = aditiContext();
const input = mockJuryInput.parse(goldenCase("mj01").fixture!.input);

/** MockJury.dc.html's ten questions (lines 70-81). */
const MOCKUP: [string, JuryLevel, string][] = [
  ["Tell us about your collection in one minute.", "warm_up", "Theme, inspiration, material and outcome in a few sentences."],
  ["Why khadi, and why this particular count?", "warm_up", "The material choice tied to the concept, plus a practical reason."],
  ["Where did the palette come from?", "core", "The laterite and monsoon references, and how the four dyes were chosen."],
  ["How did working with the Bagru artisans change your designs?", "core", "A concrete moment where their knowledge changed a decision; how they were credited."],
  ["Your madder faded after three washes. How did you respond?", "core", "The test results, what was tried next, and what was learned."],
  ["Who is this collection for, and where would it sell?", "core", "A specific customer and price context."],
  ["How is this more than a surface print applied to a garment?", "hard", "How the textile and the final product inform each other."],
  ["What makes this sustainable, honestly?", "hard", "Real process choices, and where it still falls short."],
  ["Could this be produced at scale without losing the craft?", "hard", "What would change at scale, and what must not."],
  ["If you started again, what would you change?", "hard", "One honest decision to revisit, and why."],
];

const questions = (rows = MOCKUP, grounded: string[] = ["mood"]): MockJuryOutput => ({
  questions: rows.map(([text, level, covers]) => ({ text, level, covers, grounded_in: grounded })),
});

describe("mock_jury: questions", () => {
  it("sends every stage, the references, extra notes and the AI log, and the count in the request", () => {
    const { parts } = mockJury.build(input, ctx);
    const material = JSON.parse((parts[0] as { text: string }).text).material;
    expect(material.stages.map((stage: { key: string }) => stage.key)).toEqual(["brief", "research", "mood", "motif", "develop", "sampling", "application", "final"]);
    expect(material.items.map((item: { id: string }) => item.id)).toContain(ADITI_ITEMS.bagruBlock.id);
    expect(material.ai_log).toEqual(["Brief decoded into 3 deliverables, 2 constraints, 6 milestones"]);
    expect(JSON.parse((parts[1] as { text: string }).text).request).toEqual({
      task: "Write practice jury questions for this project, warm-up first and hard last.",
      count: 10,
      student_adds: null,
    });
  });

  it("passes the mockup's ten questions", () => {
    expect(mockJury.check(questions(), input, ctx)).toEqual([]);
  });

  it("wants 8 to 12 questions that run from warm-up to hard", () => {
    expect(mockJury.check(questions(MOCKUP.slice(0, 6)), input, ctx)).toContain("Write 8 to 12 questions, not 6.");
    const allCore = MOCKUP.map(([text, , covers]) => [text, "core", covers] as [string, JuryLevel, string]);
    expect(mockJury.check(questions(allCore), input, ctx)).toEqual([
      "Start with at least one warm_up question.",
      "End with at least one hard question.",
    ]);
  });

  it("flags covers written as the student's answer, unknown ids and repeats", () => {
    const rows = [...MOCKUP];
    rows[1] = [rows[1][0], "warm_up", "I chose khadi because my mentor liked it."];
    rows[2] = [rows[0][0], "core", rows[2][2]];
    const issues = mockJury.check(questions(rows, ["mood", "item-nowhere"]), input, ctx);
    expect(issues).toContain("questions[1].covers reads like an answer in the student's voice: say what a good answer covers instead.");
    expect(issues).toContain("questions[2] repeats an earlier question.");
    expect(issues).toContain("questions[0].grounded_in has item-nowhere, which is not a stage key or item id in material.");
  });

  it("accepts stage keys, item ids and extra notes' refs as grounding", () => {
    const grounded = questions(MOCKUP, ["brief", ADITI_ITEMS.bagruBlock.id, ADITI_ITEMS.madderTest.id]);
    expect(mockJury.check(grounded, input, ctx)).toEqual([]);
  });

  it("puts the questions in order, easiest first, keeping the model's order within a level", () => {
    const shuffled = questions([MOCKUP[9], MOCKUP[2], MOCKUP[0], MOCKUP[6], MOCKUP[1], MOCKUP[3], MOCKUP[7], MOCKUP[4]]);
    const finished = mockJury.finish(shuffled, input, ctx);
    expect(finished.questions.map((q) => q.level)).toEqual(["warm_up", "warm_up", "core", "core", "core", "hard", "hard", "hard"]);
    expect(finished.questions.map((q) => q.text.slice(0, 12))).toEqual([
      "Tell us abou", "Why khadi, a", "Where did th", "How did work", "Your madder ", "If you start", "How is this ", "What makes t",
    ]);
  });

  it("drops ids that were not sent and repeated questions", () => {
    const rows = [...MOCKUP, MOCKUP[0]];
    const finished = mockJury.finish(questions(rows, ["mood", "item-nowhere"]), input, ctx);
    expect(finished.questions).toHaveLength(10);
    expect(finished.questions.every((q) => q.grounded_in.length === 1 && q.grounded_in[0] === "mood")).toBe(true);
  });

  it("writes the mockup's AI log line", () => {
    expect(mockJury.summary(questions(), input)).toBe("Practice session, 10 questions");
    expect(JURY_LEVEL_LABELS).toEqual({ warm_up: "Warm-up", core: "Core", hard: "Hard" });
  });
});

describe("mock_jury: covers that quote her notes (the checker's probe)", () => {
  const own = juryOwnTexts(input, ctx);

  it("passes a covers line that quotes her own note word for word, even in the first person", () => {
    const covers = 'Her note "we simplified them together": what the printers changed in the petals, and how they were credited and paid.';
    expect(coversAnswerProblem(covers, own)).toBeNull();
    expect(coversAnswerProblem("Her note \u201cMy first petals were too fine for the dabu resist\u201d: what changed.", own)).toBeNull();
    const rows = MOCKUP.map(([text, level, c], i): [string, JuryLevel, string] => [text, level, i === 3 ? covers : c]);
    expect(mockJury.check(questions(rows), input, ctx)).toEqual([]);
  });

  it("flags a model answer, in quote marks or not", () => {
    expect(coversAnswerProblem("I chose khadi because it breathes.", own)).toBe("first_person");
    expect(coversAnswerProblem('Say: "I chose khadi because my mentor agreed."', own)).toBe("quoted_answer");
    expect(coversAnswerProblem("The student's 'zero waste' claim, and the printers' credit.", own)).toBeNull();
    const rows = MOCKUP.map(([text, level, c], i): [string, JuryLevel, string] => [text, level, i === 1 ? 'Say: "I chose khadi because my mentor agreed."' : c]);
    expect(mockJury.check(questions(rows), input, ctx)).toEqual([
      "questions[1].covers quotes words in the student's voice that are not in her material: quote her notes word for word, or say what a good answer covers instead.",
    ]);
  });
});

describe("mock_jury: the items sent", () => {
  it("sends at most MAX_ITEMS_SENT saved items, notes cut short, and grounds questions only in those", () => {
    const items = Array.from({ length: 400 }, (_, i) => ({ id: `i${i}`, title: `Ref ${i}`, note: "x ".repeat(500), tags: [], palette: [], source: null }));
    const many = aditiContext({ items });
    const material = JSON.parse((mockJury.build(input, many).parts[0] as { text: string }).text).material;
    expect(material.items).toHaveLength(MAX_ITEMS_SENT);
    expect(material.items[0].note.length).toBeLessThanOrEqual(602);
    const rows = MOCKUP.slice(0, 8);
    const issues = mockJury.check({ questions: rows.map(([text, level, covers]) => ({ level, text, covers, grounded_in: ["i399"] })) }, input, many);
    expect(issues[0]).toContain("grounded_in has i399");
  });
});

describe("mock_jury: feedback", () => {
  const feedbackInput = mockJuryFeedbackInput.parse(goldenCase("jf01").fixture!.input);

  it("refuses an empty answer before any call", () => {
    expect(mockJuryFeedbackInput.safeParse({ ...goldenCase("jf01").fixture!.input, answer: "  " }).success).toBe(false);
  });

  it(`belongs to a practice session, at most ${MAX_FEEDBACK_TURNS} turns, so uncounted turns stay bounded`, () => {
    const { session, ...rest } = goldenCase("jf01").fixture!.input as { session: unknown };
    expect(session).toEqual({ action_id: "action-mj-practice-1", turn: 1 });
    expect(mockJuryFeedbackInput.safeParse(rest).success).toBe(false);
    expect(mockJuryFeedbackInput.safeParse({ ...rest, session: { action_id: "a1", turn: MAX_FEEDBACK_TURNS } }).success).toBe(true);
    expect(mockJuryFeedbackInput.safeParse({ ...rest, session: { action_id: "a1", turn: MAX_FEEDBACK_TURNS + 1 } }).success).toBe(false);
    expect(mockJuryFeedbackInput.safeParse({ ...rest, session: { action_id: " ", turn: 1 } }).success).toBe(false);
    // The session is for the route; the model never sees it.
    expect(mockJuryFeedback.build(feedbackInput, ctx).parts.map((part) => (part as { text: string }).text).join("")).not.toContain("action-mj-practice-1");
  });

  it("sends the question with its label and the answer in the request", () => {
    const { parts } = mockJuryFeedback.build(feedbackInput, ctx);
    const request = JSON.parse((parts.at(-1) as { text: string }).text).request;
    expect(request.question).toEqual({ ...feedbackInput.question, level: "Core" });
    expect(request.answer).toBe(feedbackInput.answer);
  });

  it("needs something strong or something missing", () => {
    expect(mockJuryFeedback.check({ strong: null, missing: null, follow_up: null }, feedbackInput, ctx)).toEqual([
      "Say what was strong or what was missing: both are null.",
    ]);
    const mockup = {
      strong: "You named the artisans' role and a specific process change.",
      missing: "You didn't say what you would do differently.",
      follow_up: "What would you do differently?",
    };
    expect(mockJuryFeedback.check(mockup, feedbackInput, ctx)).toEqual([]);
    expect(mockJuryFeedback.finish({ ...mockup, follow_up: "  " }, feedbackInput, ctx).follow_up).toBeNull();
    expect(mockJuryFeedback.summary(mockup, feedbackInput)).toBe("Practice session, feedback on answer 1");
  });
});
