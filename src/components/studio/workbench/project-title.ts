// A project's name as the Workbench takes it, wherever it is typed ("New project", the title
// renamed in place, "Project details"): spaces collapsed and ends trimmed, as the store keeps
// it (cleanTitle in src/lib/store/edits.ts), and at most MAX_PROJECT_TITLE characters. A
// longer name is refused with a sentence rather than cut short without a word: the fields let
// a longer name in (up to what the actions accept), so a pasted one is not trimmed silently.

/** The longest name the store keeps. */
export const MAX_PROJECT_TITLE = 120;

/** What a name field lets in: the actions refuse anything over 400 characters outright. */
export const PROJECT_TITLE_INPUT_MAX = 400;

/** "  Kolam   knitted " becomes "Kolam knitted". */
export function normalizeProjectTitle(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** Why the (normalized) name cannot be saved, or null when it can. */
export function projectTitleProblem(title: string): string | null {
  if (!title) return "Give the project a name.";
  if (title.length > MAX_PROJECT_TITLE) {
    // The same sentence however long, so a field that says it as the student types (an alert)
    // is not read out again at every key.
    return `Shorten the name to ${MAX_PROJECT_TITLE} characters or fewer.`;
  }
  return null;
}
