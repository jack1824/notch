"use client";

import { useId, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import type { ProjectColorOption } from "./project-colors";

// A project's color as a row of 28px swatches ("New project", "Project details"): native
// radios, so the group is one tab stop and the arrow keys move the choice. The chosen color's
// name shows on the right of the label. 10px apart as drawn, 16px on touch screens so the
// 44px tap areas do not overlap.

export interface ColorRadiosProps {
  options: readonly ProjectColorOption[];
  /** The chosen hex, or null when a custom hex is chosen (no swatch checked). */
  value: string | null;
  onChange: (hex: string) => void;
  /** The name shown beside the label: the chosen swatch's, or "Custom". */
  chosenName: ReactNode;
  name: string;
  className?: string;
}

export function ColorRadios({ options, value, onChange, chosenName, name, className }: ColorRadiosProps) {
  const labelId = useId();
  return (
    <div className={cx("flex flex-col gap-2.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span id={labelId} className="text-13 text-ink-2">
          Color
        </span>
        <span aria-hidden="true" className="text-13 text-ink">
          {chosenName}
        </span>
      </div>
      <div role="radiogroup" aria-labelledby={labelId} className="flex flex-wrap gap-2.5 pointer-coarse:gap-4">
        {options.map((option) => {
          const checked = option.hex === value;
          return (
            <label key={option.hex} className="touch-target size-7 cursor-pointer">
              <input
                type="radio"
                name={name}
                value={option.hex}
                checked={checked}
                onChange={() => onChange(option.hex)}
                aria-label={option.name}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={cx(
                  "absolute inset-0 forced-color-adjust-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-focus",
                  checked
                    ? "border-2 border-ink inset-ring-2 inset-ring-paper"
                    : "border border-line transition-colors hover:border-chalk",
                )}
                style={{ backgroundColor: option.hex }}
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}
