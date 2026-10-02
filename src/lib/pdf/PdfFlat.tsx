import { Circle, Path, Svg } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { GARMENT_PATHS, type Garment } from "@/components/ui/GarmentPlaceholder";
import { DOT } from "./theme";

// Garment flats and the pattern-paper dots for the PDFs, drawn as vector paths with
// react-pdf's own SVG primitives (the paths are the ones GarmentPlaceholder draws, in the
// same 100 x 140 viewBox), so they stay sharp in print.

/** Dash for seams (TechPack.dc.html:46). */
export const SEAM_DASH = "2 1.5";

export interface PdfFlatProps {
  garment: Garment;
  /** Height in points; the width keeps the flats' 100:140. */
  height: number;
  stroke: string;
  strokeOpacity?: number;
  /** In viewBox units, as GarmentFlat's strokeWidth. */
  strokeWidth: number;
  /** Draw the construction line (waist seam, center front, placket, waistband). */
  detail?: boolean;
  /** Seams dashed (tech pack flats) or solid (color tiles). */
  dashedSeams?: boolean;
  /** More paths in the same viewBox (measure lines, center front). */
  children?: ReactNode;
}

export function PdfFlat({
  garment,
  height,
  stroke,
  strokeOpacity = 1,
  strokeWidth,
  detail = true,
  dashedSeams = false,
  children,
}: PdfFlatProps) {
  const paths = GARMENT_PATHS[garment];
  return (
    <Svg viewBox="0 0 100 140" width={(height * 100) / 140} height={height}>
      <Path d={paths.outline} fill="none" stroke={stroke} strokeOpacity={strokeOpacity} strokeWidth={strokeWidth} />
      {detail ? (
        <Path
          d={paths.detail}
          fill="none"
          stroke={stroke}
          strokeOpacity={strokeOpacity}
          strokeWidth={strokeWidth}
          strokeDasharray={paths.seam && dashedSeams ? SEAM_DASH : undefined}
        />
      ) : null}
      {children}
    </Svg>
  );
}

/**
 * Stroke width, in viewBox units, that draws about `points` wide on a flat `height` tall.
 * The mockups' 0.7 to 0.8 on a 266px flat is about a 1.4px line.
 */
export function flatStroke(height: number, points = 0.9): number {
  return (points * 140) / Math.max(1, height);
}

/** Pattern-paper dots filling a box (DESIGN_SYSTEM.md, Atelier motifs). */
export function PdfDots({ width, height }: { width: number; height: number }) {
  const dots: { x: number; y: number }[] = [];
  for (let y = DOT.step / 2; y < height; y += DOT.step) {
    for (let x = DOT.step / 2; x < width; x += DOT.step) dots.push({ x, y });
  }
  return (
    <Svg width={width} height={height} style={{ position: "absolute", left: 0, top: 0 }}>
      {dots.map((dot) => (
        <Circle
          key={`${dot.x}-${dot.y}`}
          cx={dot.x}
          cy={dot.y}
          r={DOT.radius}
          fill={DOT.color}
          fillOpacity={DOT.opacity}
        />
      ))}
    </Svg>
  );
}
