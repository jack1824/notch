import type { PickerItemView } from "@/lib/data/studio";

// The Swatchbook picker's filter: every word of the search must be in the item's search text
// (its title, note, tags, color names and where it came from), and "Not in this project"
// leaves out what the project already holds (a stage or the references).

export type PickerFilter = "all" | "outside";

export function filterPicker(
  items: readonly PickerItemView[],
  query: string,
  filter: PickerFilter,
  inProject: ReadonlySet<string>,
): PickerItemView[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter(
    (item) =>
      (filter === "all" || !inProject.has(item.id)) && words.every((word) => item.search.includes(word)),
  );
}
