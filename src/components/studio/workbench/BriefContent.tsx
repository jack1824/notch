"use client";

import { Field, TextArea } from "@/components/ui/Field";

// The Brief stage's content (docs/SCREENS.md §6, rich text): the brief as written, or a
// field to write it in. What is typed here counts as the brief when publishing.

export interface BriefContentProps {
  /** The saved brief, or null when there is none yet. */
  body: string | null;
  draft: string;
  onDraftChange: (text: string) => void;
}

export function BriefContent({ body, draft, onDraftChange }: BriefContentProps) {
  if (body) {
    return (
      <div className="flex max-w-[620px] flex-col gap-3 text-15 leading-[1.6] text-ink">
        {body
          .split(/\n\s*\n/)
          .filter((paragraph) => paragraph.trim().length > 0)
          .map((paragraph, index) => (
            <p key={index}>{paragraph.trim()}</p>
          ))}
      </div>
    );
  }

  return (
    <Field label="Write your brief" className="max-w-[620px]">
      <TextArea rows={8} value={draft} onChange={(event) => onDraftChange(event.target.value)} />
    </Field>
  );
}
