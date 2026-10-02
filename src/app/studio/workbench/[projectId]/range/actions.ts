"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { looksInUse, type LookInUse } from "@/lib/data/range";
import { getStudioSession, toolStageOf } from "@/lib/data/toolkit-common";
import { MAX_LOOKS, renumberedLook } from "@/lib/range/looks";
import { GARMENT_LENGTHS, type LookRenumbering } from "@/lib/range/types";
import { MAX_TEXT } from "@/lib/saving";
import { EditError, ownProject, ownStage, setStageBody } from "@/lib/store/edits";
import { saveRangePlan } from "@/lib/store/edits-toolkit";
import { editAsStudent } from "@/lib/store/student";

// The Range Planner's saves (docs/SCREENS.md §23): the grid as the student holds it, with how
// the look numbers moved since the last save, so the project's fittings and material
// quantities follow their looks (saveRangePlan in src/lib/store/edits-toolkit.ts); what each
// look number holds now, read fresh before a removal is asked about; and a Range Critic note
// added to the stage's notes. Input is checked here (every export of a "use server" file is a
// public endpoint), cleaned again by the edits and answered with an ActionResult, never a throw.

const INVALID: ActionResult<never> = { ok: false, error: "Something in that change was not valid." };

const Id = z.string().min(1).max(64);
const Text = (max: number) => z.string().max(max).nullable();

// A little above the engine's limits (MAX_TEXT in src/lib/range/looks.ts), which cut what is
// longer; past these the input is not a range plan.
const Cell = z
  .object({
    sketch_item_id: Id.nullable(),
    category: z.string().max(200),
    length: z.enum(GARMENT_LENGTHS).nullable(),
    color: z.object({ name: z.string().max(80), hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/) }).nullable(),
    fabric: Text(300),
    material_id: Id.nullable(),
  })
  .nullable();

const Look = z.object({
  name: Text(200),
  cells: z.object({ top: Cell, bottom: Cell, dress: Cell, outerwear: Cell, accessory: Cell }),
});

const LookNo = z.number().int().min(1).max(1000);

const SaveInput = z.object({
  projectId: Id,
  looks: z.array(Look).max(MAX_LOOKS),
  renumbering: z.array(z.object({ from: LookNo, to: LookNo.nullable() })).max(1000),
  removeFittingsFor: z.array(LookNo).max(1000),
});

export interface RangePlanSaved {
  kind: "saved";
  updatedAt: string;
  /** Fittings deleted with their look (the student agreed first). */
  removedFittings: number;
  /** Looks whose material quantities were dropped with them, ascending. */
  droppedLooks: number[];
}

/**
 * Nothing was saved: these looks of the saved plan would go, but fittings are logged for them
 * that the student was not asked about (logged in another tab or on her phone since). The
 * planner puts them back (keepSavedLooks) and asks again if she removes them again.
 */
export interface RangePlanKept {
  kind: "kept";
  looks: { look_no: number; fittings: number }[];
}

/** Every saved look a renumbering removes, as the store reads it: named ones, and the ones past the new count. */
function removedLooks(renumbering: LookRenumbering, oldCount: number, newCount: number): Set<number> {
  const removed = new Set<number>();
  for (let no = 1; no <= oldCount; no++) {
    const named = renumbering.some((entry) => entry.from === no);
    if (named ? renumberedLook(no, renumbering) === null : no > newCount) removed.add(no);
  }
  return removed;
}

/**
 * Saves the project's range plan as the grid holds it; creates it the first time. Fittings of a
 * removed look go only when the student agreed for that look (`removeFittingsFor`, by saved
 * number); otherwise nothing is saved and the answer names the looks to keep.
 */
export async function saveRangePlanAction(
  projectId: string,
  looks: unknown,
  options: { renumbering: { from: number; to: number | null }[]; removeFittingsFor: number[] },
): Promise<ActionResult<RangePlanSaved | RangePlanKept>> {
  const parsed = SaveInput.safeParse({ projectId, looks, ...options });
  if (!parsed.success) return INVALID;
  const data = parsed.data;
  return editAsStudent((t, owner, ctx): RangePlanSaved | RangePlanKept => {
    const project = ownProject(t, owner, data.projectId);
    const existing = t.range_plans.find((plan) => plan.project_id === project.id);
    const removed = removedLooks(data.renumbering, existing?.looks.length ?? 0, data.looks.length);
    const agreed = new Set(data.removeFittingsFor);
    const unasked = new Map<number, number>();
    for (const fitting of t.fittings) {
      if (fitting.project_id !== project.id || !removed.has(fitting.look_no) || agreed.has(fitting.look_no)) continue;
      unasked.set(fitting.look_no, (unasked.get(fitting.look_no) ?? 0) + 1);
    }
    if (unasked.size > 0) {
      return {
        kind: "kept",
        looks: [...unasked].map(([look_no, fittings]) => ({ look_no, fittings })).sort((a, b) => a.look_no - b.look_no),
      };
    }
    const saved = saveRangePlan(t, owner, project.id, data.looks, ctx, {
      renumbering: data.renumbering,
      removeFittings: data.removeFittingsFor.length > 0,
    });
    return {
      kind: "saved",
      updatedAt: saved.plan.updated_at,
      removedFittings: saved.removedFittings.length,
      droppedLooks: [...new Set(saved.droppedQuantities.map((entry) => entry.look_no))].sort((a, b) => a - b),
    };
  });
}

/** What each look number holds now (fittings, material quantities), numbered as the store's plan is. */
export async function lookUsageAction(projectId: string): Promise<ActionResult<LookInUse[]>> {
  const id = Id.safeParse(projectId);
  if (!id.success) return INVALID;
  const { t, owner } = await getStudioSession();
  if (!t.projects.some((project) => project.id === id.data && project.owner_id === owner.id)) {
    return { ok: false, error: "That project is not in your Studio." };
  }
  return { ok: true, value: looksInUse(t, owner, id.data) };
}

/**
 * "Add to stage notes": a Range Critic note, as the panel words it, at the end of the notes of
 * the stage the Range Planner belongs to (after a blank line). Refused rather than cut when the
 * notes would grow past their limit.
 */
export async function addCriticNoteAction(projectId: string, text: string): Promise<ActionResult<{ stageLabel: string }>> {
  const parsed = z.object({ projectId: Id, text: z.string().trim().min(1).max(MAX_TEXT.note) }).safeParse({ projectId, text });
  if (!parsed.success) return INVALID;
  const data = parsed.data;
  return editAsStudent((t, owner, ctx) => {
    const project = ownProject(t, owner, data.projectId);
    const ref = toolStageOf(t, project, "range_planner");
    if (!ref || ref.key === "brief") throw new EditError("This project has no stage for the range plan. Add one on the Workbench first.");
    const { stage } = ownStage(t, owner, project.id, ref.key);
    const current = stage.body?.trim() ?? "";
    const body = current ? `${current}\n\n${data.text}` : data.text;
    if (body.length > MAX_TEXT.brief) {
      throw new EditError(`That would make the ${ref.label} notes longer than ${MAX_TEXT.brief.toLocaleString("en-IN")} characters. Shorten them first.`);
    }
    setStageBody(t, owner, project.id, ref.key, body, ctx);
    return { stageLabel: ref.label };
  });
}
