"use client";

import { Check, Lock } from "lucide-react";
import type { ColorwayVariant } from "@/lib/colorway";
import { cx } from "@/lib/cx";
import type { PaletteColor } from "@/lib/types";
import { PictureCanvas } from "./PictureCanvas";

// One card in the colorway grid (Colorways.dc.html:48-61): the recolored print over its name
// and its colors as small chips. A toggle button: pressed is the selected card, drawn with the
// ink ring (the indigo ring is keyboard focus, docs/SCREENS.md "selected is the ink ring").
// A saved colorway says so; a colorway with every color locked shows the lock, since
// "Regenerate unlocked" passes it by.

/** The colorway's colors, each once, in the source colors' order (the biggest areas first). */
export function distinctColors(targets: readonly PaletteColor[]): PaletteColor[] {
  const seen = new Set<string>();
  return targets.filter((color) => {
    const hex = color.hex.toUpperCase();
    if (seen.has(hex)) return false;
    seen.add(hex);
    return true;
  });
}

export interface ColorwayCardProps {
  variant: ColorwayVariant;
  picture: HTMLCanvasElement | null;
  selected: boolean;
  saved: boolean;
  onSelect: () => void;
  className?: string;
}

export function ColorwayCard({ variant, picture, selected, saved, onSelect, className }: ColorwayCardProps) {
  const colors = distinctColors(variant.targets);
  const locked = !variant.original && variant.locks.length > 0 && variant.locks.every(Boolean);
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      data-colorway={variant.key}
      className={cx(
        "flex min-w-0 cursor-pointer flex-col border border-line bg-card p-2 text-left text-ink transition-colors",
        selected ? "ring-2 ring-ink" : "hover:border-chalk",
        className,
      )}
    >
      <span className="block h-[120px] w-full overflow-hidden bg-paper-2 lg:h-[150px]">
        <PictureCanvas picture={picture} />
      </span>
      <span className="flex items-center justify-between gap-2 px-0.5 pt-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-14 font-semibold">{variant.name}</span>
          {locked ? <Lock size={14} strokeWidth={1.75} aria-hidden className="shrink-0 text-ink-2" /> : null}
        </span>
        <span aria-hidden="true" className="flex shrink-0 gap-0.5">
          {colors.slice(0, 6).map((color) => (
            <span
              key={color.hex}
              className="size-3 border border-line forced-color-adjust-none"
              style={{ backgroundColor: color.hex }}
            />
          ))}
        </span>
      </span>
      {saved ? (
        <span className="flex items-center gap-1 px-0.5 pt-1 text-12 text-ink-2">
          <Check size={14} strokeWidth={1.75} aria-hidden />
          Saved to project
        </span>
      ) : null}
      <span className="sr-only">
        {`. Colors: ${colors.map((color) => color.name).join(", ")}.`}
        {locked ? " Every color locked." : ""}
      </span>
    </button>
  );
}
