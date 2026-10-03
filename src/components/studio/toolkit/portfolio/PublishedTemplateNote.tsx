"use client";

import Link from "next/link";
import { useState } from "react";

import { cx } from "@/lib/cx";
import { templateById } from "@/lib/templates";
import type { TemplateId } from "@/lib/types";

export interface PublishedTemplateNoteProps {
  /** The template on screen. */
  current: TemplateId;
  /** The template saved with the project (what the public page wears now). */
  saved: TemplateId;
  /** The public project page. */
  publicHref: string;
  className?: string;
}

/**
 * Under the template picker of a published project (docs/plans/round3/m7.md, A8 and B4): the
 * public project page wears the template saved with the project, and choosing one saves it,
 * so the live page changes with it. Says so, with the way to see it. A template only
 * previewed from a ?template= link (not chosen yet) is not the page's: the note then names
 * the one the page uses.
 */
export function PublishedTemplateNote({ current, saved, publicHref, className }: PublishedTemplateNoteProps) {
  // The template the generator opened on; once the student moves off it, every choice is saved.
  const [opened] = useState(current);
  const [chosen, setChosen] = useState(false);
  if (!chosen && current !== opened) setChosen(true);
  const usesThis = chosen || current === saved;

  return (
    <p role="status" className={cx("text-13 leading-normal text-ink-2", className)}>
      {usesThis
        ? "Your published page uses this template. "
        : `Your published page uses ${templateById(saved).name}. Choose a template to change it. `}
      <Link
        href={publicHref}
        className="touch-target font-semibold whitespace-nowrap text-ink underline decoration-1 underline-offset-4"
      >
        View page
      </Link>
    </p>
  );
}
