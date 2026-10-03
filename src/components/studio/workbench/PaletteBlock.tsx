"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { PaletteColor } from "@/lib/types";

// The project palette on the stage that shows it (the template's mood board stage;
// docs/plans/round3/m6.md, B2.3). With a palette: its chips, "Edit palette" (a remove button on
// each chip) and, when the stage's pictures now give other colors, "Update from these
// pictures". Without one: the colors found in the stage's pictures and "Use as the project
// palette", which Today's palette strip and the portfolio page's mood chapter then show. With
// neither, one line says where the colors come from. WorkbenchProject runs the saves
// (lockProjectPalette, removeProjectPaletteColor) and shows each change at once.

export interface PaletteBlockProps {
  palette: readonly PaletteColor[];
  /** The colors of the stage's pictures (palettePulledFrom). */
  moodPalette: readonly PaletteColor[];
  /** "Palette of Monsoon": the list's name for screen readers. */
  label: string;
  onLock: () => void;
  onRemoveColor: (color: PaletteColor) => void;
}

const sameColors = (a: readonly PaletteColor[], b: readonly PaletteColor[]) =>
  a.length === b.length && a.every((color, index) => color.hex.toUpperCase() === b[index]?.hex.toUpperCase());

export function PaletteBlock({ palette, moodPalette, label, onLock, onRemoveColor }: PaletteBlockProps) {
  const [editing, setEditing] = useState(false);

  if (palette.length === 0 && moodPalette.length === 0) {
    return <p className="text-13 text-chalk">Add pictures to this stage to find the project&rsquo;s colors.</p>;
  }

  const locked = palette.length > 0;
  const shown = locked ? palette : moodPalette;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span aria-hidden="true" className="text-13 text-ink-2">
          {locked ? "Palette" : "Colors in these pictures"}
        </span>
        <div className="flex flex-wrap gap-2 md:ml-auto">
          {locked ? (
            <>
              <Button variant="quiet" size="sm" aria-pressed={editing} onClick={() => setEditing((on) => !on)}>
                {editing ? "Done editing" : "Edit palette"}
              </Button>
              {moodPalette.length > 0 && !sameColors(palette, moodPalette) ? (
                <Button variant="quiet" size="sm" onClick={onLock}>
                  Update from these pictures
                </Button>
              ) : null}
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={onLock}>
              Use as the project palette
            </Button>
          )}
        </div>
      </div>
      {/* The named palette in one wrapping row: 28px chips with their names in mono, as
          named-palette labels are. */}
      <ul aria-label={locked ? label : `Colors in these pictures`} className="flex flex-wrap gap-x-5 gap-y-2.5">
        {shown.map((color) => (
          <li key={`${color.hex}-${color.name}`} className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="size-7 shrink-0 border border-line forced-color-adjust-none"
              style={{ backgroundColor: color.hex }}
            />
            <span className="font-mono text-12">{color.name}</span>
            {locked && editing ? (
              <button
                type="button"
                aria-label={`Remove ${color.name} from the palette`}
                onClick={() => onRemoveColor(color)}
                className="touch-target -ml-1 grid size-7 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink"
              >
                <X size={16} strokeWidth={1.75} aria-hidden />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
