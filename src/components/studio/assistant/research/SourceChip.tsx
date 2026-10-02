"use client";

import { Popover } from "radix-ui";
import { checkedLabel } from "@/lib/research/labels";
import type { AnswerSource } from "@/lib/research/types";

// A claim's numbered source chip (the research judge report §1.1): tapping it shows the quote
// the claim stands on, the source's title and publisher, its licence and the date it was
// checked, with a link. The quote is always shown, because a real quote does not prove the
// claim it sits under; the student judges that.

export interface SourceChipProps {
  /** The number on the chip: the source's place in the list. */
  number: number;
  source: AnswerSource;
  /** The quote of the claim the chip sits on. */
  quote: string;
}

export function SourceChip({ number, source, quote }: SourceChipProps) {
  const checked = checkedLabel(source.checkedOn);
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={`Source ${number}: ${source.title}, ${source.publisher}`}
        className="touch-target ml-1 inline-flex h-[18px] min-w-[18px] cursor-pointer items-center justify-center rounded-full bg-indigo-soft px-1 align-[1px] font-mono text-11 font-medium text-indigo transition-colors hover:bg-indigo hover:text-on-indigo"
      >
        {number}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 flex w-[300px] max-w-[calc(100vw-24px)] flex-col gap-2 border border-line bg-card p-3 text-ink data-[state=open]:animate-fade-in"
        >
          <p className="border-l-2 border-indigo pl-2.5 text-13 leading-[1.5]">&ldquo;{quote}&rdquo;</p>
          <div className="flex flex-col gap-0.5">
            <a href={source.url} target="_blank" rel="noopener noreferrer nofollow" className="text-13 font-semibold break-words text-indigo hover:underline">
              {source.title}
            </a>
            <span className="text-12 text-ink-2">
              {source.publisher}
              {source.page ? `, ${source.page}` : ""}
            </span>
            {source.applicantStatement ? <span className="text-12 text-ink-2">GI registry: the applicant&apos;s statement</span> : null}
            {source.licence ? <span className="text-11 text-chalk">{source.licence}</span> : null}
            {checked ? <span className="font-mono text-11 text-chalk">{checked}</span> : null}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
