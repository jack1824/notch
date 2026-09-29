import type { Garment } from "@/components/ui/GarmentPlaceholder";
import type { UUID } from "../types";
import { ID } from "./ids";
import { SHOWCASE_ID } from "./showcase";

// Which garment flat stands in for a project's photos while there are no real images, as
// drawn in the mockups: Monsoon is a dress (Main.dc.html:127, Portfolio.dc.html:36),
// Indigo workwear a jacket (:135), Kolam a kurta (:142), Moss a trouser (:150). The "More
// work" tiles in Portfolio.dc.html:114-116 are plain color, so those projects have none.
// Presentation only, not data: once a project has a real hero photo this is not used.

export const PLACEHOLDER_GARMENT: Record<UUID, Garment | null> = {
  [ID.project.monsoon]: "dress",
  [ID.project.kolam]: "kurta",
  [ID.project.indigo]: "jacket",
  [SHOWCASE_ID.project.chettinad]: null,
  [SHOWCASE_ID.project.kora]: null,
  [SHOWCASE_ID.project.leaf]: null,
  [SHOWCASE_ID.project.kabirIndigo]: "jacket",
  [SHOWCASE_ID.project.meeraKolam]: "kurta",
  [SHOWCASE_ID.project.rheaMoss]: "trouser",
};
