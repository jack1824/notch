"use client";

import type { ResearchAnswer, Resource } from "@/lib/research/types";
import { ResultLine, ResultSection } from "../ResultParts";

// "Look closer" (the research judge report §1.3): prompts for the student's own primary research
// (look, sketch, photograph, sample, ask), each tied to a card. Never facts.

export interface LookCloserProps {
  prompts: ResearchAnswer["lookCloser"];
  resources: readonly Resource[];
  onOpenResource: (resource: Resource) => void;
}

export function LookCloser({ prompts, resources, onOpenResource }: LookCloserProps) {
  if (prompts.length === 0) return null;
  return (
    <ResultSection title="Look closer">
      {prompts.map((prompt) => {
        const card = resources.find((resource) => resource.id === prompt.resourceId);
        return (
          <ResultLine key={`${prompt.resourceId}-${prompt.prompt}`}>
            {prompt.prompt}
            {card ? (
              <button
                type="button"
                onClick={() => onOpenResource(card)}
                className="mt-0.5 block cursor-pointer text-left text-12 text-indigo hover:underline pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center"
              >
                {card.title}
              </button>
            ) : null}
          </ResultLine>
        );
      })}
    </ResultSection>
  );
}
