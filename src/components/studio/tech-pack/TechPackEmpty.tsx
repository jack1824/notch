import { Button } from "@/components/ui/Button";
import { GarmentFlat, type Garment } from "@/components/ui/GarmentPlaceholder";
import { Panel } from "@/components/ui/Panel";
import { cx } from "@/lib/cx";
import { STARTER_POINTS } from "./model";

// A project with no tech pack yet (Kolam, Indigo workwear): a calm panel that says what a
// pack holds and starts a blank one, drawn beside the project's garment flat on the dotted
// board it will be built on.

export interface TechPackEmptyProps {
  projectTitle: string;
  garment: Garment;
  onStart: () => void;
  className?: string;
}

const GARMENT_NAME: Record<Garment, string> = {
  dress: "dress",
  jacket: "jacket",
  kurta: "kurta",
  trouser: "trouser",
};

export function TechPackEmpty({ projectTitle, garment, onStart, className }: TechPackEmptyProps) {
  // "Chest" reads "chest" mid-sentence; an abbreviation ("CB length") keeps its capitals.
  const points = STARTER_POINTS[garment].map((point) =>
    /^[A-Z]{2}/.test(point) ? point : point.charAt(0).toLowerCase() + point.slice(1),
  );
  const pointList = `${points.slice(0, -1).join(", ")} and ${points[points.length - 1]}`;

  return (
    <Panel as="div" padding={22} gap={16} className={cx("max-w-180 md:flex-row md:gap-6", className)}>
      <div className="flex flex-1 flex-col gap-3">
        <p className="text-15 text-ink-2">No tech pack for {projectTitle} yet.</p>
        <p className="text-15 text-ink-2">
          A tech pack is what a factory makes the look from: front and back flats with callouts, a
          measurement chart across sizes and the bill of materials. Yours starts with the {GARMENT_NAME[garment]}{" "}
          flats and points of measure for {pointList}.
        </p>
        <Button variant="primary" size="md" onClick={onStart} className="mt-2 self-start">
          Start a tech pack
        </Button>
      </div>
      <div
        aria-hidden="true"
        className="flex h-49 shrink-0 items-center justify-center border border-line bg-board pattern-dots max-md:hidden md:w-45"
      >
        <GarmentFlat garment={garment} tone="ink" strokeWidth={0.9} className="h-42 w-30" />
      </div>
    </Panel>
  );
}
