import type { StudioPictureView } from "@/lib/data/studio";
import { imageProblem } from "@/lib/saving";

// Shared by the Workbench (stage uploads, the references strip) and the generator's file grid,
// so a picture is named the same way and a chosen file is refused the same way in both.

/**
 * A Studio picture's name where no caption shows it (a reference tile, the generator's grid):
 * what the student wrote the picture shows, else its title (StudioPictureView.alt), else where
 * it came from ("Upload", "Pinterest").
 */
export function pictureName(picture: Pick<StudioPictureView, "alt" | "label">): string {
  return picture.alt ?? picture.label;
}

/** Files the store would refuse for one reason, named in the order chosen. */
export interface RefusedFiles {
  /** The store's sentence for the reason (src/lib/saving.ts). */
  problem: string;
  names: string[];
}

/**
 * Splits chosen files into the ones the store takes and the ones it would refuse (their type,
 * their size), checked before any tile shows or any file makes the trip. The refused ones are
 * grouped by reason, so a mixed choice gives one toast per reason, not one per file.
 */
export function checkChosenFiles<F extends Pick<File, "name" | "type" | "size">>(
  files: readonly F[],
): { accepted: F[]; refused: RefusedFiles[] } {
  const accepted: F[] = [];
  const refused: RefusedFiles[] = [];
  for (const file of files) {
    const problem = imageProblem(file);
    if (!problem) {
      accepted.push(file);
      continue;
    }
    const group = refused.find((entry) => entry.problem === problem);
    if (group) group.names.push(file.name);
    else refused.push({ problem, names: [file.name] });
  }
  return { accepted, refused };
}

/** A refused group as a toast: the reason, then the files it covers. */
export function refusedToast({ problem, names }: RefusedFiles): { title: string; description: string } {
  return { title: problem, description: names.join(", ") };
}
