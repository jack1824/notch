"use client";

import { Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, TextArea } from "@/components/ui/Field";
import { MAX_TEXT } from "@/lib/saving";

// The Brief stage's content (docs/SCREENS.md §6, rich text): the brief as written, with
// "Edit brief", or a field to write it in. The field saves by itself (saveStageBody in
// src/app/studio/actions.ts, through onSave) when the student leaves it and after a short
// pause in typing, and says so in a quiet line under it. Once open, the field stays while
// the stage is on screen, so the refreshed page that brings the saved brief never takes it
// away mid-sentence. Clearing it saves an empty brief.
//
// Either one fills the content area down to the references strip where the stage panel is
// stretched (from xl), as the tech pack canvas does (Workbench.dc.html:57): the written brief
// on a sheet of its own, the field as a tall writing field. Below xl both take the height of
// their text.

export interface BriefContentProps {
  /** The brief as it stands: what the student last typed, else the saved brief ("" for none). */
  text: string;
  /** The brief the store holds, as the page was given it (null for none). */
  saved: string | null;
  onTextChange: (text: string) => void;
  /** Saves the text; resolves true once it is saved. */
  onSave: (text: string) => Promise<boolean>;
}

type SaveState = "idle" | "saving" | "saved" | "failed";

const SAVE_LINE: Record<SaveState, string> = { idle: "", saving: "Saving", saved: "Saved", failed: "Not saved" };

/** How long typing pauses before the brief saves, in ms. */
const PAUSE = 1000;

/** The brief as the store keeps it (src/lib/store/edits.ts, setStageBody). */
const clean = (text: string) => text.replace(/\r\n?/g, "\n").trim();

export function BriefContent({ text, saved, onTextChange, onSave }: BriefContentProps) {
  const [editing, setEditing] = useState(() => clean(text) === "");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  // Set by "Edit brief": the field takes focus once it shows.
  const focusField = useRef(false);
  // What the store holds as far as this field knows, so leaving it unchanged saves nothing.
  const stored = useRef(clean(saved ?? ""));
  // Text typed since the last save started, waiting for the pause.
  const waiting = useRef<{ text: string; timer: number } | null>(null);
  // Each save's number: only the latest one sets the line.
  const saves = useRef(0);
  // The latest onSave, for the save that leaving the page flushes.
  const saveRef = useRef(onSave);
  useEffect(() => {
    saveRef.current = onSave;
  });

  useEffect(() => {
    if (!editing || !focusField.current) return;
    focusField.current = false;
    const field = fieldRef.current;
    field?.focus();
    field?.setSelectionRange(field.value.length, field.value.length);
  }, [editing]);

  // Leaving the stage blurs the field, which saves; this catches what is left when the page
  // goes without a blur.
  useEffect(() => {
    const pending = waiting;
    return () => {
      if (!pending.current) return;
      window.clearTimeout(pending.current.timer);
      void saveRef.current(pending.current.text);
    };
  }, []);

  function save(value: string) {
    if (waiting.current) {
      window.clearTimeout(waiting.current.timer);
      waiting.current = null;
    }
    if (clean(value) === stored.current) return;
    const number = ++saves.current;
    setSaveState("saving");
    void saveRef.current(value).then((ok) => {
      // Saves run one after another, so the store ends with the last one that worked.
      if (ok) stored.current = clean(value);
      if (number === saves.current) setSaveState(ok ? "saved" : "failed");
    });
  }

  function change(value: string) {
    setEditing(true);
    onTextChange(value);
    if (waiting.current) window.clearTimeout(waiting.current.timer);
    waiting.current = { text: value, timer: window.setTimeout(() => save(value), PAUSE) };
  }

  if (!editing && clean(text) !== "") {
    return (
      <div className="flex flex-1 flex-col gap-4 border border-line bg-paper px-5 py-4.5">
        <div className="flex max-w-[620px] flex-col gap-3 text-15 leading-[1.6] text-ink">
          {text
            .split(/\n\s*\n/)
            .filter((paragraph) => paragraph.trim().length > 0)
            .map((paragraph, index) => (
              <p key={index}>{paragraph.trim()}</p>
            ))}
        </div>
        <div className="mt-auto flex justify-end">
          <Button
            variant="quiet"
            size="sm"
            icon={Pencil}
            onClick={() => {
              focusField.current = true;
              setEditing(true);
            }}
          >
            Edit brief
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex max-w-[620px] flex-1 flex-col gap-1.5">
      {/* The label inside Field grows too, so the field reaches the bottom of the column. */}
      <Field label="Write your brief" className="flex-1 [&>label]:flex-1">
        {/* Resizing a field that already fills the space would only fight the layout. */}
        <TextArea
          ref={fieldRef}
          rows={8}
          maxLength={MAX_TEXT.brief}
          value={text}
          onChange={(event) => change(event.target.value)}
          onBlur={(event) => save(event.target.value)}
          className="flex-1 xl:resize-none"
        />
      </Field>
      {/* Present while the field is, so each change of the line is announced. */}
      <p role="status" className="min-h-5 text-13 text-ink-2">
        {SAVE_LINE[saveState]}
      </p>
    </div>
  );
}
