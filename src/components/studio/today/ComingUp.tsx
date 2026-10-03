"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cx } from "@/lib/cx";
import type { ComingUpView } from "@/lib/data/coming-up";
import { ComingUpSheet, type ComingUpSheetEntry } from "./ComingUpSheet";

// The "Coming up" list on Today (Studio.dc.html:102-110, docs/SCREENS.md §4): mono dates in the
// accent, unconfirmed industry dates as a chalk "[date]", each row under a line. Calendar
// entries open "Edit date"; a project's due date opens the project (due dates are set in its
// details on the Workbench). The first five show, then "Show N more". "Add a date" at the end.

export interface ComingUpProps {
  entries: ComingUpView[];
  className?: string;
}

const SHOWN = 5;

const textControl =
  "touch-target inline-flex h-9 cursor-pointer items-center gap-1.5 self-start text-14 font-semibold text-accent transition-colors hover:text-accent-hover";

export function ComingUp({ entries, className }: ComingUpProps) {
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(false);
  // Kept while the sheet closes, so its title does not change as it fades.
  const [editing, setEditing] = useState<ComingUpSheetEntry | null>(null);
  const shown = expanded ? entries : entries.slice(0, SHOWN);
  const more = entries.length - shown.length;

  function edit(entry: ComingUpSheetEntry | null) {
    setEditing(entry);
    setOpen(true);
  }

  const addButton = (
    <button type="button" className={textControl} onClick={() => edit(null)}>
      <Plus size={16} strokeWidth={1.75} aria-hidden />
      Add a date
    </button>
  );

  return (
    <div className={cx("flex flex-col", className)}>
      {entries.length === 0 ? (
        <p className="border-t border-line pt-3 pb-1 text-15 text-ink-2">
          Nothing coming up. Add a date, or set a due date on a project.
        </p>
      ) : (
        <ul className="flex flex-col">
          {shown.map((entry) => (
            <li key={entry.id} className="border-t border-line">
              {entry.kind === "due" && entry.href ? (
                <Link href={entry.href} className={row} aria-label={`${entry.dateLabel}, ${entry.title}. Open project`}>
                  <RowContent entry={entry} />
                </Link>
              ) : (
                <button
                  type="button"
                  className={cx(row, "w-full cursor-pointer text-left")}
                  aria-label={`${entry.date ? entry.dateLabel : "Date not set"}, ${entry.title}. Edit`}
                  onClick={() =>
                    edit({ id: entry.id, title: entry.title, kind: entry.kind === "industry" ? "industry" : "personal", date: entry.date })
                  }
                >
                  <RowContent entry={entry} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className={cx("flex flex-wrap items-center gap-x-6", entries.length > 0 && "border-t border-line pt-1")}>
        {more > 0 ? (
          <button type="button" className={textControl} onClick={() => setExpanded(true)}>
            Show {more} more
          </button>
        ) : null}
        {addButton}
      </div>
      <ComingUpSheet open={open} onOpenChange={setOpen} entry={editing} />
    </div>
  );
}

const row = "flex items-baseline gap-4 py-3 transition-colors hover:bg-paper-2";

function RowContent({ entry }: { entry: ComingUpView }) {
  return (
    <>
      {entry.date ? (
        <time dateTime={entry.date} className="w-16 shrink-0 font-mono text-13 text-accent">
          {entry.dateLabel}
        </time>
      ) : (
        <span className="w-16 shrink-0 font-mono text-13 text-chalk">{entry.dateLabel}</span>
      )}
      <span className="min-w-0 text-15">{entry.title}</span>
    </>
  );
}
