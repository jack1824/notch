"use client";

import { Pencil } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { AssistantMark } from "@/components/studio/assistant/AssistantMark";
import { Button } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { cx } from "@/lib/cx";
import { MAX_TEXT } from "@/lib/saving";
import { cleanStageText, noteSegments, paragraphsOf } from "./stage-text";

// A stage's text (docs/SCREENS.md §6; docs/plans/round3/m6.md, B2.3). On the Brief it is the
// brief: as written on a sheet of paper with "Edit brief", or a tall field to write it in. On
// every other stage it is the stage's notes and its chapter title on the portfolio page: a
// quiet "Write about this stage" until there is text, then the title in serif and the
// paragraphs with "Edit text". Blocks the Assistant added with "Add to stage notes" are marked
// with its label while they are unchanged (stage-text.ts), so they are never taken for the
// student's own words.
//
// The text saves by itself (saveStageBody, through onSave) when the student leaves the field
// and after a short pause in typing, and says so in a quiet line under it; leaving the page
// flushes what is left. The chapter title saves on Enter or when the field is left. Once open,
// the field stays while the stage is on screen, so the refreshed page that brings the saved
// text never takes it away mid-sentence. Clearing the text saves it empty.

export interface StageTextProps {
  mode: "brief" | "notes";
  /** The text as it stands: what the student last typed, else the saved text ("" for none). */
  text: string;
  /** The text the store holds, as the page was given it (null for none). */
  saved: string | null;
  /** The saved chapter title (notes only). */
  title: string | null;
  /** The stage's name, the chapter title's placeholder. */
  stageLabel: string;
  /** The Assistant's blocks in the text (WorkbenchStageView.assistantNotes). */
  assistantNotes: readonly string[];
  onTextChange: (text: string) => void;
  /** Saves the text; resolves true once it is saved. */
  onSave: (text: string) => Promise<boolean>;
  /** Saves the chapter title ("" clears it); resolves true once it is saved. */
  onSaveTitle?: (title: string) => Promise<boolean>;
}

type SaveState = "idle" | "saving" | "saved" | "failed";

const SAVE_LINE: Record<SaveState, string> = { idle: "", saving: "Saving", saved: "Saved", failed: "Not saved" };

/** How long typing pauses before the text saves, in ms. */
const PAUSE = 1000;

export function StageText({
  mode,
  text,
  saved,
  title,
  stageLabel,
  assistantNotes,
  onTextChange,
  onSave,
  onSaveTitle,
}: StageTextProps) {
  const brief = mode === "brief";
  const [editing, setEditing] = useState(() => brief && cleanStageText(text) === "");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [titleValue, setTitleValue] = useState(title ?? "");
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  // Set by "Edit" and "Write about this stage": the field takes focus once it shows. Set by
  // "Done": focus goes back to the button that opens it again.
  const focusField = useRef(false);
  const focusEdit = useRef(false);
  // What the store holds as far as this field knows, so leaving it unchanged saves nothing.
  const stored = useRef(cleanStageText(saved ?? ""));
  const storedTitle = useRef((title ?? "").trim());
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
    if (editing && focusField.current) {
      focusField.current = false;
      const field = brief ? fieldRef.current : (titleRef.current ?? fieldRef.current);
      field?.focus();
      if (field instanceof HTMLTextAreaElement) field.setSelectionRange(field.value.length, field.value.length);
    } else if (!editing && focusEdit.current) {
      focusEdit.current = false;
      editRef.current?.focus();
    }
  }, [editing, brief]);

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
    if (cleanStageText(value) === stored.current) return;
    const number = ++saves.current;
    setSaveState("saving");
    void saveRef.current(value).then((ok) => {
      // Saves run one after another, so the store ends with the last one that worked.
      if (ok) stored.current = cleanStageText(value);
      if (number === saves.current) setSaveState(ok ? "saved" : "failed");
    });
  }

  function change(value: string) {
    setEditing(true);
    onTextChange(value);
    if (waiting.current) window.clearTimeout(waiting.current.timer);
    waiting.current = { text: value, timer: window.setTimeout(() => save(value), PAUSE) };
  }

  function saveTitle() {
    const next = titleValue.replace(/\s+/g, " ").trim();
    if (!onSaveTitle || next === storedTitle.current) return;
    storedTitle.current = next;
    void onSaveTitle(next).then((ok) => {
      if (!ok) storedTitle.current = (title ?? "").trim();
    });
  }

  function open() {
    focusField.current = true;
    setTitleValue(title ?? "");
    setEditing(true);
  }

  function done() {
    save(text);
    saveTitle();
    focusEdit.current = true;
    setEditing(false);
  }

  const hasText = cleanStageText(text) !== "";

  if (!editing && hasText) {
    const body = (
      <div className="flex max-w-[620px] flex-col gap-3 text-15 leading-[1.6] text-ink">
        {!brief && title ? <h3 className="font-serif text-22 leading-[1.15]">{title}</h3> : null}
        <WrittenText text={text} assistantNotes={assistantNotes} />
      </div>
    );
    const edit = (
      <Button ref={editRef} variant="quiet" size="sm" icon={Pencil} onClick={open}>
        {brief ? "Edit brief" : "Edit text"}
      </Button>
    );
    if (brief) {
      return (
        <div className="flex flex-1 flex-col gap-4 border border-line bg-paper px-5 py-4.5">
          {body}
          <div className="mt-auto flex justify-end">{edit}</div>
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-3">
        {body}
        <div>{edit}</div>
      </div>
    );
  }

  if (!editing) {
    // Notes with no text yet: one quiet row.
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Button ref={editRef} variant="quiet" size="sm" icon={Pencil} onClick={open}>
          Write about this stage
        </Button>
        <span className="text-13 text-chalk">Shown beside this chapter on your portfolio page.</span>
      </div>
    );
  }

  return (
    <div className={cx("flex max-w-[620px] flex-col gap-1.5", brief && "flex-1")}>
      {brief ? null : (
        <Field label="Chapter title" className="mb-2.5">
          <TextInput
            ref={titleRef}
            border="line"
            maxLength={120}
            placeholder={stageLabel}
            value={titleValue}
            onChange={(event) => setTitleValue(event.target.value)}
            onBlur={saveTitle}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                saveTitle();
              }
            }}
          />
        </Field>
      )}
      {/* The label inside Field grows too, so the brief's field reaches the bottom of the column. */}
      <Field label={brief ? "Write your brief" : "Write about this stage"} className={brief ? "flex-1 [&>label]:flex-1" : undefined}>
        {/* Resizing a field that already fills the space would only fight the layout. */}
        <TextArea
          ref={fieldRef}
          rows={brief ? 8 : 4}
          maxLength={MAX_TEXT.brief}
          value={text}
          onChange={(event) => change(event.target.value)}
          onBlur={(event) => save(event.target.value)}
          className={brief ? "flex-1 xl:resize-none" : undefined}
        />
      </Field>
      <div className="flex min-h-10 items-center justify-between gap-3">
        {/* Present while the field is, so each change of the line is announced. */}
        <p role="status" className="text-13 text-ink-2">
          {SAVE_LINE[saveState]}
        </p>
        {brief && !hasText ? null : (
          <Button variant="quiet" size="sm" onClick={done}>
            Done
          </Button>
        )}
      </div>
    </div>
  );
}

/** The text in paragraphs, the Assistant's blocks marked with its label. */
function WrittenText({ text, assistantNotes }: { text: string; assistantNotes: readonly string[] }) {
  const labelId = useId();
  return (
    <>
      {noteSegments(cleanStageText(text), assistantNotes).map((segment, index) =>
        segment.assistant ? (
          <div
            key={index}
            role="group"
            aria-labelledby={`${labelId}-${index}`}
            className="flex flex-col gap-2 border-l-2 border-dashed border-indigo pl-3.5"
          >
            <span id={`${labelId}-${index}`} className="flex items-center gap-1.5 text-12 text-ink-2">
              <AssistantMark size={12} />
              Added from the Assistant
            </span>
            {paragraphsOf(segment.text).map((paragraph, i) => (
              <p key={i} className="whitespace-pre-line">
                {paragraph}
              </p>
            ))}
          </div>
        ) : (
          paragraphsOf(segment.text).map((paragraph, i) => (
            <p key={`${index}-${i}`} className="whitespace-pre-line">
              {paragraph}
            </p>
          ))
        ),
      )}
    </>
  );
}
