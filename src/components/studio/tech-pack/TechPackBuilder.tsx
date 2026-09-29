"use client";

import Link from "next/link";
import { Tabs } from "radix-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { TechPackView } from "@/lib/data/studio";
import type { FlatCallout, TechPack } from "@/lib/types";
import { BomTable } from "./BomTable";
import { FlatsCanvas } from "./FlatsCanvas";
import { FLAT_DRAWINGS } from "./flats";
import { LookTitle } from "./LookTitle";
import { MeasurementTable, type PackEdit } from "./MeasurementTable";
import { startTechPack } from "./model";
import { TabComingSoon } from "./TabComingSoon";
import { TechPackEmpty } from "./TechPackEmpty";

// The tech pack builder (docs/SCREENS.md §10, TechPack.dc.html): the project and the look
// name, the two outputs (coming soon), the section tabs, and the first tab's flats canvas
// beside the measurement chart and the bill of materials. The pack is edited in place and
// autosaves: "Saving" while edits come in, "Saved" once they settle.
//
// From 1280 (xl) it is the mockup: it fills the viewport, the canvas takes the full height
// on the left and the tables scroll on the right. From 1024 (lg) to 1280 the sidebar leaves
// no room for a 520px canvas beside the table, so the canvas sits above the tables in one
// scrolling pane. Below 1024 the page stacks and scrolls: header, tabs, canvas, tables.

export interface TechPackBuilderProps {
  view: TechPackView;
  className?: string;
}

type SaveState = "idle" | "saving" | "saved";

/** Edits settle into "Saved" after this long without another. */
const SAVE_DELAY = 600;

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
  const [pack, setPack] = useState<TechPack | null>(view.techPack);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const saveTimer = useRef<number | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusHeading = useRef(false);

  useEffect(
    () => () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    },
    [],
  );

  // After "Start a tech pack" the button is gone: focus lands on the new look's name.
  useEffect(() => {
    if (pack && focusHeading.current) {
      focusHeading.current = false;
      headingRef.current?.focus();
    }
  }, [pack]);

  const markEdited = useCallback(() => {
    setSaveState("saving");
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => setSaveState("saved"), SAVE_DELAY);
  }, []);

  const edit: PackEdit = useCallback(
    (recipe) => {
      const now = new Date().toISOString();
      setPack((current) => (current ? { ...recipe(current), updated_at: now } : current));
      markEdited();
    },
    [markEdited],
  );

  const editCallouts = useCallback(
    (recipe: (callouts: FlatCallout[]) => FlatCallout[]) =>
      edit((current) => ({ ...current, flats: { ...current.flats, callouts: recipe(current.flats.callouts) } })),
    [edit],
  );

  function start() {
    focusHeading.current = true;
    setPack(
      startTechPack(project.id, project.garment, new Date().toISOString(), FLAT_DRAWINGS[project.garment].measureLines),
    );
    markEdited();
  }

  function share() {
    toast({
      title: "Sharing with a factory is coming soon",
      description: "It will send a read-only link with the flats, measurements and bill of materials.",
    });
  }

  function exportPdf() {
    toast({ title: "PDF export is coming soon", description: "It will make an A4 tech pack with every section." });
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
            className="self-start text-14 leading-[1.3] text-ink-2 transition-colors hover:text-ink hover:underline max-lg:pr-16 touch-target"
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
            {/* On phones it sits at the top right, level with the project link. */}
            <p
              role="status"
              className="text-13 whitespace-nowrap text-chalk max-lg:absolute max-lg:top-5 max-sm:right-4 sm:max-lg:right-5"
            >
              {saveState === "saving" ? "Saving" : saveState === "saved" ? "Saved" : ""}
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button variant="outline" size="md" onClick={share}>
                Share with a factory
              </Button>
              <Button variant="primary" size="md" onClick={exportPdf}>
                Export tech pack PDF
              </Button>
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
