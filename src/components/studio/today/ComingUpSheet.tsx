"use client";

import { CircleAlert } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { addCalendarEntry, removeCalendarEntry, updateCalendarEntry } from "@/app/studio/calendar-actions";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { OptionGroup, type OptionGroupOption } from "@/components/ui/OptionGroup";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import type { CalendarEntryKind, DateString } from "@/lib/types";
import { settle } from "@/lib/saving";

// "Add a date" and "Edit date" (docs/plans/round3/m8.md §5.3), from Coming up on Today and
// the Calendar page: what the date is for, whose date it is (the student's own, or an industry
// date such as a fashion week, whose day may not be confirmed yet) and the day. Saved through
// src/app/studio/calendar-actions.ts; the page's list follows from the server once it saves.
// A refused change says why under the form and the sheet stays open. Plain state, not a
// transition: an action awaited in one holds back the Studio's links.

export interface ComingUpSheetEntry {
  id: string;
  title: string;
  kind: CalendarEntryKind;
  date: DateString | null;
}

export interface ComingUpSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The entry to edit; null adds a new one. */
  entry: ComingUpSheetEntry | null;
}

const KINDS: readonly OptionGroupOption<CalendarEntryKind>[] = [
  { value: "personal", label: "Mine" },
  { value: "industry", label: "Industry" },
];

export function ComingUpSheet({ open, onOpenChange, entry }: ComingUpSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={entry ? "Edit date" : "Add a date"}>
      {/* The sheet's content unmounts when it closes, so each opening starts afresh. */}
      <EntryForm key={entry?.id ?? "new"} entry={entry} onDone={() => onOpenChange(false)} />
    </Sheet>
  );
}

function EntryForm({ entry, onDone }: { entry: ComingUpSheetEntry | null; onDone: () => void }) {
  const { toast } = useToast();
  const [title, setTitle] = useState(entry?.title ?? "");
  const [kind, setKind] = useState<CalendarEntryKind>(entry?.kind ?? "personal");
  const [date, setDate] = useState<string>(entry?.date ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const kindHintId = useId();
  const dateHintId = useId();

  // The title takes focus once the sheet has noted what opened it (Sheet returns focus there on
  // close). autoFocus would move focus first, and the sheet would remember the field instead.
  useEffect(() => {
    const timer = setTimeout(() => titleRef.current?.focus(), 0);
    return () => clearTimeout(timer);
  }, []);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const cleanTitle = title.trim().replace(/\s+/g, " ");
    if (!cleanTitle) {
      setError("Say what the date is for.");
      titleRef.current?.focus();
      return;
    }
    if (kind === "personal" && !date) {
      setError("Choose a date.");
      dateRef.current?.focus();
      return;
    }
    setError(null);
    setBusy("save");
    const input = { title: cleanTitle, kind, date: date || null };
    void (async () => {
      const result = entry ? await settle(updateCalendarEntry(entry.id, input)) : await settle(addCalendarEntry(input));
      setBusy(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast({ title: entry ? "Date saved" : "Date added" });
      onDone();
    })();
  }

  function remove() {
    if (!entry || busy) return;
    setError(null);
    setBusy("remove");
    void (async () => {
      const result = await settle(removeCalendarEntry(entry.id));
      setBusy(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast({ title: "Date removed" });
      onDone();
    })();
  }

  return (
    <form noValidate onSubmit={save} className="flex flex-col gap-5">
      <Field label="What is it?">
        <TextInput
          ref={titleRef}
          name="title"
          required
          autoComplete="off"
          maxLength={120}
          placeholder="Jury, graduation collection"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          aria-invalid={error && !title.trim() ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
      </Field>

      <div className="flex flex-col gap-1.5">
        <span className="text-13 text-ink-2" aria-hidden="true">
          Whose date
        </span>
        <OptionGroup
          aria-label="Whose date"
          aria-describedby={kindHintId}
          options={KINDS}
          value={kind}
          onValueChange={setKind}
        />
        <span id={kindHintId} className="text-13 text-ink-2">
          Industry dates are fashion weeks, competitions and shows.
        </span>
      </div>

      <Field
        label={kind === "personal" ? "Date" : "Date (optional)"}
        hint={kind === "industry" ? "Leave it empty until the day is confirmed." : undefined}
        hintId={dateHintId}
      >
        <TextInput
          ref={dateRef}
          type="date"
          name="date"
          required={kind === "personal"}
          min="2000-01-01"
          max="2100-12-31"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          aria-invalid={error && kind === "personal" && !date ? true : undefined}
          aria-describedby={kind === "industry" ? dateHintId : undefined}
        />
      </Field>

      {error ? (
        // An alert, so a save refused after the button was pressed is heard too.
        <p id={errorId} role="alert" className="flex items-center gap-1.5 text-13 text-ink">
          <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
          {error}
        </p>
      ) : null}

      <div className="flex flex-col gap-2.5">
        <Button type="submit" variant="accent" size="lg" aria-disabled={busy !== null || undefined} className="w-full">
          {busy === "save" ? "Saving date" : "Save date"}
        </Button>
        {entry ? (
          <Button type="button" variant="outline" size="lg" aria-disabled={busy !== null || undefined} className="w-full" onClick={remove}>
            {busy === "remove" ? "Removing date" : "Remove date"}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
