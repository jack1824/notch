import { CircleAlert } from "lucide-react";
import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

// A sentence about a problem that is not a print check result: a setting out of range, a
// save that failed, a file too large to make, a field still to fill. Ink with the alert icon,
// as the Studio says such things (NewProjectSheet, TechPackBuilder); the status colors stay
// for check results only (docs/DESIGN_SYSTEM.md, Status colors).

export interface ProblemNoteProps extends ComponentProps<"p"> {
  /** 13 (default) or 12 px text. */
  size?: 12 | 13;
}

export function ProblemNote({ size = 13, className, children, ...props }: ProblemNoteProps) {
  return (
    <p className={cx("flex items-start gap-1.5 text-ink", size === 12 ? "text-12" : "text-13", className)} {...props}>
      <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="mt-px shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
