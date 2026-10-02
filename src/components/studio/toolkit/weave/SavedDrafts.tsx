"use client";

import { FileUp, Plus } from "lucide-react";
import Link from "next/link";
import { useId, useRef } from "react";
import { MetaLine } from "@/components/studio/MetaLine";
import { ProjectSwitcher } from "@/components/studio/ProjectSwitcher";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import type { StudioProjectRef } from "@/lib/data/studio";
import type { WeaveDraftSummary } from "@/lib/data/weave";

// The project's saved drafts (docs/SCREENS.md §18, "Saves to weave_drafts"): the project
// switcher (drafts are kept on a project), each draft with its size and loom in mono, the open
// one marked, "Start a new draft" from the library, and "Open a WIF file" from loom software.
// Not in the mockup, which shows one draft; it sits under the library from 1280 and at the end
// of the settings below that.

export interface SavedDraftsProps {
  project: StudioProjectRef;
  projects: StudioProjectRef[];
  drafts: WeaveDraftSummary[];
  /** The draft open in the editor, if it is saved. */
  openId: string | null;
  newHref: string;
  basePath: string;
  onImport: (file: File) => void;
  className?: string;
}

export function SavedDrafts({
  project,
  projects,
  drafts,
  openId,
  newHref,
  basePath,
  onImport,
  className,
}: SavedDraftsProps) {
  const headingId = useId();
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <section aria-labelledby={headingId} className={cx("flex flex-col gap-3", className)}>
      <h2 id={headingId} className="text-14 font-semibold">
        Saved drafts
      </h2>
      <ProjectSwitcher projects={projects} value={project} basePath={basePath} />
      {drafts.length > 0 ? (
        <ul className="-mx-2 flex flex-col">
          {drafts.map((draft) => {
            const open = draft.id === openId;
            return (
              <li key={draft.id}>
                <Link
                  href={draft.href}
                  scroll={false}
                  aria-current={open ? "page" : undefined}
                  className={cx(
                    "flex flex-col gap-1 border-l-2 px-2 py-2 transition-colors hover:bg-paper-2",
                    open ? "border-ink" : "border-transparent",
                  )}
                >
                  <span className={cx("text-14 leading-[1.3] text-ink", open && "font-semibold")}>{draft.name}</span>
                  <MetaLine parts={draft.weave ? [draft.weave, ...draft.meta] : draft.meta} />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-13 leading-normal text-ink-2">No drafts saved on this project yet.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="quiet" size="sm" icon={Plus}>
          <Link href={newHref} scroll={false}>
            Start a new draft
          </Link>
        </Button>
        <Button variant="quiet" size="sm" icon={FileUp} onClick={() => fileRef.current?.click()}>
          Open a WIF file
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".wif,text/plain"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onImport(file);
          }}
        />
      </div>
    </section>
  );
}
