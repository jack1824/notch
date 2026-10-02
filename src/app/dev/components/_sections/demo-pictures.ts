import { GARMENT_PATHS } from "@/components/ui/GarmentPlaceholder";
import { COLORS } from "@/lib/mock";

// Generated test pictures for /dev/components: drawn here, never student work and never a
// stock photo (CLAUDE.md). They prove the <img> paths of the components that show stored
// pictures. The cut-out is transparent around the garment, as a background-removed picture
// is, so it shows the paper-2 backdrop those components put under every stored picture.

function svgUrl(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const { outline: DRESS, detail: WAIST } = GARMENT_PATHS.dress;

/** Madder red block print: khadi dots on madder, the Monsoon project's palette. */
const PRINT =
  `<defs><pattern id="p" width="8" height="8" patternUnits="userSpaceOnUse">` +
  `<rect width="8" height="8" fill="${COLORS.madderRed.hex}"/>` +
  `<circle cx="4" cy="4" r="1.4" fill="${COLORS.rawKhadi.hex}"/>` +
  `<circle cx="4" cy="4" r=".55" fill="${COLORS.indigo.hex}"/>` +
  `</pattern></defs>`;

const DRESS_SHAPE =
  `<path d="${DRESS}" fill="url(#p)"/>` +
  `<path d="${WAIST}" fill="none" stroke="${COLORS.indigo.hex}" stroke-width="1.4"/>`;

/** A printed dress cut out of its photo: transparent around it, 4:5 (800 x 1000 at 1x). */
export const CUTOUT_DRESS = svgUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="-15 -5 130 162.5">` +
    PRINT +
    DRESS_SHAPE +
    `</svg>`,
);

/** The same dress photographed on a sand backdrop with a laterite floor: opaque, 4:5. */
export const TEST_PHOTO = svgUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 160 200">` +
    PRINT +
    `<rect width="160" height="200" fill="${COLORS.sand.hex}"/>` +
    `<rect y="166" width="160" height="34" fill="${COLORS.laterite.hex}"/>` +
    `<g transform="translate(30 32)">${DRESS_SHAPE}</g>` +
    `</svg>`,
);

/** Woven stripes in denim, unbleached and rust thread: a fabric swatch, opaque, 4:5. */
export const TEST_STRIPES = svgUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 40 50">` +
    `<rect width="40" height="50" fill="${COLORS.denim.hex}"/>` +
    `<rect x="6" width="5" height="50" fill="${COLORS.unbleached.hex}"/>` +
    `<rect x="13" width="1.5" height="50" fill="${COLORS.rustThread.hex}"/>` +
    `<rect x="24" width="9" height="50" fill="${COLORS.fadedDenim.hex}"/>` +
    `<rect x="35" width="1.5" height="50" fill="${COLORS.unbleached.hex}"/>` +
    `</svg>`,
);
