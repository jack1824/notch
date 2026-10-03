"use client";

import { CircleAlert } from "lucide-react";
import { useId, useState } from "react";
import { saveDiscipline } from "@/app/studio/settings/actions";
import { BranchOption } from "@/components/onboarding/BranchOption";
import { ComingSoonBranches } from "@/components/onboarding/ComingSoonBranches";
import type { BranchChoice } from "@/components/onboarding/choices";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { useToast } from "@/components/ui/Toast";
import { settle } from "@/lib/saving";

// Settings, "Your branch" (round 3, N1 §1a): the two open branches as onboarding's radio
// cards (BranchOption), the current one checked, the others as coming soon. Under them, what
// the chosen branch gives: the stages a new project starts with, numbered, and the sidebar's
// tools. "Save branch" saves through the same edit as onboarding's Continue; the page
// refreshes and the sidebar's line and tool groups switch at once. Projects already started
// keep their stages.

export interface BranchSettingsProps {
  /** The student's branch key. */
  discipline: string;
  choices: readonly BranchChoice[];
  comingSoon: readonly string[];
  /** Each branch's stage names, in order. */
  templatePreview: Record<string, string[]>;
}

export function BranchSettings({ discipline, choices, comingSoon, templatePreview }: BranchSettingsProps) {
  const { toast } = useToast();
  const [choice, setChoice] = useState(discipline);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const ledeId = `${id}-lede`;
  const errorId = `${id}-error`;
  const previewId = `${id}-preview`;

  const chosen = choices.find((option) => option.key === choice) ?? null;
  const changed = choice !== discipline;
  const stages = templatePreview[choice] ?? [];

  async function save() {
    if (pending || !changed || !chosen) return;
    setPending(true);
    setError(null);
    const result = await settle(saveDiscipline(chosen.key));
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      toast({ title: result.error });
      return;
    }
    toast({ title: `Your branch is now ${chosen.label}` });
  }

  return (
    <Panel title="Your branch">
      <p id={ledeId} className="-mt-1 text-14 text-ink-2">
        Your branch sets the stages a new project starts with and the tools in your sidebar. Projects you have
        already started keep their stages. You can edit them below.
      </p>
      <fieldset aria-describedby={ledeId} className="flex min-w-0 flex-col gap-2">
        <legend className="sr-only">Branch</legend>
        <div className="grid gap-2 md:grid-cols-2">
          {choices.map((option) => (
            <BranchOption
              key={option.key}
              option={option}
              name="discipline"
              checked={option.key === choice}
              onChoose={(key) => {
                setChoice(key);
                setError(null);
              }}
              describedBy={error ? errorId : undefined}
            />
          ))}
        </div>
      </fieldset>
      <ComingSoonBranches labels={comingSoon} />

      {chosen ? (
        <section aria-labelledby={previewId} aria-live="polite" className="flex flex-col gap-2.5 border border-line bg-paper px-3.5 py-3">
          <h3 id={previewId} className="text-13 font-semibold text-ink">
            {changed ? `With ${chosen.label}, new projects will start with` : "New projects start with"}
          </h3>
          <ol className="flex flex-wrap gap-x-4 gap-y-1.5">
            {stages.map((label, index) => (
              <li key={label} className="flex items-baseline gap-1.5 text-13 text-ink">
                <span className="font-mono text-11 text-chalk">{String(index + 1).padStart(2, "0")}</span>
                {label}
              </li>
            ))}
          </ol>
          <p className="text-13 leading-normal text-ink-2">
            <span className="font-semibold text-ink">Your tools: </span>
            {chosen.tools}
          </p>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          size="md"
          onClick={save}
          aria-disabled={pending || !changed || undefined}
          aria-describedby={error ? errorId : undefined}
        >
          {pending ? "Saving" : "Save branch"}
        </Button>
        {changed && !pending ? (
          <Button variant="quiet" size="md" onClick={() => setChoice(discipline)}>
            Keep {choices.find((option) => option.key === discipline)?.label ?? "my branch"}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} className="flex items-center gap-1.5 text-13 text-ink">
          <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
          {error}
        </p>
      ) : null}
    </Panel>
  );
}
