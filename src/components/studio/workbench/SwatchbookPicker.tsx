"use client";

import Link from "next/link";
import { DragOverlay, useDndContext } from "@dnd-kit/core";
import { X } from "lucide-react";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet } from "@/components/ui/Sheet";
import { accentStyle } from "@/lib/color";
import { cx } from "@/lib/cx";
import type { PickerItemView } from "@/lib/data/studio";
import type { UUID } from "@/lib/types";
import { filterPicker, type PickerFilter } from "./picker-filter";
import { PICKER_DRAG_PREFIX, PickerFace, PickerTile } from "./PickerTile";

// "Add from Swatchbook" (docs/plans/round3/m6.md, B2.5): the student's Swatchbook, newest
// first, to put pictures into the stage on screen or anything into the project's references.
// A search field (titles, notes, tags, color names, where it came from), and "Everything" or
// "Not in this project". Each tile is a toggle; the footer adds the selection to the stage
// (pictures only: notes and links go in references) or to the references. WorkbenchProject
// adds them at once and saves (addItemsToProject), then this clears the selection. A tile
// already in the stage says so and cannot be chosen for it.
//
// Two ways in: a sheet (below xl, and with a coarse pointer), and from xl with a fine pointer
// a tray docked in the right column in place of the project's panels, whose tiles can also be
// dragged onto the stage or the references strip (useStageDrops) or a project in the sidebar.

interface PickerBodyProps {
  items: readonly PickerItemView[];
  /** The stage on screen. */
  stage: { key: string; label: string };
  /** Items in the stage on screen, the references and the whole project, as shown now. */
  inStage: ReadonlySet<string>;
  inReferences: ReadonlySet<string>;
  inProject: ReadonlySet<string>;
  /** Adds the chosen items to the stage (its key) or the references (null). */
  onAdd: (items: PickerItemView[], stage: string | null) => void;
}

export interface SwatchbookPickerProps extends PickerBodyProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The project color: the sheet sits outside the page, so it sets the accent again. */
  accentColor: string;
}

/** The sheet. Its choices and search go when it closes. */
export function SwatchbookPicker({ open, onOpenChange, accentColor, ...body }: SwatchbookPickerProps) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title="Your Swatchbook"
      description={`Choose pictures to add to ${body.stage.label}, or to the project's references.`}
    >
      <div style={accentStyle(accentColor) as CSSProperties} className="contents">
        <PickerBody {...body} mode="sheet" projectId={null} />
      </div>
    </Sheet>
  );
}

export interface SwatchbookTrayProps extends PickerBodyProps {
  projectId: UUID;
  onClose: () => void;
}

/** Room left under the tray for the floating capture button (bottom 28 + 56 tall, and a gap). */
const CLEAR_BOTTOM = 96;

/**
 * The tray, docked in the right column while it is open. It sticks 16px from the top as the
 * page scrolls, and ends above the capture button wherever it sits, so its footer stays on
 * screen. Opening it moves focus to its search; Escape or the close button closes it.
 */
export function SwatchbookTray({ projectId, onClose, ...body }: SwatchbookTrayProps) {
  const titleId = useId();
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.querySelector<HTMLInputElement>("input[type=search]")?.focus({ preventScroll: true });
    // The tray's top moves until it sticks, so its height follows it, once a frame at most.
    let frame = 0;
    const fit = () => {
      frame = 0;
      const top = Math.max(16, node.getBoundingClientRect().top);
      node.style.maxHeight = `${Math.max(360, window.innerHeight - top - CLEAR_BOTTOM)}px`;
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(fit);
    };
    fit();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <aside
      ref={ref}
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) onClose();
      }}
      className="sticky top-4 flex w-[320px] shrink-0 flex-col gap-3 self-start border border-line bg-card p-4.5 animate-rise-in"
    >
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id={titleId} className="text-16 leading-[1.3] font-semibold">
            Your Swatchbook
          </h2>
          <p className="text-13 leading-[1.45] text-ink-2">Drag onto the stage or the references, or select and add.</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close your Swatchbook"
          className="-mt-2 -mr-2 grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors touch-target hover:bg-paper-2 hover:text-ink"
        >
          <X size={18} strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      <PickerBody {...body} mode="tray" projectId={projectId} />
      <TrayDragOverlay items={body.items} />
    </aside>
  );
}

/** What follows the pointer while a tray tile is dragged: the tile at 72px. */
function TrayDragOverlay({ items }: { items: readonly PickerItemView[] }) {
  const { active } = useDndContext();
  const id = typeof active?.id === "string" && active.id.startsWith(PICKER_DRAG_PREFIX) ? active.id.slice(PICKER_DRAG_PREFIX.length) : null;
  const item = id ? items.find((candidate) => candidate.id === id) : undefined;
  // Portaled to the body, so the tray's scrolling grid and the page's transforms neither clip
  // nor offset it.
  return createPortal(
    <DragOverlay dropAnimation={null}>
      {item ? (
        <span className="relative block size-18 overflow-hidden shadow-card forced-color-adjust-none">
          <PickerFace item={item} size={72} />
        </span>
      ) : null}
    </DragOverlay>,
    document.body,
  );
}

function PickerBody({
  items,
  stage,
  inStage,
  inReferences,
  inProject,
  onAdd,
  mode,
  projectId,
}: PickerBodyProps & { mode: "sheet" | "tray"; projectId: UUID | null }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<PickerFilter>("all");
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const deferred = useDeferredValue(query);
  const lineId = useId();
  const tray = mode === "tray";

  const shown = useMemo(() => filterPicker(items, deferred, filter, inProject), [items, deferred, filter, inProject]);
  const chosen = items.filter((item) => selected.has(item.id));
  const forStage = chosen.filter((item) => item.kind === "image" && !inStage.has(item.id));
  const forReferences = chosen.filter((item) => !inReferences.has(item.id));

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function add(target: string | null) {
    const list = target === null ? chosen : forStage;
    if (list.length === 0) return;
    onAdd(chosen, target);
    setSelected(new Set());
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3 py-2">
        <p className="text-15 text-ink-2">Your Swatchbook is empty. Save a reference first.</p>
        <Button asChild variant="outline" size="sm">
          <Link href="/studio/swatchbook">Open the Swatchbook</Link>
        </Button>
      </div>
    );
  }

  const line =
    chosen.length === 0
      ? "Select pictures to add."
      : forStage.length === 0 && chosen.every((item) => item.kind !== "image")
        ? "Pictures go in stages. Notes and links go in references."
        : `${chosen.length} selected.`;

  return (
    <>
      <div className={cx("flex flex-col gap-3", !tray && "md:flex-row md:items-end")}>
        <Field label="Search your Swatchbook" className="flex-1">
          <TextInput type="search" border="line" value={query} onChange={(event) => setQuery(event.target.value)} />
        </Field>
        <SegmentedControl
          aria-label="Show"
          options={[
            { value: "all", label: "Everything" },
            { value: "outside", label: "Not in this project" },
          ]}
          value={filter}
          onValueChange={setFilter}
        />
      </div>

      {/* In the tray the tiles scroll between the search and the footer. */}
      <div className={tray ? "-mx-4.5 min-h-0 flex-1 overflow-y-auto px-4.5 py-1" : undefined}>
        {shown.length === 0 ? (
          <p className="py-6 text-15 text-ink-2">
            {deferred.trim() ? `Nothing matches “${deferred.trim()}”.` : "Everything in your Swatchbook is in this project."}
          </p>
        ) : (
          <ul aria-label="Swatchbook items" className={cx("grid grid-cols-3 gap-2.5", !tray && "sm:grid-cols-4")}>
            {shown.map((item) => (
              <PickerTile
                key={item.id}
                item={item}
                pressed={selected.has(item.id)}
                here={inStage.has(item.id)}
                hereId={`${lineId}-${item.id}`}
                onToggle={() => toggle(item.id)}
                dragProject={projectId ? { id: projectId, inProject: inProject.has(item.id) } : null}
                size={tray ? 88 : 120}
              />
            ))}
          </ul>
        )}
      </div>

      {/* Sticky at the bottom of the sheet, so the actions stay in reach while it scrolls; the
          tray's footer sits under its scrolling tiles. */}
      <div
        className={cx(
          "flex flex-col gap-2.5 border-t border-line",
          tray
            ? "-mx-4.5 px-4.5 pt-3"
            : "sticky -bottom-7 -mx-5 -mb-7 mt-auto bg-paper px-5 pt-3 pb-7 md:-bottom-6 md:-mx-6 md:-mb-6 md:px-6 md:pb-6",
        )}
      >
        <p role="status" className="text-13 text-ink-2">
          {line}
        </p>
        <div className={cx("grid grid-cols-1 gap-2", !tray && "sm:flex sm:flex-wrap")}>
          <Button variant="accent" size="md" aria-disabled={forStage.length === 0 || undefined} onClick={() => add(stage.key)}>
            {forStage.length > 0 ? `Add ${forStage.length} to ${stage.label}` : `Add to ${stage.label}`}
          </Button>
          <Button variant="outline" size="md" aria-disabled={forReferences.length === 0 || undefined} onClick={() => add(null)}>
            Add to references
          </Button>
        </div>
      </div>
    </>
  );
}
