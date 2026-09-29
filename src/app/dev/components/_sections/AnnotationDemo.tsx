"use client";

import { RotateCcw } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/Button";
import { GARMENT_PATHS } from "@/components/ui/GarmentPlaceholder";
import { SpecLabel, type SpecLabelLeader } from "@/components/ui/SpecLabel";
import { DURATION, MOTION_QUERIES, gsap, useGSAP } from "@/lib/gsap";
import "@/lib/gsap/draw-svg";

// The GSAP check for M1: the homepage hero's annotated garment in miniature (Main.dc.html:
// 55-75). The dress outline draws in with DrawSVG, then each leader line grows outward from
// the garment and its label fades in. Plays on mount and on "Replay drawing".
//
// The drawing and the three labels are marked data-draw-in, so the global rule in
// globals.css hides them before first paint when scripts run and motion is allowed.
// Otherwise the finished drawing would show during hydration and then vanish when GSAP
// sets its start states. The timeline is built first (its from() tweens set those start
// states at once), then the marked parts are made visible. With reduced motion the rule
// does not apply and the finished drawing shows at once; there is nothing to replay, so
// the button is hidden too. Without JavaScript everything is visible.
//
// The canvas scales with its width (a size container), so the notes are placed by their
// dot, in percent of the canvas, and leader lengths use cqw to keep every label inside the
// canvas from 350px (a 390px phone) to 480px. Labels are short to fit the phone width.

// The dress flat from Main.dc.html:57-59 (viewBox 0 0 100 140): the outline and its waist
// seam. Drawn here rather than with GarmentFlat, which strokes both paths alike, because
// the hero's seam is thinner than the outline and dashed 1.5 1.2 (Main.dc.html:59).
const DRESS = GARMENT_PATHS.dress;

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
            .from("[data-garment-detail]", { autoAlpha: 0 }, "-=0.25")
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

          // Every part now holds its start state, so the draw-in parts can show.
          gsap.set("[data-draw-in]", { visibility: "visible" });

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
          data-draw-in=""
          viewBox="0 0 100 140"
          fill="none"
          stroke="currentColor"
          aria-hidden="true"
          className="absolute top-[17.8%] left-[27%] h-auto w-[46%] text-ink"
        >
          <path data-garment-outline="" d={DRESS.outline} strokeWidth={0.8} />
          <path
            data-garment-detail=""
            d={DRESS.detail}
            strokeWidth={0.5}
            strokeDasharray="1.5 1.2"
          />
        </svg>

        {NOTES.map(({ text, x, y, leader }) => (
          <SpecLabel
            key={text}
            data-draw-in=""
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

      <Button
        variant="outline"
        size="sm"
        icon={RotateCcw}
        onClick={replay}
        className="bg-card motion-reduce:hidden"
      >
        Replay drawing
      </Button>
    </div>
  );
}
