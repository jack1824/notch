import { cx } from "@/lib/cx";
import type { ComingUpView } from "@/lib/data/studio";

// The "Coming up" list on Today (Studio.dc.html:102-110): mono dates in indigo, unconfirmed
// industry dates as a chalk "[date]" placeholder (docs/SCREENS.md §4), each row under a line.

export interface ComingUpProps {
  entries: ComingUpView[];
  className?: string;
}

export function ComingUp({ entries, className }: ComingUpProps) {
  if (entries.length === 0) {
    return (
      <p className={cx("border-t border-line pt-3 text-15 text-ink-2", className)}>
        Nothing coming up. Due dates from your projects show here.
      </p>
    );
  }

  return (
    <ul className={cx("flex flex-col gap-1", className)}>
      {entries.map((entry) => (
        <li key={entry.id} className="flex items-baseline gap-4 border-t border-line py-3">
          {entry.date ? (
            <time dateTime={entry.date} className="w-16 shrink-0 font-mono text-13 text-indigo">
              {entry.dateLabel}
            </time>
          ) : (
            <span className="w-16 shrink-0 font-mono text-13 text-chalk">
              <span aria-hidden="true">{entry.dateLabel}</span>
              <span className="sr-only">Date not set</span>
            </span>
          )}
          <span className="min-w-0 text-15">{entry.title}</span>
        </li>
      ))}
    </ul>
  );
}
