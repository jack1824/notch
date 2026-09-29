"use client";

import { useRef, type KeyboardEvent, type PointerEvent, type Ref } from "react";
import { cx } from "@/lib/cx";
import type { FlatCallout } from "@/lib/types";
import { clampUnit } from "./model";

// One callout on a flat (TechPack.dc.html:53-55): a mono 12 indigo letter on a board chip,
// centered on its point, x and y as 0-1 of the flat's box. It is a button: focus it, then
// the arrow keys nudge it 1% (5% with Shift) and Delete or Backspace removes it; with a
// mouse or a finger it drags. Selected (the one the toolbar's "Remove" acts on) it turns
// indigo with on-indigo text.

export interface CalloutMarkerProps {
  callout: FlatCallout;
  selected: boolean;
  /** The id of the text that says how to move and remove a callout. */
  describedBy: string;
  onSelect: () => void;
  onMove: (x: number, y: number) => void;
  /** Keyboard removal (Delete or Backspace). */
  onRemove: () => void;
  onDeselect: () => void;
  ref?: Ref<HTMLButtonElement>;
}

const STEP = 0.01;
const BIG_STEP = 0.05;
/** Pointer travel, in px, before a press becomes a drag. */
const DRAG_THRESHOLD = 3;

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export function CalloutMarker({
  callout,
  selected,
  describedBy,
  onSelect,
  onMove,
  onRemove,
  onDeselect,
  ref,
}: CalloutMarkerProps) {
  const drag = useRef<{ id: number; startX: number; startY: number; moved: boolean } | null>(null);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const arrow = ARROWS[event.key];
    if (arrow) {
      event.preventDefault();
      const step = event.shiftKey ? BIG_STEP : STEP;
      onSelect();
      onMove(clampUnit(callout.x + arrow[0] * step), clampUnit(callout.y + arrow[1] * step));
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onRemove();
    } else if (event.key === "Escape" && selected) {
      event.preventDefault();
      onDeselect();
    }
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    onSelect();
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    if (!state.moved) {
      const distance = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
      if (distance < DRAG_THRESHOLD) return;
      state.moved = true;
    }
    const box = event.currentTarget.closest("[data-flat-box]")?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return;
    onMove(clampUnit((event.clientX - box.left) / box.width), clampUnit((event.clientY - box.top) / box.height));
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  return (
    // The wrapper places the point; the button inside keeps touch-target's own positioning.
    <span
      className="absolute -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${callout.x * 100}%`, top: `${callout.y * 100}%` }}
    >
      <button
        ref={ref}
        type="button"
        aria-label={`Callout ${callout.label} on the ${callout.flat} flat`}
        aria-describedby={describedBy}
        data-keep-selection=""
        onKeyDown={onKeyDown}
        onFocus={onSelect}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className={cx(
          "block cursor-grab touch-none px-1 font-mono text-12 transition-colors select-none touch-target active:cursor-grabbing",
          selected ? "bg-indigo text-on-indigo" : "bg-board text-indigo",
        )}
      >
        {callout.label}
      </button>
    </span>
  );
}
