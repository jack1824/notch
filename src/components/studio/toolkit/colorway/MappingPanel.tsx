"use client";

import Link from "next/link";
import { useId } from "react";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Field";
import type { ColorwayVariant, MappingRow } from "@/lib/colorway";
import { cx } from "@/lib/cx";
import type { PaletteColor } from "@/lib/types";
import { SwapPopover } from "./SwapPopover";

// The selected colorway (Colorways.dc.html:64-82): its name, the color mapping (each of the
// print's colors, "to", its target, the part it colors and the target's name and hex, and a
// lock), the note on locks, and the actions. The target swatch opens a manual swap. On the
// original the rows list the print's own colors, and a lock there keeps that color in every
// colorway (src/lib/colorway variants.ts). "Lock all" locks the colorway you like, so
// regenerating passes it by (docs/SCREENS.md §16).

export type SaveState = { kind: "original" } | { kind: "new" } | { kind: "saving" } | { kind: "saved"; changed: boolean };

export interface MappingPanelProps {
  variant: ColorwayVariant;
  rows: readonly MappingRow[];
  /** The chosen palette's colors, offered first in a swap. */
  paletteColors: readonly PaletteColor[];
  save: SaveState;
  /** The Repeat Maker link under the actions. */
  repeatLink: { label: string; href: string };
  /** In the phone sheet the sheet's own title names the colorway. */
  showHeading?: boolean;
  onToggleLock: (index: number) => void;
  onLockAll: (locked: boolean) => void;
  onPick: (index: number, color: PaletteColor) => void;
  onSave: () => void;
  onDownload: () => void;
  onDelete: () => void;
  className?: string;
}

const SAVE_LABEL: Record<SaveState["kind"], string> = {
  original: "Save to project",
  new: "Save to project",
  saving: "Saving",
  saved: "Saved to project",
};

export function MappingPanel({
  variant,
  rows,
  paletteColors,
  save,
  repeatLink,
  showHeading = true,
  onToggleLock,
  onLockAll,
  onPick,
  onSave,
  onDownload,
  onDelete,
  className,
}: MappingPanelProps) {
  const hintId = useId();
  const changesId = useId();
  const original = variant.original;
  const allLocked = rows.length > 0 && rows.every((row) => row.locked);
  const saveOff = save.kind === "original" || save.kind === "saving" || (save.kind === "saved" && !save.changed);
  const changed = save.kind === "saved" && save.changed;
  const saveLabel = changed ? "Save changes" : SAVE_LABEL[save.kind];
  const describedBy = save.kind === "original" ? hintId : changed ? changesId : undefined;

  return (
    <div className={cx("flex flex-col gap-3.5", className)}>
      {showHeading ? (
        <div className="flex flex-col gap-3.5">
          <span className="text-13 text-ink-2">Selected</span>
          <h2 className="font-serif text-30 leading-none">{variant.name}</h2>
        </div>
      ) : null}

      <div className="flex items-baseline justify-between gap-3 pt-1.5">
        <h3 className="text-14 font-semibold">Color mapping</h3>
        <button
          type="button"
          onClick={() => onLockAll(!allLocked)}
          className="touch-target cursor-pointer text-13 text-ink underline decoration-line underline-offset-4 transition-colors hover:decoration-ink"
        >
          {original ? (allLocked ? "Keep none" : "Keep all") : allLocked ? "Unlock all" : "Lock all"}
        </button>
      </div>

      <ul className="flex flex-col">
        {rows.map((row) => (
          <li key={row.index} className="flex items-center gap-2 border-t border-line py-1.5">
            <span
              role="img"
              aria-label={`From ${row.fromName}, ${row.from}`}
              className="size-7 shrink-0 border border-line forced-color-adjust-none"
              style={{ backgroundColor: row.from }}
            />
            <span aria-hidden="true" className="text-12 text-ink-2">
              to
            </span>
            <SwapPopover
              part={row.part}
              current={{ name: row.toName, hex: row.to }}
              colors={paletteColors}
              disabled={original}
              onPick={(color) => onPick(row.index, color)}
            />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-13 font-semibold">{row.part}</span>
              <span className="truncate font-mono text-11 text-ink-2">
                {row.to} {row.toName}
              </span>
            </span>
            <Checkbox checked={row.locked} onChange={() => onToggleLock(row.index)} className="shrink-0 gap-1.5 text-13">
              {original ? "Keep" : "Lock"}
              <span className="sr-only"> {row.part}</span>
            </Checkbox>
          </li>
        ))}
      </ul>

      <p className="pt-1.5 text-13 leading-normal text-ink-2">
        {original
          ? "Keep a color to hold it in every colorway when you regenerate. Colorways are recolors of your own print; the design doesn't change."
          : "Locked colors stay when you regenerate. Colorways are recolors of your own print; the design doesn't change."}
      </p>

      <div className="mt-auto flex flex-col gap-2 pt-2">
        <Button
          variant="primary"
          size="md"
          className="w-full"
          aria-disabled={saveOff || undefined}
          aria-describedby={describedBy}
          onClick={saveOff ? undefined : onSave}
        >
          {saveLabel}
        </Button>
        {save.kind === "original" ? (
          <p id={hintId} className="text-13 text-ink-2">
            The original is the print itself. Pick a colorway to save it.
          </p>
        ) : null}
        {changed ? (
          <p id={changesId} className="text-13 text-ink-2">
            Saving the changes adds a new version of the picture to the project. The earlier one stays in your Swatchbook.
          </p>
        ) : null}
        <Button asChild variant="outline" size="md" className="w-full">
          <Link href={repeatLink.href}>{repeatLink.label}</Link>
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-1">
          <button
            type="button"
            onClick={onDownload}
            className="touch-target cursor-pointer text-13 text-ink underline decoration-line underline-offset-4 transition-colors hover:decoration-ink"
          >
            Download this colorway
          </button>
          {save.kind === "saved" ? (
            <button
              type="button"
              onClick={onDelete}
              className="touch-target cursor-pointer text-13 text-ink-2 underline decoration-line underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
            >
              Delete colorway
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
