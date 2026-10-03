// The files pane's status line on background removal (docs/plans/round3/m7.md, B3;
// Generator.dc.html:36): one plain sentence on where the photos stand, then "Palette pulled
// from your images." when there is a palette. No React here, so it is tested on its own.

export interface CutoutRunView {
  kind: "remove" | "restore";
  /** Photos in the run. */
  total: number;
  /** Photos finished so far (removed, restored, failed or stopped). */
  finished: number;
}

export interface CutoutLastRun {
  kind: "remove" | "restore";
  total: number;
  /** Photos the run changed: cut out, or with the background back. */
  changed: number;
}

export interface CutoutStatusInput {
  /** Stored photos in the pane (the ones a background can be removed from). */
  photos: number;
  /** Photos with a cut-out now. */
  cutouts: number;
  selected: number;
  running: CutoutRunView | null;
  /** The run that just ended, until the selection changes. */
  last: CutoutLastRun | null;
  /** Why this browser cannot remove backgrounds, or null. */
  unsupported: string | null;
}

function photos(n: number): string {
  return n === 1 ? "1 photo" : `${n} photos`;
}

export function cutoutStatusText({ photos: count, cutouts, selected, running, last, unsupported }: CutoutStatusInput): string {
  if (running) {
    return running.kind === "remove"
      ? `Removing backgrounds, ${running.finished} of ${running.total} done.`
      : `Restoring backgrounds, ${running.finished} of ${running.total} done.`;
  }
  if (count === 0) return "Add photos to remove their backgrounds.";
  if (selected > 0) return `${photos(selected)} selected.`;
  if (last?.kind === "restore" && last.changed > 0) return `Background restored on ${photos(last.changed)}.`;
  if (last?.kind === "remove" && last.changed < last.total) {
    return `Backgrounds removed on ${last.changed} of ${photos(last.total)}.`;
  }
  if (unsupported) return unsupported;
  if (cutouts > 0) return `Backgrounds removed on ${photos(cutouts)}.`;
  return "Select photos to remove their backgrounds.";
}
