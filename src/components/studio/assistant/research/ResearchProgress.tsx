"use client";

import { Tag } from "@/components/ui/Chip";
import { Tape } from "@/components/ui/Tape";
import { sourceLine, workingLine } from "@/lib/research/labels";
import { ResultLine, ResultSection } from "../ResultParts";
import type { ResearchState } from "./useResearchStream";

// A run while it works (the research judge report §6): one plain line saying what is happening,
// in real progress words ("Searching 8 sources", "Reading 5 pages", "Writing the answer from 9
// passages"); the small Tape only where the progress is real and counted (sources answered out
// of sources asked, pages read out of pages to read; the judge's flag on SCREENS §13); each
// source's count as it answers, in mono because they are counts; what the plan looks for; and
// "Did you mean" for an ambiguous term, while the search goes on regardless.

export interface ResearchProgressProps {
  state: ResearchState;
  /** Starts a new run with one of the "Did you mean" options. */
  onClarify: (option: string) => void;
  onDismissClarify: () => void;
  clarifyDismissed: boolean;
}

export function ResearchProgress({ state, onClarify, onDismissClarify, clarifyDismissed }: ResearchProgressProps) {
  const working =
    state.phase === "planning" ||
    state.phase === "starting" ||
    state.phase === "restoring" ||
    state.phase === "searching" ||
    state.phase === "reading" ||
    state.phase === "writing" ||
    state.phase === "reconnecting";
  const asked = state.asked.length;
  const answered = state.reports.length;
  let line: string;
  let progress: number | null = null;
  if (state.phase === "restoring") line = "Opening your research";
  else if (state.phase === "reconnecting") line = "Catching up with your search";
  else if (state.phase === "starting" || state.phase === "planning") line = workingLine("planning", {});
  else if (state.phase === "searching") {
    line = workingLine("searching", { sources: asked });
    progress = asked > 0 ? answered / asked : 0;
  } else if (state.phase === "reading") {
    line = workingLine("reading", { pages: state.reading?.total });
    progress = state.reading && state.reading.total > 0 ? state.reading.done / state.reading.total : null;
  } else if (state.phase === "writing") line = workingLine("writing", { passages: state.passages ?? undefined });
  else line = "";

  return (
    <>
      {working ? (
        <div role="status" aria-live="polite" className="flex flex-col gap-2 border-t border-line py-3">
          <p className="text-14 text-ink-2">{line}</p>
          {progress !== null ? <Tape value={progress} size="sm" label={line} /> : null}
          {state.phase === "reading" && state.reading?.title ? (
            <ResultLine className="text-13 text-ink-2">
              {state.reading.title}
              {state.reading.publisher ? `, ${state.reading.publisher}` : ""}
            </ResultLine>
          ) : null}
        </div>
      ) : null}
      {state.plan && state.plan.terms.length > 0 ? (
        <ResultSection title="Looking for">
          <div className="flex flex-wrap gap-1.5">
            {state.plan.terms.map((term) => (
              <Tag key={term}>{term}</Tag>
            ))}
          </div>
        </ResultSection>
      ) : null}
      {state.plan?.clarify && !clarifyDismissed ? (
        <ResultSection title={state.plan.clarify.question || "Did you mean"}>
          <div className="flex flex-wrap gap-1.5">
            {state.plan.clarify.options.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => onClarify(option)}
                className="touch-target inline-flex h-7.5 cursor-pointer items-center rounded-full border border-line px-3 text-13 text-ink transition-colors hover:border-ink"
              >
                {option}
              </button>
            ))}
          </div>
          <button type="button" onClick={onDismissClarify} className="touch-target h-9 cursor-pointer self-start text-13 font-semibold text-indigo hover:underline">
            Search as typed
          </button>
        </ResultSection>
      ) : null}
      {working && state.reports.length > 0 ? (
        <div className="flex flex-col gap-1 pb-3">
          {state.reports.map((report) =>
            report.status === "ok" || report.status === "empty" ? (
              <ResultLine key={report.source} className="text-13">
                {report.label} <span className="font-mono text-12 text-ink-2">{report.count}</span>
              </ResultLine>
            ) : (
              <ResultLine key={report.source} className="text-13 text-ink-2">
                {sourceLine(report)}
              </ResultLine>
            ),
          )}
        </div>
      ) : null}
    </>
  );
}
