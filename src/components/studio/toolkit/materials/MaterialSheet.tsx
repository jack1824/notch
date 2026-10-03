"use client";

import Link from "next/link";
import { CircleAlert } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import {
  createMaterialAction,
  deleteMaterialAction,
  updateMaterialAction,
} from "@/app/studio/workbench/[projectId]/materials/actions";
import { PicturePicker } from "@/components/studio/toolkit/range/PicturePicker";
import { Button } from "@/components/ui/Button";
import { Field, Select, TextArea, TextInput } from "@/components/ui/Field";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import type { ToolPicture } from "@/lib/data/range";
import { formatAmount, formatQty, totalCost, totalQty } from "@/lib/materials/totals";
import { KIND_LABELS, MATERIAL_KINDS, MATERIAL_UNITS, UNIT_LABELS, type MaterialKind, type MaterialUnit, type QtyPerLook } from "@/lib/materials/types";
import { MAX_MATERIAL_TEXT, validateMaterial, type MaterialInput, type MaterialProblem } from "@/lib/materials/validate";
import { settle } from "@/lib/saving";
import type { UUID } from "@/lib/types";

// Adds a fabric or trim, or changes one (docs/BRANCH_AI_PLAN.md §5.5: kind, name, swatch,
// supplier, city, price per unit, unit, quantity per look, notes). The form checks itself with
// the engine's rules (validateMaterial) before it saves, and names each problem under its field;
// the totals under the quantities are the engine's (totalQty, totalCost). Deleting asks once,
// in place: range plan cells that used a fabric keep its name and lose the link.

export interface MaterialSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: UUID;
  /** The row being changed, or null for a new one. */
  material: { id: UUID; input: MaterialInput } | null;
  /** The looks a quantity can be entered for. */
  lookNos: number[];
  /**
   * Where a project with no looks yet gets them: the Range Planner when its branch has one,
   * else Looks planned in Project details on the Workbench.
   */
  looksHelp: { rangeHref: string | null; workbenchHref: string };
  pictures: ToolPicture[];
  onSaved: (name: string, isNew: boolean) => void;
  onDeleted: (name: string) => void;
}

const KIND_OPTIONS = MATERIAL_KINDS.map((kind) => ({ value: kind, label: KIND_LABELS[kind] }));
const PLACEHOLDER: Record<MaterialKind, string> = { fabric: "Denim 10oz", trim: "Horn buttons, 20 mm" };

/** A typed number, or null when empty; NaN when it is not a number ("93,5" reads as 93.5). */
function numberOf(text: string): number | null {
  const trimmed = text.trim().replace(",", ".");
  return trimmed === "" ? null : Number(trimmed);
}

export function MaterialSheet({
  open,
  onOpenChange,
  projectId,
  material,
  lookNos,
  looksHelp,
  pictures,
  onSaved,
  onDeleted,
}: MaterialSheetProps) {
  const start = material?.input;
  const [kind, setKind] = useState<MaterialKind>(start?.kind ?? "fabric");
  const [name, setName] = useState(start?.name ?? "");
  const [supplier, setSupplier] = useState(start?.supplier ?? "");
  const [city, setCity] = useState(start?.city ?? "");
  const [price, setPrice] = useState(start?.unit_price === null || start?.unit_price === undefined ? "" : String(start.unit_price));
  const [unit, setUnit] = useState<MaterialUnit>(start?.unit ?? "m");
  const [qty, setQty] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(start?.qty_per_look ?? {}).map(([look, value]) => [look, String(value)])),
  );
  const [notes, setNotes] = useState(start?.notes ?? "");
  const [swatch, setSwatch] = useState<UUID | null>(start?.swatch_item_id ?? null);
  // Checked once the student tries to save, then again as they fix each field.
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const ids = { name: useId(), price: useId(), qty: useId(), notes: useId(), error: useId() };

  // Every look with a quantity shows, even one past the plan, so nothing is hidden from the form.
  const looks = [...new Set([...lookNos, ...Object.keys(qty).map(Number)])].filter((no) => no >= 1).sort((a, b) => a - b);

  function input(): MaterialInput {
    const perLook: QtyPerLook = {};
    for (const [look, text] of Object.entries(qty)) {
      const value = numberOf(text);
      if (value !== null) perLook[look] = value;
    }
    const unitPrice = numberOf(price);
    return {
      kind,
      name,
      swatch_item_id: swatch,
      supplier: supplier.trim() || null,
      city: city.trim() || null,
      unit_price: unitPrice,
      unit,
      qty_per_look: perLook,
      notes: notes.trim() || null,
    };
  }

  const preview = input();
  const problems = checked ? validateMaterial(preview) : [];
  const previewQty = totalQty({ qty_per_look: preview.qty_per_look });
  const previewCost =
    preview.unit_price !== null && Number.isFinite(preview.unit_price) ? totalCost({ unit_price: preview.unit_price, qty_per_look: preview.qty_per_look }) : null;
  const problemFor = (field: MaterialProblem["field"]) => problems.filter((problem) => problem.field === field);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const value = input();
    setChecked(true);
    setError(null);
    if (validateMaterial(value).length > 0) return;
    setSaving(true);
    const result = material
      ? await settle(updateMaterialAction(material.id, value))
      : await settle(createMaterialAction(projectId, value));
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved(value.name.trim(), !material);
    onOpenChange(false);
  }

  async function remove() {
    if (!material || saving) return;
    setSaving(true);
    const result = await settle(deleteMaterialAction(material.id));
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      setConfirmDelete(false);
      return;
    }
    onDeleted(material.input.name);
    onOpenChange(false);
  }

  const unitWord = unit === "m" ? "metre" : unit;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={material ? `Edit ${material.input.name}` : "Add a material"}
      description="Totals and cost come from the price and the quantity each look uses."
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <span aria-hidden="true" className="text-14 font-semibold">
            Kind
          </span>
          <OptionGroup aria-label="Kind" options={KIND_OPTIONS} value={kind} onValueChange={setKind} />
        </div>

        <FieldWithProblems label="Name" problems={problemFor("name")} id={ids.name}>
          <TextInput
            required
            value={name}
            maxLength={MAX_MATERIAL_TEXT.name}
            placeholder={PLACEHOLDER[kind]}
            autoComplete="off"
            aria-invalid={problemFor("name").length > 0 || undefined}
            aria-describedby={problemFor("name").length > 0 ? ids.name : undefined}
            onChange={(event) => setName(event.target.value)}
          />
        </FieldWithProblems>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Supplier" labelStyle="strong">
            <TextInput value={supplier} maxLength={MAX_MATERIAL_TEXT.supplier} autoComplete="off" onChange={(event) => setSupplier(event.target.value)} />
          </Field>
          <Field label="City" labelStyle="strong">
            <TextInput value={city} maxLength={MAX_MATERIAL_TEXT.city} autoComplete="off" onChange={(event) => setCity(event.target.value)} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FieldWithProblems label={`Price per ${unitWord}, ₹`} problems={problemFor("unit_price")} id={ids.price}>
            <TextInput
              inputMode="decimal"
              value={price}
              placeholder="Leave empty until you know it"
              autoComplete="off"
              className="font-mono"
              aria-invalid={problemFor("unit_price").length > 0 || undefined}
              aria-describedby={problemFor("unit_price").length > 0 ? ids.price : undefined}
              onChange={(event) => setPrice(event.target.value)}
            />
          </FieldWithProblems>
          <Field label="Unit" labelStyle="strong">
            <Select value={unit} onChange={(event) => setUnit(event.target.value as MaterialUnit)}>
              {MATERIAL_UNITS.map((option) => (
                <option key={option} value={option}>
                  {UNIT_LABELS[option]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <fieldset aria-describedby={ids.qty} className="flex flex-col gap-2.5">
          <legend className="pb-2 text-14 font-semibold">{`Quantity per look, ${unit === "m" ? "metres" : UNIT_LABELS[unit].toLowerCase()}`}</legend>
          {looks.length > 0 ? (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {looks.map((look) => (
                <label key={look} className="flex flex-col gap-1.5">
                  <span className="text-13 text-ink-2">{`Look ${look}`}</span>
                  <TextInput
                    inputMode="decimal"
                    autoComplete="off"
                    value={qty[String(look)] ?? ""}
                    className="text-right font-mono"
                    onChange={(event) => setQty((current) => ({ ...current, [String(look)]: event.target.value }))}
                  />
                </label>
              ))}
            </div>
          ) : (
            <p className="text-13 text-ink-2">
              {"The project has no looks yet. "}
              {looksHelp.rangeHref ? (
                <>
                  <Link href={looksHelp.rangeHref} className="text-ink underline underline-offset-2 hover:text-ink-2 touch-target">
                    Plan them in the Range Planner
                  </Link>
                  , then add quantities here.
                </>
              ) : (
                <>
                  {"Set Looks planned in Project details (Project options on the "}
                  <Link href={looksHelp.workbenchHref} className="text-ink underline underline-offset-2 hover:text-ink-2 touch-target">
                    Workbench
                  </Link>
                  ), then add quantities here.
                </>
              )}
            </p>
          )}
          <p id={ids.qty} className="font-mono text-12 text-ink-2">
            {`Total ${formatQty(previewQty, unit)}${previewCost === null ? "" : `  |  ₹${formatAmount(previewCost)}`}`}
          </p>
          {problemFor("qty_per_look").map((problem) => (
            <p key={problem.message} className="text-13 font-semibold text-ink">
              {problem.message}
            </p>
          ))}
        </fieldset>

        <PicturePicker
          label="Swatch"
          pictures={pictures}
          value={swatch}
          onChange={(id) => setSwatch(id)}
          projectId={projectId}
          stage="materials"
          uploadLabel="Upload a swatch photo"
        />

        <FieldWithProblems label="Notes" problems={problemFor("notes")} id={ids.notes}>
          <TextArea
            rows={3}
            value={notes}
            maxLength={MAX_MATERIAL_TEXT.notes}
            placeholder="Content, width, shade, minimum order"
            onChange={(event) => setNotes(event.target.value)}
          />
        </FieldWithProblems>

        {error ? (
          <p id={ids.error} role="alert" className="flex items-start gap-2 text-14 font-semibold text-ink">
            <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
            {error}
          </p>
        ) : null}
        {problems.length > 0 ? (
          <p role="alert" className="flex items-start gap-2 text-14 font-semibold text-ink">
            <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
            {problems.length === 1 ? "One thing to fix before it saves." : `${problems.length} things to fix before it saves.`}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
          {material ? (
            confirmDelete ? (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Button variant="dark" size="md" onClick={remove} aria-disabled={saving}>
                  {`Delete ${material.input.name}`}
                </Button>
                <Button variant="outline" size="md" onClick={() => setConfirmDelete(false)}>
                  Keep it
                </Button>
              </div>
            ) : (
              <Button variant="outline" size="md" onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            )
          ) : (
            <SheetClose asChild>
              <Button variant="outline" size="md">
                Cancel
              </Button>
            </SheetClose>
          )}
          <Button type="submit" variant="primary" size="md" aria-disabled={saving} className="sm:ml-auto">
            {saving ? "Saving" : material ? "Save changes" : `Add ${kind === "fabric" ? "fabric" : "trim"}`}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function FieldWithProblems({ label, problems, id, children }: { label: string; problems: MaterialProblem[]; id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Field label={label} labelStyle="strong">
        {children}
      </Field>
      {problems.length > 0 ? (
        <p id={id} className="flex items-start gap-1.5 text-13 font-semibold text-ink">
          <CircleAlert size={14} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
          {problems.map((problem) => problem.message).join(" ")}
        </p>
      ) : null}
    </div>
  );
}
