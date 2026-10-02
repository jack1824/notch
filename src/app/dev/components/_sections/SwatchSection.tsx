import type { ReactNode } from "react";
import { ColorDot } from "@/components/ui/ColorDot";
import { NoteCard, SwatchCard } from "@/components/ui/SwatchCard";
import { sourceCaption } from "@/lib/captions";
import { cx } from "@/lib/cx";
import { COLORS, ID, items, projects } from "@/lib/mock";
import { CUTOUT_DRESS } from "./demo-pictures";
import { ColorFilterDemo, CuttingTableDemo, SwatchGridDemo } from "./SwatchDemos";
import { MOCK_SCALE, PaletteStripes, SketchFlat } from "./SwatchParts";

// SwatchCard, NoteCard and ColorDot in every placement, content and state.

const byId = (id: string) => {
  const item = items.find((candidate) => candidate.id === id);
  if (!item) throw new Error(`Missing mock item ${id}`);
  return item;
};

const monsoonSky = byId(ID.item.monsoonSky);
const sketchbook = byId(ID.item.sketchbookScan);
const koraSwatch = byId(ID.item.koraSwatch);
const ajrakh = byId(ID.item.ajrakh);
const bagruNote = byId(ID.item.bagruNote);
const monsoon = projects.find((project) => project.id === ID.project.monsoon) ?? projects[0];

// A generated test pattern (not student work, never a stock photo) to prove the <img> path.
const TEST_PATTERN = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="220" viewBox="0 0 36 44">` +
    `<defs><pattern id="p" width="9" height="11" patternUnits="userSpaceOnUse">` +
    `<rect width="9" height="11" fill="${COLORS.madderRed.hex}"/>` +
    `<circle cx="4.5" cy="5.5" r="2" fill="${COLORS.rawKhadi.hex}"/>` +
    `<circle cx="4.5" cy="5.5" r=".8" fill="${COLORS.indigo.hex}"/>` +
    `</pattern></defs><rect width="36" height="44" fill="url(#p)"/></svg>`,
)}`;

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-15 font-semibold">{title}</h3>
        {note && <p className="max-w-[620px] text-13 text-chalk">{note}</p>}
      </div>
      {children}
    </div>
  );
}

/** A labelled example. `width` sizes a grid-placement card, which fills its container. */
function Example({
  label,
  width,
  children,
}: {
  label: string;
  width?: string;
  children: ReactNode;
}) {
  return (
    <li className={cx("flex flex-col items-start gap-3", width)}>
      <span className="text-13 text-chalk">{label}</span>
      {children}
    </li>
  );
}

export function SwatchSection() {
  return (
    <section aria-labelledby="swatch-section-title" className="flex flex-col gap-10">
      <h2 id="swatch-section-title" className="font-serif text-34">
        Swatch cards and color dots
      </h2>

      <Group
        title="Grid"
        note="Masonry of Aditi's saved images. Select a card to see the ink outline and check; press Tab to see the indigo focus ring beside it."
      >
        <SwatchGridDemo />
      </Group>

      <Group
        title="Cutting table"
        note="Placed items at their saved positions and rotations. Swatch cards have a card shadow; the note has none. Cards and the note are selectable; the palette card is static."
      >
        <CuttingTableDemo />
      </Group>

      <Group title="Card contents and static states">
        <ul className="flex flex-wrap items-start gap-x-6 gap-y-8">
          <Example label="First palette color" width="w-[180px]">
            <SwatchCard
              caption={sourceCaption(monsoonSky)}
              color={monsoonSky.palette[0].hex}
              imageWidth={monsoonSky.width / MOCK_SCALE}
              imageHeight={monsoonSky.height / MOCK_SCALE}
            />
          </Example>
          <Example label="Image, a test pattern" width="w-[180px]">
            <SwatchCard
              caption={sourceCaption(ajrakh)}
              color={ajrakh.palette[0].hex}
              image={{ src: TEST_PATTERN, alt: "Test pattern of khadi dots on madder red" }}
              imageWidth={180}
              imageHeight={220}
            />
          </Example>
          <Example label="A cut-out on paper-2, never its own color" width="w-[180px]">
            <SwatchCard
              caption="Upload"
              color={COLORS.madderRed.hex}
              image={{ src: CUTOUT_DRESS, alt: "Test picture of a printed dress, cut out of its photo" }}
              imageWidth={180}
              imageHeight={225}
            />
          </Example>
          <Example label="Garment flat as children" width="w-[180px]">
            <SwatchCard
              caption={sourceCaption(sketchbook)}
              color={sketchbook.palette[0].hex}
              imageWidth={sketchbook.width / MOCK_SCALE}
              imageHeight={sketchbook.height / MOCK_SCALE}
            >
              <SketchFlat />
            </SwatchCard>
          </Example>
          <Example label="Palette as children" width="w-[180px]">
            <SwatchCard
              caption="Palette, auto-extracted"
              imageWidth={230}
              imageHeight={120}
            >
              <PaletteStripes colors={monsoon.palette} />
            </SwatchCard>
          </Example>
          <Example label="Selected, display only" width="w-[180px]">
            <SwatchCard
              caption={sourceCaption(koraSwatch)}
              color={koraSwatch.palette[0].hex}
              imageWidth={koraSwatch.width / MOCK_SCALE}
              imageHeight={koraSwatch.height / MOCK_SCALE}
              selected
            />
          </Example>
          <Example label="Note" width="w-[220px]">
            <NoteCard>{bagruNote.note}</NoteCard>
          </Example>
          <Example label="Note, selected" width="w-[220px]">
            <NoteCard selected>
              {bagruNote.note}
            </NoteCard>
          </Example>
        </ul>
      </Group>

      <Group
        title="Color filter"
        note="Hover or focus a dot to see its name; on a phone, tap it. Press one to toggle it."
      >
        <ColorFilterDemo />
      </Group>

      <Group title="Color dot states">
        <ul className="flex flex-wrap items-start gap-x-10 gap-y-6">
          <Example label="Circle">
            <ColorDot name={COLORS.laterite.name} hex={COLORS.laterite.hex} selected={false} />
          </Example>
          <Example label="Circle, selected">
            <ColorDot name={COLORS.madderRed.name} hex={COLORS.madderRed.hex} selected />
          </Example>
          <Example label="Light circle">
            <ColorDot name={COLORS.riceWhite.name} hex={COLORS.riceWhite.hex} selected={false} />
          </Example>
          <Example label="Light circle, selected">
            <ColorDot name={COLORS.riceWhite.name} hex={COLORS.riceWhite.hex} selected />
          </Example>
          <Example label="Square">
            <ColorDot shape="square" name={COLORS.moss.name} hex={COLORS.moss.hex} />
          </Example>
          <Example label="Square, selected">
            <ColorDot shape="square" name={COLORS.moss.name} hex={COLORS.moss.hex} selected />
          </Example>
          <Example label="Light square">
            <ColorDot shape="square" name={COLORS.riceWhite.name} hex={COLORS.riceWhite.hex} />
          </Example>
        </ul>
      </Group>

      <Group
        title="Palette strip"
        note="Square chips for a project's palette, as on Today. Each one is an action, so it has no pressed state."
      >
        <div className="flex flex-wrap items-center gap-2.5 bg-card p-4 border border-line">
          <span className="text-13 text-ink-2">Palette of {monsoon.title}</span>
          {/* The mockup's 10px gap (Studio.dc.html:51). On touch screens 16px, so the 44px hit
              areas of neighboring 28px squares do not overlap. */}
          <div className="flex gap-2.5 pointer-coarse:gap-4">
            {monsoon.palette.map((color) => (
              <ColorDot
                key={color.hex}
                shape="square"
                name={color.name}
                hex={color.hex}
                aria-label={`Filter by ${color.name}`}
              />
            ))}
          </div>
          <span className="text-13 text-chalk">Tap a color to filter everything</span>
        </div>
      </Group>
    </section>
  );
}
