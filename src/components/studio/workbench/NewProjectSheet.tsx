"use client";

import { CircleAlert, Plus } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { createProject } from "@/app/studio/actions";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { settle } from "@/lib/saving";
import { ColorRadios } from "./ColorRadios";
import { PROJECT_COLORS, pickProjectColor } from "./project-colors";
import { PROJECT_TITLE_INPUT_MAX, normalizeProjectTitle, projectTitleProblem } from "./project-title";

// "New project" on the Workbench list (docs/SCREENS.md §6): a name and a color. "Create
// project" saves it (createProject in src/app/studio/actions.ts, with its stages from the
// student's discipline), then the new project opens on the Workbench at its Brief. The button
// says "Creating project" until the project page has loaded; a refused name or a failed save
// shows under the field and the sheet stays open. It opens from the header button, or from
// anywhere with /studio/workbench?new=1 (Today's empty state, the command menu); closing it
// clears ?new so a reload does not bring it back. The save runs outside any transition (an
// action awaited in one holds back navigation); only the push to the new page is one. A name
// over 120 characters is refused with a sentence (projectTitleProblem), never cut short.

export interface NewProjectSheetProps {
  /** The colors the student's projects wear, so a new one starts on another. */
  usedColors?: readonly string[];
  /**
   * The color the sheet starts on when ?new=1 opens it with the page: picked at random on the
   * server (pickProjectColor), so both sides render the same one and every entry point (Today,
   * a tool's empty state, the command menu) gets a random free color, as the button does.
   */
  initialColor?: string;
}

export function NewProjectSheet({ usedColors = [], initialColor }: NewProjectSheetProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const requested = searchParams.get("new") === "1";

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  // A random color the student's other projects do not wear yet (pickProjectColor), picked each
  // time the button opens the sheet, so it does not change while they type. Opened by ?new=1
  // (rendered on the server too) it starts on the one the server picked (initialColor).
  const [color, setColor] = useState<string>(() => initialColor ?? pickProjectColor(usedColors, () => 0));
  // What is wrong with the name, or why the project did not save.
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [opening, startOpening] = useTransition();
  const creating = saving || opening;
  const inputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const chosen = PROJECT_COLORS.find((option) => option.hex === color) ?? PROJECT_COLORS[0];

  function changeOpen(next: boolean) {
    // The sheet stays while the new project is saving and opening.
    if (!next && creating) return;
    if (next && !open) setColor(pickProjectColor(usedColors));
    setOpen(next);
    if (!next) {
      setError(null);
      // Drop ?new without asking the server for the page again.
      if (requested) window.history.replaceState(null, "", pathname);
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;
    const title = normalizeProjectTitle(name);
    const problem = projectTitleProblem(title);
    if (problem) {
      setError(problem);
      inputRef.current?.focus();
      return;
    }
    setError(null);
    setSaving(true);
    void (async () => {
      const result = await settle(createProject({ title, color }));
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        inputRef.current?.focus();
        return;
      }
      const { href } = result.value;
      // Keep the sheet open while the project page loads, without ?new, so going back to the
      // list does not open it again.
      setOpen(true);
      if (requested) window.history.replaceState(null, "", pathname);
      toast({ title: "Project created" });
      // A transition, so "Creating project" stays until the project page shows.
      startOpening(() => router.push(href));
    })();
  }

  return (
    <Sheet
      open={open || requested}
      onOpenChange={changeOpen}
      trigger={
        <Button variant="primary" size="md" icon={Plus}>
          New project
        </Button>
      }
      title="New project"
    >
      <form noValidate onSubmit={create} className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <Field label="Project name">
            <TextInput
              ref={inputRef}
              name="title"
              required
              autoFocus
              autoComplete="off"
              maxLength={PROJECT_TITLE_INPUT_MAX}
              value={name}
              onChange={(event) => {
                const next = event.target.value;
                setName(next);
                // Said as soon as the name runs too long (a paste, say), and gone once it fits.
                const problem = projectTitleProblem(normalizeProjectTitle(next));
                if (problem && next.trim()) setError(problem);
                else if (error && next.trim()) setError(null);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
          </Field>
          {error ? (
            // An alert, so a save that fails after the button was pressed is heard too.
            <p id={errorId} role="alert" className="flex items-center gap-1.5 text-13 text-ink">
              <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
              {error}
            </p>
          ) : null}
        </div>

        <ColorRadios
          options={PROJECT_COLORS}
          value={color}
          onChange={setColor}
          chosenName={chosen.name}
          name="color"
        />

        <Button type="submit" variant="primary" size="lg" aria-disabled={creating || undefined} className="w-full">
          {creating ? "Creating project" : "Create project"}
        </Button>
      </form>
    </Sheet>
  );
}
