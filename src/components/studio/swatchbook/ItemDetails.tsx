"use client";

import { Pencil } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type Ref } from "react";
import { Button } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { MAX_TEXT } from "@/lib/saving";
import { detailSource, detailTitle, type BookItem } from "./model";

// The selected card's own words in the Swatchbook's detail panel (Swatchbook.dc.html:78-81):
// its title and where it came from, the student's note, and "Edit details". No mockup draws
// the editing, so it follows the Workbench's ProjectTitle: a quiet pencil beside the 18px
// title (from xl) or an "Edit details" button under the note (the sheet below xl, whose
// header holds the title) swaps them for a small form: Title, "Describe the picture" (the
// alt text public pages read out; images only) and Note, with "Save details" and "Cancel".
// A note is edited as its text alone. Escape cancels (the Swatchbook stops the sheet closing
// then, through Sheet's onEscapeKeyDown); saving or cancelling puts focus back on the pencil
// or the button. Once "Save details" is pressed, Cancel and Escape wait for the answer, so a
// cancelled edit is never saved after all; a form gone before the answer (another card, the
// sheet closed) toasts a failure. The Swatchbook saves (editItemDetails) and shows the saved
// words at once.

/** What "Edit details" saves, as the screen holds it. */
export interface ItemDetailsValue {
  title: string | null;
  altText: string | null;
  note: string | null;
}

/**
 * Where the item came from, linked to the page it was saved from when there is one (a pin, a
 * post, a site), which opens in a new tab. Inline, for a line of 14px ink-2 text.
 */
export function SourceLine({ item }: { item: BookItem }) {
  const text = detailSource(item);
  if (!item.sourceHref) return <>{text}</>;
  return (
    <a
      href={item.sourceHref}
      target="_blank"
      rel="noopener noreferrer"
      className="underline decoration-line underline-offset-4 transition-colors hover:text-ink hover:decoration-ink touch-target"
    >
      {text}
      <span className="sr-only">, opens in a new tab</span>
    </a>
  );
}

export interface ItemDetailsProps {
  item: BookItem;
  /**
   * The detail column (from xl) shows the title and source line here, with the pencil; the
   * sheet shows them in its own header and puts "Edit details" under the note instead.
   */
  showHeading: boolean;
  headingRef?: Ref<HTMLHeadingElement>;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  /** Saves the details: null once saved, else the sentence saying why not. */
  onSave: (details: ItemDetailsValue) => Promise<string | null>;
}

export function ItemDetails({ item, showHeading, headingRef, editing, onEditingChange, onSave }: ItemDetailsProps) {
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(editing);

  // The form has gone (saved or cancelled): focus, which went with it, returns to the pencil
  // or "Edit details". Left alone when the student had moved it elsewhere in the panel.
  useLayoutEffect(() => {
    const closed = wasEditing.current && !editing;
    wasEditing.current = editing;
    if (!closed) return;
    const active = document.activeElement;
    if (!active || active === document.body) editButton.current?.focus();
  }, [editing]);

  const canEdit = !item.saving;

  if (editing) {
    return (
      <>
        {/* The column keeps its heading while the details are being edited. */}
        {showHeading ? (
          <h2 ref={headingRef} tabIndex={-1} className="sr-only">
            {detailTitle(item)}
          </h2>
        ) : null}
        <DetailsForm item={item} onClose={() => onEditingChange(false)} onSave={onSave} />
      </>
    );
  }

  return (
    <>
      {showHeading ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-start justify-between gap-3">
            {/* Focusable from script only: "Looks similar" moves focus here after switching cards. */}
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="min-w-0 text-18 font-semibold wrap-break-word text-ink outline-offset-2"
            >
              {detailTitle(item)}
            </h2>
            {canEdit ? (
              // The 40px circle overlaps the line above and below, so the heading keeps its height.
              <Button
                ref={editButton}
                variant="quiet"
                size="sm"
                icon={Pencil}
                aria-label="Edit details"
                onClick={() => onEditingChange(true)}
                className="-my-2 shrink-0"
              />
            ) : null}
          </div>
          <p className="text-14 wrap-break-word text-ink-2">
            <SourceLine item={item} />
          </p>
        </div>
      ) : null}
      {/* A note item's text is its picture (DetailPicture); other items show their note here. */}
      {item.kind !== "note" && item.note ? (
        <p className="text-14 leading-[1.55] whitespace-pre-line wrap-break-word text-ink">{item.note}</p>
      ) : null}
      {!showHeading && canEdit ? (
        <Button
          ref={editButton}
          variant="quiet"
          size="sm"
          icon={Pencil}
          onClick={() => onEditingChange(true)}
          className="self-start"
        >
          Edit details
        </Button>
      ) : null}
    </>
  );
}

/** "" for nothing, so a field can hold it. */
function text(value: string | null): string {
  return value ?? "";
}

/** A one-line field as saved: spaces collapsed, and nothing when it is blank. */
function oneLine(value: string): string | null {
  return value.trim().replace(/\s+/g, " ") || null;
}

interface DetailsFormProps {
  item: BookItem;
  /** Cancelled, or saved: the form gives way to the details. */
  onClose: () => void;
  onSave: (details: ItemDetailsValue) => Promise<string | null>;
}

function DetailsForm({ item, onClose, onSave }: DetailsFormProps) {
  const ids = useId();
  const { toast } = useToast();
  const [title, setTitle] = useState(text(item.title));
  const [altText, setAltText] = useState(text(item.altText));
  const [note, setNote] = useState(text(item.note));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const noteInput = useRef<HTMLTextAreaElement>(null);

  const isNote = item.kind === "note";
  const isImage = item.kind === "image";

  // Start in the first field: the title, or a note's text.
  useEffect(() => {
    (isNote ? noteInput : titleInput).current?.focus();
  }, [isNote]);

  // Gone while saving (another card chosen, the sheet or the column closed): a failure can no
  // longer show here, so it goes to a toast.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const next: ItemDetailsValue = {
      title: isNote ? item.title : oneLine(title),
      altText: isImage ? oneLine(altText) : item.altText,
      // Line breaks stay in a note.
      note: note.trim() || null,
    };
    if (isNote && !next.note) {
      setError("Write the note first.");
      noteInput.current?.focus();
      return;
    }
    if (next.title === item.title && next.altText === item.altText && next.note === item.note) {
      onClose();
      return;
    }
    setSaving(true);
    setError(null);
    const problem = await onSave(next);
    if (!mounted.current) {
      if (problem) toast({ title: problem });
      return;
    }
    setSaving(false);
    if (problem) setError(problem);
    else onClose();
  }

  /** Cancel and Escape: the form closes, unless a save has been sent (it stays until the answer). */
  function cancel() {
    if (!saving) onClose();
  }

  function onKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      cancel();
    }
  }

  /** Cmd or Ctrl + Enter in a text area saves, as Enter does in the title. */
  function submitOnModEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  const altHintId = `${ids}-alt-hint`;

  return (
    <form onSubmit={submit} onKeyDown={onKeyDown} noValidate aria-label="Edit details" className="flex flex-col gap-4">
      {isNote ? null : (
        <Field label="Title">
          <TextInput
            ref={titleInput}
            maxLength={MAX_TEXT.title}
            placeholder={isImage ? "Name this picture" : "Name this link"}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
      )}
      {isImage ? (
        <Field
          label="Describe the picture"
          hint="Your portfolio reads this out to people who cannot see the picture."
          hintId={altHintId}
        >
          <TextArea
            border="ink"
            rows={3}
            maxLength={MAX_TEXT.alt}
            aria-describedby={altHintId}
            value={altText}
            onChange={(event) => setAltText(event.target.value)}
            onKeyDown={submitOnModEnter}
          />
        </Field>
      ) : null}
      <Field label="Note">
        <TextArea
          ref={noteInput}
          border="ink"
          rows={isNote ? 5 : 3}
          maxLength={MAX_TEXT.note}
          placeholder={isNote ? undefined : "What caught your eye?"}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          onKeyDown={submitOnModEnter}
        />
      </Field>
      <div className="flex flex-col gap-2">
        {/* Inserted when a save fails, so it is read out at once. */}
        {error ? (
          <p role="alert" className="text-14 font-semibold text-ink">
            {error}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button type="submit" variant="primary" size="sm" aria-disabled={saving || undefined}>
            {saving ? "Saving" : "Save details"}
          </Button>
          <Button variant="quiet" size="sm" aria-disabled={saving || undefined} onClick={cancel}>
            Cancel
          </Button>
        </div>
      </div>
    </form>
  );
}
