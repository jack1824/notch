import { datesWritten, type BriefDecoderInput } from "../ai/capabilities/brief-decoder";
import { isFeedbackSummary, MAX_FEEDBACK_TURNS, MIN_QUESTIONS, type MockJuryFeedbackInput, type MockJuryInput, type MockJuryOutput } from "../ai/capabilities/mock-jury";
import type { ProvocationsInput } from "../ai/capabilities/provocations";
import { calendarDate, type Note } from "../ai/capabilities/shared";
import type { WritingInput, WritingTarget } from "../ai/capabilities/writing";
import { EditError } from "../store/edits";
import type { AiAction, UUID } from "../types";
import { checklistOf, profileNote, projectItems, stageNotes, stagesOf, typedNotes, withheldNamesOf, type AssistantScope } from "./context";

// Each capability's input, built from the store for the scope of a request (pure). What the
// student chose in the drawer (a target, a tone, a few words of her own) is passed in; the
// rest comes from her project, so a request can never carry someone else's material. When
// there is not enough of her own to work from, the builder says what to add instead of
// letting a model fill the gap (NeedsInput, which the route answers without a call).

/** Not enough of the student's own material for this capability: a sentence saying what to add. */
export class NeedsInput extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NeedsInput";
  }
}

const cut = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 2).trimEnd()} …`);

// ---------------------------------------------------------------------------------------
// writing

export interface WritingChoice {
  target: WritingTarget;
  tone: WritingInput["tone"];
  request: string | null;
}

/**
 * Her notes, the stage the drawer came from first; her bio for a bio. At most 40. Only what she
 * wrote: never the Brief stage (the faculty's words, which a draft "in her voice" would turn
 * into hers) and never text the Assistant added (stageNotes).
 */
export function writingInputFor(scope: AssistantScope, choice: WritingChoice): WritingInput {
  const stageKey = scope.stage?.stage ?? null;
  const stages = stageNotes(scope, { withBrief: false });
  const notes: Note[] = [
    ...stages.filter((note) => note.ref === stageKey),
    ...stages.filter((note) => note.ref !== stageKey),
    ...typedNotes(scope),
  ];
  const profile = choice.target === "bio" ? profileNote(scope.owner) : null;
  if (profile) notes.unshift(profile);
  if (notes.length === 0) {
    throw new NeedsInput("Write a few lines in this stage first. Drafts are made from your own notes, never from nothing or from the brief.");
  }
  return {
    target: choice.target,
    tone: choice.tone,
    notes: notes.slice(0, 40),
    request: choice.request?.trim() ? cut(choice.request.trim(), 500) : null,
    withheld_names: withheldNamesOf(scope.t, scope.owner, scope.project),
  };
}

// ---------------------------------------------------------------------------------------
// brief_decoder

/** The stages as {key, label}, for plans and checklists that must land in real stages. */
function stageRefs(scope: AssistantScope) {
  return stagesOf(scope.t, scope.project)
    .slice(0, 16)
    .map((stage) => ({ key: stage.stage, label: cut(stage.label, 80) }));
}

/** The brief the student wrote or pasted in the Brief stage (or the stage the drawer came from). */
export function briefTextOf(scope: AssistantScope): string {
  const stages = stagesOf(scope.t, scope.project);
  const brief = stages.find((stage) => stage.stage === "brief") ?? scope.stage ?? stages[0];
  return brief?.body?.trim() ?? "";
}

/**
 * The one full date written on the brief's line about an event ("Jury: 18 December 2026",
 * "Mid review on 13/11/2026"), read by code (datesWritten), never by the model; null when the
 * line has no date, or more than one. A line naming both events is left alone.
 */
export function eventDateInBrief(brief: string, event: "jury" | "mid_review"): string | null {
  const names = { jury: /\bjury\b|ஜூரி|जूरी/i, mid_review: /\bmid[- ]?(?:term )?review\b|\binterim review\b/i };
  const found = new Set<string>();
  for (const line of brief.split(/\n|(?<=[.;])\s+/)) {
    if (!names[event].test(line)) continue;
    if (event === "jury" && names.mid_review.test(line)) continue;
    for (const date of datesWritten(line)) found.add(date);
  }
  return found.size === 1 ? [...found][0] : null;
}

/**
 * The brief, the jury date (the project's, else one the brief writes in full), a mid review
 * the brief dates, and the stages to plan into.
 */
export function briefInputFor(scope: AssistantScope): BriefDecoderInput {
  const brief = briefTextOf(scope);
  if (brief.length < 20) {
    throw new NeedsInput("Write or paste your brief in the Brief stage first, then decode it.");
  }
  const stages = stageRefs(scope);
  if (stages.length === 0) throw new NeedsInput("This project has no stages to plan into. Bring a stage back first.");
  return {
    brief: cut(brief, 20_000),
    jury_date: calendarDate(scope.project.due_date) ?? eventDateInBrief(brief, "jury"),
    mid_review_date: eventDateInBrief(brief, "mid_review"),
    stages,
    withheld_names: withheldNamesOf(scope.t, scope.owner, scope.project),
  };
}

// ---------------------------------------------------------------------------------------
// mock_jury

type JuryStage = MockJuryInput["stages"][number];

/** Every stage with its text, checklist and status, in order (the jury sees what was skipped too). */
export function juryStagesOf(scope: AssistantScope): JuryStage[] {
  const all = scope.t.project_stages
    .filter((stage) => stage.project_id === scope.project.id)
    .sort((a, b) => a.position - b.position);
  const current = all.find((stage) => !stage.skipped_at && !stage.completed_at)?.stage ?? null;
  return all.slice(0, 16).map((stage) => ({
    key: stage.stage,
    label: cut(stage.label, 80),
    body: stage.body?.trim() ? cut(stage.body.trim(), 8_000) : null,
    checklist: checklistOf(scope.project, stage)
      .slice(0, 30)
      .map((item) => ({ label: cut(item.label, 160), done: item.done })),
    status: stage.skipped_at ? "skipped" : stage.completed_at ? "done" : stage.stage === current ? "in_progress" : "not_started",
  }));
}

const joined = (parts: (string | number | null | undefined)[]) =>
  parts.filter((part) => part !== null && part !== undefined && String(part).trim() !== "").join("\n");

/** More of the project for the jury: samples, materials, fittings and craft studies, as notes. At most 30. */
export function juryExtrasOf(scope: AssistantScope): Note[] {
  const { t, owner, project } = scope;
  const extras: Note[] = [];
  const add = (ref: string, label: string, text: string) => {
    if (text.trim()) extras.push({ kind: "project", ref: cut(ref, 100), label: cut(label, 120), text: cut(text.trim(), 20_000) });
  };
  for (const sample of t.samples.filter((row) => row.project_id === project.id && row.owner_id === owner.id)) {
    add(
      sample.id,
      `Sample: ${sample.technique.replace(/_/g, " ")}`,
      joined([
        sample.fibre && `Fibre: ${sample.fibre}`,
        sample.gsm && `GSM: ${sample.gsm}`,
        sample.dye && `Dye: ${sample.dye}`,
        sample.mordant && `Mordant: ${sample.mordant}`,
        sample.wash_test && `Wash test: ${sample.wash_test}`,
        sample.notes,
      ]),
    );
  }
  for (const material of t.materials.filter((row) => row.project_id === project.id && row.owner_id === owner.id)) {
    add(material.id, `${material.kind === "trim" ? "Trim" : "Fabric"}: ${material.name}`, joined([material.name, material.notes]));
  }
  for (const fitting of t.fittings.filter((row) => row.project_id === project.id && row.owner_id === owner.id)) {
    add(
      fitting.id,
      `Look ${fitting.look_no}, fit ${fitting.fit_no}`,
      joined([fitting.issues && `Issues: ${fitting.issues}`, fitting.changes && `Changes: ${fitting.changes}`, fitting.next_steps && `Next: ${fitting.next_steps}`]),
    );
  }
  for (const doc of t.craft_docs.filter((row) => row.project_id === project.id && row.owner_id === owner.id)) {
    add(
      doc.id,
      `Craft study: ${doc.craft || "craft"}`,
      joined([
        [doc.craft, doc.cluster, doc.region].filter(Boolean).join(", "),
        doc.tools && `Tools: ${doc.tools}`,
        ...doc.steps.map((step) => joined([step.title, step.notes])),
        doc.interventions && `Interventions: ${doc.interventions}`,
      ]),
    );
  }
  return extras.slice(0, 30);
}

/**
 * The project's AI log lines, oldest first (juries may ask how AI was used). Practice juries
 * themselves are left out, sessions and feedback alike: they are rehearsal, not the work, and a
 * session's own line would change the next request, so asking again could never give today's
 * session back from the cache.
 */
export function aiLogLinesOf(scope: AssistantScope): string[] {
  return scope.t.ai_actions
    .filter((row) => row.project_id === scope.project.id && row.owner_id === scope.owner.id && row.status === "ok" && row.capability !== "mock_jury")
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .slice(-30)
    .map((row) => cut(row.summary, 200));
}

export const DEFAULT_QUESTIONS = 10;

/** The whole project for practice questions. Refused when nothing is written yet. */
export function juryInputFor(scope: AssistantScope, choice: { count?: number; request?: string | null } = {}): MockJuryInput {
  const stages = juryStagesOf(scope);
  const extra = juryExtrasOf(scope);
  if (!stages.some((stage) => stage.body) && extra.length === 0) {
    throw new NeedsInput("Write about your project in its stages first. The jury's questions come from your own notes.");
  }
  return {
    stages,
    extra,
    ai_log: aiLogLinesOf(scope),
    count: Math.min(12, Math.max(MIN_QUESTIONS, Math.round(choice.count ?? DEFAULT_QUESTIONS))),
    request: choice.request?.trim() ? cut(choice.request.trim(), 500) : null,
    withheld_names: withheldNamesOf(scope.t, scope.owner, scope.project),
  };
}

/** A practice session's questions are answered for this long after they were made. */
export const SESSION_HOURS = 24;

export interface PracticeSession {
  session: AiAction;
  questions: MockJuryOutput["questions"];
  /** Feedback turns already given in this session. */
  turnsUsed: number;
}

function isQuestions(output: unknown): output is MockJuryOutput {
  return !!output && typeof output === "object" && Array.isArray((output as MockJuryOutput).questions);
}

/**
 * The practice session a feedback turn belongs to: the student's own finished mock_jury
 * questions on this project, made in the last SESSION_HOURS, with turns left. A whole session
 * counts once (judge.md §3), so its turns run uncounted; this is what stops a turn from being
 * a free action of any other kind.
 */
export function practiceSession(scope: AssistantScope, sessionId: UUID, now: Date): PracticeSession {
  const session = scope.t.ai_actions.find((row) => row.id === sessionId && row.owner_id === scope.owner.id);
  if (!session || session.capability !== "mock_jury" || session.status !== "ok" || session.project_id !== scope.project.id || !isQuestions(session.output)) {
    throw new EditError("That practice session is not in this project. Start a new one.");
  }
  const started = Date.parse(session.created_at);
  if (Number.isNaN(started) || now.getTime() - started > SESSION_HOURS * 3_600_000) {
    throw new EditError("That practice session has ended. Start a new one to keep practising.");
  }
  const turnsUsed = scope.t.ai_actions.filter(
    (row) =>
      row.owner_id === scope.owner.id &&
      row.project_id === scope.project.id &&
      row.capability === "mock_jury" &&
      row.status === "ok" &&
      isFeedbackSummary(row.summary) &&
      Date.parse(row.created_at) >= started,
  ).length;
  if (turnsUsed >= MAX_FEEDBACK_TURNS) {
    throw new EditError(`This session has had feedback on ${MAX_FEEDBACK_TURNS} answers. Start a new session to keep practising.`);
  }
  return { session, questions: session.output.questions, turnsUsed };
}

/** One practice turn: the question from the stored session (never from the browser) and her answer. */
export function feedbackInputFor(scope: AssistantScope, practice: PracticeSession, questionIndex: number, answer: string): MockJuryFeedbackInput {
  const question = practice.questions[questionIndex];
  if (!question) throw new EditError("That question is not in this practice session.");
  const text = answer.trim();
  if (!text) throw new NeedsInput("Write an answer first.");
  return {
    session: { action_id: practice.session.id, turn: practice.turnsUsed + 1 },
    question: { text: cut(question.text, 220), level: question.level, covers: cut(question.covers, 320) },
    answer: cut(text, 4_000),
    stages: juryStagesOf(scope),
    withheld_names: withheldNamesOf(scope.t, scope.owner, scope.project),
  };
}

// ---------------------------------------------------------------------------------------
// provocations

/**
 * The stage asked about, her notes (that stage first) and the project palette by name.
 * Provocations come from her own material, so with no notes, palette, saved references or
 * project description there is nothing to push on: NeedsInput, before any call.
 */
export function provocationsInputFor(scope: AssistantScope, focus: string | null): ProvocationsInput {
  const stage = scope.stage;
  if (!stage) throw new EditError("Open a stage first.");
  const stages = stageNotes(scope);
  const notes = [...stages.filter((note) => note.ref === stage.stage), ...stages.filter((note) => note.ref !== stage.stage), ...typedNotes(scope)];
  const palette = scope.project.palette.map((color) => cut(color.name, 40)).filter((name) => name.trim());
  const hasReferences = projectItems(scope.t, scope.owner, scope.project).length > 0;
  if (notes.length === 0 && palette.length === 0 && !hasReferences && !scope.project.description.trim()) {
    throw new NeedsInput("Save a few references or write in a stage first. Provocations come from your own material.");
  }
  return {
    stage: { key: stage.stage, label: cut(stage.label, 80) },
    notes: notes.slice(0, 30),
    palette: palette.slice(0, 12),
    focus: focus?.trim() ? cut(focus.trim(), 500) : null,
    withheld_names: withheldNamesOf(scope.t, scope.owner, scope.project),
  };
}
