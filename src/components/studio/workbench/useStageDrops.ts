"use client";

import { useDndMonitor, useDroppable } from "@dnd-kit/core";
import {
  asItem,
  asStageDrop,
  stageDropOutcome,
  type ItemDragData,
  type StageDropData,
} from "@/components/studio/StudioDnd";
import type { UUID } from "@/lib/types";
import { PICKER_DRAG_PREFIX } from "./PickerTile";

// Drops from the Workbench's Swatchbook tray (docs/plans/round3/m6.md, B2.5): the stage on
// screen and the references strip are drop targets (useStageDrop), and the page saves what is
// let go on one of them (useStageDrops). StudioDnd reads the drops out and leaves them to the
// page; a tile let go on a sidebar project is StudioDnd's own job.

export type StageDropOutcome = ReturnType<typeof stageDropOutcome>;

/** A drop target, and what a tray tile over it now would do (null while none is over it). */
export function useStageDrop(data: StageDropData): { setNodeRef: (node: HTMLElement | null) => void; outcome: StageDropOutcome | null } {
  const { setNodeRef, isOver, active } = useDroppable({ id: data.stage === null ? "workbench-references" : `workbench-stage-${data.stage}`, data });
  const fromTray = isOver && typeof active?.id === "string" && active.id.startsWith(PICKER_DRAG_PREFIX);
  return { setNodeRef, outcome: fromTray ? stageDropOutcome(asItem(active.data.current), data) : null };
}

/** Calls onDrop when a tray tile is let go on one of this project's targets. */
export function useStageDrops(
  projectId: UUID,
  onDrop: (item: ItemDragData, target: StageDropData, outcome: StageDropOutcome) => void,
): void {
  useDndMonitor({
    onDragEnd({ active, over }) {
      const item = asItem(active.data.current);
      const target = asStageDrop(over?.data.current);
      if (!item || !target || target.projectId !== projectId) return;
      onDrop(item, target, stageDropOutcome(item, target));
    },
  });
}

/** The hint a drop target shows while a tile is over it. */
export function dropHint(outcome: StageDropOutcome, label: string): string {
  if (outcome === "already") return `Already in ${label}`;
  if (outcome === "pictures-only") return "Pictures only";
  return `Drop to add to ${label}`;
}
