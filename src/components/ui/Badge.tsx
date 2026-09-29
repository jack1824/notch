import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

export type BadgeProps = ComponentProps<"span">;

/**
 * A small role label ("Recruiter", "Brand") beside a name. Static text, not a control.
 * docs/mockups/FrontRow.dc.html:18 (`.badge`): 24px pill, padding 0 10, indigo-soft fill,
 * indigo text, 12px 600.
 */
export function Badge({ className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cx(
        "inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full bg-indigo-soft px-2.5 text-12 font-semibold text-indigo",
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}
