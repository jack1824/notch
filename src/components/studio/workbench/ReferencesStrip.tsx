import Image from "next/image";
import Link from "next/link";
import { useId } from "react";
import { GarmentPlaceholder } from "@/components/ui/GarmentPlaceholder";
import { cx } from "@/lib/cx";
import type { StudioPictureView } from "@/lib/data/studio";
import { pictureName } from "./picture-files";
import { needsEdge } from "./stage-state";

// "References in this project" (Workbench.dc.html:70-78): a dashed strip with the Swatchbook
// items linked to the project as 56px tiles, each opening that item in the Swatchbook. A
// stored picture shows its image; the seed's items keep their color tile or flat.
// Items join a project by dropping them on it in the sidebar, or with "Add to project" in the
// Swatchbook. On phones the tiles scroll sideways under the label.

export interface ReferencesStripProps {
  references: StudioPictureView[];
}

export function ReferencesStrip({ references }: ReferencesStripProps) {
  const labelId = useId();

  return (
    <div className="flex flex-col gap-2.5 border border-dashed border-chalk-fixed p-3 md:flex-row md:items-center">
      <span id={labelId} className="shrink-0 text-13 text-ink-2 md:w-[150px]">
        References in this project
      </span>
      {references.length > 0 ? (
        <ul
          aria-labelledby={labelId}
          className="-mx-3 -my-1.5 flex min-w-0 gap-2.5 overflow-x-auto px-3 py-1.5 md:-mx-1.5 md:px-1.5"
        >
          {references.map((reference) => (
            <li key={reference.id} className="shrink-0">
              {/* Named as the generator names it: the student's description, then its title,
                  then where it came from. The tooltip keeps the short caption. */}
              <Link
                href={`/studio/swatchbook?item=${reference.id}`}
                aria-label={pictureName(reference)}
                title={reference.label}
                className={cx(
                  "block size-14 forced-color-adjust-none",
                  reference.src
                    ? "relative overflow-hidden bg-paper-2"
                    : needsEdge(reference.color) && "border border-line",
                )}
                style={reference.src || reference.garment ? undefined : { backgroundColor: reference.color }}
              >
                {reference.src ? (
                  <Image src={reference.src} alt="" fill unoptimized sizes="56px" className="object-cover" />
                ) : reference.garment ? (
                  <GarmentPlaceholder
                    garment={reference.garment}
                    color={reference.color}
                    detail={false}
                    strokeWidth={3}
                    className="size-full"
                  />
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {/* When the row is tight the hint wraps first, so the tiles keep their room. */}
      <span className="text-13 text-chalk md:ml-auto md:shrink-20 md:pl-2 md:text-right">Drop from Swatchbook to add</span>
    </div>
  );
}
