"use client";

import { Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";

// The project title on the Workbench (Workbench.dc.html:28), serif 48 (34 on phones),
// renamed in place: the pencil swaps the heading for a field set in the same type. Enter or
// leaving the field saves, Escape puts the old name back; after Enter or Escape focus
// returns to the pencil. An empty name is never saved.

export interface ProjectTitleProps {
  title: string;
  onRename: (title: string) => void;
}

const TYPE = "font-serif text-34 leading-none md:text-48";

export function ProjectTitle({ title, onRename }: ProjectTitleProps) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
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
    setEditing(true);
  }

  function save() {
    if (cancelled.current) return;
    const next = value.trim().replace(/\s+/g, " ");
    if (next && next !== title) onRename(next);
    setEditing(false);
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
          maxLength={120}
          onChange={(event) => setValue(event.target.value)}
          onBlur={save}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              returnFocus.current = true;
              save();
            } else if (event.key === "Escape") {
              event.preventDefault();
              cancelled.current = true;
              returnFocus.current = true;
              setEditing(false);
            }
          }}
          className={cx(TYPE, "w-full min-w-0 border-0 border-b border-ink bg-transparent p-0 text-ink")}
        />
      </>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-3">
      <h1 className={cx(TYPE, "min-w-0 text-balance")}>{title}</h1>
      <Button ref={pencilRef} variant="quiet" size="sm" icon={Pencil} aria-label="Rename project" onClick={start} />
    </div>
  );
}
