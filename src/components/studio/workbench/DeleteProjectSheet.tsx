"use client";

import { CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { deleteProject } from "@/app/studio/actions";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import type { ProjectFootprint } from "@/lib/store/edits-delete";
import { settle } from "@/lib/saving";
import { footprintLines } from "./footprint-lines";
import { useInitialFocus } from "./useInitialFocus";

// "Delete project" (docs/plans/round3/m6.md, B2.1): what goes with the project, one line per
// thing that applies (its stages, the pictures that come out of it but stay in the Swatchbook,
// its tech pack, motion ads, its work in the tools, what stays without it, its portfolio page
// going offline), then "Delete project", "Mark as finished instead" for a project in progress,
// and "Keep project", which has focus first. Deleted, the Workbench list opens with a toast.

export interface DeleteProjectSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  title: string;
  footprint: ProjectFootprint;
  publicPath: string;
  /** null for a finished project (it is finished already). */
  onFinishInstead: (() => void) | null;
}

export function DeleteProjectSheet(props: DeleteProjectSheetProps) {
  const { open, onOpenChange, title } = props;
  const [deleting, setDeleting] = useState(false);
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        // The sheet stays while the project is being deleted.
        if (!next && deleting) return;
        onOpenChange(next);
      }}
      title={`Delete ${title}?`}
      description="This cannot be undone."
    >
      {open ? <DeleteBody {...props} deleting={deleting} setDeleting={setDeleting} /> : null}
    </Sheet>
  );
}

function DeleteBody({
  onOpenChange,
  projectId,
  title,
  footprint,
  publicPath,
  onFinishInstead,
  deleting,
  setDeleting,
}: DeleteProjectSheetProps & { deleting: boolean; setDeleting: (on: boolean) => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);
  const keepRef = useRef<HTMLButtonElement>(null);

  // The safe answer has focus first.
  useInitialFocus(keepRef);

  function remove() {
    if (deleting) return;
    setError(null);
    setDeleting(true);
    void settle(deleteProject(projectId)).then((result) => {
      if (!result.ok) {
        setDeleting(false);
        setError(result.error);
        return;
      }
      router.push("/studio/workbench");
      toast({ title: `Deleted ${result.value.title}` });
    });
  }

  const lines = footprintLines(footprint, publicPath);

  return (
    <div className="flex flex-col gap-5">
      {lines.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-14 font-semibold text-ink">Deleting {title} also removes:</p>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-14 leading-[1.45] text-ink-2">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="flex items-center gap-1.5 text-13 text-ink">
          <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
          {error}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button variant="dark" size="md" aria-disabled={deleting || undefined} onClick={remove}>
          {deleting ? "Deleting project" : "Delete project"}
        </Button>
        {onFinishInstead ? (
          <Button
            variant="outline"
            size="md"
            aria-disabled={deleting || undefined}
            onClick={() => {
              if (deleting) return;
              onOpenChange(false);
              onFinishInstead();
            }}
          >
            Mark as finished instead
          </Button>
        ) : null}
        <Button ref={keepRef} variant="quiet" size="md" aria-disabled={deleting || undefined} onClick={() => !deleting && onOpenChange(false)}>
          Keep project
        </Button>
      </div>
    </div>
  );
}
