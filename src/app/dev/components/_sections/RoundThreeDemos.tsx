"use client";

import { useState, type ReactNode } from "react";
import { CraftChapter } from "@/components/portfolio/CraftChapter";
import { PdfDownloadButton } from "@/components/portfolio/PdfDownloadButton";
import { PreviewBanner } from "@/components/portfolio/PreviewBanner";
import { QrCard } from "@/components/studio/front-row/QrCard";
import { CutoutPanel } from "@/components/studio/swatchbook/CutoutPanel";
import { DeleteItemConfirm } from "@/components/studio/swatchbook/DeleteItemConfirm";
import type { BookItem } from "@/components/studio/swatchbook/model";
import type { CutoutControls, CutoutJobState } from "@/components/studio/swatchbook/useCutouts";
import { StageMenu } from "@/components/studio/workbench/StageMenu";
import { useToast } from "@/components/ui/Toast";
import type { WorkbenchStageView } from "@/lib/data/studio";
import type { CraftChapterView } from "@/lib/data/public";
import { DEFAULT_INFERENCE_MS } from "@/lib/cutout/progress";
import { COLORS } from "@/lib/mock";
import { CUTOUT_DRESS, TEST_PHOTO } from "./demo-pictures";

// Round 3's new parts on /dev/components: the public page's "Download PDF" (it makes the PDF
// in the browser, so its states show on a press), the owner's preview banner, a craft study
// as a portfolio chapter, the Front Row QR card, background removal in the Swatchbook
// details in each state, "Delete from Swatchbook" with its confirm, and a Workbench stage's
// options menu. Nothing here saves: the demos' callbacks only toast. "Edit stages" and the
// Workbench's Swatchbook picker change a real project, so they are checked on the Workbench.

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h3 className="text-15 font-semibold">{title}</h3>
        {note ? <p className="max-w-[640px] text-13 text-chalk">{note}</p> : null}
      </div>
      {children}
    </div>
  );
}

function Example({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className ?? "flex min-w-0 flex-col gap-3"}>
      <p className="text-13 text-chalk">{label}</p>
      {children}
    </div>
  );
}

// --- Craft chapter ------------------------------------------------------------------------

const CRAFT: CraftChapterView = {
  id: "demo-craft",
  anchor: "demo-craft-study",
  number: "02.1",
  label: "Craft study",
  title: "Mud-resist block printing",
  meta: "Visited Mar 14, 2026",
  artisans: "With a master printer and his family, credited as they asked.",
  steps: [
    {
      number: "01",
      title: "Preparing the resist",
      notes: "Clay, lime and gum are pounded into a paste and left overnight.",
      pictures: [{ id: "demo-step-1", src: null, color: COLORS.rawKhadi.hex, garment: null, alt: "The resist paste in a tray", width: 800, height: 600 }],
    },
    {
      number: "02",
      title: "Printing",
      notes: "The block is pressed into the paste, then onto the cloth, and the print is dusted with sawdust.",
      pictures: [
        { id: "demo-step-2a", src: null, color: COLORS.madderRed.hex, garment: null, alt: null, width: 800, height: 600 },
        { id: "demo-step-2b", src: null, color: COLORS.indigo.hex, garment: null, alt: null, width: 800, height: 600 },
      ],
    },
  ],
  tools: "Carved teak blocks, a padded printing table, natural indigo.",
  motifs: [{ name: "Dots", meaning: "As the printer told it: rain on the fields.", picture: null }],
  interventions: "I scaled the dot motif up by half for a lighter repeat.",
  after: 2,
};

// --- Background removal -------------------------------------------------------------------

/** A Swatchbook picture for the cut-out panel (no store: the panel only reads its id and name). */
function demoPicture(id: string, label: string, cutoutSrc: string | null): BookItem {
  return {
    id,
    kind: "image",
    title: label,
    note: null,
    altText: null,
    source: "upload",
    caption: "Uploaded",
    label,
    savedFrom: "Uploaded",
    sourceHref: null,
    site: null,
    color: COLORS.madderRed.hex,
    imageSrc: TEST_PHOTO,
    cutoutSrc,
    palette: [],
    needsPalette: false,
    tags: [],
    sketch: null,
    tableWidth: 200,
    tableHeight: 250,
    x: 0,
    y: 0,
    rotation: 0,
    projectIds: [],
    created_at: "2026-10-03T09:00:00.000Z",
  };
}

const CUTOUT_STATES: { label: string; job?: CutoutJobState; cutout?: boolean; ready?: boolean }[] = [
  { label: "Before the first time: the download size" },
  { label: "This browser has the tool", ready: true },
  { label: "Downloading the tool", job: { phase: "model", bytes: 56_000_000, loaded: 21_000_000, cached: false } },
  { label: "Removing the background", job: { phase: "step", step: "inference", at: 0 }, ready: true },
  { label: "Saving the cut-out", job: { phase: "saving" }, ready: true },
  {
    label: "Failed, can try again",
    job: { phase: "failed", kind: "memory", message: "Removing the background stopped. This device may be low on memory: close other tabs or apps, then try again.", canRetry: true },
  },
  { label: "Removed: restore it", cutout: true, ready: true },
];

function demoControls(job: CutoutJobState | undefined, ready: boolean, notify: (what: string) => void): CutoutControls {
  return {
    model: "isnet_fp16",
    ready,
    unsupported: null,
    expectedMs: DEFAULT_INFERENCE_MS,
    jobOf: () => job,
    cutoutOf: (item) => item.cutoutSrc ?? null,
    remove: () => notify("Remove background"),
    stop: () => notify("Stop"),
    restore: () => notify("Restore background"),
    dismiss: () => notify("Dismiss"),
  };
}

// --- Stage menu ---------------------------------------------------------------------------

const STAGE: WorkbenchStageView = {
  key: "custom-demo",
  position: 3,
  number: "03",
  label: "Dye trials",
  templateLabel: null,
  status: "current",
  statusLabel: "In progress",
  isCustom: true,
  alwaysOn: false,
  canSkip: true,
  canDelete: true,
  canMoveEarlier: true,
  canMoveLater: true,
  tools: [],
  showsPalette: false,
  techPackStage: false,
  title: null,
  body: null,
  assistantNotes: [],
  hint: "Add what this stage needs.",
  completedAt: null,
  checklist: [],
  pictures: [],
  links: [],
};

export interface RoundThreeDemosProps {
  /** The signed-in student's newest Swatchbook item, for the delete confirm; null when there is none. */
  deleteItem: BookItem | null;
}

export function RoundThreeDemos({ deleteItem }: RoundThreeDemosProps) {
  const { toast } = useToast();
  const [asking, setAsking] = useState(false);
  const notify = (what: string) => toast({ title: `${what} (a demo: nothing changed)` });

  return (
    <section aria-labelledby="round3-title" className="flex flex-col gap-12">
      <h2 id="round3-title" className="font-serif text-34">
        Portfolio pages, background removal and stages
      </h2>

      <Group
        title="Download PDF on a project page"
        note="The outline pill makes the project's PDF in the browser. While it works it reads Making PDF and ignores presses; if it fails it reads Try again, and a polite live region says what happened. These two point at a page that does not exist, so a press shows both states."
      >
        <div className="flex flex-wrap items-end gap-6">
          <Example label="Header, 44px">
            <PdfDownloadButton source={{ kind: "published", username: "dev-components", slug: "no-such-page" }} />
          </Example>
          <Example label="Phone action bar, 48px, full width" className="flex w-full max-w-[358px] min-w-0 flex-col gap-3">
            <PdfDownloadButton source={{ kind: "published", username: "dev-components", slug: "no-such-page" }} size="lg" fullWidth>
              Save PDF
            </PdfDownloadButton>
          </Example>
        </div>
      </Group>

      <Group title="Preview banner" note="Over the owner's preview of a project page, on night, never sticky.">
        <Example label="Not published yet">
          <PreviewBanner published={false} workbenchHref="/studio/workbench" liveHref={null} />
        </Example>
        <Example label="Published: links to the live page">
          <PreviewBanner published workbenchHref="/studio/workbench" liveHref="/dev" />
        </Example>
      </Group>

      <Group
        title="Craft study as a portfolio chapter"
        note="Only what the publish checks let out: consenting artisans by their credit, no placeholders, no private names."
      >
        <div className="border border-line bg-portfolio py-10">
          <CraftChapter chapter={CRAFT} />
        </div>
      </Group>

      <Group title="QR card" note="Front Row's QR code for the ?ref=qr portfolio link, drawn as SVG, saved as PNG or SVG.">
        <QrCard path="/your-username?ref=qr" className="max-w-[358px]" />
      </Group>

      <Group
        title="Background removal in the Swatchbook details"
        note="Each state of the panel. The progress tape eases towards 80 percent while the model runs, since the model reports nothing until it is done."
      >
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {CUTOUT_STATES.map(({ label, job, cutout, ready = false }) => (
            <Example key={label} label={label}>
              <div className="border border-line bg-card p-4">
                <CutoutPanel
                  item={demoPicture(`demo-${label}`, "Block print test", cutout ? CUTOUT_DRESS : null)}
                  cutouts={demoControls(job, ready, notify)}
                  cutoutSrc={cutout ? CUTOUT_DRESS : null}
                />
              </div>
            </Example>
          ))}
        </div>
      </Group>

      <Group
        title="Delete from Swatchbook"
        note="Asks the store what uses the item and lists only what applies. Shown on the signed-in student's newest item; Delete here only toasts."
      >
        {deleteItem ? (
          <div className="max-w-[420px] border border-line bg-card p-4">
            <p className="text-14 text-ink-2">{deleteItem.label}</p>
            <DeleteItemConfirm
              item={deleteItem}
              asking={asking}
              onAskingChange={setAsking}
              onDelete={() => {
                setAsking(false);
                notify("Delete");
              }}
            />
          </div>
        ) : (
          <p className="text-14 text-ink-2">Save something to the Swatchbook to see the confirm here.</p>
        )}
      </Group>

      <Group title="A stage's options on the Workbench" note="The menu beside a stage's status; adding and deleting ask in a sheet first.">
        <div className="flex items-center gap-3">
          <span className="text-15 font-semibold">03 Dye trials</span>
          <StageMenu
            stage={STAGE}
            skipped={false}
            isFinal={false}
            count={7}
            onRename={() => notify("Rename stage")}
            onMove={(direction) => notify(`Move ${direction}`)}
            onSkip={() => notify("Skip this stage")}
            onAdd={async () => {
              notify("Add a stage");
              return true;
            }}
            onDelete={async () => {
              notify("Delete this stage");
              return true;
            }}
            onEditAll={() => notify("Edit all stages")}
          />
        </div>
      </Group>
    </section>
  );
}
