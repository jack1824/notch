// Where focus goes once a sheet that deleted something has closed: the element that opened it
// (a row's name, "Edit fit 1", a sample's "Delete sample") is gone or about to go, so focus
// would fall to the page. While the sheet plays its closing animation the page behind it is
// still aria-hidden, and focusing into it then makes Chrome warn ("Blocked aria-hidden on an
// element because its descendant retained focus"). So this waits until the target is no longer
// hidden (the sheet has unmounted), then focuses it in a timeout, after Radix has handed focus
// back to the opener. Shared by Fabric and trims, the Fit Log and the Sample Log.

/** The first element matching one of the selectors that is on screen (not in a hidden layout). */
export function visibleTarget(...selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    const found = Array.from(document.querySelectorAll<HTMLElement>(selector)).find((element) => element.getClientRects().length > 0);
    if (found) return found;
  }
  return null;
}

/** How many frames to wait for the sheet to go (its closing animation is well under this). */
const MAX_FRAMES = 90;

/** Focuses what `target` returns once no aria-hidden layer covers it any more. */
export function focusWhenShown(target: () => HTMLElement | null): void {
  let frames = 0;
  const tick = () => {
    const element = target();
    if (element && element.closest("[aria-hidden='true']") && frames++ < MAX_FRAMES) {
      window.requestAnimationFrame(tick);
      return;
    }
    window.setTimeout(() => (element?.isConnected ? element : target())?.focus(), 0);
  };
  window.requestAnimationFrame(tick);
}

/** Focuses the first visible match once the closing sheet has gone and handed focus back. */
export function focusAfterSheet(...selectors: string[]): void {
  focusWhenShown(() => visibleTarget(...selectors));
}
