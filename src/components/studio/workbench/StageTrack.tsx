"use client";

import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";
import { Tape } from "@/components/ui/Tape";
import { cx } from "@/lib/cx";
import type { StageStatus, WorkbenchStageView } from "@/lib/data/studio";
import type { StageKey } from "./stage-state";

// The stage track (Workbench.dc.html:34-47, script :103-130): the 30px tape across the full
// width and, 8px under it, one tab per stage (mono number and label). Done stages are ink,
// upcoming ones chalk, the selected one an ink fill. It renders however many stages the
// project has (docs/BRANCH_AI_PLAN.md §3): the column count comes from the data.
//
// Tabs: one tab stop, the arrow keys move and select (wrapping), Home and End jump. Each tab
// says its status in hidden text, since color and weight alone carry it on screen. On phones
// the tabs scroll sideways, at least 96px each, and the selected one is kept in view.

const SR_STATUS: Record<StageStatus, string> = {
  done: "done",
  current: "in progress",
  upcoming: "not started",
  skipped: "skipped",
};

export interface StageTrackProps {
  stages: readonly WorkbenchStageView[];
  statuses: Record<StageKey, StageStatus>;
  progress: number;
  /** Names the tape: "{title} progress". */
  progressLabel: string;
  selected: StageKey;
  onSelect: (key: StageKey) => void;
  /** Builds each tab's id; the panel is labelled by the selected tab. */
  tabId: (key: StageKey) => string;
  panelId: string;
  className?: string;
}

export function StageTrack({
  stages,
  statuses,
  progress,
  progressLabel,
  selected,
  onSelect,
  tabId,
  panelId,
  className,
}: StageTrackProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef(new Map<StageKey, HTMLButtonElement>());

  // Keep the selected tab inside the sideways scroller (phones), scrolling the track only,
  // never the page. A tab out of view is brought to the start, where the tabs snap, so the
  // snapping does not pull it back out; the next stages show beside it. The last tab snaps
  // to the end, so the end of the track is a resting place too.
  useEffect(() => {
    const list = listRef.current;
    const tab = tabRefs.current.get(selected);
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    const inset = parseFloat(getComputedStyle(list).scrollPaddingLeft) || 0;
    const visible =
      tab.offsetLeft - inset >= list.scrollLeft &&
      tab.offsetLeft + tab.offsetWidth + inset <= list.scrollLeft + list.clientWidth;
    if (visible) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({ left: tab.offsetLeft - inset, behavior: reduce ? "auto" : "smooth" });
  }, [selected]);

  function move(event: KeyboardEvent<HTMLDivElement>) {
    const index = stages.findIndex((stage) => stage.key === selected);
    const last = stages.length - 1;
    const next =
      event.key === "ArrowRight"
        ? index === last
          ? 0
          : index + 1
        : event.key === "ArrowLeft"
          ? index === 0
            ? last
            : index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    const key = stages[next].key;
    onSelect(key);
    // The effect above scrolls the track; the browser's own focus scroll would fight the snapping.
    tabRefs.current.get(key)?.focus({ preventScroll: true });
  }

  return (
    <div className={cx("flex flex-col gap-2", className)}>
      <Tape size="lg" value={progress} label={progressLabel} />
      <div
        ref={listRef}
        role="tablist"
        aria-label="Stages"
        data-allow-scroll=""
        onKeyDown={move}
        // The column count is the stage count (--stage-count). Phones: at least 96px a
        // tab, scrolling sideways past the page padding; the vertical padding keeps focus
        // rings clear of the scroller's clip.
        style={{ "--stage-count": stages.length } as CSSProperties}
        className={cx(
          "relative grid snap-x gap-1",
          "grid-cols-[repeat(var(--stage-count),minmax(96px,1fr))] md:grid-cols-[repeat(var(--stage-count),minmax(0,1fr))]",
          "max-md:-mx-4 max-md:-my-1.5 max-md:scroll-px-4 max-md:overflow-x-auto max-md:px-4 max-md:py-1.5",
        )}
      >
        {stages.map((stage) => {
          const isSelected = stage.key === selected;
          const status = statuses[stage.key];
          return (
            <button
              key={stage.key}
              ref={(node) => {
                if (node) tabRefs.current.set(stage.key, node);
                else tabRefs.current.delete(stage.key);
              }}
              type="button"
              role="tab"
              id={tabId(stage.key)}
              aria-selected={isSelected}
              aria-controls={panelId}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelect(stage.key)}
              className={cx(
                "flex min-h-11 cursor-pointer snap-start flex-col items-start last:snap-end gap-0.5 px-1.5 py-2 text-left transition-colors",
                isSelected
                  ? "bg-ink text-on-ink"
                  : status === "done"
                    ? "text-ink hover:bg-paper-2"
                    : "text-chalk hover:bg-paper-2 hover:text-ink",
                // Forced colors drops the ink fill, so the selected tab takes the system highlight.
                "forced-colors:aria-selected:bg-[Highlight] forced-colors:aria-selected:text-[HighlightText] forced-colors:aria-selected:forced-color-adjust-none",
              )}
            >
              <span
                className={cx(
                  "font-mono text-11 leading-[1.3]",
                  // The mockup's chalk number would vanish on ink; on-ink at 70% still reads (8:1).
                  isSelected ? "text-on-ink/70" : "text-chalk",
                )}
              >
                {stage.number}
              </span>
              <span className={cx("text-14 leading-[1.3]", isSelected && "font-semibold")}>
                {stage.label}
              </span>
              <span className="sr-only">, {SR_STATUS[status]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
