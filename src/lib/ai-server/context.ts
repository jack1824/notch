import { templateStageOf } from "../disciplines";
import { normalizeText } from "../ai/sources/quotes";
import type { WithheldName } from "../ai/capabilities/withhold";
import type { Note } from "../ai/capabilities/shared";
import type { StudentContext } from "../ai/types";
import { STUDIO_TIME_ZONE } from "../dates";
import { EditError, ownProject } from "../store/edits";
import type { Tables } from "../store/tables";
import type { ChecklistItem, Item, Profile, Project, ProjectStage, StageKey, UUID } from "../types";

// What the Assistant may see of the student and the project, read from the store (pure, like
// the edits): the StudentContext every capability takes (src/lib/ai/types.ts), the names that
// must never leave Notch, and the project's stages and writing as the capabilities' inputs
// want them. The routes run these inside one read of the tables, after the owner checks.
//
// What is sent stays small and is the student's own: the project's title and description, the
// stages' text and checklists, the notes she typed, and her saved references by title, note,
// tags and palette names (never a picture, never a link's page). Captions saved with a pin are
// sent as references (data), never as her words.

/** The project and the stage the drawer was opened from, both the student's. */
export interface AssistantScope {
  t: Tables;
  owner: Profile;
  project: Project;
  /** null when the action is about the whole project. */
  stage: ProjectStage | null;
}

/** The scope of a request, or an EditError ("That project is not in your Studio."). */
export function assistantScope(t: Tables, owner: Profile, projectId: UUID, stageKey: StageKey | null): AssistantScope {
  const project = ownProject(t, owner, projectId);
  let stage: ProjectStage | null = null;
  if (stageKey !== null) {
    stage = t.project_stages.find((candidate) => candidate.project_id === project.id && candidate.stage === stageKey) ?? null;
    if (!stage) throw new EditError("That stage is not in this project.");
  }
  return { t, owner, project, stage };
}

const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: STUDIO_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

/** Today in India, "2026-10-03": the capabilities plan from it, never the model. */
export function studioToday(now: Date): string {
  return DAY.format(now);
}

/** The project's stages in order, skipped ones left out. */
export function stagesOf(t: Tables, project: Project): ProjectStage[] {
  return t.project_stages
    .filter((stage) => stage.project_id === project.id && stage.skipped_at === null)
    .sort((a, b) => a.position - b.position);
}

/** A stage's "Still needed" list as the Workbench shows it: its own, or its template's while it has none. */
export function checklistOf(project: Project, stage: ProjectStage): ChecklistItem[] {
  if (stage.checklist.length > 0 || stage.completed_at) return stage.checklist;
  return (templateStageOf(project.discipline, stage.stage)?.defaultChecklist ?? []).map((label) => ({ label, done: false }));
}

/** The items linked to the project (its references strip and its stages), the student's own, in order, each once. */
export function projectItems(t: Tables, owner: Profile, project: Project): Item[] {
  const links = t.project_items
    .filter((link) => link.project_id === project.id)
    .sort((a, b) => (a.stage === b.stage ? a.position - b.position : a.stage === null ? -1 : b.stage === null ? 1 : 0));
  const seen = new Set<UUID>();
  const items: Item[] = [];
  for (const link of links) {
    if (seen.has(link.item_id)) continue;
    const item = t.items.find((candidate) => candidate.id === link.item_id && candidate.owner_id === owner.id);
    if (!item) continue;
    seen.add(item.id);
    items.push(item);
  }
  return items;
}

/** The StudentContext of a request: the project, the stage it came from and the project's references. */
export function studentContext(scope: AssistantScope, now: Date): StudentContext {
  const { t, owner, project, stage } = scope;
  return {
    studentId: owner.id,
    discipline: project.discipline || owner.discipline,
    today: studioToday(now),
    project: {
      id: project.id,
      title: project.title,
      description: project.description,
      stage: stage?.stage ?? null,
      juryDate: project.due_date,
    },
    items: projectItems(t, owner, project).map((item) => ({
      id: item.id,
      title: item.title,
      note: item.note,
      // The palette names come first in tags (src/lib/palette.ts); they are sent as the palette.
      tags: item.tags.filter((tag) => !item.palette.some((color) => color.name === tag)),
      palette: item.palette.map((color) => color.name),
      source: item.source_label ?? item.source,
    })),
    passages: [],
  };
}

/** A name in brackets ("[Artisan name]") is a placeholder, not a person. */
const PLACEHOLDER = /^\s*\[.*\]\s*$/;

/**
 * Artisans of this project's craft studies without recorded consent: their names never leave
 * Notch (withhold.ts). Each by the full name and, for a name of two words or more, the first
 * name alone, with the role to say instead ("[master printer]").
 */
export function withheldNamesOf(t: Tables, owner: Profile, project: Project): WithheldName[] {
  const names: WithheldName[] = [];
  const seen = new Set<string>();
  const add = (name: string, role: string | null) => {
    const key = name.trim().toLowerCase();
    if (key.length < 2 || key.length > 80 || seen.has(key)) return;
    seen.add(key);
    names.push({ name: name.trim(), role: role && role.trim().length >= 2 ? role.trim().slice(0, 60).toLowerCase() : null });
  };
  for (const doc of t.craft_docs) {
    if (doc.project_id !== project.id || doc.owner_id !== owner.id) continue;
    for (const artisan of doc.artisans) {
      if (artisan.consent || !artisan.name.trim() || PLACEHOLDER.test(artisan.name)) continue;
      add(artisan.name, artisan.role);
      const words = artisan.name.trim().split(/\s+/);
      if (words.length >= 2 && words[0].length >= 3) add(words[0], artisan.role);
    }
  }
  return names.slice(0, 30);
}

const cut = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 2).trimEnd()} …`);

/** How the research panel marks the answer it adds to a stage's notes (src/lib/research/answer.ts, answerAsNotes). */
const RESEARCH_MARK = "Research (Assistant):";

/**
 * What the Assistant wrote on this project that could have reached a stage's text: each draft,
 * whole and by paragraph, and each provocation, normalized. Text that matches is not hers.
 */
export function assistantTextsOf(scope: AssistantScope): Set<string> {
  const texts = new Set<string>();
  const add = (text: unknown) => {
    const key = typeof text === "string" ? normalizeText(text) : "";
    if (key) texts.add(key);
  };
  for (const row of scope.t.ai_actions) {
    if (row.owner_id !== scope.owner.id || row.project_id !== scope.project.id || row.status !== "ok") continue;
    const output = row.output && typeof row.output === "object" ? (row.output as Record<string, unknown>) : null;
    if (!output) continue;
    if (row.capability === "writing" && typeof output.draft === "string") {
      add(output.draft);
      for (const paragraph of output.draft.split(/\n\s*\n/)) add(paragraph);
    }
    if (row.capability === "provocations" && Array.isArray(output.provocations)) {
      for (const provocation of output.provocations) add((provocation as { text?: unknown } | null)?.text);
    }
  }
  return texts;
}

/**
 * The Assistant's texts plus the blocks this stage records as the Assistant's
 * (project_stages.assistant_notes, step 5), whole and by paragraph: an exact record, where the
 * text matching above is the fallback for notes added before it.
 */
function withRecordedNotes(assistant: ReadonlySet<string>, stage: { assistant_notes?: { text: string }[] }): Set<string> {
  const texts = new Set(assistant);
  for (const note of stage.assistant_notes ?? []) {
    for (const part of [note.text, ...note.text.split(/\n\s*\n/)]) {
      const key = normalizeText(part);
      if (key) texts.add(key);
    }
  }
  return texts;
}

/**
 * A stage's text without what the Assistant put there: a research answer added from the
 * research panel (its "Research (Assistant):" block and the "Sources:" block after it), and
 * drafts or provocations added word for word (the Assistant's "Add to stage notes" before it
 * was replaced by Copy). What she edited is hers.
 */
export function ownTextOf(body: string, assistant: ReadonlySet<string>): string {
  const kept: string[] = [];
  let afterResearch = false;
  for (const block of body.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const text = block.trim();
    if (text.startsWith(RESEARCH_MARK) || (afterResearch && text.startsWith("Sources:"))) {
      afterResearch = text.startsWith(RESEARCH_MARK);
      continue;
    }
    afterResearch = false;
    if (!text || assistant.has(normalizeText(text))) continue;
    const lines = text.split("\n").filter((line) => !assistant.has(normalizeText(line.replace(/^\s*[-*]\s+/, ""))));
    if (lines.some((line) => line.trim())) kept.push(lines.join("\n").trim());
  }
  return kept.join("\n\n");
}

/**
 * The stages' text as the student's own notes (kind "stage"), in order, with what the
 * Assistant added left out (ownTextOf) and empty ones left out. withBrief: false leaves out
 * the Brief stage, whose text is the faculty's brief, not her words (writing drafts in her
 * voice, so it never gets the brief as hers).
 */
export function stageNotes(scope: AssistantScope, { withBrief = true }: { withBrief?: boolean } = {}): Note[] {
  const assistant = assistantTextsOf(scope);
  return stagesOf(scope.t, scope.project)
    .filter((stage) => withBrief || stage.stage !== "brief")
    .map((stage) => ({ stage, text: stage.body ? ownTextOf(stage.body, withRecordedNotes(assistant, stage)) : "" }))
    .filter(({ text }) => text)
    .map(({ stage, text }) => ({ kind: "stage" as const, ref: stage.stage, label: cut(stage.label, 120), text: cut(text, 20_000) }));
}

/** Notes she typed in the Studio and linked to the project (kind "note"): her words, as kind "item". */
export function typedNotes(scope: AssistantScope): Note[] {
  return projectItems(scope.t, scope.owner, scope.project)
    .filter((item) => item.kind === "note" && item.note && item.note.trim())
    .map((item) => ({ kind: "item" as const, ref: item.id, label: cut(item.title?.trim() || "Note", 120), text: cut(item.note!.trim(), 20_000) }));
}

/** The profile's bio as her own writing (for a bio draft). */
export function profileNote(owner: Profile): Note | null {
  const text = [owner.bio, owner.year, owner.city].filter((part) => part && part.trim()).join("\n");
  return text.trim() ? { kind: "profile", ref: "profile", label: "Profile", text: cut(text, 20_000) } : null;
}
