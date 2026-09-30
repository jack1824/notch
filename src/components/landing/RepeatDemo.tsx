"use client";

import { useRef, useState } from "react";
import { MOTION_QUERIES, gsap, useGSAP } from "@/lib/gsap";
import { cx } from "@/lib/cx";

// The Repeat Maker demo (docs/mockups/landing.html:172-185, markup :439-463, script
// :674-703): four layout buttons rearrange a printed cloth of 49 motif tiles (rows and columns
// -1 to 5, each a fifth of the box). Straight; half-drop (odd columns down half a tile);
// brick (odd rows across half a tile); mirror (odd columns flipped across, odd rows flipped
// down). Every tile travels 0.9s on power3.inOut, delayed by its distance from the centre
// tile, so the cloth rearranges outward. Reduced motion: tiles jump to the new layout.
//
// Tiles are placed with xPercent / yPercent (a percent of the tile's own width), so they
// need no measuring and no resize handler. The server renders the half-drop layout as inline
// transforms; GSAP owns the transforms from mount on, and React never re-renders them.

type Layout = "straight" | "half" | "brick" | "mirror";

const LAYOUTS: ReadonlyArray<{ id: Layout; label: string }> = [
  { id: "straight", label: "Straight" },
  { id: "half", label: "Half-drop" },
  { id: "brick", label: "Brick" },
  { id: "mirror", label: "Mirror" },
];

const MESSAGES: Record<Layout, string> = {
  straight: "Straight, 28 cm tile. Edges match, 300 DPI at print size.",
  half: "Half-drop, 28 cm tile. Edges match, 300 DPI at print size.",
  brick: "Brick, 28 cm tile. Edges match, 300 DPI at print size.",
  mirror: "Mirror, 28 cm tile. Edges match, 300 DPI at print size.",
};

const INITIAL: Layout = "half";

function place(layout: Layout, r: number, c: number) {
  let xPercent = c * 100;
  let yPercent = r * 100;
  let scaleX = 1;
  let scaleY = 1;
  if (layout === "half" && Math.abs(c) % 2 === 1) yPercent += 50;
  if (layout === "brick" && Math.abs(r) % 2 === 1) xPercent += 50;
  if (layout === "mirror") {
    scaleX = Math.abs(c) % 2 ? -1 : 1;
    scaleY = Math.abs(r) % 2 ? -1 : 1;
  }
  return { xPercent, yPercent, scaleX, scaleY };
}

/** Rows, then columns, -1 to 5, in the file's order (later tiles paint over earlier ones). */
const TILES = Array.from({ length: 49 }, (_, i) => {
  const r = Math.floor(i / 7) - 1;
  const c = (i % 7) - 1;
  const p = place(INITIAL, r, c);
  return { r, c, transform: `translate(${p.xPercent}%, ${p.yPercent}%)` };
});

const MOTIF_ID = "notch-repeat-motif";
const PETALS = [0, 45, 90, 135, 180, 225, 270, 315];

export function RepeatDemo() {
  const [layout, setLayout] = useState<Layout>(INITIAL);
  const boxRef = useRef<HTMLDivElement>(null);

  const { contextSafe } = useGSAP(
    () => {
      // Hand the server-rendered transforms to GSAP as percentages (x and y stay 0).
      boxRef.current?.querySelectorAll<HTMLElement>("[data-tile]").forEach((tile, i) => {
        gsap.set(tile, { x: 0, y: 0, ...place(INITIAL, TILES[i].r, TILES[i].c) });
      });
    },
    { scope: boxRef },
  );

  // contextSafe is applied at click time, not during render, so the box ref is only read in
  // the event handler (react-hooks/refs). The tweens join the hook's context and are reverted
  // with it when the page unmounts.
  function select(next: Layout) {
    setLayout(next);
    contextSafe(() => {
      const box = boxRef.current;
      if (!box) return;
      const reduce = window.matchMedia(MOTION_QUERIES.reduceMotion).matches;
      box.querySelectorAll<HTMLElement>("[data-tile]").forEach((tile, i) => {
        const { r, c } = TILES[i];
        const to = place(next, r, c);
        if (reduce) {
          gsap.set(tile, { ...to, overwrite: true });
        } else {
          gsap.to(tile, {
            ...to,
            duration: 0.9,
            delay: Math.hypot(c - 2, r - 2) * 0.035,
            ease: "power3.inOut",
            overwrite: true,
          });
        }
      });
    })();
  }

  return (
    <section id="repeat" aria-labelledby="h-rep" className="relative pt-0 pb-[clamp(80px,12vh,140px)]">
      {/* The motif (:455-460), drawn once and used by every tile. */}
      <svg aria-hidden="true" width="0" height="0" className="absolute">
        <symbol id={MOTIF_ID}>
          <g fill="#8E3328">
            {PETALS.map((deg) => (
              <ellipse key={deg} cx="50" cy="31" rx="6" ry="14" transform={deg ? `rotate(${deg} 50 50)` : undefined} />
            ))}
          </g>
          <circle cx="50" cy="50" r="7" fill="#E6DCC8" />
          <path d="M66 66 Q84 70 92 92 Q72 86 66 66 Z" fill="#6F7479" />
        </symbol>
      </svg>

      <div className="mx-auto grid w-[min(1280px,100%)] grid-cols-[minmax(0,1fr)_minmax(0,560px)] items-center gap-[clamp(28px,5vw,72px)] px-[clamp(20px,4vw,56px)] [@media(max-width:900px)]:grid-cols-[1fr]">
        <div>
          <span className="mb-4 block font-mono text-13 leading-[normal] font-medium text-indigo">
            Repeat Maker, working demo
          </span>
          <h2
            id="h-rep"
            className="m-0 font-serif text-[clamp(40px,5.6vw,78px)] leading-[.98] font-normal tracking-[-.01em]"
          >
            Any motif,
            <br />
            any repeat
          </h2>
          <p className="mt-[18px] mb-0 max-w-[46ch] text-18 leading-[1.55] text-ink-2">
            The kind of repeat tools that usually live in paid plugins, free in your browser. Switch the layout and
            watch the cloth rearrange.
          </p>

          <div
            role="group"
            aria-label="Repeat layout"
            className="mt-7 inline-flex max-w-full overflow-hidden rounded-full border border-ink [@media(max-width:440px)]:flex"
          >
            {LAYOUTS.map(({ id, label }, i) => (
              <button
                key={id}
                type="button"
                aria-pressed={layout === id}
                onClick={() => select(id)}
                className={cx(
                  "min-h-11 cursor-pointer border-0 bg-transparent px-[18px] font-sans text-14 leading-[normal] font-medium text-ink",
                  "aria-pressed:bg-ink aria-pressed:font-semibold aria-pressed:text-paper",
                  // The group clips its children to the pill, so the focus ring sits inside
                  // the button (paper on the pressed ink fill).
                  "focus-visible:-outline-offset-4 aria-pressed:focus-visible:outline-paper",
                  i === 0 && "rounded-l-full",
                  i === LAYOUTS.length - 1 && "rounded-r-full",
                  "[@media(max-width:440px)]:flex-1 [@media(max-width:440px)]:px-1.5 [@media(max-width:440px)]:text-[13.5px]",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <p className="mt-[22px] mb-[15px] flex max-w-[44ch] items-start gap-3 text-15 leading-[1.55]">
            <i aria-hidden="true" className="mt-[7px] size-2.5 shrink-0 rounded-full bg-success" />
            <span>
              <span id="rep-msg" aria-live="polite">
                {MESSAGES[layout]}
              </span>
              <br />
              <span className="font-mono text-13 leading-[1.55] text-ink-2">4 full tiles across 44 inch fabric</span>
            </span>
          </p>
        </div>

        <div
          ref={boxRef}
          role="img"
          aria-label="Printed fabric preview in the selected repeat"
          className="relative aspect-square overflow-hidden border border-line"
          style={{ background: "#E6DCC8" }}
        >
          {TILES.map(({ r, c, transform }) => (
            <div
              key={`${r},${c}`}
              data-tile=""
              className="absolute top-0 left-0 aspect-square w-1/5 will-change-transform"
              style={{ transform }}
            >
              <svg viewBox="0 0 100 100" aria-hidden="true" className="block size-full">
                <use href={`#${MOTIF_ID}`} />
              </svg>
              {r === 1 && c === 1 && (
                <span className="absolute inset-0" style={{ outline: "2px solid #2E3A87", outlineOffset: -2 }} />
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
