"use client";

import { useDndContext, useDroppable } from "@dnd-kit/core";
import { cx } from "@/lib/cx";
import type { StudioProjectRef } from "@/lib/data/studio";
import { projectDropData, type ItemDragData } from "./StudioDnd";

// The sidebar's drop targets for "Drag any swatch onto a project in the sidebar"
// (Swatchbook.dc.html:73, docs/SCREENS.md §5). They exist only while a Swatchbook card is
// being dragged: a short line and one dashed row per active project under Workbench. The
// row under the pointer turns solid and says "Drop to add", or "Already in this project" when
// the card is there already. StudioDnd handles the drop (it saves the link to the project
// and confirms it with an "Added to ..." or "Already in ..." toast) and reads the progress
// out to screen readers. Pointer only; with a keyboard the same job is "Add to project" in
// the Swatchbook's detail panel.
//
// Rendered inside the Workbench item of the Sidebar.

export interface SidebarProjectsProps {
  projects: StudioProjectRef[];
}

const LABEL_ID = "studio-nav-drop";

export function SidebarProjects({ projects }: SidebarProjectsProps) {
  const { active } = useDndContext();
  const draggingItem = (active?.data.current as { kind?: string } | undefined)?.kind === "item";
  if (!draggingItem || projects.length === 0) return null;

  return (
    <div className="flex animate-fade-in flex-col gap-1.5 pt-2 pb-1 pl-3">
      <p id={LABEL_ID} className="text-12 text-ink-2">
        Drop on a project
      </p>
      <ul aria-labelledby={LABEL_ID} className="flex flex-col gap-1">
        {projects.map((project) => (
          <DropRow key={project.id} project={project} />
        ))}
      </ul>
    </div>
  );
}

function DropRow({ project }: { project: StudioProjectRef }) {
  const { setNodeRef, isOver, active } = useDroppable({
    id: `sidebar-project-${project.id}`,
    data: projectDropData(project.id, project.title),
  });
  const already = (active?.data.current as ItemDragData | undefined)?.projectIds?.includes(project.id) ?? false;

  return (
    <li
      ref={setNodeRef}
      className={cx(
        "flex h-9 items-center gap-2 border px-2.5 text-13 transition-colors",
        isOver ? "border-solid border-ink bg-card font-semibold" : "border-dashed border-line",
      )}
    >
      <span aria-hidden="true" className="size-3 shrink-0" style={{ backgroundColor: project.color }} />
      <span className="min-w-0 truncate">
        {isOver ? (already ? "Already in this project" : "Drop to add") : project.title}
      </span>
      {/* The row keeps the project's name for screen readers while it says "Drop to add". */}
      {isOver ? <span className="sr-only">{project.title}</span> : null}
    </li>
  );
}
