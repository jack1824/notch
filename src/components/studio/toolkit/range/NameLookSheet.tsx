"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import { MAX_TEXT } from "@/lib/range/looks";

// Names a look ("the rain dress"). The name titles the look in the Fit Log ("Look 4, the rain
// dress"); without one the title comes from the look's main piece (lookTitle). Kept in the
// field until "Save name", so typing never fights the cleaning the plan does on save.

export interface NameLookSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lookNo: number;
  name: string | null;
  /** The title without a name, "Look 4, chore coat", for the hint. */
  fallbackTitle: string;
  onSave: (name: string | null) => void;
}

export function NameLookSheet({ open, onOpenChange, lookNo, name, fallbackTitle, onSave }: NameLookSheetProps) {
  // Keyed by the look it opens on, so the field starts from its name each time.
  const [draft, setDraft] = useState(name ?? "");
  const hintId = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    onSave(draft.trim() === "" ? null : draft);
    onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={`Name look ${lookNo}`}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <Field
          label="Look name"
          labelStyle="strong"
          hint={`It titles the look in the Fit Log. Leave it empty for "${fallbackTitle}".`}
          hintId={hintId}
        >
          <TextInput
            value={draft}
            maxLength={MAX_TEXT.name}
            placeholder="the rain dress"
            autoComplete="off"
            aria-describedby={hintId}
            onChange={(event) => setDraft(event.target.value)}
          />
        </Field>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <SheetClose asChild>
            <Button variant="outline" size="md">
              Cancel
            </Button>
          </SheetClose>
          <Button type="submit" variant="primary" size="md">
            Save name
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
