import Link from "next/link";
import { useId } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import type { StageToolLink } from "@/lib/stage-tools";

// The stage panel's "Tools for this stage" row (docs/plans/round3/n1.md §4f), between the
// hint and the content: a quiet link per tool the stage offers (stageToolLinks), "Open
// Fabric and trims" for a built one, the name and "Coming soon" for one that is not. No row
// when the stage offers none.

export interface StageToolsProps {
  links: readonly StageToolLink[];
  className?: string;
}

export function StageTools({ links, className }: StageToolsProps) {
  const labelId = useId();
  if (links.length === 0) return null;
  return (
    <div className={cx("flex flex-wrap items-center gap-x-3 gap-y-2", className)}>
      <span id={labelId} className="text-13 text-ink-2">
        Tools for this stage
      </span>
      <ul aria-labelledby={labelId} className="flex flex-wrap gap-2">
        {links.map((link) => (
          <li key={link.id}>
            <Button asChild variant="quiet" size="sm">
              <Link href={link.href}>
                {link.label}
                {link.comingSoon ? <span className="text-12 text-chalk">Coming soon</span> : null}
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
