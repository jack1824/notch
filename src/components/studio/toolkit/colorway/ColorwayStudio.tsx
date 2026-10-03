"use client";

import { ImageIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { editItemDetails, uploadImage } from "@/app/studio/actions";
import { deleteColorway, renameColorway, saveColorway } from "@/app/studio/tools/colorways/actions";
import { announceAllowance, callAssistant } from "@/components/studio/assistant/client";
import { ProjectSwitcher } from "@/components/studio/ProjectSwitcher";
import { LG, useMediaQuery } from "@/components/studio/swatchbook/useMediaQuery";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import {
  backgroundIndex,
  COLOR_COUNT,
  extractColors,
  mappingRows,
  paletteSources,
  pickTarget,
  setAllLocks,
  toggleLock,
  type ColorwayVariant,
  type PaletteSource,
  type SourceColor,
} from "@/lib/colorway";
import { cx } from "@/lib/cx";
import type { PaletteSuggestionsOutput, SuggestedPalette } from "@/lib/ai/capabilities/palette-suggestions";
import type { ColorwayStudioView, PrintOption } from "@/lib/data/colorway";
import { DURATION, gsap, MOTION_QUERIES, useGSAP } from "@/lib/gsap";
import { appendImageFacts, readImage } from "@/lib/image-prep";
import { imageProblem, settle } from "@/lib/saving";
import type { PaletteColor } from "@/lib/types";
import { ColorCountStepper } from "./ColorCountStepper";
import { ColorwayCard, distinctColors } from "./ColorwayCard";
import { ExportDialog, type ExportTab } from "./ExportDialog";
import { MappingPanel, type SaveState } from "./MappingPanel";
import {
  buildGrid,
  colorsByArea,
  COLORWAYS_PATH,
  itemPrintId,
  refillGrid,
  repeatMakerLink,
  savedElsewhere,
  savedIdOf,
  savedKey,
  savedVariants,
  signature,
  topUpGrid,
} from "./model";
import { PaletteSourceControl } from "./PaletteSourceControl";
import { PrintPicker, PrintThumb } from "./PrintPicker";
import {
  download,
  drawCover,
  drawPrint,
  EXPORT_SIDE,
  fileSlug,
  makeCanvas,
  pixelsOf,
  pngOf,
  PrintLoadError,
  readPrint,
  recolorCanvas,
  type FullPrint,
} from "./print-pixels";
import { drawSheet, loadSheetFonts } from "./sheet-draw";
import { SHEET_DPI, sheetLayout } from "./sheet-layout";

// Colorway Studio (docs/SCREENS.md §16, docs/BRANCH_AI_PLAN.md §4.2, mockup
// docs/mockups/Colorways.dc.html). The student picks a print (a repeat or a picture), the
// browser reads its colors (the engine's quantizer, src/lib/colorway), and the grid shows the
// original and six to eight colorways from the chosen palette, each recolored live on a canvas.
// The selected colorway's mapping lists every color with its target, a lock and a manual swap;
// "Regenerate unlocked" moves on every colorway with a color left unlocked. Saving puts the
// recolor on the project as a picture and records the colorway (saveColorway). Export makes
// the A3 colorway sheet or one colorway as a PNG, with the print check first.
//
// Everything about colors comes from the engine: extractColors and backgroundIndex read the
// print, paletteSources builds the select, generateColorways and regenerateUnlocked make the
// grid (through model.ts), toggleLock, setAllLocks and pickTarget edit a colorway,
// mappingRows lists it, and recolor paints it (print-pixels.ts).
//
// The grid lives here, in the page's state: generating is instant, and only "Save to project"
// writes. A saved colorway reopens on the grid, locked, when the print is read at its color
// count. On phones the selected colorway opens in a sheet.
//
// The colors are read from the print at export size, pixel for pixel (readPrint), so a flat
// print gives exactly its own colors; the cards recolor a smaller, smoothed copy. Recolored
// cards are cached by their colors, for the cards on the grid only.
//
// The palette source opens on the project's own palette (else a Swatchbook palette, else the
// student's own picks), never another project's. "Suggest palettes from my references" is the
// Assistant's palette chore (/api/ai/palette_suggestions): its palettes join the select as
// Assistant palettes for this visit, the first one is applied, and the action is logged in the
// project's AI log as a chore.

export interface ColorwayStudioProps {
  view: ColorwayStudioView;
}

type PrintState =
  | { phase: "none" }
  | { phase: "loading"; printId: string }
  | { phase: "error"; printId: string; message: string }
  | {
      phase: "ready";
      printId: string;
      /** The smoothed copy the cards show and recolor. */
      working: ImageData;
      /** The print at export size, pixel for pixel: what the colors are read from. */
      colors: ImageData;
      standIn: boolean;
      /** The most colors the print has (16 for photos). */
      maxColors: number;
      /**
       * A print of many colors (a photo or a scan, 16 and more) keeps its texture when
       * recolored; a flat print with fewer colors is painted flat.
       */
      texture: boolean;
      sources: SourceColor[];
      ground: number;
    };

/** The print drawn at export size, and which print and file it is. */
interface KeptPrint extends FullPrint {
  key: string;
}

const ORIGINAL_KEY = "original";

/**
 * Which drawing of a print a kept full-size copy is: its id, its file and, for a repeat drawn
 * from its motif, the repeat's settings, so a print saved again under the same id is redrawn.
 */
function printKeyOf(print: PrintOption): string {
  return JSON.stringify([print.id, print.src, print.repeat, print.palette]);
}

/**
 * The print at export size, kept while the student exports and saves: one print at a time (a
 * 2400 px print is about 23 MB of pixels), held by the page and let go when it closes.
 */
class KeptFullPrint {
  private kept: KeptPrint | null = null;

  get(key: string): KeptPrint | null {
    return this.kept?.key === key ? this.kept : null;
  }

  set(value: KeptPrint | null): void {
    this.kept = value;
  }
}

/** "bagru_flower-v2.png" → "bagru flower v2": a file's name as a print's title (200 characters at most). */
function printTitleOf(fileName: string): string {
  return fileName
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

function replaceQuery(projectId: string, printId: string) {
  const url = new URL(window.location.href);
  url.searchParams.set("project", projectId);
  url.searchParams.set("print", printId);
  // Without Next's own history state, so its router takes the new address (a refresh after a
  // save would otherwise write the old one back).
  window.history.replaceState(null, "", url);
}

export function ColorwayStudio({ view }: ColorwayStudioProps) {
  const { toast } = useToast();
  const desktop = useMediaQuery(LG, true);
  const { project } = view;

  const [uploaded, setUploaded] = useState<PrintOption[]>([]);
  const prints = useMemo(() => {
    const ids = new Set(view.prints.map((print) => print.id));
    return [...uploaded.filter((print) => !ids.has(print.id)), ...view.prints];
  }, [uploaded, view.prints]);
  const [printId, setPrintId] = useState<string | null>(view.printId);
  const print = prints.find((candidate) => candidate.id === printId) ?? null;

  const [state, setState] = useState<PrintState>({ phase: "none" });
  const [manual, setManual] = useState<PaletteColor[]>([]);
  const [suggested, setSuggested] = useState<SuggestedPalette[]>([]);
  const [suggesting, setSuggesting] = useState<{ status: "idle" | "working" } | { status: "problem"; message: string } | { status: "done"; cached: boolean }>({
    status: "idle",
  });
  const palettes = useMemo(
    () =>
      paletteSources({
        projects: view.palettes.projects,
        items: view.palettes.items,
        suggestions: suggested.map((palette) => palette.colors),
        manual,
        projectId: project.id,
      }),
    [view.palettes, suggested, manual, project.id],
  );
  // The project's own palette first; without one, a Swatchbook palette, else her own picks.
  const [paletteId, setPaletteId] = useState<string>(
    () =>
      palettes.find((option) => option.id === `project:${project.id}`)?.id ??
      palettes.find((option) => option.kind === "swatchbook")?.id ??
      "manual",
  );
  const palette = palettes.find((option) => option.id === paletteId) ?? palettes[0];

  const [variants, setVariants] = useState<ColorwayVariant[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>(ORIGINAL_KEY);
  const selected = variants.find((variant) => variant.key === selectedKey) ?? variants[0] ?? null;
  const [savedPalettes, setSavedPalettes] = useState<ReadonlyMap<string, PaletteColor[]>>(
    () => new Map(view.saved.map((row) => [row.id, row.palette])),
  );
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ColorwayVariant | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportTab, setExportTab] = useState<ExportTab>("sheet");
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [fullSize, setFullSize] = useState<{
    width: number;
    height: number;
  } | null>(null);

  const loadToken = useRef(0);
  const pictureCache = useRef(new Map<string, HTMLCanvasElement>());
  const [fullPrints] = useState(() => new KeptFullPrint());
  const gridRef = useRef<HTMLDivElement>(null);
  const shownKeys = useRef(new Set<string>());

  const ready = state.phase === "ready" ? state : null;
  const sources = ready?.sources ?? [];
  const ground = ready?.ground ?? 0;

  // ---------------------------------------------------------------------------------------
  // Reading the print
  // ---------------------------------------------------------------------------------------

  /** Reads the print at `count` colors and starts the grid afresh. */
  const applyCount = useCallback(
    (
      base: {
        printId: string;
        working: ImageData;
        colors: ImageData;
        standIn: boolean;
        maxColors: number;
      },
      count: number,
    ) => {
      const nextSources = extractColors(base.colors, count);
      const nextGround = Math.max(0, backgroundIndex(base.colors, nextSources));
      const saved = savedVariants(view.saved, base.printId, nextSources, nextGround);
      const grid = buildGrid(nextSources, nextGround, palette, saved);
      pictureCache.current.clear();
      setState({
        phase: "ready",
        printId: base.printId,
        working: base.working,
        colors: base.colors,
        standIn: base.standIn,
        maxColors: base.maxColors,
        texture: base.maxColors >= COLOR_COUNT.max,
        sources: nextSources,
        ground: nextGround,
      });
      setVariants(grid);
      setSelectedKey(saved[0]?.key ?? ORIGINAL_KEY);
    },
    [view.saved, palette],
  );

  const load = useCallback(
    async (target: PrintOption) => {
      const token = ++loadToken.current;
      setFullSize(null);
      setState({ phase: "loading", printId: target.id });
      try {
        const { working, colors, standIn, full } = await readPrint(target);
        if (token !== loadToken.current) return;
        fullPrints.set(full ? { ...full, key: printKeyOf(target) } : null);
        const maxColors = extractColors(colors, COLOR_COUNT.max).length;
        if (maxColors === 0) {
          setState({
            phase: "error",
            printId: target.id,
            message: "This picture is see-through all over, so it has no colors to recolor.",
          });
          setVariants([]);
          return;
        }
        const newest = view.saved.find((row) => row.printId === target.id);
        const count = Math.min(maxColors, newest?.palette.length ?? COLOR_COUNT.default);
        applyCount({ printId: target.id, working, colors, standIn, maxColors }, count);
      } catch (error) {
        if (token !== loadToken.current) return;
        setState({
          phase: "error",
          printId: target.id,
          message: error instanceof PrintLoadError ? error.message : "The print did not load.",
        });
        setVariants([]);
      }
    },
    [view.saved, applyCount, fullPrints],
  );

  // The print the page opened on, once; later prints load from the picker.
  const firstPrint = useRef(print);
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !firstPrint.current) return;
    started.current = true;
    void load(firstPrint.current);
  }, [load]);

  // The full-size print and the cached cards go with the page.
  useEffect(() => {
    const cache = pictureCache.current;
    return () => {
      fullPrints.set(null);
      cache.clear();
    };
  }, [fullPrints]);

  function choosePrint(next: PrintOption) {
    setPickerOpen(false);
    setPrintId(next.id);
    replaceQuery(project.id, next.id);
    void load(next);
  }

  async function uploadPrint(file: File) {
    const problem = imageProblem(file);
    if (problem) {
      toast({ title: problem });
      return;
    }
    setUploading(true);
    const form = new FormData();
    form.set("file", file);
    form.set("projectId", project.id);
    if (project.stage) form.set("stage", project.stage.key);
    appendImageFacts(form, await readImage(file));
    const result = await settle(uploadImage(form));
    setUploading(false);
    if (!result.ok) {
      toast({ title: result.error });
      return;
    }
    const item = result.value;
    // The print is named after its file ("Bagru flower.png"), so the picker and the colorway
    // sheet can name it; the student can rename it in the Swatchbook.
    const label = printTitleOf(file.name);
    if (label) void settle(editItemDetails(item.id, { title: label }));
    const option: PrintOption = {
      id: itemPrintId(item.id),
      kind: "item",
      itemId: item.id,
      repeatId: null,
      label: label || "Upload",
      caption: label || "Upload",
      src: item.imageSrc,
      width: item.width,
      height: item.height,
      color: item.palette[0]?.hex ?? "#E6E8E1",
      palette: item.palette,
      alt: null,
      inProject: true,
      repeat: null,
    };
    setUploaded((current) => [option, ...current]);
    toast({ title: "Print saved to the project and your Swatchbook" });
    choosePrint(option);
  }

  // ---------------------------------------------------------------------------------------
  // The grid
  // ---------------------------------------------------------------------------------------

  // The cache keeps the cards on the grid only: each regenerate brings new colors, and the
  // canvases of the ones that left would otherwise pile up.
  useEffect(() => {
    const onGrid = new Set(variants.map((variant) => signature(variant.targets)));
    for (const key of pictureCache.current.keys()) if (!onGrid.has(key)) pictureCache.current.delete(key);
  }, [variants]);

  const pictureOf = useCallback(
    (variant: ColorwayVariant): HTMLCanvasElement | null => {
      if (!ready) return null;
      const key = signature(variant.targets);
      let picture = pictureCache.current.get(key);
      if (!picture) {
        picture = recolorCanvas(ready.working, ready.sources, variant.targets, ready.texture);
        pictureCache.current.set(key, picture);
      }
      return picture;
    },
    [ready],
  );

  /**
   * The grid after regenerating with `source`: colorways keep their places, so the selection
   * stays on the same card even when regenerating gave it a new key. A card being saved stays
   * as it is, so the save finds it when it comes back.
   */
  function regrid(source: PaletteSource | undefined) {
    if (!ready) return;
    const at = variants.findIndex((variant) => variant.key === selectedKey);
    const next = refillGrid(variants, sources, ground, source, savingKey);
    setVariants(next);
    if (at >= 0 && next[at]) setSelectedKey(next[at].key);
  }

  function changePalette(id: string) {
    setPaletteId(id);
    regrid(palettes.find((option) => option.id === id));
  }

  /** "Suggest palettes from my references": the Assistant's palettes join the select and the first is applied. */
  async function suggestPalettes() {
    if (suggesting.status === "working") return;
    setSuggesting({ status: "working" });
    const reply = await callAssistant<PaletteSuggestionsOutput>("palette_suggestions", {
      projectId: project.id,
      printColors: sources.map((source) => ({ hex: source.hex })),
      request: null,
    });
    announceAllowance(reply.allowance);
    if (!reply.ok) {
      setSuggesting({ status: "problem", message: reply.message });
      return;
    }
    const named = reply.output.named.filter((palette) => palette.colors.length > 0);
    if (named.length === 0) {
      setSuggesting({ status: "problem", message: "The Assistant found no palette in your references. Try again, or pick colors yourself." });
      return;
    }
    setSuggested(named);
    setSuggesting({ status: "done", cached: reply.cached });
    // The first suggestion goes on the grid: its Assistant option, or the option that already
    // had the same colors (the select lists a palette once).
    const options = paletteSources({
      projects: view.palettes.projects,
      items: view.palettes.items,
      suggestions: named.map((palette) => palette.colors),
      manual,
      projectId: project.id,
    });
    const signatureOf = (colors: readonly { hex: string }[]) => colors.map((color) => color.hex.toUpperCase()).sort().join(",");
    const first = options.find((option) => signatureOf(option.colors) === signatureOf(named[0].colors));
    if (first) {
      setPaletteId(first.id);
      regrid(first);
    }
  }

  async function rename(variant: ColorwayVariant, name: string): Promise<boolean> {
    const id = savedIdOf(variant.key);
    if (!id) return false;
    const result = await settle(renameColorway(id, name));
    if (!result.ok) {
      toast({ title: result.error });
      return false;
    }
    setVariants((current) => current.map((candidate) => (candidate.key === variant.key ? { ...candidate, name } : candidate)));
    toast({ title: `Renamed to ${name}` });
    return true;
  }

  function changeManual(next: PaletteColor[]) {
    setManual(next);
    if (palette?.kind === "manual") regrid({ ...palette, colors: next });
  }

  const paletteEmpty = !palette || palette.colors.length === 0;
  const anyUnlocked = variants.some((variant) => !variant.original && variant.locks.some((locked) => !locked));
  const canRegenerate = ready !== null && !paletteEmpty && (anyUnlocked || variants.length < 7);

  function regenerate() {
    if (canRegenerate) regrid(palette);
  }

  function update(key: string, change: (variant: ColorwayVariant) => ColorwayVariant) {
    setVariants((current) => current.map((variant) => (variant.key === key ? change(variant) : variant)));
  }

  function select(variant: ColorwayVariant) {
    setSelectedKey(variant.key);
    if (!desktop) setPhoneOpen(true);
  }

  // The one orchestrated moment: new colorways settle into the grid (on the first read, a new
  // print or color count, and each regenerate), the rest stay still.
  // Cards are told apart by their colors: a colorway that is saved (and so renamed) or locked
  // keeps its colors and does not move again.
  const keysSignature = variants.map((variant) => signature(variant.targets)).join("|");
  useGSAP(
    () => {
      const grid = gridRef.current;
      if (!grid) return;
      const fresh: Element[] = [];
      const next = new Set<string>();
      for (const variant of variants) {
        const id = signature(variant.targets);
        next.add(id);
        if (shownKeys.current.has(id)) continue;
        const card = grid.querySelector(`[data-colorway="${CSS.escape(variant.key)}"]`);
        if (card) fresh.push(card);
      }
      // A colorway changed by hand (a lock, a swap) is not new: only whole cards that arrive move.
      const changedByHand = fresh.length === 1 && shownKeys.current.size > 0;
      shownKeys.current = next;
      if (fresh.length === 0 || changedByHand) return;
      const media = gsap.matchMedia();
      media.add(MOTION_QUERIES.motionOk, () => {
        gsap.from(fresh, {
          autoAlpha: 0,
          y: 10,
          duration: DURATION.base,
          stagger: 0.045,
          clearProps: "opacity,visibility,transform",
        });
      });
    },
    // Each new grid reverts the last one's tweens: kept, they would hold every card that ever
    // left the grid (and its canvas) in memory.
    { dependencies: [keysSignature], scope: gridRef, revertOnUpdate: true },
  );

  // ---------------------------------------------------------------------------------------
  // Saving and export
  // ---------------------------------------------------------------------------------------

  const sheetText = useMemo(
    () => ({
      title: print?.caption ?? "",
      project: project.title,
      student: view.studentName,
      meta: `${sources.length} ${sources.length === 1 ? "color" : "colors"}  |  A3`,
    }),
    [print?.caption, project.title, view.studentName, sources.length],
  );

  async function fullPrint(): Promise<FullPrint> {
    if (!print) throw new PrintLoadError("Choose a print first.");
    const key = printKeyOf(print);
    const kept = fullPrints.get(key);
    if (kept) {
      setFullSize({ width: kept.canvas.width, height: kept.canvas.height });
      return kept;
    }
    const { canvas } = await drawPrint(print, EXPORT_SIDE);
    const value: KeptPrint = { key, canvas, pixels: pixelsOf(canvas) };
    fullPrints.set(value);
    setFullSize({ width: canvas.width, height: canvas.height });
    return value;
  }

  function saveStateOf(variant: ColorwayVariant): SaveState {
    if (variant.original) return { kind: "original" };
    if (savingKey === variant.key) return { kind: "saving" };
    const id = savedIdOf(variant.key);
    const saved = id ? savedPalettes.get(id) : undefined;
    if (saved)
      return {
        kind: "saved",
        changed: signature(saved) !== signature(variant.targets),
      };
    return { kind: "new" };
  }

  async function save(variant: ColorwayVariant) {
    if (!print || !ready || savingKey) return;
    setSavingKey(variant.key);
    const targets = variant.targets;
    try {
      const { pixels } = await fullPrint();
      const blob = await pngOf(recolorCanvas(pixels, ready.sources, targets, ready.texture));
      const form = new FormData();
      form.set(
        "file",
        new File([blob], `${fileSlug(print.label, variant.name)}.png`, {
          type: "image/png",
        }),
      );
      const colorwayId = savedIdOf(variant.key);
      form.set(
        "meta",
        JSON.stringify({
          projectId: project.id,
          printItemId: print.itemId,
          repeatId: print.repeatId,
          colorwayId,
          title: `${print.label}, ${variant.name} colorway`.slice(0, 200),
          palette: targets.map((target) => ({
            name: target.name,
            hex: target.hex,
          })),
          pictureColors: colorsByArea(targets),
        }),
      );
      const result = await settle(saveColorway(form));
      if (!result.ok) {
        toast({ title: result.error });
        return;
      }
      const key = savedKey(result.value.colorwayId);
      setSavedPalettes((current) => new Map(current).set(result.value.colorwayId, targets));
      setVariants((current) =>
        current.map((candidate) => (candidate.key === variant.key ? setAllLocks({ ...candidate, key }, true) : candidate)),
      );
      setSelectedKey((current) => (current === variant.key ? key : current));
      toast({
        title: colorwayId ? `Saved the changes to ${variant.name}` : `Saved ${variant.name} to ${project.title}`,
        description: !colorwayId
          ? undefined
          : result.value.replaced
            ? `Its picture, "${result.value.itemTitle}", now shows the new colors wherever it is used.`
            : `The project has the new picture, "${result.value.itemTitle}".`,
        action: { label: "Open the project", href: result.value.workbenchHref },
      });
    } catch (error) {
      toast({
        title: error instanceof PrintLoadError ? error.message : "That did not save. Try again.",
      });
    } finally {
      setSavingKey(null);
    }
  }

  async function confirmDelete() {
    const variant = deleting;
    const id = variant ? savedIdOf(variant.key) : null;
    setDeleting(null);
    if (!variant || !id) return;
    const result = await settle(deleteColorway(id));
    if (!result.ok) {
      toast({ title: result.error });
      return;
    }
    setSavedPalettes((current) => {
      const next = new Map(current);
      next.delete(id);
      return next;
    });
    // The grid is filled back to its seven colorways; the cards there stay as they are.
    setVariants((current) =>
      topUpGrid(
        current.filter((candidate) => candidate.key !== variant.key),
        sources,
        ground,
        palette,
      ),
    );
    setSelectedKey(ORIGINAL_KEY);
    setPhoneOpen(false);
    // The deleted card and its panel are gone: focus goes to the original, first in the grid.
    requestAnimationFrame(() =>
      gridRef.current?.querySelector<HTMLElement>(`[data-colorway="${ORIGINAL_KEY}"]`)?.focus(),
    );
    toast({
      title: `Deleted ${variant.name}`,
      description: "Its picture stays in your Swatchbook.",
    });
  }

  function openExport(tab: ExportTab) {
    if (!ready) return;
    setExportTab(tab);
    setExportOpen(true);
    void fullPrint().catch(() => toast({ title: "The print did not load at full size. Try again." }));
  }

  async function downloadSingle(variant: ColorwayVariant) {
    if (!print || !ready) return;
    try {
      const { pixels } = await fullPrint();
      const blob = await pngOf(recolorCanvas(pixels, ready.sources, variant.targets, ready.texture));
      download(blob, `${fileSlug(print.label, variant.name)}.png`);
    } catch {
      toast({ title: "The file was not made. Try again." });
    }
  }

  async function downloadSheet(onSheet: ColorwayVariant[]) {
    if (!print || !ready || onSheet.length === 0) return;
    try {
      const [{ canvas: printCanvas }] = await Promise.all([fullPrint(), loadSheetFonts()]);
      const layout = sheetLayout(
        onSheet.length,
        Math.max(1, ...onSheet.map((variant) => distinctColors(variant.targets).length)),
      );
      const pxPerMm = SHEET_DPI / 25.4;
      // Every cell is the same size: the print is fitted to it once and recolored per colorway.
      const box = layout.cells[0].image;
      const base = makeCanvas(box.width * pxPerMm, box.height * pxPerMm);
      const ctx = base.getContext("2d");
      if (!ctx) throw new PrintLoadError("This browser cannot draw the sheet.");
      ctx.imageSmoothingQuality = "high";
      drawCover(ctx, printCanvas, 0, 0, base.width, base.height);
      const fitted = pixelsOf(base);
      const sheet = document.createElement("canvas");
      drawSheet(
        sheet,
        layout,
        {
          ...sheetText,
          colorways: onSheet.map((variant) => ({
            name: variant.name,
            picture: recolorCanvas(fitted, ready.sources, variant.targets, ready.texture),
            colors: distinctColors(variant.targets),
          })),
        },
        pxPerMm,
      );
      download(await pngOf(sheet, SHEET_DPI), `${fileSlug(print.label, "colorway sheet")}.png`);
      toast({ title: "Colorway sheet downloaded" });
    } catch {
      toast({ title: "The sheet was not made. Try again." });
    }
  }

  // ---------------------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------------------

  const rows = selected && ready ? mappingRows(ready.sources, selected, ready.ground) : [];
  const repeatLink =
    print?.kind === "repeat"
      ? { label: "Back to Repeat Maker", href: repeatMakerLink(view.repeatMakerHref, print.repeatId) }
      : { label: "Put a motif into repeat", href: view.repeatMakerHref };
  const otherCounts = print && ready ? savedElsewhere(view.saved, print.id, ready.sources.length) : [];

  function saveSelected() {
    if (selected) void save(selected);
  }

  const panelProps =
    selected && ready
      ? {
          variant: selected,
          rows,
          paletteColors: palette?.colors ?? [],
          save: saveStateOf(selected),
          repeatLink,
          onToggleLock: (index: number) => update(selected.key, (variant) => toggleLock(variant, index)),
          onLockAll: (locked: boolean) => update(selected.key, (variant) => setAllLocks(variant, locked)),
          onPick: (index: number, color: PaletteColor) => update(selected.key, (variant) => pickTarget(variant, index, color)),
          onSave: saveSelected,
          onDownload: () => openExport("single"),
          onDelete: () => setDeleting(selected),
          onRename: (name: string) => rename(selected, name),
          className: "flex-1",
        }
      : null;

  return (
    <div className="flex flex-col lg:h-dvh">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-5 sm:px-5 lg:flex-nowrap lg:px-7 lg:py-5.5">
        <div className="flex min-w-0 basis-full flex-col gap-1 lg:flex-1 lg:basis-auto">
          <span className="truncate text-13 text-ink-2">{print?.caption ?? view.contextLine}</span>
          <h1 className="font-serif text-40 leading-none">Colorway Studio</h1>
        </div>
        <Button
          variant="outline"
          size="md"
          className="max-sm:w-full"
          aria-disabled={!canRegenerate || undefined}
          onClick={canRegenerate ? regenerate : undefined}
        >
          Regenerate unlocked
        </Button>
        <Button
          variant="primary"
          size="md"
          className="max-sm:w-full"
          aria-disabled={!ready || undefined}
          onClick={ready ? () => openExport("sheet") : undefined}
        >
          Export colorway sheet (A3)
        </Button>
      </header>

      {print === null ? (
        <NoPrints view={view} uploading={uploading} onUpload={(file) => void uploadPrint(file)} />
      ) : (
        <div className="flex flex-col lg:min-h-0 lg:flex-1 lg:flex-row">
          <div className="flex min-w-0 flex-col gap-3.5 px-4 py-5 sm:px-5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-6 lg:py-5.5">
            <div className="flex flex-col gap-3.5 sm:flex-row sm:flex-wrap sm:items-end">
              <div className="flex flex-col gap-1.5">
                <span className="text-13 text-ink-2">Project</span>
                <ProjectSwitcher
                  projects={view.projects}
                  value={project}
                  basePath={COLORWAYS_PATH}
                  className="w-full sm:w-[240px]"
                />
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="text-13 text-ink-2">Print</span>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="flex h-11 min-w-0 cursor-pointer items-center gap-2.5 border border-ink bg-paper pr-3.5 pl-1 text-left text-15 text-ink transition-colors hover:bg-paper-2 sm:max-w-[320px]"
                >
                  <PrintThumb print={print} className="size-9 shrink-0 bg-paper-2" />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="sr-only">Print: </span>
                    {print.label}
                  </span>
                  <span className="shrink-0 text-13 font-semibold text-indigo">Change</span>
                </button>
              </div>
              <ColorCountStepper
                value={ready ? ready.sources.length : COLOR_COUNT.default}
                min={COLOR_COUNT.min}
                max={ready ? Math.min(COLOR_COUNT.max, ready.maxColors) : COLOR_COUNT.max}
                disabled={!ready || savingKey !== null}
                onChange={(count) => ready && applyCount(ready, count)}
              />
            </div>

            <PaletteSourceControl
              options={palettes}
              value={palette?.id ?? "manual"}
              onChange={changePalette}
              manual={manual}
              onAddManual={(color) => changeManual([...manual, color])}
              onRemoveManual={(hex) => changeManual(manual.filter((color) => color.hex !== hex))}
              suggest={{
                status: suggesting.status,
                message: suggesting.status === "problem" ? suggesting.message : null,
                cached: suggesting.status === "done" && suggesting.cached,
                palettes: suggested,
                onSuggest: () => void suggestPalettes(),
              }}
            />

            {ready?.standIn ? (
              <p className="flex items-start gap-2 text-13 text-ink-2">
                <ImageIcon size={16} strokeWidth={1.75} aria-hidden className="mt-px shrink-0" />
                This picture has no file yet, so its colors are shown on a stand-in motif. Upload the print itself to recolor it.
              </p>
            ) : null}
            {otherCounts.length > 0 ? (
              <p className="text-13 text-ink-2">
                {otherCounts.length === 1 ? "A saved colorway" : `${otherCounts.length} saved colorways`} of this print{" "}
                {otherCounts.length === 1 ? "uses" : "use"} another number of colors.{" "}
                <button
                  type="button"
                  onClick={() =>
                    ready && !savingKey && applyCount(ready, Math.min(ready.maxColors, otherCounts[0].palette.length))
                  }
                  className="touch-target cursor-pointer text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
                >
                  Read it at {otherCounts[0].palette.length} colors
                </button>
              </p>
            ) : null}
            {ready && paletteEmpty ? (
              <p className="text-13 text-ink-2">Add colors to make colorways from your own palette.</p>
            ) : null}

            <Grid
              state={state}
              variants={variants}
              selectedKey={selected?.key ?? null}
              pictureOf={pictureOf}
              isSaved={(variant) => saveStateOf(variant).kind === "saved"}
              onSelect={select}
              onRetry={() => print && void load(print)}
              onChoose={() => setPickerOpen(true)}
              gridRef={gridRef}
            />
          </div>

          <aside
            aria-label="Selected colorway"
            className="hidden w-[320px] shrink-0 flex-col gap-3.5 overflow-y-auto border-l border-line p-5 lg:flex"
          >
            {panelProps ? (
              <MappingPanel {...panelProps} />
            ) : (
              <p className="text-14 text-ink-2">
                {state.phase === "loading" ? "Reading the print's colors." : "Pick a colorway to see its colors."}
              </p>
            )}
          </aside>
        </div>
      )}

      {!desktop && selected ? (
        <Sheet open={phoneOpen} onOpenChange={setPhoneOpen} title={selected.name}>
          <div className="flex shrink-0 flex-col">{panelProps ? <MappingPanel {...panelProps} showHeading={false} /> : null}</div>
        </Sheet>
      ) : null}

      <PrintPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        prints={prints}
        currentId={print?.id ?? null}
        uploading={uploading}
        onChoose={choosePrint}
        onUpload={(file) => void uploadPrint(file)}
      />

      <ExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        tab={exportTab}
        onTabChange={setExportTab}
        variants={variants}
        selected={selected}
        pictureOf={pictureOf}
        fullSize={fullSize}
        content={sheetText}
        onDownloadSheet={downloadSheet}
        onDownloadSingle={downloadSingle}
      />

      <Sheet
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "this colorway"}?`}
        description="The colorway leaves the project. Its picture stays in your Swatchbook and on the project."
      >
        <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row-reverse sm:justify-start">
          <Button variant="dark" size="md" onClick={() => void confirmDelete()}>
            Delete colorway
          </Button>
          <Button variant="outline" size="md" onClick={() => setDeleting(null)}>
            Keep it
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

interface GridProps {
  state: PrintState;
  variants: readonly ColorwayVariant[];
  selectedKey: string | null;
  pictureOf: (variant: ColorwayVariant) => HTMLCanvasElement | null;
  isSaved: (variant: ColorwayVariant) => boolean;
  onSelect: (variant: ColorwayVariant) => void;
  onRetry: () => void;
  onChoose: () => void;
  gridRef: RefObject<HTMLDivElement | null>;
}

/** The colorway grid (Colorways.dc.html:47-62): four across from lg, two on phones. */
function Grid({ state, variants, selectedKey, pictureOf, isSaved, onSelect, onRetry, onChoose, gridRef }: GridProps) {
  if (state.phase === "error") {
    return (
      <div className="flex min-h-[320px] flex-1 items-center justify-center border border-line bg-canvas p-8 pattern-dots">
        <div role="alert" className="flex max-w-[420px] flex-col items-center gap-4 text-center">
          <p className="text-16 text-ink">{state.message}</p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <Button variant="outline" size="md" onClick={onRetry}>
              Try again
            </Button>
            <Button variant="quiet" size="md" onClick={onChoose}>
              Choose another print
            </Button>
          </div>
        </div>
      </div>
    );
  }
  if (state.phase !== "ready") {
    return (
      <div aria-busy="true" className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        <p className="sr-only" aria-live="polite">
          Reading the print&apos;s colors.
        </p>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} aria-hidden="true" className="flex flex-col gap-2 border border-line bg-card p-2">
            <div className="h-[120px] bg-paper-2 lg:h-[150px]" />
            <div className="h-4 w-2/3 bg-paper-2" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div ref={gridRef} role="group" aria-label="Colorways" className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
      {variants.map((variant) => (
        <ColorwayCard
          key={variant.key}
          variant={variant}
          picture={pictureOf(variant)}
          selected={variant.key === selectedKey}
          saved={isSaved(variant)}
          onSelect={() => onSelect(variant)}
        />
      ))}
    </div>
  );
}

interface NoPrintsProps {
  view: ColorwayStudioView;
  uploading: boolean;
  onUpload: (file: File) => void;
}

/** No print to recolor yet: the dotted canvas, one sentence and the two ways in. */
function NoPrints({ view, uploading, onUpload }: NoPrintsProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-1 flex-col gap-3.5 px-4 py-5 sm:px-5 lg:px-6 lg:py-5.5">
      <div className="flex flex-col gap-1.5 self-start">
        <span className="text-13 text-ink-2">Project</span>
        <ProjectSwitcher
          projects={view.projects}
          value={view.project}
          basePath={COLORWAYS_PATH}
          className="w-full sm:w-[240px]"
        />
      </div>
      <div className={cx("flex min-h-[360px] flex-1 items-center justify-center border border-line bg-canvas p-8 pattern-dots")}>
        <div className="flex max-w-[440px] flex-col items-center gap-5 text-center">
          <p className="text-18 leading-normal text-ink-2">
            Recolor a print. Upload a picture of it, or put a motif into repeat first.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onUpload(file);
            }}
          />
          <div className="flex flex-wrap justify-center gap-2.5">
            <Button variant="primary" size="md" aria-disabled={uploading || undefined} onClick={() => fileRef.current?.click()}>
              {uploading ? "Uploading the print" : "Upload a print"}
            </Button>
            <Button asChild variant="outline" size="md">
              <Link href={view.repeatMakerHref}>Open the Repeat Maker</Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
