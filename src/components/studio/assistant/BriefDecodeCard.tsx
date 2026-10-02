"use client";

import { X } from "lucide-react";
import { useRef, useState } from "react";
import { applyBriefDecode } from "@/app/studio/assistant/actions";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import type { BriefDecoderOutput } from "@/lib/ai/capabilities/brief-decoder";
import { shortDate } from "@/lib/dates";
import { SAVE_FAILED } from "@/lib/saving";
import { ConfirmFooter, LoggedNote, ResultLine, ResultSection, RevealResult } from "./ResultParts";

// The brief decoder's card (Assistant.dc.html:95-113; docs/SCREENS.md §13): Deliverables,
// Constraints, "Ask your faculty" with "Copy questions", and "Plan back from the jury" as week
// ranges, plus what the mockup leaves out and the plan asks for: the brief's requirements, the
// dates it names, what could not be read, and the checklist items. Nothing reaches the calendar
// or the checklists until the student presses "Add milestones and checklists"; before that she
// can edit or remove any milestone or checklist item ("Edit before adding"). Dismiss clears it.

export interface BriefDecodeCardProps {
  output: BriefDecoderOutput;
  actionId: string | null;
  cached: boolean;
  projectId: string;
  /** The project's stages, to name where each checklist item goes. */
  stages: { key: string; label: string }[];
  onDismiss: () => void;
}

interface Milestone {
  id: number;
  weeks: string;
  task: string;
  starts_on: string | null;
  ends_on: string | null;
}

interface ChecklistAddition {
  id: number;
  stage: string;
  label: string;
}

/** "Wk 1-2", "Wk 3", padded so the tasks line up (Assistant.dc.html:107-112). */
function weeksLabel(from: number, to: number): string {
  return (from === to ? `Wk ${from}` : `Wk ${from}-${to}`).padEnd(8, " ");
}

export function BriefDecodeCard({ output, actionId, cached, projectId, stages, onDismiss }: BriefDecodeCardProps) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [milestones, setMilestones] = useState<Milestone[]>(() =>
    output.milestones.map((m, id) => ({ id, weeks: weeksLabel(m.week_from, m.week_to), task: m.task, starts_on: m.starts_on, ends_on: m.ends_on })),
  );
  const [checklist, setChecklist] = useState<ChecklistAddition[]>(() => output.checklist_additions.map((c, id) => ({ id, ...c })));
  const [state, setState] = useState<"idle" | "saving" | "added">("idle");
  const [added, setAdded] = useState<string | null>(null);
  const planRef = useRef<HTMLDivElement>(null);

  /** "Edit before adding" turns the plan and the checklist items into fields, and brings them into view. */
  function toggleEditing() {
    const next = !editing;
    setEditing(next);
    if (!next) return;
    window.requestAnimationFrame(() => {
      const smooth = window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
      planRef.current?.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
      planRef.current?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
    });
  }

  const stageLabel = (key: string) => stages.find((stage) => stage.key === key)?.label ?? key;
  const dated = milestones.filter((m) => m.ends_on || m.starts_on);
  const hasPlan = output.milestones.length > 0;
  const lastDate = output.milestones.at(-1)?.ends_on ?? null;
  const keptMilestones = milestones.filter((m) => m.task.trim());
  const keptChecklist = checklist.filter((c) => c.label.trim());
  const canAdd = keptChecklist.length > 0 || keptMilestones.some((m) => m.ends_on || m.starts_on);

  async function copyQuestions() {
    const text = output.questions_for_faculty.map((question) => `- ${question}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Questions copied" });
    } catch {
      toast({ title: "Could not copy. Select the questions and copy them yourself." });
    }
  }

  async function add() {
    if (!actionId || !canAdd) return;
    setState("saving");
    let result: Awaited<ReturnType<typeof applyBriefDecode>>;
    try {
      result = await applyBriefDecode(projectId, actionId, {
        milestones: keptMilestones.map(({ task, starts_on, ends_on }) => ({ task: task.trim(), starts_on, ends_on })),
        checklist: keptChecklist.map(({ stage, label }) => ({ stage, label: label.trim() })),
      });
    } catch {
      result = { ok: false, error: SAVE_FAILED };
    }
    if (!result.ok) {
      setState("idle");
      toast({ title: result.error });
      return;
    }
    const parts = [
      result.value.calendar > 0 ? `${result.value.calendar} ${result.value.calendar === 1 ? "milestone" : "milestones"} on your calendar` : null,
      result.value.checklist > 0 ? `${result.value.checklist} ${result.value.checklist === 1 ? "item" : "items"} on your checklists` : null,
    ].filter(Boolean);
    const sentence = `Added ${parts.join(" and ")}.`;
    setAdded(sentence);
    setState("added");
    setEditing(false);
    toast({ title: sentence });
  }

  const acceptLabel =
    keptChecklist.length > 0 && dated.length > 0 ? "Add milestones and checklists" : keptChecklist.length > 0 ? "Add to checklists" : "Add milestones";

  return (
    <RevealResult id={actionId ?? "brief"} className="flex flex-col">
      {output.unreadable ? (
        <ResultSection title="Could not be read">
          <ResultLine>{output.unreadable}</ResultLine>
        </ResultSection>
      ) : null}

      {output.deliverables.length > 0 ? (
        <ResultSection title="Deliverables">
          {output.deliverables.map((deliverable) => (
            <ResultLine key={deliverable.text}>{deliverable.text}</ResultLine>
          ))}
        </ResultSection>
      ) : null}

      {output.requirements.length > 0 ? (
        <ResultSection title="Requirements">
          {output.requirements.map((requirement) => (
            <ResultLine key={requirement}>{requirement}</ResultLine>
          ))}
        </ResultSection>
      ) : null}

      {output.constraints.length > 0 ? (
        <ResultSection title="Constraints">
          {output.constraints.map((constraint) => (
            <ResultLine key={constraint}>{constraint}</ResultLine>
          ))}
        </ResultSection>
      ) : null}

      {output.questions_for_faculty.length > 0 ? (
        <ResultSection title="Ask your faculty">
          {output.questions_for_faculty.map((question) => (
            <ResultLine key={question}>{question}</ResultLine>
          ))}
          <button
            type="button"
            onClick={copyQuestions}
            className="touch-target h-9 cursor-pointer self-start text-left text-13 font-semibold text-indigo transition-colors hover:text-indigo-hover"
          >
            Copy questions
          </button>
        </ResultSection>
      ) : null}

      {output.dates_in_brief.length > 0 ? (
        <ResultSection title="Dates in the brief">
          {output.dates_in_brief.map((date) => (
            <ResultLine key={`${date.label}-${date.as_written}`}>
              {date.label}: {date.as_written}
            </ResultLine>
          ))}
        </ResultSection>
      ) : null}

      <div ref={planRef} className="scroll-mt-2">
        <ResultSection title="Plan back from the jury">
          {!hasPlan ? (
            <p className="text-14 text-ink-2">
              The jury date has passed, so there is nothing to plan back from. Ask your faculty for the new date.
            </p>
          ) : editing ? (
            milestones.map((milestone) => (
              <div key={milestone.id} className="flex items-center gap-2">
                <span className="w-14 shrink-0 font-mono text-12 text-ink-2">{milestone.weeks.trim()}</span>
                <TextInput
                  aria-label={`Milestone, ${milestone.weeks.trim()}`}
                  value={milestone.task}
                  maxLength={160}
                  onChange={(event) => setMilestones((list) => list.map((m) => (m.id === milestone.id ? { ...m, task: event.target.value } : m)))}
                  className="h-10 text-14"
                />
                <RemoveButton label={`Remove ${milestone.task || "this milestone"}`} onClick={() => setMilestones((list) => list.filter((m) => m.id !== milestone.id))} />
              </div>
            ))
          ) : (
            milestones.map((milestone) => (
              <ResultLine key={milestone.id} mono>
                {milestone.weeks}
                {milestone.task}
              </ResultLine>
            ))
          )}
          {hasPlan ? (
            <p className="pt-1 text-12 text-ink-2">
              {lastDate
                ? `Week 1 starts today; the last week ends on ${shortDate(lastDate)}. Dated milestones go on your calendar.`
                : "No jury date yet, so the plan is in weeks from today. Write the jury date in your brief to put these on your calendar."}
            </p>
          ) : null}
        </ResultSection>
      </div>

      {checklist.length > 0 || output.checklist_additions.length > 0 ? (
        <ResultSection title="For your checklists">
          {editing
            ? checklist.map((item) => (
                <div key={item.id} className="flex items-center gap-2">
                  <TextInput
                    aria-label={`Checklist item for ${stageLabel(item.stage)}`}
                    value={item.label}
                    maxLength={160}
                    onChange={(event) => setChecklist((list) => list.map((c) => (c.id === item.id ? { ...c, label: event.target.value } : c)))}
                    className="h-10 text-14"
                  />
                  <RemoveButton label={`Remove ${item.label || "this item"}`} onClick={() => setChecklist((list) => list.filter((c) => c.id !== item.id))} />
                </div>
              ))
            : checklist.map((item) => (
                <ResultLine key={item.id}>
                  {item.label}
                  <span className="text-13 text-ink-2">, {stageLabel(item.stage)}</span>
                </ResultLine>
              ))}
        </ResultSection>
      ) : null}

      <LoggedNote cached={cached} />

      {state === "added" ? (
        <p role="status" className="pt-3 text-14 text-ink">
          {added} Edit them there whenever you like.
        </p>
      ) : (
        <ConfirmFooter
          onDismiss={onDismiss}
          accept={
            <Button variant="primary" size="md" onClick={add} aria-disabled={!canAdd || state === "saving" || !actionId} className="w-full">
              {state === "saving" ? "Adding" : acceptLabel}
            </Button>
          }
          extra={
            hasPlan || checklist.length > 0 ? (
              <button
                type="button"
                onClick={toggleEditing}
                aria-pressed={editing}
                className="touch-target h-9 cursor-pointer text-13 font-semibold text-indigo transition-colors hover:text-indigo-hover"
              >
                {editing ? "Done editing" : "Edit before adding"}
              </button>
            ) : null
          }
        />
      )}
    </RevealResult>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors touch-target hover:bg-paper-2 hover:text-ink"
    >
      <X size={16} strokeWidth={1.75} aria-hidden />
    </button>
  );
}
