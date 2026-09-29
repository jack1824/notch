"use client";

import { useRef, type ComponentProps } from "react";

import { cx } from "@/lib/cx";
import { MOTION_QUERIES, NOTCH_EASE, gsap, useGSAP } from "@/lib/gsap";
import { ScrollTrigger } from "@/lib/gsap/scroll-trigger";

// The portfolio's image reveal (docs/DESIGN_SYSTEM.md, Motion: "image reveals on portfolio
// scroll"). Each picture rises 16px and fades in as it scrolls into view, 600ms on the Notch
// ease; pictures that arrive together (a row of the grid) follow each other 80ms apart.
// Transform and opacity only.
//
// The pictures are the group's direct children marked data-draw-in. Before first paint (when
// scripts run and motion is allowed) the group holds them at opacity 0, so they never show
// finished and then vanish when the start state is set. Opacity only, never visibility (as
// the global draw-in rule in globals.css uses): hidden pictures would leave the accessibility
// tree, and a screen reader would skip their alt text until they scrolled into view.
// Pictures already past the start line at mount (on screen at load, or above it on a reload
// partway down the page) are not scrolling into view, so they simply show. With reduced
// motion nothing is held back.

/** Where a picture's reveal starts: its top reaching this percent of the viewport height. */
const START = 92;

const RISE = 16;
const DURATION = 0.6;
const STAGGER = 0.08;

// The pictures' start state before GSAP runs: visible, overriding the global draw-in rule,
// and at opacity 0 under that rule's conditions (scripts run, motion allowed). Printing
// ("Download PDF") shows every picture, revealed or not.
const PICTURES = cx(
  "*:data-draw-in:visible",
  "motion-safe:[@media(scripting:enabled)]:*:data-draw-in:opacity-0",
  "print:*:opacity-100! print:*:transform-none!",
);

export interface RevealGroupProps extends Omit<ComponentProps<"div">, "ref"> {
  /** Classes for the group element, usually the grid (columns, rows, gaps). */
  className?: string;
}

/**
 * A group of pictures that reveal as they scroll into view. Render it as the grid itself and
 * give each picture's wrapper `data-draw-in=""`: `<RevealGroup className="grid grid-cols-3">
 * <div data-draw-in=""><Picture … /></div></RevealGroup>`. Children without data-draw-in are
 * left alone.
 */
export function RevealGroup({ className, children, ...props }: RevealGroupProps) {
  const groupRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const group = groupRef.current;
      if (!group) return;
      const pictures = gsap.utils.toArray<HTMLElement>(group.querySelectorAll(":scope > [data-draw-in]"));
      if (pictures.length === 0) return;

      const mm = gsap.matchMedia();

      mm.add(MOTION_QUERIES, (context) => {
        // Reduced motion: nothing holds the pictures back, they show as they are.
        if (context.conditions?.reduceMotion) return;

        const line = (window.innerHeight * START) / 100;
        const arrived = pictures.filter((picture) => picture.getBoundingClientRect().top < line);
        const waiting = pictures.filter((picture) => !arrived.includes(picture));

        // GSAP warns about an empty target list, so each set runs only when it has one.
        if (arrived.length > 0) gsap.set(arrived, { opacity: 1 });
        if (waiting.length === 0) return;

        // Opacity, not autoAlpha: a waiting picture stays in the accessibility tree.
        gsap.set(waiting, { opacity: 0, y: RISE });
        ScrollTrigger.batch(waiting, {
          start: `top ${START}%`,
          once: true,
          onEnter: (batch) =>
            gsap.to(batch, {
              opacity: 1,
              y: 0,
              duration: DURATION,
              ease: NOTCH_EASE,
              stagger: STAGGER,
              overwrite: true,
              clearProps: "transform",
            }),
        });
      });

      return () => mm.revert();
    },
    { scope: groupRef },
  );

  return (
    <div {...props} ref={groupRef} className={cx(PICTURES, className)}>
      {children}
    </div>
  );
}
