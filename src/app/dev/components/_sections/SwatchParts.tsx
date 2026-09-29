import { GarmentFlat } from "@/components/ui/GarmentPlaceholder";
import { ID } from "@/lib/mock";
import type { Item, PaletteColor } from "@/lib/types";

// Swatch card contents shared by SwatchSection and the interactive SwatchDemos. No client
// code here, so the static examples render on the server.

/** Mock items are stored at 6x the mockup card size (src/lib/mock/items.ts). */
export const MOCK_SCALE = 6;

/**
 * The dress sketched on the sketchbook scan card (Swatchbook.dc.html:63): outline only, 1.2
 * stroke, 80px wide on a 170px card. Raw khadi is a light tile, so the stroke is dark
 * (strokeOn), in night, which never flips.
 */
export function SketchFlat() {
  return (
    <GarmentFlat
      garment="dress"
      tone="dark"
      detail={false}
      strokeWidth={1.2}
      width={80}
      height={112}
      className="h-auto w-[47%]"
    />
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

/** What a mock item draws inside its image block: the sketch for the sketchbook scan. */
export function cardContent(item: Item) {
  return item.id === ID.item.sketchbookScan ? <SketchFlat /> : null;
}
