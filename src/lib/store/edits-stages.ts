import type { AiActionCapability, ProjectStage, Profile, StageKey, UUID } from "../types";
import { checklistOf, EditError, MAX_STAGE_BODY, ownProject, ownStage, touch, type EditContext } from "./edits";
import { markAiApplied } from "./edits-ai";
import type { Tables } from "./tables";

// Editing a project's stages (round 3: M6 and N1; docs/DATA_MODEL.md, project_stages): add,
// rename, skip or bring back, reorder and remove stages, edit the "Still needed" list, and the
// Assistant's "Add to stage notes". Pure and owner-checked like ./edits.ts.
//
// Rules: the brief and the final stage are always on (the portfolio page is built on them):
// they can be renamed, but never skipped or removed, and the brief stays first and the final
// stage last. Template stages can be renamed, skipped and moved; only stages the student added
// can be removed (their pictures move to the references). A stage's key is made once from its
// first name and never changes, and a key once used in a project is never used again, so the
// AI log, samples and research runs never attach to a new stage.

export const MAX_STAGES = 16;
export const MAX_STAGE_LABEL = 60;
export const MAX_CHECKLIST = 30;
export const MAX_CHECKLIST_LABEL = 120;
/** The stages every project keeps. */
export const ALWAYS_ON: readonly StageKey[] = ["brief", "final"];

/** A stage name as stored: spaces collapsed, ends trimmed, at most 60 characters. Empty is refused. */
export function cleanStageLabel(value: string): string {
  const label = value.replace(/\s+/g, " ").trim().slice(0, MAX_STAGE_LABEL).trim();
  if (!label) throw new EditError("Give the stage a name.");
  return label;
}

/**
 * A key for a new stage from its name: accents stripped, lowercase, runs of other characters
 * as "_", at most 40 characters ("stage" when nothing is left), with "_2", "_3" added when
 * taken. Always matches ^[a-z0-9_]{1,40}$.
 */
export function stageKeyFor(label: string, taken: ReadonlySet<string>): StageKey {
  const base =
    label
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 34)
      .replace(/_+$/, "") || "stage";
  let key = base;
  for (let n = 2; taken.has(key); n++) key = `${base}_${n}`;
  return key;
}

/** The project's stages in order. */
function stagesOf(t: Tables, projectId: UUID): ProjectStage[] {
  return t.project_stages.filter((stage) => stage.project_id === projectId).sort((a, b) => a.position - b.position);
}

/** Positions 1..N in the given order. */
function renumber(stages: readonly ProjectStage[]): void {
  stages.forEach((stage, index) => {
    stage.position = index + 1;
  });
}

/** Every stage key the project has used: its stages, and those its pictures, samples, research and AI log name. */
function usedKeys(t: Tables, projectId: UUID): Set<string> {
  const keys = new Set<string>();
  for (const stage of t.project_stages) if (stage.project_id === projectId) keys.add(stage.stage);
  for (const rows of [t.project_items, t.samples, t.research_runs, t.ai_actions] as { project_id: UUID | null; stage: StageKey | null }[][]) {
    for (const row of rows) if (row.project_id === projectId && row.stage) keys.add(row.stage);
  }
  return keys;
}

/** Refuses a name another stage of the project has (case aside). */
function checkUnique(stages: readonly ProjectStage[], label: string, self: ProjectStage | null): void {
  const lower = label.toLowerCase();
  if (stages.some((stage) => stage !== self && stage.label.toLowerCase() === lower)) {
    throw new EditError(`Another stage is already called ${label}.`);
  }
}

/**
 * "Add a stage": a stage of the student's own, empty, after `after` (or just before the final
 * stage when `after` is null, the final stage or not found). Returns the new stage.
 */
export function addStage(t: Tables, owner: Profile, projectId: UUID, input: { label: string; after?: StageKey | null }, ctx: EditContext): ProjectStage {
  const project = ownProject(t, owner, projectId);
  const stages = stagesOf(t, project.id);
  if (stages.length >= MAX_STAGES) throw new EditError(`A project has ${MAX_STAGES} stages at most.`);
  const label = cleanStageLabel(input.label);
  checkUnique(stages, label, null);
  const stage: ProjectStage = {
    id: ctx.newId(),
    project_id: project.id,
    stage: stageKeyFor(label, usedKeys(t, project.id)),
    label,
    is_custom: true,
    skipped_at: null,
    position: 0,
    title: null,
    body: null,
    completed_at: null,
    checklist: [],
    assistant_notes: [],
  };
  const afterIndex = input.after ? stages.findIndex((candidate) => candidate.stage === input.after) : -1;
  const finalIndex = stages.findIndex((candidate) => candidate.stage === "final");
  const at = afterIndex >= 0 && input.after !== "final" ? afterIndex + 1 : finalIndex >= 0 ? finalIndex : stages.length;
  stages.splice(at, 0, stage);
  t.project_stages.push(stage);
  renumber(stages);
  touch(project, ctx);
  return stage;
}

/** Renames a stage; its key, chapter anchor and links stay. */
export function renameStage(t: Tables, owner: Profile, projectId: UUID, key: StageKey, label: string, ctx: EditContext): ProjectStage {
  const { project, stage } = ownStage(t, owner, projectId, key);
  const clean = cleanStageLabel(label);
  checkUnique(stagesOf(t, project.id), clean, stage);
  stage.label = clean;
  touch(project, ctx);
  return stage;
}

/**
 * Skips a stage (it leaves the progress count and the portfolio page) or brings it back. Its
 * done date stays, so a stage brought back is as it was.
 */
export function setStageSkipped(t: Tables, owner: Profile, projectId: UUID, key: StageKey, skipped: boolean, ctx: EditContext): ProjectStage {
  const { project, stage } = ownStage(t, owner, projectId, key);
  if (ALWAYS_ON.includes(key)) {
    throw new EditError("Your portfolio page is built on the brief and the final stage, so they cannot be skipped.");
  }
  stage.skipped_at = skipped ? (stage.skipped_at ?? ctx.now) : null;
  touch(project, ctx);
  return stage;
}

/**
 * Moves a stage to `toPosition` (1 first), between the brief and the final stage: positions
 * past them are clamped. Returns the stage's new position.
 */
export function moveStage(t: Tables, owner: Profile, projectId: UUID, key: StageKey, toPosition: number, ctx: EditContext): number {
  const { project, stage } = ownStage(t, owner, projectId, key);
  if (ALWAYS_ON.includes(key)) throw new EditError("The brief stays first and the final stage stays last.");
  if (!Number.isFinite(toPosition)) throw new EditError("That stage cannot move there.");
  const stages = stagesOf(t, project.id);
  const from = stages.indexOf(stage);
  stages.splice(from, 1);
  const briefIndex = stages.findIndex((candidate) => candidate.stage === "brief");
  const finalIndex = stages.findIndex((candidate) => candidate.stage === "final");
  const min = briefIndex >= 0 ? briefIndex + 1 : 0;
  const max = finalIndex >= 0 ? finalIndex : stages.length;
  const to = Math.max(min, Math.min(max, Math.trunc(toPosition) - 1));
  stages.splice(to, 0, stage);
  renumber(stages);
  touch(project, ctx);
  return stage.position;
}

/** "Move earlier" or "Move later": one place, refused at the ends. Returns the new position. */
export function moveStageBy(t: Tables, owner: Profile, projectId: UUID, key: StageKey, direction: "earlier" | "later", ctx: EditContext): number {
  const { stage } = ownStage(t, owner, projectId, key);
  const before = stage.position;
  const after = moveStage(t, owner, projectId, key, before + (direction === "earlier" ? -1 : 1), ctx);
  if (after === before) throw new EditError("That stage cannot move further.");
  return after;
}

/**
 * Removes a stage the student added. Its pictures move to the end of the project's references
 * (each once); samples and research runs in it keep their rows with no stage; the AI log keeps
 * its key (history). Returns its name and how many pictures moved.
 */
export function removeStage(t: Tables, owner: Profile, projectId: UUID, key: StageKey, ctx: EditContext): { label: string; movedToReferences: number } {
  const { project, stage } = ownStage(t, owner, projectId, key);
  if (!stage.is_custom || ALWAYS_ON.includes(key)) throw new EditError("Only stages you added can be removed. Skip this one instead.");
  const references = t.project_items.filter((link) => link.project_id === project.id && link.stage === null);
  let position = references.reduce((max, link) => Math.max(max, link.position), 0);
  let moved = 0;
  const links = t.project_items.filter((link) => link.project_id === project.id && link.stage === key).sort((a, b) => a.position - b.position);
  for (const link of links) {
    t.project_items.splice(t.project_items.indexOf(link), 1);
    if (references.some((reference) => reference.item_id === link.item_id)) continue;
    const reference = { ...link, stage: null, position: ++position };
    t.project_items.push(reference);
    references.push(reference);
    moved++;
  }
  for (const sample of t.samples) if (sample.project_id === project.id && sample.stage === key) sample.stage = null;
  for (const run of t.research_runs) if (run.project_id === project.id && run.stage === key) run.stage = null;
  t.project_stages.splice(t.project_stages.indexOf(stage), 1);
  renumber(stagesOf(t, project.id));
  touch(project, ctx);
  return { label: stage.label, movedToReferences: moved };
}

/**
 * Adds items to a stage's "Still needed" list (its template's list is saved first), skipping
 * ones it has (case aside). The Brief decoder's "Add milestones and checklists" uses it too.
 */
export function addChecklistItems(t: Tables, owner: Profile, projectId: UUID, key: StageKey, labels: readonly string[], ctx: EditContext): ProjectStage {
  const { project, stage } = ownStage(t, owner, projectId, key);
  if (stage.skipped_at) throw new EditError("This stage is skipped. Bring it back first.");
  const clean = labels.map((label) => label.replace(/\s+/g, " ").trim().slice(0, MAX_CHECKLIST_LABEL).trim());
  if (clean.length === 0 || clean.some((label) => !label)) throw new EditError("Write what is still needed.");
  const list = checklistOf(project, stage);
  const have = new Set(list.map((item) => item.label.toLowerCase()));
  for (const label of clean) {
    if (have.has(label.toLowerCase())) continue;
    have.add(label.toLowerCase());
    list.push({ label, done: false });
  }
  if (list.length > MAX_CHECKLIST) throw new EditError(`A stage lists ${MAX_CHECKLIST} things at most.`);
  stage.checklist = list;
  touch(project, ctx);
  return stage;
}

/**
 * Takes one item off a stage's list (its template's list is saved first). With `label`, the
 * item at `index` must still be that one, so a list changed elsewhere is never cut wrongly.
 */
export function removeChecklistItem(
  t: Tables,
  owner: Profile,
  projectId: UUID,
  key: StageKey,
  index: number,
  label: string | null,
  ctx: EditContext,
): ProjectStage {
  const { project, stage } = ownStage(t, owner, projectId, key);
  const list = checklistOf(project, stage);
  if (!Number.isInteger(index) || index < 0 || index >= list.length) throw new EditError("That item is not on the list.");
  if (label !== null && list[index].label !== label) throw new EditError("That list changed. Reload and try again.");
  stage.checklist = list.filter((_, i) => i !== index);
  touch(project, ctx);
  return stage;
}

/** Where a block of Assistant text came from, for "Add to stage notes". */
export interface AssistantSource {
  capability: AiActionCapability;
  /** The ai_actions row; marked applied. null for text from no logged action. */
  aiActionId: UUID | null;
}

/**
 * "Add to stage notes": appends a block to the end of a stage's notes, after a blank line, and
 * records it as the Assistant's (assistant_notes) so it is never taken for the student's own
 * words. Refused rather than cut when the notes would pass their limit. With an action, that
 * AI log row is marked applied. With no source (Notch's own rules, like the Range Planner's
 * counted Range Critic notes) the block is added as plain notes, with no Assistant label.
 */
export function appendStageNotes(
  t: Tables,
  owner: Profile,
  projectId: UUID,
  key: StageKey,
  text: string,
  source: AssistantSource | null,
  ctx: EditContext,
): ProjectStage {
  const { project, stage } = ownStage(t, owner, projectId, key);
  const block = text.replace(/\r\n?/g, "\n").trim();
  if (!block) throw new EditError("There is nothing to add.");
  const current = stage.body?.trim() ?? "";
  const body = current ? `${current}\n\n${block}` : block;
  if (body.length > MAX_STAGE_BODY) {
    throw new EditError(`That would make the ${stage.label} notes longer than ${MAX_STAGE_BODY.toLocaleString("en-IN")} characters. Shorten them first.`);
  }
  stage.body = body;
  if (source) {
    if (source.aiActionId) markAiApplied(t, owner, source.aiActionId, ctx);
    stage.assistant_notes = [
      ...(stage.assistant_notes ?? []),
      { text: block, capability: source.capability, ai_action_id: source.aiActionId, added_at: ctx.now },
    ];
  }
  touch(project, ctx);
  return stage;
}
