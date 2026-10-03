"use client";

import Image from "next/image";
import Link from "next/link";
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { removeGeneratedAsset } from "@/app/studio/actions";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { MadeFromView, WorkbenchMaterialView, WorkbenchProjectView } from "@/lib/data/studio";
import { counted } from "@/lib/range/format";
import { SAVE_FAILED, settle } from "@/lib/saving";

// The Workbench's right column (Workbench.dc.html:81-98): what has been made from the
// project and its materials, the fabrics and trims logged in Fabric and trims (the first few,
// how many and what they cost, and the way into the tracker). The mockup's Collaborators
// panel waits for a collaborators record: there is nothing to list yet. The parent lays the
// panels out: a column beside the stage panel from xl, a grid under it below.
//
// A generated asset (a motion ad, a reel) has a quiet "Remove" at the end of its row. It asks
// first, in the row itself: the question, then "Remove" and "Keep", with focus on "Keep" (the
// safe stop) and Escape the same as "Keep". Confirmed, the row goes at once and the asset
// and its video file are deleted (removeGeneratedAsset, outside any transition); focus moves
// to the row that took its place, or to the panel when none is left, and a polite line says
// what was removed. If the delete fails the row comes back, focus returns to its Remove, and
// a toast says so ("Not removed. Try again.", or the server's refusal). The portfolio PDF row
// is made from the published page, so it has no Remove.

const TOOLS = {
  motionAd: "/studio/tools/motion-ad",
  generator: "/studio/tools/portfolio-generator",
} as const;

/** The motion ad tool and the generator open on the project they were reached from. */
function withProject(href: string, projectId: string): string {
  const takesProject = href === TOOLS.motionAd || href === TOOLS.generator;
  return takesProject ? `${href}?project=${encodeURIComponent(projectId)}` : href;
}

/** A row that links to its stored video (fileHref in src/lib/files.ts) rather than to a tool. */
function hasFile(asset: MadeFromView): boolean {
  return asset.href.startsWith("/api/files/");
}

/** The toast title when a removal did not reach the store (SAVE_FAILED speaks of saving). */
const REMOVE_FAILED = "Not removed. Try again.";

/** A link inside a sentence: kept on one line, so its 44px touch area (touch-target) is one box. */
const INLINE_LINK =
  "touch-target font-semibold whitespace-nowrap text-indigo underline underline-offset-2 transition-colors hover:text-indigo-hover";

// Workbench.dc.html:84-86: 8px above and below, a line on top, 14px at 1.3, 10px apart from
// lg (45px from row to row). Below lg each row is a 44px target on its own. The line sits on
// the list item, so the row's link and its Remove share it.
const ROW_ITEM = "flex items-center gap-3 border-t border-line text-14 leading-[1.3] text-ink";
const ROW = "flex min-h-11 min-w-0 flex-1 items-center justify-between gap-4 py-2 lg:min-h-0";

export interface ProjectSidePanelsProps {
  projectId: string;
  /**
   * The motion ad and the generator can open this project (one in progress). They cannot
   * open a finished project, so that gets no tool links: a link would open another project
   * instead.
   */
  toolsOpen: boolean;
  /** The project's public page, when it has one: where a finished project's PDF comes from. */
  publicHref: string | null;
  madeFrom: MadeFromView[];
  materials: WorkbenchProjectView["materials"];
}

export function ProjectSidePanels({
  projectId,
  toolsOpen,
  publicHref,
  madeFrom,
  materials,
}: ProjectSidePanelsProps) {
  const { toast } = useToast();
  /** Assets removed here, hidden over the props until the refreshed page drops them. */
  const [removed, setRemoved] = useState<ReadonlySet<string>>(() => new Set());
  /** The row asking "Remove ...?", by asset id. */
  const [confirming, setConfirming] = useState<string | null>(null);
  /** What the polite status line says about a removal. */
  const [status, setStatus] = useState("");
  const panel = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  /** Where focus goes once the list has re-rendered: a row by index after a removal, or a row's Remove after "Keep". */
  const focusNext = useRef<{ index: number } | { keep: string } | null>(null);

  function rowHref(asset: MadeFromView): string | null {
    if (toolsOpen) return withProject(asset.href, projectId);
    return asset.href === TOOLS.generator ? publicHref : null;
  }

  const left = madeFrom.filter((asset) => !removed.has(asset.id));
  // The server lists the portfolio PDF only beside a generated asset or for a published
  // project (workbenchProjectView); with the last asset removed here it goes too.
  const rows = publicHref || left.some((asset) => asset.removable) ? left : [];

  useLayoutEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    focusNext.current = null;
    if ("keep" in target) {
      list.current?.querySelector<HTMLElement>(`[data-remove="${CSS.escape(target.keep)}"]`)?.focus();
      return;
    }
    const items = list.current ? Array.from(list.current.children) : [];
    const item = items[Math.min(target.index, items.length - 1)];
    const control = item?.querySelector<HTMLElement>("a, button");
    (control ?? panel.current)?.focus();
  });

  function keep(asset: MadeFromView) {
    focusNext.current = { keep: asset.id };
    setConfirming(null);
  }

  async function remove(asset: MadeFromView, index: number) {
    focusNext.current = { index };
    setConfirming(null);
    setRemoved((current) => new Set(current).add(asset.id));
    setStatus("");
    const result = await settle(removeGeneratedAsset(asset.id));
    if (result.ok) {
      setStatus(`Removed ${asset.label}.`);
      return;
    }
    // The row comes back; focus goes back to its Remove if it is still in this panel (the
    // student has not moved on elsewhere meanwhile).
    const active = document.activeElement;
    if (active && (active === panel.current || list.current?.contains(active))) focusNext.current = { keep: asset.id };
    setRemoved((current) => {
      const next = new Set(current);
      next.delete(asset.id);
      return next;
    });
    // A removal that did not go through says so; a refusal keeps the server's own words.
    toast({ title: result.error === SAVE_FAILED ? REMOVE_FAILED : result.error, description: asset.label });
  }

  return (
    <>
      <Panel
        ref={panel}
        // Focusable from script only: where focus lands when the last row is removed.
        tabIndex={-1}
        title="Made from this project"
        titleSize={16}
        padding={18}
        gap={10}
      >
        {rows.length > 0 ? (
          <ul ref={list} className="flex flex-col lg:gap-2.5">
            {rows.map((asset, index) =>
              confirming === asset.id ? (
                <ConfirmRow
                  key={asset.id}
                  asset={asset}
                  onRemove={() => void remove(asset, index)}
                  onKeep={() => keep(asset)}
                />
              ) : (
                <AssetRow
                  key={asset.id}
                  asset={asset}
                  href={rowHref(asset)}
                  onRemove={asset.removable ? () => setConfirming(asset.id) : null}
                />
              ),
            )}
          </ul>
        ) : toolsOpen ? (
          <p className="text-14 text-ink-2">
            Nothing yet. Make a{" "}
            <Link href={withProject(TOOLS.motionAd, projectId)} className={INLINE_LINK}>
              motion ad
            </Link>{" "}
            or a{" "}
            <Link href={withProject(TOOLS.generator, projectId)} className={INLINE_LINK}>
              portfolio PDF
            </Link>{" "}
            from this project.
          </p>
        ) : (
          <p className="text-14 text-ink-2">Nothing yet. Motion ads and portfolio PDFs made from this project show here.</p>
        )}
        <p role="status" className="sr-only">
          {status}
        </p>
      </Panel>

      <Panel title="Materials" titleSize={16} padding={18} gap={10}>
        {materials.rows.length > 0 ? (
          <ul className="flex flex-col gap-2.5">
            {materials.rows.map((material) => (
              <li key={material.id} className="flex items-center gap-2.5 text-14">
                <MaterialSwatch swatch={material.swatch} />
                <span className="min-w-0 wrap-break-word">{material.label}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-14 text-ink-2">
            Nothing yet. Log each fabric and trim with its supplier, price and quantity as you source them.
          </p>
        )}
        {materials.count > 0 ? (
          <p className="text-13 text-ink-2">
            {counted(materials.count, "fabric or trim", "fabrics and trims")}
            {materials.costLabel ? (
              <>
                {", "}
                <span className="font-mono">{materials.costLabel}</span> in all
              </>
            ) : null}
          </p>
        ) : null}
        <Link
          href={materials.href}
          className="touch-target self-start text-14 font-semibold text-indigo transition-colors hover:text-indigo-hover"
        >
          {materials.count > 0 ? "Open Fabric and trims" : "Add fabrics and trims"}
        </Link>
      </Panel>
    </>
  );
}

/** A material's swatch, 32px as drawn: its photo, else its color, else a dashed empty tile. */
function MaterialSwatch({ swatch }: { swatch: WorkbenchMaterialView["swatch"] }) {
  if (!swatch || (!swatch.src && !swatch.color)) {
    return <span aria-hidden="true" className="size-8 shrink-0 border border-dashed border-line" />;
  }
  return (
    <span
      aria-hidden="true"
      className="relative size-8 shrink-0 overflow-hidden border border-line bg-paper-2 forced-color-adjust-none"
      style={swatch.src ? undefined : { backgroundColor: swatch.color ?? undefined }}
    >
      {swatch.src ? <Image src={swatch.src} alt="" fill unoptimized sizes="32px" className="object-cover" /> : null}
    </span>
  );
}

interface AssetRowProps {
  asset: MadeFromView;
  href: string | null;
  /** Asks to remove it; null for a row that cannot be removed (the portfolio PDF). */
  onRemove: (() => void) | null;
}

/** "Monsoon, Reel 10 s ... Ready", linked where it can open, with a quiet Remove after it. */
function AssetRow({ asset, href, onRemove }: AssetRowProps) {
  const content = (
    <>
      <span className={cx("min-w-0 wrap-break-word", href && "group-hover:underline group-hover:underline-offset-2")}>
        {asset.label}
      </span>
      <span className="sr-only">, </span>
      <span className={cx("shrink-0", asset.status === "Ready" ? "text-indigo" : "text-chalk")}>{asset.status}</span>
    </>
  );
  return (
    <li className={ROW_ITEM}>
      {href ? (
        <Link href={href} className={cx("group", ROW)}>
          {content}
        </Link>
      ) : (
        <div className={ROW}>{content}</div>
      )}
      {onRemove ? (
        <button
          type="button"
          data-remove={asset.id}
          aria-label={`Remove ${asset.label}`}
          onClick={onRemove}
          className="touch-target shrink-0 cursor-pointer text-13 text-ink-2 underline decoration-line underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
        >
          Remove
        </button>
      ) : null}
    </li>
  );
}

interface ConfirmRowProps {
  asset: MadeFromView;
  onRemove: () => void;
  onKeep: () => void;
}

/** The row asking before it goes: what is deleted, then "Remove" and "Keep" (focused first). */
function ConfirmRow({ asset, onRemove, onKeep }: ConfirmRowProps) {
  const questionId = useId();

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    onKeep();
  }

  // The list item stays a list item (the list keeps its count); the group inside it holds
  // the question and its two answers.
  return (
    <li className="border-t border-line pt-2.5 pb-1 text-14 leading-[1.4] text-ink">
      <div role="group" aria-labelledby={questionId} onKeyDown={onKeyDown} className="flex flex-col gap-2.5">
        <p id={questionId} className="wrap-break-word">
          Remove {asset.label} from this project?{" "}
          <span className="text-ink-2">
            {hasFile(asset) ? "Its video file is deleted too. This cannot be undone." : "This cannot be undone."}
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={onRemove}>
            Remove
          </Button>
          {/* The safe stop takes focus as the question opens. */}
          <Button variant="quiet" size="sm" autoFocus onClick={onKeep}>
            Keep
          </Button>
        </div>
      </div>
    </li>
  );
}
