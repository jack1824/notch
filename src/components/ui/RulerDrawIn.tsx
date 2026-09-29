"use client";

import { useRef, type ComponentProps } from "react";
import { DURATION, MOTION_QUERIES, gsap, useGSAP } from "@/lib/gsap";
import "@/lib/gsap/scroll-trigger";
import { cx } from "@/lib/cx";
import { Ruler } from "./Ruler";

// The ruler divider, drawn in once from the left when it scrolls into view (DESIGN_SYSTEM.md,
// Motion: "ruler ticks drawing in once"). A clipping window slides in from the left while
// the ruler inside slides the other way, so the ticks unroll in place without stretching:
// transform only, no width animation.
//
// The window is marked data-draw-in, so the global rule in globals.css hides it before
// first paint when scripts run and motion is allowed. Otherwise the finished ruler would
// show during hydration and then vanish when GSAP sets its start state. The GSAP code
// makes it visible again once that start state is set. A ruler already past its start line
// at mount (its top above 92% of the viewport: above the fold, or on a reload partway down
// the page) is not scrolling into view, so it is simply shown, not drawn. With reduced
// motion, or without JavaScript, the rule does not apply and the ruler is simply there.

export interface RulerDrawInProps extends Omit<ComponentProps<"div">, "children" | "ref"> {
  /** Classes for the outer wrapper (margins, width). */
  className?: string;
}

/** Where the draw-in starts: the ruler's top reaching this percent of the viewport height. */
const START = 92;

export function RulerDrawIn({ className, ...rest }: RulerDrawInProps) {
  const windowRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(MOTION_QUERIES, (context) => {
        // Reduced motion: the draw-in rule does not apply, the ruler shows as it is.
        if (context.conditions?.reduceMotion) return;

        const win = windowRef.current;
        if (!win) return;

        if (win.getBoundingClientRect().top < (window.innerHeight * START) / 100) {
          gsap.set(win, { visibility: "visible" });
          return;
        }

        gsap
          .timeline({
            defaults: { duration: DURATION.slow },
            scrollTrigger: { trigger: win, start: `top ${START}%`, once: true },
          })
          .from(win, { xPercent: -100, clearProps: "transform" })
          .from(rulerRef.current, { xPercent: 100, clearProps: "transform" }, 0);

        // The from() tweens render their start state at once, so the window can show now.
        gsap.set(win, { visibility: "visible" });
      });

      return () => mm.revert();
    },
    { scope: windowRef },
  );

  return (
    <div
      {...rest}
      ref={windowRef}
      data-draw-in=""
      aria-hidden="true"
      className={cx("overflow-hidden", className)}
    >
      <Ruler ref={rulerRef} />
    </div>
  );
}
