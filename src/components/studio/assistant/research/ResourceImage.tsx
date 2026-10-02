"use client";

import { useState } from "react";
import { isHotlinkable } from "@/lib/research/licence";
import type { ResourceImage as Image } from "@/lib/research/types";
import { cx } from "@/lib/cx";

// A resource's picture, loaded from the source itself (the research judge report §7.5): only
// from an allowlisted host, never through next/image (so a V&A image is never copied to an image
// cache), with no referrer (project addresses never leak), lazily. Objects are never cropped:
// the picture sits whole on paper-2, at its own proportions when the record gives them.

export interface ResourceImageProps {
  image: Image;
  /** What the picture shows, from the record: the card's title. */
  alt: string;
  /** "thumb" in the drawer, "display" in the wide view and details. */
  use?: "thumb" | "display";
  className?: string;
  /** Called when the picture cannot be shown, so the card can lay out without it. */
  onFail?: () => void;
}

function ratioOf(image: Image): number | null {
  if (!image.width || !image.height) return null;
  return Math.min(2, Math.max(0.5, image.width / image.height));
}

export function ResourceImage({ image, alt, use = "thumb", className, onFail }: ResourceImageProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const src = use === "thumb" ? image.thumb : image.display;
  if (failed || !isHotlinkable(src)) return null;
  const ratio = ratioOf(image);
  const fail = () => {
    setFailed(true);
    onFail?.();
  };
  // Known proportions reserve the box before the picture arrives; unknown ones take the
  // picture's own height once it loads (a short placeholder until then), capped so a very tall
  // record does not fill the drawer.
  return ratio ? (
    <div className={cx("relative w-full overflow-hidden bg-paper-2", className)} style={{ aspectRatio: ratio }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- hotlinked from the source on purpose: never through next/image (V&A terms) */}
      <img src={src} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={fail} className="absolute inset-0 size-full object-contain" />
    </div>
  ) : (
    <div className={cx("w-full overflow-hidden bg-paper-2", !loaded && "min-h-28", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- hotlinked from the source on purpose: never through next/image (V&A terms) */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={fail}
        onLoad={() => setLoaded(true)}
        className="block h-auto max-h-[320px] w-full object-contain"
      />
    </div>
  );
}
