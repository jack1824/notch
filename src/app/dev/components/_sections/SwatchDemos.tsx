"use client";

import { useId, useState } from "react";
import { ColorDot } from "@/components/ui/ColorDot";
import { NoteCard, SwatchCard } from "@/components/ui/SwatchCard";
import { sourceCaption } from "@/lib/captions";
import { COLORS, ID, items, projects } from "@/lib/mock";
import type { Item, PaletteColor } from "@/lib/types";

// Interactive demos for SwatchSection: selection in the grid and on the cutting table, and
// the color filter row. Mock items are stored at 6x the mockup card size (src/lib/mock/items.ts).

const MOCK_SCALE = 6;

const imageItems = items.filter((item) => item.kind === "image");
const placedItems = items.filter((item) => item.canvas_x !== null && item.canvas_y !== null);
const monsoon = projects.find((project) => project.id === ID.project.monsoon) ?? projects[0];

/** The A-line flat drawn on the sketchbook scan card (Swatchbook.dc.html:63). */
export function ALineFlat() {
  return (
    <svg
      viewBox="0 0 100 140"
      width="80"
      height="112"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      aria-hidden="true"
      // Raw khadi is a light tile, so the stroke is dark (strokeOn). night never flips.
      className="h-auto w-[47%] text-night"
    >
      <path d="M38 8 Q50 16 62 8 L74 14 L84 40 L74 44 L68 32 L70 58 L88 132 L12 132 L30 58 L32 32 L26 44 L16 40 L26 14 Z" />
    </svg>
  );
}

/** Four palette stripes, for the "Palette, auto-extracted" card (Swatchbook.dc.html:67). */
export function PaletteStripes({ colors }: { colors: PaletteColor[] }) {
  return (
    <span className="flex size-full">
      {colors.map((color) => (
        <span key={color.hex} className="flex-1" style={{ backgroundColor: color.hex }} />
      ))}
    </span>
  );
}

function cardContent(item: Item) {
  return item.id === ID.item.sketchbookScan ? <ALineFlat /> : null;
}

/** Clicking the selected card again clears the selection. */
function useSingleSelection(initial: string | null) {
  const [selectedId, setSelectedId] = useState<string | null>(initial);
  const toggle = (id: string) => setSelectedId((current) => (current === id ? null : id));
  return [selectedId, toggle] as const;
}

export function SwatchGridDemo() {
  const [selectedId, toggle] = useSingleSelection(ID.item.lateriteWall);

  return (
    <div className="columns-2 gap-4 sm:columns-3 lg:columns-4 xl:columns-6">
      {imageItems.map((item) => (
        <SwatchCard
          key={item.id}
          className="mb-4 break-inside-avoid"
          caption={sourceCaption(item)}
          color={item.palette[0]?.hex}
          imageWidth={item.width / MOCK_SCALE}
          imageHeight={item.height / MOCK_SCALE}
          title={item.title ?? undefined}
          selected={selectedId === item.id}
          onSelect={() => toggle(item.id)}
        >
          {cardContent(item)}
        </SwatchCard>
      ))}
    </div>
  );
}

export function CuttingTableDemo() {
  const [selectedId, toggle] = useSingleSelection(ID.item.lateriteWall);

  return (
    // The table keeps its mockup coordinates; on a phone it scrolls sideways inside the demo.
    <div className="overflow-x-auto">
      <div className="relative h-[720px] w-full min-w-[720px] overflow-hidden bg-canvas pattern-dots">
        {placedItems.map((item) =>
          item.kind === "note" ? (
            <NoteCard
              key={item.id}
              placement="table"
              x={item.canvas_x ?? 0}
              y={item.canvas_y ?? 0}
              rotation={item.canvas_rotation ?? 0}
              selected={selectedId === item.id}
              onSelect={() => toggle(item.id)}
            >
              {item.note}
            </NoteCard>
          ) : (
            <SwatchCard
              key={item.id}
              placement="table"
              x={item.canvas_x ?? 0}
              y={item.canvas_y ?? 0}
              rotation={item.canvas_rotation ?? 0}
              caption={sourceCaption(item)}
              color={item.palette[0]?.hex}
              imageWidth={item.width / MOCK_SCALE}
              imageHeight={item.height / MOCK_SCALE}
              title={item.title ?? undefined}
              selected={selectedId === item.id}
              onSelect={() => toggle(item.id)}
            >
              {cardContent(item)}
            </SwatchCard>
          ),
        )}
        {/* Not an item: a view of the project palette, so a static card (Swatchbook.dc.html:67). */}
        <SwatchCard
          placement="table"
          x={300}
          y={530}
          caption="Palette, auto-extracted"
          imageWidth={230}
          imageHeight={120}
        >
          <PaletteStripes colors={monsoon.palette} />
        </SwatchCard>
      </div>
    </div>
  );
}

// The Swatchbook filter row (Swatchbook.dc.html:39-47), with the mock palette names.
const FILTER_COLORS: PaletteColor[] = [
  COLORS.madderRed,
  COLORS.laterite,
  COLORS.monsoonGrey,
  COLORS.indigo,
  COLORS.moss,
  COLORS.turmeric,
  COLORS.rawKhadi,
];

const listFormat = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

export function ColorFilterDemo() {
  const labelId = useId();
  const [active, setActive] = useState<string[]>([COLORS.madderRed.name]);

  const toggle = (name: string) =>
    setActive((current) =>
      current.includes(name) ? current.filter((n) => n !== name) : [...current, name],
    );

  const shown = FILTER_COLORS.filter((color) => active.includes(color.name)).map((c) => c.name);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <span id={labelId} className="text-13 text-ink-2">
        Color
      </span>
      {/* The mockup's 6px gap on wider screens; 10px on phones so neighboring 44px hit areas
          do not reach into the next dot. */}
      <div role="group" aria-labelledby={labelId} className="flex gap-2.5 sm:gap-1.5">
        {FILTER_COLORS.map((color) => (
          <ColorDot
            key={color.name}
            name={color.name}
            hex={color.hex}
            selected={active.includes(color.name)}
            onClick={() => toggle(color.name)}
          />
        ))}
      </div>
      <p aria-live="polite" className="text-13 text-chalk">
        {shown.length > 0 ? `Filtering by ${listFormat.format(shown)}` : "No color filter"}
      </p>
    </div>
  );
}
