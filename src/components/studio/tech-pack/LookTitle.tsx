"use client";

import { Pencil } from "lucide-react";
import { useEffect, useRef, useState, type Ref } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";

// The look name, the page's h1 (TechPack.dc.html:31: serif 40, line height 1), renamed in
// place like the Workbench project title: the pencil swaps it for a field set in the same
// type. Enter or leaving the field saves, Escape puts the old name back; after Enter or
// Escape focus returns to the pencil. An empty name is never saved. While the field is open
// the h1 stays for screen readers, so the page always has its one heading.

export interface LookTitleProps {
  name: string;
  onRename: (name: string) => void;
  /** The h1, so the builder can move focus to it after "Start a tech pack". */
  headingRef?: Ref<HTMLHeadingElement>;
}

const TYPE = "font-serif text-34 leading-none md:text-40";

export function LookTitle({ name, onRename, headingRef }: LookTitleProps) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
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
    setValue(name);
    setEditing(true);
  }

  function save() {
    if (cancelled.current) return;
    const next = value.trim().replace(/\s+/g, " ");
    if (next && next !== name) onRename(next);
    setEditing(false);
  }

  if (editing) {
    return (
      <>
        <h1 ref={headingRef} tabIndex={-1} className="sr-only">
          {name}
        </h1>
        <input
          ref={inputRef}
          type="text"
          aria-label="Look name"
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
          className={cx(TYPE, "h-10 w-full min-w-0 border-0 border-b border-ink bg-transparent p-0 text-ink focus-visible:outline-offset-0")}
        />
      </>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-3">
      <h1 ref={headingRef} tabIndex={-1} className={cx(TYPE, "min-w-0 text-balance")}>
        {name}
      </h1>
      <Button ref={pencilRef} variant="quiet" size="sm" icon={Pencil} aria-label="Rename look" onClick={start} />
    </div>
  );
}
