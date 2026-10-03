"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  lookUsageAction,
  saveRangePlanAction,
  type RangePlanKept,
  type RangePlanSaved,
} from "@/app/studio/workbench/[projectId]/range/actions";
import { createAutosave, type SaveResult, type SaveState } from "@/components/studio/tech-pack/autosave";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import type { LookInUse, RangePlannerView } from "@/lib/data/range";
import { rangeChecks, stripFlags } from "@/lib/range/checks";
import { counted, lookList } from "@/lib/range/format";
import { addLook, emptyCell, lookPieces, lookTitle, moveLook, newRangePlan, removeLook, setCell, setLookName } from "@/lib/range/looks";
import { summarizeRange } from "@/lib/range/summary";
import type { GarmentSlot, LookRenumbering, RangeCell, RangeLook } from "@/lib/range/types";
import { SAVE_FAILED, settle } from "@/lib/saving";
import { CellEditor } from "./CellEditor";
import { NameLookSheet } from "./NameLookSheet";
import { composeSteps, keepSavedLooks, pendingSave, type LookStep } from "./pending-looks";
import { RangeCritic } from "./RangeCritic";
import { RangeGrid } from "./RangeGrid";
import { RangeStrip } from "./RangeStrip";
import { RemoveLookSheet } from "./RemoveLookSheet";
import { SaveStatus } from "./SaveStatus";
import { ToolEmpty } from "./ToolEmpty";
import { ToolHeader } from "./ToolHeader";

// The Range Planner (docs/SCREENS.md §23, docs/BRANCH_AI_PLAN.md §5.3, RangePlanner.dc.html):
// the header with "Make line-up" (its own page, coming soon) and the Range Critic's toggle,
// the grid of looks and garment slots, the summary strip, and the Range Critic panel. The
// counting and checking are the engine's (src/lib/range), run on every change.
//
// The grid is edited in place and autosaves like the tech pack builder (./autosave there):
// "Saving" until the store has it, "Saved", or "Not saved" with a toast, and the next change
// tries again. Cell edits save once they pause; adding, moving and removing a look save at
// once, with how the look numbers moved (./pending-looks), so the project's fittings and
// material quantities follow their looks. A removed look's fittings go only after the student
// says so (RemoveLookSheet), asked with what the store holds at that moment (lookUsageAction).
// If fittings were logged for it since (in another tab, on her phone), the store keeps the
// look: it comes back where it was, the toast says why, and the save goes on without it.
//
// From xl the critic is the mockup's 340px panel on the right; below it follows the strip.

export interface RangePlannerProps {
  view: RangePlannerView;
}

const SAVE_DELAY = 600;
const CRITIC_ID = "range-critic";

type Editing = { lookNo: number; slot: GarmentSlot; key: number } | null;

/** A cell with nothing in it, as an editor leaves a cell it opened and never filled. */
function isBlank(cell: RangeCell): boolean {
  return (
    cell.category.trim() === "" &&
    cell.length === null &&
    cell.color === null &&
    !cell.fabric?.trim() &&
    cell.material_id === null &&
    cell.sketch_item_id === null
  );
}

/** The cell put in place as typed: the plan cleans it (setCell) when the editor closes and on save. */
function placeCell(looks: readonly RangeLook[], lookNo: number, slot: GarmentSlot, cell: RangeCell | null): RangeLook[] {
  return looks.map((look, index) => (index === lookNo - 1 ? { ...look, cells: { ...look.cells, [slot]: cell } } : look));
}

/** A change to one cell applied to the cell as the grid holds it now, never to an older copy. */
function patchCell(looks: readonly RangeLook[], lookNo: number, slot: GarmentSlot, patch: Partial<RangeCell>): RangeLook[] {
  const cell = looks[lookNo - 1]?.cells[slot] ?? emptyCell();
  return placeCell(looks, lookNo, slot, { ...cell, ...patch });
}

/** Why looks the student removed are back in the plan. */
function keptMessage(kept: readonly number[], fittings: number): string {
  if (kept.length === 1) {
    const what = fittings === 1 ? "the fitting" : "its fittings";
    return `Look ${kept[0]} is back: it has ${counted(fittings, "fitting", "fittings")} logged in the Fit Log. Remove it again to delete ${what} with it.`;
  }
  const looks = lookList(kept);
  return `${looks.charAt(0).toUpperCase()}${looks.slice(1)} are back: they have fittings logged in the Fit Log. Remove them again to delete their fittings.`;
}

export function RangePlanner({ view }: RangePlannerProps) {
  const { project, links } = view;
  const { toast } = useToast();

  // The grid as the student edits it: the source of truth while the page is open. Later
  // renders bring the saved copy in the props, which may be older than this.
  const [looks, setLooks] = useState<RangeLook[] | null>(view.plan?.looks ?? null);
  const [saveState, setSaveState] = useState<SaveState>("idle");

  const [criticOpen, setCriticOpen] = useState(true);
  const [editing, setEditing] = useState<Editing>(null);
  const [naming, setNaming] = useState<number | null>(null);
  const [removing, setRemoving] = useState<{ lookNo: number; fittings: number; materials: number } | null>(null);
  const editKey = useRef(0);
  // Focus to move once the grid has rendered an edit (a moved or removed look).
  const afterRender = useRef<(() => void) | null>(null);

  const report = useCallback(
    (saved: RangePlanSaved) => {
      if (saved.removedFittings > 0) {
        toast({
          title: saved.removedFittings === 1 ? "1 fitting deleted with its look" : `${saved.removedFittings} fittings deleted with their looks`,
        });
      }
      if (saved.droppedLooks.length > 0) {
        toast({ title: `Quantities for ${lookList(saved.droppedLooks)} came out of Fabric and trims` });
      }
    },
    [toast],
  );

  // The autosave, with the look moves it has not saved yet and the looks as the store has them
  // (./pending-looks), and the grid as last edited (`grid`, which edits and the save read between
  // renders): made once.
  const [{ autosave, queue, grid }] = useState(() => {
    let edited: RangeLook[] | null = view.plan?.looks ?? null;
    const grid = {
      get: (): RangeLook[] | null => edited,
      set: (looks: RangeLook[]) => {
        edited = looks;
      },
    };
    const saved = view.plan?.looks ?? [];
    const queue: { steps: LookStep[]; savedCount: number; savedLooks: RangeLook[] } = {
      steps: [],
      savedCount: saved.length,
      savedLooks: saved,
    };

    /**
     * The store kept looks it was asked to remove: fittings were logged for them that the
     * student was not asked about. They go back in the grid as saved, the queued moves become
     * one renumbering that keeps them, and the save goes again with them in.
     */
    function keep(kept: RangePlanKept): SaveResult {
      const current = grid.get() ?? [];
      const restored = keepSavedLooks(current, queue.savedLooks, queue.steps, kept.looks.map((look) => look.look_no));
      // Nothing to put back (the plan changed under it): say so rather than send it again.
      if (restored.kept.length === 0) return { ok: false, error: SAVE_FAILED };
      queue.steps = restored.steps;
      grid.set(restored.looks);
      setLooks(restored.looks);
      toast({ title: keptMessage(restored.kept, kept.looks.reduce((sum, look) => sum + look.fittings, 0)) });
      // Marks the restored grid as unsaved; it goes as soon as this save is answered.
      autosave.changed(restored.looks, true);
      return { ok: true };
    }

    const autosave = createAutosave<RangeLook[]>({
      delay: SAVE_DELAY,
      save: async (latest) => {
        const pending = pendingSave(queue.steps, queue.savedCount);
        const result = await settle(
          saveRangePlanAction(project.id, latest, { renumbering: pending.renumbering, removeFittingsFor: pending.removeFittingsFor }),
        );
        if (!result.ok) return result;
        if (result.value.kind === "kept") return keep(result.value);
        queue.steps = queue.steps.slice(pending.sent);
        queue.savedCount = latest.length;
        queue.savedLooks = latest;
        report(result.value);
        return { ok: true };
      },
      onState: setSaveState,
      onError: (error) => toast({ title: error }),
      fallbackError: SAVE_FAILED,
    });
    return { autosave, queue, grid };
  });

  // A save still waiting goes now when the page is hidden or the planner closes.
  useEffect(() => {
    function onVisibilityChange() {
      if (document.visibilityState === "hidden") autosave.flush();
    }
    window.addEventListener("pagehide", autosave.flush);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", autosave.flush);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      autosave.flush();
    };
  }, [autosave]);

  useEffect(() => {
    afterRender.current?.();
    afterRender.current = null;
  });

  /** A change to what the looks hold: saved once edits pause (or at once with `now`). */
  const edit = useCallback(
    (recipe: (current: RangeLook[]) => RangeLook[], now = false) => {
      const current = grid.get();
      if (!current) return;
      const next = recipe(current);
      grid.set(next);
      setLooks(next);
      autosave.changed(next, now);
    },
    [autosave, grid],
  );

  /** A look added, moved or removed: saved at once, with how the numbers moved. */
  const restructure = useCallback(
    (result: { looks: RangeLook[]; renumbering: LookRenumbering }, agreed: number[] = []) => {
      if (result.renumbering.length > 0) queue.steps.push({ renumbering: result.renumbering, agreed });
      grid.set(result.looks);
      setLooks(result.looks);
      autosave.changed(result.looks, true);
    },
    [autosave, queue, grid],
  );

  const summary = useMemo(() => (looks ? summarizeRange(looks, { materials: view.materials }) : null), [looks, view.materials]);
  const flags = useMemo(() => (looks && summary ? rangeChecks(looks, { summary }) : []), [looks, summary]);

  function start() {
    const plan = newRangePlan(project.id, project.plannedLooks, new Date().toISOString());
    grid.set(plan.looks);
    setLooks(plan.looks);
    autosave.changed(plan.looks, true);
    afterRender.current = () => document.querySelector<HTMLButtonElement>("[data-look-menu='1']")?.focus();
  }

  /** What a look number holds outside the plan, read from `usage` in the saved plan's numbering. */
  function inUseFor(lookNo: number, usage: readonly LookInUse[]) {
    const composed = composeSteps(queue.steps, queue.savedCount);
    const moved = composed.find((entry) => entry.to === lookNo);
    const savedNo = moved ? moved.from : composed.some((entry) => entry.from === lookNo) || lookNo > queue.savedCount ? null : lookNo;
    const entry = savedNo === null ? undefined : usage.find((candidate) => candidate.look_no === savedNo);
    return { fittings: entry?.fittings ?? 0, materials: entry?.materials ?? 0 };
  }

  function focusLookMenu(lookNo: number) {
    afterRender.current = () =>
      (
        document.querySelector<HTMLButtonElement>(`[data-look-menu='${lookNo}']`) ??
        document.querySelector<HTMLButtonElement>("[data-add-look]")
      )?.focus();
  }

  function remove(lookNo: number, removeFittings: boolean) {
    const current = grid.get();
    if (!current) return;
    restructure(removeLook(current, lookNo), removeFittings ? [lookNo] : []);
    toast({ title: `Removed look ${lookNo}` });
    focusLookMenu(Math.min(lookNo, current.length - 1));
  }

  /**
   * Asks before a look goes, saying what goes with it. What the look holds is read from the
   * store first, so a fitting logged since the page opened is asked about too; without an
   * answer, the page's copy stands in (and the store still keeps a look it was not asked about).
   */
  async function askRemove(lookNo: number) {
    const fresh = await settle(lookUsageAction(project.id));
    const current = grid.get();
    if (!current || lookNo > current.length) return;
    const { fittings, materials } = inUseFor(lookNo, fresh.ok ? fresh.value : view.looksInUse);
    const pieces = lookPieces(current[lookNo - 1], lookNo).length;
    if (fittings === 0 && materials === 0 && pieces === 0) remove(lookNo, false);
    else setRemoving({ lookNo, fittings, materials });
  }

  function move(lookNo: number, to: number) {
    const current = grid.get();
    if (!current) return;
    restructure(moveLook(current, lookNo, to));
    focusLookMenu(to);
  }

  function closeEditor(open: boolean) {
    if (open || !editing) return;
    const { lookNo, slot } = editing;
    setEditing(null);
    // A cell opened and left empty stays empty; a filled one is cleaned (setCell) once, and
    // saved only if cleaning changed it (the edits themselves are already on their way).
    const current = grid.get();
    const cell = current?.[lookNo - 1]?.cells[slot] ?? null;
    if (!current || !cell) return;
    const next = setCell(current, lookNo, slot, isBlank(cell) ? null : cell);
    if (JSON.stringify(next[lookNo - 1].cells[slot]) !== JSON.stringify(cell)) edit(() => next);
  }

  const editingCell = editing && looks ? (looks[editing.lookNo - 1]?.cells[editing.slot] ?? null) : null;
  const removingLook = removing && looks ? looks[removing.lookNo - 1] : null;
  const namingLook = naming !== null && looks ? looks[naming - 1] : null;

  return (
    <div className="flex flex-col xl:min-h-dvh">
      <ToolHeader
        title="Range Planner"
        project={project}
        status={looks ? <SaveStatus state={saveState} /> : null}
        actions={
          <>
            <Button asChild variant="outline" size="md">
              <Link href={links.lineup}>Make line-up</Link>
            </Button>
            {looks ? (
              <Button
                variant="primary"
                size="md"
                aria-expanded={criticOpen}
                aria-controls={criticOpen ? CRITIC_ID : undefined}
                onClick={() => setCriticOpen((open) => !open)}
              >
                {criticOpen ? "Hide Range Critic" : "Show Range Critic"}
              </Button>
            ) : null}
          </>
        }
      />

      {looks && summary ? (
        <div className="flex flex-1 flex-col xl:flex-row">
          <div className="flex min-w-0 flex-1 flex-col gap-3.5 px-4 pb-5 sm:px-5 lg:px-7">
            <RangeGrid
              looks={looks}
              materials={view.materials}
              sketches={view.sketches}
              onEditCell={(lookNo, slot) => setEditing({ lookNo, slot, key: ++editKey.current })}
              onName={setNaming}
              onMove={move}
              onRemove={(lookNo) => void askRemove(lookNo)}
              onAddLook={() => {
                const next = addLook(looks);
                restructure({ looks: next, renumbering: [] });
                focusLookMenu(next.length);
              }}
            />
            <RangeStrip summary={summary} flags={stripFlags(flags)} className="mt-auto pt-3.5" />
          </div>
          {criticOpen ? (
            <RangeCritic
              id={CRITIC_ID}
              projectId={project.id}
              notesStage={view.notesStage}
              summary={summary}
              flags={flags}
              saveState={saveState}
              onFlush={autosave.flush}
              className="border-t border-line xl:w-[340px] xl:shrink-0 xl:border-t-0 xl:border-l"
            />
          ) : null}
        </div>
      ) : (
        <div className="flex flex-1 flex-col px-4 pb-6 sm:px-5 lg:px-7">
          <ToolEmpty
            status="No range plan yet"
            action={
              <Button variant="primary" size="md" onClick={start}>
                {project.plannedLooks && project.plannedLooks > 1
                  ? `Start the plan with ${project.plannedLooks} looks`
                  : "Start the plan with 1 look"}
              </Button>
            }
          >
            Plan the collection look by look: each look&apos;s top, bottom, dress, outer layer and accessory, with its length,
            color and fabric. Notch counts the mix as you go.
          </ToolEmpty>
        </div>
      )}

      {editing && looks ? (
        <CellEditor
          key={editing.key}
          open
          onOpenChange={closeEditor}
          lookNo={editing.lookNo}
          slot={editing.slot}
          cell={editingCell}
          palette={view.palette}
          fabrics={view.fabrics}
          sketches={view.sketches}
          projectId={project.id}
          materialsHref={links.materials}
          onPatch={(patch) => edit((current) => patchCell(current, editing.lookNo, editing.slot, patch))}
          onClear={() => edit((current) => placeCell(current, editing.lookNo, editing.slot, null))}
        />
      ) : null}

      {namingLook && naming !== null ? (
        <NameLookSheet
          key={naming}
          open
          onOpenChange={(open) => (open ? null : setNaming(null))}
          lookNo={naming}
          name={namingLook.name}
          fallbackTitle={lookTitle({ ...namingLook, name: null }, naming)}
          onSave={(name) => edit((current) => setLookName(current, naming, name), true)}
        />
      ) : null}

      {removingLook && removing ? (
        <RemoveLookSheet
          key={removing.lookNo}
          open
          onOpenChange={(open) => (open ? null : setRemoving(null))}
          lookNo={removing.lookNo}
          lookCount={looks?.length ?? 0}
          pieces={lookPieces(removingLook, removing.lookNo).map(({ cell }) => cell.category.trim() || "An unnamed piece")}
          fittings={removing.fittings}
          materials={removing.materials}
          onConfirm={() => remove(removing.lookNo, removing.fittings > 0)}
        />
      ) : null}
    </div>
  );
}
