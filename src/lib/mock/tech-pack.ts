import type { TechPack } from "../types";
import { ID } from "./ids";

// Look 3 of Monsoon, from docs/mockups/TechPack.dc.html (measurements, sizes, sample size,
// bill of materials, marker positions). "[qty]" is the mockup's placeholder and stays one.
// The flats are still the SVG garment flat, so no flat image items yet.

/** Callout x/y are px in the flats canvas, which is 520px wide in the mockup. */
export const FLATS_CANVAS_WIDTH = 520;

export const monsoonLook3: TechPack = {
  id: ID.techPack.monsoonLook3,
  project_id: ID.project.monsoon,
  look_name: "Look 3, the rain dress",
  sizes: ["XS", "S", "M", "L"],
  sample_size: "M",
  measurements: [
    {
      code: "A",
      name: "Bust, 2.5 below armhole",
      values: { XS: 83, S: 88, M: 93, L: 98 },
      tolerance: 1,
    },
    {
      code: "B",
      name: "Waist",
      values: { XS: 67, S: 72, M: 77, L: 82 },
      tolerance: 1,
    },
    {
      code: "C",
      name: "CB length, neck to hem",
      values: { XS: 103, S: 104, M: 105, L: 106 },
      tolerance: 1.5,
    },
    {
      code: "D",
      name: "Sleeve length",
      values: { XS: 23.5, S: 24, M: 25, L: 25.5 },
      tolerance: 0.5,
    },
    {
      code: "E",
      name: "Hem sweep",
      values: { XS: 210, S: 215, M: 220, L: 225 },
      tolerance: 2,
    },
  ],
  bom: [
    { item: "Shell fabric", details: "Khadi, 60s count, 44 in width", qty: "2.8 m" },
    { item: "Print", details: "Bagru hand-block, madder and iron", qty: "1 panel" },
    { item: "Zip", details: "Invisible, 55 cm, raw khadi shade", qty: "1" },
    { item: "Thread", details: "Cotton, tex 40", qty: "[qty]" },
  ],
  flats: {
    front: null,
    back: null,
    callouts: [
      { x: 76, y: 138, label: "A" },
      { x: 76, y: 196, label: "B" },
      { x: 238, y: 250, label: "C" },
    ],
  },
  updated_at: "2026-09-28T22:10:00+05:30",
};

export const techPacks: TechPack[] = [monsoonLook3];
