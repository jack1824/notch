"use client";

import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { JURY_LEVEL_LABELS } from "@/lib/ai/capabilities/labels";
import type { MockJuryFeedbackOutput, MockJuryOutput } from "@/lib/ai/capabilities/mock-jury";
import { cx } from "@/lib/cx";
import { AssistantMark } from "./AssistantMark";
import { ProblemState, RevealResult } from "./ResultParts";

// Mock jury practice (docs/mockups/MockJury.dc.html; docs/SCREENS.md §27; docs/BRANCH_AI_PLAN.md
// §7.2): the session's questions down the left, easiest first; one question at a time with its
// level, an optional "what a good answer covers", "Your answer", "Get feedback" and "Next
// question"; short feedback (what was strong, what was missing, what a jury may ask next) on a
// night panel, labelled as the Assistant's and logged. It opens over the Workbench from the
// Assistant drawer, beside the sidebar on desktop and full screen on phones. Answers and
// feedback stay while the page is open, so closing and reopening picks up where she was.
//
// Design rules over the mockup: the hint's border is indigo, not tape yellow; the sentence
// under the title is sans (mono is for data); the capability is "Mock jury" in sentence case;
// the feedback carries the notch mark and "Logged in this project's AI log".

export type FeedbackRun =
  | { status: "working" }
  | { status: "done"; output: MockJuryFeedbackOutput; actionId: string | null }
  | { status: "problem"; message: string; retry: boolean };

export interface PracticeSessionState {
  actionId: string;
  questions: MockJuryOutput["questions"];
  answers: Record<number, string>;
  feedback: Record<number, FeedbackRun>;
  current: number;
  /** Today's session given back from the cache (not counted again), not a new one. */
  cached: boolean;
}

export interface MockJuryPracticeProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** After it closes: where focus goes back to (the drawer's "Continue practising"). */
  onClosed?: () => void;
  projectTitle: string;
  session: PracticeSessionState;
  onChange: (session: PracticeSessionState) => void;
  onFeedback: (question: number) => void;
}

export function MockJuryPractice({ open, onOpenChange, onClosed, projectTitle, session, onChange, onFeedback }: MockJuryPracticeProps) {
  const answerId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [hint, setHint] = useState(false);
  const total = session.questions.length;
  const index = Math.min(session.current, total - 1);
  const question = session.questions[index];
  const answer = session.answers[index] ?? "";
  const feedback = session.feedback[index];

  function go(next: number) {
    setHint(false);
    onChange({ ...session, current: next });
    window.requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            headingRef.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            // Opened by a run, not a trigger: Radix has nothing to return to.
            if (!onClosed) return;
            event.preventDefault();
            onClosed();
          }}
          className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-paper text-ink outline-none data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out lg:left-[248px] lg:border-l lg:border-line"
        >
          <header className="flex items-start gap-3 border-b border-line px-4 pt-4 pb-3.5 md:items-center md:px-7 md:pt-5.5 md:pb-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex items-center gap-2 text-13 text-ink-2">
                <AssistantMark size={12} />
                <span className="truncate">{projectTitle}  |  Assistant</span>
              </span>
              <Dialog.Title className="font-serif text-30 leading-none md:text-40">Mock jury</Dialog.Title>
            </div>
            <span className="hidden text-13 text-ink-2 md:block">Questions from your own project, easiest first</span>
            <Dialog.Close
              aria-label="Close practice"
              className="-mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink"
            >
              <X size={18} strokeWidth={1.75} aria-hidden />
            </Dialog.Close>
          </header>

          <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
            {/* Phones and tablets: the questions as a row of numbers. */}
            <nav aria-label="Questions" className="flex shrink-0 gap-1 overflow-x-auto border-b border-line px-4 py-2 lg:hidden">
              {session.questions.map((item, k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => go(k)}
                  aria-current={k === index ? "step" : undefined}
                  aria-label={`Question ${k + 1}: ${item.text}`}
                  className={cx(
                    "grid size-11 shrink-0 cursor-pointer place-items-center font-mono text-12 transition-colors",
                    k === index ? "bg-ink text-on-ink" : session.feedback[k]?.status === "done" ? "text-ink hover:bg-paper-2" : "text-ink-2 hover:bg-paper-2",
                  )}
                >
                  {String(k + 1).padStart(2, "0")}
                </button>
              ))}
            </nav>

            {/* Desktop: the list the mockup draws (MockJury.dc.html:30-37). */}
            <nav aria-label="Questions" className="hidden w-[300px] shrink-0 flex-col gap-1 overflow-y-auto border-r border-line p-4 lg:flex">
              {session.questions.map((item, k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => go(k)}
                  aria-current={k === index ? "step" : undefined}
                  className={cx(
                    "flex min-h-11 cursor-pointer items-start gap-2 p-2.5 text-left transition-colors",
                    k === index ? "bg-ink text-on-ink" : k < index ? "text-ink hover:bg-paper-2" : "text-ink-2 hover:bg-paper-2",
                  )}
                >
                  <span className="w-[22px] shrink-0 pt-px font-mono text-11">{String(k + 1).padStart(2, "0")}</span>
                  <span className="text-13 leading-[1.35]">{item.text}</span>
                </button>
              ))}
            </nav>

            <section className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-6 md:px-14 md:py-9">
              <p className="font-mono text-12 text-indigo">
                Question {index + 1} of {total}  |  {JURY_LEVEL_LABELS[question.level]}
              </p>
              <h2 ref={headingRef} tabIndex={-1} className="max-w-[760px] font-serif text-28 leading-[1.1] outline-none md:text-40">
                {question.text}
              </h2>
              <button
                type="button"
                onClick={() => setHint((on) => !on)}
                aria-expanded={hint}
                className="h-9 cursor-pointer self-start text-14 font-semibold text-indigo transition-colors touch-target hover:text-indigo-hover"
              >
                {hint ? "Hide what a good answer covers" : "What does a good answer cover?"}
              </button>
              {hint ? (
                <p className="max-w-[760px] border-l-[3px] border-indigo bg-card px-4 py-3 text-14 leading-[1.55] text-ink-2">{question.covers}</p>
              ) : null}

              <div className="flex max-w-[760px] flex-col gap-2">
                <label htmlFor={answerId} className="text-14 font-semibold">
                  Your answer
                </label>
                <textarea
                  id={answerId}
                  rows={5}
                  value={answer}
                  maxLength={4000}
                  onChange={(event) => onChange({ ...session, answers: { ...session.answers, [index]: event.target.value } })}
                  className="resize-none border border-ink bg-card p-3 text-15 leading-[1.55] text-ink"
                />
              </div>

              <div className="flex flex-wrap gap-2.5">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => onFeedback(index)}
                  aria-disabled={!answer.trim() || feedback?.status === "working"}
                  className="px-5"
                >
                  {feedback?.status === "working" ? "Reading your answer" : "Get feedback"}
                </Button>
                <Button variant="outline" size="md" onClick={() => go((index + 1) % total)}>
                  Next question
                </Button>
              </div>

              <div aria-live="polite" className="max-w-[760px]">
                {feedback?.status === "done" ? (
                  <RevealResult id={feedback.actionId ?? `feedback-${index}`}>
                    <div data-result-part data-surface="dark" className="flex flex-col gap-2 bg-night px-5 py-4.5 text-ink">
                      <span className="flex items-center gap-2 text-14 font-semibold">
                        <AssistantMark size={12} />
                        Feedback
                        <span className="ml-auto text-12 font-normal text-ink-2">Assistant</span>
                      </span>
                      <div className="flex flex-col gap-1.5 text-14 leading-[1.55] text-ink-2">
                        {feedback.output.strong ? <p>Strong: {feedback.output.strong}</p> : null}
                        {feedback.output.missing ? <p>Missing: {feedback.output.missing}</p> : null}
                        {feedback.output.follow_up ? <p>A jury may ask next: {feedback.output.follow_up}</p> : null}
                      </div>
                      <span className="text-12 text-chalk">Logged in this project&apos;s AI log</span>
                    </div>
                  </RevealResult>
                ) : feedback?.status === "problem" ? (
                  <ProblemState message={feedback.message} onRetry={feedback.retry ? () => onFeedback(index) : undefined} />
                ) : null}
              </div>
            </section>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
