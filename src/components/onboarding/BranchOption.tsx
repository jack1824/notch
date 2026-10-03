"use client";

import type { Ref } from "react";
import { cx } from "@/lib/cx";
import type { BranchChoice } from "./choices";

// One branch as a large radio card (Onboarding.dc.html:25-31): the name, the line about the
// work, and the mockup's dot. Shared by onboarding's discipline step and Settings, so the
// choice looks the same in both places. A real radio inside a label, so the arrow keys move
// the choice and the group is one tab stop; focus shows on the whole card. The chosen card is
// ink, as the mockup draws it; the indigo ring stays for keyboard focus.

export interface BranchOptionProps {
  option: BranchChoice;
  /** The radio group's name: "discipline". */
  name: string;
  checked: boolean;
  onChoose: (key: string) => void;
  /** Ids to add to the radio's description (an error line under the group). */
  describedBy?: string;
  inputRef?: Ref<HTMLInputElement>;
  className?: string;
}

export function BranchOption({ option, name, checked, onChoose, describedBy, inputRef, className }: BranchOptionProps) {
  const descriptionId = `${name}-${option.key}-description`;
  return (
    <label
      className={cx(
        "flex min-h-16 cursor-pointer items-center gap-3 border px-3.5 py-3 transition-colors",
        "has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-focus",
        checked ? "border-ink bg-ink text-on-ink" : "border-line bg-card text-ink hover:border-chalk",
        className,
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-16 font-semibold">{option.label}</span>
        <span id={descriptionId} className={cx("text-13", checked ? "text-on-ink/80" : "text-ink-2")}>
          {option.description}
        </span>
      </span>
      {/* The native radio, drawn as the mockup's dot: a 2px ring, and a 6px ring in the
          card's light text color once chosen. */}
      <input
        ref={inputRef}
        type="radio"
        name={name}
        value={option.key}
        checked={checked}
        onChange={() => onChoose(option.key)}
        aria-describedby={describedBy ? `${descriptionId} ${describedBy}` : descriptionId}
        className={cx(
          "size-5 shrink-0 cursor-pointer appearance-none rounded-full transition-colors focus-visible:outline-none",
          checked ? "border-[6px] border-on-ink" : "border-2 border-chalk",
        )}
      />
    </label>
  );
}
