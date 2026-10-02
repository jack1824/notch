import { cx } from "@/lib/cx";
import type { Hex } from "@/lib/types";

// A picture in a craft study: the stored image on the neutral backdrop (paper-2), or the
// item's color tile when it has no file (the seed's references). Square, as images are in the
// design system. Decorative when the student gave it no description: the step or motif next
// to it names it.

export interface PictureTileProps {
  src: string | null;
  color: Hex;
  alt: string | null;
  className?: string;
}

export function PictureTile({ src, color, alt, className }: PictureTileProps) {
  if (src) {
    return (
      <span className={cx("block overflow-hidden bg-paper-2", className)}>
        {/* Stored pictures come from /api/files; next/image would add nothing for these sizes. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt ?? ""} loading="lazy" decoding="async" className="size-full object-cover" />
      </span>
    );
  }
  return (
    <span
      role={alt ? "img" : undefined}
      aria-label={alt ?? undefined}
      aria-hidden={alt ? undefined : true}
      className={cx("block forced-color-adjust-none", className)}
      style={{ backgroundColor: color }}
    />
  );
}
