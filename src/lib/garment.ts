import type { Garment } from "@/components/ui/GarmentPlaceholder";

// Which hand-drawn garment flat (GarmentPlaceholder) the tech pack draws when the student has
// not uploaded a flat of their own: read from the words of the look or project ("Look 3, the
// rain dress", "Indigo chore jacket"), so any project gets a fitting outline. A dress when
// nothing names a garment. Pictures never get a flat: a stored photo, else a neutral tile.

const WORDS: readonly [Garment, RegExp][] = [
  ["trouser", /\b(trousers?|pants?|jeans?|shorts|culottes?|joggers?|dungarees?|overalls?|salwars?|dhotis?)\b/i],
  ["jacket", /\b(jackets?|coats?|blazers?|bomber|parkas?|shackets?|chore|workwear|outerwear|waistcoats?|bandhgalas?)\b/i],
  ["kurta", /\b(kurtas?|kurtis?|tunics?|kaftans?|shirts?|tops?|blouses?|knit|knitted|sweaters?|jumpers?|cardigans?)\b/i],
  ["dress", /\b(dress(es)?|gowns?|saris?|sarees?|skirts?|lehengas?|anarkalis?)\b/i],
];

/** The flat for a look or project, from the first garment its words name; "dress" when none does. */
export function garmentFor(...texts: (string | null | undefined)[]): Garment {
  for (const text of texts) {
    if (!text) continue;
    let best: { garment: Garment; at: number } | null = null;
    for (const [garment, pattern] of WORDS) {
      const match = pattern.exec(text);
      if (match && (best === null || match.index < best.at)) best = { garment, at: match.index };
    }
    if (best) return best.garment;
  }
  return "dress";
}
