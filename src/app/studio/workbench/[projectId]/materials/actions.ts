"use server";

import * as z from "zod";
import type { ActionResult } from "@/app/studio/actions";
import { mergeBom } from "@/lib/data/materials";
import { bomForLook } from "@/lib/materials/totals";
import { MATERIAL_KINDS, MATERIAL_UNITS } from "@/lib/materials/types";
import { MAX_MATERIAL_TEXT, MAX_QTY, MAX_UNIT_PRICE, type MaterialInput } from "@/lib/materials/validate";
import { EditError, ownProject, saveTechPack } from "@/lib/store/edits";
import { createMaterial, deleteMaterial, updateMaterial } from "@/lib/store/edits-toolkit";
import { editAsStudent } from "@/lib/store/student";

// Fabric and trims' edits (docs/SCREENS.md §24): add, change and delete a material, and add a
// look's materials to the project's tech pack (docs/BRANCH_AI_PLAN.md §5.5, "Feeds the tech
// pack BOM"). The engine's checks (validateMaterial, run by the edits) give the sentences; the
// input is checked here first, since every export of a "use server" file is a public endpoint.
// The tech pack is saved through its own edit (saveTechPack in src/lib/store/edits.ts) with
// the bill of materials merged from the tracker (mergeBom: it adds lines and fills in empty
// fields, never changes what the student wrote), read inside the same write so a newer tech
// pack is never overwritten with an old one.

const INVALID: ActionResult<never> = { ok: false, error: "Something in that change was not valid." };

const Id = z.string().min(1).max(64);
// A little over the engine's limits, so the edit's sentence names what is too long.
const Text = (max: number) => z.string().max(max + 200).nullable();

const MaterialFields = z.object({
  kind: z.enum(MATERIAL_KINDS),
  name: z.string().max(MAX_MATERIAL_TEXT.name + 200),
  swatch_item_id: Id.nullable(),
  supplier: Text(MAX_MATERIAL_TEXT.supplier),
  city: Text(MAX_MATERIAL_TEXT.city),
  unit_price: z.number().finite().min(0).max(MAX_UNIT_PRICE).nullable(),
  unit: z.enum(MATERIAL_UNITS),
  qty_per_look: z.record(z.string().regex(/^[1-9]\d{0,3}$/), z.number().finite().min(0).max(MAX_QTY)),
  notes: Text(MAX_MATERIAL_TEXT.notes),
});

export async function createMaterialAction(projectId: string, input: MaterialInput): Promise<ActionResult<{ id: string }>> {
  const parsed = z.object({ projectId: Id, input: MaterialFields }).safeParse({ projectId, input });
  if (!parsed.success) return INVALID;
  return editAsStudent((t, owner, ctx) => ({ id: createMaterial(t, owner, parsed.data.projectId, parsed.data.input, ctx).id }));
}

/** Saves a material's whole row, as the form holds it. */
export async function updateMaterialAction(materialId: string, input: MaterialInput): Promise<ActionResult> {
  const parsed = z.object({ materialId: Id, input: MaterialFields }).safeParse({ materialId, input });
  if (!parsed.success) return INVALID;
  return editAsStudent((t, owner, ctx) => {
    updateMaterial(t, owner, parsed.data.materialId, parsed.data.input, ctx);
    return null;
  });
}

export async function deleteMaterialAction(materialId: string): Promise<ActionResult> {
  const parsed = Id.safeParse(materialId);
  if (!parsed.success) return INVALID;
  return editAsStudent((t, owner, ctx) => {
    deleteMaterial(t, owner, parsed.data, ctx);
    return null;
  });
}

export interface BomAdded {
  added: number;
  /** Lines the tech pack had, with an empty details or quantity filled in. */
  filled: number;
  /** Lines the tech pack had, kept as the student wrote them. */
  kept: number;
  /** Lines past the tech pack's row limit. */
  left: number;
}

/** "Add to the tech pack": look `lookNo`'s materials into the project's tech pack's bill of materials. */
export async function addLookToTechPackAction(projectId: string, lookNo: number): Promise<ActionResult<BomAdded>> {
  const parsed = z.object({ projectId: Id, lookNo: z.number().int().min(1).max(1000) }).safeParse({ projectId, lookNo });
  if (!parsed.success) return INVALID;
  const data = parsed.data;
  return editAsStudent((t, owner, ctx) => {
    const project = ownProject(t, owner, data.projectId);
    const pack = t.tech_packs.find((candidate) => candidate.project_id === project.id);
    if (!pack) throw new EditError("Start the tech pack first, then add the materials to it.");
    const materials = t.materials.filter((material) => material.project_id === project.id && material.owner_id === owner.id);
    const lines = bomForLook(materials, data.lookNo);
    if (lines.length === 0) throw new EditError(`No fabric or trim has a quantity for look ${data.lookNo} yet.`);
    const merged = mergeBom(pack.bom, lines);
    // Nothing to add or fill in: the tech pack stays as it is (and its updated time with it).
    if (merged.added === 0 && merged.filled === 0) return { added: 0, filled: 0, kept: merged.kept, left: merged.left };
    saveTechPack(
      t,
      owner,
      project.id,
      {
        look_name: pack.look_name,
        sizes: pack.sizes,
        sample_size: pack.sample_size,
        measurements: pack.measurements,
        bom: merged.bom,
        flats: pack.flats,
      },
      ctx,
    );
    return { added: merged.added, filled: merged.filled, kept: merged.kept, left: merged.left };
  });
}
