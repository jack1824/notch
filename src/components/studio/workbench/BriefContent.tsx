"use client";

import { Field, TextArea } from "@/components/ui/Field";

// The Brief stage's content (docs/SCREENS.md §6, rich text): the brief as written, or a
// field to write it in. What is typed here counts as the brief when publishing.
//
// Either one fills the content area down to the references strip where the stage panel is
// stretched (from xl), as the tech pack canvas does (Workbench.dc.html:57): the written brief
// on a sheet of its own, the empty one as a tall writing field. Below xl both take the height
// of their text.

export interface BriefContentProps {
  /** The saved brief, or null when there is none yet. */
  body: string | null;
  draft: string;
  onDraftChange: (text: string) => void;
}

export function BriefContent({ body, draft, onDraftChange }: BriefContentProps) {
  if (body) {
    return (
      <div className="flex-1 border border-line bg-paper px-5 py-4.5">
        <div className="flex max-w-[620px] flex-col gap-3 text-15 leading-[1.6] text-ink">
          {body
            .split(/\n\s*\n/)
            .filter((paragraph) => paragraph.trim().length > 0)
            .map((paragraph, index) => (
              <p key={index}>{paragraph.trim()}</p>
            ))}
        </div>
      </div>
    );
  }

  return (
    // The label inside Field grows too, so the field reaches the bottom of the column.
    <Field label="Write your brief" className="max-w-[620px] flex-1 [&>label]:flex-1">
      {/* Resizing a field that already fills the space would only fight the layout. */}
      <TextArea
        rows={8}
        value={draft}
        onChange={(event) => onDraftChange(event.target.value)}
        className="flex-1 xl:resize-none"
      />
    </Field>
  );
}
