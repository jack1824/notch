// Stage labels in the Workbench's stage track and the portfolio's chapter nav wrap to at most
// two lines: "Repeats, colorways and weaves" is "Repeats, colorways" over "and weaves". Each
// column is kept at least as wide as the longer of those two lines (a hidden copy of it, in
// the label's own font, sets the column's narrowest width), and the browser's line breaking,
// which uses the fewest lines that fit, then never needs a third.

/** Split points beyond this many characters are cut, so one very long label cannot take the row. */
const MAX_LINE = 24;

/**
 * The longer line of the label split in two as evenly as its words allow, counted in
 * characters: "Research and craft study" → "Research and". A label of one word is that word.
 * The result is capped at 24 characters for a label too long to fit two short lines; that
 * label may take a third line rather than widen its column without limit.
 */
export function widestLine(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return words[0] ?? "";
  let best = "";
  for (let split = 1; split < words.length; split++) {
    const first = words.slice(0, split).join(" ");
    const second = words.slice(split).join(" ");
    const longer = first.length >= second.length ? first : second;
    if (!best || longer.length < best.length) best = longer;
  }
  return best.length > MAX_LINE ? best.slice(0, MAX_LINE) : best;
}
