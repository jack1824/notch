"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import type { ToolPicture } from "@/lib/data/range";
import { canAddLook, lookTitle, MAX_LOOKS } from "@/lib/range/looks";
import type { FabricSource } from "@/lib/range/summary";
import { GARMENT_SLOTS, LENGTH_LABELS, SLOT_LABELS, type GarmentSlot, type RangeCell, type RangeLook } from "@/lib/range/types";
import { LookMenu } from "./LookMenu";
import { SlotFlat } from "./SlotFlat";

// The range grid (RangePlanner.dc.html:35-53): a row per look, its number in serif with the
// look's menu, and a cell per garment slot. A filled cell shows the sketch (or the slot's flat
// in the piece's color), the garment's name and, in mono, its length and fabric; an empty one is
// a dashed box with a plus. Every cell is a button that opens the cell editor, named in full for
// screen readers ("Look 1, top: Boxy shirt, hip, indigo, Denim 10oz"), since color alone
// never says which color.
//
// From md the looks are the mockup's grid under a row of slot names (70px, then five equal
// columns, 8px gaps, rows 14px apart), each cell 66px tall with a 34 x 48 flat. On phones each
// look is its own block: its title, then its five slots two to a row, each with its slot's name.

export interface RangeGridProps {
  looks: RangeLook[];
  materials: readonly FabricSource[];
  sketches: readonly ToolPicture[];
  onEditCell: (lookNo: number, slot: GarmentSlot) => void;
  onName: (lookNo: number) => void;
  onMove: (lookNo: number, to: number) => void;
  onRemove: (lookNo: number) => void;
  onAddLook: () => void;
}

const COLUMNS = "md:grid-cols-[70px_repeat(5,minmax(0,1fr))]";

/** "Add a top to look 2", "Add outerwear to look 2", "Add an accessory to look 2". */
const ADD: Record<GarmentSlot, string> = {
  top: "a top",
  bottom: "a bottom",
  dress: "a dress",
  outerwear: "outerwear",
  accessory: "an accessory",
};

/** The fabric as the cell shows it: the linked material's current name, else the cell's text. */
function fabricOf(cell: RangeCell, materials: readonly FabricSource[]): string | null {
  const linked = cell.material_id ? materials.find((material) => material.id === cell.material_id)?.name : undefined;
  return (linked ?? cell.fabric)?.trim() || null;
}

export function RangeGrid({ looks, materials, sketches, onEditCell, onName, onMove, onRemove, onAddLook }: RangeGridProps) {
  return (
    <div className="flex flex-col gap-3.5">
      <div aria-hidden="true" className={cx("hidden items-end gap-2 md:grid", COLUMNS)}>
        <span />
        {GARMENT_SLOTS.map((slot) => (
          <span key={slot} className="pb-1.5 text-13 font-semibold text-ink-2">
            {SLOT_LABELS[slot]}
          </span>
        ))}
      </div>

      <ol aria-label="Looks" className="flex flex-col gap-6 md:gap-3.5">
        {looks.map((look, index) => {
          const lookNo = index + 1;
          const name = look.name?.trim();
          return (
            // Looks have no ids: their number is their place. The cells hold no state of their own.
            <li key={index} className={cx("grid grid-cols-2 gap-2", COLUMNS)}>
              <div className="col-span-2 flex items-center gap-2 border-b border-line pb-2 md:col-span-1 md:border-0 md:pb-0">
                <h2 className="flex min-w-0 flex-1 items-baseline gap-2 md:flex-col md:items-start md:gap-0.5">
                  <span className="sr-only">{lookTitle(look, lookNo)}</span>
                  <span aria-hidden="true" className="font-serif text-25 leading-none">
                    <span className="md:hidden">Look </span>
                    {lookNo}
                  </span>
                  <span aria-hidden="true" className="max-w-full truncate text-13 text-ink-2" title={name ?? undefined}>
                    {name ?? <span className="max-md:hidden">Look</span>}
                  </span>
                </h2>
                <LookMenu
                  lookNo={lookNo}
                  lookCount={looks.length}
                  onName={() => onName(lookNo)}
                  onMove={(to) => onMove(lookNo, to)}
                  onRemove={() => onRemove(lookNo)}
                  className="md:-mr-1"
                />
              </div>
              {GARMENT_SLOTS.map((slot) => (
                <CellButton
                  key={slot}
                  lookNo={lookNo}
                  slot={slot}
                  cell={look.cells[slot]}
                  fabric={look.cells[slot] ? fabricOf(look.cells[slot], materials) : null}
                  sketch={sketches.find((picture) => picture.id === look.cells[slot]?.sketch_item_id) ?? null}
                  onClick={() => onEditCell(lookNo, slot)}
                />
              ))}
            </li>
          );
        })}
      </ol>

      <div>
        {canAddLook(looks) ? (
          <Button variant="quiet" size="sm" icon={Plus} onClick={onAddLook} data-add-look="">
            Add a look
          </Button>
        ) : (
          <p className="text-13 text-ink-2">{`A range plan holds up to ${MAX_LOOKS} looks.`}</p>
        )}
      </div>
    </div>
  );
}

interface CellButtonProps {
  lookNo: number;
  slot: GarmentSlot;
  cell: RangeCell | null;
  fabric: string | null;
  sketch: ToolPicture | null;
  onClick: () => void;
}

function CellButton({ lookNo, slot, cell, fabric, sketch, onClick }: CellButtonProps) {
  const slotName = SLOT_LABELS[slot].toLowerCase();
  const slotLabel = <span className="text-12 text-ink-2 md:hidden">{SLOT_LABELS[slot]}</span>;

  if (!cell) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`Add ${ADD[slot]} to look ${lookNo}`}
        className="group flex min-h-[66px] cursor-pointer flex-col justify-center gap-1 border border-dashed border-line p-2 transition-colors hover:border-chalk hover:bg-card max-md:items-start md:h-[66px]"
      >
        {slotLabel}
        <Plus size={18} strokeWidth={1.75} aria-hidden className="text-chalk transition-colors group-hover:text-ink-2 md:mx-auto" />
      </button>
    );
  }

  const name = cell.category.trim();
  const length = cell.length ? LENGTH_LABELS[cell.length] : null;
  const described = [
    name || "an unnamed piece",
    cell.length ? LENGTH_LABELS[cell.length].toLowerCase() : null,
    cell.color?.name.toLowerCase() ?? null,
    fabric,
    sketch ? "with a sketch" : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Look ${lookNo}, ${slotName}: ${described}. Edit`}
      className="@container flex min-h-[66px] cursor-pointer flex-col justify-center gap-1 overflow-hidden border border-line bg-card p-2 text-left transition-colors hover:border-chalk md:h-[66px]"
    >
      {slotLabel}
      <span className="flex min-w-0 items-center gap-2 md:gap-2.5">
        {sketch?.src ? (
          <span className="block h-[42px] w-[30px] shrink-0 overflow-hidden bg-paper-2 md:h-12 md:w-[34px]">
            {/* A stored sketch at thumbnail size; next/image would only resize it again. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sketch.src} alt="" loading="lazy" className="size-full object-cover" />
          </span>
        ) : (
          <SlotFlat slot={slot} color={cell.color?.hex ?? null} className="h-[42px] w-[30px] md:h-12 md:w-[34px]" />
        )}
        <span className="flex min-w-0 flex-col gap-0.5">
          <span title={name || undefined} className={cx("truncate text-13 leading-[1.2] font-semibold", !name && "font-normal text-chalk")}>
            {name || "Name this piece"}
          </span>
          {/* Length and fabric on one line where the cell is wide enough (RangePlanner.dc.html:46),
              one under the other where it is not, so neither is cut short. */}
          {length || fabric ? (
            <span className="flex min-w-0 flex-col font-mono text-11 leading-[1.35] text-ink-2 @min-[200px]:flex-row @min-[200px]:gap-2">
              {length ? <span className="truncate">{length}</span> : null}
              {length && fabric ? (
                <span aria-hidden="true" className="hidden @min-[200px]:inline">
                  |
                </span>
              ) : null}
              {fabric ? <span className="truncate">{fabric}</span> : null}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
}
