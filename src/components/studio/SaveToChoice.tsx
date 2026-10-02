"use client";

import { useId, type ComponentProps } from "react";
import { cx } from "@/lib/cx";

export interface SaveToOption {
  /** What onChange reports: a project id, or the caller's own value for "Swatchbook only" and "Someday". */
  value: string;
  label: string;
}

export interface SaveToChoiceProps extends Omit<ComponentProps<"fieldset">, "onChange" | "children"> {
  /** In order: "Swatchbook only", each active project, "Someday" (MobileCapture.dc.html:39-44). */
  options: readonly SaveToOption[];
  value: string;
  onChange: (value: string) => void;
  legend?: string;
  /** The radio group's name; one is made up when left out. */
  name?: string;
}

/**
 * "Save to" (MobileCapture.dc.html:39-44): where a capture or a share goes, as a radio list
 * of 48px rows on card, the chosen row ringed in indigo. The capture sheet's destination
 * list, shared with the share page. Real radio inputs in labels, so the arrow keys move the
 * choice and the whole row is the target. Controlled: the caller keeps the value. Pass
 * `disabled` to lock it while saving.
 */
export function SaveToChoice({ options, value, onChange, legend = "Save to", name, className, ...rest }: SaveToChoiceProps) {
  const id = useId();
  return (
    <fieldset className={cx("flex flex-col gap-1", className)} {...rest}>
      <legend className="mb-1.5 text-13 text-ink-2">{legend}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className="flex min-h-12 cursor-pointer items-center gap-3 border border-line bg-card px-3 py-2 text-15 text-ink has-checked:border-indigo has-checked:ring-1 has-checked:ring-indigo has-checked:ring-inset"
        >
          <input
            type="radio"
            name={name ?? `${id}-save-to`}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="size-[18px] shrink-0 cursor-pointer accent-indigo"
          />
          <span className="min-w-0">{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}
