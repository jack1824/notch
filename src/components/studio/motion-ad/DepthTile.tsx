"use client";

import { useEffect, useRef, type ComponentProps } from "react";
import { Tape } from "@/components/ui/Tape";
import { cx } from "@/lib/cx";
import type { DepthMap } from "@/lib/depth/client";
import { downloadShare } from "@/lib/depth/model";
import { megabytes } from "@/lib/motion/formats";
import type { SourceStatus } from "./useAdSource";

// "Depth we found" (MotionAd.dc.html:36-37): the depth map the model returned, drawn in
// grey (lighter is closer) and cropped like the photo beside it. Until then the tile shows
// where the depth stands: nothing chosen yet, the model downloading (its size and how much
// has arrived, first time only), the photo being measured, or a failure.

export interface DepthTileProps extends ComponentProps<"div"> {
  status: SourceStatus;
  /** The depth map, once found. */
  depth: DepthMap | null;
}

/** Draws a one-channel depth map as a grey picture. */
function DepthPicture({ depth }: { depth: DepthMap }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    element.width = depth.width;
    element.height = depth.height;
    const image = context.createImageData(depth.width, depth.height);
    for (let i = 0; i < depth.data.length; i++) {
      const value = depth.data[i];
      image.data[i * 4] = value;
      image.data[i * 4 + 1] = value;
      image.data[i * 4 + 2] = value;
      image.data[i * 4 + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  }, [depth]);

  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label="Depth map of your photo: lighter parts are closer to the camera"
      className="absolute inset-0 size-full object-cover"
    />
  );
}

export function DepthTile({ status, depth, className, ...props }: DepthTileProps) {
  const ready = status.phase === "ready" && depth;
  const share = status.phase === "model" ? downloadShare(status.loaded, status.bytes) : 0;
  return (
    <div
      {...props}
      className={cx(
        "relative flex flex-col items-center justify-center gap-2 overflow-hidden px-2 text-center",
        ready ? "bg-night" : status.phase === "none" ? "bg-canvas pattern-dots" : "bg-paper-2",
        className,
      )}
    >
      {ready ? <DepthPicture depth={depth} /> : null}

      {status.phase === "reading" || status.phase === "compute" ? (
        <p className="text-13 text-ink-2">Finding depth</p>
      ) : null}

      {status.phase === "model" ? (
        <>
          <p className="text-13 text-ink-2 max-xl:sr-only">
            {status.cached ? "Loading the model" : "Downloading the model"}
          </p>
          <Tape
            value={share}
            label={status.cached ? "Loading the depth model" : "Downloading the depth model"}
            className="w-full max-w-[160px]"
          />
          <p className="font-mono text-12 text-ink-2">
            <span className="xl:hidden">{Math.round(share * 100)}%</span>
            <span className="max-xl:hidden">
              {megabytes(Math.min(status.loaded, status.bytes))} of {megabytes(status.bytes)}
            </span>
          </p>
        </>
      ) : null}

      {status.phase === "error" ? <p className="text-13 text-ink-2">No depth yet</p> : null}
    </div>
  );
}
