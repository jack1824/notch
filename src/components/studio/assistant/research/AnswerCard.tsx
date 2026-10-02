"use client";

import type { ResearchAnswer, Resource } from "@/lib/research/types";
import { ResultLine, ResultSection } from "../ResultParts";
import { SourceChip } from "./SourceChip";

// The written answer (the research judge report §1.1, item 4): each claim is one sentence with a
// numbered chip for its source; tapping the chip shows the checked quote. Then the sources, each
// with its publisher and licence, "Sources differ" where curated sources disagree, and "the
// applicant's statement" for GI registry text. Code checked every quote; nothing here comes from
// the model's own knowledge.

export interface AnswerCardProps {
  answer: ResearchAnswer;
  resources: readonly Resource[];
  onOpenResource: (resource: Resource) => void;
}

export function AnswerCard({ answer, resources, onOpenResource }: AnswerCardProps) {
  if (answer.claims.length === 0) return null;
  const numberOf = (sourceId: string) => answer.sources.findIndex((source) => source.ids.includes(sourceId)) + 1;
  return (
    <ResultSection title="What the sources say">
      {answer.claims.map((claim, index) => {
        const number = numberOf(claim.sourceId);
        const source = answer.sources[number - 1];
        return (
          <ResultLine key={`${claim.sourceId}-${index}`}>
            {claim.text}
            {source ? <SourceChip number={number} source={source} quote={claim.quote} /> : null}
          </ResultLine>
        );
      })}
      <ol className="flex flex-col gap-1.5 pt-2">
        {answer.sources.map((source, index) => {
          const card = source.resourceId ? resources.find((resource) => resource.id === source.resourceId) : undefined;
          return (
            <li key={source.id} className="flex gap-2 text-12 leading-[1.45] text-ink-2">
              <span className="w-4 shrink-0 font-mono text-11 leading-[1.6] text-indigo">{index + 1}</span>
              <span className="flex min-w-0 flex-col break-words">
                {card ? (
                  <button
                    type="button"
                    onClick={() => onOpenResource(card)}
                    className="cursor-pointer text-left text-13 font-semibold text-ink hover:underline pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center"
                  >
                    {source.title}
                  </button>
                ) : (
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-13 font-semibold text-ink hover:underline pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center"
                  >
                    {source.title}
                  </a>
                )}
                <span>
                  {source.publisher}
                  {source.licence ? `, ${source.licence}` : ""}
                </span>
                {source.applicantStatement ? <span>GI registry: the applicant&apos;s statement, not settled fact</span> : null}
                {source.differs ? (
                  <span className="text-ink">
                    <span className="font-semibold">Sources differ.</span> {source.differs.note ?? "Read each side; Notch does not pick one."}
                  </span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ol>
    </ResultSection>
  );
}
