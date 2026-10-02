import { hexToRgb } from "../color";
import type { ImageDataLike } from "./types";

// Synthetic prints for the colorway tests. Not imported by the app.

/** An image painted pixel by pixel: paint returns a hex, or null for a transparent pixel. */
export function paintImage(width: number, height: number, paint: (x: number, y: number) => string | null): ImageDataLike {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const hex = paint(x, y);
      const i = (y * width + x) * 4;
      if (hex === null) continue;
      const [r, g, b] = hexToRgb(hex);
      data.set([r, g, b, 255], i);
    }
  }
  return { width, height, data };
}

/** The print's colors as Colorways.dc.html:92 draws the original: Raw khadi, Madder red, Monsoon grey. */
export const KHADI = "#E6DCC8";
export const MADDER = "#8E3328";
export const GREY = "#6F7479";

/**
 * A 10 x 10 stand-in for the Bagru flower: a khadi ground (60 px, all of the outer edge but
 * the bottom row), madder petals (30 px) and a grey leaf (10 px, the bottom row).
 */
export function flowerPrint(): ImageDataLike {
  return paintImage(10, 10, (x, y) => {
    if (y === 9) return GREY;
    if (x >= 2 && x <= 7 && y >= 2 && y <= 6) return MADDER;
    return KHADI;
  });
}

/**
 * Two 8 x 8 prints of scattered colors (20 and 15 of them) that once made the quantizer come
 * up one color short (asked for 9 and 10, it gave 8 and 9), so a saved colorway reopened on
 * other colors or not at all. Found by a seeded search; each row is 8 pixels' hexes.
 */
export const SCATTERED_A = [
  "67103A CF1C23 30543F 10BCE3 EBA20E 73797A F759FF B1AC20",
  "FB7FD9 55EB89 5F3530 74FF4B 687018 70E064 8B0FB8 792858",
  "B80B9F 9DFDBB D44A62 EBEA88 CF1C23 10BCE3 EBA20E 30543F",
  "FB7FD9 30543F 792858 67103A 687018 CF1C23 30543F 67103A",
  "73797A CF1C23 B1AC20 10BCE3 CF1C23 67103A 74FF4B 792858",
  "CF1C23 67103A 55EB89 CF1C23 67103A CF1C23 5F3530 F759FF",
  "EBA20E 73797A CF1C23 5F3530 B1AC20 73797A 55EB89 67103A",
  "30543F 10BCE3 67103A EBA20E CF1C23 B1AC20 30543F 5F3530",
];
export const SCATTERED_B = [
  "5636C8 C00E10 388ABD 06FBFE 8B61CB D4AE84 283658 9E8D50",
  "BF99BD 6A1A74 52C4E7 BE709A 120A62 AD7D45 166574 D4AE84",
  "5636C8 5636C8 388ABD C00E10 C00E10 120A62 283658 06FBFE",
  "52C4E7 120A62 BF99BD 6A1A74 8B61CB 6A1A74 52C4E7 BE709A",
  "52C4E7 06FBFE 388ABD 388ABD C00E10 166574 BF99BD 9E8D50",
  "AD7D45 52C4E7 C00E10 166574 283658 283658 283658 5636C8",
  "120A62 5636C8 388ABD 6A1A74 6A1A74 283658 C00E10 AD7D45",
  "166574 388ABD 6A1A74 120A62 388ABD BF99BD 06FBFE BF99BD",
];

/** An 8 x 8 print from SCATTERED_A or SCATTERED_B. */
export function scatteredPrint(rows: readonly string[]): ImageDataLike {
  const pixels = rows.flatMap((row) => row.split(" "));
  return paintImage(8, 8, (x, y) => `#${pixels[y * 8 + x]}`);
}

/** Pixels per hex in an image, opaque pixels only. */
export function countHexes(image: ImageDataLike): Map<string, number> {
  const counts = new Map<string, number>();
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const hex = `#${[data[i], data[i + 1], data[i + 2]].map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
    counts.set(hex, (counts.get(hex) ?? 0) + 1);
  }
  return counts;
}
