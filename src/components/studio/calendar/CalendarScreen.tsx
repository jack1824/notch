"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ComingUpSheet, type ComingUpSheetEntry } from "@/components/studio/today/ComingUpSheet";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { cx } from "@/lib/cx";
import type { CalendarRowView, CalendarView } from "@/lib/data/coming-up";

// The Calendar (docs/SCREENS.md §4, "Coming up"): every date the student keeps, from today on
// in months, the industry dates still waiting for a day, and the past ones folded away. The
// same rows as Today's Coming up, which shows the next five: a calendar entry opens "Edit
// date" (ComingUpSheet), a project's due date opens the project on the Workbench, where it is
// set. No mockup draws this page: it follows Today's Coming up panel and Front Row's layout.

export interface CalendarScreenProps {
  calendar: CalendarView;
}

export function CalendarScreen({ calendar }: CalendarScreenProps) {
  const [open, setOpen] = useState(false);
  // Kept while the sheet closes, so its title does not change as it fades.
  const [editing, setEditing] = useState<ComingUpSheetEntry | null>(null);
  const { months, unconfirmed, past } = calendar;
  const empty = months.length === 0 && unconfirmed.length === 0 && past.length === 0;

  function edit(entry: ComingUpSheetEntry | null) {
    setEditing(entry);
    setOpen(true);
  }

  return (
    // Front Row's page padding; from lg it ends clear of the capture button.
    <div className="flex flex-col gap-4.5 px-4 py-5 md:px-8 md:py-6.5 lg:pb-24">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex min-w-0 grow flex-col gap-2">
          <h1 className="font-serif text-44 leading-none">Calendar</h1>
          <p className="max-w-[620px] text-15 text-ink-2">
            Juries, submissions and shows. The next five also show on Today, and due dates come from your projects.
          </p>
        </div>
        <Button variant="accent" size="md" icon={Plus} onClick={() => edit(null)}>
          Add a date
        </Button>
      </div>

      {empty ? (
        <Panel padding={22} gap={12}>
          <h2 className="font-serif text-30">No dates yet</h2>
          <p className="max-w-[560px] text-15 text-ink-2">
            Add your jury days, submissions and the shows you want to enter. A due date you set on a project shows here too.
          </p>
        </Panel>
      ) : (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <div className="flex min-w-0 flex-col gap-4 lg:flex-[1.6]">
            {months.length > 0 ? (
              months.map((month) => (
                <Panel key={month.key} title={month.label} titleSize={17} padding={20} gap={4} headerClassName="pb-2.5">
                  <Rows rows={month.rows} onEdit={edit} />
                </Panel>
              ))
            ) : (
              <Panel padding={20} gap={8}>
                <p className="text-15 text-ink-2">Nothing coming up. Add a date, or set a due date on a project.</p>
              </Panel>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-4 lg:flex-1">
            {unconfirmed.length > 0 ? (
              <Panel title="Dates to confirm" titleSize={17} padding={20} gap={4} headerClassName="pb-2.5">
                <p className="pb-2 text-14 text-ink-2">Industry dates without a confirmed day. Add the day when it is announced.</p>
                <Rows rows={unconfirmed} onEdit={edit} />
              </Panel>
            ) : null}
            {past.length > 0 ? (
              <Panel padding={20} gap={4}>
                <details className="group">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-17 font-semibold [&::-webkit-details-marker]:hidden">
                    <span>Past dates</span>
                    <span className="text-14 font-normal text-ink-2">
                      <span className="group-open:hidden">Show {past.length}</span>
                      <span className="hidden group-open:inline">Hide</span>
                    </span>
                  </summary>
                  <p className="pt-1 pb-2 text-14 text-ink-2">Kept until you remove them. Today only shows what is ahead.</p>
                  <Rows rows={past} onEdit={edit} past />
                </details>
              </Panel>
            ) : null}
          </div>
        </div>
      )}

      <ComingUpSheet open={open} onOpenChange={setOpen} entry={editing} />
    </div>
  );
}

const row = "flex w-full items-baseline gap-4 py-3 text-left transition-colors hover:bg-paper-2";

function Rows({ rows, onEdit, past = false }: { rows: CalendarRowView[]; onEdit: (entry: ComingUpSheetEntry) => void; past?: boolean }) {
  return (
    <ul className="flex flex-col">
      {rows.map((entry) => {
        const meta = metaOf(entry);
        const name = `${entry.date ? entry.dayLabel : "Date not set"}, ${entry.title}${meta ? `, ${meta}` : ""}`;
        return (
          <li key={entry.id} className="border-t border-line">
            {entry.kind === "due" && entry.href ? (
              <Link href={entry.href} className={row} aria-label={`${name}. Open project`}>
                <RowContent entry={entry} past={past} />
              </Link>
            ) : (
              <button
                type="button"
                className={cx(row, "cursor-pointer")}
                aria-label={`${name}. Edit`}
                onClick={() => onEdit({ id: entry.id, title: entry.title, kind: entry.kind === "industry" ? "industry" : "personal", date: entry.date })}
              >
                <RowContent entry={entry} past={past} />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const KIND_LABEL: Record<CalendarRowView["kind"], string | null> = { personal: null, industry: "Industry", due: "Project due date" };

/** "In 11 days | Industry". */
const metaOf = (entry: CalendarRowView) => [entry.relative, KIND_LABEL[entry.kind]].filter(Boolean).join(" | ");

function RowContent({ entry, past }: { entry: CalendarRowView; past: boolean }) {
  const meta = metaOf(entry);
  return (
    <>
      {entry.date ? (
        <time dateTime={entry.date} className={cx("w-24 shrink-0 font-mono text-13", past ? "text-ink-2" : "text-accent")}>
          {entry.dayLabel}
        </time>
      ) : (
        <span className="w-24 shrink-0 font-mono text-13 text-chalk">{entry.dayLabel}</span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-15">{entry.title}</span>
        {meta ? <span className="text-13 text-ink-2">{meta}</span> : null}
      </span>
    </>
  );
}
