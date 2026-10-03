"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { Tabs } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import type { SaveState } from "@/components/studio/tech-pack/autosave";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { FitLogView, FitLookView, FittingView } from "@/lib/data/fit";
import { PHOTO_VIEWS, type PhotoView } from "@/lib/fit/types";
import { focusAfterSheet } from "../range/focus-after";
import { ToolEmpty } from "../range/ToolEmpty";
import { ToolHeader } from "../range/ToolHeader";
import { FitMeasurements } from "./FitMeasurements";
import { FitNotes } from "./FitNotes";
import { TechnicalCheckPanel } from "../techcheck/TechnicalCheckPanel";
import { FitPhotoPanel } from "./FitPhotoPanel";
import { FittingSheet, type FittingSheetMode } from "./FittingSheet";
import { useMeasuredSaves } from "./useMeasuredSaves";

// The Fit Log (docs/SCREENS.md §25, docs/BRANCH_AI_PLAN.md §5.6, FitLog.dc.html): the looks
// pane with each look's number of fittings, the chosen look's two fittings side by side ("Compare
// fit 1 with" fit 2 or fit 3; the first against the latest to start, defaultComparison), their
// notes, and the points of measure against the look's tech pack, measured and saved as the
// student types (useMeasuredSaves). "Log fitting N" opens the form for the chosen look's next
// fitting.
//
// The looks are tabs (Radix Tabs, vertical): the arrow keys move between them and the panel
// follows. From xl it is the mockup's three columns (looks 180, the comparison, notes 330); from
// lg the notes move under the comparison; on phones the looks scroll in a row above it.

export interface FitLogProps {
  view: FitLogView;
}

const VIEW_OPTIONS = PHOTO_VIEWS.map((view) => ({ value: view, label: view.charAt(0).toUpperCase() + view.slice(1) }));

type SheetState = { mode: FittingSheetMode; startAt?: PhotoView; key: number } | null;

export function FitLog({ view }: FitLogProps) {
  const { project, looks, links } = view;
  const { toast } = useToast();
  const [lookNo, setLookNo] = useState<number | null>(view.initialLook);
  // The pair compared, per look, by fit number; kept valid against the fittings as they change.
  const [pairs, setPairs] = useState<Record<number, { base: number; other: number }>>({});
  const [photoView, setPhotoView] = useState<PhotoView>("front");
  // Measurements as typed this visit, per fitting and point code, over the saved ones; each
  // change saves once typing pauses.
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const measuredSaves = useMeasuredSaves((error) => toast({ title: error }));
  const [sheet, setSheet] = useState<SheetState>(null);
  const sheetKey = useRef(0);
  // A fitting just deleted: its "Edit" button goes with it, so focus moves to "Log fitting N"
  // once the sheet has closed and the page no longer shows it.
  const deletedFitting = useRef<string | null>(null);

  useEffect(() => {
    const gone = deletedFitting.current;
    if (!gone || sheet || looks.some((candidate) => candidate.fittings.some((fitting) => fitting.id === gone))) return;
    deletedFitting.current = null;
    focusAfterSheet("[data-log-fitting]");
  }, [looks, sheet]);

  const look = looks.find((candidate) => candidate.lookNo === lookNo) ?? null;
  const listRef = useRef<HTMLDivElement>(null);

  // On phones the looks scroll in a row: keep the chosen one in view.
  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>("[data-state='active']");
    if (!list || !active || list.scrollWidth <= list.clientWidth) return;
    list.scrollTo({ left: active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2 });
  }, [lookNo]);
  // A look with no fittings yet, or none chosen: the first look.
  const nextFitNo = look?.nextFitNo ?? 1;
  const logLook = look?.lookNo ?? 1;

  function openSheet(mode: FittingSheetMode, startAt?: PhotoView) {
    sheetKey.current += 1;
    setSheet({ mode, startAt, key: sheetKey.current });
  }

  function pairOf(current: FitLookView): { base: number; other: number | null } {
    const fits = current.fittings.map((fitting) => fitting.fitNo);
    const chosen = pairs[current.lookNo];
    const base = chosen && fits.includes(chosen.base) ? chosen.base : fits[0];
    const others = fits.filter((no) => no !== base);
    const other = chosen && others.includes(chosen.other) ? chosen.other : (others[others.length - 1] ?? null);
    return { base, other };
  }

  const logButton = (
    <Button
      variant="primary"
      size="md"
      icon={Plus}
      onClick={() => openSheet({ kind: "new", lookNo: logLook, fitNo: nextFitNo })}
      data-log-fitting=""
    >
      {`Log fitting ${nextFitNo}`}
    </Button>
  );

  return (
    <div className="flex flex-col xl:min-h-dvh">
      {/* With no looks the empty state offers the first fitting itself. */}
      <ToolHeader title="Fit Log" project={project} actions={looks.length > 0 ? logButton : null} ruled />

      {looks.length === 0 ? (
        <div className="flex flex-1 flex-col px-4 py-6 sm:px-5 lg:px-7">
          <ToolEmpty
            status="No looks to fit yet"
            action={
              <Button variant="primary" size="md" onClick={() => openSheet({ kind: "new", lookNo: 1, fitNo: 1 })} data-log-fitting="">
                Log fitting 1 for look 1
              </Button>
            }
            aside={
              <Link href={links.range} className="text-14 font-semibold text-indigo hover:underline touch-target">
                Plan the looks in the Range Planner
              </Link>
            }
          >
            Log each fitting of a look with its photos, what did not fit and what you changed, and compare fittings side by
            side.
          </ToolEmpty>
        </div>
      ) : (
        <Tabs.Root
          value={String(lookNo ?? looks[0].lookNo)}
          onValueChange={(value) => setLookNo(Number(value))}
          orientation="vertical"
          className="flex flex-1 flex-col lg:flex-row"
        >
          <Tabs.List
            ref={listRef}
            aria-label="Looks"
            className={cx(
              "flex shrink-0 gap-1.5 overflow-x-auto border-b border-line px-4 py-3 sm:px-5",
              "lg:w-[180px] lg:flex-col lg:overflow-visible lg:border-r lg:border-b-0 lg:p-4.5",
            )}
          >
            <span aria-hidden="true" className="hidden pb-1.5 text-14 font-semibold lg:block">
              Looks
            </span>
            {looks.map((candidate) => (
              <Tabs.Trigger
                key={candidate.lookNo}
                value={String(candidate.lookNo)}
                aria-label={`Look ${candidate.lookNo}, ${candidate.countLabel}`}
                className={cx(
                  "flex h-10 shrink-0 cursor-pointer items-center gap-3 px-2.5 text-14 whitespace-nowrap text-ink-2 transition-colors pointer-coarse:h-11",
                  "hover:bg-paper-2 hover:text-ink focus-visible:-outline-offset-2",
                  "data-[state=active]:bg-ink data-[state=active]:font-semibold data-[state=active]:text-on-ink",
                )}
              >
                {`Look ${candidate.lookNo}`}
                <span className="ml-auto font-mono text-11 font-normal">{candidate.countLabel}</span>
              </Tabs.Trigger>
            ))}
          </Tabs.List>

          {look ? (
            <Tabs.Content value={String(look.lookNo)} className="flex min-w-0 flex-1 flex-col focus-visible:-outline-offset-2 xl:flex-row">
              <LookPanel
                look={look}
                pair={pairOf(look)}
                onPair={(base, other) => setPairs((current) => ({ ...current, [look.lookNo]: { base, other } }))}
                photoView={photoView}
                onPhotoView={setPhotoView}
                drafts={drafts}
                onMeasure={(fitting, code, value) => {
                  setDrafts((current) => ({ ...current, [fitting.id]: { ...current[fitting.id], [code]: value } }));
                  measuredSaves.measure(fitting, code, value);
                }}
                saveState={measuredSaves.state}
                view={view}
                onEdit={(fittingId, startAt) => {
                  const fitting = look.fittings.find((candidate) => candidate.id === fittingId);
                  if (fitting) openSheet({ kind: "edit", lookNo: look.lookNo, fitting }, startAt);
                }}
              />
            </Tabs.Content>
          ) : null}
        </Tabs.Root>
      )}

      {sheet ? (
        <FittingSheet
          key={sheet.key}
          open
          onOpenChange={(open) => (open ? null : setSheet(null))}
          mode={sheet.mode}
          startAt={sheet.startAt}
          projectId={project.id}
          pictures={view.pictures}
          onSaved={({ fitNo, isNew }) => {
            const savedLook = sheet.mode.lookNo;
            toast({ title: isNew ? `Logged fit ${fitNo} of look ${savedLook}` : `Saved fit ${fitNo} of look ${savedLook}` });
            setLookNo(savedLook);
            if (isNew) {
              // Compare the new fitting with the first, as the page opens.
              setPairs((current) => {
                const base = looks.find((candidate) => candidate.lookNo === savedLook)?.fittings[0]?.fitNo;
                return base === undefined ? current : { ...current, [savedLook]: { base, other: fitNo } };
              });
            }
          }}
          onDeleted={(fitNo) => {
            if (sheet.mode.kind === "edit") deletedFitting.current = sheet.mode.fitting.id;
            toast({ title: `Deleted fit ${fitNo} of look ${sheet.mode.lookNo}` });
          }}
        />
      ) : null}
    </div>
  );
}

interface LookPanelProps {
  look: FitLookView;
  pair: { base: number; other: number | null };
  onPair: (base: number, other: number) => void;
  photoView: PhotoView;
  onPhotoView: (view: PhotoView) => void;
  drafts: Record<string, Record<string, string>>;
  onMeasure: (fitting: FittingView, code: string, value: string) => void;
  saveState: SaveState;
  view: FitLogView;
  onEdit: (fittingId: string, startAt?: PhotoView) => void;
}

function LookPanel({ look, pair, onPair, photoView, onPhotoView, drafts, onMeasure, saveState, view, onEdit }: LookPanelProps) {
  const base = look.fittings.find((fitting) => fitting.fitNo === pair.base) ?? null;
  const other = pair.other === null ? null : (look.fittings.find((fitting) => fitting.fitNo === pair.other) ?? null);
  const shown = [base, other].filter((fitting) => fitting !== null).sort((a, b) => a.fitNo - b.fitNo);
  const [earlier, later] = shown;

  if (!base) {
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-4 px-4 py-5 sm:px-5 lg:px-6">
        <h2 className="font-serif text-30 leading-none">{look.title}</h2>
        {/* "Log fitting 1" is the header's action, as the mockup places it. */}
        <ToolEmpty status={`No fittings for look ${look.lookNo} yet`}>
          Log fitting 1 with the button above: the date, front, side and back photos, and what did not fit.
        </ToolEmpty>
      </div>
    );
  }

  const choices = look.fittings.filter((fitting) => fitting.fitNo !== pair.base);

  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col gap-4 px-4 py-5 sm:px-5 lg:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <h2 className="flex-1 font-serif text-30 leading-none">{look.title}</h2>
          {choices.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-13 text-ink-2">
                Compare
                <Select
                  value={String(pair.base)}
                  onChange={(event) => onPair(Number(event.target.value), pair.other ?? 0)}
                  className="w-[104px]"
                >
                  {look.fittings.map((fitting) => (
                    <option key={fitting.id} value={fitting.fitNo}>
                      {fitting.name}
                    </option>
                  ))}
                </Select>
              </label>
              <span className="text-13 text-ink-2" id={`with-${look.lookNo}`}>
                with
              </span>
              <div role="group" aria-labelledby={`with-${look.lookNo}`} className="flex flex-wrap gap-1.5">
                {choices.map((fitting) => (
                  <button
                    key={fitting.id}
                    type="button"
                    aria-pressed={fitting.fitNo === pair.other}
                    onClick={() => onPair(pair.base, fitting.fitNo)}
                    className={cx(
                      "h-10 cursor-pointer rounded-full border px-3.5 text-14 transition-colors touch-target",
                      fitting.fitNo === pair.other
                        ? "border-ink bg-ink font-semibold text-on-ink"
                        : "border-line bg-card text-ink hover:border-chalk",
                    )}
                  >
                    {fitting.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <SegmentedControl
          aria-label="Photo"
          options={VIEW_OPTIONS}
          value={photoView}
          onValueChange={onPhotoView}
          size="sm"
          className="self-start"
        />

        <div className={cx("grid gap-4", later ? "grid-cols-2" : "grid-cols-1 sm:max-w-[420px]")}>
          {shown.map((fitting) => (
            <FitPhotoPanel key={fitting.id} fitting={fitting} view={photoView} onAddPhoto={(view) => onEdit(fitting.id, view)} />
          ))}
        </div>
        {!later ? (
          <p className="text-14 text-ink-2">
            {`Log fitting ${look.nextFitNo} to compare it with ${earlier.name.toLowerCase()} side by side.`}
          </p>
        ) : null}

        <FitMeasurements
          lookNo={look.lookNo}
          spec={look.spec}
          techPack={view.techPack}
          techPackHref={view.links.techPack}
          fittings={shown}
          drafts={drafts}
          onMeasure={onMeasure}
          saveState={saveState}
          className="mt-3"
        />
        {look.spec ? (
          <TechnicalCheckPanel
            key={look.lookNo}
            id={`technical-check-${look.lookNo}`}
            projectId={view.project.id}
            subject="tech_pack"
            lookNo={look.lookNo}
            actionLabel={`Check look ${look.lookNo} against its tech pack`}
            description="Notch checks the tech pack and each fitting's measurements against the spec; the Assistant explains what is off and catches what the rules miss."
            busy={saveState === "saving"}
            className="mt-2"
          />
        ) : null}
      </div>

      <FitNotes
        before={earlier}
        after={later ?? null}
        onEdit={(id) => onEdit(id)}
        className="border-t border-line xl:w-[330px] xl:shrink-0 xl:border-t-0 xl:border-l"
      />
    </>
  );
}
