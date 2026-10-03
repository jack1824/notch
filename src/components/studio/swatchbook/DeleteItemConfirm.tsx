"use client";

import { Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { itemDeletionPreview } from "@/app/studio/actions";
import { Button } from "@/components/ui/Button";
import { settle } from "@/lib/saving";
import type { ItemUsage } from "@/lib/store/edits-delete";
import { deletionLines, type BookItem } from "./model";

// "Delete from Swatchbook" at the foot of the selected card's details (docs/plans/round3/m6.md
// B3, after "Looks similar"). Pressing it asks the store what uses the item
// (itemDeletionPreview) and replaces the row with an inline confirm that says, only where it
// applies, which projects and stages it leaves, which cover moves, what is deleted with it
// (repeats and colorways made from it) and what it comes out of. Focus goes to "Keep it";
// Escape is "Keep it" too (the Swatchbook's sheet routes its Escape here while asking). The
// Swatchbook does the deleting: the card goes at once and comes back if the save fails.

type Noun = "picture" | "note" | "link";

function nounOf(kind: BookItem["kind"]): Noun {
  return kind === "note" ? "note" : kind === "link" ? "link" : "picture";
}

export interface DeleteItemConfirmProps {
  item: BookItem;
  /** The confirm is showing (lifted, so the sheet's Escape and the Delete key reach it). */
  asking: boolean;
  onAskingChange: (asking: boolean) => void;
  onDelete: (item: BookItem) => void;
}

export function DeleteItemConfirm({ item, asking, onAskingChange, onDelete }: DeleteItemConfirmProps) {
  const headingId = useId();
  const keepRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const [usage, setUsage] = useState<{ id: string; value: ItemUsage } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const noun = nounOf(item.kind);
  const busy = Boolean(item.saving);
  // Read afresh each time it asks: what uses the item can change in between.
  if (!asking && usage) setUsage(null);
  const ready = asking && usage?.id === item.id ? usage.value : null;
  // The latest callback, so a new one on each render does not ask the store again.
  const onAskingChangeRef = useRef(onAskingChange);
  useEffect(() => {
    onAskingChangeRef.current = onAskingChange;
  });

  // Asking: read what uses it (also when the Delete key opened the confirm).
  const known = usage?.id === item.id;
  useEffect(() => {
    if (!asking || known) return;
    let live = true;
    void settle(itemDeletionPreview(item.id)).then((result) => {
      if (!live) return;
      if (result.ok) {
        setError(null);
        setUsage({ id: item.id, value: result.value });
      } else {
        setError(result.error);
        onAskingChangeRef.current(false);
      }
    });
    return () => {
      live = false;
    };
  }, [asking, known, item.id]);

  // Focus goes to "Keep it" once the confirm shows, with the whole confirm in view (its
  // scroll margin keeps it clear of the floating capture button).
  useEffect(() => {
    if (!ready) return;
    keepRef.current?.focus({ preventScroll: true });
    groupRef.current?.scrollIntoView({ block: "nearest" });
  }, [ready]);

  function keep() {
    onAskingChange(false);
    requestAnimationFrame(() => deleteRef.current?.focus());
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    keep();
  }

  if (ready) {
    return (
      <div
        ref={groupRef}
        role="group"
        aria-labelledby={headingId}
        onKeyDown={onKeyDown}
        className="flex scroll-mb-24 flex-col gap-3 border-t border-line pt-4"
      >
        <h3 id={headingId} className="text-15 font-semibold text-ink">
          Delete this {noun}?
        </h3>
        <ul className="flex flex-col gap-1.5">
          {deletionLines(ready).map((line) => (
            <li key={line} className="text-14 leading-normal text-ink-2">
              {line}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button variant="dark" size="sm" onClick={() => onDelete(item)}>
            Delete {noun}
          </Button>
          <Button ref={keepRef} variant="outline" size="sm" onClick={keep}>
            Keep it
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-4">
      <div>
        <Button
          ref={deleteRef}
          variant="quiet"
          size="sm"
          icon={Trash2}
          aria-disabled={busy || asking || undefined}
          onClick={() => {
            if (busy || asking) return;
            setError(null);
            onAskingChange(true);
          }}
        >
          {asking ? "Checking where it is used" : "Delete from Swatchbook"}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-13 text-ink-2">
          {error}
        </p>
      ) : null}
    </div>
  );
}
