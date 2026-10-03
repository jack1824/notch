"use client";

import Link from "next/link";
import { Archive, ArchiveRestore, CloudOff, ListOrdered, MoreHorizontal, SlidersHorizontal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { WorkbenchMenu } from "./WorkbenchMenu";

// The Workbench header's actions (Workbench.dc.html:30-31): "Preview portfolio page"
// (outline), the owner-only preview of the page as it would be published, and "Publish to
// portfolio" in the project color. Once published the button updates the page instead (the
// checks again, the cover and the portfolio copies brought in step). The "..." menu beside
// them holds the project's options: its details, its stages, "Unpublish" while published,
// "Mark as finished" or "Move back to in progress", and "Delete project". WorkbenchProject
// runs the saves. On phones the three sit in one row at full width with shorter labels.

export interface PublishActionsProps {
  published: boolean;
  finished: boolean;
  /** The owner-only preview page. */
  previewHref: string;
  onPublish: () => void;
  onUnpublish: () => void;
  onDetails: () => void;
  onEditStages: () => void;
  onFinished: (finished: boolean) => void;
  onDelete: () => void;
}

/** A label that shortens on phones; only one of the two is ever in the accessibility tree. */
function Label({ full, short }: { full: string; short: string }) {
  return (
    <>
      <span className="md:hidden">{short}</span>
      <span className="max-md:hidden">{full}</span>
    </>
  );
}

export function PublishActions({
  published,
  finished,
  previewHref,
  onPublish,
  onUnpublish,
  onDetails,
  onEditStages,
  onFinished,
  onDelete,
}: PublishActionsProps) {
  return (
    <div className="grid grid-cols-[1fr_1fr_auto] gap-2 md:flex md:shrink-0 md:gap-4">
      <Button asChild variant="outline" size="md" className="max-md:px-3">
        <Link href={previewHref}>
          <Label full="Preview portfolio page" short="Preview page" />
        </Link>
      </Button>
      {/* The mockup pads the filled button 20px, 2px more than the outline one. */}
      <Button variant="accent" size="md" onClick={onPublish} className="max-md:px-3 md:px-5">
        {published ? (
          <Label full="Update portfolio page" short="Update page" />
        ) : (
          <Label full="Publish to portfolio" short="Publish" />
        )}
      </Button>
      <WorkbenchMenu
        trigger={<Button variant="quiet" size="md" icon={MoreHorizontal} aria-label="Project options" />}
        items={[
          { label: "Project details", icon: SlidersHorizontal, onSelect: onDetails },
          { label: "Edit stages", icon: ListOrdered, onSelect: onEditStages },
          published && { label: "Unpublish", icon: CloudOff, onSelect: onUnpublish, separated: true },
          finished
            ? { label: "Move back to in progress", icon: ArchiveRestore, onSelect: () => onFinished(false), separated: !published }
            : { label: "Mark as finished", icon: Archive, onSelect: () => onFinished(true), separated: !published },
          { label: "Delete project", icon: Trash2, onSelect: onDelete, separated: true },
        ]}
      />
    </div>
  );
}
