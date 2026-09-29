"use client";

import { DragOverlay, useDndMonitor } from "@dnd-kit/core";
import { useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { isProjectDrop, isTableDrop, type ProjectDropData } from "@/components/studio/StudioDnd";
import { useCaptures } from "@/components/studio/StudioUI";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import type { SwatchbookView } from "@/lib/data/studio";
import { DURATION, gsap, MOTION_QUERIES, NOTCH_EASE, useGSAP } from "@/lib/gsap";
import { Flip } from "@/lib/gsap/flip";
import { filterItems, looksSimilar } from "@/lib/swatchbook";
import {
  clusterForHex,
  DEFAULT_ZOOM,
  matchesQuery,
  NUDGE,
  PALETTE_CARD,
  tableScale,
  toBookItem,
  type BookItem,
  type SwatchView,
} from "./model";
import { CuttingTable } from "./CuttingTable";
import { SwatchbookEmpty } from "./SwatchbookEmpty";
import { SwatchbookToolbar } from "./SwatchbookToolbar";
import { detailSource, detailTitle, SOMEDAY, SwatchDetail } from "./SwatchDetail";
import { SwatchFilters } from "./SwatchFilters";
import { SwatchGrid } from "./SwatchGrid";
import { DragPreview } from "./DragPreview";
import { LG, useHydrated, useMediaQuery, XL } from "./useMediaQuery";

// The Swatchbook (docs/SCREENS.md §5, docs/mockups/Swatchbook.dc.html): everything the
// student saves, as a masonry grid or laid out on the cutting table, filtered by color, tag
// and text, with the selected card's details beside it (a sheet below xl).
//
// Edits (a moved card, an item added to a project, an image dropped on the page) live in this
// component's state until the tables exist (M5, M6). Search parameters shared with other
// screens: ?q= text, ?color=8E3328 (the cluster holding that color, or the nearest), ?item=
// (preselect a card), ?view=grid|table, ?empty=1 (the empty state).

export interface SwatchbookInitial {
  q?: string;
  /** Hex without #. */
  color?: string;
  item?: string;
  /** An explicit ?view. Without one: the cutting table from lg, the grid below. */
  view?: SwatchView;
  empty?: boolean;
}

export interface SwatchbookProps {
  data: SwatchbookView;
  initial: SwatchbookInitial;
  /**
   * The server's guess at the default view from the request (a phone gets the grid), so the
   * first paint is already right; the browser's own width takes over once it hydrates.
   */
  deviceView: SwatchView;
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** The search parameters the Swatchbook takes from other screens (see the note above). */
const SHARED_PARAMS = ["q", "color", "item", "view"] as const;

/** Those parameters as one string, to tell when the address has changed them. */
function paramsKey(params: Pick<URLSearchParams, "get">): string {
  return SHARED_PARAMS.map((name) => params.get(name) ?? "").join("\n");
}

/** The address's parameters in the shape the page is opened with. */
function paramsInitial(params: Pick<URLSearchParams, "get">): SwatchbookInitial {
  const view = params.get("view");
  return {
    q: params.get("q") ?? undefined,
    color: params.get("color") ?? undefined,
    item: params.get("item") ?? undefined,
    view: view === "grid" || view === "table" ? view : undefined,
  };
}

/**
 * Removes shared parameters the student has just undone, so a reload does not bring them
 * back. Returns the address's parameters after that, or null when there was nothing to remove.
 */
function dropParams(...names: string[]): URLSearchParams | null {
  const url = new URL(window.location.href);
  if (!names.some((name) => url.searchParams.has(name))) return null;
  for (const name of names) url.searchParams.delete(name);
  window.history.replaceState(null, "", url);
  return url.searchParams;
}

/** The ?q search, trimmed. */
function initialQuery(initial: SwatchbookInitial): string {
  return initial.q?.trim() ?? "";
}

/** The color cluster that ?color falls in (or is nearest to), as the active color filter. */
function initialColorIds(data: SwatchbookView, initial: SwatchbookInitial): string[] {
  const cluster = clusterForHex(data.clusters, initial.color);
  return cluster ? [cluster.id] : [];
}

/** The ?item card, when it is one of the saved items. */
function initialItemId(items: readonly BookItem[], initial: SwatchbookInitial): string | null {
  return initial.item && items.some((item) => item.id === initial.item) ? initial.item : null;
}

const NUDGED: Record<string, string> = {
  ArrowLeft: "Moved left",
  ArrowRight: "Moved right",
  ArrowUp: "Moved up",
  ArrowDown: "Moved down",
};

/** Reads a dropped image's size and makes it a card, shown from an object URL. */
function imageItem(file: File, index: number, at: { x: number; y: number }): Promise<BookItem> {
  const src = URL.createObjectURL(file);
  return new Promise((resolve) => {
    const image = new Image();
    const done = (width: number, height: number) => {
      // Table cards are drawn about 180px wide; keep the picture's proportions within reason.
      const tableHeight = Math.round(Math.min(320, Math.max(120, (height / width) * 180)));
      resolve({
        id: `upload-${Date.now()}-${index}`,
        kind: "image",
        title: null,
        note: null,
        caption: "Upload",
        savedFrom: "Uploaded",
        color: null,
        palette: [],
        tags: [],
        sketch: null,
        tableWidth: 180,
        tableHeight,
        x: at.x + index * 28,
        y: at.y + index * 28,
        // A slight tilt on first placement, between -2.5 and 2 degrees.
        rotation: Math.round((Math.random() * 4.5 - 2.5) * 10) / 10,
        projectIds: [],
        created_at: new Date().toISOString(),
        imageSrc: src,
      });
    };
    image.onload = () => done(image.naturalWidth || 4, image.naturalHeight || 5);
    image.onerror = () => done(4, 5);
    image.src = src;
  });
}

export function Swatchbook({ data, initial, deviceView }: SwatchbookProps) {
  const { toast } = useToast();
  const rootRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const sheetTitleRef = useRef<HTMLSpanElement>(null);
  const nodes = useRef(new Map<string, HTMLElement>());
  const register = useCallback((id: string, node: HTMLElement | null) => {
    if (node) nodes.current.set(id, node);
    else nodes.current.delete(id);
  }, []);

  const hydrated = useHydrated();
  const isLg = useMediaQuery(LG, deviceView === "table");
  const isXl = useMediaQuery(XL, false);

  // --- Items and the student's edits -------------------------------------------------------
  // What the capture sheet saved this session comes first, so ?item= finds it too.
  const { items: captured } = useCaptures();
  const baseItems = useMemo(
    () => [...captured, ...(initial.empty ? [] : data.items.map(toBookItem))],
    [captured, data.items, initial.empty],
  );
  const [uploads, setUploads] = useState<BookItem[]>([]);
  const [moved, setMoved] = useState<Record<string, { x: number; y: number }>>({});
  const [front, setFront] = useState<Record<string, number>>({});
  const [links, setLinks] = useState<Record<string, string[]>>({});

  const items = useMemo(
    () =>
      [...uploads, ...baseItems].map((item): BookItem => {
        const position = moved[item.id];
        const added = links[item.id];
        if (!position && !added) return item;
        return {
          ...item,
          ...position,
          projectIds: added ? [...new Set([...item.projectIds, ...added])] : item.projectIds,
        };
      }),
    [uploads, baseItems, moved, links],
  );

  // --- View, zoom, filters, selection ------------------------------------------------------
  const [chosenView, setChosenView] = useState<SwatchView | null>(initial.view ?? null);
  const view: SwatchView = chosenView ?? (isLg ? "table" : "grid");
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [query, setQuery] = useState(() => initialQuery(initial));
  const [colorIds, setColorIds] = useState<string[]>(() => initialColorIds(data, initial));
  const [tags, setTags] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(() => initialItemId(baseItems, initial));
  // Below xl the details open in a sheet (a preselected card opens it on arrival, below).
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [fileOver, setFileOver] = useState(false);
  // A card to bring into view (and, below xl, open in the sheet) once it is on the page: the
  // ?item the page was opened with, or one a later navigation asks for.
  const [arrival, setArrival] = useState<{ id: string | null }>(() => ({ id: selectedId }));

  // The address can change while the page is showing: the command menu searches the
  // Swatchbook (?q=) or opens it plain, and Back and Forward move between those. When the
  // shared parameters change other than by the page's own undoing (forgetParams), the
  // filters and the selection start over from them, as on a fresh load; the table itself
  // (moved cards, dropped images, the zoom and the chosen view) is kept. The server's props
  // cannot be relied on for this: going back to an address shown before can reuse them.
  const searchParams = useSearchParams();
  const urlKey = paramsKey(searchParams);
  const [seenKey, setSeenKey] = useState(urlKey);
  // The address forgetParams has just written. The router reports it a render or two later.
  const [ownKey, setOwnKey] = useState<string | null>(null);
  if (urlKey !== seenKey) {
    setSeenKey(urlKey);
    if (urlKey === ownKey) {
      setOwnKey(null);
    } else {
      applyParams(paramsInitial(searchParams));
    }
  }

  function applyParams(next: SwatchbookInitial) {
    const item = initialItemId(baseItems, next);
    setQuery(initialQuery(next));
    setColorIds(initialColorIds(data, next));
    setTags([]);
    if (next.view) setChosenView(next.view);
    setSelectedId(item);
    setSheetOpen(false);
    setArrival({ id: item });
  }

  /** dropParams, noting the new address as the page's own doing. */
  function forgetParams(...names: string[]) {
    const params = dropParams(...names);
    if (params) setOwnKey(paramsKey(params));
  }

  const activeClusters = data.clusters.filter((cluster) => colorIds.includes(cluster.id));
  const matched = filterItems(items, { colors: activeClusters, tags }).filter((item) => matchesQuery(item, query));
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const similar = selected?.kind === "image" ? looksSimilar(selected, items) : [];
  const paletteColors = data.clusters.slice(0, 4).map(({ name, hex }) => ({ name, hex }));
  const palettePosition = moved[PALETTE_CARD.id] ?? { x: PALETTE_CARD.x, y: PALETTE_CARD.y };
  const isEmpty = items.length === 0;
  const detailOpen = selected !== null;
  const scale = tableScale(zoom);

  function moveCard(id: string, x: number, y: number) {
    setMoved((current) => ({ ...current, [id]: { x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) } }));
  }

  function bringToFront(id: string) {
    setFront((current) => ({ ...current, [id]: Math.max(0, ...Object.values(current)) + 1 }));
  }

  function link(itemId: string, target: string) {
    setLinks((current) => {
      const list = current[itemId] ?? [];
      return list.includes(target) ? current : { ...current, [itemId]: [...list, target] };
    });
  }

  function selectCard(id: string) {
    // A ?item the student has moved on from should not come back on a reload.
    forgetParams("item");
    if (isXl) {
      const next = selectedId === id ? null : id;
      flipIfColumnToggles(next);
      // The first selection opens the detail column, which narrows the canvas: keep the card
      // in view.
      if (selectedId === null) revealId.current = id;
      setSelectedId(next);
    } else {
      // Below xl a tap always shows the card's details.
      setSelectedId(id);
      setSheetOpen(true);
    }
  }

  // The sheet is opened by a card rather than by its own trigger, so on closing it has no
  // trigger to give focus back to and focus falls to the page. Once it has gone, put focus
  // back on the card (so Escape, the arrow keys and Tab carry on from there).
  function onSheetOpenChange(open: boolean) {
    setSheetOpen(open);
    if (open || !selectedId) return;
    const id = selectedId;
    const started = performance.now();
    const settle = () => {
      const active = document.activeElement;
      if (!active || active === document.body) {
        nodes.current.get(id)?.focus({ preventScroll: true });
      } else if (performance.now() - started < 1000) {
        requestAnimationFrame(settle);
      }
    };
    requestAnimationFrame(settle);
  }

  function clearSelection() {
    if (selectedId === null) return;
    flipIfColumnToggles(null);
    setSelectedId(null);
    forgetParams("item");
  }

  // --- Keyboard: nudge the selected card, Escape to let go ---------------------------------
  const refocusId = useRef<string | null>(null);
  const revealId = useRef<string | null>(null);
  // Read out politely after each nudge. The count makes a repeated message a new one, so
  // it is read again.
  const [nudged, setNudged] = useState({ text: "", count: 0 });

  function onCardKeyDown(event: KeyboardEvent<HTMLElement>, item: BookItem) {
    if (event.key === "Escape") {
      if (selectedId === item.id) {
        event.preventDefault();
        clearSelection();
      }
      return;
    }
    const arrow = ARROWS[event.key];
    if (!arrow || view !== "table" || selectedId !== item.id || event.altKey || event.metaKey || event.ctrlKey) {
      return;
    }
    event.preventDefault();
    const step = event.shiftKey ? NUDGE.large : NUDGE.step;
    const x = item.x + arrow[0] * step;
    const y = item.y + arrow[1] * step;
    // The table ends at its top and left edges; moveCard stops a card there.
    const stuck = Math.max(0, Math.round(x)) === item.x && Math.max(0, Math.round(y)) === item.y;
    moveCard(item.id, x, y);
    refocusId.current = item.id;
    setNudged((current) => ({
      text: stuck ? "At the edge of the table" : NUDGED[event.key],
      count: current.count + 1,
    }));
  }

  // A nudge can change the reading order, and React moves the card's node to its new place
  // in the DOM, which drops focus. Put it back and keep the card in view.
  useLayoutEffect(() => {
    const id = refocusId.current;
    if (!id) return;
    refocusId.current = null;
    const node = nodes.current.get(id);
    if (!node) return;
    if (document.activeElement !== node) node.focus({ preventScroll: true });
    node.scrollIntoView({ block: "nearest", inline: "nearest" });
  });

  // Once the detail column has opened beside the table, bring the selected card back into
  // view if the narrower canvas has hidden part of it.
  useLayoutEffect(() => {
    const id = revealId.current;
    if (!id) return;
    revealId.current = null;
    nodes.current
      .get(id)
      ?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: motionOk.current ? "smooth" : "auto" });
  });

  // --- Drag and drop (the shell's DndContext) ----------------------------------------------
  useDndMonitor({
    onDragStart: ({ active }) => setDragId(String(active.id)),
    onDragCancel: () => setDragId(null),
    onDragEnd: (event) => {
      setDragId(null);
      const id = String(event.active.id);
      if (isProjectDrop(event)) {
        // StudioDnd confirms with a toast; remember the link for "Add to project".
        const project = event.over?.data.current as ProjectDropData | undefined;
        if (project && id !== PALETTE_CARD.id) link(id, project.projectId);
        return;
      }
      // Only a card let go over the visible table moves; anywhere else it goes back.
      if (view !== "table" || !isTableDrop(event)) return;
      const start = id === PALETTE_CARD.id ? palettePosition : items.find((item) => item.id === id);
      if (!start) return;
      moveCard(id, start.x + event.delta.x / scale, start.y + event.delta.y / scale);
      bringToFront(id);
    },
  });

  const dragItem = dragId ? (items.find((item) => item.id === dragId) ?? null) : null;

  // --- The grid / cutting table switch (GSAP Flip) -----------------------------------------
  const motionOk = useRef(false);
  const pendingFlip = useRef<Flip.FlipState | null>(null);
  const runningFlip = useRef<gsap.core.Timeline | null>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES.motionOk, () => {
        motionOk.current = true;
        return () => {
          motionOk.current = false;
        };
      });
    },
    { scope: rootRef },
  );

  // The cards keep their identity across the views (data-flip-id): record where they are,
  // switch, then move each from there to its new place. Reduced motion switches instantly.
  // The same runs when the detail column opens or closes beside the grid.
  useGSAP(
    () => {
      const state = pendingFlip.current;
      pendingFlip.current = null;
      if (!state || !rootRef.current) return;
      runningFlip.current = Flip.from(state, {
        targets: rootRef.current.querySelectorAll("[data-flip-id]"),
        duration: 0.6,
        ease: NOTCH_EASE,
        stagger: 0.012,
        scale: true,
        onEnter: (elements) => gsap.fromTo(elements, { opacity: 0 }, { opacity: 1, duration: DURATION.base }),
      });
    },
    { dependencies: [view, detailOpen], scope: rootRef },
  );

  // From xl the detail column opens with the first selection and closes when it is let go.
  // In the grid that changes the column width, and the masonry settles differently: let the
  // cards glide to their new places too. (On the table the cards stay where they are.)
  function flipIfColumnToggles(next: string | null) {
    if (view !== "grid" || !isXl || (next === null) === (selectedId === null)) return;
    if (!motionOk.current || !rootRef.current) return;
    pendingFlip.current = Flip.getState(rootRef.current.querySelectorAll("[data-flip-id]"));
    runningFlip.current?.kill();
  }

  function changeView(next: SwatchView) {
    if (next === view) return;
    if (motionOk.current && rootRef.current) {
      // Switching back mid-flight starts from where the cards are now.
      pendingFlip.current = Flip.getState(rootRef.current.querySelectorAll("[data-flip-id]"));
      runningFlip.current?.kill();
    }
    setChosenView(next);
  }

  // --- Arriving with ?item: bring the card into view; below xl, open its details ----------
  useEffect(() => {
    const id = arrival.id;
    if (!id) return;
    nodes.current.get(id)?.scrollIntoView({ block: "center", inline: "center" });
    if (window.matchMedia(XL).matches) return;
    // After the first paint, so the sheet slides up over the page rather than arriving open.
    const frame = requestAnimationFrame(() => setSheetOpen(true));
    return () => cancelAnimationFrame(frame);
  }, [arrival]);

  // --- Filters -----------------------------------------------------------------------------
  function toggleColor(id: string) {
    setColorIds((current) => (current.includes(id) ? current.filter((other) => other !== id) : [...current, id]));
    forgetParams("color");
  }

  function toggleTag(tag: string) {
    setTags((current) => (current.includes(tag) ? current.filter((other) => other !== tag) : [...current, tag]));
  }

  function clearQuery() {
    setQuery("");
    forgetParams("q");
  }

  function clearFilters() {
    setColorIds([]);
    setTags([]);
    setQuery("");
    forgetParams("q", "color");
  }

  // --- Details: add to a project, look at a similar card -----------------------------------
  function addTo(item: BookItem, target: string) {
    if (target === SOMEDAY) {
      const already = links[item.id]?.includes(SOMEDAY);
      if (!already) link(item.id, SOMEDAY);
      toast({ title: already ? "Already in Someday" : "Added to Someday" });
      return;
    }
    const project = data.projects.find((candidate) => candidate.id === target);
    if (!project) return;
    const action = { label: "Open project", href: project.href };
    if (item.projectIds.includes(project.id)) {
      toast({ title: `Already in ${project.title}`, action });
      return;
    }
    link(item.id, project.id);
    toast({ title: `Added to ${project.title}`, action });
  }

  function showSimilar(id: string) {
    forgetParams("item");
    setSelectedId(id);
    nodes.current
      .get(id)
      ?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: motionOk.current ? "smooth" : "auto" });
    // The tile that was clicked goes away with the old card's list; carry on from the title
    // (the column's heading from xl, the sheet's title below), once it names the new card.
    requestAnimationFrame(() => (isXl ? headingRef : sheetTitleRef).current?.focus());
  }

  function skipToDetails() {
    headingRef.current?.focus();
  }

  // --- Images dropped on the page ----------------------------------------------------------
  const objectUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function hasFiles(event: DragEvent) {
    return event.dataTransfer.types.includes("Files");
  }

  function onFileDragOver(event: DragEvent<HTMLDivElement>) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    if (!fileOver) setFileOver(true);
  }

  function onFileDragLeave(event: DragEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFileOver(false);
  }

  async function onFileDrop(event: DragEvent<HTMLDivElement>) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setFileOver(false);
    const files = [...event.dataTransfer.files].filter((file) => file.type.startsWith("image/"));
    if (files.length === 0) {
      toast({ title: "Only images can be saved here", description: "Drop a photo, a scan or a screenshot." });
      return;
    }
    // On the table, the new cards land where they were dropped.
    let at = { x: 40, y: 40 };
    const layer = rootRef.current?.querySelector("[data-table-layer]");
    if (view === "table" && layer) {
      const rect = layer.getBoundingClientRect();
      at = {
        x: Math.max(0, (event.clientX - rect.left) / scale - 90),
        y: Math.max(0, (event.clientY - rect.top) / scale - 60),
      };
    }
    const added = await Promise.all(files.map((file, index) => imageItem(file, index, at)));
    objectUrls.current.push(...added.map((item) => item.imageSrc as string));
    setUploads((current) => [...added.reverse(), ...current]);
    // New cards land on top of whatever they were dropped over.
    added.forEach((item) => bringToFront(item.id));
    toast({ title: "Saved to Swatchbook" });
  }

  const dropHint = fileOver ? (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center border-2 border-dashed border-indigo"
    >
      <span className="bg-card px-3 py-1.5 text-14 text-ink">Drop to save to your Swatchbook</span>
    </div>
  ) : null;

  const noMatches =
    matched.length === 0 ? (
      <div
        className={
          view === "table"
            ? "pointer-events-none absolute inset-0 flex items-center justify-center p-6"
            : "flex justify-center py-16"
        }
      >
        <div className="pointer-events-auto flex max-w-[360px] flex-col items-center gap-4 text-center">
          <p className="text-16 text-ink-2">Nothing you have saved matches these filters.</p>
          <Button variant="quiet" size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>
      </div>
    ) : null;

  const detailProps = {
    similar,
    projects: data.projects,
    onAdd: addTo,
    onSelectSimilar: showSimilar,
  };

  // From xl, a way past the rest of the table to the details: right after the selected card
  // in the tab order, and shown only while it has focus.
  const skip =
    isXl && selected ? (
      <Button
        variant="dark"
        size="sm"
        onClick={skipToDetails}
        className="pointer-events-none whitespace-nowrap opacity-0 focus:pointer-events-auto focus:opacity-100"
      >
        Skip to details
      </Button>
    ) : null;

  return (
    <div
      ref={rootRef}
      className="flex flex-col lg:h-dvh"
      onDragOver={onFileDragOver}
      onDragLeave={onFileDragLeave}
      onDrop={onFileDrop}
    >
      <SwatchbookToolbar view={view} onViewChange={changeView} />

      {isEmpty ? (
        <SwatchbookEmpty>{dropHint}</SwatchbookEmpty>
      ) : (
        <>
          <SwatchFilters
            clusters={data.clusters}
            tags={data.tags.slice(0, 6)}
            activeColorIds={colorIds}
            activeTags={tags}
            query={query}
            total={items.length}
            matched={matched.length}
            onToggleColor={toggleColor}
            onToggleTag={toggleTag}
            onClearQuery={clearQuery}
            onClearAll={clearFilters}
          />

          <div className="flex flex-col lg:min-h-0 lg:flex-1 lg:flex-row">
            <div className="relative flex min-w-0 flex-1 flex-col lg:min-h-0">
              {view === "table" ? (
                <CuttingTable
                  items={matched}
                  palette={paletteColors.length > 0 ? { colors: paletteColors, ...palettePosition } : null}
                  selectedId={selectedId}
                  onSelect={selectCard}
                  onBackgroundClick={clearSelection}
                  onCardKeyDown={onCardKeyDown}
                  zoom={zoom}
                  onZoomChange={setZoom}
                  front={front}
                  register={register}
                  afterSelected={skip}
                  detailOpen={detailOpen}
                >
                  {noMatches}
                </CuttingTable>
              ) : (
                <SwatchGrid
                  items={matched}
                  selectedId={selectedId}
                  onSelect={selectCard}
                  onCardKeyDown={onCardKeyDown}
                  register={register}
                  afterSelected={skip}
                >
                  {noMatches}
                </SwatchGrid>
              )}
              {dropHint}
            </div>

            {/* Swatchbook.dc.html:76-107. Selecting a card opens the column (docs/SCREENS.md
                §5); until then the canvas has the full width. The bottom padding keeps "Looks
                similar" clear of the floating capture button. */}
            {selected ? (
              <aside
                aria-label="Selected item"
                className="hidden w-[340px] shrink-0 animate-fade-in flex-col gap-4 overflow-y-auto border-l border-line bg-card px-5.5 pt-5.5 pb-24 xl:flex"
              >
                <SwatchDetail item={selected} showHeading headingRef={headingRef} {...detailProps} />
              </aside>
            ) : null}
          </div>

          {selected ? (
            <Sheet
              open={hydrated && !isXl && sheetOpen}
              onOpenChange={onSheetOpenChange}
              // Focusable from script only: "Looks similar" moves focus here after switching cards.
              title={
                <span ref={sheetTitleRef} tabIndex={-1} className="outline-offset-2">
                  {detailTitle(selected)}
                </span>
              }
              description={detailSource(selected)}
              size="md"
            >
              <SwatchDetail item={selected} showHeading={false} {...detailProps} />
            </Sheet>
          ) : null}
        </>
      )}

      {/* Nudges on the cutting table, read out politely. */}
      <p className="sr-only" aria-live="polite">
        {nudged.text}
        {nudged.count % 2 === 1 ? "\u00a0" : ""}
      </p>

      {/* Portaled to the body so no transformed or scrolling ancestor clips or offsets it. */}
      {hydrated
        ? createPortal(
            <DragOverlay dropAnimation={null}>
              {dragId ? (
                <DragPreview
                  item={dragItem}
                  palette={dragId === PALETTE_CARD.id ? paletteColors : null}
                  placement={view}
                  scale={scale}
                  selected={dragId === selectedId}
                />
              ) : null}
            </DragOverlay>,
            document.body,
          )
        : null}
    </div>
  );
}
