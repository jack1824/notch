"use client";

import { Plus } from "lucide-react";
import { useId } from "react";
import { cx } from "@/lib/cx";
import type { Hex, PaletteColor } from "@/lib/types";

// The repeat's background (RepeatMaker.dc.html:54-58): the mockup's 32px squares, the chosen
// one in a 2px ink border, each named for screen readers and by its title on hover; then
// "Another color" (the browser's color picker, its square showing the color once chosen),
// and the color's name and hex in mono under them, so the choice never rests on color alone.

export interface BackgroundSwatchesProps {
  backgrounds: PaletteColor[];
  value: Hex;
  onChange: (hex: Hex) => void;
  disabled?: boolean;
  className?: string;
}

export function BackgroundSwatches({ backgrounds, value, onChange, disabled = false, className }: BackgroundSwatchesProps) {
  const labelId = useId();
  const known = backgrounds.find((color) => color.hex.toUpperCase() === value.toUpperCase());
  return (
    <div className={cx("flex flex-col gap-2", className)}>
      <span id={labelId} className="text-14 font-semibold">
        Background
      </span>
      <div role="group" aria-labelledby={labelId} className="flex flex-wrap items-center gap-2 pointer-coarse:gap-3">
        {backgrounds.map((color) => {
          const chosen = color.hex.toUpperCase() === value.toUpperCase();
          return (
            <button
              key={color.hex}
              type="button"
              aria-label={color.name}
              aria-pressed={chosen}
              title={color.name}
              disabled={disabled}
              onClick={() => onChange(color.hex)}
              className={cx(
                "touch-target size-8 shrink-0 cursor-pointer forced-color-adjust-none",
                chosen ? "border-2 border-ink" : "border border-line hover:border-chalk",
              )}
              style={{ backgroundColor: color.hex }}
            />
          );
        })}
        {/* The native picker is see-through over the square, so the square shows its focus. */}
        <label
          className={cx(
            "touch-target relative size-8 shrink-0 cursor-pointer overflow-hidden has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-focus",
            known ? "border border-line hover:border-chalk" : "border-2 border-ink",
          )}
          title="Another color"
          style={{ backgroundColor: known ? undefined : value }}
        >
          <span className="sr-only">Another color</span>
          {known ? (
            <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-card text-ink-2">
              <Plus size={16} strokeWidth={1.75} />
            </span>
          ) : null}
          <input
            type="color"
            value={value.toLowerCase()}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value.toUpperCase() as Hex)}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </label>
      </div>
      <p className="font-mono text-12 text-ink-2">
        {known?.name ?? "Your color"}, {value.toUpperCase()}
      </p>
    </div>
  );
}
