// Small text and number helpers for the range plan's summary strip and checks: lists of
// look numbers as the mockup writes them ("looks 1 to 3", RangePlanner.dc.html:58), whole
// percentages that add up to 100 (the color bar, :57), and counted nouns ("1 piece",
// "16 pieces"). Shared with the materials and fit engines.

/** "1 piece", "16 pieces". */
export function counted(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Sorted, without repeats, whole numbers from 1 only. */
export function lookNumbers(nos: Iterable<number>): number[] {
  return [...new Set(nos)].filter((no) => Number.isInteger(no) && no >= 1).sort((a, b) => a - b);
}

/**
 * Look numbers as a phrase: [1] → "look 1", [1, 2] → "looks 1 and 2", [1, 2, 3] →
 * "looks 1 to 3", [1, 3, 5] → "looks 1, 3 and 5", [1, 2, 3, 5] → "looks 1 to 3 and 5".
 * Runs of three or more collapse to "a to b". Empty gives "".
 */
export function lookList(nos: Iterable<number>): string {
  const sorted = lookNumbers(nos);
  if (sorted.length === 0) return "";
  if (sorted.length === 1) return `look ${sorted[0]}`;

  const parts: string[] = [];
  let start = 0;
  for (let i = 1; i <= sorted.length; i++) {
    if (i < sorted.length && sorted[i] === sorted[i - 1] + 1) continue;
    const run = sorted.slice(start, i);
    if (run.length >= 3) parts.push(`${run[0]} to ${run[run.length - 1]}`);
    else parts.push(...run.map(String));
    start = i;
  }
  const phrase = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `looks ${phrase}`;
}

/** First letter up, for a phrase that starts a sentence: "Looks 1 to 3". */
export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Whole percentages of `counts` that add up to exactly 100 (largest remainder), so a bar
 * drawn from them fills its width. Ties go to the earlier count. All zero (or none) gives
 * zeros. Negative and non-finite counts count as 0.
 */
export function percentages(counts: readonly number[]): number[] {
  const clean = counts.map((count) => (Number.isFinite(count) && count > 0 ? count : 0));
  const total = clean.reduce((sum, count) => sum + count, 0);
  if (total === 0) return clean.map(() => 0);

  const exact = clean.map((count) => (count / total) * 100);
  const result = exact.map(Math.floor);
  let left = 100 - result.reduce((sum, value) => sum + value, 0);
  const order = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    result[index] += 1;
    left -= 1;
  }
  return result;
}
