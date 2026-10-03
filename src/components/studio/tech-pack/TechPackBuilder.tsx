"use client";

import Link from "next/link";
import { CircleAlert } from "lucide-react";
import { Tabs } from "radix-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveTechPack } from "@/app/studio/actions";
import { exportTechPackPdf } from "@/components/studio/pdf/exportPdf";
import { PdfExportButton } from "@/components/studio/pdf/PdfExportButton";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { TechPackView } from "@/lib/data/studio";
import { SAVE_FAILED } from "@/lib/saving";
import type { FlatCallout, TechPack } from "@/lib/types";
import { createAutosave, type SaveState } from "./autosave";
import { BomTable } from "./BomTable";
import { FlatsCanvas } from "./FlatsCanvas";
import { FLAT_DRAWINGS } from "./flats";
import { LookTitle } from "./LookTitle";
import { MeasurementTable, type PackEdit } from "./MeasurementTable";
import { startTechPack, techPackInput } from "./model";
import { TabComingSoon } from "./TabComingSoon";
import { TechPackEmpty } from "./TechPackEmpty";

// The tech pack builder (docs/SCREENS.md §10, TechPack.dc.html): the project and the look
// name, the two outputs (sharing with a factory is coming soon; "Export tech pack PDF" makes
// the PDF in the browser, src/components/studio/pdf), the section tabs, and the first tab's flats canvas
// beside the measurement chart and the bill of materials. The pack is edited in place and
// autosaves to the store (saveTechPack in src/app/studio/actions.ts) once edits pause:
// "Saving" until the store has it, then "Saved"; "Not saved" with a toast and "Try again"
// when a save fails, and it goes again on the next edit or once the browser is back online. "Start a tech pack" saves at once, and a save still waiting
// goes at once when the page is hidden or the builder closes (./autosave).
//
// From 1280 (xl) it is the mockup: it fills the viewport, the canvas takes the full height
// on the left and the tables scroll on the right. From 1024 (lg) to 1280 the sidebar leaves
// no room for a 520px canvas beside the table, so the canvas sits above the tables in one
// scrolling pane. Below 1024 the page stacks and scrolls: header, tabs, canvas, tables.

export interface TechPackBuilderProps {
  view: TechPackView;
  className?: string;
}

/** Edits save after this long without another. */
const SAVE_DELAY = 600;

const SAVE_LINE: Record<SaveState, string> = { idle: "", saving: "Saving", saved: "Saved", failed: "Not saved" };

/** What a save that never reached the store says. */

const PAD_X = "px-4 sm:px-5 lg:px-7";

const SOON_TABS: readonly { value: string; label: string; description: string }[] = [
  {
    value: "construction",
    label: "Construction",
    description: "Seam types, finishes and stitch details for each part of the garment.",
  },
  {
    value: "print",
    label: "Print placement",
    description: "Where each print sits on the pattern pieces, with the repeat size.",
  },
  {
    value: "colorways",
    label: "Colorways",
    description: "The same look in other palettes, with a swatch for each.",
  },
];

const TABS: readonly { value: string; label: string }[] = [
  { value: "flats", label: "Flats and measurements" },
  { value: "bom", label: "Bill of materials" },
  ...SOON_TABS,
];

export function TechPackBuilder({ view, className }: TechPackBuilderProps) {
  const { project } = view;
  const { toast } = useToast();
  // The pack as the student edits it. The page's later renders (after each save) bring the
  // saved copy, but this state stays the source: it may already hold newer edits.
  const [pack, setPack] = useState<TechPack | null>(view.techPack);
  // The same pack, for an edit to build on: never one from an older render.
  const packRef = useRef<TechPack | null>(view.techPack);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  // Each edit hands the autosave the whole new pack; a save sends the latest one.
  const [autosave] = useState(() =>
    createAutosave<TechPack>({
      delay: SAVE_DELAY,
      save: (latest) => saveTechPack(project.id, techPackInput(latest)),
      onState: setSaveState,
      onError: (error) => toast({ title: error }),
      fallbackError: SAVE_FAILED,
    }),
  );
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusHeading = useRef(false);

  // A save still waiting goes now when the page is hidden (another tab, the phone's home
  // screen, a reload), when the connection comes back after a save failed offline, or when
  // the builder closes. Leaving or reloading while a change has not reached the store asks
  // first (the browser's own question): a save sent as the page unloads may never arrive.
  useEffect(() => {
    function onVisibilityChange() {
      if (document.visibilityState === "hidden") autosave.flush();
    }
    function warn(event: BeforeUnloadEvent) {
      if (autosave.pending()) event.preventDefault();
    }
    window.addEventListener("pagehide", autosave.flush);
    window.addEventListener("online", autosave.flush);
    window.addEventListener("beforeunload", warn);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", autosave.flush);
      window.removeEventListener("online", autosave.flush);
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      autosave.flush();
    };
  }, [autosave]);

  // After "Start a tech pack" the button is gone: focus lands on the new look's name.
  useEffect(() => {
    if (pack && focusHeading.current) {
      focusHeading.current = false;
      headingRef.current?.focus();
    }
  }, [pack]);

  const edit: PackEdit = useCallback(
    (recipe) => {
      const current = packRef.current;
      if (!current) return;
      const next = { ...recipe(current), updated_at: new Date().toISOString() };
      packRef.current = next;
      setPack(next);
      autosave.changed(next);
    },
    [autosave],
  );

  const editCallouts = useCallback(
    (recipe: (callouts: FlatCallout[]) => FlatCallout[]) =>
      edit((current) => ({ ...current, flats: { ...current.flats, callouts: recipe(current.flats.callouts) } })),
    [edit],
  );

  function start() {
    focusHeading.current = true;
    const started = startTechPack(
      project.id,
      project.garment,
      new Date().toISOString(),
      FLAT_DRAWINGS[project.garment].measureLines,
    );
    packRef.current = started;
    setPack(started);
    autosave.changed(started, true);
  }

  function share() {
    toast({
      title: "Sharing with a factory is coming soon",
      description: "It will send a read-only link with the flats, measurements and bill of materials.",
    });
  }

  /** The PDF is drawn from the pack on screen, newer than the saved one while edits wait. */
  function exportPdf() {
    const current = packRef.current;
    if (!current) return Promise.reject(new Error("No tech pack to export"));
    return exportTechPackPdf(project.id, current);
  }

  return (
    <div className={cx("flex flex-col lg:h-dvh", className)}>
      <header
        className={cx(
          "relative flex shrink-0 flex-col gap-4 pt-5 lg:flex-row lg:items-center lg:gap-3 lg:pt-5.5",
          PAD_X,
          pack ? null : "pb-6",
        )}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Link
            href={project.href}
            className={cx(
              "self-start text-14 leading-[1.3] text-ink-2 transition-colors hover:text-ink hover:underline touch-target",
              // Clear of the save line at the top right on phones, wider with "Try again".
              saveState === "failed" ? "max-lg:pr-44" : "max-lg:pr-16",
            )}
          >
            {project.title}
          </Link>
          {pack ? (
            <LookTitle
              name={pack.look_name}
              headingRef={headingRef}
              onRename={(name) => edit((current) => ({ ...current, look_name: name }))}
            />
          ) : (
            <h1 className="font-serif text-34 leading-none md:text-40">Tech pack</h1>
          )}
        </div>
        {pack ? (
          <>
            {/* On phones it sits at the top right, level with the project link. A failed
                save offers "Try again" beside it (it also goes again once back online). */}
            <div className="flex items-center gap-2 max-lg:absolute max-lg:top-5 max-sm:right-4 sm:max-lg:right-5">
              <p
                role="status"
                className={cx(
                  "flex items-center gap-1.5 text-13 whitespace-nowrap",
                  saveState === "failed" ? "font-semibold text-ink" : "text-chalk",
                )}
              >
                {saveState === "failed" ? (
                  <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
                ) : null}
                {SAVE_LINE[saveState]}
              </p>
              {saveState === "failed" ? (
                <button
                  type="button"
                  onClick={autosave.flush}
                  className="cursor-pointer text-13 whitespace-nowrap text-ink underline underline-offset-2 hover:text-ink-2 touch-target"
                >
                  Try again
                </button>
              ) : null}
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button variant="outline" size="md" onClick={share}>
                Share with a factory
              </Button>
              <PdfExportButton label="Export tech pack PDF" variant="primary" size="md" make={exportPdf} />
            </div>
          </>
        ) : null}
      </header>

      {pack ? (
        <Tabs.Root defaultValue="flats" className="flex min-h-0 flex-1 flex-col">
          <Tabs.List
            aria-label="Tech pack sections"
            className={cx("flex shrink-0 gap-1 overflow-x-auto border-b border-line pt-3.5", PAD_X)}
          >
            {TABS.map((tab) => (
              <Tabs.Trigger
                key={tab.value}
                value={tab.value}
                className={cx(
                  "grid h-10 shrink-0 cursor-pointer items-center border-b-2 border-transparent px-3.5 text-14 whitespace-nowrap text-ink-2 transition-colors",
                  "hover:text-ink focus-visible:-outline-offset-2 pointer-coarse:h-11",
                  "data-[state=active]:border-ink data-[state=active]:font-semibold data-[state=active]:text-ink",
                )}
              >
                {/* The bold copy holds the width, so the tabs do not shift when one turns bold. */}
                <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-semibold">
                  {tab.label}
                </span>
                <span className="col-start-1 row-start-1">{tab.label}</span>
              </Tabs.Trigger>
            ))}
          </Tabs.List>

          <Tabs.Content
            value="flats"
            className={cx(
              "flex flex-col gap-6 py-5 focus-visible:-outline-offset-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:py-6",
              "xl:flex-row xl:overflow-visible",
              PAD_X,
            )}
          >
            <FlatsCanvas
              garment={project.garment}
              callouts={pack.flats.callouts}
              onCalloutsChange={editCallouts}
              className="shrink-0 xl:max-[1399px]:w-[440px] min-[1400px]:w-[520px]"
            />
            <div className="flex min-w-0 flex-col gap-5.5 xl:flex-1 xl:overflow-y-auto">
              <MeasurementTable pack={pack} onEdit={edit} />
              <BomTable bom={pack.bom} onEdit={edit} />
            </div>
          </Tabs.Content>

          <Tabs.Content
            value="bom"
            className={cx(
              "py-5 focus-visible:-outline-offset-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:py-6",
              PAD_X,
            )}
          >
            <BomTable bom={pack.bom} onEdit={edit} />
          </Tabs.Content>

          {SOON_TABS.map((tab) => (
            <Tabs.Content
              key={tab.value}
              value={tab.value}
              className={cx(
                "flex flex-col py-5 focus-visible:-outline-offset-2 lg:min-h-0 lg:flex-1 lg:py-6",
                PAD_X,
              )}
            >
              <TabComingSoon description={tab.description} />
            </Tabs.Content>
          ))}
        </Tabs.Root>
      ) : (
        <div className={cx("border-t border-line py-6", PAD_X)}>
          <TechPackEmpty projectTitle={project.title} garment={project.garment} onStart={start} />
        </div>
      )}
    </div>
  );
}
