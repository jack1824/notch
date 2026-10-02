"use client";

import { ResultSection } from "../ResultParts";

// Next questions (the research judge report §1.1): tapping one puts it in the question field, to
// ask when the student is ready. Nothing runs until they press Research.

export interface NextQuestionsProps {
  questions: readonly string[];
  onPick: (question: string) => void;
}

export function NextQuestions({ questions, onPick }: NextQuestionsProps) {
  if (questions.length === 0) return null;
  return (
    <ResultSection title="Next questions">
      {questions.map((question) => (
        <button
          key={question}
          type="button"
          onClick={() => onPick(question)}
          className="cursor-pointer border-l-2 border-line py-0.5 pl-3 text-left text-14 leading-[1.45] text-ink transition-colors hover:border-indigo hover:text-indigo pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center"
        >
          {question}
        </button>
      ))}
    </ResultSection>
  );
}
