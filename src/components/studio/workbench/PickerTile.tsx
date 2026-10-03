"use client";

import Image from "next/image";
import { useDraggable } from "@dnd-kit/core";
import { Check } from "lucide-react";
import { itemDragData } from "@/components/studio/StudioDnd";
import { cx } from "@/lib/cx";
import type { PickerItemView } from "@/lib/data/studio";
import type { UUID } from "@/lib/types";
import { needsEdge } from "./stage-state";

// A Swatchbook item in the Workbench's picker (docs/plans/round3/m6.md, B2.5): a square toggle
// with a check badge when chosen, its caption, and "In this stage" when it is in the stage on
// screen. In the docked tray it can also be dragged onto the stage, the references strip or a
// project in the sidebar (StudioDnd); a 6px move starts the drag, so a click still toggles.

/** The drag ids of the tray's tiles, so drop targets answer to these cards only. */
export const PICKER_DRAG_PREFIX = "picker-";

export interface PickerTileProps {
  item: PickerItemView;
  pressed: boolean;
  /** In the stage on screen: it says so, and cannot be chosen for the stage. */
  here: boolean;
  /** The id of the "In this stage" line. */
  hereId: string;
  onToggle: () => void;
  /** The project, when the tile can be dragged (the tray); null in the sheet. */
  dragProject: { id: UUID; inProject: boolean } | null;
  /** The tile's width, for the picture's sizes hint. */
  size: number;
}

export function PickerTile({ item, pressed, here, hereId, onToggle, dragProject, size }: PickerTileProps) {
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `${PICKER_DRAG_PREFIX}${item.id}`,
    data: itemDragData(item.id, item.label, dragProject?.inProject ? [dragProject.id] : [], item.kind),
    disabled: dragProject === null,
  });

  return (
    <li className="flex min-w-0 flex-col gap-1">
      {/* Pointer listeners only: on a keyboard the tile is a toggle and the footer adds it. The
          caption is inside the toggle, so a click on it chooses the card too. */}
      <button
        ref={setNodeRef}
        type="button"
        aria-pressed={pressed}
        aria-label={item.label}
        aria-describedby={here ? hereId : undefined}
        onClick={onToggle}
        {...(dragProject ? listeners : undefined)}
        className={cx(
          "flex w-full min-w-0 cursor-pointer flex-col gap-1 text-left",
          dragProject && "touch-none active:cursor-grabbing",
          isDragging && "opacity-40",
        )}
      >
        <span
          className={cx(
            "relative block aspect-square w-full overflow-hidden forced-color-adjust-none",
            pressed ? "outline-2 outline-offset-2 outline-ink" : "",
            !item.src && item.kind === "image" && needsEdge(item.color) && "border border-line",
          )}
        >
          <PickerFace item={item} size={size} />
          {pressed ? (
            <span aria-hidden="true" className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-ink text-on-ink">
              <Check size={14} strokeWidth={2} />
            </span>
          ) : null}
        </span>
        <span className="line-clamp-1 w-full text-12 text-ink-2">{item.label}</span>
      </button>
      {here ? (
        <span id={hereId} className="text-12 text-chalk">
          In this stage
        </span>
      ) : null}
    </li>
  );
}

/** A tile's face: the picture, a note's opening words, or a link's name. */
export function PickerFace({ item, size }: { item: PickerItemView; size: number }) {
  if (item.src) {
    return (
      <span className="absolute inset-0 bg-paper-2">
        <Image src={item.src} alt="" fill unoptimized sizes={`${size}px`} className="object-cover" />
      </span>
    );
  }
  if (item.kind === "note") {
    return <span className="absolute inset-0 line-clamp-5 bg-note p-2 text-12 leading-[1.35] text-ink">{item.note ?? item.label}</span>;
  }
  if (item.kind === "link") {
    return (
      <span className="absolute inset-0 flex items-end border border-line bg-card p-2 text-12 leading-[1.3] text-ink">
        <span className="line-clamp-3">{item.label}</span>
      </span>
    );
  }
  return <span aria-hidden="true" className="absolute inset-0" style={{ backgroundColor: item.color }} />;
}
