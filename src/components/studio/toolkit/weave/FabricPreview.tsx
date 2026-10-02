"use client";

import { useEffect, useRef } from "react";
import { renderDrawdown, type Draft, type Drawdown } from "@/lib/weave";
import { paint } from "./download";
import { previewSize } from "./model";

// "Fabric preview" (WeaveStudio.dc.html:79-82): the cloth without the editor's grid, one
// pixel per crossing from the engine, scaled up by the browser without smoothing to fill the
// 280px box (the mockup's), in the draft's proportions. The mockup's 1px line around it is an
// outline, outside the box, so the cloth keeps all 280px of the pane's width.

export interface FabricPreviewProps {
  draft: Draft;
  cells: Drawdown;
  label: string;
}

export function FabricPreview({ draft, cells, label }: FabricPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ends = draft.threading.length;
  const picks = draft.treadling.length;
  const size = previewSize(ends, picks);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) paint(canvas, renderDrawdown(draft, { cellSize: 1 }, cells));
  }, [draft, cells]);

  return (
    <div className="w-max max-w-full bg-card outline outline-line">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        width={ends}
        height={picks}
        className="block h-auto max-w-full [image-rendering:pixelated]"
        style={{ width: size.width, aspectRatio: `${ends} / ${picks}` }}
      />
    </div>
  );
}
