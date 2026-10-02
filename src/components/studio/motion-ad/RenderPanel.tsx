"use client";

import { Check, Download } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Tape } from "@/components/ui/Tape";
import { cx } from "@/lib/cx";
import { megabytes, videoTypeLabel, type OutputSize, type VideoType } from "@/lib/motion/formats";

// "Render video" and what follows it (docs/SCREENS.md §9, states: rendering with progress,
// then done with a download and "Saved to project"). The video is recorded in real time, so
// rendering takes as long as the ad; then it is saved to the project on its own (saving
// takes no extra tap) and offered as a download. The right pane holds this from lg up;
// below lg it sits under the preview.
//
// One button serves every step (Render video, Stop rendering, Render again), so keyboard
// focus stays put as the step changes, and one live region announces each step. A WebM
// (browsers that cannot record MP4) says Instagram will not take it.

export type SaveState =
  | { state: "saving" }
  | { state: "saved"; workbenchHref: string }
  | { state: "failed"; error: string };

export type RenderState =
  | { phase: "idle" }
  | { phase: "rendering"; seconds: number; length: number }
  | {
      phase: "done";
      url: string;
      fileName: string;
      bytes: number;
      type: VideoType;
      size: OutputSize;
      length: number;
      save: SaveState;
    };

export interface RenderPanelProps {
  render: RenderState;
  /** Why "Render video" cannot run yet, or null when it can. */
  blocked: string | null;
  /** The ad's length, for the line under the button. */
  length: number;
  /** "Monsoon": where it is saved. */
  projectName: string;
  onRender: () => void;
  onStop: () => void;
  onSaveAgain: () => void;
  className?: string;
}

/** What the panel's live region says: once as a render starts, once as it is ready, once when saved. */
function announcement(render: RenderState, projectName: string): string {
  if (render.phase === "rendering") return `Rendering the video, ${render.length} s. Keep this tab open.`;
  if (render.phase !== "done") return "";
  switch (render.save.state) {
    case "saving":
      return `Your video is ready. Saving it to ${projectName}.`;
    case "saved":
      return `Your video is ready and saved to ${projectName}.`;
    case "failed":
      return `Your video is ready but not saved to the project. ${render.save.error}`;
  }
}

export function RenderPanel({ render, blocked, length, projectName, onRender, onStop, onSaveAgain, className }: RenderPanelProps) {
  const rendering = render.phase === "rendering";
  return (
    <div className={cx("flex flex-col gap-3", className)}>
      {/* One live region for every step, outside the parts that come and go, so each is
          announced once whichever panel (phone or desktop) is showing. */}
      <p role="status" className="sr-only">
        {announcement(render, projectName)}
      </p>

      {render.phase === "done" ? (
        <section aria-label="Your video" className="flex flex-col gap-3 border border-line bg-card p-4">
          <div className="flex flex-col gap-1">
            <p className="text-14 font-semibold">Your video is ready</p>
            <p className="font-mono text-12 text-ink-2">
              {render.size.width} x {render.size.height} | {render.length} s | {videoTypeLabel(render.type)} |{" "}
              {megabytes(render.bytes)}
            </p>
            {render.type === "video/webm" ? (
              <p className="text-13 leading-normal text-ink-2">
                Instagram does not take WebM. For an MP4, render the ad in Chrome, Edge or Safari.
              </p>
            ) : null}
          </div>
          <Button asChild variant="outline" size="md" icon={Download} className="self-start">
            <a href={render.url} download={render.fileName}>
              Download video
            </a>
          </Button>
          <div className="text-13 leading-normal">
            {render.save.state === "saving" ? <p className="text-ink-2">Saving to {projectName}</p> : null}
            {render.save.state === "saved" ? (
              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <Check size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-success" />
                <span>Saved to project.</span>
                <Link href={render.save.workbenchHref} className="touch-target text-indigo underline underline-offset-2">
                  Open {projectName} on the Workbench
                </Link>
              </p>
            ) : null}
            {render.save.state === "failed" ? (
              <div className="flex flex-col items-start gap-2">
                <p className="text-ink-2">Not saved to the project. {render.save.error}</p>
                <Button variant="quiet" size="sm" onClick={onSaveAgain}>
                  Save to project
                </Button>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {render.phase === "rendering" ? (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-14 font-semibold">Rendering</p>
            <p className="font-mono text-12 text-ink-2">
              {Math.min(render.length, Math.floor(render.seconds))} of {render.length} s
            </p>
          </div>
          <Tape value={render.seconds / render.length} label="Rendering the video" />
          <p className="text-13 leading-normal text-ink-2">Keep this tab open: the ad plays once while it records.</p>
        </div>
      ) : null}

      {/* One button through every step (render, stop, render again), so keyboard focus stays
          on it as the step changes. */}
      <Button
        variant={rendering ? "outline" : "primary"}
        size="lg"
        className="w-full shrink-0"
        aria-disabled={!rendering && blocked !== null}
        onClick={rendering ? onStop : onRender}
      >
        {rendering ? "Stop rendering" : render.phase === "done" ? "Render again" : "Render video"}
      </Button>
      {rendering ? null : (
        <p className="text-13 leading-normal text-ink-2">{blocked ?? `Recording takes as long as the ad, ${length} s.`}</p>
      )}
    </div>
  );
}
