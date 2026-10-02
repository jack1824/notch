"use client";

import { Upload } from "lucide-react";
import { useRef, type ChangeEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { cx } from "@/lib/cx";
import type { PrintOption } from "@/lib/data/colorway";

// "Choose a print" (docs/SCREENS.md §16, input: "a print from the Repeat Maker or an
// upload"): the project's repeats, then its pictures, then the rest of the Swatchbook, and an
// upload. A picture saved without a file shows its colors as stripes: the studio recolors a
// stand-in motif in them until the print itself is added.

export interface PrintPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prints: readonly PrintOption[];
  currentId: string | null;
  uploading: boolean;
  onChoose: (print: PrintOption) => void;
  onUpload: (file: File) => void;
}

export function PrintThumb({ print, className }: { print: PrintOption; className?: string }) {
  if (print.src) {
    // eslint-disable-next-line @next/next/no-img-element -- a stored file of any size, shown as a small crop
    return <img src={print.src} alt="" loading="lazy" decoding="async" className={cx("block object-cover", className)} />;
  }
  return (
    <span aria-hidden="true" className={cx("flex", className)}>
      {print.palette.map((color) => (
        <span key={color.hex} className="flex-1 forced-color-adjust-none" style={{ backgroundColor: color.hex }} />
      ))}
    </span>
  );
}

function describe(print: PrintOption): string {
  if (print.kind === "repeat") return print.caption.slice(print.label.length + 2) || "Repeat";
  if (!print.src) return "No picture yet: shown on a stand-in";
  return print.inProject ? "In this project" : "Swatchbook";
}

export function PrintPicker({ open, onOpenChange, prints, currentId, uploading, onChoose, onUpload }: PrintPickerProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const groups = [
    {
      title: "Repeats",
      prints: prints.filter((print) => print.kind === "repeat"),
    },
    {
      title: "In this project",
      prints: prints.filter((print) => print.kind === "item" && print.inProject),
    },
    {
      title: "In your Swatchbook",
      prints: prints.filter((print) => print.kind === "item" && !print.inProject),
    },
  ].filter((group) => group.prints.length > 0);

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onUpload(file);
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title="Choose a print"
      description="Recolor a repeat from the Repeat Maker or any picture of a print."
    >
      {/* One block that never shrinks: the sheet scrolls instead of squeezing its children. */}
      <div className="flex shrink-0 flex-col gap-4">
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={onFile}
        />
        <Button
          variant="outline"
          size="md"
          icon={Upload}
          className="self-start"
          aria-disabled={uploading || undefined}
          onClick={() => fileRef.current?.click()}
        >
          {uploading ? "Uploading the print" : "Upload a print"}
        </Button>
        {groups.map((group) => (
          <section key={group.title} aria-label={group.title} className="flex flex-col gap-2">
            <h3 className="text-13 text-ink-2">{group.title}</h3>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {group.prints.map((print) => {
                const current = print.id === currentId;
                return (
                  <li key={print.id}>
                    <button
                      type="button"
                      aria-pressed={current}
                      onClick={() => onChoose(print)}
                      className={cx(
                        "flex min-h-16 w-full cursor-pointer items-center gap-3 border border-line bg-card p-2 text-left transition-colors",
                        current ? "ring-2 ring-ink" : "hover:border-chalk",
                      )}
                    >
                      <PrintThumb print={print} className="size-12 shrink-0 bg-paper-2" />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-14 font-semibold text-ink">{print.label}</span>
                        <span className="truncate text-13 text-ink-2">{describe(print)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
