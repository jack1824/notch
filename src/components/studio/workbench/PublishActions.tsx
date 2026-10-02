"use client";

import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";

// The Workbench header's actions (Workbench.dc.html:30-31): "Preview portfolio page"
// (outline) and "Publish to portfolio" in the project color. Once published the button
// updates the page instead, and a small menu beside it can take the page down again.
// WorkbenchProject runs the saves (publishProject, unpublishProject). On phones the two sit
// side by side at full width with shorter labels, which fit at 390. A project with nowhere
// to preview it (a finished one that is not published: the generator opens projects in
// progress only) gets a preview button that says why instead of a link.

export interface PublishActionsProps {
  published: boolean;
  /** Where "Preview portfolio page" leads, or null to call onPreview instead. */
  previewHref: string | null;
  onPreview: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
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

export function PublishActions({ published, previewHref, onPreview, onPublish, onUnpublish }: PublishActionsProps) {
  const publishRef = useRef<HTMLButtonElement>(null);
  // Unpublishing removes the menu and its trigger, so focus moves to the publish button
  // instead of falling back to the page.
  const focusPublish = useRef(false);

  useEffect(() => {
    if (!published && focusPublish.current) {
      focusPublish.current = false;
      publishRef.current?.focus();
    }
  }, [published]);

  return (
    <div
      className={
        published
          ? "grid grid-cols-[1fr_1fr_auto] gap-2 md:flex md:shrink-0 md:gap-4"
          : "grid grid-cols-2 gap-2 md:flex md:shrink-0 md:gap-4"
      }
    >
      {previewHref ? (
        <Button asChild variant="outline" size="md" className="max-md:px-3">
          <Link href={previewHref}>
            <Label full="Preview portfolio page" short="Preview page" />
          </Link>
        </Button>
      ) : (
        <Button variant="outline" size="md" onClick={onPreview} className="max-md:px-3">
          <Label full="Preview portfolio page" short="Preview page" />
        </Button>
      )}
      {/* The mockup pads the filled button 20px, 2px more than the outline one. */}
      <Button ref={publishRef} variant="accent" size="md" onClick={onPublish} className="max-md:px-3 md:px-5">
        {published ? (
          <Label full="Update portfolio page" short="Update page" />
        ) : (
          <Label full="Publish to portfolio" short="Publish" />
        )}
      </Button>
      {published ? (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button variant="quiet" size="md" icon={MoreHorizontal} aria-label="Publishing options" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={6}
              className="z-50 min-w-[180px] border border-line bg-card p-1 text-14 text-ink data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out"
            >
              <DropdownMenu.Item
                onSelect={() => {
                  focusPublish.current = true;
                  onUnpublish();
                }}
                className="flex min-h-11 cursor-pointer items-center px-3 data-highlighted:bg-paper-2 lg:min-h-10"
              >
                Unpublish
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      ) : null}
    </div>
  );
}
