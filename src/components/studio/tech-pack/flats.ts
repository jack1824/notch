import { GARMENT_PATHS, type Garment } from "@/components/ui/GarmentPlaceholder";

// What the tech pack canvas draws on each garment flat, in the flats' shared 100 x 140
// viewBox (docs/mockups/TechPack.dc.html:46-50). The dress is the mockup's: three indigo
// measure lines on the front (bust, waist, CB length), and on the back a higher neckline,
// the dashed invisible zip at center back and the waist seam. The other garments follow the
// same idea with their own girth and length lines; their backs change only the neckline.

export interface FlatDrawing {
  /** Indigo measure lines on the front flat. */
  measureLines: readonly string[];
  /** The back view's outline: the front outline with the back neckline. */
  backOutline: string;
  /** Seams on the back, drawn dashed. */
  backSeams: readonly string[];
  /** Solid construction lines on the back (the trouser waistband). */
  backLines: readonly string[];
}

/** The front outline with its neckline swapped for the back one. */
function withNeck(garment: Garment, front: string, back: string): string {
  return GARMENT_PATHS[garment].outline.replace(front, back);
}

export const FLAT_DRAWINGS: Record<Garment, FlatDrawing> = {
  dress: {
    // TechPack.dc.html:46: bust, waist, CB length
    measureLines: ["M31 40 L69 40", "M30 60 L70 60", "M92 12 L92 132"],
    // TechPack.dc.html:50: back neckline Q50 12, zip M50 10 L50 58, waist seam
    backOutline: withNeck("dress", "Q50 16", "Q50 12"),
    backSeams: ["M50 10 L50 58", GARMENT_PATHS.dress.detail],
    backLines: [],
  },
  kurta: {
    // Chest under the armhole, waist, CB length right of the sleeve
    measureLines: ["M30 42 L70 42", "M29 72 L71 72", "M96 8 L96 132"],
    backOutline: withNeck("kurta", "Q50 14", "Q50 11"),
    backSeams: [],
    backLines: [],
  },
  jacket: {
    // Chest under the armhole, waist, CB length right of the sleeve
    measureLines: ["M28 56 L72 56", "M28 84 L72 84", "M96 10 L96 130"],
    backOutline: withNeck("jacket", "L50 20 L64 10", "Q50 14 64 10"),
    backSeams: [],
    backLines: [],
  },
  trouser: {
    // Hip, outseam beside the left leg, leg opening under the right hem
    measureLines: ["M27 30 L73 30", "M16 8 L16 132", "M22 136 L44 136"],
    backOutline: GARMENT_PATHS.trouser.outline,
    backSeams: [],
    backLines: [GARMENT_PATHS.trouser.detail],
  },
};
