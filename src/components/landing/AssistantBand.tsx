"use client";

import { useRef, type CSSProperties, type ReactNode } from "react";
import { gsap, useGSAP, MOTION_QUERIES } from "@/lib/gsap";
import "@/lib/gsap/scroll-trigger";

// The Assistant band (docs/LANDING.md, motion 7; landing.html:200-225, 487-526, script
// 730-734): a dark band with a printed brief, set slightly askew, whose key phrases get
// highlighted as it scrolls past while margin notes slide in under it, then provocation
// cards and the AI log rising once. data-surface="dark" turns ink and ink-2 into the file's
// band text and band-2. The file's band line is #34363F, and #2A2C34 in dark mode, so the
// section carries it as --band-line: line on the dark surface, line-soft in dark mode
// (the footer toggle or the device setting, as tokens.css scopes the landing page).
//
// States without motion: the highlights start off, as in the file, and CSS draws them
// under reduced motion and without scripts (the file's reduce branch, :708). The margin
// notes and cards carry data-draw-in, so the global rule hides them before first paint only
// when scripts run and motion is allowed; their from() tweens hold them at opacity 0 and then
// make them visible, so screen readers find them before they animate in (the file animates
// opacity only). Otherwise they simply show.

/** The highlighter: tape at 55% across the lower part of the line (landing.html:209). */
const MARK_STYLE: CSSProperties = {
  color: "inherit",
  backgroundColor: "transparent",
  backgroundImage: "linear-gradient(rgba(232,181,35,.55),rgba(232,181,35,.55))",
  backgroundRepeat: "no-repeat",
  backgroundPosition: "0 72%",
};

function Mark({ children }: { children: ReactNode }) {
  return (
    <mark
      className="bg-size-[0%_42%] px-px motion-reduce:bg-size-[100%_42%] [@media(scripting:none)]:bg-size-[100%_42%]"
      style={MARK_STYLE}
    >
      {children}
    </mark>
  );
}

const NOTES = [
  ["Constraint", "One craft cluster, documented with the artisans"],
  ["Deliverable", "6 developments. Ask faculty: do weaves count?"],
  ["Timeline", "11 weeks, planned back from your jury date"],
] as const;

const PROVOCATIONS = [
  [
    "Provocation, from your laterite photos",
    "What if the print faded the way the wall does after rain?",
  ],
  ["Range Critic", "Five of six looks end at the ankle. Is that rhythm intentional?"],
  ["Mock Jury, question 4", "How did working with the artisans change your designs?"],
] as const;

const AI_LOG = [
  ["Brief Decoder", "3 deliverables, 6 milestones"],
  ["Research Partner", "4 themes from 42 references, with sources"],
  ["Mock Jury", "10 practice questions"],
] as const;

export function AssistantBand() {
  const rootRef = useRef<HTMLElement>(null);
  const briefRef = useRef<HTMLDivElement>(null);
  const provRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(MOTION_QUERIES.motionOk, () => {
        const brief = briefRef.current;
        const prov = provRef.current;
        if (!brief || !prov) return;

        // The brief gets read (:731-733): the marks grow one after another while the notes
        // slide in, scrubbed as the brief crosses the viewport.
        gsap
          .timeline({
            scrollTrigger: { trigger: brief, start: "top 72%", end: "bottom 45%", scrub: 0.6 },
          })
          .to("mark", { backgroundSize: "100% 42%", duration: 1, stagger: 0.6, ease: "none" })
          .from(
            "[data-note]",
            { x: -12, opacity: 0, duration: 0.8, stagger: 0.5, ease: "power1.out" },
            0.8,
          );
        gsap.set("[data-note]", { visibility: "visible" });

        // The cards and the log rise once (:734).
        const rising = gsap.utils.toArray<HTMLElement>("[data-rise]", prov);
        gsap.from(rising, {
          y: 24,
          opacity: 0,
          duration: 0.8,
          stagger: 0.15,
          ease: "power3.out",
          scrollTrigger: { trigger: prov, start: "top 75%", once: true },
        });
        gsap.set(rising, { visibility: "visible" });
      });

      return () => mm.revert();
    },
    { scope: rootRef },
  );

  return (
    <section
      ref={rootRef}
      id="assistant"
      aria-labelledby="h-ai"
      data-surface="dark"
      className="relative bg-band py-[clamp(80px,12vh,140px)] text-ink [--band-line:var(--line)] dark:[--band-line:var(--line-soft)] [@media(prefers-color-scheme:dark)]:[:root:not([data-theme=light])_&]:[--band-line:var(--line-soft)]"
    >
      <div className="mx-auto w-[min(1280px,100%)] px-[clamp(20px,4vw,56px)]">
        <span className="mb-4 block font-mono text-13 leading-[normal] font-medium text-tape">
          The Assistant
        </span>
        <h2
          id="h-ai"
          className="m-0 font-serif text-[clamp(40px,5.6vw,78px)] leading-[.98] font-normal tracking-[-.01em] text-ink"
        >
          It asks the questions.
          <br />
          You do the designing.
        </h2>
        <p className="mt-[18px] max-w-[46ch] text-18 leading-[1.55] text-ink-2">
          An AI studio assistant that reads your brief, your references and your sketches, then
          helps like a good tutor would. It never hands you a finished design.
        </p>

        <div className="mt-[60px] grid grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] items-start gap-[clamp(28px,5vw,72px)] [@media(max-width:900px)]:grid-cols-1">
          <div>
            <div
              ref={briefRef}
              className="relative [transform:rotate(-.8deg)] px-[30px] pt-[30px] pb-[26px] text-17 leading-[1.75] font-normal"
              style={{
                background: "#FBFAF6",
                color: "#2B2A26",
                fontFamily: 'Georgia, "Iowan Old Style", serif',
                boxShadow: "0 18px 40px rgba(0,0,0,.35)",
              }}
            >
              <p
                className="mb-3.5 font-sans text-15 leading-[normal] font-semibold"
                style={{ color: "#17181F" }}
              >
                Graduation project, Textile Design
              </p>
              {/* Each run of text is one string, so the text nodes match the file's. */}
              <p className="mb-3">
                {"Develop a textile collection inspired by a regional craft, "}
                <Mark>working directly with a craft cluster</Mark>
                {". Minimum "}
                <Mark>6 fabric developments</Mark>
                {", applied to a final range of garments or home products."}
              </p>
              <p className="mb-3">
                <Mark>Use natural or low-impact processes.</Mark>
                {" Document the craft process and artisan collaboration. Present a "}
                <Mark>portfolio, sample book and final display</Mark>
                {"."}
              </p>
            </div>
            <div className="mt-[26px] flex flex-col gap-2.5">
              {NOTES.map(([label, text]) => (
                <div
                  key={label}
                  data-note=""
                  data-draw-in=""
                  className="flex items-baseline gap-3 text-15 leading-[1.55] text-ink"
                >
                  <b className="min-w-[98px] font-mono text-[11.5px] leading-[normal] font-medium text-tape">
                    {label}
                  </b>
                  <span>{text}</span>
                </div>
              ))}
            </div>
          </div>

          <div ref={provRef} className="flex flex-col gap-3.5">
            {PROVOCATIONS.map(([label, quote]) => (
              <div
                key={label}
                data-rise=""
                data-draw-in=""
                className="flex flex-col gap-2 border border-(--band-line) px-5 py-[18px]"
              >
                <span className="font-mono text-[11.5px] leading-[normal] font-medium text-ink-2">
                  {label}
                </span>
                <q className="font-serif text-[26px] leading-[1.15] font-normal text-ink [quotes:none]">
                  {quote}
                </q>
              </div>
            ))}
            <div
              data-rise=""
              data-draw-in=""
              className="mt-[18px] flex flex-col gap-2 border-t border-(--band-line) pt-4"
            >
              <span className="flex items-center gap-2 text-15 leading-[1.55] font-semibold">
                <svg width="12" height="12" viewBox="0 0 18 18" aria-hidden="true">
                  <path d="M1 2 L17 2 L9 16 Z" className="fill-tape" />
                </svg>
                How AI was used on this project
              </span>
              <ul className="m-0 flex flex-col gap-1.5 p-0">
                {AI_LOG.map(([capability, result]) => (
                  <li key={capability} className="flex gap-3.5 text-14 leading-[1.55] text-ink-2">
                    <span className="min-w-[130px] font-mono text-12 leading-[normal] font-normal text-tape">
                      {capability}
                    </span>
                    <span>{result}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-3 gap-5 border-t border-(--band-line) pt-[26px] [@media(max-width:900px)]:grid-cols-1">
          <div className="text-15 leading-[1.55] text-ink-2">
            <b className="mb-1 block font-semibold text-ink">No generated garments</b>It won&apos;t
            design for you. Juries want your hand, and so do we.
          </div>
          <div className="text-15 leading-[1.55] text-ink-2">
            <b className="mb-1 block font-semibold text-ink">Sources, or it says so</b>Craft and
            history answers come with sources. No guessing about motifs.
          </div>
          <div className="text-15 leading-[1.55] text-ink-2">
            <b className="mb-1 block font-semibold text-ink">A log you can show</b>Every assist is
            recorded, so faculty see exactly what was yours.
          </div>
        </div>
      </div>
    </section>
  );
}
