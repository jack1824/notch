"use client";

import { useRef } from "react";
import { gsap, useGSAP, MOTION_QUERIES } from "@/lib/gsap";
import "@/lib/gsap/scroll-trigger";

// The Print Studio section (docs/LANDING.md, motion 8; landing.html:227-239, 528-548, script
// 736-740): four print checks beside a bolt of block-printed cloth. As the section scrolls
// in, the cloth unrolls off the madder roll from left to right and the check dots turn
// green one after another, scrubbed.
//
// The dots: each check carries --p, how far it has passed (0 to 1), and its dot mixes
// --success into --line by that amount. The file tweens a --c color to --ok read once at
// start; tweening the amount instead gives the same colors at every frame, and they follow
// the theme when the visitor flips it later, since --success is read by the browser at the
// moment it paints. --p is 1 under reduced motion and without scripts (the file's reduce
// branch, :709-710), so every dot is green there with no script at all.
//
// The cloth is rendered unrolled (the file's end clip, inset(0 0% 0 0)) and marked
// data-draw-in: the global rule hides it before first paint only when scripts run and motion
// is allowed, and the effect sets the rolled-up clip before showing it. Otherwise it simply
// shows, unrolled.

const CHECKS = [
  ["Seamless edges", "All four sides of the tile line up."],
  ["Resolution at print size", "300 DPI at the real 28 cm, not just on screen."],
  ["Fits the fabric width", "4 full tiles across 44 inch, no cut-off at the selvedge."],
  [
    "Ready to send",
    "PNG and TIFF, plus a prefilled message for a print partner near your campus.",
  ],
] as const;

export function PrintBolt() {
  const rootRef = useRef<HTMLElement>(null);
  const clothRef = useRef<HTMLDivElement>(null);
  const checksRef = useRef<HTMLUListElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(MOTION_QUERIES.motionOk, () => {
        const section = rootRef.current;
        const cloth = clothRef.current;
        const checks = checksRef.current;
        if (!section || !cloth || !checks) return;

        gsap
          .timeline({
            scrollTrigger: { trigger: section, start: "top 70%", end: "center 45%", scrub: 0.6 },
          })
          .fromTo(
            cloth,
            { clipPath: "inset(0 100% 0 0)" },
            { clipPath: "inset(0 0% 0 0)", duration: 2, ease: "none" },
          )
          .to(
            checks.children,
            { "--p": 1, duration: 0.3, stagger: 0.45, ease: "power1.out" },
            0.2,
          );

        // The fromTo has drawn the rolled-up start state, so the cloth can show.
        gsap.set(cloth, { visibility: "visible" });
      });

      return () => mm.revert();
    },
    { scope: rootRef },
  );

  return (
    <section
      ref={rootRef}
      id="print"
      aria-labelledby="h-pr"
      className="relative py-[clamp(80px,12vh,140px)]"
    >
      <div className="mx-auto grid w-[min(1280px,100%)] grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-center gap-[clamp(28px,5vw,72px)] px-[clamp(20px,4vw,56px)] [@media(max-width:900px)]:grid-cols-1">
        <div>
          <span className="mb-4 block font-mono text-13 leading-[normal] font-medium text-indigo">
            Print Studio
          </span>
          <h2
            id="h-pr"
            className="m-0 font-serif text-[clamp(40px,5.6vw,78px)] leading-[.98] font-normal tracking-[-.01em]"
          >
            Checked before the print shop sees it
          </h2>
          <p className="mt-[18px] max-w-[46ch] text-18 leading-[1.55] text-ink-2">
            Broken repeats are the most common reason fabric printers send files back. Notch
            catches it, and three other mistakes, before you pay for a metre.
          </p>
          <ul ref={checksRef} className="mt-7 flex flex-col">
            {CHECKS.map(([title, text]) => (
              <li
                key={title}
                className="flex items-start gap-3.5 border-t border-line py-[13px] [--p:0] motion-reduce:[--p:1] [@media(scripting:none)]:[--p:1]"
              >
                <i
                  aria-hidden="true"
                  className="mt-1.5 size-3 shrink-0 rounded-full transition-[background] duration-300 ease-[ease]"
                  style={{
                    background:
                      "color-mix(in srgb, var(--success) calc(var(--p) * 100%), var(--line))",
                  }}
                />
                <div>
                  <b className="block font-semibold">{title}</b>
                  <span className="text-[14.5px] text-ink-2">{text}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div aria-hidden="true" className="relative h-[260px]">
          <div
            className="absolute top-0 right-0 left-8 h-2.5 border-b border-ink"
            style={{
              background:
                "repeating-linear-gradient(90deg,var(--ink) 0 1px,transparent 1px 18px) bottom/100% 5px no-repeat",
            }}
          >
            <span className="absolute top-[-18px] right-0 font-mono text-11 leading-[normal] font-normal text-ink-2">
              112 cm
            </span>
          </div>
          <div
            ref={clothRef}
            data-draw-in=""
            className="absolute top-2.5 right-0 left-8 h-[240px] [clip-path:inset(0_0%_0_0)]"
            style={{
              backgroundColor: "#E6DCC8",
              backgroundImage:
                "radial-gradient(circle at 50% 50%,#8E3328 0 6px,transparent 6.5px),radial-gradient(circle at 0 0,#6F7479 0 3px,transparent 3.5px)",
              backgroundSize: "36px 36px",
            }}
          />
          <div
            className="absolute top-2.5 left-0 h-[240px] w-16 rounded-[32px]"
            style={{
              background: "#8E3328",
              boxShadow: "inset -12px 0 18px rgba(0,0,0,.35),inset 8px 0 10px rgba(255,255,255,.12)",
            }}
          />
        </div>
      </div>
    </section>
  );
}
