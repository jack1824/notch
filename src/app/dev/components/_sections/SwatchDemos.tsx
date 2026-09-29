"use client";

import { useId, useState } from "react";
import { ColorDot } from "@/components/ui/ColorDot";
import { NoteCard, SwatchCard } from "@/components/ui/SwatchCard";
import { sourceCaption } from "@/lib/captions";
import { aditi, COLORS, ID, items, projects } from "@/lib/mock";
import type { PaletteColor } from "@/lib/types";
import { cardContent, MOCK_SCALE, PaletteStripes } from "./SwatchParts";

// Interactive demos for SwatchSection: selection in the grid and on the cutting table, and
// the color filter row. Card contents with no client code live in ./SwatchParts.

const imageItems = items.filter((item) => item.owner_id === aditi.id && item.kind === "image");

// Top to bottom, then left to right, so Tab and screen readers follow the table's reading
// order rather than the order the items were saved in.
const placedItems = items
  .filter((item) => item.canvas_x !== null && item.canvas_y !== null)
  .sort((a, b) => (a.canvas_y ?? 0) - (b.canvas_y ?? 0) || (a.canvas_x ?? 0) - (b.canvas_x ?? 0));

const monsoon = projects.find((project) => project.id === ID.project.monsoon) ?? projects[0];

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
    // The 8px scroll padding keeps a focused card's ring and check badge in view when the
    // card scrolls itself into view (SwatchCard).
    <div className="overflow-x-auto scroll-p-2">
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
      {/* The mockup's 6px gap (Swatchbook.dc.html:40). On touch screens 18px, so the 44px hit
          areas of neighboring 26px dots do not overlap. */}
      <div role="group" aria-labelledby={labelId} className="flex gap-1.5 pointer-coarse:gap-[18px]">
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
      {/* Names the active colors as text, for touch screens and screen readers. */}
      <p aria-live="polite" className="text-13 text-chalk">
        {shown.length > 0 ? `Filtering by ${listFormat.format(shown)}` : "No color filter"}
      </p>
    </div>
  );
}
