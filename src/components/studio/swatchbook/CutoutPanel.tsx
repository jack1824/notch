"use client";

import { RotateCcw, Scissors } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Tape } from "@/components/ui/Tape";
import { downloadMegabytes } from "@/lib/cutout/assets";
import { jobShare } from "@/lib/cutout/progress";
import type { BookItem } from "./model";
import type { CutoutControls, CutoutJobState } from "./useCutouts";

// "Background" in the selected card's details (docs/plans/round3/m7.md, Part B, in the
// Swatchbook): remove a photo's background in this browser, follow it on the progress tape,
// stop it, or restore the photo. The status line is read out politely; a failure says why
// and offers "Try again" only when it can help.

function megabytes(bytes: number): number {
  return Math.max(0, Math.round(bytes / 1_000_000));
}

/** The status line and the tape's share for a job. */
function describe(job: CutoutJobState, now: number, expectedMs: number): { text: string; share: number } {
  switch (job.phase) {
    case "queued":
      return { text: "Waiting for the photo before it.", share: 0 };
    case "model":
      return job.cached
        ? { text: "Loading the background tool from this browser.", share: 0.02 }
        : {
            text: `Downloading the background tool, ${megabytes(job.loaded)} of ${megabytes(job.bytes)} MB, once. This browser keeps it for next time.`,
            share: job.bytes > 0 ? Math.min(1, job.loaded / job.bytes) : 0,
          };
    case "step":
      return {
        text: job.step === "decode" ? "Reading the photo." : job.step === "inference" ? "Removing the background." : "Finishing the cut-out.",
        share: jobShare(job.step, now - job.at, expectedMs),
      };
    case "saving":
      return { text: "Saving the cut-out.", share: jobShare("saving") };
    case "restoring":
      return { text: "Restoring the background.", share: 0 };
    case "failed":
      return { text: job.message, share: 0 };
  }
}

/** Re-renders every 250ms while `on`, for the tape that eases along while the model runs. */
function useTicker(on: boolean): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!on) return;
    const tick = () => setNow(performance.now());
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [on]);
  return now;
}

export interface CutoutPanelProps {
  item: BookItem;
  cutouts: CutoutControls;
  /** The cut-out shown now (saved or fresh), or null. */
  cutoutSrc: string | null;
}

export function CutoutPanel({ item, cutouts, cutoutSrc }: CutoutPanelProps) {
  const job = cutouts.jobOf(item.id);
  const running = job !== undefined && job.phase !== "failed";
  const now = useTicker(job?.phase === "step");
  const status = job ? describe(job, now, cutouts.expectedMs) : null;
  const tape = running && job.phase !== "restoring";

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-13 font-normal text-ink-2">Background</h3>

      {tape ? <Tape value={status?.share ?? 0} label={`Removing the background of ${item.label ?? "this photo"}`} /> : null}

      <p className="text-13 text-ink-2" aria-live="polite" role={job?.phase === "failed" ? "alert" : undefined}>
        {status
          ? status.text
          : cutouts.unsupported
            ? cutouts.unsupported
            : cutoutSrc
              ? "Removed. Your portfolio pages and PDFs show it without the background."
              : cutouts.ready
                ? "Removed in this browser. Your portfolio pages and PDFs then show it without the background."
                : `Removed in this browser. The first time takes a ${downloadMegabytes(cutouts.model)} MB download, once.`}
      </p>

      <div className="flex flex-wrap gap-2">
        {running ? (
          job.phase === "saving" || job.phase === "restoring" ? null : (
            <Button variant="outline" size="sm" onClick={() => cutouts.stop(item)}>
              Stop
            </Button>
          )
        ) : cutoutSrc ? (
          <Button variant="quiet" size="sm" icon={RotateCcw} onClick={() => cutouts.restore(item)}>
            Restore background
          </Button>
        ) : job?.phase === "failed" ? (
          <>
            {job.canRetry ? (
              <Button variant="outline" size="sm" icon={Scissors} onClick={() => cutouts.remove(item)}>
                Try again
              </Button>
            ) : null}
            <Button variant="quiet" size="sm" onClick={() => cutouts.dismiss(item)}>
              Dismiss
            </Button>
          </>
        ) : cutouts.unsupported ? null : (
          <Button variant="outline" size="sm" icon={Scissors} onClick={() => cutouts.remove(item)}>
            Remove background
          </Button>
        )}
      </div>
    </div>
  );
}
