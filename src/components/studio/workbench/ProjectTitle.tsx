"use client";

import { CircleAlert, Pencil } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import { PROJECT_TITLE_INPUT_MAX, normalizeProjectTitle, projectTitleProblem } from "./project-title";

// The project title on the Workbench (Workbench.dc.html:28), serif 48 (34 on phones),
// renamed in place: the pencil swaps the heading for a field set in the same type. Enter or
// leaving the field saves, Escape puts the old name back; after Enter or Escape focus
// returns to the pencil. An empty name is never saved, and one over 120 characters keeps the
// field open with a sentence saying so (projectTitleProblem) instead of being cut short. A
// long name with no spaces breaks anywhere, so it never runs under the actions beside it.

export interface ProjectTitleProps {
  title: string;
  onRename: (title: string) => void;
}

const TYPE = "font-serif text-34 leading-none md:text-48";

export function ProjectTitle({ title, onRename }: ProjectTitleProps) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  // Why the typed name cannot be saved (too long), shown under the field.
  const [problem, setProblem] = useState<string | null>(null);
  const problemId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const pencilRef = useRef<HTMLButtonElement>(null);
  // Set by Enter and Escape: focus goes back to the pencil. Leaving the field by clicking
  // or tabbing elsewhere keeps focus where the student put it.
  const returnFocus = useRef(false);
  // Escape closes the field; the blur that follows must not save.
  const cancelled = useRef(false);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      pencilRef.current?.focus();
    }
  }, [editing]);

  function start() {
    cancelled.current = false;
    setValue(title);
    setProblem(null);
    setEditing(true);
  }

  function save() {
    if (cancelled.current) return true;
    const next = normalizeProjectTitle(value);
    // Empty puts the old name back; too long stays open to be shortened.
    const tooLong = next ? projectTitleProblem(next) : null;
    if (tooLong) {
      setProblem(tooLong);
      return false;
    }
    if (next && next !== title) onRename(next);
    setEditing(false);
    return true;
  }

  if (editing) {
    return (
      <>
        {/* The page keeps its one heading while the name is being edited. */}
        <h1 className="sr-only">{title}</h1>
        <input
          ref={inputRef}
          type="text"
          aria-label="Project name"
          value={value}
          maxLength={PROJECT_TITLE_INPUT_MAX}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? problemId : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            const next = normalizeProjectTitle(event.target.value);
            setProblem(next ? projectTitleProblem(next) : null);
          }}
          onBlur={save}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              returnFocus.current = save();
            } else if (event.key === "Escape") {
              event.preventDefault();
              cancelled.current = true;
              returnFocus.current = true;
              setEditing(false);
            }
          }}
          className={cx(TYPE, "w-full min-w-0 border-0 border-b border-ink bg-transparent p-0 text-ink")}
        />
        {problem ? (
          <p id={problemId} role="alert" className="flex items-center gap-1.5 text-13 text-ink">
            <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
            {problem}
          </p>
        ) : null}
      </>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-3">
      <h1 className={cx(TYPE, "min-w-0 text-balance wrap-anywhere")}>{title}</h1>
      <Button
        ref={pencilRef}
        variant="quiet"
        size="sm"
        icon={Pencil}
        aria-label="Rename project"
        onClick={start}
        className="shrink-0"
      />
    </div>
  );
}
