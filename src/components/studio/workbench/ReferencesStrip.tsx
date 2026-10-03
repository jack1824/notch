"use client";

import Image from "next/image";
import { ExternalLink, Library, Plus, X } from "lucide-react";
import { useId } from "react";
import type { StageDropData } from "@/components/studio/StudioDnd";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import type { StudioPictureView } from "@/lib/data/studio";
import { pictureName } from "./picture-files";
import { needsEdge } from "./stage-state";
import { dropHint, useStageDrop } from "./useStageDrops";
import { WorkbenchMenu } from "./WorkbenchMenu";

// "References in this project" (Workbench.dc.html:70-78): a dashed strip with the Swatchbook
// items linked to the project as 56px tiles. Each tile opens a small menu: open it in the
// Swatchbook, add it to the stage on screen (pictures only, and not when it is there
// already), or take it out of the references (it stays in the Swatchbook). "Add from
// Swatchbook" at the end opens the picker sheet; where the Swatchbook docks as a tray (xl, a
// fine pointer) the end says "Drop from Swatchbook to add" beside "Open Swatchbook", and the
// strip takes the tray's tiles (useStageDrop). Items also join a project from the Swatchbook's
// "Add to project", or by dropping a card on the project in the sidebar. On phones the tiles
// scroll sideways under the label.

export interface ReferencesStripProps {
  references: StudioPictureView[];
  /** The stage on screen, for "Add to {stage}". */
  stage: { label: string; pictureIds: ReadonlySet<string> };
  onAddToStage: (item: StudioPictureView) => void;
  onRemove: (item: StudioPictureView) => void;
  onAddFromSwatchbook: () => void;
  /** The Swatchbook tray: open or not where it docks, null where the picker is a sheet. */
  trayOpen: boolean | null;
  onCloseTray: () => void;
  /** The strip as a drop target for the tray's tiles. */
  drop: StageDropData;
}

export function ReferencesStrip({
  references,
  stage,
  onAddToStage,
  onRemove,
  onAddFromSwatchbook,
  trayOpen,
  onCloseTray,
  drop,
}: ReferencesStripProps) {
  const labelId = useId();
  const { setNodeRef, outcome } = useStageDrop(drop);

  return (
    <div
      ref={setNodeRef}
      className={cx(
        // Its end drops under the tiles where the stage panel is narrow (the tray open at 1280).
        "flex flex-col gap-2.5 border p-3 transition-colors md:flex-row md:flex-wrap md:items-center",
        outcome ? "border-solid border-ink bg-card" : "border-dashed border-chalk-fixed",
      )}
    >
      <span id={labelId} className="shrink-0 text-13 text-ink-2 md:w-[150px]">
        References in this project
      </span>
      {references.length > 0 ? (
        <ul
          aria-labelledby={labelId}
          className="-mx-3 -my-1.5 flex min-w-0 gap-2.5 overflow-x-auto px-3 py-1.5 md:-mx-1.5 md:min-w-[200px] md:flex-1 md:basis-0 md:px-1.5"
        >
          {references.map((reference) => (
            <li key={reference.id} className="shrink-0">
              <WorkbenchMenu
                align="start"
                trigger={
                  // Named as the generator names it: the student's description, then its
                  // title, then where it came from. The tooltip keeps the short caption.
                  <button
                    type="button"
                    aria-label={`${pictureName(reference)}, options`}
                    title={reference.label}
                    className={cx(
                      "block size-14 cursor-pointer forced-color-adjust-none",
                      reference.src ? "relative overflow-hidden bg-paper-2" : needsEdge(reference.color) && "border border-line",
                    )}
                    style={reference.src ? undefined : { backgroundColor: reference.color }}
                  >
                    {reference.src ? (
                      // Under the title, so loaded with the page: on a stage with no pictures
                      // yet, one of these can be the largest thing on screen.
                      <Image src={reference.src} alt="" fill unoptimized sizes="56px" loading="eager" className="object-cover" />
                    ) : reference.kind !== "image" ? (
                      <span className="line-clamp-3 px-1 text-left text-11 leading-[1.2] text-ink">{reference.label}</span>
                    ) : null}
                  </button>
                }
                items={[
                  { label: "Open in Swatchbook", icon: ExternalLink, href: `/studio/swatchbook?item=${encodeURIComponent(reference.id)}` },
                  reference.kind === "image" &&
                    !stage.pictureIds.has(reference.id) && {
                      label: `Add to ${stage.label}`,
                      icon: Plus,
                      onSelect: () => onAddToStage(reference),
                    },
                  { label: "Remove from references", icon: X, onSelect: () => onRemove(reference), separated: true },
                ]}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-13 text-chalk md:min-w-[200px] md:flex-1">Nothing yet. References you collect for this project show here.</p>
      )}
      {trayOpen === null ? (
        <Button variant="quiet" size="sm" icon={Library} onClick={onAddFromSwatchbook} className="self-start md:ml-auto md:self-center">
          Add from Swatchbook
        </Button>
      ) : (
        <div className="flex shrink-0 items-center gap-3 md:ml-auto">
          <span className={cx("text-13 whitespace-nowrap", outcome ? "font-semibold text-ink" : "text-chalk")}>
            {outcome ? dropHint(outcome, "references") : "Drop from Swatchbook to add"}
          </span>
          <Button
            variant="quiet"
            size="sm"
            icon={trayOpen ? undefined : Library}
            aria-expanded={trayOpen}
            onClick={trayOpen ? onCloseTray : onAddFromSwatchbook}
          >
            {trayOpen ? "Close Swatchbook" : "Open Swatchbook"}
          </Button>
        </div>
      )}
    </div>
  );
}
