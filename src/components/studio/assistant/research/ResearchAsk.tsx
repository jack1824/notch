"use client";

import { useId, type FormEvent } from "react";
import { Chip } from "@/components/ui/Chip";
import { Field, TextInput } from "@/components/ui/Field";
import { RESEARCH_SCOPES } from "@/lib/research/labels";
import { SCOPE_LABELS, type Scope } from "@/lib/research/types";
import { AssistantButton } from "../AssistantButton";

// The research question (the research judge report §6, "Idle"): one field, the scope chips (All,
// Objects, Images, Read, Watch, Places), the questions asked here before (each opens its stored
// run, answer and all, with no new search), and Research. The run button is the Assistant's
// (dashed indigo): the primary action stays the student's own.

/** A question asked here before, with its run once the server named it (it opens that run). */
export interface RecentQuestion {
  question: string;
  runId: string | null;
}

export interface ResearchAskProps {
  question: string;
  onQuestionChange: (question: string) => void;
  scope: Scope;
  onScopeChange: (scope: Scope) => void;
  onAsk: () => void;
  /** Questions asked in this project before, newest first. */
  recent: readonly RecentQuestion[];
  /** Opens a question asked before: its stored run, or the question in the field. */
  onOpenRecent: (entry: RecentQuestion) => void;
  /** Two questions to start from (researchSuggestions); one fills the field, asking is still a tap. */
  suggestions?: readonly string[];
}

export function ResearchAsk({ question, onQuestionChange, scope, onScopeChange, onAsk, recent, onOpenRecent, suggestions = [] }: ResearchAskProps) {
  const scopeLabel = useId();
  const fieldId = useId();
  const suggestionsLabel = useId();
  const ready = question.trim().length >= 3;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready) onAsk();
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 pt-2">
      <p className="text-14 leading-[1.5] text-ink-2">
        Searches museum collections, archives, papers, books and Notch&apos;s craft list. Every fact comes with its source, and what no source answers is said plainly.
      </p>
      <Field label="Ask about a craft, technique, designer or period">
        <TextInput
          id={fieldId}
          value={question}
          onChange={(event) => onQuestionChange(event.target.value)}
          maxLength={500}
          placeholder="Ajrakh for a resort print story"
          enterKeyHint="search"
          autoComplete="off"
          className="text-14"
        />
      </Field>
      {suggestions.length > 0 ? (
        <div role="group" aria-labelledby={suggestionsLabel} className="-mt-1 flex flex-col gap-1">
          <span id={suggestionsLabel} className="text-13 text-ink-2">
            Start from
          </span>
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => {
                onQuestionChange(suggestion);
                document.getElementById(fieldId)?.focus();
              }}
              className="cursor-pointer self-start border-l-2 border-line py-0.5 pl-3 text-left text-13 leading-[1.4] text-ink transition-colors hover:border-indigo hover:text-indigo pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center"
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <span id={scopeLabel} className="text-13 text-ink-2">
          Look in
        </span>
        <div role="group" aria-labelledby={scopeLabel} className="flex flex-wrap gap-x-1.5 gap-y-2">
          {RESEARCH_SCOPES.map((value) => (
            <Chip key={value} pressed={scope === value} onPressedChange={() => onScopeChange(value)}>
              {SCOPE_LABELS[value]}
            </Chip>
          ))}
        </div>
      </div>
      {recent.length > 0 ? (
        <div className="flex flex-col gap-1">
          <span className="text-13 text-ink-2">Asked here before</span>
          {recent.map((previous) => (
            <button
              key={previous.question}
              type="button"
              onClick={() => onOpenRecent(previous)}
              className="cursor-pointer self-start border-l-2 border-line py-0.5 pl-3 text-left text-13 leading-[1.4] text-ink transition-colors hover:border-indigo hover:text-indigo pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center"
            >
              {previous.question}
            </button>
          ))}
        </div>
      ) : null}
      <AssistantButton onClick={onAsk} disabled={!ready} className="self-start">
        Research
      </AssistantButton>
      <p className="text-13 text-ink-2">Nothing is added until you confirm</p>
    </form>
  );
}
