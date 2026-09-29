"use client";

import { RotateCcw } from "lucide-react";
import { useRef } from "react";
import { SpecLabel, type SpecLabelLeader } from "@/components/ui/SpecLabel";
import { DURATION, MOTION_QUERIES, gsap, useGSAP } from "@/lib/gsap";
import "@/lib/gsap/draw-svg";

// The GSAP check for M1: the homepage hero's annotated garment in miniature (Main.dc.html:
// 55-75). The dress outline draws in with DrawSVG, then each leader line grows outward from
// the garment and its label fades in. Plays on mount and on "Replay drawing". With reduced
// motion the finished drawing shows at once. The hidden start states are set inside the
// GSAP code only, so without JavaScript everything is visible.
//
// The canvas scales with its width (a size container), so the notes are placed by their
// dot, in percent of the canvas, and leader lengths use cqw to keep every label inside the
// canvas from 350px (a 390px phone) to 480px. Labels are short to fit the phone width.

// The dress flat from Main.dc.html:57-59, viewBox 0 0 100 140.
const DRESS =
  "M38 8 Q50 16 62 8 L74 14 L84 40 L74 44 L68 32 L70 58 L88 132 L12 132 L30 58 L32 32 L26 44 L16 40 L26 14 Z";
const WAIST_SEAM = "M30 58 Q50 64 70 58";

// The dress sits at left 27%, top 17.8%, 46% wide, so a point (u, v) of the flat is at
// x = 27 + 0.46u and y = 17.8 + 0.46v percent of the canvas.
const NOTES: ReadonlyArray<{ text: string; x: number; y: number; leader: SpecLabelLeader }> = [
  // Neckline center (50, 12).
  { text: "Rolled neckline", x: 50, y: 23.3, leader: { side: "end", length: "clamp(16px, 50cqw - 150px, 170px)" } },
  // Bodice (54, 50).
  { text: "Bagru print", x: 51.8, y: 40.8, leader: { side: "start", length: "clamp(24px, 20cqw - 36px, 110px)" } },
  // Skirt (46, 100).
  { text: "60s khadi", x: 48.2, y: 63.8, leader: { side: "end", length: "clamp(28px, 20cqw - 32px, 110px)" } },
];

const STAGGER = 0.14;

export function AnnotationDemo() {
  const root = useRef<HTMLDivElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);

  const { contextSafe } = useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(
        MOTION_QUERIES,
        (context) => {
          // Reduced motion: no start states are set, so the finished drawing shows at once.
          if (context.conditions?.reduceMotion) {
            timeline.current = null;
            return;
          }

          timeline.current = gsap
            .timeline()
            .from("[data-garment-outline]", { drawSVG: 0, duration: DURATION.slow })
            .from("[data-garment-seam]", { autoAlpha: 0 }, "-=0.25")
            .from("[data-leader-dot]", { autoAlpha: 0, scale: 0, stagger: STAGGER }, "<")
            .from(
              "[data-leader-line]",
              {
                scaleX: 0,
                // Grow from the garment side: the dot end of each line.
                transformOrigin: (_index: number, line: Element) =>
                  line.getAttribute("data-leader-line") === "start" ? "left center" : "right center",
                duration: DURATION.slow,
                stagger: STAGGER,
              },
              "<+=0.1",
            )
            .from("[data-spec-label]", { autoAlpha: 0, stagger: STAGGER }, "<+=0.35");

          return () => {
            timeline.current = null;
          };
        },
        root,
      );

      return () => mm.revert();
    },
    { scope: root },
  );

  // contextSafe is applied at click time, not during render, so the timeline ref is only
  // read in the event handler (react-hooks/refs).
  function replay() {
    contextSafe(() => {
      timeline.current?.restart();
    })();
  }

  return (
    <div ref={root} className="flex flex-col items-start gap-4">
      <div className="@container relative aspect-square w-full max-w-[480px] overflow-hidden border border-line bg-canvas pattern-dots">
        <svg
          viewBox="0 0 100 140"
          fill="none"
          stroke="currentColor"
          aria-hidden="true"
          className="absolute top-[17.8%] left-[27%] h-auto w-[46%] text-ink"
        >
          <path data-garment-outline="" d={DRESS} strokeWidth={0.8} />
          <path data-garment-seam="" d={WAIST_SEAM} strokeWidth={0.5} strokeDasharray="1.5 1.2" />
        </svg>

        {NOTES.map(({ text, x, y, leader }) => (
          <SpecLabel
            key={text}
            leader={leader}
            surface="canvas"
            className="absolute"
            // Pin the dot's center (7px wide) on the garment point.
            style={
              leader.side === "end"
                ? { right: `${100 - x}%`, top: `${y}%`, transform: "translate(3.5px, -50%)" }
                : { left: `${x}%`, top: `${y}%`, transform: "translate(-3.5px, -50%)" }
            }
          >
            {text}
          </SpecLabel>
        ))}
      </div>

      <button
        type="button"
        onClick={replay}
        className="touch-target inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-ink bg-card px-3.5 text-13 font-semibold whitespace-nowrap text-ink transition-colors hover:bg-paper-2"
      >
        <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />
        Replay drawing
      </button>
    </div>
  );
}
