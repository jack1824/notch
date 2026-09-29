import type { ReactNode } from "react";
import {
  GarmentFlat,
  GarmentPlaceholder,
  type Garment,
} from "@/components/ui/GarmentPlaceholder";
import { strokeOn } from "@/lib/color";
import { COLORS } from "@/lib/mock";
import type { PaletteColor } from "@/lib/types";

// GarmentPlaceholder and GarmentFlat on /dev/components: the homepage colors (Main.dc.html
// :126-151) plus Raw khadi for the dark stroke, at three tile sizes, the ink flat at tech
// pack size (TechPack.dc.html:46), the overrides, and dark mode.

const NAMES: Record<Garment, string> = {
  dress: "Dress",
  jacket: "Jacket",
  kurta: "Kurta",
  trouser: "Trouser",
};

const GARMENTS: Garment[] = ["dress", "jacket", "kurta", "trouser"];

const TILES: { garment: Garment; color: PaletteColor }[] = [
  { garment: "dress", color: COLORS.madderRed },
  { garment: "jacket", color: COLORS.indigo },
  { garment: "kurta", color: COLORS.turmeric },
  { garment: "trouser", color: COLORS.moss },
  { garment: "dress", color: COLORS.rawKhadi },
];

function caption({ garment, color }: { garment: Garment; color: PaletteColor }) {
  return `${NAMES[garment]} on ${color.name}, ${strokeOn(color.hex)} stroke`;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-15 font-semibold">{title}</h3>
      {children}
    </div>
  );
}

function Caption({ children }: { children: ReactNode }) {
  return <figcaption className="text-13 text-chalk">{children}</figcaption>;
}

/** Tech pack measure lines from TechPack.dc.html:46, in the flat's 100 x 140 coordinates. */
function MeasureLines() {
  return (
    <g className="stroke-indigo" strokeWidth={0.7}>
      <path d="M31 40 L69 40" />
      <path d="M30 60 L70 60" />
      <path d="M92 12 L92 132" />
    </g>
  );
}

export function GarmentSection() {
  return (
    <section aria-labelledby="garments-title" className="flex flex-col gap-12">
      <div className="flex flex-col gap-3">
        <h2 id="garments-title" className="font-serif text-34">
          Garment placeholders
        </h2>
        <p className="max-w-[620px] text-15 text-ink-2">
          Tiles in a student color with a hand-drawn flat stand in for photos until real
          images exist. The stroke turns light or dark on its own, so the flat reads on any
          color.
        </p>
      </div>

      <Group title="Tall tiles">
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
          {TILES.map((tile) => (
            <figure key={`${tile.garment}-${tile.color.name}`} className="flex flex-col gap-2">
              <GarmentPlaceholder
                garment={tile.garment}
                color={tile.color.hex}
                className="h-[360px]"
              />
              <Caption>{caption(tile)}</Caption>
            </figure>
          ))}
        </div>
      </Group>

      <Group title="Square tiles">
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
          {TILES.map((tile) => (
            <figure key={`${tile.garment}-${tile.color.name}`} className="flex flex-col gap-2">
              <GarmentPlaceholder
                garment={tile.garment}
                color={tile.color.hex}
                className="aspect-square w-full"
                strokeWidth={1.2}
              />
              <Caption>{caption(tile)}</Caption>
            </figure>
          ))}
        </div>
      </Group>

      <Group title="Small tiles, 56px">
        <div className="flex flex-wrap gap-x-8 gap-y-4">
          {TILES.map((tile) => (
            <figure key={`${tile.garment}-${tile.color.name}`} className="flex items-center gap-3">
              <GarmentPlaceholder
                garment={tile.garment}
                color={tile.color.hex}
                className="size-14 shrink-0"
                strokeWidth={3}
              />
              <Caption>{caption(tile)}</Caption>
            </figure>
          ))}
        </div>
      </Group>

      <Group title="Tech pack flats in ink">
        <div className="flex flex-wrap justify-around gap-x-6 gap-y-8 border border-line bg-canvas px-4 py-8 pattern-dots">
          {GARMENTS.map((garment) => (
            <figure key={garment} className="flex flex-col items-center gap-2">
              <GarmentFlat garment={garment} strokeWidth={0.8} className="h-[266px] w-[190px]" />
              <Caption>{NAMES[garment]}</Caption>
            </figure>
          ))}
          <figure className="flex flex-col items-center gap-2">
            <GarmentFlat garment="dress" strokeWidth={0.8} className="h-[266px] w-[190px]">
              <MeasureLines />
            </GarmentFlat>
            <Caption>Dress with measure lines</Caption>
          </figure>
        </div>
      </Group>

      <Group title="Overrides">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-6">
          <figure className="flex w-[170px] flex-col gap-2">
            <GarmentPlaceholder
              garment="dress"
              color={COLORS.rawKhadi.hex}
              tone="ink"
              seams="solid"
              strokeWidth={1.2}
              className="h-[200px]"
            />
            <Caption>Ink tone on Raw khadi, as on the cutting table</Caption>
          </figure>
          <figure className="flex w-[170px] flex-col gap-2">
            <GarmentPlaceholder
              garment="dress"
              color={COLORS.madderRed.hex}
              seams="dashed"
              className="h-[200px]"
            />
            <Caption>Dashed waist seam on a tile</Caption>
          </figure>
          <figure className="flex w-[170px] flex-col gap-2">
            <GarmentPlaceholder
              garment="trouser"
              color={COLORS.moss.hex}
              label="Moss, a tailoring study"
              className="h-[200px]"
            >
              <span className="absolute bottom-3 left-3 bg-paper px-2 text-12 text-ink">
                Look 3
              </span>
            </GarmentPlaceholder>
            <Caption>Named for screen readers, with an overlay</Caption>
          </figure>
        </div>
      </Group>

      <Group title="In dark mode">
        <div
          data-theme="dark"
          className="flex flex-wrap items-start gap-x-8 gap-y-6 bg-paper p-6"
        >
          <figure className="flex w-[170px] flex-col gap-2">
            <GarmentPlaceholder
              garment="kurta"
              color={COLORS.turmeric.hex}
              className="h-[200px]"
            />
            <Caption>Dark stroke stays dark on Turmeric</Caption>
          </figure>
          <figure className="flex w-[170px] flex-col gap-2">
            <GarmentPlaceholder
              garment="jacket"
              color={COLORS.indigo.hex}
              className="h-[200px]"
            />
            <Caption>Light stroke on Indigo</Caption>
          </figure>
          <figure className="flex w-[170px] flex-col gap-2">
            <div className="flex h-[200px] items-center justify-center border border-line bg-canvas pattern-dots">
              <GarmentFlat garment="dress" className="h-[168px] w-[120px]" />
            </div>
            <Caption>Ink flat follows the theme</Caption>
          </figure>
        </div>
      </Group>
    </section>
  );
}
