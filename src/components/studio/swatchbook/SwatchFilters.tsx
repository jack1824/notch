"use client";

import { useId, useRef } from "react";
import { Chip } from "@/components/ui/Chip";
import { ColorDot } from "@/components/ui/ColorDot";
import type { ColorCluster } from "@/lib/swatchbook";

// The filter row (Swatchbook.dc.html:38-56): color dots, tag chips and the count. Colors and
// tags toggle; within each group any match counts, and both groups must match when both are
// set (filterItems in src/lib/swatchbook.ts). The status line names the chosen colors in
// words, so color never carries the meaning alone, and a polite live region reads out the
// new count.
//
// From lg one row that wraps its tags when it runs out of room (at 1440 it fits, as drawn).
// Below lg (phones and tablets) the dots and chips scroll sideways in one line and the count
// sits on its own line under them; the scroller's vertical padding leaves room for the 44px
// touch areas.

export interface SwatchFiltersProps {
  clusters: readonly ColorCluster[];
  tags: readonly string[];
  activeColorIds: readonly string[];
  activeTags: readonly string[];
  /** The ?q search, shown as a pressed chip that clears it. */
  query: string;
  total: number;
  matched: number;
  onToggleColor: (id: string) => void;
  onToggleTag: (tag: string) => void;
  onClearQuery: () => void;
  onClearAll: () => void;
}

export function SwatchFilters({
  clusters,
  tags,
  activeColorIds,
  activeTags,
  query,
  total,
  matched,
  onToggleColor,
  onToggleTag,
  onClearQuery,
  onClearAll,
}: SwatchFiltersProps) {
  const colorLabelId = useId();
  const colorsRef = useRef<HTMLDivElement>(null);
  const tagsRef = useRef<HTMLDivElement>(null);

  const activeColors = clusters.filter((cluster) => activeColorIds.includes(cluster.id));
  const anyActive = activeColorIds.length > 0 || activeTags.length > 0 || query !== "";
  const colorNames = activeColors.map((cluster) => cluster.name).join(", ");

  return (
    // From lg the items align to the first line of chips, so a second line of tags hangs under
    // the first rather than pushing the dots down to the middle.
    <div className="flex flex-col border-b border-line px-4 pb-3 md:px-7 lg:flex-row lg:flex-wrap lg:items-start lg:gap-x-4 lg:gap-y-2.5 lg:pb-3.5">
      <div className="-mx-4 flex items-center gap-4 overflow-x-auto px-4 py-2.5 md:-mx-7 md:px-7 lg:contents">
        <span id={colorLabelId} className="shrink-0 text-13 text-ink-2 lg:leading-7.5">
          Color
        </span>
        {/* The mockup's 6px gap; 18px on touch screens so the 44px areas do not overlap. */}
        <div
          ref={colorsRef}
          role="group"
          aria-labelledby={colorLabelId}
          className="flex shrink-0 items-center gap-1.5 pointer-coarse:gap-[18px] lg:h-7.5"
        >
          {clusters.map((cluster) => (
            <ColorDot
              key={cluster.id}
              name={cluster.name}
              hex={cluster.hex}
              selected={activeColorIds.includes(cluster.id)}
              onClick={() => onToggleColor(cluster.id)}
            />
          ))}
        </div>
        <span aria-hidden="true" className="h-6 w-px shrink-0 bg-line lg:mt-0.75" />
        <div
          ref={tagsRef}
          role="group"
          aria-label="Tags"
          className="flex shrink-0 gap-4 lg:flex-1 lg:flex-wrap lg:gap-y-2.5"
        >
          {query ? (
            <Chip
              pressed
              aria-label={`Search “${query}”`}
              onPressedChange={() => {
                onClearQuery();
                tagsRef.current?.querySelector<HTMLButtonElement>("button:not([aria-label])")?.focus();
              }}
            >
              “{query}”
            </Chip>
          ) : null}
          {tags.map((tag) => (
            <Chip key={tag} pressed={activeTags.includes(tag)} onPressedChange={() => onToggleTag(tag)}>
              {tag}
            </Chip>
          ))}
        </div>
      </div>

      <div className="flex min-h-11 items-center gap-3 lg:ml-auto lg:min-h-7.5">
        <p className="text-13 whitespace-pre-wrap text-chalk">
          {total} saved  |  {matched} match
          {colorNames ? `  |  ${colorNames}` : null}
        </p>
        {anyActive ? (
          <button
            type="button"
            onClick={() => {
              onClearAll();
              colorsRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
            }}
            className="touch-target shrink-0 cursor-pointer text-13 text-ink underline decoration-line underline-offset-4 transition-colors hover:decoration-ink"
          >
            Clear
          </button>
        ) : null}
      </div>

      <p className="sr-only" aria-live="polite">
        {matched === 1 ? "1 item matches" : `${matched} items match`}
      </p>
    </div>
  );
}
