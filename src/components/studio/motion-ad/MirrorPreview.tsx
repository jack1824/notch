"use client";

import { useEffect, useRef } from "react";
import { FRAME_BOX, FRAME_BOX_SQUARE, FRAME_SIZES } from "@/components/motion/frame";
import { cx } from "@/lib/cx";
import type { AdFormat } from "@/lib/types";
import type { AdScene } from "./scene";

// A small copy of the 3D preview, pinned at the top of the phone settings sheet, which
// covers the stage (docs/SCREENS.md §9, "preview stays on top"). The scene copies each frame
// it draws into this canvas, so it moves with the real preview and holds when it holds.

export interface MirrorPreviewProps {
  scene: AdScene;
  format: AdFormat;
  /** Draws the current frame once, so a held preview shows here too. */
  onReady: () => void;
  className?: string;
}

export function MirrorPreview({ scene, format, onReady, className }: MirrorPreviewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const square = format === "square";

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    scene.addMirror(element);
    onReady();
    return () => scene.removeMirror(element);
  }, [scene, format, onReady]);

  return (
    <div className={cx(FRAME_SIZES.xs, className)}>
      <canvas
        ref={canvas}
        aria-hidden="true"
        // Twice the 150px frame, for a sharp copy on phone screens.
        width={300}
        height={square ? 300 : 534}
        className={cx(square ? FRAME_BOX_SQUARE : FRAME_BOX, "block")}
      />
    </div>
  );
}
