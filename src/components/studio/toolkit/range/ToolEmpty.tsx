import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

// A tool's empty state in the Swatchbook's pattern (docs/SCREENS.md, "Rules for building from
// the v2 mockups"): the dotted canvas, one sentence and one action. A short status line over
// the sentence says what is missing.

export interface ToolEmptyProps {
  /** "No range plan yet" */
  status: string;
  /** One plain sentence on what the tool does with the student's work. */
  children: ReactNode;
  /** The one action: a Button. Left out when the page's header already offers it. */
  action?: ReactNode;
  /** A second, quieter way on (a link). */
  aside?: ReactNode;
  className?: string;
}

export function ToolEmpty({ status, children, action, aside, className }: ToolEmptyProps) {
  return (
    <div
      className={cx(
        "flex min-h-[360px] flex-1 items-center justify-center border border-line bg-canvas p-6 pattern-dots sm:p-8",
        className,
      )}
    >
      <div className="flex max-w-[480px] flex-col items-center gap-4 text-center">
        <p className="text-13 text-chalk">{status}</p>
        <p className="text-18 leading-normal text-ink-2">{children}</p>
        {action || aside ? (
          <div className="mt-2 flex flex-col items-center gap-3">
            {action}
            {aside}
          </div>
        ) : null}
      </div>
    </div>
  );
}
