import type { Hex, PaletteColor } from "@/lib/types";

// The stand-in motif for a print saved without its picture (the seed's pictures are color
// tiles, src/lib/mock/items.ts): the Bagru flower the mockup draws on every colorway card
// (Colorways.dc.html:49-52, six petals, a centre and a leaf), in the picture's own palette. It
// works like GarmentPlaceholder does for garments: a quiet drawing that holds the place until
// the student adds the real picture, and the studio says so beside it. Drawn with crisp edges,
// so its pixels are exactly the palette's colors and the quantizer finds those, not the blends
// an anti-aliased edge would add.

/** The flower in a 100 x 100 box: petals, centre and leaf (Colorways.dc.html:49). */
function flower(petal: Hex, centre: Hex, leaf: Hex, x: number, y: number, size: number): string {
  const petals = [0, 60, 120, 180, 240, 300]
    .map((turn) => `<ellipse cx="50" cy="31" rx="6" ry="14"${turn ? ` transform="rotate(${turn} 50 50)"` : ""}/>`)
    .join("");
  return (
    `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 100 100">` +
    `<g fill="${petal}">${petals}</g>` +
    `<circle cx="50" cy="50" r="7" fill="${centre}"/>` +
    `<path d="M66 66 Q84 70 92 92 Q72 86 66 66 Z" fill="${leaf}"/>` +
    `</svg>`
  );
}

const svg = (width: number, height: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">${body}</svg>`;

/** The picture's colors as ground, petals, leaf and centre: most used first, as its palette is. */
export function standInColors(palette: readonly PaletteColor[]): {
  ground: Hex;
  petal: Hex;
  leaf: Hex;
  centre: Hex;
} {
  const at = (i: number) => (palette[i] ?? palette[0])?.hex ?? "#E6E8E1";
  return {
    ground: at(0),
    petal: at(1),
    leaf: at(2),
    centre: palette[3]?.hex ?? at(0),
  };
}

/**
 * A print-sized stand-in: the ground in the picture's main color and a grid of flowers, two
 * across, as the mockup's cards draw them.
 */
export function standInPrintSvg(palette: readonly PaletteColor[], width: number, height: number): string {
  const { ground, petal, leaf, centre } = standInColors(palette);
  const size = width / 2;
  const rows = Math.ceil(height / size);
  let body = `<rect width="${width}" height="${height}" fill="${ground}"/>`;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < 2; col += 1) body += flower(petal, centre, leaf, col * size, row * size, size);
  }
  return svg(width, height, body);
}

/**
 * The motif alone on a clear ground, for a repeat drawn from a picture without a file: the
 * repeat's own background shows round it. Petals in the main color, then the leaf and centre.
 */
export function standInMotifSvg(palette: readonly PaletteColor[], size: number): string {
  const at = (i: number) => (palette[i] ?? palette[0])?.hex ?? "#17181F";
  return svg(size, size, flower(at(0), at(2), at(1), 0, 0, size));
}
