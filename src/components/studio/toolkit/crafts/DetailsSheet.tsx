"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import type { CraftDoc } from "@/lib/crafts";
import { fieldId } from "./model";

// The study's details (docs/SCREENS.md §19: "craft, region, cluster, date of visit"), opened
// from "Edit details" under the title or from a check that points at one of them. Changes save
// as they are typed, like the rest of the study. At the end, the way to delete the study, with
// a second step so it never happens by accident.

export interface DetailsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doc: CraftDoc;
  maxLine: number;
  onChange: (patch: Partial<Pick<CraftDoc, "craft" | "region" | "cluster" | "visited_on">>) => void;
  onDelete: () => void;
  deleting: boolean;
}

export function DetailsSheet({ open, onOpenChange, doc, maxLine, onChange, onDelete, deleting }: DetailsSheetProps) {
  const [confirming, setConfirming] = useState(false);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (deleting) return;
        if (!next) setConfirming(false);
        onOpenChange(next);
      }}
      title="Craft study details"
      description="Changes save as you type."
      size="md"
    >
      <div className="flex flex-col gap-4">
        <Field label="Craft">
          <TextInput
            id={fieldId("craft")}
            border="line"
            maxLength={maxLine}
            autoComplete="off"
            value={doc.craft}
            onChange={(event) => onChange({ craft: event.target.value })}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Region">
            <TextInput
              id={fieldId("region")}
              border="line"
              maxLength={maxLine}
              autoComplete="off"
              value={doc.region}
              onChange={(event) => onChange({ region: event.target.value })}
            />
          </Field>
          <Field label="Cluster or village">
            <TextInput
              id={fieldId("cluster")}
              border="line"
              maxLength={maxLine}
              autoComplete="off"
              value={doc.cluster}
              onChange={(event) => onChange({ cluster: event.target.value })}
            />
          </Field>
        </div>
        <Field label="Date of visit" hint="Leave it empty until you know it." hintId="craft-visit-hint">
          <TextInput
            id={fieldId("visited_on")}
            type="date"
            border="line"
            value={doc.visited_on ?? ""}
            aria-describedby="craft-visit-hint"
            onChange={(event) => onChange({ visited_on: event.target.value || null })}
            className="font-mono text-14 sm:max-w-[220px]"
          />
        </Field>
      </div>

      <div className="mt-2 flex flex-col gap-3 border-t border-line pt-4">
        {confirming ? (
          <>
            <p className="text-14 text-ink">
              Delete this craft study? Its steps, artisans and motifs go. Photos stay in your Swatchbook.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button variant="dark" size="md" aria-disabled={deleting || undefined} onClick={onDelete}>
                {deleting ? "Deleting study" : "Delete study"}
              </Button>
              <Button variant="outline" size="md" onClick={() => setConfirming(false)}>
                Keep it
              </Button>
            </div>
          </>
        ) : (
          <Button variant="quiet" size="sm" icon={Trash2} className="self-start" onClick={() => setConfirming(true)}>
            Delete this study
          </Button>
        )}
      </div>
    </Sheet>
  );
}
