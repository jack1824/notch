"use client";

import Link from "next/link";
import { CircleAlert } from "lucide-react";
import { useState } from "react";
import { addLookToTechPackAction } from "@/app/studio/workbench/[projectId]/materials/actions";
import { Button } from "@/components/ui/Button";
import { Field, Select } from "@/components/ui/Field";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import type { BomMergeLine, MaterialsView } from "@/lib/data/materials";
import { cx } from "@/lib/cx";
import { counted } from "@/lib/range/format";
import { settle } from "@/lib/saving";

// "Add to tech pack" (docs/BRANCH_AI_PLAN.md §5.5 and §5.7: the tracker feeds the tech pack's
// bill of materials): one look's fabrics and trims, as the tech pack's lines (bomForLook), added
// to the project's tech pack, by import only. It opens on the look the tech pack names ("Look 4,
// chore coat") and previews each line as the tech pack will hold it, saying what happens to it:
// a new line is added at the end; a line the tech pack already has keeps what the student wrote,
// and only its empty details or quantity are filled in. Nothing else in the tech pack changes.

export interface TechPackSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  techPack: MaterialsView["techPack"];
  bomByLook: MaterialsView["bomByLook"];
  techPackHref: string;
  onAdded: (summary: string) => void;
}

/** What happens to a line, in words under its item. */
function outcomeText({ outcome, filled }: BomMergeLine): string {
  switch (outcome) {
    case "add":
      return "New line";
    case "fill":
      return filled.length === 2
        ? "Already in the tech pack: fills in its empty details and quantity"
        : `Already in the tech pack: fills in its empty ${filled[0] === "qty" ? "quantity" : "details"}`;
    case "keep":
      return "Already in the tech pack: kept as you wrote it";
    case "left":
      return "Left out: the tech pack holds 60 lines";
  }
}

/** "Add 2 lines", "Fill in 1 line", "Add 2 lines, fill in 1"; null when nothing would change. */
function actionLabel(added: number, filled: number): string | null {
  if (added > 0 && filled > 0) return `Add ${counted(added, "line", "lines")}, fill in ${filled}`;
  if (added > 0) return `Add ${counted(added, "line", "lines")}`;
  if (filled > 0) return `Fill in ${counted(filled, "line", "lines")}`;
  return null;
}

export function TechPackSheet({ open, onOpenChange, projectId, techPack, bomByLook, techPackHref, onAdded }: TechPackSheetProps) {
  const initial = bomByLook.find((look) => look.lookNo === techPack?.lookNo)?.lookNo ?? bomByLook[0]?.lookNo ?? null;
  const [lookNo, setLookNo] = useState<number | null>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = bomByLook.find((look) => look.lookNo === lookNo) ?? null;
  // Without a preview (no tech pack when the page was built), every line counts as new.
  const label = chosen ? actionLabel(chosen.merge?.added ?? chosen.lines.length, chosen.merge?.filled ?? 0) : null;

  async function add() {
    if (!chosen || saving) return;
    setSaving(true);
    setError(null);
    const result = await settle(addLookToTechPackAction(projectId, chosen.lookNo));
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const { added, filled, kept, left } = result.value;
    const parts = [
      added > 0 ? `${counted(added, "line", "lines")} added` : null,
      filled > 0 ? `${counted(filled, "line", "lines")} filled in` : null,
      kept > 0 ? `${counted(kept, "line", "lines")} kept as you wrote ${kept === 1 ? "it" : "them"}` : null,
      left > 0 ? `${left} left out: the tech pack holds 60 lines` : null,
    ].filter(Boolean);
    onAdded(added > 0 || filled > 0 ? `Tech pack: ${parts.join(", ")}` : "The tech pack already had these lines");
    onOpenChange(false);
  }

  if (!techPack) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange} title="Add to the tech pack">
        <p className="text-15 leading-normal text-ink-2">
          This project has no tech pack yet. Start it, then add a look&apos;s fabrics and trims to its bill of materials from here.
        </p>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <SheetClose asChild>
            <Button variant="outline" size="md">
              Close
            </Button>
          </SheetClose>
          <Button asChild variant="primary" size="md">
            <Link href={techPackHref}>Start the tech pack</Link>
          </Button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title="Add to the tech pack"
      description={`The tech pack is for ${techPack.lookName.trim() || "a look with no name yet"}. New lines go at the end. A line it already has keeps what you wrote; only its empty details or quantity are filled in.`}
    >
      {bomByLook.length === 0 ? (
        <p className="text-15 leading-normal text-ink-2">No look has a quantity of any fabric or trim yet. Add quantities first.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <Field label="Look" labelStyle="strong" className="sm:max-w-[280px]">
            <Select value={lookNo === null ? "" : String(lookNo)} onChange={(event) => setLookNo(Number(event.target.value))}>
              {bomByLook.map((look) => (
                <option key={look.lookNo} value={look.lookNo}>
                  {`Look ${look.lookNo}, ${counted(look.lines.length, "material", "materials")}`}
                </option>
              ))}
            </Select>
          </Field>
          {techPack.lookNo !== null && chosen && chosen.lookNo !== techPack.lookNo ? (
            <p className="text-14 leading-normal text-ink-2">
              {`The tech pack names look ${techPack.lookNo}. Look ${chosen.lookNo}'s materials would go on that tech pack.`}
            </p>
          ) : null}
          {chosen && !label ? (
            <p className="text-14 leading-normal text-ink-2">
              {chosen.merge && chosen.merge.left > 0
                ? "The tech pack holds 60 lines, so these do not fit. Remove lines there first."
                : `The tech pack already has every line look ${chosen.lookNo} uses. Change them in the tech pack.`}
            </p>
          ) : null}
          {chosen ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-line bg-card text-14 leading-[1.3]">
                <caption className="sr-only">{`Look ${chosen.lookNo}'s lines as the bill of materials will hold them`}</caption>
                <thead>
                  <tr>
                    <th scope="col" className="border-b border-ink px-2.5 py-2 text-left text-13 font-semibold">
                      Item
                    </th>
                    <th scope="col" className="border-b border-ink px-2.5 py-2 text-left text-13 font-semibold">
                      Details
                    </th>
                    <th scope="col" className="border-b border-ink px-2.5 py-2 text-right text-13 font-semibold whitespace-nowrap">
                      Qty per garment
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(chosen.merge?.lines ?? chosen.lines.map((line): BomMergeLine => ({ line, outcome: "add", filled: [] }))).map(
                    (entry, index) => {
                      const { line } = entry;
                      const muted = entry.outcome === "keep" || entry.outcome === "left";
                      return (
                        <tr key={`${line.item}-${index}`} className="border-b border-line-soft align-top last:border-b-0">
                          <td className="px-2.5 py-2">
                            <span className={cx("block", muted && "text-ink-2")}>{line.item}</span>
                            <span className="mt-0.5 block text-12 text-ink-2">{outcomeText(entry)}</span>
                          </td>
                          <td className="px-2.5 py-2 text-ink-2">
                            <span className={cx(entry.filled.includes("details") && "font-semibold text-ink")}>
                              {line.details.trim() || "No details yet"}
                            </span>
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono text-13 whitespace-nowrap">
                            <span className={cx(muted && "text-ink-2", entry.filled.includes("qty") && "font-medium")}>{line.qty || "None"}</span>
                          </td>
                        </tr>
                      );
                    },
                  )}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      )}
      {error ? (
        <p role="alert" className="flex items-start gap-2 text-14 font-semibold text-ink">
          <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : null}
      <div className="mt-1 flex flex-col-reverse gap-3 border-t border-line pt-4 sm:flex-row sm:justify-end">
        <SheetClose asChild>
          <Button variant="outline" size="md">
            {label ? "Cancel" : "Close"}
          </Button>
        </SheetClose>
        {chosen && label ? (
          <Button variant="primary" size="md" onClick={add} aria-disabled={saving}>
            {saving ? "Adding" : label}
          </Button>
        ) : null}
      </div>
    </Sheet>
  );
}
