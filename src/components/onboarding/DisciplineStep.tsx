"use client";

import Link from "next/link";
import { CircleAlert } from "lucide-react";
import { useActionState, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { chooseDiscipline, type DisciplineStepState } from "@/app/onboarding/actions";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { Tape } from "@/components/ui/Tape";
import { BranchOption } from "./BranchOption";
import { ComingSoonBranches } from "./ComingSoonBranches";
import { CHOICE_MISSING, NAME_MISSING, type BranchChoice } from "./choices";

// Onboarding (Onboarding.dc.html, v2, 390 x 844; docs/SCREENS.md §12; round 3, N1), in the
// steps it really has until M4 brings sign-up:
//
// - Someone new (no student signed in on this server, or "Start as someone new"): step 1 of 2
//   asks their name, step 2 of 2 "What do you study?". Continue makes them a new, empty
//   student with that branch, signs them in and opens their Studio.
// - A signed-in student: the branch step alone, with their branch chosen, saved to their
//   profile (the same edit as Settings). One step has no step line; the page says who it is
//   for instead, with a way to start as someone new.
//
// The branch step is the mockup's: the two branches as large radio cards in a fieldset (one
// tab stop, arrow keys move the choice), the other branches as coming soon, a preview of
// "Your tools" for the chosen branch, and Continue. For someone new nothing is chosen at
// first (the mockup preselects Textile design; a student should pick for themselves), and
// Continue says what is missing if pressed before a choice. One form throughout: the name
// rides along in a hidden field, and moving between steps moves focus to the step's heading.

const INITIAL: DisciplineStepState = { error: null };

export interface DisciplineStepProps {
  choices: readonly BranchChoice[];
  comingSoon: readonly string[];
  /** The student signed in on this server, or null for someone new. */
  signedIn: { fullName: string; discipline: string } | null;
  /** "Start as someone new" was chosen: the name step even when a student is signed in. */
  startNew?: boolean;
}

type Step = "name" | "branch";

export function DisciplineStep({ choices, comingSoon, signedIn, startNew = false }: DisciplineStepProps) {
  const [state, formAction, pending] = useActionState(chooseDiscipline, INITIAL);
  const isNew = !signedIn || startNew;
  const steps: Step[] = isNew ? ["name", "branch"] : ["branch"];

  const [step, setStep] = useState<Step>(steps[0]);
  const [name, setName] = useState("");
  const [choice, setChoice] = useState<string | null>(
    !isNew && choices.some((option) => option.key === signedIn?.discipline) ? signedIn!.discipline : null,
  );
  const [missing, setMissing] = useState<Step | null>(null);
  // The server's answer last acted on, so a new answer moves to its step once.
  const [handled, setHandled] = useState(state);
  const [dismissed, setDismissed] = useState(false);

  const firstRadio = useRef<HTMLInputElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const id = useId();
  const ledeId = `${id}-lede`;
  const errorId = `${id}-error`;
  const toolsId = `${id}-tools`;

  if (state !== handled) {
    setHandled(state);
    setDismissed(false);
    if (state.step && state.step !== step && steps.includes(state.step)) setStep(state.step);
  }

  // After a move between steps, focus the new step's heading so it is read out.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    heading.current?.focus();
  }, [step]);

  const chosen = choices.find((option) => option.key === choice) ?? null;
  // Pressing Continue with the step unanswered, checked here; else the server's answer for
  // this step, until the student changes something.
  const clientError = missing === step ? (step === "name" ? NAME_MISSING : CHOICE_MISSING) : null;
  const serverError = !dismissed && state.step === step ? state.error : null;
  const error = clientError ?? serverError;

  const index = steps.indexOf(step);

  function go(next: Step) {
    moved.current = true;
    setMissing(null);
    setStep(next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    if (pending) {
      event.preventDefault();
      return;
    }
    if (step === "name") {
      // Enter in the name field, or Continue: the next step, not the server.
      event.preventDefault();
      if (!name.trim()) {
        setMissing("name");
        nameInput.current?.focus();
        return;
      }
      go("branch");
      return;
    }
    if (!chosen) {
      // Stops the server action too (React skips a form action whose submit was prevented).
      event.preventDefault();
      setMissing("branch");
      firstRadio.current?.focus();
    }
  }

  return (
    <form action={formAction} onSubmit={submit} noValidate className="flex flex-1 flex-col gap-3.5 md:flex-none">
      <input type="hidden" name="mode" value={isNew ? "new" : "signed-in"} />

      {steps.length > 1 ? (
        // The step line: a Tape filled to the step, then the count. The progressbar carries
        // the count for screen readers, so the visible copy is hidden from them.
        <div className="flex items-center gap-2.5">
          <Tape
            value={(index + 1) / steps.length}
            size="sm"
            label="Setup progress"
            aria-valuetext={`Step ${index + 1} of ${steps.length}`}
            className="min-w-0 flex-1"
          />
          <span aria-hidden="true" className="shrink-0 font-mono text-11 text-ink-2">
            Step {index + 1} of {steps.length}
          </span>
        </div>
      ) : signedIn ? (
        <p className="text-13 text-ink-2">
          Signed in as <span className="font-semibold text-ink">{signedIn.fullName}</span>.{" "}
          <Link
            href="/onboarding?new=1"
            className="font-semibold text-indigo underline-offset-4 transition-colors hover:text-indigo-hover hover:underline touch-target"
          >
            Start as someone new
          </Link>
        </p>
      ) : null}

      {step === "name" ? (
        <>
          <h1 ref={heading} tabIndex={-1} className="mt-2 mb-3.5 font-serif text-40 leading-none outline-none md:text-44">
            What is your name?
          </h1>
          <p id={ledeId} className="text-15 text-ink-2">
            It heads your Studio and your portfolio page. You can change it later in Settings.
          </p>
          <Field label="Your name" className="mt-1">
            <TextInput
              ref={nameInput}
              name="fullName"
              size="lg"
              border="line"
              value={name}
              maxLength={80}
              autoComplete="name"
              onChange={(event) => {
                setName(event.target.value);
                setMissing(null);
                setDismissed(true);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${ledeId} ${errorId}` : ledeId}
            />
          </Field>
          {error ? <ErrorLine id={errorId}>{error}</ErrorLine> : null}
          {signedIn ? (
            <p className="text-13 text-ink-2">
              Or carry on as{" "}
              <Link
                href="/onboarding"
                className="font-semibold text-indigo underline-offset-4 transition-colors hover:text-indigo-hover hover:underline touch-target"
              >
                {signedIn.fullName}
              </Link>
              .
            </p>
          ) : null}
          <Button type="submit" variant="primary" size="xl" className="mt-auto w-full md:mt-4">
            Continue
          </Button>
        </>
      ) : (
        <>
          {isNew ? <input type="hidden" name="fullName" value={name} /> : null}
          <fieldset aria-describedby={ledeId} className="flex min-w-0 flex-col gap-3.5">
            {/* The question is the page's heading and the group's name. */}
            <legend className="mt-2 mb-3.5 w-full">
              <h1 ref={heading} tabIndex={-1} className="font-serif text-40 leading-none outline-none md:text-44">
                What do you study?
              </h1>
            </legend>
            <p id={ledeId} className="text-15 text-ink-2">
              Notch sets up your Studio, project stages and tools for your branch. You can change it
              later in Settings.
            </p>

            <div className="flex flex-col gap-2">
              {choices.map((option, optionIndex) => (
                <BranchOption
                  key={option.key}
                  option={option}
                  name="discipline"
                  checked={option.key === choice}
                  onChoose={(key) => {
                    setChoice(key);
                    setMissing(null);
                    setDismissed(true);
                  }}
                  describedBy={error ? errorId : undefined}
                  inputRef={optionIndex === 0 ? firstRadio : undefined}
                />
              ))}
            </div>

            {error ? <ErrorLine id={errorId}>{error}</ErrorLine> : null}
          </fieldset>

          <ComingSoonBranches labels={comingSoon} className="pt-1" />

          <section aria-labelledby={toolsId} className="flex flex-col gap-1 border border-line bg-card px-3.5 py-3">
            <h2 id={toolsId} className="text-13 font-semibold text-ink">
              Your tools
            </h2>
            <p aria-live="polite" className="text-13 leading-normal text-ink-2">
              {chosen ? chosen.tools : "Choose a branch to see its tools."}
            </p>
          </section>

          <div className="mt-auto flex flex-col gap-2 md:mt-4">
            <Button type="submit" variant="primary" size="xl" className="w-full" aria-disabled={pending || undefined}>
              {pending ? "Setting up your Studio" : "Continue"}
            </Button>
            {isNew ? (
              <Button type="button" variant="quiet" size="lg" className="w-full" disabled={pending} onClick={() => go("name")}>
                Back
              </Button>
            ) : null}
          </div>
        </>
      )}
    </form>
  );
}

function ErrorLine({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="flex items-center gap-1.5 text-13 text-ink">
      <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
      {children}
    </p>
  );
}
