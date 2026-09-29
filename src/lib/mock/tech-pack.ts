import type { TechPack } from "../types";
import { ID } from "./ids";

// Look 3 of Monsoon, from docs/mockups/TechPack.dc.html (measurements, sizes, sample size,
// bill of materials, the A/B/C markers). "[qty]" is the mockup's placeholder and stays one.
// The flats are still the SVG garment flat, so no flat image items yet. Markers sit on the
// front flat's measure lines (viewBox 100 x 140): bust y=40, waist y=60, the CB length
// line at x=92.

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
      { flat: "front", x: 0.22, y: 0.29, label: "A" },
      { flat: "front", x: 0.22, y: 0.43, label: "B" },
      { flat: "front", x: 0.92, y: 0.51, label: "C" },
    ],
  },
  updated_at: "2026-09-28T22:10:00+05:30",
};

export const techPacks: TechPack[] = [monsoonLook3];
