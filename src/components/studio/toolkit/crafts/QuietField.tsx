"use client";

import type { ComponentProps, Ref } from "react";
import { cx } from "@/lib/cx";

// Fields that read as the page until they are used: the craft study is a document the student
// writes into, so a step's title and notes look like the mockup's text (CraftDoc.dc.html:47-51:
// title 15/600, notes 14 ink-2 at 1.5) and show a 1px line on hover and a card fill with an ink
// border while focused, plus the global focus ring. Empty, they show the bracketed placeholder
// in chalk ("[Notes from the visit, as the artisans explained it]"). Each is named by an
// aria-label, since the page's layout, not a label, says what it is ("Step 01 notes").
// The notes grow with what is written (field-sizing), from one line. On touch screens each is
// at least 44px tall (the padding alone leaves a 15px title at 41).

const QUIET =
  "-mx-2 w-[calc(100%+16px)] min-w-0 border border-transparent bg-transparent px-2 text-ink transition-colors placeholder:text-chalk hover:border-line focus:border-ink focus:bg-card";

export interface QuietInputProps extends ComponentProps<"input"> {
  ref?: Ref<HTMLInputElement>;
}

export function QuietInput({ className, ...props }: QuietInputProps) {
  return (
    <input type="text" autoComplete="off" className={cx(QUIET, "py-0.5 pointer-coarse:min-h-11 pointer-coarse:py-2", className)} {...props} />
  );
}

export interface QuietTextareaProps extends ComponentProps<"textarea"> {
  ref?: Ref<HTMLTextAreaElement>;
}

export function QuietTextarea({ className, rows = 1, ...props }: QuietTextareaProps) {
  return (
    <textarea
      rows={rows}
      className={cx(QUIET, "field-sizing-content resize-none py-0.5 leading-normal pointer-coarse:min-h-11 pointer-coarse:py-2", className)}
      {...props}
    />
  );
}
