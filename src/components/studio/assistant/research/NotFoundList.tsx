"use client";

import { useState } from "react";
import { WHO_LABELS, type ResearchAnswer } from "@/lib/research/types";
import { ResultLine, ResultSection } from "../ResultParts";

// "No reliable source found" (docs/SCREENS.md §13; the research judge report §1.3): one line per
// part of the question no source answers, with who could answer it, and "Copy questions" to take
// them to the artisans, faculty or a library.

export interface NotFoundListProps {
  gaps: ResearchAnswer["notFound"];
}

export function NotFoundList({ gaps }: NotFoundListProps) {
  const [copied, setCopied] = useState(false);
  if (gaps.length === 0) return null;
  const text = gaps.map((gap) => `${gap.question.replace(/[.?!]+$/, "")}?${gap.who ? ` (${WHO_LABELS[gap.who].replace(/^Ask /, "ask ")})` : ""}`).join("\n");
  return (
    <ResultSection title="No reliable source found">
      {gaps.map((gap) => (
        <ResultLine key={gap.question}>
          {gap.question.replace(/[.?!]+$/, "")}
          {gap.who ? <span className="block text-12 text-ink-2">{WHO_LABELS[gap.who]}</span> : null}
        </ResultLine>
      ))}
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(text).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
          });
        }}
        className="touch-target h-9 cursor-pointer self-start text-13 font-semibold text-indigo hover:text-indigo-hover hover:underline"
      >
        {copied ? "Copied" : "Copy questions"}
      </button>
    </ResultSection>
  );
}
