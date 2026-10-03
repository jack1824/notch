import Image from "next/image";

import { GarmentPlaceholder } from "@/components/ui/GarmentPlaceholder";
import { cx } from "@/lib/cx";
import type { PictureView } from "@/lib/data/public";

export interface PictureProps {
  picture: PictureView;
  /** Size the picture here (`h-[720px]`, `aspect-[4/5]`, `size-full`); it fills that box. */
  className?: string;
  /** Garment flat stroke, in viewBox units (see GarmentFlat). */
  strokeWidth?: number;
  /** Load the image with the page, not when it nears the viewport: the picture at the top. */
  eager?: boolean;
}

/**
 * A picture on a public page. A stored photo fills its box, cropped to it, on paper-2 (the
 * portfolio theme's quiet surface), never on its own first palette color: the palette is read
 * from opaque pixels only, so a background-removed garment would vanish into a block of its
 * own color. The seed's pictures, which have no file, are square-cornered tiles in their
 * color, with a garment flat where the mockups draw one (docs/mockups/Main.dc.html:126-151,
 * Portfolio.dc.html:35-38 and :73-78). A background-removed cut-out (the portfolio
 * generator's) is shown whole, contained and inset on the same field, never cropped. Named
 * for screen readers when it has alt text, decorative otherwise.
 */
export function Picture({ picture, className, strokeWidth, eager = false }: PictureProps) {
  if (picture.src) {
    return (
      <div className={cx("relative overflow-hidden bg-paper-2 forced-color-adjust-none", className)}>
        {/* Served as stored (/api/portfolio once published); the box sets the size and object-cover crops. */}
        <Image
          src={picture.src}
          alt={picture.alt ?? ""}
          fill
          unoptimized
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : undefined}
          className={picture.cutout ? "object-contain p-4 md:p-8" : "object-cover"}
        />
      </div>
    );
  }

  if (picture.garment) {
    return (
      <GarmentPlaceholder
        garment={picture.garment}
        color={picture.color}
        label={picture.alt ?? undefined}
        strokeWidth={strokeWidth}
        className={cx("forced-color-adjust-none", className)}
      />
    );
  }

  return (
    <div
      {...(picture.alt ? { role: "img", "aria-label": picture.alt } : { "aria-hidden": true })}
      className={cx("forced-color-adjust-none", className)}
      style={{ backgroundColor: picture.color }}
    />
  );
}
