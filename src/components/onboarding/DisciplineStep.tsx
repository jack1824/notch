"use client";

import { CircleAlert } from "lucide-react";
import { useActionState, useId, useRef, useState, type FormEvent } from "react";
import { chooseDiscipline, type DisciplineStepState } from "@/app/onboarding/actions";
import { Button } from "@/components/ui/Button";
import { Tape } from "@/components/ui/Tape";
import { cx } from "@/lib/cx";
import { CHOICE_MISSING, type BranchChoice } from "./choices";

// The discipline step of onboarding (Onboarding.dc.html, v2, 390 x 844; docs/SCREENS.md §12):
// step 2 of 4, "What do you study?", the two branches as large choices, the other branches as
// coming soon, a preview of "Your tools" for the chosen branch, and Continue.
//
// Real radio inputs in a fieldset, so the arrow keys move the choice and the group is one tab
// stop. Nothing is chosen at first (the mockup preselects Textile design; a student should
// pick for themselves), and Continue says what is missing if pressed before a choice.
// The chosen card is ink, as the mockup draws it; the indigo ring stays for keyboard focus.

const INITIAL: DisciplineStepState = { error: null };

export interface DisciplineStepProps {
  choices: readonly BranchChoice[];
  comingSoon: readonly string[];
}

export function DisciplineStep({ choices, comingSoon }: DisciplineStepProps) {
  const [state, formAction, pending] = useActionState(chooseDiscipline, INITIAL);
  const [choice, setChoice] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const firstRadio = useRef<HTMLInputElement>(null);

  const id = useId();
  const ledeId = `${id}-lede`;
  const errorId = `${id}-error`;
  const comingSoonId = `${id}-coming-soon`;
  const toolsId = `${id}-tools`;

  const chosen = choices.find((option) => option.key === choice) ?? null;
  // The server answers with an error only when nothing valid was sent (a form posted before
  // the page hydrated); a choice made since then clears it, as it clears the client's check.
  const error = chosen ? null : missing ? CHOICE_MISSING : state.error;

  function submit(event: FormEvent<HTMLFormElement>) {
    if (pending) {
      event.preventDefault();
      return;
    }
    if (!chosen) {
      // Stops the server action too (React skips a form action whose submit was prevented).
      event.preventDefault();
      setMissing(true);
      firstRadio.current?.focus();
    }
  }

  return (
    <form
      action={formAction}
      onSubmit={submit}
      noValidate
      className="flex flex-1 flex-col gap-3.5 md:flex-none"
    >
      {/* The step line: a Tape at half, then the count. The progressbar carries the count for
          screen readers, so the visible copy is hidden from them. */}
      <div className="flex items-center gap-2.5">
        <Tape
          value={0.5}
          size="sm"
          label="Setup progress"
          aria-valuetext="Step 2 of 4"
          className="min-w-0 flex-1"
        />
        <span aria-hidden="true" className="shrink-0 font-mono text-11 text-ink-2">
          Step 2 of 4
        </span>
      </div>

      <fieldset aria-describedby={ledeId} className="flex min-w-0 flex-col gap-3.5">
        {/* The question is the page's heading and the group's name. */}
        <legend className="mt-2 mb-3.5 w-full">
          <h1 className="font-serif text-40 leading-none md:text-44">What do you study?</h1>
        </legend>
        <p id={ledeId} className="text-15 text-ink-2">
          Notch sets up your Studio, project stages and tools for your branch. You can change it
          later.
        </p>

        <div className="flex flex-col gap-2">
          {choices.map((option, index) => {
            const checked = option.key === choice;
            const descriptionId = `${id}-${option.key}-description`;
            return (
              <label
                key={option.key}
                className={cx(
                  "flex min-h-16 cursor-pointer items-center gap-3 border px-3.5 py-3 transition-colors",
                  "has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-focus",
                  checked ? "border-ink bg-ink text-on-ink" : "border-line bg-card text-ink hover:border-chalk",
                )}
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-16 font-semibold">{option.label}</span>
                  <span
                    id={descriptionId}
                    className={cx("text-13", checked ? "text-on-ink/80" : "text-ink-2")}
                  >
                    {option.description}
                  </span>
                </span>
                {/* The native radio, drawn as the mockup's dot: a 2px ring, and a 6px ring in
                    the card's light text color once chosen. Focus shows on the whole card. */}
                <input
                  ref={index === 0 ? firstRadio : undefined}
                  type="radio"
                  name="discipline"
                  value={option.key}
                  checked={checked}
                  onChange={() => {
                    setChoice(option.key);
                    setMissing(false);
                  }}
                  aria-describedby={error ? `${descriptionId} ${errorId}` : descriptionId}
                  className={cx(
                    "size-5 shrink-0 cursor-pointer appearance-none rounded-full transition-colors focus-visible:outline-none",
                    checked ? "border-[6px] border-on-ink" : "border-2 border-chalk",
                  )}
                />
              </label>
            );
          })}
        </div>

        {error ? (
          <p id={errorId} className="flex items-center gap-1.5 text-13 text-ink">
            <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
            {error}
          </p>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-3.5 pt-1">
        <h2 id={comingSoonId} className="text-13 font-normal text-ink-2">
          Coming soon
        </h2>
        <ul aria-labelledby={comingSoonId} className="flex flex-wrap gap-1.5">
          {comingSoon.map((label) => (
            <li
              key={label}
              className="inline-flex h-7.5 items-center rounded-full border border-dashed border-line px-3 text-13 text-chalk"
            >
              {label}
            </li>
          ))}
        </ul>
      </div>

      <section aria-labelledby={toolsId} className="flex flex-col gap-1 border border-line bg-card px-3.5 py-3">
        <h2 id={toolsId} className="text-13 font-semibold text-ink">
          Your tools
        </h2>
        <p aria-live="polite" className="text-13 leading-normal text-ink-2">
          {chosen ? chosen.tools : "Choose a branch to see its tools."}
        </p>
      </section>

      <Button type="submit" variant="primary" size="xl" className="mt-auto w-full md:mt-4">
        {pending ? "Setting up your Studio" : "Continue"}
      </Button>
    </form>
  );
}
