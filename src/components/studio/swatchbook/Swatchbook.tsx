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
import {
  addItemToProject,
  attachImage,
  deleteItem,
  editItemDetails,
  moveItem,
  setSomeday,
  uploadImage,
  type ActionResult,
  type SavedItem,
} from "@/app/studio/actions";
import { isProjectDrop, isTableDrop } from "@/components/studio/StudioDnd";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import type { SwatchbookView } from "@/lib/data/studio";
import { DURATION, gsap, MOTION_QUERIES, NOTCH_EASE, useGSAP } from "@/lib/gsap";
import { Flip } from "@/lib/gsap/flip";
import { itemLabel as storedItemLabel, uploadLabel } from "@/lib/captions";
import { appendImageFacts, readImage, type ImageFacts } from "@/lib/image-prep";
import { imageProblem, settle } from "@/lib/saving";
import { filterItems, looksSimilar, type ColorCluster } from "@/lib/swatchbook";
import {
  clusterForHex,
  DEFAULT_ZOOM,
  detailTitle,
  isSomeday,
  itemLabel,
  keepChosenColors,
  matchesQuery,
  NUDGE,
  PALETTE_CARD,
  SOMEDAY_TAG,
  tableScale,
  tableSize,
  toBookItem,
  type BookItem,
  parseView,
  type SwatchView,
  viewCookie,
} from "./model";
import { CuttingTable } from "./CuttingTable";
import { SwatchbookEmpty } from "./SwatchbookEmpty";
import { SwatchbookToolbar } from "./SwatchbookToolbar";
import { SourceLine, type ItemDetailsValue } from "./ItemDetails";
import { SOMEDAY, SwatchDetail } from "./SwatchDetail";
import { SwatchFilters } from "./SwatchFilters";
import { SwatchGrid } from "./SwatchGrid";
import { DragPreview } from "./DragPreview";
import { useCutouts } from "./useCutouts";
import { usePaletteFill } from "./usePaletteFill";
import { LG, useHydrated, useMediaQuery, XL } from "./useMediaQuery";

// The Swatchbook (docs/SCREENS.md §5, docs/mockups/Swatchbook.dc.html): everything the
// student saves, as a masonry grid or laid out on the cutting table, filtered by color, tag
// and text, with the selected card's details beside it (a sheet below xl).
//
// Edits are saved to the local store with the server actions in src/app/studio/actions.ts:
// - A card moved on the cutting table: moveItem when it is let go, and 400ms after the last
//   arrow-key nudge. The card moves at once; the place is kept here (it matches the saved
//   one) and dropped again if the save fails. The palette card is not an item: its place
//   lives only in this state.
// - "Add to project" in the details: addItemToProject, or Someday (setSomeday, the "Someday"
//   tag the Someday page lists); "Take out of Someday" undoes it. The tag shows at once and
//   stays over the props until the refreshed data carries it. A card dropped on a sidebar
//   project is saved by StudioDnd.
// - "Delete from Swatchbook" in the details (or Delete / Backspace on the selected card)
//   asks first (DeleteItemConfirm, from itemDeletionPreview); once confirmed the card goes
//   at once, the selection moves to the next card, and deleteItem removes it with its links
//   and what cannot exist without it. A failed delete brings the card back.
// - "Remove background" in the details: useCutouts (a worker in this browser, then
//   saveCutout); "Restore background" undoes it.
// - An image dropped on the page: its size and colors are read in the browser (readImage,
//   three files at a time), then uploadImage saves it with them, one per file. Its card shows
//   from an object URL as soon as it is read; when the upload answers it takes the saved id
//   (keeping its place and the selection), and when the refreshed data brings the saved item,
//   that copy replaces it. A failed upload is toasted and its card removed. Cards dropped
//   while filters are on stay in view until the filters next change.
// - "Edit details" in the details: editItemDetails; "Add the picture" on a link saved without
//   one: attachImage. Both show at once and stay over the props until the refreshed data
//   carries them.
// - Pictures saved without a palette (shared, fetched from a link, or read too slowly) have
//   their colors read when the page is idle and saved with saveItemPalettes (usePaletteFill),
//   so the color filter and "Looks similar" find them.
// Every save refreshes the page's data, which is where captures from the capture sheet
// arrive too. Search parameters shared with other screens: ?q= text, ?color=8E3328 (the
// cluster holding that color, or the nearest), ?item= (preselect a card), ?view=grid|table,
// ?empty=1 (the empty state). The Grid / Cutting table choice is kept on the browser
// (VIEW_COOKIE), so a reload or the next visit opens the view the student last chose.

export interface SwatchbookInitial {
  q?: string;
  /** Hex without #. */
  color?: string;
  item?: string;
  /**
   * An explicit ?view. Without one: the student's last choice (savedView), else the cutting
   * table from lg and the grid below.
   */
  view?: SwatchView;
  empty?: boolean;
}

export interface SwatchbookProps {
  data: SwatchbookView;
  initial: SwatchbookInitial;
  /** The view the student last chose on this browser (VIEW_COOKIE), when there is one. */
  savedView?: SwatchView;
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
  return {
    q: params.get("q") ?? undefined,
    color: params.get("color") ?? undefined,
    item: params.get("item") ?? undefined,
    view: parseView(params.get("view")),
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
function initialColors(data: SwatchbookView, initial: SwatchbookInitial): ColorCluster[] {
  const cluster = clusterForHex(data.clusters, initial.color);
  return cluster ? [cluster] : [];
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

/** Ids of dropped pictures whose upload has not answered yet. Saved items have UUIDs. */
const UPLOADING = "upload-";

function isUploading(id: string): boolean {
  return id.startsWith(UPLOADING);
}

/** How long after the last arrow-key nudge a card's place is saved. */
const NUDGE_SAVE_DELAY = 400;

/** A place on the cutting table, as the table keeps it: whole px, never above or left of its corner. */
interface Place {
  x: number;
  y: number;
}

function placeAt(x: number, y: number): Place {
  return { x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) };
}

/** A card's place as moveItem saves it, with its tilt, so a card never placed before keeps it. */
interface TablePlace extends Place {
  rotation: number;
}

/** The record without `id`. */
function without<T>(record: Record<string, T>, id: string): Record<string, T> {
  if (!(id in record)) return record;
  const next = { ...record };
  delete next[id];
  return next;
}

/** The record with `from`'s entry moved to `to`. */
function renamed<T>(record: Record<string, T>, from: string, to: string): Record<string, T> {
  if (!(from in record)) return record;
  const next = without(record, from);
  next[to] = record[from];
  return next;
}

const NO_IDS: ReadonlySet<string> = new Set();

/** Whether the item has every value of the change: the refreshed data has caught up with it. */
function carries(item: BookItem, patch: Partial<BookItem>): boolean {
  return (Object.keys(patch) as (keyof BookItem)[]).every(
    (key) => JSON.stringify(item[key]) === JSON.stringify(patch[key]),
  );
}

/** A picture dropped on the page, with its size and colors when the browser could read them. */
interface DroppedImage {
  file: File;
  item: BookItem;
  facts: ImageFacts | null;
}

/** How many dropped pictures are read and saved at once: a 12 MP photo decodes to about 48 MB. */
const DROPS_AT_ONCE = 3;

/**
 * Reads a dropped picture's size and colors and makes it a card, shown from an object URL
 * until it is saved. The card has the saved item's size and palette from the start, so
 * nothing changes when the saved one arrives.
 */
async function droppedImage(file: File, index: number, at: Place): Promise<DroppedImage> {
  // A file uploadImage would refuse is not read: its card goes with the refusal.
  const facts = imageProblem(file) ? null : await readImage(file);
  const palette = facts?.palette ?? [];
  const created = new Date().toISOString();
  // Named as the saved item will be: the file name when it names the picture, else "Picture, Oct 3".
  const fileLabel = uploadLabel(file.name);
  return {
    file,
    facts,
    item: {
      id: `${UPLOADING}${Date.now()}-${index}`,
      kind: "image",
      title: null,
      note: null,
      altText: null,
      source: "upload",
      caption: fileLabel ?? "Uploaded",
      label: storedItemLabel({ title: null, source: "upload", source_label: fileLabel, created_at: created }),
      savedFrom: fileLabel ? `Uploaded, ${fileLabel}` : "Uploaded",
      sourceHref: null,
      site: null,
      color: palette[0]?.hex ?? null,
      palette,
      needsPalette: false,
      // The server puts the palette's names first in the tags; the filters read them here.
      tags: [...new Set(palette.map((color) => color.name))],
      sketch: null,
      ...tableSize(facts?.width, facts?.height),
      ...placeAt(at.x + index * 28, at.y + index * 28),
      // A slight tilt on first placement, between -2.5 and 2 degrees.
      rotation: Math.round((Math.random() * 4.5 - 2.5) * 10) / 10,
      projectIds: [],
      created_at: created,
      imageSrc: URL.createObjectURL(file),
      saving: true,
    },
  };
}

/** uploadImage's form for a dropped picture: the file, its size and colors, and its place on the table. */
function uploadForm({ file, item, facts }: DroppedImage): FormData {
  const form = new FormData();
  form.set("file", file);
  form.set("source", "upload");
  appendImageFacts(form, facts);
  form.set("x", String(item.x));
  form.set("y", String(item.y));
  form.set("rotation", String(item.rotation));
  return form;
}

export function Swatchbook({ data, initial, savedView, deviceView }: SwatchbookProps) {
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
  // The saved items, refreshed after every save (captures from the capture sheet included).
  const baseItems = useMemo(() => (initial.empty ? [] : data.items.map(toBookItem)), [data.items, initial.empty]);
  // Pictures dropped on the page, newest first, until the refreshed data brings each one.
  const [uploads, setUploads] = useState<BookItem[]>([]);
  // Places the student moved cards to: saved for items, this state only for the palette card.
  const [moved, setMoved] = useState<Record<string, Place>>({});
  // Stacking on the table: cards moved, dropped, chosen or newly arrived sit on top. A card
  // the page is opened on (?item) starts on top, so a capture just saved is not buried.
  const [front, setFront] = useState<Record<string, number>>(() => {
    const id = initialItemId(baseItems, initial);
    return id ? { [id]: 1 } : {};
  });
  // A dropped picture's first (temporary) id, by the saved id it took: the detail panel keys
  // its "Add to project" choice on it, so the choice and focus survive the change of id.
  const [firstIds, setFirstIds] = useState<Record<string, string>>({});
  // Saved changes to items ("Edit details", "Add the picture"), shown until the refreshed data
  // carries them.
  const [patches, setPatches] = useState<Record<string, Partial<BookItem>>>({});
  // Cards dropped while filters were on: they stay in view until the filters next change.
  const [pinned, setPinned] = useState<ReadonlySet<string>>(NO_IDS);
  // Items being deleted (or deleted): hidden at once, back if the delete fails.
  const [removed, setRemoved] = useState<ReadonlySet<string>>(NO_IDS);
  // The card whose delete confirm is showing.
  const [askingDeleteId, setAskingDeleteId] = useState<string | null>(null);

  // Once the data has a saved picture, its own copy takes over from the dropped one, whichever
  // arrives first: the refreshed data or the upload's answer with the saved id.
  const savedIds = useMemo(() => new Set(baseItems.map((item) => item.id)), [baseItems]);
  if (uploads.some((item) => savedIds.has(item.id))) {
    setUploads(uploads.filter((item) => !savedIds.has(item.id)));
  }

  // Items that arrive with the refreshed data while the page is open (a capture from the
  // sheet lands at the table's crowded top left) go on top of the cards already there.
  const [knownIds, setKnownIds] = useState(savedIds);
  if (knownIds !== savedIds) {
    setKnownIds(savedIds);
    const arrived = [...savedIds].filter((id) => !knownIds.has(id));
    if (arrived.length > 0) {
      setFront((current) => {
        let top = Math.max(0, ...Object.values(current));
        const next = { ...current };
        for (const id of arrived) next[id] = ++top;
        return next;
      });
    }
  }

  // Once the refreshed data carries a saved change, the data takes over again.
  const carried = Object.keys(patches).filter((id) => {
    const base = baseItems.find((item) => item.id === id);
    return base !== undefined && carries(base, patches[id]);
  });
  if (carried.length > 0) {
    setPatches((current) => {
      const next = { ...current };
      for (const id of carried) delete next[id];
      return next;
    });
  }

  const items = useMemo(
    () =>
      [...uploads, ...baseItems]
        .filter((item) => !removed.has(item.id))
        .map((item): BookItem => {
          const position = moved[item.id];
          const patch = patches[item.id];
          return position || patch ? { ...item, ...patch, ...position } : item;
        }),
    [uploads, baseItems, moved, patches, removed],
  );
  const cutouts = useCutouts(items, { nameOf: itemLabel });

  // --- View, zoom, filters, selection ------------------------------------------------------
  const [chosenView, setChosenView] = useState<SwatchView | null>(initial.view ?? savedView ?? null);
  const view: SwatchView = chosenView ?? (isLg ? "table" : "grid");
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [query, setQuery] = useState(() => initialQuery(initial));
  // The chosen colors, kept whole: a save can push a chosen color out of the book's top seven
  // (data.clusters), and the filter must not change under the student because of that.
  const [colors, setColors] = useState<ColorCluster[]>(() => initialColors(data, initial));
  const [tags, setTags] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(() => initialItemId(baseItems, initial));
  // Below xl the details open in a sheet (a preselected card opens it on arrival, below).
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [fileOver, setFileOver] = useState(false);
  // A card to bring into view (and, below xl, open in the sheet) once it is on the page: the
  // ?item the page was opened with, or one a later navigation asks for.
  const [arrival, setArrival] = useState<{ id: string | null }>(() => ({ id: selectedId }));
  // The card whose "Edit details" form is open. Another card, or none, closes it.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingFor, setEditingFor] = useState(selectedId);
  if (editingFor !== selectedId) {
    setEditingFor(selectedId);
    setEditingId(null);
  }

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
    if (item) bringToFront(item);
    setQuery(initialQuery(next));
    setColors(initialColors(data, next));
    setTags([]);
    setPinned(NO_IDS);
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

  // A chosen color follows its group in the refreshed data, even when another name now leads it.
  const activeClusters = keepChosenColors(colors, data.clusters);
  const colorIds = activeClusters.map((cluster) => cluster.id);
  // Its dot stays in the row (at the end) until the student turns it off.
  const filterClusters = [
    ...data.clusters,
    ...activeClusters.filter((chosen) => !data.clusters.some((cluster) => cluster.id === chosen.id)),
  ];
  const filtered = new Set(
    filterItems(items, { colors: activeClusters, tags })
      .filter((item) => matchesQuery(item, query))
      .map((item) => item.id),
  );
  const matched = items.filter((item) => filtered.has(item.id) || pinned.has(item.id));
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const similar = selected?.kind === "image" ? looksSimilar(selected, items) : [];
  const paletteColors = data.clusters.slice(0, 4).map(({ name, hex }) => ({ name, hex }));
  const palettePosition = moved[PALETTE_CARD.id] ?? { x: PALETTE_CARD.x, y: PALETTE_CARD.y };
  const isEmpty = items.length === 0;
  const detailOpen = selected !== null;
  const scale = tableScale(zoom);
  // Missing palettes are read when the page is idle, never while an upload or a drag is going.
  const readingColors = usePaletteFill(baseItems, dragId !== null || uploads.some((item) => item.saving));

  /** Puts a card at x, y on the table (stopped at its top and left edges) and returns the place. */
  function moveCard(id: string, x: number, y: number): Place {
    const place = placeAt(x, y);
    setMoved((current) => ({ ...current, [id]: place }));
    return place;
  }

  function bringToFront(id: string) {
    setFront((current) => ({ ...current, [id]: Math.max(0, ...Object.values(current)) + 1 }));
  }

  // --- Saving places on the table ----------------------------------------------------------
  // Nudges waiting to be saved, by item: the latest place and the timer that saves it.
  const pendingMoves = useRef(new Map<string, { place: TablePlace; timer: ReturnType<typeof setTimeout> }>());
  // Where a dropped picture was moved before its upload answered: saved once it has an id.
  const uploadPlaces = useRef(new Map<string, TablePlace>());

  function saveMove(id: string, place: TablePlace) {
    const pending = pendingMoves.current.get(id);
    if (pending) clearTimeout(pending.timer);
    pendingMoves.current.delete(id);
    if (id === PALETTE_CARD.id) return;
    if (isUploading(id)) {
      uploadPlaces.current.set(id, place);
      return;
    }
    void settle(moveItem(id, place.x, place.y, place.rotation)).then((result) => {
      if (result.ok) return;
      toast({ title: result.error });
      // Back to the last saved place, unless the card has moved again since.
      setMoved((current) =>
        current[id]?.x === place.x && current[id]?.y === place.y ? without(current, id) : current,
      );
    });
  }

  /** Saves a nudged card's place once the nudges stop. */
  function saveMoveSoon(id: string, place: TablePlace) {
    // Nothing to wait for while it uploads: its place is saved once the upload answers.
    if (isUploading(id)) {
      saveMove(id, place);
      return;
    }
    const pending = pendingMoves.current.get(id);
    if (pending) clearTimeout(pending.timer);
    const timer = setTimeout(() => saveMove(id, place), NUDGE_SAVE_DELAY);
    pendingMoves.current.set(id, { place, timer });
  }

  // Leaving the page saves the nudges still waiting.
  useEffect(() => {
    const pending = pendingMoves.current;
    return () => {
      pending.forEach(({ place, timer }, id) => {
        clearTimeout(timer);
        void settle(moveItem(id, place.x, place.y, place.rotation));
      });
      pending.clear();
    };
  }, []);

  function selectCard(id: string) {
    // A ?item the student has moved on from should not come back on a reload.
    forgetParams("item");
    // A chosen card is seen whole, whatever was laid over it.
    bringToFront(id);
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
    if (!open) setEditingId(null);
    if (open || !selectedId) return;
    const id = selectedId;
    const started = performance.now();
    const refocus = () => {
      const active = document.activeElement;
      if (!active || active === document.body) {
        nodes.current.get(id)?.focus({ preventScroll: true });
      } else if (performance.now() - started < 1000) {
        requestAnimationFrame(refocus);
      }
    };
    requestAnimationFrame(refocus);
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
  // Read out politely after each nudge (and once details are saved). The count makes a
  // repeated message a new one, so it is read again.
  const [nudged, setNudged] = useState({ text: "", count: 0 });

  function onCardKeyDown(event: KeyboardEvent<HTMLElement>, item: BookItem) {
    if ((event.key === "Delete" || event.key === "Backspace") && !event.altKey && !event.metaKey && !event.ctrlKey) {
      // The same confirm as the button in the details, opened on this card.
      event.preventDefault();
      if (item.saving) return;
      forgetParams("item");
      if (selectedId !== item.id) {
        flipIfColumnToggles(item.id);
        setSelectedId(item.id);
      }
      if (!isXl) setSheetOpen(true);
      setAskingDeleteId(item.id);
      return;
    }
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
    // The table ends at its top and left edges; moveCard stops a card there.
    const place = moveCard(item.id, item.x + arrow[0] * step, item.y + arrow[1] * step);
    const stuck = place.x === item.x && place.y === item.y;
    if (!stuck) saveMoveSoon(item.id, { ...place, rotation: item.rotation });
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
      // StudioDnd saves a card dropped on a sidebar project and confirms it with a toast.
      if (isProjectDrop(event)) return;
      // Only a card let go over the visible table moves; anywhere else it goes back.
      if (view !== "table" || !isTableDrop(event)) return;
      const item = items.find((candidate) => candidate.id === id);
      const start = id === PALETTE_CARD.id ? palettePosition : item;
      if (!start) return;
      const place = moveCard(id, start.x + event.delta.x / scale, start.y + event.delta.y / scale);
      bringToFront(id);
      if (item && (place.x !== item.x || place.y !== item.y)) saveMove(id, { ...place, rotation: item.rotation });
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
    // The choice outlasts a reload and the next visit on this browser; an explicit ?view in
    // the address would override it on a reload, so it goes.
    document.cookie = viewCookie(next);
    forgetParams("view");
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
    const cluster = filterClusters.find((candidate) => candidate.id === id);
    // From the chosen colors as the row shows them, so a group that changed its lead name
    // turns off by its new dot.
    setColors(
      activeClusters.some((chosen) => chosen.id === id)
        ? activeClusters.filter((chosen) => chosen.id !== id)
        : cluster
          ? [...activeClusters, cluster]
          : activeClusters,
    );
    setPinned(NO_IDS);
    forgetParams("color");
  }

  function toggleTag(tag: string) {
    setTags((current) => (current.includes(tag) ? current.filter((other) => other !== tag) : [...current, tag]));
    setPinned(NO_IDS);
  }

  function clearQuery() {
    setQuery("");
    setPinned(NO_IDS);
    forgetParams("q");
  }

  function clearFilters() {
    setColors([]);
    setTags([]);
    setQuery("");
    setPinned(NO_IDS);
    forgetParams("q", "color");
  }

  // --- Details: add to a project, look at a similar card -----------------------------------
  async function addTo(item: BookItem, target: string) {
    if (item.saving) {
      toast({ title: "This image is still saving. Try again in a moment." });
      return;
    }
    if (target === SOMEDAY) {
      await changeSomeday(item, true);
      return;
    }
    const project = data.projects.find((candidate) => candidate.id === target);
    if (!project) return;
    const result = await settle(addItemToProject(item.id, project.id));
    if (!result.ok) {
      toast({ title: result.error });
      return;
    }
    toast({
      title: result.value.added ? `Added to ${project.title}` : `Already in ${project.title}`,
      action: { label: "Open project", href: project.href },
    });
  }

  /** Puts an item in Someday (the tag the Someday page lists) or takes it out. */
  async function changeSomeday(item: BookItem, someday: boolean) {
    if (item.saving) {
      toast({ title: "This image is still saving. Try again in a moment." });
      return;
    }
    if (isSomeday(item) === someday) {
      toast({ title: someday ? "Already in Someday" : "Not in Someday" });
      return;
    }
    const before = item.tags;
    patchItem(item.id, { tags: someday ? [...before, SOMEDAY_TAG] : before.filter((tag) => tag !== SOMEDAY_TAG) });
    const result = await settle(setSomeday(item.id, someday));
    if (!result.ok) {
      patchItem(item.id, { tags: before });
      toast({ title: result.error });
      return;
    }
    toast(
      someday
        ? { title: "Added to Someday", action: { label: "Open Someday", href: "/studio/someday" } }
        : { title: "Taken out of Someday" },
    );
  }

  /** After the confirm: the card goes at once, then the store deletes it; a failure brings it back. */
  async function removeItem(item: BookItem) {
    if (item.saving) return;
    setAskingDeleteId(null);
    // The selection moves to the next card in view, or the details close.
    const visible = matched.filter((candidate) => candidate.id !== item.id);
    const at = matched.findIndex((candidate) => candidate.id === item.id);
    const next = visible[Math.min(Math.max(at, 0), visible.length - 1)] ?? null;
    setRemoved((current) => new Set([...current, item.id]));
    forgetParams("item");
    if (selectedId === item.id) {
      if (next && isXl) {
        setSelectedId(next.id);
      } else {
        flipIfColumnToggles(null);
        setSelectedId(null);
        setSheetOpen(false);
      }
    }
    if (next) requestAnimationFrame(() => nodes.current.get(next.id)?.focus({ preventScroll: true }));
    const result = await settle(deleteItem(item.id));
    if (!result.ok) {
      setRemoved((current) => {
        const kept = new Set(current);
        kept.delete(item.id);
        return kept;
      });
      toast({ title: result.error });
      return;
    }
    toast({ title: "Deleted from your Swatchbook" });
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

  /** Lays a saved change over an item until the refreshed data carries it. */
  function patchItem(id: string, patch: Partial<BookItem>) {
    setPatches((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }

  // Items whose "Edit details" save has been sent and not answered: their form stays open.
  const savingDetails = useRef(new Set<string>());

  /** "Edit details": answers null once saved, else the sentence for the form. */
  async function saveDetails(item: BookItem, details: ItemDetailsValue): Promise<string | null> {
    if (item.saving) return "This image is still saving. Try again in a moment.";
    savingDetails.current.add(item.id);
    const result = await settle(
      editItemDetails(item.id, {
        title: item.kind === "note" ? undefined : details.title,
        alt_text: item.kind === "image" ? details.altText : undefined,
        note: details.note,
      }),
    );
    savingDetails.current.delete(item.id);
    if (!result.ok) return result.error;
    patchItem(item.id, {
      title: result.value.title,
      altText: item.kind === "image" ? result.value.alt_text : null,
      note: result.value.note,
    });
    setNudged((current) => ({ text: "Details saved", count: current.count + 1 }));
    return null;
  }

  /** "Add the picture" on a link saved without one: the student's file becomes its picture. */
  async function attachPicture(item: BookItem, file: File) {
    const problem = imageProblem(file);
    if (problem) {
      toast({ title: problem });
      return;
    }
    const form = new FormData();
    form.set("file", file);
    appendImageFacts(form, await readImage(file));
    const result = await settle(attachImage(item.id, form));
    if (!result.ok) {
      toast({ title: result.error });
      return;
    }
    const saved = result.value;
    patchItem(item.id, {
      kind: saved.kind,
      imageSrc: saved.imageSrc,
      palette: saved.palette,
      needsPalette: saved.palette.length === 0,
      ...(saved.palette[0] ? { color: saved.palette[0].hex } : {}),
      ...tableSize(saved.width, saved.height),
    });
    toast({ title: "Added the picture" });
    // The button that was pressed went with the link's block: carry on from the title.
    requestAnimationFrame(() => (isXl ? headingRef : sheetTitleRef).current?.focus());
  }

  /**
   * The sheet's Escape cancels an edit in progress instead of closing the sheet; once its
   * save has been sent, it does neither (the form waits for the answer).
   */
  function onSheetEscape(event: globalThis.KeyboardEvent) {
    if (askingDeleteId && askingDeleteId === selectedId) {
      // Escape is "Keep it" while the delete confirm shows.
      event.preventDefault();
      setAskingDeleteId(null);
      return;
    }
    if (!editingId) return;
    event.preventDefault();
    if (!savingDetails.current.has(editingId)) setEditingId(null);
  }

  // --- Images dropped on the page ----------------------------------------------------------
  // The object URLs the dropped pictures show from, freed once their card has gone (the saved
  // copy has arrived, or the upload failed) and when the page closes.
  const objectUrls = useRef(new Set<string>());
  useEffect(() => {
    const live = new Set(uploads.map((item) => item.imageSrc));
    for (const url of objectUrls.current) {
      if (live.has(url)) continue;
      URL.revokeObjectURL(url);
      objectUrls.current.delete(url);
    }
  }, [uploads]);
  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  /**
   * Saves a dropped picture. When the upload answers, the card takes the saved id, keeping its
   * place, its stacking and the selection, until the refreshed data brings the saved item; a
   * failed upload's card is removed.
   */
  async function upload(dropped: DroppedImage): Promise<ActionResult<SavedItem>> {
    const tempId = dropped.item.id;
    const problem = imageProblem(dropped.file);
    const result: ActionResult<SavedItem> = problem
      ? { ok: false, error: problem }
      : await settle(uploadImage(uploadForm(dropped)));
    const movedTo = uploadPlaces.current.get(tempId);
    uploadPlaces.current.delete(tempId);
    if (!result.ok) {
      setUploads((current) => current.filter((item) => item.id !== tempId));
      setMoved((current) => without(current, tempId));
      setSelectedId((current) => (current === tempId ? null : current));
      return result;
    }
    const savedId = result.value.id;
    setUploads((current) =>
      current.map((item) => (item.id === tempId ? { ...item, id: savedId, saving: false } : item)),
    );
    setMoved((current) => renamed(current, tempId, savedId));
    setFront((current) => renamed(current, tempId, savedId));
    setFirstIds((current) => ({ ...current, [savedId]: current[tempId] ?? tempId }));
    setPinned((current) => (current.has(tempId) ? new Set([...current].map((id) => (id === tempId ? savedId : id))) : current));
    setSelectedId((current) => (current === tempId ? savedId : current));
    // The card's id changes, so React makes it again: keep the keyboard on it.
    if (document.activeElement && document.activeElement === nodes.current.get(tempId)) refocusId.current = savedId;
    // Moved while it uploaded: save where it is now.
    if (movedTo) saveMove(savedId, movedTo);
    return result;
  }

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
    // Each card shows once its picture is read, and saves at once; a few at a time.
    const results: ActionResult<SavedItem>[] = [];
    let next = 0;
    async function work() {
      while (next < files.length) {
        const index = next++;
        const dropped = await droppedImage(files[index], index, at);
        objectUrls.current.add(dropped.item.imageSrc as string);
        setUploads((current) => [dropped.item, ...current]);
        // Seen whatever the filters say, until they next change.
        setPinned((current) => new Set([...current, dropped.item.id]));
        // New cards land on top of whatever they were dropped over.
        bringToFront(dropped.item.id);
        results.push(await upload(dropped));
      }
    }
    await Promise.all(Array.from({ length: Math.min(DROPS_AT_ONCE, files.length) }, work));

    const saved = results.flatMap((result) => (result.ok ? [result.value] : []));
    if (saved.length > 0) {
      const names = saved.length === 1 ? [...new Set(saved[0].palette.map((color) => color.name))].join(", ") : "";
      toast({ title: "Saved to Swatchbook", description: names || undefined });
    }
    const errors = new Set(results.flatMap((result) => (result.ok ? [] : [result.error])));
    errors.forEach((error) => toast({ title: error }));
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
    selectionKey: selected ? (firstIds[selected.id] ?? selected.id) : "",
    similar,
    projects: data.projects,
    onAdd: addTo,
    onSelectSimilar: showSimilar,
    editing: selected !== null && editingId === selected.id,
    onEditingChange: (open: boolean) => {
      const id = selected?.id ?? null;
      // A save that answers after another card was chosen leaves that card's form alone.
      setEditingId((current) => (open ? id : current === id ? null : current));
    },
    onSaveDetails: saveDetails,
    onAttach: attachPicture,
    readingColors: selected !== null && readingColors.has(selected.id),
    cutouts,
    onSomeday: (item: BookItem, someday: boolean) => void changeSomeday(item, someday),
    askingDelete: selected !== null && askingDeleteId === selected.id,
    onAskingDeleteChange: (asking: boolean) => {
      const id = selected?.id ?? null;
      setAskingDeleteId((current) => (asking ? id : current === id ? null : current));
    },
    onDelete: (item: BookItem) => void removeItem(item),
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
            clusters={filterClusters}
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
                  canDropOnProjects={data.projects.length > 0}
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
              description={<SourceLine item={selected} />}
              size="md"
              onEscapeKeyDown={onSheetEscape}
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
