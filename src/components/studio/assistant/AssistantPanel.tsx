"use client";

import { X } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Select, TextInput } from "@/components/ui/Field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { BriefDecoderOutput } from "@/lib/ai/capabilities/brief-decoder";
import type { ProvocationsOutput } from "@/lib/ai/capabilities/provocations";
import type { RangeCriticOutput } from "@/lib/ai/capabilities/range-critic";
import type { TechnicalCheckerOutput } from "@/lib/ai/capabilities/technical-checker";
import { WRITING_TARGETS, WRITING_TONES, type WritingTarget } from "@/lib/ai/capabilities/labels";
import type { WritingOutput } from "@/lib/ai/capabilities/writing";
import type { CapabilityId } from "@/lib/ai/types";
import { allowanceLine, allowanceUsedMessage, type AllowanceView } from "@/lib/ai-server/reply";
import { cx } from "@/lib/cx";
import { AssistantButton } from "./AssistantButton";
import { AssistantMark } from "./AssistantMark";
import { BriefDecodeCard } from "./BriefDecodeCard";
import { CAPABILITY_COPY } from "./capabilities";
import { ProvocationsCard } from "./ProvocationsCard";
import { RangeCriticResult } from "./RangeCriticResult";
import { TechnicalCheckResult } from "./TechnicalCheckResult";
import { ResearchPanel } from "./research/ResearchPanel";
import { ProblemState, WorkingState } from "./ResultParts";
import { WritingCard } from "./WritingCard";
import type { PracticeSessionState } from "./MockJuryPractice";

// The drawer's content (Assistant.dc.html:83-115; docs/SCREENS.md §13): "Assistant" with the
// notch mark and the month's allowance, the stage's capabilities as tabs, then the selected
// capability: its one-line description and its options, then "Working on it", its result card
// or why there is none. AssistantDrawer holds the state and places this panel: in the page
// beside the stage at 1280 and up, in a dialog below that.

export type RunState =
  | { status: "idle" }
  | { status: "working" }
  | { status: "done"; output: unknown; actionId: string | null; cached: boolean }
  /**
   * retry: trying again as it is can help ("That did not work"). again: something the student
   * had to do first (write the brief, some notes, the tech pack); once she has, the action is
   * offered again under the sentence, so the drawer is never a dead end.
   */
  | { status: "problem"; message: string; retry: boolean; again?: boolean };

export interface WritingOptions {
  target: WritingTarget;
  tone: (typeof WRITING_TONES)[number];
  request: string;
}

export interface AssistantPanelProps {
  /** The heading element: Dialog.Title in the dialog, an h2 in the page. */
  title: (props: { className: string; children: ReactNode }) => ReactNode;
  projectId: string;
  stage: { key: string; label: string };
  stages: { key: string; label: string }[];
  capabilities: CapabilityId[];
  selected: CapabilityId;
  onSelect: (capability: CapabilityId) => void;
  allowance: AllowanceView | null;
  runOf: (capability: CapabilityId) => RunState;
  onRun: (capability: CapabilityId) => void;
  onDismiss: (capability: CapabilityId) => void;
  writing: WritingOptions;
  onWritingChange: (options: WritingOptions) => void;
  focus: string;
  onFocusChange: (focus: string) => void;
  practice: PracticeSessionState | null;
  onOpenPractice: () => void;
  /** "Start a new session": new questions, counted, never today's session from the cache. */
  onNewPractice: () => void;
  noteLabel: (kind: string, ref: string) => string;
  onClose: () => void;
  className?: string;
}

const TONE_LABEL: Record<WritingOptions["tone"], string> = { plain: "Plain", warm: "Warm", formal: "Formal" };

export function AssistantPanel(props: AssistantPanelProps) {
  const { title: Title, capabilities, selected, onSelect, allowance, onClose, className } = props;
  const tabsId = useId();
  const off = allowance !== null && !allowance.on;

  return (
    <div className={cx("flex min-h-0 flex-col gap-1", className)}>
      <div className="flex items-center gap-2">
        <AssistantMark size={14} />
        <Title className="text-17 font-semibold">Assistant</Title>
        {allowance && allowance.on ? (
          <span className="ml-auto font-mono text-11 text-ink-2">{allowanceLine(allowance)}</span>
        ) : (
          <span className="ml-auto" />
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the Assistant"
          className="-mr-1 grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors touch-target hover:bg-paper-2 hover:text-ink"
        >
          <X size={18} strokeWidth={1.75} aria-hidden />
        </button>
      </div>

      <div
        role="tablist"
        aria-label={`Assistant for ${props.stage.label}`}
        onKeyDown={(event) => {
          // Arrow keys, Home and End move between the tabs and select (one tab stop).
          const at = capabilities.indexOf(selected);
          const next =
            event.key === "ArrowRight" || event.key === "ArrowDown"
              ? (at + 1) % capabilities.length
              : event.key === "ArrowLeft" || event.key === "ArrowUp"
                ? (at - 1 + capabilities.length) % capabilities.length
                : event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? capabilities.length - 1
                    : null;
          if (next === null) return;
          event.preventDefault();
          onSelect(capabilities[next]);
          document.getElementById(`${tabsId}-${capabilities[next]}`)?.focus();
        }}
        className="flex flex-wrap gap-1.5 pt-2.5 pb-1"
      >
        {capabilities.map((capability) => {
          const active = capability === selected;
          return (
            <button
              key={capability}
              type="button"
              role="tab"
              id={`${tabsId}-${capability}`}
              aria-selected={active}
              aria-controls={`${tabsId}-panel`}
              tabIndex={active ? 0 : -1}
              onClick={() => onSelect(capability)}
              className={cx(
                "touch-target inline-flex h-8 cursor-pointer items-center rounded-full border px-3 text-13 whitespace-nowrap transition-colors",
                active ? "border-transparent bg-ink font-semibold text-on-ink" : "border-line text-ink hover:border-chalk",
              )}
            >
              {CAPABILITY_COPY[capability].tab}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${tabsId}-panel`}
        aria-labelledby={`${tabsId}-${selected}`}
        // Focus lands here when the pressed action gives way to its answer (AssistantDrawer).
        tabIndex={-1}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain outline-none"
      >
        {selected === "research_partner" ? (
          // Research keeps its resources-only answer when the Assistant is off: R1's panel says so itself.
          <ResearchPanel projectId={props.projectId} stage={props.stage.key} onClose={onClose} />
        ) : off ? (
          <ProblemState message="The Assistant is off right now. Your work is all here, and nothing was sent." />
        ) : (
          <CapabilityBody {...props} />
        )}
      </div>
    </div>
  );
}

function CapabilityBody(props: AssistantPanelProps) {
  const { selected, projectId, stages, runOf, onRun, onDismiss, allowance } = props;
  const copy = CAPABILITY_COPY[selected];
  const run = runOf(selected);
  const usedUp = allowance !== null && allowance.on && allowance.left <= 0;

  const intro = <p className="pt-2 pb-3 text-14 leading-[1.5] text-ink-2">{copy.description}</p>;

  if (!copy.ready) {
    return (
      <>
        {intro}
        <p className="border-t border-line py-3 text-14 text-ink">Coming soon, with its tool.</p>
      </>
    );
  }

  if (run.status === "done") {
    const dismiss = () => onDismiss(selected);
    if (selected === "brief_decoder") {
      return <BriefDecodeCard output={run.output as BriefDecoderOutput} actionId={run.actionId} cached={run.cached} projectId={projectId} stages={stages} onDismiss={dismiss} />;
    }
    if (selected === "writing") {
      return (
        <WritingCard
          output={run.output as WritingOutput}
          actionId={run.actionId}
          cached={run.cached}
          noteLabel={props.noteLabel}
          projectId={projectId}
          stage={props.stage}
          onDismiss={dismiss}
        />
      );
    }
    if (selected === "provocations") {
      return (
        <ProvocationsCard
          output={run.output as ProvocationsOutput}
          actionId={run.actionId}
          cached={run.cached}
          projectId={projectId}
          stage={props.stage}
          onDismiss={dismiss}
        />
      );
    }
    if (selected === "range_critic" || selected === "technical_checker") {
      return (
        <>
          {selected === "range_critic" ? (
            <RangeCriticResult output={run.output as RangeCriticOutput} actionId={run.actionId} cached={run.cached} projectId={projectId} stage={props.stage.key} />
          ) : (
            <TechnicalCheckResult output={run.output as TechnicalCheckerOutput} actionId={run.actionId} cached={run.cached} projectId={projectId} stage={props.stage.key} />
          )}
          <div className="sticky bottom-0 flex items-center justify-center gap-4 bg-card pt-3 pb-0.5">
            <button
              type="button"
              onClick={dismiss}
              className="touch-target h-9 cursor-pointer text-13 font-semibold text-ink-2 transition-colors hover:text-ink"
            >
              Dismiss
            </button>
          </div>
        </>
      );
    }
  }

  if (selected === "mock_jury" && props.practice) {
    const answered = Object.values(props.practice.feedback).filter((f) => f.status === "done").length;
    return (
      <>
        {intro}
        <div className="flex flex-col gap-3 border-t border-line py-3">
          <p className="text-14">
            Practice session, {props.practice.questions.length} questions. {answered} answered with feedback.
          </p>
          {props.practice.cached ? (
            <p className="text-13 text-ink-2">This is today&apos;s session again, so it did not count again.</p>
          ) : null}
          <Button variant="primary" size="md" onClick={props.onOpenPractice} data-practice-opener className="w-full">
            Continue practising
          </Button>
        </div>
        {run.status === "working" ? (
          <WorkingState label="Writing new questions" />
        ) : run.status === "problem" ? (
          <ProblemState message={run.message} onRetry={run.retry && !usedUp ? props.onNewPractice : undefined} />
        ) : usedUp ? null : (
          <Button variant="outline" size="md" onClick={props.onNewPractice} className="w-full">
            Start a new session
          </Button>
        )}
        <p className="pt-3 text-12 text-chalk">Logged in this project&apos;s AI log. Each session counts as one action, however many answers you practise.</p>
      </>
    );
  }

  return (
    <>
      {intro}
      {selected === "writing" ? <WritingOptionsForm {...props} disabled={run.status === "working"} /> : null}
      {selected === "provocations" ? (
        <Field label="Anything to push on? (optional)" className="pb-3">
          <TextInput
            value={props.focus}
            maxLength={500}
            placeholder="The palette feels too safe"
            onChange={(event) => props.onFocusChange(event.target.value)}
            disabled={run.status === "working"}
            className="text-14"
          />
        </Field>
      ) : null}
      {run.status === "working" ? (
        <WorkingState />
      ) : run.status === "problem" ? (
        <>
          <ProblemState message={run.message} onRetry={run.retry && !usedUp ? () => onRun(selected) : undefined} />
          {run.again && !usedUp ? (
            <AssistantButton onClick={() => onRun(selected)} className="self-start">
              {actionLabel(selected, props.writing.target)}
            </AssistantButton>
          ) : null}
        </>
      ) : usedUp ? (
        <ProblemState message={allowanceUsedMessage(allowance)} />
      ) : (
        <AssistantButton onClick={() => onRun(selected)} className="self-start">
          {actionLabel(selected, props.writing.target)}
        </AssistantButton>
      )}
      {run.status === "idle" && !usedUp ? <p className="pt-3 text-13 text-ink-2">Nothing is added until you confirm</p> : null}
    </>
  );
}

function actionLabel(capability: CapabilityId, target: WritingTarget): string {
  switch (capability) {
    case "brief_decoder":
      return "Decode the brief";
    case "writing":
      return `Draft a ${WRITING_TARGETS[target].label.toLowerCase()}`;
    case "mock_jury":
      return "Start a practice session";
    case "provocations":
      return "Ask for provocations";
    case "range_critic":
      return "Ask the Range Critic";
    case "technical_checker":
      return "Check my work";
    case "palette_suggestions":
      return "Suggest palettes from my references";
    default:
      return "Ask";
  }
}

function WritingOptionsForm({ writing, onWritingChange, disabled }: AssistantPanelProps & { disabled: boolean }) {
  return (
    <div className="flex flex-col gap-3 pb-3.5">
      <Field label="What to draft">
        <Select
          value={writing.target}
          disabled={disabled}
          onChange={(event) => onWritingChange({ ...writing, target: event.target.value as WritingTarget })}
        >
          {(Object.keys(WRITING_TARGETS) as WritingTarget[]).map((target) => (
            <option key={target} value={target}>
              {WRITING_TARGETS[target].label}, up to {WRITING_TARGETS[target].maxWords} words
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex flex-col gap-1.5">
        <span className="text-13 text-ink-2">Tone</span>
        <SegmentedControl
          aria-label="Tone"
          size="sm"
          options={WRITING_TONES.map((tone) => ({ value: tone, label: TONE_LABEL[tone] }))}
          value={writing.tone}
          onValueChange={(tone) => onWritingChange({ ...writing, tone })}
          disabled={disabled}
          className="self-start"
        />
      </div>
      <Field label="Anything to add? (optional)">
        <TextInput
          value={writing.request}
          maxLength={500}
          placeholder="Shorter, for Instagram"
          disabled={disabled}
          onChange={(event) => onWritingChange({ ...writing, request: event.target.value })}
          className="text-14"
        />
      </Field>
    </div>
  );
}
