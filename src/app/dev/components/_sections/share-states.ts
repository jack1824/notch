// The share page's states as /dev/components shows them: each one is the dev-only page
// /dev/components/share-page?state=<id> (ShareSheet is the page's own <main>, so it is shown
// in a frame rather than inside this page). Shared by that page and ShareSection.

export const SHARE_PAGE_STATES = [
  { id: "picture", label: "One picture saved, a cut-out on paper-2" },
  { id: "link", label: "A link saved without its picture" },
  { id: "pictures", label: "Three pictures, one refused" },
  { id: "note", label: "A shared text, saved as a note" },
  { id: "error", label: "Nothing saved" },
  { id: "welcome", label: "Opened on its own" },
] as const;

export type SharePageState = (typeof SHARE_PAGE_STATES)[number]["id"];

export const SHARE_PAGE_PATH = "/dev/components/share-page";

export function isSharePageState(value: unknown): value is SharePageState {
  return SHARE_PAGE_STATES.some((state) => state.id === value);
}
