// The hero's sewing pattern (docs/mockups/landing.html:300-340 for the drawing, :623-630 for
// the motion). Six pieces laid flat on the cloth that sew themselves into a dress as the page
// scrolls. Coordinates are in the 600 x 600 viewBox; each piece is drawn around its own
// origin and placed with [x, y, rotation]: `flat` is where it lies on the cutting table,
// `sewn` where it sits on the finished garment. Everything here is copied from the file as is.

export type Placement = readonly [x: number, y: number, rotation: number];

export interface PatternPiece {
  /** The file's element id is `p-${id}`. */
  id: "back" | "skb" | "bodice" | "sk" | "sl" | "sr";
  /** The cutting line (.pp). */
  outline: string;
  /** The grain line with its two arrowheads (.marks path). */
  grain: string;
  /** Notch triangles (.marks .notch). */
  notches: readonly string[];
  /** The piece name (.plabel) and the cutting note under it (.psub), centred on x. */
  label: { text: string; x: number; y: number };
  sub: { text: string; x: number; y: number };
  flat: Placement;
  sewn: Placement;
}

const BODICE_NOTCHES = ["M1,54 L9,58 L1,62 Z", "M139,54 L131,58 L139,62 Z"] as const;
const SKIRT_OUTLINE = "M20,0 L136,0 L176,210 L-20,210 Z";
const SKIRT_GRAIN = "M78,40 L78,170 M73,47 L78,40 L83,47 M73,163 L78,170 L83,163";
const SKIRT_NOTCHES = ["M74,1 L78,9 L82,1 Z"] as const;
const SLEEVE_OUTLINE = "M0,30 Q40,-10 80,30 L66,120 L14,120 Z";
const SLEEVE_GRAIN = "M40,34 L40,108 M35,41 L40,34 L45,41 M35,101 L40,108 L45,101";
const SLEEVE_NOTCHES = ["M36,10 L40,18 L44,10 Z"] as const;

/** In the file's document order, which is also the order they sew in (the stagger). */
export const PATTERN_PIECES: readonly PatternPiece[] = [
  {
    id: "back",
    outline: "M0,0 L45,-6 Q70,6 95,-6 L140,0 L128,120 L12,120 Z",
    grain: "M70,30 L70,100 M65,37 L70,30 L75,37 M65,93 L70,100 L75,93",
    notches: BODICE_NOTCHES,
    label: { text: "Back bodice", x: 70, y: 62 },
    sub: { text: "Cut 2", x: 70, y: 76 },
    flat: [220, 60, 0],
    sewn: [230, 130, 0],
  },
  {
    id: "skb",
    outline: SKIRT_OUTLINE,
    grain: SKIRT_GRAIN,
    notches: SKIRT_NOTCHES,
    label: { text: "Back skirt", x: 78, y: 112 },
    sub: { text: "Cut 1 on fold", x: 78, y: 126 },
    flat: [330, 250, 0],
    sewn: [222, 250, 0],
  },
  {
    id: "bodice",
    outline: "M0,0 L45,-6 Q70,20 95,-6 L140,0 L128,120 L12,120 Z",
    grain: "M70,34 L70,102 M65,41 L70,34 L75,41 M65,95 L70,102 L75,95",
    notches: BODICE_NOTCHES,
    label: { text: "Front bodice", x: 70, y: 66 },
    sub: { text: "Cut 1 on fold", x: 70, y: 80 },
    flat: [40, 60, 0],
    sewn: [230, 130, 0],
  },
  {
    id: "sk",
    outline: SKIRT_OUTLINE,
    grain: SKIRT_GRAIN,
    notches: SKIRT_NOTCHES,
    label: { text: "Front skirt", x: 78, y: 112 },
    sub: { text: "Cut 1 on fold", x: 78, y: 126 },
    flat: [90, 250, 0],
    sewn: [222, 250, 0],
  },
  {
    id: "sl",
    outline: SLEEVE_OUTLINE,
    grain: SLEEVE_GRAIN,
    notches: SLEEVE_NOTCHES,
    label: { text: "Sleeve", x: 40, y: 76 },
    sub: { text: "Cut 2", x: 40, y: 90 },
    flat: [405, 44, 0],
    sewn: [182, 140, 30],
  },
  {
    id: "sr",
    outline: SLEEVE_OUTLINE,
    grain: SLEEVE_GRAIN,
    notches: SLEEVE_NOTCHES,
    label: { text: "Sleeve", x: 40, y: 76 },
    sub: { text: "Pair", x: 40, y: 90 },
    flat: [500, 44, 0],
    sewn: [338, 140, -30],
  },
];

/** The pieces that sit behind the front ones once sewn, hidden after the print fills in. */
export const BACK_PIECES = ["back", "skb"] as const satisfies readonly PatternPiece["id"][];
