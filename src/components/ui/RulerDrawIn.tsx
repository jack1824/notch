"use client";

import { useRef } from "react";
import { DURATION, MOTION_QUERIES, gsap, useGSAP } from "@/lib/gsap";
import "@/lib/gsap/scroll-trigger";
import { cx } from "@/lib/cx";
import { Ruler } from "./Ruler";

// The ruler divider, drawn in once from the left when it scrolls into view (DESIGN_SYSTEM.md,
// Motion: "ruler ticks drawing in once"). A clipping window slides in from the left while
// the ruler inside slides the other way, so the ticks unroll in place without stretching:
// transform only, no width animation. With reduced motion, or without JavaScript, the ruler
// is simply there: the hidden start state is set by GSAP, never by CSS.

export interface RulerDrawInProps {
  /** Classes for the outer wrapper (margins, width). */
  className?: string;
}

export function RulerDrawIn({ className }: RulerDrawInProps) {
  const windowRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(MOTION_QUERIES, (context) => {
        // Reduced motion: nothing to hide, the ruler shows as it is.
        if (context.conditions?.reduceMotion) return;

        gsap
          .timeline({
            defaults: { duration: DURATION.slow },
            scrollTrigger: { trigger: windowRef.current, start: "top 92%", once: true },
          })
          .from(windowRef.current, { xPercent: -100, clearProps: "transform" })
          .from(rulerRef.current, { xPercent: 100, clearProps: "transform" }, 0);
      });

      return () => mm.revert();
    },
    { scope: windowRef },
  );

  return (
    <div ref={windowRef} aria-hidden="true" className={cx("overflow-hidden", className)}>
      <Ruler ref={rulerRef} />
    </div>
  );
}
