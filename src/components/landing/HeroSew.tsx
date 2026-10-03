"use client";

import { Fragment, useRef } from "react";
import { cx } from "@/lib/cx";
import { gsap, MOTION_QUERIES, useGSAP } from "@/lib/gsap";
import { ScrollTrigger } from "@/lib/gsap/scroll-trigger";
import { LandingButton } from "./LandingButton";
import { BACK_PIECES, PATTERN_PIECES } from "./hero-pieces";
import styles from "./HeroSew.module.css";

// The landing page's hero (docs/mockups/landing.html: CSS 77-104, markup 277-346, script
// 622-672; docs/LANDING.md, motion 2 and 3). The headline rises word by word and the six
// pattern pieces draw in; then scrolling sews them into a block-printed dress: pinned on
// desktop, scrubbed as the figure passes on phones.
//
// Everything renders on the server: the headline split into words, and the pieces at their
// flat positions with their outlines drawn, so without JavaScript the page shows the flat
// pattern. Parts the intro animates carry data-draw-in (hidden before first paint only when
// scripts run and motion is allowed); the effect sets their start states, then shows them.
// With reduced motion there is no intro and no pin: the garment shows sewn and annotated.
//
// GSAP wraps the pinned section in a pin spacer that React does not know about, so this
// component holds no state and never re-renders after mount; useGSAP's revert removes the
// spacer on route change.

const HEADLINE = "Your process is the portfolio";
const WORDS = HEADLINE.split(" ");

// The file's breakpoint (landing.html:104, :666-670), written as media queries so the grid
// stacks at exactly the width where the pin turns off. Tailwind's max-[900px] would be
// `width < 900px`, one pixel off.
const DESKTOP = "(min-width: 901px)";
const MOBILE = "(max-width: 900px)";

/** A notch mark in a 12px box, before the eyebrow line. */
function EyebrowMark() {
  return (
    <svg width="12" height="12" viewBox="0 0 18 18" aria-hidden="true" className="shrink-0">
      <path d="M1 2 L17 2 L9 16 Z" className="fill-indigo" />
    </svg>
  );
}

/** The #blk block-print repeat that fills the sewn pieces (landing.html:293-297). */
function BlockPrintPattern() {
  return (
    <pattern id="blk" width="18" height="18" patternUnits="userSpaceOnUse">
      <rect width="18" height="18" fill="#8E3328" />
      <g fill="#E9C9A8">
        <ellipse cx="9" cy="5.6" rx="1.3" ry="2.6" />
        <ellipse cx="9" cy="12.4" rx="1.3" ry="2.6" />
        <ellipse cx="5.6" cy="9" rx="2.6" ry="1.3" />
        <ellipse cx="12.4" cy="9" rx="2.6" ry="1.3" />
      </g>
      <circle cx="9" cy="9" r="1.2" fill="#6F2A22" />
      <circle cx="0" cy="0" r="1.3" fill="#E9C9A8" />
      <circle cx="18" cy="0" r="1.3" fill="#E9C9A8" />
      <circle cx="0" cy="18" r="1.3" fill="#E9C9A8" />
      <circle cx="18" cy="18" r="1.3" fill="#E9C9A8" />
    </pattern>
  );
}

// Annotation strokes: pathLength 1 with a dash of 1 offset by 1 hides a line until the sew
// timeline draws it (the file measures getTotalLength for the same effect).
const ANNOT_LINE = "fill-none stroke-indigo [stroke-width:1]";
const ANNOT_LABEL = "fill-indigo font-mono text-11 font-medium opacity-0";
const hidden = { pathLength: 1, strokeDasharray: "1", strokeDashoffset: "1" } as const;

/** Labels for the sewn garment (landing.html:331-340), drawn at the end of the sew. */
function Annotations() {
  return (
    <g id="annot">
      <path data-annot-line {...hidden} className={ANNOT_LINE} d="M180,212 L122,152 L24,152" />
      <circle data-annot-mark className="fill-indigo opacity-0" cx="180" cy="212" r="3.5" />
      <text data-annot-mark className={ANNOT_LABEL} x="24" y="143">
        Bagru hand-block print
      </text>
      <path data-annot-line {...hidden} className={ANNOT_LINE} d="M262,392 L150,392 L132,374" />
      <circle data-annot-mark className="fill-indigo opacity-0" cx="262" cy="392" r="3.5" />
      <text data-annot-mark className={ANNOT_LABEL} x="24" y="368">
        Khadi, 60s count
      </text>
      <path
        data-annot-line
        {...hidden}
        className={ANNOT_LINE}
        d="M446,124 L446,460 M440,124 L452,124 M440,460 L452,460"
      />
      <text data-annot-mark className={ANNOT_LABEL} x="460" y="296">
        CB 104 cm
      </text>
    </g>
  );
}

export function HeroSew() {
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const root = rootRef.current;
      const stage = stageRef.current;
      if (!root || !stage) return;
      const q = gsap.utils.selector(root);
      const piece = (id: string) => q(`[data-piece="${id}"]`);
      const outlines = q("[data-outline]");

      // The pieces already render at their flat positions; this hands the same values to
      // GSAP with the pivot at the top centre (landing.html:631-633).
      for (const { id, flat } of PATTERN_PIECES) {
        const [x, y, rotation] = flat;
        gsap.set(piece(id), { x, y, rotation, transformOrigin: "50% 0%" });
      }

      // The sew (landing.html:643-653), driven by scroll. The marks fade out from fully
      // shown. (The file's plain `to` records the intro's hidden start instead, so there the
      // marks snap away on the first scroll or any resize and never come back.)
      const sew = gsap.timeline({ paused: true, defaults: { ease: "power2.inOut" } });
      const marksOut = { opacity: 0, duration: 0.25, immediateRender: false };
      sew.fromTo(q("[data-marks]"), { opacity: 1 }, marksOut);
      PATTERN_PIECES.forEach(({ id, sewn }, k) => {
        const [x, y, rotation] = sewn;
        sew.to(piece(id), { x, y, rotation, duration: 1 }, 0.15 + k * 0.09);
      });
      sew
        .to(outlines, { fillOpacity: 1, duration: 0.5 }, ">-0.25")
        .to(BACK_PIECES.flatMap(piece), { opacity: 0, duration: 0.2 }, "<")
        .to(q('[data-cap="a"]'), { opacity: 0, y: -6, duration: 0.25 }, "<")
        .fromTo(q('[data-cap="b"]'), { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.25 }, "<0.1")
        .to(q("[data-annot-line]"), { strokeDashoffset: 0, duration: 0.5, stagger: 0.12, ease: "power1.inOut" })
        .to(q("[data-annot-mark]"), { opacity: 1, duration: 0.25, stagger: 0.05 }, "<0.2");

      // Created inside useGSAP's context, so it reverts with it (pins and all) on unmount.
      const mm = gsap.matchMedia();

      // The intro (landing.html:659-663). GSAP's own default ease is power1.out; ours is the
      // Notch ease, so the marks name it. The marks fade in on an inner group, because the sew
      // fades the outer one and ScrollTrigger re-renders the sew at its start on every
      // refresh (fonts, load, resize), which would cut into a shared opacity.
      mm.add(MOTION_QUERIES.motionOk, () => {
        gsap.set(outlines, { strokeDasharray: 1, strokeDashoffset: 1 });
        const intro = gsap.timeline({ delay: 0.15 });
        intro
          .from(q("[data-word]"), { yPercent: 110, duration: 1.1, stagger: 0.07, ease: "power4.out" }, 0)
          .from(q("[data-rise]"), { y: 14, opacity: 0, duration: 0.8, stagger: 0.08, ease: "power3.out" }, 0.35)
          .to(outlines, { strokeDashoffset: 0, duration: 1.5, stagger: 0.12, ease: "power2.inOut" }, 0.2)
          .from(q("[data-marks-in]"), { opacity: 0, duration: 0.6, stagger: 0.06, ease: "power1.out" }, 1.1);
        // Start states are set: show what data-draw-in hid.
        gsap.set(q("[data-draw-in]"), { visibility: "visible" });
      });

      // The sew on scroll (landing.html:665-671): pinned on desktop, scrubbed on phones.
      mm.add(`${MOTION_QUERIES.motionOk} and ${DESKTOP}`, () => {
        ScrollTrigger.create({
          animation: sew,
          trigger: root,
          start: "top top+=75",
          end: "+=130%",
          scrub: 0.7,
          pin: true,
          anticipatePin: 1,
        });
      });
      mm.add(`${MOTION_QUERIES.motionOk} and ${MOBILE}`, () => {
        ScrollTrigger.create({
          animation: sew,
          trigger: stage,
          start: "top 60%",
          end: "bottom 25%",
          scrub: 0.6,
        });
      });

      // Reduced motion: the finished garment, printed and annotated (landing.html:655-657).
      mm.add(MOTION_QUERIES.reduceMotion, () => {
        sew.progress(1);
        return () => {
          sew.progress(0);
        };
      });
    },
    { scope: rootRef },
  );

  return (
    <section
      ref={rootRef}
      aria-labelledby="h-hero"
      className="relative flex min-h-[calc(100svh-75px)] items-center py-[clamp(28px,5vh,56px)] [@media(max-width:900px)]:min-h-auto"
    >
      <div className="mx-auto grid w-[min(1280px,100%)] grid-cols-[minmax(0,1fr)_minmax(0,560px)] items-center gap-[clamp(28px,5vw,72px)] px-[clamp(20px,4vw,56px)] [@media(max-width:900px)]:grid-cols-[1fr]">
        <div>
          <p
            data-rise
            data-draw-in
            className="mb-[18px] flex items-center gap-2.5 text-15 leading-[1.55] text-ink-2"
          >
            <EyebrowMark />
            For fashion and textile design students
          </p>
          <h1
            id="h-hero"
            aria-label={HEADLINE}
            data-draw-in
            className="mb-[26px] font-serif text-[clamp(56px,8vw,116px)] leading-[.9] font-normal tracking-[-.015em]"
          >
            {WORDS.map((word, i) => (
              <Fragment key={i}>
                {i > 0 && " "}
                <span className="-mb-[.08em] inline-block overflow-hidden pb-[.08em] align-top">
                  <span data-word className="inline-block">
                    {word}
                  </span>
                </span>
              </Fragment>
            ))}
          </h1>
          <p
            data-rise
            data-draw-in
            className="mb-[30px] max-w-[32ch] text-[clamp(18px,1.6vw,21px)] leading-[1.5] text-ink-2"
          >
            Collect references, work through every stage of a project, and publish a portfolio that
            shows how you think, not just what you made.
          </p>
          <div data-rise data-draw-in className="flex flex-wrap gap-3">
            <LandingButton href="/onboarding" variant="primary" magnetic>
              Start your portfolio
            </LandingButton>
            <LandingButton href="/studio">Open your Studio</LandingButton>
            <LandingButton href="#loop">See how it works</LandingButton>
          </div>
          <p data-rise data-draw-in className="mt-[18px] text-14 leading-[1.55] text-chalk">
            Free for students. Brands pay to search and hire.
          </p>
        </div>

        <figure
          ref={stageRef}
          aria-label="Sewing pattern pieces that assemble into a finished dress as you scroll"
          className="relative m-0 aspect-square border border-line bg-canvas pattern-dots"
        >
          <svg
            id="garment"
            viewBox="0 0 600 600"
            role="img"
            aria-hidden="true"
            className="block h-full w-full"
          >
            <defs>
              <BlockPrintPattern />
            </defs>

            {PATTERN_PIECES.map(({ id, outline, grain, notches, label, sub, flat }) => (
              <g
                key={id}
                id={`p-${id}`}
                data-piece={id}
                transform={`translate(${flat[0]} ${flat[1]})`}
              >
                <path
                  data-outline
                  data-draw-in
                  pathLength={1}
                  d={outline}
                  className="stroke-ink [fill-opacity:0] [fill:url(#blk)] [stroke-linejoin:round] [stroke-width:1.3]"
                />
                <g data-marks>
                  <g data-marks-in data-draw-in>
                    <path d={grain} className="fill-none stroke-indigo [stroke-width:1]" />
                    {notches.map((d) => (
                      <path key={d} d={d} className="fill-indigo stroke-none" />
                    ))}
                    <text
                      x={label.x}
                      y={label.y}
                      textAnchor="middle"
                      className="fill-ink font-mono text-11 font-medium"
                    >
                      {label.text}
                    </text>
                    <text
                      x={sub.x}
                      y={sub.y}
                      textAnchor="middle"
                      className="fill-chalk font-mono text-[9.5px] font-normal"
                    >
                      {sub.text}
                    </text>
                  </g>
                </g>
              </g>
            ))}

            <Annotations />
          </svg>
          <figcaption className="absolute right-3.5 bottom-3 left-3.5 grid font-mono text-12 leading-[1.55] text-ink-2">
            <span data-cap="a" className="col-start-1 row-start-1">
              6 pattern pieces, laid on 112 cm khadi
            </span>
            <span data-cap="b" className="col-start-1 row-start-1 opacity-0">
              Monsoon, look 3. Aditi Rao, textile design
            </span>
          </figcaption>
        </figure>
      </div>

      <div
        aria-hidden="true"
        className="absolute bottom-[18px] left-1/2 flex -translate-x-1/2 items-center gap-2 font-mono text-12 leading-[1.55] text-chalk [@media(max-width:900px)]:hidden"
      >
        <i className={cx("block h-7 w-px origin-top bg-chalk", styles.hint)} />
        Scroll to sew
      </div>
    </section>
  );
}
