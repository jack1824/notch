"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { studentOwnText } from "@/lib/ai/assistant-notes";
import { answerAsNotes } from "@/lib/research/answer";
import { snapshotOf } from "@/lib/research/runs";
import { resourceSave } from "@/lib/research/save";
import { researchSuggestions } from "@/lib/research/suggestions";
import { currentStudentUsername } from "@/lib/data/persona";
import { shellView, studentOf } from "@/lib/data/studio";
import { readTables } from "@/lib/store/db";
import * as edits from "@/lib/store/edits";
import { appendStageNotes } from "@/lib/store/edits-stages";
import { ownResearchRun, savedResearchItem } from "@/lib/store/edits-research";
import { editAsStudent, storeResearchItem, type SavedResearchItem } from "@/lib/store/student";

// The research panel's saves (the research judge report §1.4). Public endpoints, like every
// export of a "use server" file, so each checks its input and reads what it needs from the
// student's own research run: a save never trusts a title, address, credit, licence or picture
// sent by the browser. One tap saves to the Swatchbook and, when the drawer was opened from a
// project, to that project's stage.

const Id = z.string().trim().min(1).max(64);
const StageKey = z.string().regex(/^[a-z0-9_]{1,40}$/);
const ResourceIdSchema = z.string().regex(/^R([1-9]|1[0-9]|2[0-4])$/);

const INVALID: ActionResult<never> = { ok: false, error: "Something in that change was not valid." };

const SaveInput = z.object({
  runId: Id,
  resourceId: ResourceIdSchema,
  /** The project (and stage) to add it to as well; left out: the Swatchbook only. */
  projectId: Id.nullable().optional(),
  stage: StageKey.nullable().optional(),
});

async function ownRun(runId: string) {
  const [t, username] = await Promise.all([readTables(), currentStudentUsername()]);
  const owner = studentOf(t, username);
  return ownResearchRun(t, owner, runId, new Date().toISOString());
}

/**
 * Saves one resource of the student's run: its API picture when it may be kept, else the page's
 * picture as pasting the link would, else a link; with its page, title, publisher, credit,
 * licence and reference. A resource saved before answers with that item (alreadySaved).
 */
export async function saveResearchResource(input: z.input<typeof SaveInput>): Promise<ActionResult<SavedResearchItem>> {
  const parsed = SaveInput.safeParse(input);
  if (!parsed.success) return INVALID;
  const data = parsed.data;
  let resource;
  try {
    const run = await ownRun(data.runId);
    resource = snapshotOf(run).resources.find((candidate) => candidate.id === data.resourceId);
  } catch (error) {
    if (error instanceof edits.EditError) return { ok: false, error: error.message };
    throw error;
  }
  if (!resource) return { ok: false, error: "That resource is not in this research. Search again." };
  if (resource.kind === "search_link") return { ok: false, error: "Open that search to find something to save." };
  const save = resourceSave(resource);
  return storeResearchItem({
    fields: save.fields,
    saveVia: save.saveVia,
    imageUrl: save.imageUrl,
    imageHosts: save.imageHosts,
    projectId: data.projectId ?? undefined,
    stage: data.projectId ? (data.stage ?? null) : null,
  });
}

/**
 * The resources of the student's run that are in her Swatchbook now (an item saved from the
 * same record), with that item: the cards say "In your Swatchbook" after a reload, and stop
 * saying it once the item is deleted.
 */
export async function savedResearchResources(runId: string): Promise<ActionResult<{ resourceId: string; itemId: string }[]>> {
  const parsed = Id.safeParse(runId);
  if (!parsed.success) return INVALID;
  try {
    const [t, username] = await Promise.all([readTables(), currentStudentUsername()]);
    const owner = studentOf(t, username);
    const run = ownResearchRun(t, owner, parsed.data, new Date().toISOString());
    return {
      ok: true,
      value: snapshotOf(run).resources.flatMap((resource) => {
        const item = resource.kind === "search_link" ? null : savedResearchItem(t, owner, resource.ref);
        return item ? [{ resourceId: resource.id, itemId: item.id }] : [];
      }),
    };
  } catch (error) {
    if (error instanceof edits.EditError) return { ok: false, error: error.message };
    throw error;
  }
}

/**
 * The two questions under the research field to start from (researchSuggestions): the crafts
 * the project names in its title, description and the student's own stage text, else crafts
 * from Notch's craft list. Reads only; a project that is not hers gives the list's.
 */
export async function researchStarters(projectId: string | null): Promise<ActionResult<string[]>> {
  const parsed = Id.nullable().safeParse(projectId);
  if (!parsed.success) return INVALID;
  const [t, username] = await Promise.all([readTables(), currentStudentUsername()]);
  const owner = studentOf(t, username);
  const project = parsed.data ? t.projects.find((row) => row.id === parsed.data && row.owner_id === owner.id) : undefined;
  const texts = project
    ? [
        project.title,
        project.description,
        ...t.project_stages.filter((stage) => stage.project_id === project.id).map((stage) => studentOwnText(stage.body, stage.assistant_notes) ?? ""),
      ]
    : [];
  return { ok: true, value: researchSuggestions({ texts, rows: t.craft_sources, seed: project?.id ?? owner.id }) };
}

/** "Save somewhere else": the student's active projects, as the capture sheet offers them. */
export async function researchSaveTargets(): Promise<ActionResult<{ id: string; title: string }[]>> {
  const [t, username] = await Promise.all([readTables(), currentStudentUsername()]);
  const owner = studentOf(t, username);
  return { ok: true, value: shellView(t, owner).projects.map((project) => ({ id: project.id, title: project.title })) };
}

const NotesInput = z.object({ runId: Id, projectId: Id, stage: StageKey });

/**
 * "Add answer to stage notes": the written answer's claims with their quotes, its gaps and its
 * sources (title, publisher, licence, link: CC BY-SA asks for that credit) go at the end of the
 * stage's notes, marked as the Assistant's, and the AI log row is marked as applied.
 */
export async function addResearchToStage(input: z.input<typeof NotesInput>): Promise<ActionResult<null>> {
  const parsed = NotesInput.safeParse(input);
  if (!parsed.success) return INVALID;
  const data = parsed.data;
  return editAsStudent((t, owner, ctx) => {
    const run = ownResearchRun(t, owner, data.runId, ctx.now);
    const written = snapshotOf(run).outcome?.written;
    if (!written) throw new edits.EditError("This research has no written answer to add.");
    const notes = answerAsNotes(written, run.question);
    appendStageNotes(t, owner, data.projectId, data.stage, notes, { capability: "research_partner", aiActionId: written.aiActionId ?? null }, ctx);
    return null;
  });
}
