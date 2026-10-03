"use client";

import {
  DndContext,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import type { ReactNode } from "react";
import { addItemToProject } from "@/app/studio/actions";
import { useToast } from "@/components/ui/Toast";
import { workbenchHref } from "@/lib/studio-nav";
import type { ItemKind, StageKey, UUID } from "@/lib/types";
import { settle } from "@/lib/saving";

// Drag and drop across the Studio (docs/SCREENS.md §5): a Swatchbook card can be dropped on
// a project in the sidebar to add it to that project, and moved around the cutting table.
// One DndContext wraps the whole shell so the sidebar's drop targets and the Swatchbook's
// cards share it.
//
// - A draggable Swatchbook card: useDraggable({ id, data: itemDragData(...) }), with the
//   projects the item is already in. A picture still uploading has no drag data: it can move
//   on the table, but has no saved id to add to a project yet.
// - A project drop target (the sidebar): useDroppable({ id, data: projectDropData(...) }).
// - The cutting table's visible area: useDroppable({ id: TABLE_DROP_ID, data: tableDropData() }).
// - Dropping a card on a project is handled here: it is saved to the project's references
//   with addItemToProject (src/app/studio/actions.ts), and the toast follows the answer,
//   "Added to ..." or, when the card was there already, "Already in ...". The refreshed page
//   data then lists the project among the card's projects. Moving a card on the table is the
//   page's job, with useDndMonitor({ onDragEnd }), and only when isTableDrop(): a card let go
//   anywhere else (the sidebar between its rows, the detail panel) goes back where it was.
//
// - A Workbench drop target (a stage, or the project's references, for the cards of its
//   docked Swatchbook tray): useDroppable({ id, data: stageDropData(...) }). This context
//   only reads such drops out; the Workbench saves them, with useDndMonitor({ onDragEnd }).
//
// Pointer only. On a keyboard the same jobs are done without dragging: "Add to project" in
// the Swatchbook's detail panel, and arrow keys to nudge the selected card on the table.

export interface ItemDragData {
  kind: "item";
  itemId: UUID;
  /** Read out while dragging: the item title or its caption. */
  label: string;
  /** Projects the item is already in. */
  projectIds: readonly UUID[];
  /** What it is, where a target takes only pictures (a Workbench stage). */
  itemKind?: ItemKind;
}

export interface ProjectDropData {
  kind: "project";
  projectId: UUID;
  title: string;
}

export interface TableDropData {
  kind: "table";
}

/** A Workbench stage of a project (stage), or its references (stage null). */
export interface StageDropData {
  kind: "stage";
  projectId: UUID;
  stage: StageKey | null;
  /** Read out and shown: the stage's name, or "references". */
  label: string;
  /** The items already there. */
  itemIds: readonly UUID[];
  /** A stage takes pictures only; the references take notes and links too. */
  imagesOnly: boolean;
}

/** The droppable id of the cutting table's visible area. */
export const TABLE_DROP_ID = "swatchbook-table";

export function itemDragData(itemId: UUID, label: string, projectIds: readonly UUID[] = [], itemKind?: ItemKind): ItemDragData {
  return itemKind ? { kind: "item", itemId, label, projectIds, itemKind } : { kind: "item", itemId, label, projectIds };
}

export function projectDropData(projectId: UUID, title: string): ProjectDropData {
  return { kind: "project", projectId, title };
}

export function tableDropData(): TableDropData {
  return { kind: "table" };
}

export function stageDropData(
  projectId: UUID,
  stage: StageKey | null,
  label: string,
  itemIds: readonly UUID[],
  imagesOnly: boolean,
): StageDropData {
  return { kind: "stage", projectId, stage, label, itemIds, imagesOnly };
}

export function asStageDrop(data: unknown): StageDropData | null {
  return (data as StageDropData | undefined)?.kind === "stage" ? (data as StageDropData) : null;
}

/** What dropping the item on a Workbench target does: adds it, or nothing (already there, or not a picture). */
export function stageDropOutcome(item: ItemDragData | null, target: StageDropData): "add" | "already" | "pictures-only" {
  if (item && target.itemIds.includes(item.itemId)) return "already";
  if (target.imagesOnly && item?.itemKind !== undefined && item.itemKind !== "image") return "pictures-only";
  return "add";
}

export function asItem(data: unknown): ItemDragData | null {
  return (data as ItemDragData | undefined)?.kind === "item" ? (data as ItemDragData) : null;
}

function asProject(data: unknown): ProjectDropData | null {
  return (data as ProjectDropData | undefined)?.kind === "project" ? (data as ProjectDropData) : null;
}

/** Whether a drag ended on a sidebar project (so the page should not also move the card). */
export function isProjectDrop(event: Pick<DragEndEvent, "over">): boolean {
  return asProject(event.over?.data.current) !== null;
}

/** Whether a drag ended on the cutting table, the one place a card is moved to where it was let go. */
export function isTableDrop(event: Pick<DragEndEvent, "over">): boolean {
  return (event.over?.data.current as TableDropData | undefined)?.kind === "table";
}

/** Whether the dragged card is already in the project it was dropped on. */
function alreadyIn(item: ItemDragData | null, project: ProjectDropData): boolean {
  return item?.projectIds.includes(project.projectId) ?? false;
}

const announcements: Announcements = {
  onDragStart: ({ active }) => `Picked up ${asItem(active.data.current)?.label ?? "the card"}.`,
  onDragOver: ({ active, over }) => {
    const project = asProject(over?.data.current);
    const target = asStageDrop(over?.data.current);
    const label = asItem(active.data.current)?.label ?? "The card";
    if (target) return `${label} is over ${target.label}.`;
    return project ? `${label} is over ${project.title}.` : undefined;
  },
  onDragEnd: ({ active, over }) => {
    const item = asItem(active.data.current);
    const project = asProject(over?.data.current);
    const label = item?.label ?? "The card";
    const target = asStageDrop(over?.data.current);
    if (target) {
      const outcome = stageDropOutcome(item, target);
      if (outcome === "already") return `${label} is already in ${target.label}.`;
      if (outcome === "pictures-only") return `Only pictures go in a stage. ${label} put back.`;
      return `${label} added to ${target.label}.`;
    }
    if (project) {
      return alreadyIn(item, project)
        ? `${label} is already in ${project.title}.`
        : `${label} added to ${project.title}.`;
    }
    return isTableDrop({ over }) ? `${label} moved.` : `${label} put back.`;
  },
  onDragCancel: ({ active }) => `${asItem(active.data.current)?.label ?? "The card"} put back.`,
};

export function StudioDnd({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  // A 6px move starts a drag, so a click still selects a card.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  async function handleDragEnd({ active, over }: DragEndEvent) {
    const item = asItem(active.data.current);
    const project = asProject(over?.data.current);
    if (!item || !project) return;
    const result = await settle(addItemToProject(item.itemId, project.projectId));
    if (!result.ok) {
      toast({ title: result.error });
      return;
    }
    toast({
      title: result.value.added ? `Added to ${project.title}` : `Already in ${project.title}`,
      action: { label: "Open project", href: workbenchHref(project.projectId) },
    });
  }

  return (
    <DndContext
      // A fixed id keeps dnd-kit's generated aria ids the same on the server and the client.
      id="studio-dnd"
      sensors={sensors}
      // The project under the pointer, not the first row a large card happens to cover.
      collisionDetection={pointerWithin}
      onDragEnd={handleDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "Drag with a mouse or finger. With a keyboard, select the card and use Add to project in the panel, or the arrow keys to move it.",
        },
      }}
    >
      {children}
    </DndContext>
  );
}
