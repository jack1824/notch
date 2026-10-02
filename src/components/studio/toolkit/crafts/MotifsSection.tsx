"use client";

import { ImagePlus, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { cx } from "@/lib/cx";
import { isUnfilled, MEANING_NOT_SHARED, PLACEHOLDER, type CraftMotif } from "@/lib/crafts";
import { ADD_BUTTON_ID, fieldId, meaningNotShared } from "./model";
import type { PictureOption } from "./PhotoSheet";
import { PictureTile } from "./PictureTile";

// "Motifs" (docs/SCREENS.md §19: "motifs (image, name, meaning as told by the artisans)"). The
// meaning waits as "[as told by the artisan]" until the student writes what the artisans said;
// nothing ever fills it in for them (docs/mockups/README-v2.md, the Assistant included). When
// the artisans did not share one, the student can say exactly that in one tap, which is honest
// and complete, so no one is pushed to invent a meaning.

export interface MotifsSectionProps {
  motifs: readonly CraftMotif[];
  /** A stable key per motif, so a removed one takes its controls with it. */
  keys: readonly string[];
  pictures: ReadonlyMap<string, PictureOption>;
  max: number;
  limits: { line: number; text: number };
  onChange: (index: number, patch: Partial<CraftMotif>) => void;
  onRemove: (index: number) => void;
  onPhoto: (index: number) => void;
  onAdd: () => void;
}

export function MotifsSection({
  motifs,
  keys,
  pictures,
  max,
  limits,
  onChange,
  onRemove,
  onPhoto,
  onAdd,
}: MotifsSectionProps) {
  return (
    <div className="flex flex-col gap-4">
      {motifs.length > 0 ? (
        <ol className="flex flex-col">
          {motifs.map((motif, index) => {
            const n = index + 1;
            const picture = motif.item_id ? pictures.get(motif.item_id) : undefined;
            const meaningHint = `${fieldId(`motifs.${index}.meaning_as_told`)}-hint`;
            return (
              <li key={keys[index] ?? index} className="flex flex-col gap-4 border-t border-line py-4 last:border-b sm:flex-row">
                <div className="flex shrink-0 flex-row items-start gap-3 sm:flex-col">
                  <button
                    type="button"
                    onClick={() => onPhoto(index)}
                    aria-label={picture ? `Change the photo of motif ${n}` : `Add a photo of motif ${n}`}
                    className={cx(
                      "grid size-24 cursor-pointer place-items-center transition-opacity hover:opacity-90",
                      picture ? null : "border border-dashed border-chalk/60 text-ink-2 hover:border-ink",
                    )}
                  >
                    {picture ? (
                      <PictureTile src={picture.src} color={picture.color} alt={null} className="size-full" />
                    ) : (
                      <ImagePlus size={18} strokeWidth={1.75} aria-hidden />
                    )}
                  </button>
                  <span className="pt-1 font-mono text-12 text-chalk sm:pt-0">Motif {String(n).padStart(2, "0")}</span>
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-3.5">
                  <Field label="Name">
                    <TextInput
                      id={fieldId(`motifs.${index}.name`)}
                      border="line"
                      placeholder="[Motif name]"
                      maxLength={limits.line}
                      autoComplete="off"
                      value={motif.name}
                      onChange={(event) => onChange(index, { name: event.target.value })}
                    />
                  </Field>
                  <Field
                    label="Meaning, as told by the artisans"
                    hint="In their words. Notch and the Assistant never fill this in."
                    hintId={meaningHint}
                  >
                    <TextArea
                      id={fieldId(`motifs.${index}.meaning_as_told`)}
                      rows={3}
                      placeholder={PLACEHOLDER.meaning}
                      maxLength={limits.text}
                      value={motif.meaning_as_told}
                      aria-describedby={meaningHint}
                      onChange={(event) => onChange(index, { meaning_as_told: event.target.value })}
                    />
                  </Field>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    {/* Only over an unwritten meaning: it never replaces what the student wrote. */}
                    {meaningNotShared(motif.meaning_as_told) || !isUnfilled(motif.meaning_as_told) ? null : (
                      <button
                        type="button"
                        onClick={() => onChange(index, { meaning_as_told: MEANING_NOT_SHARED })}
                        className="touch-target cursor-pointer text-13 font-semibold text-indigo transition-colors hover:text-indigo-hover"
                      >
                        They did not share a meaning
                      </button>
                    )}
                    <Button
                      variant="quiet"
                      size="sm"
                      icon={Trash2}
                      aria-label={`Remove motif ${n}`}
                      onClick={() => onRemove(index)}
                      className="ml-auto border-transparent"
                    >
                      Remove motif
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="border-y border-line py-6 text-15 text-ink-2">
          No motifs yet. Add the motifs you recorded, with what the artisans told you about them.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button
          id={ADD_BUTTON_ID.motifs}
          variant="outline"
          size="md"
          icon={Plus}
          aria-disabled={motifs.length >= max || undefined}
          onClick={onAdd}
        >
          Add a motif
        </Button>
        <Link
          href="/studio/tools/motif-tracer"
          className="touch-target text-14 font-semibold text-indigo transition-colors hover:text-indigo-hover"
        >
          Trace a motif for your own work
        </Link>
      </div>
    </div>
  );
}
