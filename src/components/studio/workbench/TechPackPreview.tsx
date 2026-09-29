import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { GarmentFlat } from "@/components/ui/GarmentPlaceholder";
import { cx } from "@/lib/cx";
import type { WorkbenchProjectView } from "@/lib/data/studio";

// The Tech pack stage's content (Workbench.dc.html:57-61): the front flat on the dotted
// canvas with its look named in a mono spec label at the top left and "Open in tech pack
// builder" at the bottom right. Without a tech pack, the same canvas offers to start one.

export interface TechPackPreviewProps {
  techPack: WorkbenchProjectView["techPack"];
  href: string;
  /** The stage is done: without a tech pack there is nothing left to start. */
  stageDone: boolean;
}

// The dress flat as the Workbench mockup draws it: the waist seam and center front dashed
// (Workbench.dc.html:58). Other garments keep their own construction lines.
const DRESS_LINES = "M30 58 Q50 64 70 58 M50 12 L50 132";

const CANVAS =
  "relative flex min-h-80 flex-1 flex-col items-center justify-center border border-line bg-canvas pattern-dots";

export function TechPackPreview({ techPack, href, stageDone }: TechPackPreviewProps) {
  if (!techPack) {
    return (
      <div className={cx(CANVAS, "gap-3 px-6 py-10 text-center")}>
        <p className="text-15 text-ink-2">
          {stageDone ? "No tech pack was made for this project." : "No tech pack yet"}
        </p>
        {stageDone ? null : (
          <Button asChild variant="dark" size="sm">
            <Link href={href}>Start a tech pack</Link>
          </Button>
        )}
      </div>
    );
  }

  const look = techPack.lookName.split(",")[0].trim();
  const dress = techPack.garment === "dress";

  return (
    // The padding keeps the flat clear of the label above it and the button below it
    // whenever the canvas is not stretched taller (below xl, and on phones).
    <div className={cx(CANVAS, "py-14")}>
      <GarmentFlat
        garment={techPack.garment}
        tone="ink"
        strokeWidth={0.8}
        detail={!dress}
        className="h-[280px] w-[200px]"
      >
        {dress ? <path d={DRESS_LINES} strokeDasharray="2 2" /> : null}
      </GarmentFlat>
      <span className="absolute top-3.5 left-3.5 font-mono text-11 text-indigo">{look}, front flat</span>
      <div className="absolute right-3.5 bottom-3.5">
        <Button asChild variant="dark" size="sm">
          <Link href={href}>Open in tech pack builder</Link>
        </Button>
      </div>
    </div>
  );
}
