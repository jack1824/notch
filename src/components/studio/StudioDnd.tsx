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
import { useToast } from "@/components/ui/Toast";
import { workbenchHref } from "@/lib/studio-nav";
import type { UUID } from "@/lib/types";

// Drag and drop across the Studio (docs/SCREENS.md §5): a Swatchbook card can be dropped on
// a project in the sidebar to add it to that project, and moved around the cutting table.
// One DndContext wraps the whole shell so the sidebar's drop targets and the Swatchbook's
// cards share it.
//
// - A draggable Swatchbook card: useDraggable({ id, data: itemDragData(...) }).
// - A project drop target (the sidebar): useDroppable({ id, data: projectDropData(...) }).
// - Dropping a card on a project is handled here (a toast; the link is saved from M6).
//   Anything else a page does on drop (moving a card on the table) it does with
//   useDndMonitor({ onDragEnd }) and isProjectDrop() to skip project drops.
//
// Pointer only. On a keyboard the same jobs are done without dragging: "Add to project" in
// the Swatchbook's detail panel, and arrow keys to nudge the selected card on the table.

export interface ItemDragData {
  kind: "item";
  itemId: UUID;
  /** Read out while dragging: the item title or its caption. */
  label: string;
}

export interface ProjectDropData {
  kind: "project";
  projectId: UUID;
  title: string;
}

export function itemDragData(itemId: UUID, label: string): ItemDragData {
  return { kind: "item", itemId, label };
}

export function projectDropData(projectId: UUID, title: string): ProjectDropData {
  return { kind: "project", projectId, title };
}

function asItem(data: unknown): ItemDragData | null {
  return (data as ItemDragData | undefined)?.kind === "item" ? (data as ItemDragData) : null;
}

function asProject(data: unknown): ProjectDropData | null {
  return (data as ProjectDropData | undefined)?.kind === "project" ? (data as ProjectDropData) : null;
}

/** Whether a drag ended on a sidebar project (so the page should not also move the card). */
export function isProjectDrop(event: Pick<DragEndEvent, "over">): boolean {
  return asProject(event.over?.data.current) !== null;
}

const announcements: Announcements = {
  onDragStart: ({ active }) => `Picked up ${asItem(active.data.current)?.label ?? "the card"}.`,
  onDragOver: ({ active, over }) => {
    const project = asProject(over?.data.current);
    const label = asItem(active.data.current)?.label ?? "The card";
    return project ? `${label} is over ${project.title}.` : undefined;
  },
  onDragEnd: ({ active, over }) => {
    const project = asProject(over?.data.current);
    const label = asItem(active.data.current)?.label ?? "The card";
    return project ? `${label} added to ${project.title}.` : `${label} moved.`;
  },
  onDragCancel: ({ active }) => `${asItem(active.data.current)?.label ?? "The card"} put back.`,
};

export function StudioDnd({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  // A 6px move starts a drag, so a click still selects a card.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  function handleDragEnd({ active, over }: DragEndEvent) {
    const item = asItem(active.data.current);
    const project = asProject(over?.data.current);
    if (item && project) {
      toast({
        title: `Added to ${project.title}`,
        action: { label: "Open project", href: workbenchHref(project.projectId) },
      });
    }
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
