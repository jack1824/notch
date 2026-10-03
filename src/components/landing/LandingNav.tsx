"use client";

import { useRef } from "react";
import { gsap, useGSAP, MOTION_QUERIES } from "@/lib/gsap";
import { ScrollTrigger } from "@/lib/gsap/scroll-trigger";
import { LandingButton } from "./LandingButton";

// The landing page's sticky nav (docs/LANDING.md, motion 1; landing.html:64-75, :259-274,
// :619-620): translucent paper with a 10px blur, the 68px row (logo, four section links that
// hide at 860px and below, the magnetic "Start your portfolio", which opens onboarding in one
// click, as the hero's and the closing one do), and under it the measuring
// tape that fills with the page scroll. The tape is progress, the tape yellow's own job. It
// scrubs 0.3s behind the scroll; with reduced motion it follows the scroll exactly, with no
// catch-up delay, like a scrollbar. Without JavaScript it stays empty, as in the file.

const LINKS = [
  { href: "#loop", label: "How it works" },
  { href: "#branches", label: "Your branch" },
  { href: "#assistant", label: "Assistant" },
  { href: "#print", label: "Printing" },
] as const;

// Minor ticks every 10px across the top 55%, major ticks every 50px full height
// (landing.html:74). Ink at fixed alpha on the yellow, in both themes, as in the file.
const TAPE_FILL = {
  transform: "scaleX(0)",
  transformOrigin: "0 50%",
  backgroundImage:
    "repeating-linear-gradient(90deg,rgba(23,24,31,.55) 0 1px,transparent 1px 10px),repeating-linear-gradient(90deg,rgba(23,24,31,.9) 0 1px,transparent 1px 50px)",
  backgroundSize: "100% 55%,100% 100%",
  backgroundRepeat: "no-repeat",
} as const;

export function LandingNav() {
  const rootRef = useRef<HTMLElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const fill = fillRef.current;
      if (!fill) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        const { reduceMotion } = context.conditions ?? {};
        // start 0 to "max" is the file's body "top top" to "bottom bottom": the whole page
        // scroll, recomputed after the hero's pin spacing on every refresh.
        ScrollTrigger.create({
          animation: gsap.to(fill, { scaleX: 1, ease: "none" }),
          start: 0,
          end: "max",
          scrub: reduceMotion ? true : 0.3,
        });
      });
      return () => mm.revert();
    },
    { scope: rootRef },
  );

  return (
    <header
      ref={rootRef}
      className="sticky top-0 z-50 bg-paper/88 pt-[env(safe-area-inset-top,0px)] backdrop-blur-[10px]"
    >
      <div className="mx-auto flex h-[68px] w-[min(1280px,100%)] items-center justify-between gap-5 px-[clamp(20px,4vw,56px)]">
        <a href="#top" aria-label="Notch home" className="touch-target flex items-center gap-[9px] no-underline">
          <svg width="17" height="17" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M1 2 L17 2 L9 16 Z" className="fill-indigo" />
          </svg>
          <span className="font-serif text-[32px] leading-none font-normal">Notch</span>
        </a>
        <nav aria-label="Main" className="flex gap-[30px] [@media(max-width:860px)]:hidden">
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="touch-target text-15 leading-[1.55] font-medium text-ink-2 no-underline hover:text-ink"
            >
              {link.label}
            </a>
          ))}
        </nav>
        {/* Straight into the Studio, no sign-in: the prototype opens as each dev server's own
            student until M4 brings accounts. Hidden on narrow phones, where the hero offers it. */}
        <LandingButton href="/studio" size="nav" className="max-[560px]:hidden">
          Open your Studio
        </LandingButton>
        <LandingButton href="/onboarding" variant="primary" size="nav" magnetic>
          Start your portfolio
        </LandingButton>
      </div>
      <div aria-hidden="true" className="relative h-[7px] border-t border-line bg-paper-2">
        <span ref={fillRef} className="absolute inset-0 bg-tape" style={TAPE_FILL} />
      </div>
    </header>
  );
}
