"use client";

import { CircleAlert, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { createCraftStudy } from "@/app/studio/crafts/actions";
import { Button } from "@/components/ui/Button";
import { Field, Select, TextInput } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import type { CraftProjectOption } from "@/lib/data/crafts";
import { settle } from "@/lib/saving";

// "Start a craft study" on the list: the project it belongs to (the one whose stages hold craft
// studies first), and the craft, region, cluster and date of the visit, all of which can wait.
// "Start the study" saves it (createCraftStudy, an empty study: no artisans, nothing invented)
// and opens it. A refused field or a failed save shows under the form and the sheet stays.

export interface StartCraftStudyProps {
  projects: CraftProjectOption[];
  defaultProjectId: string | null;
  /** The trigger's look: the header's primary button, or the empty state's. */
  label?: string;
  maxLine: number;
}

export function StartCraftStudy({
  projects,
  defaultProjectId,
  label = "Start a craft study",
  maxLine,
}: StartCraftStudyProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState(defaultProjectId ?? projects[0]?.id ?? "");
  const [craft, setCraft] = useState("");
  const [region, setRegion] = useState("");
  const [cluster, setCluster] = useState("");
  const [visitedOn, setVisitedOn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [opening, startOpening] = useTransition();
  const errorId = useId();
  const busy = saving || opening;
  const stage = projects.find((project) => project.id === projectId)?.stageLabel;

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setSaving(true);
    const result = await settle(createCraftStudy({ projectId, craft, region, cluster, visitedOn: visitedOn || null }));
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast({ title: "Craft study started" });
    // The sheet stays open, saying so, until the study's page has loaded.
    startOpening(() => router.push(result.value.href));
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => (busy ? undefined : setOpen(next))}
      trigger={
        <Button variant="primary" size="md" icon={Plus}>
          {label}
        </Button>
      }
      title="Start a craft study"
      description="Everything here can wait. The study keeps placeholders until you write what the artisans told you."
      size="md"
    >
      <form noValidate onSubmit={start} className="flex flex-col gap-4">
        <Field label="Project" hint={stage ? `It joins the ${stage} stage.` : undefined} hintId="craft-project-hint">
          <Select
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
            aria-describedby={stage ? "craft-project-hint" : undefined}
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.title}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Craft">
          <TextInput
            border="line"
            maxLength={maxLine}
            autoComplete="off"
            autoFocus
            value={craft}
            onChange={(event) => setCraft(event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Region">
            <TextInput
              border="line"
              maxLength={maxLine}
              autoComplete="off"
              value={region}
              onChange={(event) => setRegion(event.target.value)}
            />
          </Field>
          <Field label="Cluster or village">
            <TextInput
              border="line"
              maxLength={maxLine}
              autoComplete="off"
              value={cluster}
              onChange={(event) => setCluster(event.target.value)}
            />
          </Field>
        </div>
        <Field label="Date of visit">
          <TextInput
            type="date"
            border="line"
            value={visitedOn}
            onChange={(event) => setVisitedOn(event.target.value)}
            className="font-mono text-14 sm:max-w-[220px]"
          />
        </Field>
        {error ? (
          <p id={errorId} role="alert" className="flex items-center gap-1.5 text-13 text-ink">
            <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
            {error}
          </p>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          size="lg"
          aria-disabled={busy || undefined}
          aria-describedby={error ? errorId : undefined}
          className="w-full"
        >
          {saving ? "Starting the study" : opening ? "Opening the study" : "Start the study"}
        </Button>
      </form>
    </Sheet>
  );
}
