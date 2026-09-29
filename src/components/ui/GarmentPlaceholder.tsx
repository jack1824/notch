import type { ComponentProps } from "react";
import { strokeOn, WHITE } from "@/lib/color";
import { cx } from "@/lib/cx";
import type { Hex } from "@/lib/types";

// Hand-drawn garment flats and the colored tile that stands in for student photos until
// real images exist (docs/DESIGN_SYSTEM.md, Components). Path data is copied exactly from
// docs/mockups/Main.dc.html; every flat shares the viewBox 0 0 100 140.

export type Garment = "dress" | "jacket" | "kurta" | "trouser";

/**
 * How the flat is stroked:
 * - `light`: white at 85%, on dark tiles (Main.dc.html:127). There is no white token (the
 *   default palette is removed on purpose) and `on-indigo` / `on-accent` turn dark in dark
 *   mode while a student color does not, so white is the `WHITE` constant from
 *   src/lib/color.ts, set inline.
 * - `dark`: ink at 80%, on light tiles (Main.dc.html:142). Painted with `night`, ink's light
 *   value that never flips, because the tile keeps its color in dark mode too.
 * - `ink`: full ink that follows the theme, for flats drawn on the dotted canvas
 *   (TechPack.dc.html:46).
 */
export type GarmentTone = "light" | "dark" | "ink";

export interface GarmentPath {
  outline: string;
  /** Construction lines drawn over the outline. */
  detail: string;
  /** The detail is a seam, drawn dashed on tech pack flats. */
  seam: boolean;
}

/**
 * The path data, for drawings GarmentFlat does not cover (an animated or filled flat, such
 * as the homepage hero). Reuse it; never paste the paths again.
 */
export const GARMENT_PATHS: Record<Garment, GarmentPath> = {
  // Main.dc.html:57 and :127, waist seam from :59
  dress: {
    outline:
      "M38 8 Q50 16 62 8 L74 14 L84 40 L74 44 L68 32 L70 58 L88 132 L12 132 L30 58 L32 32 L26 44 L16 40 L26 14 Z",
    detail: "M30 58 Q50 64 70 58",
    seam: true,
  },
  // Main.dc.html:135, center front and lapels
  jacket: {
    outline:
      "M36 10 L50 20 L64 10 L82 18 L90 92 L76 94 L72 52 L72 130 L28 130 L28 52 L24 94 L10 92 L18 18 Z",
    detail: "M50 20 L50 130 M36 10 L44 46 L50 20 M64 10 L56 46 L50 20",
    seam: false,
  },
  // Main.dc.html:142, placket
  kurta: {
    outline:
      "M40 8 Q50 14 60 8 L78 14 L92 62 L80 66 L70 36 L74 132 L26 132 L30 36 L20 66 L8 62 L22 14 Z",
    detail: "M50 11 L50 40",
    seam: false,
  },
  // Main.dc.html:150, waistband
  trouser: {
    outline: "M28 8 L72 8 L78 132 L56 132 L50 44 L44 132 L22 132 Z",
    detail: "M28 16 L72 16",
    seam: false,
  },
};

const TONES: Record<GarmentTone, { className?: string; stroke?: string; opacity?: number }> = {
  light: { stroke: WHITE, opacity: 0.85 },
  dark: { className: "stroke-night", opacity: 0.8 },
  ink: { className: "stroke-ink" },
};

/** Dash for seams on tech pack flats (TechPack.dc.html:46). */
const SEAM_DASH = "2 1.5";

export interface GarmentFlatProps
  extends Omit<ComponentProps<"svg">, "stroke" | "strokeWidth" | "fill" | "viewBox"> {
  garment: Garment;
  /** Default `ink`, for flats on the canvas. GarmentPlaceholder picks light or dark. */
  tone?: GarmentTone;
  /**
   * In viewBox units (the flat is 140 tall), so the line scales with the drawing, as in the
   * mockups. Rendered width is strokeWidth x flat height / 140. The mockups use 0.7 to 0.8
   * for flats taller than 250px, 1 for 180 to 280px and 1.2 around 110 to 130px; a flat
   * under 40px tall needs about 3.
   */
  strokeWidth?: number;
  /**
   * Seams (the dress waist) are dashed on tech pack flats (TechPack.dc.html:46) and solid on
   * colored tiles (Main.dc.html:127). Defaults to dashed for the `ink` tone.
   */
  seams?: "solid" | "dashed";
  /**
   * Draw the construction line (waist seam, center front, placket, waistband). Default
   * true. The sketch-like outline-only dress on the Swatchbook card, mobile portfolio,
   * motion ad and generator mockups (Swatchbook.dc.html:63) is `detail={false}`.
   */
  detail?: boolean;
}

/**
 * A garment flat, stroke only. Size it with className (`h-[266px] w-[190px]`); the drawing
 * keeps its 100 x 140 proportions and centers in the box. Decorative (aria-hidden) unless
 * it gets an aria-label, which makes it role="img". Children are extra SVG content in the
 * same 100 x 140 coordinates, such as tech pack measure lines.
 */
export function GarmentFlat({
  garment,
  tone = "ink",
  strokeWidth = 1,
  seams = tone === "ink" ? "dashed" : "solid",
  detail = true,
  className,
  style,
  children,
  ...props
}: GarmentFlatProps) {
  const flat = GARMENT_PATHS[garment];
  const stroke = TONES[tone];
  const labelled = props["aria-label"] !== undefined || props["aria-labelledby"] !== undefined;

  return (
    <svg
      viewBox="0 0 100 140"
      role={labelled ? "img" : undefined}
      aria-hidden={labelled ? undefined : true}
      {...props}
      fill="none"
      strokeWidth={strokeWidth}
      strokeOpacity={stroke.opacity}
      className={cx(stroke.className, className)}
      style={stroke.stroke ? { stroke: stroke.stroke, ...style } : style}
    >
      <path data-garment-outline="" d={flat.outline} />
      {detail && (
        <path
          data-garment-detail=""
          d={flat.detail}
          strokeDasharray={flat.seam && seams === "dashed" ? SEAM_DASH : undefined}
        />
      )}
      {children}
    </svg>
  );
}

export interface GarmentPlaceholderProps extends Omit<ComponentProps<"div">, "color"> {
  garment: Garment;
  /** The student or project color, e.g. "#8E3328". Applied inline, never as a token. */
  color: Hex;
  /**
   * Names the image for screen readers ("Monsoon, reworked in khadi"). Without it the tile
   * is decorative, which is right when a visible caption sits next to it.
   */
  label?: string;
  /** Overrides the automatic stroke: light on dark colors, dark on light ones (strokeOn). */
  tone?: GarmentTone;
  /** See GarmentFlatProps. Default 1, right for flats 180 to 280px tall. */
  strokeWidth?: number;
  /** See GarmentFlatProps. Solid unless the tone is `ink`. */
  seams?: "solid" | "dashed";
  /** See GarmentFlatProps. Default true. */
  detail?: boolean;
}

/**
 * A square-cornered tile in the student's color with a garment flat centered on it, used
 * everywhere until real images exist. The flat fills about two thirds of the tile, as in
 * the mockups (Main.dc.html:126-151: a 260px tile holds a 182px flat).
 *
 * The tile takes its size from className: a height (`h-[600px]`, width follows the parent),
 * an aspect ratio (`aspect-square`), a fixed size (`size-14`) or `size-full` in a sized
 * parent. Children render on top for overlays; the tile is `relative`, so position them
 * with `absolute`.
 *
 * The label goes on the flat (role="img") rather than on the tile, because role="img"
 * hides its descendants from assistive tech and would hide interactive overlays.
 */
export function GarmentPlaceholder({
  garment,
  color,
  label,
  tone,
  strokeWidth,
  seams,
  detail,
  className,
  style,
  children,
  ...props
}: GarmentPlaceholderProps) {
  return (
    <div
      {...props}
      className={cx("relative", className)}
      style={{ backgroundColor: color, ...style }}
    >
      <GarmentFlat
        garment={garment}
        tone={tone ?? strokeOn(color)}
        strokeWidth={strokeWidth}
        seams={seams}
        detail={detail}
        aria-label={label}
        className="absolute inset-0 m-auto size-2/3"
      />
      {children}
    </div>
  );
}
