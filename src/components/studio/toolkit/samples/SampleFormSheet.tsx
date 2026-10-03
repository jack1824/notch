"use client";

import { CircleAlert, X } from "lucide-react";
import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { uploadImage, type SavedItem } from "@/app/studio/actions";
import { Button } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Chip";
import { Field, Select, TextArea, TextInput } from "@/components/ui/Field";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { Sheet } from "@/components/ui/Sheet";
import type { SampleProjectOption, SamplePhotoView } from "@/lib/data/samples";
import type { ToolItemOption } from "@/lib/data/toolkit-common";
import { appendImageFacts, readImage } from "@/lib/image-prep";
import { sampleIssues, techniqueLabel, TECHNIQUES, type SampleDraft, type SampleTechnique } from "@/lib/samples";
import { imageProblem, settle } from "@/lib/saving";
import { PhotoField } from "./PhotoField";
import { RecipeEditor } from "./RecipeEditor";
import { addTags, draftOf, FIELD_LIMITS, issuesByField, type SampleForm } from "./sample-form";

// "Log a sample" and "Edit sample" (docs/SCREENS.md §17: "A sample opens a form: photos,
// technique, fibre, yarn count, GSM, dye, a recipe table (structured rows), mordant, wash test
// result and notes, tags, linked project and stage"). Only the technique is needed to save
// ("Saving takes one tap", CLAUDE.md); the engine's checks (sampleIssues) run when the form is
// sent, each problem shown under its field and summed up at the end, and the first field at
// fault takes focus. The sheet stays open while it saves, so nothing typed is lost to a failed
// save. Closing a form with changes (Escape, a tap outside, the close button or Cancel) asks
// first, so nothing typed is lost to a stray tap either.

const TECHNIQUE_OPTIONS = TECHNIQUES.map((value) => ({ value, label: techniqueLabel(value) }));

/** The issues less one field's. */
function without(issues: Record<string, string>, key: string): Record<string, string> {
  if (!(key in issues)) return issues;
  const next = { ...issues };
  delete next[key];
  return next;
}

export interface SampleFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "new" | "edit";
  initial: SampleForm;
  projects: readonly SampleProjectOption[];
  photos: Readonly<Record<string, SamplePhotoView>>;
  pictures: readonly ToolItemOption[];
  /** Saves the draft; answers with the sentence to show when it did not save, else null. */
  onSubmit: (draft: SampleDraft) => Promise<string | null>;
  /** A photo uploaded from the form, so the page can show it. */
  onUploaded: (item: SavedItem) => void;
  /** A sentence for an upload that failed. */
  onUploadFailed: (message: string) => void;
}

export function SampleFormSheet({
  open,
  onOpenChange,
  mode,
  initial,
  projects,
  photos,
  pictures,
  onSubmit,
  onUploaded,
  onUploadFailed,
}: SampleFormSheetProps) {
  const [form, setForm] = useState<SampleForm>(initial);
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [tagText, setTagText] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [uploadedHere, setUploadedHere] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const errorId = useId();
  const tagHintId = useId();

  const project = projects.find((candidate) => candidate.id === form.project_id) ?? null;
  const dirty = tagText.trim() !== "" || JSON.stringify(form) !== JSON.stringify(initial);

  /** Closes the form, asking first when it has changes. */
  function requestClose() {
    if (saving) return;
    if (dirty) setConfirming(true);
    else onOpenChange(false);
  }

  function discard() {
    setConfirming(false);
    onOpenChange(false);
  }

  function set<K extends keyof SampleForm>(key: K, value: SampleForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    if (issues[key as string]) setIssues((current) => without(current, key as string));
  }

  function chooseProject(id: string) {
    const next = projects.find((candidate) => candidate.id === id) ?? null;
    setForm((current) => ({ ...current, project_id: next?.id ?? null, stage: next ? (next.sampleStage ?? null) : null }));
    setIssues((current) => without(current, "stage"));
  }

  function commitTags() {
    if (!tagText.trim()) return;
    set("tags", addTags(form.tags, tagText));
    setTagText("");
  }

  function onTagKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commitTags();
    }
  }

  async function upload(files: File[]) {
    for (const file of files) {
      const problem = imageProblem(file);
      if (problem) {
        onUploadFailed(problem);
        continue;
      }
      setUploading((n) => n + 1);
      const data = new FormData();
      data.set("file", file);
      if (form.project_id) data.set("projectId", form.project_id);
      if (form.project_id && form.stage) data.set("stage", form.stage);
      appendImageFacts(data, await readImage(file));
      const result = await settle(uploadImage(data));
      setUploading((n) => n - 1);
      if (!result.ok) {
        onUploadFailed(result.error);
        continue;
      }
      onUploaded(result.value);
      setUploadedHere((n) => n + 1);
      setForm((current) => ({ ...current, photo_item_ids: [...current.photo_item_ids, result.value.id] }));
    }
  }

  function togglePhoto(id: string) {
    setForm((current) => ({
      ...current,
      photo_item_ids: current.photo_item_ids.includes(id)
        ? current.photo_item_ids.filter((existing) => existing !== id)
        : [...current.photo_item_ids, id].slice(0, FIELD_LIMITS.photos),
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const withTags = tagText.trim() ? { ...form, tags: addTags(form.tags, tagText) } : form;
    if (withTags !== form) {
      setForm(withTags);
      setTagText("");
    }
    const draft = draftOf(withTags);
    const found = issuesByField(sampleIssues(draft));
    setIssues(found);
    if (Object.keys(found).length > 0) {
      setError(null);
      // The first field at fault takes focus, in the form's order.
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    setSaving(true);
    setError(null);
    const problem = await onSubmit(draft);
    setSaving(false);
    if (problem) setError(problem);
  }

  const issueCount = Object.keys(issues).length;
  const fieldIssue = (key: string) =>
    issues[key] ? (
      <span id={`${errorId}-${key}`} className="text-13 font-semibold text-ink">
        {issues[key]}
      </span>
    ) : null;
  const invalid = (key: string) =>
    issues[key] ? { "aria-invalid": true as const, "aria-describedby": `${errorId}-${key}` } : {};

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : requestClose())}
      size="md"
      title={mode === "new" ? "Log a sample" : "Edit sample"}
      description="Only the technique is needed. Fill in the rest now or later."
    >
      <form ref={formRef} onSubmit={submit} noValidate className="flex shrink-0 flex-col gap-5">
        <Field label="Title (optional)">
          <TextInput
            value={form.title}
            maxLength={FIELD_LIMITS.title}
            placeholder="Madder on khadi, test 4"
            onChange={(event) => set("title", event.target.value)}
          />
        </Field>

        <PhotoField
          ids={form.photo_item_ids}
          photos={photos}
          pictures={pictures}
          uploading={uploading}
          max={FIELD_LIMITS.photos}
          onUpload={(files) => void upload(files)}
          onToggle={togglePhoto}
        />

        <div className="flex flex-col gap-2">
          <span id={`${errorId}-technique-label`} className="text-14 font-semibold text-ink">
            Technique
          </span>
          <OptionGroup
            aria-label="Technique"
            options={TECHNIQUE_OPTIONS}
            value={form.technique}
            onValueChange={(value: SampleTechnique) => set("technique", value)}
          />
          {fieldIssue("technique")}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Fibre">
            <TextInput
              value={form.fibre}
              maxLength={FIELD_LIMITS.fibre}
              placeholder="Cotton khadi"
              onChange={(event) => set("fibre", event.target.value)}
            />
          </Field>
          <Field label="Yarn count">
            <TextInput
              value={form.yarn_count}
              maxLength={FIELD_LIMITS.yarn_count}
              placeholder="60s"
              className="font-mono"
              onChange={(event) => set("yarn_count", event.target.value)}
            />
          </Field>
          <div className="flex flex-col gap-1.5">
            <Field label="GSM">
              <TextInput
                value={form.gsm}
                inputMode="decimal"
                placeholder="110"
                className="font-mono"
                {...invalid("gsm")}
                onChange={(event) => set("gsm", event.target.value)}
              />
            </Field>
            {fieldIssue("gsm")}
          </div>
          <Field label="Dye">
            <TextInput
              value={form.dye}
              maxLength={FIELD_LIMITS.dye}
              placeholder="Madder root, 30% WOF"
              onChange={(event) => set("dye", event.target.value)}
            />
          </Field>
          <Field label="Mordant" className="sm:col-span-2">
            <TextInput
              value={form.mordant}
              maxLength={FIELD_LIMITS.mordant}
              placeholder="Alum, 10% WOF"
              onChange={(event) => set("mordant", event.target.value)}
            />
          </Field>
        </div>

        <RecipeEditor
          rows={form.recipe}
          issues={issues}
          onChange={(rows) => {
            setForm((current) => ({ ...current, recipe: rows }));
            setIssues((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith("recipe."))));
          }}
        />

        <Field label="Wash test">
          <TextArea
            rows={3}
            value={form.wash_test}
            maxLength={FIELD_LIMITS.wash_test}
            placeholder="Noticeable fading after 3 washes."
            onChange={(event) => set("wash_test", event.target.value)}
          />
        </Field>
        <Field label="Notes">
          <TextArea
            rows={3}
            value={form.notes}
            maxLength={FIELD_LIMITS.notes}
            onChange={(event) => set("notes", event.target.value)}
          />
        </Field>

        <div className="flex flex-col gap-2">
          <Field label="Tags" hint="Press Enter or a comma after each tag." hintId={tagHintId}>
            <TextInput
              value={tagText}
              maxLength={FIELD_LIMITS.tag * 4}
              placeholder="Natural dye"
              aria-describedby={tagHintId}
              disabled={form.tags.length >= FIELD_LIMITS.tags}
              onChange={(event) => setTagText(event.target.value)}
              onKeyDown={onTagKey}
              onBlur={commitTags}
            />
          </Field>
          {form.tags.length > 0 ? (
            <ul className="flex flex-wrap gap-2" aria-label="Tags">
              {form.tags.map((tag) => (
                <li key={tag} className="flex">
                  <Tag className="gap-1.5 pr-1">
                    {tag}
                    <button
                      type="button"
                      aria-label={`Remove the tag ${tag}`}
                      onClick={() =>
                        set(
                          "tags",
                          form.tags.filter((existing) => existing !== tag),
                        )
                      }
                      className="touch-target grid size-6 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:text-ink"
                    >
                      <X size={14} strokeWidth={1.75} aria-hidden />
                    </button>
                  </Tag>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Project">
            <Select fill="card" value={form.project_id ?? ""} onChange={(event) => chooseProject(event.target.value)}>
              <option value="">No project</option>
              {projects.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.title}
                  {option.active ? "" : " (archived)"}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex flex-col gap-1.5">
            <Field label="Stage">
              <Select
                fill="card"
                value={form.stage ?? ""}
                disabled={!project}
                {...invalid("stage")}
                onChange={(event) => set("stage", event.target.value || null)}
              >
                <option value="">{project ? "No stage" : "Pick a project first"}</option>
                {project?.stages.map((stage) => (
                  <option key={stage.key} value={stage.key}>
                    {stage.label}
                  </option>
                ))}
              </Select>
            </Field>
            {fieldIssue("stage")}
          </div>
        </div>

        {issueCount > 0 || error ? (
          <p id={errorId} role="alert" className="flex items-start gap-1.5 text-14 font-semibold text-ink">
            <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
            {error ?? (issueCount === 1 ? "Check the field marked above." : `Check the ${issueCount} fields marked above.`)}
          </p>
        ) : null}

        <div className="flex flex-col gap-2.5 border-t border-line pt-4 sm:flex-row-reverse sm:justify-start">
          <Button type="submit" variant="primary" size="md" aria-disabled={saving || uploading > 0 || undefined} onPointerDown={commitTags}>
            {saving ? "Saving" : mode === "new" ? "Log sample" : "Save changes"}
          </Button>
          <Button variant="outline" size="md" aria-disabled={saving || undefined} onClick={saving ? undefined : requestClose}>
            Cancel
          </Button>
        </div>
      </form>

      <Sheet
        open={confirming}
        onOpenChange={(next) => !next && setConfirming(false)}
        title={mode === "new" ? "Discard this sample?" : "Discard your changes?"}
        description={[
          mode === "new" ? "What you filled in is not logged." : "The sample keeps what it had before you edited it.",
          uploadedHere > 0 ? "Photos you uploaded stay in your Swatchbook." : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row-reverse sm:justify-start">
          <Button variant="dark" size="md" onClick={discard}>
            {mode === "new" ? "Discard sample" : "Discard changes"}
          </Button>
          <Button variant="outline" size="md" onClick={() => setConfirming(false)}>
            Keep editing
          </Button>
        </div>
      </Sheet>
    </Sheet>
  );
}
