"use client";

import { Pause, Play, RotateCcw } from "lucide-react";
import type { Ref } from "react";
import { FRAME_BOX, FRAME_BOX_SQUARE, FRAME_CAPTION, FRAME_SIZES, FRAME_STACK } from "@/components/motion/frame";
import { MotionPreview, type MotionPreviewProps } from "@/components/motion/MotionPreview";
import { CAMERA_MOVES } from "@/components/motion/moves";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import { ratioLabel } from "@/lib/motion/formats";
import type { AdSettingsState } from "./settings";
import type { ChosenPhoto, SourceStatus } from "./useAdSource";

// The dark stage in the middle (MotionAd.dc.html:41-58): the 9:16 frame (300 x 533, or 300 x
// 300 for the square) over the mono caption "Preview | 9:16 | 10 s".
//
// Before a photo is chosen it shows the CSS sketch of the ad (MotionPreview: the garment
// flat in layers), so the text, credit, format and move can be set first. With a photo it
// shows the photo while its depth is found, then the real thing: the three.js scene's
// canvas, which is also what the recorder films. The preview loops until it is paused
// (WCAG 2.2.2); with reduced motion it holds a still of the move until "Play preview". If the
// browser takes the WebGL context away, the photo shows again with "The preview stopped" and
// "Restart the preview" takes the play button's place.

export interface AdStageProps {
  /** The CSS sketch, shown until there is a photo. */
  sketch: MotionPreviewProps;
  photo: ChosenPhoto | null;
  status: SourceStatus;
  /** The scene is drawing the photo with its depth. */
  live: boolean;
  /** The browser could not draw the scene (no WebGL). */
  failed: boolean;
  /** The browser took the WebGL context away. */
  lost: boolean;
  /** Gives the stage a fresh canvas, and the preview a fresh scene. */
  onRestart: () => void;
  /** Changes when the stage needs a fresh canvas. */
  canvasKey: number;
  /** Where the scene draws. Mounted from the first photo on, so the scene keeps one canvas. */
  canvasRef: Ref<HTMLCanvasElement>;
  settings: AdSettingsState;
  /** A title for the frame's label ("Monsoon"). */
  title: string;
  playing: boolean;
  onTogglePlay: () => void;
  /** While the video records the play control is hidden. */
  recording: boolean;
  /** A still that covers the recording under reduced motion (the canvas keeps drawing for the recorder). */
  still: string | null;
  className?: string;
}

/** The short line over the photo while its depth is found, or while there is no preview. */
function waitingLabel(status: SourceStatus, failed: boolean, lost: boolean): string | null {
  if (failed) return "This browser cannot draw the 3D preview";
  if (lost) return "The preview stopped";
  switch (status.phase) {
    case "reading":
    case "compute":
      return "Finding depth";
    case "model":
      return status.cached ? "Loading the depth model" : "Downloading the depth model";
    case "error":
      return "No depth yet";
    default:
      return null;
  }
}

export function AdStage({
  sketch,
  photo,
  status,
  live,
  failed,
  lost,
  onRestart,
  canvasKey,
  canvasRef,
  settings,
  title,
  playing,
  onTogglePlay,
  recording,
  still,
  className,
}: AdStageProps) {
  const square = settings.format === "square";
  const moveLabel = CAMERA_MOVES.find((option) => option.value === settings.move)?.label ?? settings.move;
  const playLabel = playing ? "Pause preview" : "Play preview";
  const waiting = live ? null : waitingLabel(status, failed, lost);

  return (
    <div
      data-surface="dark"
      className={cx(
        "flex flex-col items-center gap-4 bg-night px-4 py-6 sm:py-8 lg:flex-1 lg:justify-center-safe lg:px-6 xl:min-h-0 xl:overflow-auto",
        className,
      )}
    >
      {photo ? (
        <div className={cx(FRAME_STACK, FRAME_SIZES.fit)}>
          <div className={cx(square ? FRAME_BOX_SQUARE : FRAME_BOX, "overflow-hidden bg-night")}>
            <canvas
              key={canvasKey}
              ref={canvasRef}
              role="img"
              aria-label={`Preview of a ${ratioLabel(settings.format)} motion ad${title ? ` of ${title}` : ""}, ${moveLabel.toLowerCase()} camera move, ${settings.length} seconds`}
              className={cx("absolute inset-0 size-full", live ? "" : "invisible")}
            />
            {!live ? (
              <>
                {/* The photo, still, while its depth is found. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.url} alt="" className="absolute inset-0 size-full object-cover" />
                {waiting ? (
                  <p className="absolute inset-x-0 bottom-6 mx-auto w-fit rounded-full bg-night px-3.5 py-1.5 text-13 text-ink">
                    {waiting}
                  </p>
                ) : null}
              </>
            ) : null}
            {live && still ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={still} alt="" className="absolute inset-0 size-full" />
            ) : null}
          </div>
          {/* The frame's label says all of this, so screen readers skip the caption. */}
          <p aria-hidden="true" className={cx(FRAME_CAPTION, "text-ink-2")}>
            Preview | {ratioLabel(settings.format)} | {settings.length} s
          </p>
        </div>
      ) : (
        <MotionPreview {...sketch} size="fit" />
      )}

      {lost && !recording ? (
        <Button variant="onDarkOutline" size="sm" icon={RotateCcw} onClick={onRestart} className="shrink-0">
          Restart the preview
        </Button>
      ) : null}

      {/* The sketch is already still under reduced motion; the photo's preview plays on request. */}
      {!recording && (live || !photo) ? (
        <Button
          variant="onDarkOutline"
          size="sm"
          icon={playing ? Pause : Play}
          onClick={onTogglePlay}
          className={cx("shrink-0", live ? "" : "motion-reduce:hidden")}
        >
          {playLabel}
        </Button>
      ) : null}
    </div>
  );
}
