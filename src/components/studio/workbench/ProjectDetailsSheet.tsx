"use client";

import { CircleAlert } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { updateProjectDetails } from "@/app/studio/actions";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { settle } from "@/lib/saving";
import type { PaletteColor } from "@/lib/types";
import { ColorRadios } from "./ColorRadios";
import { cleanHex, colorChoices } from "./project-colors";
import { PROJECT_TITLE_INPUT_MAX, normalizeProjectTitle, projectTitleProblem } from "./project-title";
import { useInitialFocus } from "./useInitialFocus";

// "Project details" (docs/plans/round3/m6.md, B2.1), from the project options menu and the
// meta line under the title: the name, one line about it (shown under the title on the
// portfolio page), the color (the project's palette first, then the eight project colors, or
// any hex), the due date (Today's Coming up) and the looks planned (Today's "6 looks").
// "Save details" sends only what changed (updateProjectDetails); the sheet closes with a
// toast, and the refreshed page brings the new accent and title. A refusal shows under the
// form and the sheet stays open.

export interface ProjectDetails {
  title: string;
  description: string;
  color: string;
  palette: readonly PaletteColor[];
  dueDate: string | null;
  lookCount: number | null;
}

export interface ProjectDetailsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  details: ProjectDetails;
}

export function ProjectDetailsSheet({ open, onOpenChange, projectId, details }: ProjectDetailsSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Project details">
      {/* Mounted while open, so each opening starts from the saved details. */}
      {open ? <DetailsForm projectId={projectId} details={details} onDone={() => onOpenChange(false)} /> : null}
    </Sheet>
  );
}

function DetailsForm({ projectId, details, onDone }: { projectId: string; details: ProjectDetails; onDone: () => void }) {
  const { toast } = useToast();
  const options = colorChoices(details.palette, details.color);
  const [title, setTitle] = useState(details.title);
  const [description, setDescription] = useState(details.description);
  const [color, setColor] = useState(cleanHex(details.color) ?? options[0].hex);
  const [custom, setCustom] = useState("");
  const [dueDate, setDueDate] = useState(details.dueDate ?? "");
  const [looks, setLooks] = useState(details.lookCount ? String(details.lookCount) : "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const errorId = useId();
  const lineHintId = useId();
  const looksHintId = useId();
  const dueRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  useInitialFocus(nameRef);

  const customHex = custom.trim() ? cleanHex(custom) : null;
  const chosenHex = customHex ?? color;
  const chosen = options.find((option) => option.hex === chosenHex);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const name = normalizeProjectTitle(title);
    const nameProblem = projectTitleProblem(name);
    if (nameProblem) {
      nameRef.current?.focus();
      return setError(nameProblem);
    }
    if (custom.trim() && !customHex) return setError("Enter the color as a hex, like #8E3328.");
    const lookCount = looks.trim() ? Number(looks) : null;
    if (lookCount !== null && (!Number.isInteger(lookCount) || lookCount < 1 || lookCount > 60)) {
      return setError("Plan between 1 and 60 looks, or leave it empty.");
    }
    const patch: Parameters<typeof updateProjectDetails>[1] = {};
    if (name !== details.title) patch.title = name;
    if (description.trim() !== details.description.trim()) patch.description = description.trim();
    if (chosenHex !== cleanHex(details.color)) patch.color = chosenHex;
    if ((dueDate || null) !== details.dueDate) patch.dueDate = dueDate || null;
    if (lookCount !== details.lookCount) patch.lookCount = lookCount;
    if (Object.keys(patch).length === 0) {
      onDone();
      return;
    }
    setError(null);
    setSaving(true);
    void settle(updateProjectDetails(projectId, patch)).then((result) => {
      setSaving(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast({ title: "Project details saved" });
      onDone();
    });
  }

  return (
    <form noValidate onSubmit={save} className="flex flex-col gap-5" aria-describedby={error ? errorId : undefined}>
      <Field label="Project name">
        <TextInput ref={nameRef} required autoComplete="off" maxLength={PROJECT_TITLE_INPUT_MAX} value={title} onChange={(event) => setTitle(event.target.value)} />
      </Field>
      <Field label="One line about it" hint="Shown under the title on your portfolio page." hintId={lineHintId}>
        <TextInput
          autoComplete="off"
          maxLength={160}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          aria-describedby={lineHintId}
        />
      </Field>

      <div className="flex flex-col gap-3">
        <ColorRadios
          options={options}
          value={customHex ? null : color}
          onChange={(hex) => {
            setColor(hex);
            setCustom("");
          }}
          chosenName={chosen?.name ?? (customHex ? "Custom" : "")}
          name="project-color"
        />
        <Field label="Custom color">
          <TextInput
            autoComplete="off"
            spellCheck={false}
            maxLength={7}
            placeholder="#8E3328"
            value={custom}
            onChange={(event) => setCustom(event.target.value)}
            className="font-mono"
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 sm:grid-cols-2">
        <div className="flex items-end gap-2">
          <Field label="Due date" className="flex-1">
            <TextInput ref={dueRef} type="date" min="2000-01-01" max="2100-12-31" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
          </Field>
          {dueDate ? (
            <Button
              variant="quiet"
              size="sm"
              className="mb-0.5"
              onClick={() => {
                setDueDate("");
                dueRef.current?.focus();
              }}
            >
              Clear
            </Button>
          ) : null}
        </div>
        <Field label="Looks planned" hint="Shown on Today. Leave it empty until you decide." hintId={looksHintId}>
          <TextInput
            type="number"
            inputMode="numeric"
            min={1}
            max={60}
            step={1}
            value={looks}
            onChange={(event) => setLooks(event.target.value)}
            aria-describedby={looksHintId}
          />
        </Field>
      </div>

      {error ? (
        <p id={errorId} role="alert" className="flex items-center gap-1.5 text-13 text-ink">
          <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
          {error}
        </p>
      ) : null}

      <Button type="submit" variant="primary" size="lg" aria-disabled={saving || undefined} className="w-full">
        {saving ? "Saving details" : "Save details"}
      </Button>
    </form>
  );
}
