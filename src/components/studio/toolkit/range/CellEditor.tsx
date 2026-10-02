"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ColorDot } from "@/components/ui/ColorDot";
import { Field, Select, TextInput } from "@/components/ui/Field";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import type { ToolPicture } from "@/lib/data/range";
import { emptyCell, MAX_TEXT } from "@/lib/range/looks";
import { GARMENT_LENGTHS, LENGTH_LABELS, SLOT_LABELS, type GarmentLength, type GarmentSlot, type RangeCell } from "@/lib/range/types";
import type { PaletteColor, UUID } from "@/lib/types";
import { PicturePicker } from "./PicturePicker";

// One cell of the range grid, edited in a sheet (docs/BRANCH_AI_PLAN.md §5.3: "Each cell:
// sketch thumbnail, category, length, color (from project palette), fabric (from materials
// tracker)"). Every change shows in the grid behind at once and saves with the plan's
// autosave; "Done" closes. A fabric comes from the project's materials (the cell keeps its id
// and name), or is typed when it is not tracked yet. "Clear this piece" empties the cell.
//
// Each change goes out as a patch of the fields it sets, applied by the planner to the cell as
// it is then, so a sketch that finishes uploading later never undoes what was typed meanwhile.

const PLACEHOLDERS: Record<GarmentSlot, string> = {
  top: "Boxy shirt",
  bottom: "Wide trouser",
  dress: "Apron dress",
  outerwear: "Chore coat",
  accessory: "Tool bag",
};

const NO_LENGTH = "none";
const LENGTH_OPTIONS = [
  { value: NO_LENGTH, label: "Not set" },
  ...GARMENT_LENGTHS.map((length) => ({ value: length, label: LENGTH_LABELS[length] })),
];

export interface CellEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lookNo: number;
  slot: GarmentSlot;
  /** The cell as the grid holds it now; null while it is empty. */
  cell: RangeCell | null;
  palette: PaletteColor[];
  fabrics: { material_id: UUID; name: string }[];
  sketches: ToolPicture[];
  projectId: UUID;
  materialsHref: string;
  /** A change to some of the cell's fields, applied to the cell as the grid holds it then. */
  onPatch: (patch: Partial<RangeCell>) => void;
  /** Empties the cell. */
  onClear: () => void;
}

type FabricMode = "none" | "other" | `m:${string}`;

function modeOf(cell: RangeCell | null, fabrics: CellEditorProps["fabrics"]): FabricMode {
  if (cell?.material_id && fabrics.some((fabric) => fabric.material_id === cell.material_id)) return `m:${cell.material_id}`;
  return cell?.fabric ? "other" : "none";
}

export function CellEditor({
  open,
  onOpenChange,
  lookNo,
  slot,
  cell,
  palette,
  fabrics,
  sketches,
  projectId,
  materialsHref,
  onPatch,
  onClear,
}: CellEditorProps) {
  const current = cell ?? emptyCell();
  // The sheet is keyed by the cell it opens on, so this starts from that cell each time.
  const [fabricMode, setFabricMode] = useState<FabricMode>(() => modeOf(cell, fabrics));
  const fabricHint = useId();
  const colorLabel = useId();
  const slotName = SLOT_LABELS[slot].toLowerCase();

  function change(patch: Partial<RangeCell>) {
    onPatch(patch);
  }

  function chooseFabric(mode: FabricMode) {
    setFabricMode(mode);
    if (mode === "none") change({ fabric: null, material_id: null });
    else if (mode === "other") change({ material_id: null });
    else {
      const picked = fabrics.find((fabric) => `m:${fabric.material_id}` === mode);
      if (picked) change({ fabric: picked.name, material_id: picked.material_id });
    }
  }

  const chosenColor = current.color ? palette.find((color) => color.hex === current.color?.hex.toUpperCase()) ?? current.color : null;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={`Look ${lookNo}, ${slotName}`}
      description="Changes save as you make them."
    >
      <div className="flex flex-col gap-5">
        <Field label="Garment" labelStyle="strong">
          <TextInput
            value={current.category}
            placeholder={PLACEHOLDERS[slot]}
            maxLength={MAX_TEXT.category}
            autoComplete="off"
            onChange={(event) => change({ category: event.target.value })}
          />
        </Field>

        <div className="flex flex-col gap-2">
          <span aria-hidden="true" className="text-14 font-semibold">
            Length
          </span>
          <OptionGroup
            aria-label="Length"
            options={LENGTH_OPTIONS}
            value={current.length ?? NO_LENGTH}
            onValueChange={(value) => change({ length: value === NO_LENGTH ? null : (value as GarmentLength) })}
          />
        </div>

        <div role="group" aria-labelledby={colorLabel} className="flex flex-col gap-2">
          <span id={colorLabel} className="text-14 font-semibold">
            Color
          </span>
          {palette.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center gap-4 py-1">
                {palette.map((color) => (
                  <ColorDot
                    key={color.hex}
                    name={color.name}
                    hex={color.hex}
                    shape="square"
                    selected={current.color?.hex.toUpperCase() === color.hex}
                    onClick={() => change({ color: { name: color.name, hex: color.hex } })}
                  />
                ))}
                <button
                  type="button"
                  aria-pressed={current.color === null}
                  onClick={() => change({ color: null })}
                  className="h-7 cursor-pointer rounded-full border border-line px-3 text-13 text-ink-2 transition-colors hover:border-chalk aria-pressed:border-ink aria-pressed:text-ink touch-target"
                >
                  No color
                </button>
              </div>
              <p className="text-13 text-ink-2">{chosenColor ? `Chosen: ${chosenColor.name}` : "No color chosen"}</p>
            </>
          ) : (
            <p className="text-13 text-ink-2">This project has no palette yet. Its colors show here once it has one.</p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <Field label="Fabric" labelStyle="strong" hint={
            <>
              From this project&apos;s fabrics.{" "}
              <Link href={materialsHref} className="font-semibold text-indigo hover:underline">
                Add fabrics in Fabric and trims
              </Link>
            </>
          } hintId={fabricHint}>
            <Select value={fabricMode} aria-describedby={fabricHint} onChange={(event) => chooseFabric(event.target.value as FabricMode)}>
              <option value="none">No fabric yet</option>
              {fabrics.map((fabric) => (
                <option key={fabric.material_id} value={`m:${fabric.material_id}`}>
                  {fabric.name}
                </option>
              ))}
              <option value="other">Another fabric, not tracked yet</option>
            </Select>
          </Field>
          {fabricMode === "other" ? (
            <Field label="Fabric name">
              <TextInput
                value={current.fabric ?? ""}
                placeholder="Offcuts"
                maxLength={MAX_TEXT.fabric}
                autoComplete="off"
                onChange={(event) => change({ fabric: event.target.value || null, material_id: null })}
              />
            </Field>
          ) : null}
        </div>

        <PicturePicker
          label="Sketch"
          pictures={sketches}
          value={current.sketch_item_id}
          onChange={(id) => change({ sketch_item_id: id })}
          projectId={projectId}
          stage="ideation"
          uploadLabel="Upload a sketch"
        />
      </div>

      <div className="mt-2 flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
        {cell ? (
          <Button
            variant="outline"
            size="md"
            onClick={() => {
              onClear();
              onOpenChange(false);
            }}
          >
            Clear this piece
          </Button>
        ) : null}
        <SheetClose asChild>
          <Button variant="primary" size="md" className="sm:ml-auto">
            Done
          </Button>
        </SheetClose>
      </div>
    </Sheet>
  );
}
