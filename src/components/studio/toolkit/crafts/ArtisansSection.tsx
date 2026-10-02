"use client";

import { Plus, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { CONSENT_NOTE, PLACEHOLDER, type Artisan } from "@/lib/crafts";
import { ADD_BUTTON_ID, fieldId } from "./model";

// "Artisans" (docs/SCREENS.md §19: "artisans (name, role, consent recorded yes or no, how they
// want to be credited)"; docs/BRANCH_AI_PLAN.md §4.5). Each artisan's name is private: the
// portfolio shows how they want to be credited, and only once their consent is recorded. The
// consent choice says so beside it (SCREENS.md: "the form says so next to the consent field").
// A new artisan starts with no consent; only the student records it. Consent is shown in words
// with an icon, never green or amber (docs/DESIGN_SYSTEM.md: an artisan's consent status is
// not a check result).

export interface ArtisansSectionProps {
  artisans: readonly Artisan[];
  /** A stable key per artisan, so a removed one takes its controls with it. */
  keys: readonly string[];
  max: number;
  limits: { line: number };
  onChange: (index: number, patch: Partial<Artisan>) => void;
  onConsent: (index: number, consent: boolean) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
}

const CONSENT_OPTIONS = [
  { value: "yes", label: "Consent given" },
  { value: "no", label: "No consent yet" },
] as const;

export function ArtisansSection({
  artisans,
  keys,
  max,
  limits,
  onChange,
  onConsent,
  onRemove,
  onAdd,
}: ArtisansSectionProps) {
  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-start gap-2 text-14 leading-normal text-ink-2">
        <ShieldCheck size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
        {CONSENT_NOTE} Their names stay private: your portfolio shows how they want to be credited.
      </p>
      {artisans.length > 0 ? (
        <ol className="flex flex-col">
          {artisans.map((artisan, index) => {
            const n = index + 1;
            const consentId = `${fieldId(`artisans.${index}.consent`)}-note`;
            return (
              <li key={keys[index] ?? index} className="flex flex-col gap-3.5 border-t border-line py-4 last:border-b">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-15 font-semibold">
                    Artisan {n}
                    {artisan.role.trim() ? (
                      <span className="font-normal text-ink-2">, {artisan.role.trim()}</span>
                    ) : null}
                  </h2>
                  <Button
                    variant="quiet"
                    size="sm"
                    icon={Trash2}
                    aria-label={`Remove artisan ${n}`}
                    onClick={() => onRemove(index)}
                    className="border-transparent"
                  >
                    Remove
                  </Button>
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Field
                    label="Name"
                    hint="Private, never on your portfolio."
                    hintId={`${fieldId(`artisans.${index}.name`)}-hint`}
                  >
                    <TextInput
                      id={fieldId(`artisans.${index}.name`)}
                      border="line"
                      placeholder={PLACEHOLDER.artisanName}
                      maxLength={limits.line}
                      autoComplete="off"
                      value={artisan.name}
                      aria-describedby={`${fieldId(`artisans.${index}.name`)}-hint`}
                      onChange={(event) => onChange(index, { name: event.target.value })}
                    />
                  </Field>
                  <Field label="Role">
                    <TextInput
                      id={fieldId(`artisans.${index}.role`)}
                      border="line"
                      maxLength={limits.line}
                      autoComplete="off"
                      value={artisan.role}
                      onChange={(event) => onChange(index, { role: event.target.value })}
                    />
                  </Field>
                  <Field
                    label="How they want to be credited"
                    hint="In their words. Shown once consent is recorded."
                    hintId={`${fieldId(`artisans.${index}.credit_as`)}-hint`}
                    className="sm:col-span-2"
                  >
                    <TextInput
                      id={fieldId(`artisans.${index}.credit_as`)}
                      border="line"
                      maxLength={limits.line}
                      autoComplete="off"
                      value={artisan.credit_as}
                      aria-describedby={`${fieldId(`artisans.${index}.credit_as`)}-hint`}
                      onChange={(event) => onChange(index, { credit_as: event.target.value })}
                    />
                  </Field>
                </div>
                <div className="flex flex-col gap-2">
                  <span className="text-13 text-ink-2">Consent to be shown publicly</span>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <OptionGroup
                      id={fieldId(`artisans.${index}.consent`)}
                      aria-label={`Consent for artisan ${n}`}
                      aria-describedby={consentId}
                      options={CONSENT_OPTIONS}
                      value={artisan.consent ? "yes" : "no"}
                      onValueChange={(value) => onConsent(index, value === "yes")}
                    />
                    <span id={consentId} className="max-w-[300px] text-13 leading-normal text-ink-2">
                      {artisan.consent
                        ? "Shown on your portfolio by their credit and role."
                        : "Never shown on your portfolio until you record it."}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="border-y border-line py-6 text-15 text-ink-2">
          No artisans yet. Add the people you worked with, and ask each how they want to be credited.
        </p>
      )}
      <Button
        id={ADD_BUTTON_ID.artisans}
        variant="outline"
        size="md"
        icon={Plus}
        className="self-start"
        aria-disabled={artisans.length >= max || undefined}
        onClick={onAdd}
      >
        Add an artisan
      </Button>
    </div>
  );
}
