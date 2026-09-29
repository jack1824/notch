import { GARMENT_PATHS, type Garment } from "@/components/ui/GarmentPlaceholder";
import type { MeasureCallout } from "./model";

// What the tech pack canvas draws on each garment flat, in the flats' shared 100 x 140
// viewBox (docs/mockups/TechPack.dc.html:46-51). The dress is the mockup's: three indigo
// measure lines on the front (bust, waist, CB length), and on the back a higher neckline,
// the dashed invisible zip at center back and the waist seam, which its caption names. The
// other garments follow the same idea with their own girth and length lines; their backs
// change only the neckline.
//
// Each measure line knows which of the garment's starter points of measure it shows
// (STARTER_POINTS in ./model) and where its letter goes, so a new pack opens with the lines
// labeled A, B, C as the mockup's are, matching the rows of its table. The letter sits just
// outside a girth line's end, or on a length line, on a board chip that covers what is under
// it (TechPack.dc.html:53-55).

export interface MeasureLine extends MeasureCallout {
  /** The line, in the viewBox. */
  d: string;
}

export interface FlatDrawing {
  /** Indigo measure lines on the front flat, with their callouts. */
  measureLines: readonly MeasureLine[];
  /** The back view's outline: the front outline with the back neckline. */
  backOutline: string;
  /** Seams on the back, drawn dashed. */
  backSeams: readonly string[];
  /** Solid construction lines on the back (the trouser waistband). */
  backLines: readonly string[];
  /** The back flat's caption: "Back", or what its dashed seam is (TechPack.dc.html:51). */
  backCaption: string;
}

/** The front outline with its neckline swapped for the back one. */
function withNeck(garment: Garment, front: string, back: string): string {
  return GARMENT_PATHS[garment].outline.replace(front, back);
}

export const FLAT_DRAWINGS: Record<Garment, FlatDrawing> = {
  dress: {
    // TechPack.dc.html:46: bust (A), waist (B), CB length (C), lettered where Monsoon's are
    measureLines: [
      { d: "M31 40 L69 40", point: 0, x: 0.22, y: 0.29 },
      { d: "M30 60 L70 60", point: 1, x: 0.22, y: 0.43 },
      { d: "M92 12 L92 132", point: 2, x: 0.92, y: 0.51 },
    ],
    // TechPack.dc.html:50: back neckline Q50 12, zip M50 10 L50 58, waist seam
    backOutline: withNeck("dress", "Q50 16", "Q50 12"),
    backSeams: ["M50 10 L50 58", GARMENT_PATHS.dress.detail],
    backLines: [],
    backCaption: "Back, invisible zip at CB",
  },
  kurta: {
    // Chest under the armhole (A), waist (B), CB length right of the sleeve (C)
    measureLines: [
      { d: "M30 42 L70 42", point: 0, x: 0.22, y: 0.3 },
      { d: "M29 72 L71 72", point: 1, x: 0.21, y: 0.514 },
      { d: "M96 8 L96 132", point: 2, x: 0.96, y: 0.5 },
    ],
    backOutline: withNeck("kurta", "Q50 14", "Q50 11"),
    backSeams: [],
    backLines: [],
    backCaption: "Back",
  },
  jacket: {
    // Chest under the armhole (A), waist (B), CB length right of the sleeve (C)
    measureLines: [
      { d: "M28 56 L72 56", point: 0, x: 0.2, y: 0.4 },
      { d: "M28 84 L72 84", point: 1, x: 0.2, y: 0.6 },
      { d: "M96 10 L96 130", point: 2, x: 0.96, y: 0.5 },
    ],
    backOutline: withNeck("jacket", "L50 20 L64 10", "Q50 14 64 10"),
    backSeams: [],
    backLines: [],
    backCaption: "Back",
  },
  trouser: {
    // Hip (B, right of the line, clear of the outseam), outseam beside the left leg (D),
    // leg opening under the left hem (E)
    measureLines: [
      { d: "M27 30 L73 30", point: 1, x: 0.8, y: 0.214 },
      { d: "M16 8 L16 132", point: 3, x: 0.16, y: 0.5 },
      { d: "M22 136 L44 136", point: 4, x: 0.33, y: 0.971 },
    ],
    backOutline: GARMENT_PATHS.trouser.outline,
    backSeams: [],
    backLines: [GARMENT_PATHS.trouser.detail],
    backCaption: "Back",
  },
};
