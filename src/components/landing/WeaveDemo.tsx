"use client";

import { useRef, type CSSProperties } from "react";
import { gsap, useGSAP, MOTION_QUERIES } from "@/lib/gsap";
import "@/lib/gsap/scroll-trigger";

// The Weave Draft Studio section (docs/LANDING.md, motion 6; landing.html:187-198, 465-485,
// script 589-595 and 714-728): a 24 x 24 drawdown of a 2/2 twill with a madder stripe in
// the warp, woven pick by pick as the section scrolls past, a shuttle bar riding the
// current row and a "Pick N of 24" counter.
//
// Every cell is rendered here, woven. Each carries data-draw-in, so with scripts and motion
// the global rule hides it before first paint (the grid then shows its line-colored ground,
// as the file's unwoven loom does); the effect sets the cells to scaleX 0 and shows them.
// Under reduced motion and without scripts the rule does not apply, so the cloth shows
// woven, CSS swaps the live "Pick 0 of 24" for "Pick 24 of 24" and hides the shuttle: the
// file's reduce branch (:705-707) with no script. The whole loom is decorative
// (aria-hidden), so the counter is not a live region.

/** Row-major, as the file builds them (:591): j is the pick (row), i the warp end (column). */
const CELLS = Array.from({ length: 24 * 24 }, (_, n) => {
  const j = Math.floor(n / 24);
  const i = n % 24;
  const up = (i + j) % 4 < 2;
  if (!up) return "bg-(--dd-down)";
  return i % 8 === 6 || i % 8 === 7 ? "bg-(--dd-madder)" : "bg-(--dd-indigo)";
});

/** The drawdown's yarn colors (landing.html:593-594), set once on the grid for its cells. */
const YARNS = {
  "--dd-indigo": "#2E3A87",
  "--dd-madder": "#8E3328",
  "--dd-down": "#E6DCC8",
} as CSSProperties;

const FACTS = [
  ["8", "shafts to start"],
  ["WIF", "standard loom export"],
  ["7", "thread float warning"],
  ["0", "licences to buy"],
] as const;

export function WeaveDemo() {
  const rootRef = useRef<HTMLElement>(null);
  const shuttleRef = useRef<HTMLSpanElement>(null);
  const ddRef = useRef<HTMLDivElement>(null);
  const pickRef = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(MOTION_QUERIES.motionOk, () => {
        const section = rootRef.current;
        const shuttle = shuttleRef.current;
        const dd = ddRef.current;
        const pick = pickRef.current;
        if (!section || !shuttle || !dd || !pick) return;

        const cells = Array.from(dd.children) as HTMLElement[];
        pick.textContent = "Pick 0 of 24";

        // The grid's height and offset change only with layout, so they are measured on
        // refresh rather than on every scroll update (the file reads them each update).
        let gridTop = 0;
        let gridHeight = 0;
        const measure = () => {
          gridTop = dd.offsetTop;
          gridHeight = dd.getBoundingClientRect().height;
        };
        measure();

        // The counter and the shuttle follow the scroll position, as the file's onUpdate
        // does (:721-726): the shuttle lies across the middle of the current pick and goes
        // once the cloth is done. They are written straight to the DOM, and only when they
        // change: GSAP calls made from scroll callbacks would sit outside this context and
        // outlive it. The cleanup below hands the shuttle back to its classes.
        let shownRow = -1;
        let shownY = NaN;
        let shownOpacity = "";
        const follow = (progress: number) => {
          const row = Math.min(24, Math.floor(progress * 24.999));
          if (row !== shownRow) {
            pick.textContent = `Pick ${row} of 24`;
            shownRow = row;
          }
          const y = gridTop - 18 + (Math.min(row, 23) + 0.5) * (gridHeight / 24);
          if (y !== shownY) {
            shuttle.style.transform = `translate(0px, ${y}px)`;
            shownY = y;
          }
          const opacity = progress > 0.99 ? "0" : "1";
          if (opacity !== shownOpacity) {
            shuttle.style.opacity = opacity;
            shownOpacity = opacity;
          }
        };

        // One tween for all 576 cells, one second each, strictly one after another in row
        // order, scrubbed by the section's scroll (:716-728). Transforms only. The start
        // state is part of the tween and the trigger belongs to it, as in the file, so a
        // revert (reduced motion switched on, or leaving the page) takes the trigger down
        // with the tween and leaves every cell woven. A separate gsap.set for scaleX 0, or a
        // separately created trigger, left the cells stuck at scaleX 0 after a revert.
        const weave = gsap.fromTo(
          cells,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: "none",
            duration: 1,
            stagger: { each: 1 },
            scrollTrigger: {
              trigger: section,
              start: "top 72%",
              end: "bottom 55%",
              scrub: 0.4,
              onRefresh: (self) => {
                measure();
                // Before the first update the shuttle keeps its place on the grid's top edge.
                if (shownRow >= 0) follow(self.progress);
              },
              onUpdate: (self) => follow(self.progress),
            },
          },
        );

        // The fromTo has drawn every cell unwoven, so the cells can show.
        gsap.set(cells, { transformOrigin: "0 50%", visibility: "visible" });

        // Loaded, or switched back to motion, partway down the page: count from there.
        const progress = weave.scrollTrigger?.progress ?? 0;
        if (progress > 0) follow(progress);

        return () => {
          shuttle.style.removeProperty("transform");
          shuttle.style.removeProperty("opacity");
        };
      });

      return () => mm.revert();
    },
    { scope: rootRef },
  );

  return (
    <section
      ref={rootRef}
      id="weave"
      aria-labelledby="h-wv"
      className="relative pt-0 pb-[clamp(80px,12vh,140px)]"
    >
      <div className="mx-auto grid w-[min(1280px,100%)] grid-cols-[minmax(0,560px)_minmax(0,1fr)] items-center gap-[clamp(28px,5vw,72px)] px-[clamp(20px,4vw,56px)] [@media(max-width:900px)]:grid-cols-1">
        <div
          aria-hidden="true"
          className="relative border border-line bg-canvas p-[18px] [@media(max-width:900px)]:order-2"
        >
          <span
            ref={shuttleRef}
            className="absolute top-[18px] right-2.5 left-2.5 h-[3px] bg-tape motion-reduce:opacity-0 [@media(scripting:none)]:opacity-0"
            style={{ boxShadow: "0 0 0 1px rgba(23,24,31,.25)" }}
          />
          <div
            ref={ddRef}
            className="grid grid-cols-[repeat(24,1fr)] gap-px border border-line bg-line *:block *:aspect-square"
            style={YARNS}
          >
            {CELLS.map((color, n) => (
              <i key={n} data-draw-in="" className={color} />
            ))}
          </div>
          <div className="mt-3 flex justify-between font-mono text-12 leading-[normal] font-normal text-ink-2">
            <span>2/2 twill, madder stripe in the warp</span>
            <span ref={pickRef} className="motion-reduce:hidden [@media(scripting:none)]:hidden">
              Pick 0 of 24
            </span>
            <span className="hidden motion-reduce:inline [@media(scripting:none)]:inline">
              Pick 24 of 24
            </span>
          </div>
        </div>
        <div>
          <span className="mb-4 block font-mono text-13 leading-[normal] font-medium text-indigo">
            Weave Draft Studio
          </span>
          <h2
            id="h-wv"
            className="m-0 font-serif text-[clamp(40px,5.6vw,78px)] leading-[.98] font-normal tracking-[-.01em]"
          >
            Weave it before
            <br />
            you warp the loom
          </h2>
          <p className="mt-[18px] max-w-[46ch] text-18 leading-[1.55] text-ink-2">
            Threading, tie-up and treadling in, drawdown out. Catch long floats before they snag,
            then export a WIF file your loom software can read.
          </p>
          <ul className="mt-7 grid grid-cols-[1fr_1fr] gap-0">
            {FACTS.map(([value, label]) => (
              <li key={label} className="flex flex-col gap-0.5 border-t border-line py-3.5">
                <b className="font-serif text-30 leading-none font-normal">{value}</b>
                <span className="text-14 leading-[1.55] text-ink-2">{label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
