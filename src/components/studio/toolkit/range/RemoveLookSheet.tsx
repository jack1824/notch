"use client";

import { Button } from "@/components/ui/Button";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import { counted } from "@/lib/range/format";

// Asks before a look goes, saying what goes with it (docs/DATA_MODEL.md, fittings: "a removed
// look's fittings are deleted only when the student says so"): its pieces, the fittings logged
// for it in the Fit Log, and its quantities in Fabric and trims. The looks after it move up
// one, and their fittings and quantities move with them. An empty look that nothing else
// names goes without asking.

export interface RemoveLookSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lookNo: number;
  lookCount: number;
  /** The look's pieces by name ("Boxy shirt"); unnamed ones count as "an unnamed piece". */
  pieces: string[];
  fittings: number;
  materials: number;
  onConfirm: () => void;
}

/** "Boxy shirt, carpenter pant and chore coat" */
function pieceList(pieces: string[]): string {
  const names = pieces.map((piece, index) => (index === 0 ? piece : piece.charAt(0).toLowerCase() + piece.slice(1)));
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function RemoveLookSheet({ open, onOpenChange, lookNo, lookCount, pieces, fittings, materials, onConfirm }: RemoveLookSheetProps) {
  const lines: string[] = [];
  if (pieces.length > 0) lines.push(`Its ${counted(pieces.length, "piece goes", "pieces go")} with it: ${pieceList(pieces)}.`);
  if (fittings > 0) {
    lines.push(`${fittings === 1 ? "The fitting" : `The ${fittings} fittings`} logged for it in the Fit Log ${fittings === 1 ? "is" : "are"} deleted.`);
  }
  if (materials > 0) lines.push(`Its quantities come out of ${counted(materials, "material", "materials")} in Fabric and trims.`);
  if (lookNo < lookCount) {
    lines.push(
      lookNo + 1 === lookCount
        ? `Look ${lookCount} becomes look ${lookNo}, and its fittings and quantities move with it.`
        : `Looks ${lookNo + 1} to ${lookCount} move up one, and their fittings and quantities move with them.`,
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={`Remove look ${lookNo}?`}>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-15 leading-normal text-ink-2 marker:text-chalk">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <SheetClose asChild>
          <Button variant="outline" size="md">
            Keep the look
          </Button>
        </SheetClose>
        <Button
          variant="dark"
          size="md"
          onClick={() => {
            onConfirm();
            onOpenChange(false);
          }}
        >
          {fittings > 0 ? `Remove look ${lookNo} and its fittings` : `Remove look ${lookNo}`}
        </Button>
      </div>
    </Sheet>
  );
}
