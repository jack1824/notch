import { renumberedLook } from "@/lib/range/looks";
import type { LookRenumbering, RangeLook } from "@/lib/range/types";

// The look moves the Range Planner has not saved yet. Each remove or move (removeLook and
// moveLook in src/lib/range) gives a renumbering against the looks as they were just before it;
// the save needs one renumbering against the plan as last saved, so the project's fittings and
// material quantities follow their looks exactly once (saveRangePlan). Steps queue here; a save
// sends them composed and, once the store has them, drops the ones it sent, so moves made while
// it was on its way go with the next save. When the store keeps a removed look because fittings
// were logged for it that the student was never asked about (in another tab, on her phone),
// keepSavedLooks puts it back. Pure, so it is tested on its own.

export interface LookStep {
  renumbering: LookRenumbering;
  /**
   * Looks this step removes whose fittings the student agreed to delete with them, by their
   * number just before the step.
   */
  agreed: number[];
}

/** Where saved look `no` is after the steps: its number now, or null once a step removed it. */
function followed(no: number, steps: readonly LookStep[]): number | null {
  let current: number | null = no;
  for (const step of steps) {
    if (current === null) break;
    current = renumberedLook(current, step.renumbering);
  }
  return current;
}

/**
 * The steps as one renumbering of the saved plan's `savedCount` looks: every saved look whose
 * number changed, with its number now or null when it was removed. Looks added since the save
 * are not in it; they have nothing to follow them.
 */
export function composeSteps(steps: readonly LookStep[], savedCount: number): LookRenumbering {
  const result: LookRenumbering = [];
  for (let no = 1; no <= savedCount; no++) {
    const current = followed(no, steps);
    if (current !== no) result.push({ from: no, to: current });
  }
  return result;
}

/**
 * The saved looks (by their saved number) that a step removed after the student agreed to
 * delete their fittings with them. Any other removed look keeps its fittings, so the store
 * refuses to remove it if it has some.
 */
export function agreedRemovals(steps: readonly LookStep[], savedCount: number): number[] {
  const agreed: number[] = [];
  for (let no = 1; no <= savedCount; no++) {
    let current: number | null = no;
    for (const step of steps) {
      if (current === null) break;
      const next = renumberedLook(current, step.renumbering);
      if (next === null && step.agreed.includes(current)) agreed.push(no);
      current = next;
    }
  }
  return agreed;
}

/** What a save sends with the looks: the steps so far, composed, and how many it covers. */
export function pendingSave(steps: readonly LookStep[], savedCount: number) {
  return {
    sent: steps.length,
    renumbering: composeSteps(steps, savedCount),
    removeFittingsFor: agreedRemovals(steps, savedCount),
  };
}

/**
 * Puts back saved looks the store would not remove (`keep`, by saved number): fittings were
 * logged for them that the student was never asked about. Each goes back where it was (or at
 * the end when the plan is shorter now), as it was saved; the looks after it move down one.
 * The steps become one renumbering of the saved plan, so fittings and quantities still follow
 * their looks, and the agreed removals stay agreed. `kept` gives the looks' numbers now.
 */
export function keepSavedLooks(
  current: readonly RangeLook[],
  savedLooks: readonly RangeLook[],
  steps: readonly LookStep[],
  keep: readonly number[],
): { looks: RangeLook[]; steps: LookStep[]; kept: number[] } {
  const savedCount = savedLooks.length;
  const positions = new Map<number, number | null>();
  for (let no = 1; no <= savedCount; no++) positions.set(no, followed(no, steps));
  const looks = [...current];
  const putBack: number[] = [];
  for (const no of [...new Set(keep)].sort((a, b) => a - b)) {
    if (positions.get(no) !== null || !savedLooks[no - 1]) continue;
    const at = Math.min(no, looks.length + 1);
    looks.splice(at - 1, 0, savedLooks[no - 1]);
    for (const [saved, position] of positions) {
      if (position !== null && position >= at) positions.set(saved, position + 1);
    }
    positions.set(no, at);
    putBack.push(no);
  }
  if (putBack.length === 0) return { looks: [...current], steps: [...steps], kept: [] };

  const renumbering: LookRenumbering = [];
  for (const [saved, position] of positions) if (position !== saved) renumbering.push({ from: saved, to: position });
  const agreed = agreedRemovals(steps, savedCount).filter((no) => positions.get(no) === null);
  return {
    looks,
    steps: renumbering.length > 0 ? [{ renumbering, agreed }] : [],
    kept: putBack.map((no) => positions.get(no) as number).sort((a, b) => a - b),
  };
}
