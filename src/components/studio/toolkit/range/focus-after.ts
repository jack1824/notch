// Where focus goes once a sheet that deleted something has closed: the element that opened it
// (a row's name, "Edit fit 1") is gone or about to go, so focus would fall to the page. Radix
// returns focus to the opener in a timeout after the sheet unmounts, so this runs after it.
// Shared by Fabric and trims and the Fit Log.

/** The first element matching one of the selectors that is on screen (not in a hidden layout). */
export function visibleTarget(...selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    const found = Array.from(document.querySelectorAll<HTMLElement>(selector)).find((element) => element.getClientRects().length > 0);
    if (found) return found;
  }
  return null;
}

/** Focuses the first visible match once the closing sheet has handed focus back. */
export function focusAfterSheet(...selectors: string[]): void {
  window.setTimeout(() => visibleTarget(...selectors)?.focus(), 0);
}
