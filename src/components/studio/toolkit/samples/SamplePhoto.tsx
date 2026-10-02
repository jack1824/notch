import { cx } from "@/lib/cx";
import type { SamplePhotoView } from "@/lib/data/samples";

// A sample's photo as a block (SampleLog.dc.html:45, the card's 150px image; :56, the detail
// pane's 160px one): the stored picture, the picture's color for one saved without a file (the
// seed's), or, for a sample logged without a photo, the dotted canvas saying so.

export interface SamplePhotoProps {
  photo: SamplePhotoView | null;
  /** The picture's alt; the card's own title names it, so cards pass "". */
  alt?: string;
  className?: string;
}

export function SamplePhoto({ photo, alt = "", className }: SamplePhotoProps) {
  if (photo?.src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a stored file of any size, cropped to the block
      <img src={photo.src} alt={alt} loading="lazy" decoding="async" className={cx("block w-full object-cover", className)} />
    );
  }
  if (photo) {
    return (
      <span
        aria-hidden="true"
        className={cx("block w-full forced-color-adjust-none", className)}
        style={{ backgroundColor: photo.color }}
      />
    );
  }
  return (
    <span className={cx("flex w-full items-center justify-center bg-canvas pattern-dots", className)}>
      <span className="bg-canvas px-2 text-12 text-chalk">No photo yet</span>
    </span>
  );
}
