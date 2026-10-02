import type { Hex } from "@/lib/types";

// The stand-in for a motif picture that has no stored file (the seed's pictures are color
// tiles, like GarmentPlaceholder for garments): the mockup's own Bagru flower and leaf
// (RepeatMaker.dc.html:44-48), drawn in the picture's own colors so the tool can show a
// repeat before the student uploads one. It is never saved or exported as the student's
// work: the tool says it is a sample and asks for the motif's file first.
//
// Drawn with canvas paths rather than loaded as an SVG picture, so its pixels can always be
// read for the print check (some browsers lock a canvas an SVG picture was drawn on).

/** The drawn size of the sample, px: large enough to stay sharp in the check's tile. */
export const SAMPLE_SIZE = 1000;

export interface SampleColors {
  petal: Hex;
  leaf: Hex;
  centre: Hex;
}

/** The petals' turns around the centre, degrees (the mockup's eight). */
export const SAMPLE_PETALS = [0, 45, 90, 135, 180, 225, 270, 315] as const;

/** The leaf, in the mockup's 100-unit box. */
export const SAMPLE_LEAF = "M66 66 Q84 70 92 92 Q72 86 66 66 Z";

/** The sample's colors from a picture's palette: its first color for the petals, a darker one for the leaf. */
export function sampleColors(palette: readonly { hex: string }[], background: Hex): SampleColors {
  const petal = (palette[0]?.hex ?? "#8E3328") as Hex;
  const leaf = (palette.find((color, index) => index > 0 && color.hex.toUpperCase() !== background.toUpperCase())?.hex ??
    "#6F7479") as Hex;
  return { petal, leaf, centre: background };
}

/** Draws the sample on a transparent canvas, SAMPLE_SIZE square. */
export function drawSampleMotif(colors: SampleColors): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE_SIZE;
  canvas.height = SAMPLE_SIZE;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  context.scale(SAMPLE_SIZE / 100, SAMPLE_SIZE / 100);
  context.fillStyle = colors.petal;
  for (const angle of SAMPLE_PETALS) {
    context.save();
    context.translate(50, 50);
    context.rotate((angle * Math.PI) / 180);
    context.beginPath();
    context.ellipse(0, -19, 6, 14, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
  context.fillStyle = colors.centre;
  context.beginPath();
  context.arc(50, 50, 7, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = colors.leaf;
  context.fill(new Path2D(SAMPLE_LEAF));
  return canvas;
}
