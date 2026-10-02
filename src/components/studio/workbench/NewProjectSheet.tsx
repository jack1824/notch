"use client";

import { CircleAlert, Plus } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import { createProject } from "@/app/studio/actions";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import { SAVE_FAILED } from "@/lib/saving";

// "New project" on the Workbench list (docs/SCREENS.md §6): a name and a color. "Create
// project" saves it (createProject in src/app/studio/actions.ts, with its stages from the
// student's discipline), then the new project opens on the Workbench at its Brief. The button
// says "Creating project" until the project page has loaded; a refused name or a failed save
// shows under the field and the sheet stays open. It opens from the header button, or from
// anywhere with /studio/workbench?new=1 (Today's empty state, the command menu); closing it
// clears ?new so a reload does not bring it back.

/** The colors a project can start with; the student's own palette comes later. */
const PROJECT_COLORS = [
  { name: "Madder red", hex: "#8E3328" },
  { name: "Indigo", hex: "#2E3A87" },
  { name: "Moss", hex: "#2F3B2C" },
  { name: "Temple ochre", hex: "#7A5C10" },
  { name: "Denim", hex: "#3D4F6B" },
  { name: "Laterite", hex: "#B7793F" },
  { name: "Charcoal", hex: "#3B3F43" },
  { name: "Kumkum", hex: "#A12A2A" },
] as const;

export function NewProjectSheet() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const requested = searchParams.get("new") === "1";

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(PROJECT_COLORS[0].hex);
  // What is wrong with the name, or why the project did not save.
  const [error, setError] = useState<string | null>(null);
  const [creating, startCreating] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const colorLabelId = useId();
  const chosen = PROJECT_COLORS.find((option) => option.hex === color) ?? PROJECT_COLORS[0];

  function changeOpen(next: boolean) {
    // The sheet stays while the new project is saving and opening.
    if (!next && creating) return;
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
    const title = name.trim().replace(/\s+/g, " ");
    if (!title) {
      setError("Give the project a name.");
      inputRef.current?.focus();
      return;
    }
    setError(null);
    startCreating(async () => {
      let result: Awaited<ReturnType<typeof createProject>>;
      try {
        result = await createProject({ title, color });
      } catch {
        result = { ok: false, error: SAVE_FAILED };
      }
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
      // Part of this transition, so "Creating project" stays until the project page shows.
      startCreating(() => router.push(href));
    });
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
              maxLength={120}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error && event.target.value.trim()) setError(null);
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

        <div className="flex flex-col gap-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <span id={colorLabelId} className="text-13 text-ink-2">
              Color
            </span>
            <span aria-hidden="true" className="text-13 text-ink">
              {chosen.name}
            </span>
          </div>
          {/* Native radios: one tab stop, the arrow keys move the choice. 10px apart as
              drawn, 16px on touch screens so the 44px tap areas do not overlap. */}
          <div role="radiogroup" aria-labelledby={colorLabelId} className="flex flex-wrap gap-2.5 pointer-coarse:gap-4">
            {PROJECT_COLORS.map((option) => {
              const checked = option.hex === color;
              return (
                <label key={option.hex} className="touch-target size-7 cursor-pointer">
                  <input
                    type="radio"
                    name="color"
                    value={option.hex}
                    checked={checked}
                    onChange={() => setColor(option.hex)}
                    aria-label={option.name}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={cx(
                      "absolute inset-0 forced-color-adjust-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-focus",
                      checked
                        ? "border-2 border-ink inset-ring-2 inset-ring-paper"
                        : "border border-line transition-colors hover:border-chalk",
                    )}
                    style={{ backgroundColor: option.hex }}
                  />
                </label>
              );
            })}
          </div>
        </div>

        <Button type="submit" variant="primary" size="lg" aria-disabled={creating || undefined} className="w-full">
          {creating ? "Creating project" : "Create project"}
        </Button>
      </form>
    </Sheet>
  );
}
