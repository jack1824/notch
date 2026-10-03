import { useId } from "react";
import { cx } from "@/lib/cx";

// The branches that are not open yet, as dashed pills under the choices
// (Onboarding.dc.html:33-41). Not selectable. Shared by onboarding and Settings.

export interface ComingSoonBranchesProps {
  labels: readonly string[];
  className?: string;
}

export function ComingSoonBranches({ labels, className }: ComingSoonBranchesProps) {
  const id = useId();
  if (labels.length === 0) return null;
  return (
    <div className={cx("flex flex-col gap-3.5", className)}>
      <h2 id={id} className="text-13 font-normal text-ink-2">
        Coming soon
      </h2>
      <ul aria-labelledby={id} className="flex flex-wrap gap-1.5">
        {labels.map((label) => (
          <li
            key={label}
            className="inline-flex h-7.5 items-center rounded-full border border-dashed border-line px-3 text-13 text-chalk"
          >
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
