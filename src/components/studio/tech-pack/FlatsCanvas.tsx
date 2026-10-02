"use client";

import { useEffect, useId, useRef, useState, type FocusEvent, type MouseEvent } from "react";
import { Button } from "@/components/ui/Button";
import { GarmentFlat, type Garment } from "@/components/ui/GarmentPlaceholder";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { FlatCallout } from "@/lib/types";
import { CalloutMarker } from "./CalloutMarker";
import { FLAT_DRAWINGS } from "./flats";
import { clampUnit, MAX_ROWS, nextFreeLetter } from "./model";

// The flats canvas (TechPack.dc.html:44-60): the front and back flats side by side on the
// dotted board, the front with its indigo measure lines, and the pack's callouts on them.
//
// "Add a callout" starts placing the next free letter: click a spot on either flat, or press
// Enter (focus is still on the button) to put it in the middle of the front flat; Escape
// cancels. A callout is a button: the arrow keys nudge it, Delete removes it, and a pointer
// drags it. Tapping one selects it, which adds "Remove callout D" to the toolbar for touch
// screens, where there is no Delete key.

export type Side = FlatCallout["flat"];

export interface FlatsCanvasProps {
  garment: Garment;
  callouts: FlatCallout[];
  onCalloutsChange: (recipe: (callouts: FlatCallout[]) => FlatCallout[]) => void;
  className?: string;
}

const SIDES: readonly Side[] = ["front", "back"];

/** A callout's identity: labels are unique across both flats. */
function keyOf(callout: FlatCallout): string {
  return `${callout.flat}-${callout.label}`;
}

export function FlatsCanvas({ garment, callouts, onCalloutsChange, className }: FlatsCanvasProps) {
  const { toast } = useToast();
  const helpId = useId();
  const [placing, setPlacing] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const canvasRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const markers = useRef(new Map<string, HTMLButtonElement>());
  // Focus to move once the edit has rendered (a placed callout, a removed one).
  const afterRender = useRef<(() => void) | null>(null);

  const drawing = FLAT_DRAWINGS[garment];
  const nextLabel = nextFreeLetter(callouts.map((callout) => callout.label));
  const selectedCallout = callouts.find((callout) => keyOf(callout) === selected) ?? null;

  useEffect(() => {
    afterRender.current?.();
    afterRender.current = null;
  });

  // Escape cancels placing wherever focus is.
  useEffect(() => {
    if (!placing) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setPlacing(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [placing]);

  // A press anywhere but a callout or its Remove button clears the selection.
  useEffect(() => {
    if (!selected) return;
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Element && event.target.closest("[data-keep-selection]")) return;
      setSelected(null);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [selected]);

  function place(side: Side, x: number, y: number) {
    const callout: FlatCallout = { flat: side, x: clampUnit(x), y: clampUnit(y), label: nextLabel };
    const key = keyOf(callout);
    onCalloutsChange((list) => [...list, callout]);
    setPlacing(false);
    setSelected(key);
    setAnnouncement(`Callout ${callout.label} placed on the ${side} flat.`);
    afterRender.current = () => markers.current.get(key)?.focus();
  }

  function placeAt(side: Side, event: MouseEvent<HTMLButtonElement>) {
    // A keyboard press on the flat (detail 0) has no point: use the middle.
    if (event.detail === 0) return place(side, 0.5, 0.5);
    const box = event.currentTarget.getBoundingClientRect();
    place(side, (event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
  }

  function move(key: string, x: number, y: number) {
    onCalloutsChange((list) => list.map((callout) => (keyOf(callout) === key ? { ...callout, x, y } : callout)));
  }

  function remove(key: string, focusNext: boolean) {
    const index = callouts.findIndex((callout) => keyOf(callout) === key);
    if (index < 0) return;
    const removed = callouts[index];
    const rest = callouts.filter((_, i) => i !== index);
    onCalloutsChange((list) => list.filter((callout) => keyOf(callout) !== key));
    setSelected(null);
    setAnnouncement(`Callout ${removed.label} removed.`);
    const neighbor = focusNext ? rest[Math.min(index, rest.length - 1)] : undefined;
    afterRender.current = () => (neighbor ? markers.current.get(keyOf(neighbor)) : addRef.current)?.focus();
  }

  function onCanvasBlur(event: FocusEvent<HTMLDivElement>) {
    // Focus left the canvas: nothing is selected any more.
    if (!canvasRef.current?.contains(event.relatedTarget as Node | null)) setSelected(null);
  }

  function replaceFlat() {
    toast({
      title: "Uploading your own flats is coming soon",
      description: "It will put your scanned or Illustrator flat in place of this drawing.",
    });
  }

  return (
    <div
      ref={canvasRef}
      onBlur={onCanvasBlur}
      className={cx("relative flex flex-col border border-line bg-board pattern-dots", className)}
    >
      <p aria-live="polite" className="pointer-events-none absolute top-3 right-4 left-4 text-13 text-ink-2">
        {placing ? (
          <span className="bg-board box-decoration-clone px-1">
            Click a spot on a flat to place {nextLabel}. Enter puts it in the middle of the front flat,
            Escape cancels.
          </span>
        ) : null}
      </p>

      <div className="flex flex-1 items-center justify-around px-2 pt-16 pb-6 sm:px-4 lg:px-0 lg:py-20">
        {SIDES.map((side) => (
          <figure key={side} className="flex flex-col items-center gap-2">
            <div data-flat-box="" className="relative h-[196px] w-[140px] sm:h-[266px] sm:w-[190px]">
              {side === "front" ? (
                <GarmentFlat garment={garment} tone="ink" strokeWidth={0.8} className="size-full">
                  {drawing.measureLines.map((line) => (
                    <path key={line.d} d={line.d} className="stroke-indigo" strokeWidth={0.7} />
                  ))}
                </GarmentFlat>
              ) : (
                <svg
                  viewBox="0 0 100 140"
                  aria-hidden="true"
                  fill="none"
                  strokeWidth={0.8}
                  className="size-full stroke-ink"
                >
                  <path d={drawing.backOutline} />
                  {drawing.backLines.map((line) => (
                    <path key={line} d={line} />
                  ))}
                  {drawing.backSeams.map((line) => (
                    <path key={line} d={line} strokeDasharray="2 1.5" />
                  ))}
                </svg>
              )}
              {callouts
                .filter((callout) => callout.flat === side)
                .map((callout) => {
                  const key = keyOf(callout);
                  return (
                    <CalloutMarker
                      key={key}
                      ref={(element) => {
                        if (element) markers.current.set(key, element);
                        else markers.current.delete(key);
                      }}
                      callout={callout}
                      selected={selected === key}
                      describedBy={helpId}
                      onSelect={() => setSelected(key)}
                      onDeselect={() => setSelected(null)}
                      onMove={(x, y) => move(key, x, y)}
                      onRemove={() => remove(key, true)}
                    />
                  );
                })}
              {placing ? (
                <button
                  type="button"
                  aria-label={`Place callout ${nextLabel} on the ${side} flat`}
                  onClick={(event) => placeAt(side, event)}
                  className="absolute inset-0 cursor-crosshair focus-visible:-outline-offset-2"
                />
              ) : null}
            </div>
            <figcaption className="text-center text-13 text-ink-2">
              {side === "front" ? "Front" : drawing.backCaption}
            </figcaption>
          </figure>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 px-4 pb-4 lg:absolute lg:bottom-4 lg:left-4 lg:p-0">
        {callouts.length < MAX_ROWS.callouts ? (
          <Button
            ref={addRef}
            variant="outline"
            size="sm"
            aria-pressed={placing}
            onClick={() => setPlacing((on) => !on)}
            onKeyDown={(event) => {
              if (placing && event.key === "Enter") {
                event.preventDefault();
                place("front", 0.5, 0.5);
              }
            }}
            className="bg-card aria-pressed:bg-ink aria-pressed:text-on-ink aria-pressed:hover:bg-ink-2"
          >
            Add a callout
          </Button>
        ) : (
          <p className="self-center text-13 text-ink-2">A tech pack holds up to {MAX_ROWS.callouts} callouts.</p>
        )}
        <Button variant="quiet" size="sm" onClick={replaceFlat}>
          Replace flat
        </Button>
        {selectedCallout ? (
          <Button
            variant="quiet"
            size="sm"
            data-keep-selection=""
            onClick={() => remove(keyOf(selectedCallout), false)}
          >
            Remove callout {selectedCallout.label}
          </Button>
        ) : null}
      </div>

      <p id={helpId} className="sr-only">
        Arrow keys move it, Shift with an arrow moves it further, Delete removes it.
      </p>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
