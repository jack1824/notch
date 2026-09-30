"use client";

import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";
import { Tape } from "@/components/ui/Tape";
import { cx } from "@/lib/cx";
import type { StageStatus, WorkbenchStageView } from "@/lib/data/studio";
import { widestLine } from "@/lib/label-lines";
import type { StageKey } from "./stage-state";

// The stage track (Workbench.dc.html:34-47, script :103-130): the 30px tape across the full
// width and, 8px under it, one tab per stage (mono number and label). Done stages are ink,
// upcoming and skipped ones chalk (a skipped one says so under its label), the selected one
// an ink fill. It renders however many stages the project has (docs/BRANCH_AI_PLAN.md §3):
// the column count comes from the data. A track of more than seven stages sets its labels
// at 13px, as the Textile track in Assistant.dc.html:38-47 does; seven or fewer keep 14px.
//
// Columns share the width, and none is narrower than its label set in two lines (a hidden
// copy of the label's longer line holds it open, src/lib/label-lines.ts): a long label such
// as "Repeats, colorways and weaves" takes the room it needs and never wraps to a third
// line. The tabs start at the top of the row, so the numbers line up whatever the labels do.
// Where the tabs cannot all fit (phones, tablets) the row scrolls sideways, each tab at
// least 96px on phones, and the selected one is kept in view.
//
// Tabs: one tab stop, the arrow keys move and select (wrapping), Home and End jump. Each tab
// says its status in hidden text, since color and weight alone carry it on screen.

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
  const dense = stages.length > 7;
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
        // The column count is the stage count (--stage-count); each column is at least its
        // tab's narrowest width and they share what is left. The row scrolls sideways past
        // the page padding when the tabs do not fit; the vertical padding keeps focus rings
        // clear of the scroller's clip.
        style={{ "--stage-count": stages.length } as CSSProperties}
        className={cx(
          "relative grid snap-x gap-1",
          "grid-cols-[repeat(var(--stage-count),minmax(min-content,1fr))]",
          "-mx-4 -my-1.5 scroll-px-4 overflow-x-auto px-4 py-1.5 md:-mx-8 md:scroll-px-8 md:px-8",
        )}
      >
        {stages.map((stage) => {
          const isSelected = stage.key === selected;
          const status = statuses[stage.key];
          const skipped = status === "skipped";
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
                "flex min-h-11 cursor-pointer snap-start flex-col items-start last:snap-end gap-0.5 px-1.5 py-2 text-left transition-colors max-md:min-w-24",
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
              <span
                className={cx(
                  dense ? "text-13" : "text-14",
                  "leading-[1.3] text-balance",
                  isSelected && "font-semibold",
                )}
              >
                {stage.label}
                {/* The label's longer line when set in two, unseen: the tab is never narrower,
                    so the label never needs a third line. Semibold, as when selected. */}
                <span aria-hidden="true" className="invisible block h-0 overflow-hidden font-semibold whitespace-nowrap">
                  {widestLine(stage.label)}
                </span>
              </span>
              {skipped ? (
                <span className={cx("text-12 leading-[1.3]", isSelected && "text-on-ink/70")}>
                  <span className="sr-only">, </span>
                  Skipped
                </span>
              ) : (
                <span className="sr-only">, {SR_STATUS[status]}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
