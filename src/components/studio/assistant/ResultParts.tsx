"use client";

import { useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import { gsap, MOTION_QUERIES, useGSAP } from "@/lib/gsap";

// The pieces every Assistant result is built from (Assistant.dc.html:95-113; docs/DESIGN_SYSTEM.md,
// "AI output"): sections under a 1px rule with a 14px 600 heading, lines with a 2px rule on the
// left, the "Logged in this project's AI log" note, the working and problem states, and the
// confirm footer ("Nothing is added until you confirm"). AI output stays in the calm Studio
// type: no serif insight style, no tape yellow, no status colors.

export function ResultSection({ title, children, className }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section data-result-part className={cx("flex flex-col gap-1.5 border-t border-line py-3", className)}>
      <h3 className="text-14 font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** One line of a result: 14px with a 2px rule on its left (Assistant.dc.html:24 .li). */
export function ResultLine({ children, mono = false, className }: { children: ReactNode; mono?: boolean; className?: string }) {
  return (
    <p
      className={cx(
        "border-l-2 border-line pl-3 leading-[1.45] break-words",
        mono ? "font-mono text-12 whitespace-pre-wrap" : "text-14",
        className,
      )}
    >
      {children}
    </p>
  );
}

/** "Logged in this project's AI log", 12px chalk, under every result. */
export function LoggedNote({ cached }: { cached: boolean }) {
  return (
    <p className="pt-1 text-12 text-chalk">
      {cached
        ? "Logged in this project's AI log. Same request as before, so it did not count again."
        : "Logged in this project's AI log."}
    </p>
  );
}

/** "Working on it": a plain line and the shape of the card to come. The Tape is only for real progress. */
export function WorkingState({ label = "Working on it" }: { label?: string }) {
  return (
    <div role="status" className="flex flex-col gap-3 border-t border-line py-3">
      <p className="text-14 text-ink-2">{label}</p>
      <div aria-hidden="true" className="flex flex-col gap-2">
        {[64, 92, 78].map((width) => (
          <span key={width} className="h-3 bg-paper-2" style={{ width: `${width}%` }} />
        ))}
      </div>
    </div>
  );
}

/** Why there is no result: a sentence, and "Try again" when trying again can help. */
export function ProblemState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 border-t border-line py-3">
      <p className="text-14 text-ink">{message}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

/** The student's decision on a result: the accept action, "Dismiss", and the promise under them. */
export function ConfirmFooter({
  accept,
  onDismiss,
  note = "Nothing is added until you confirm",
  extra,
}: {
  accept: ReactNode;
  onDismiss: () => void;
  note?: string;
  extra?: ReactNode;
}) {
  return (
    // Pinned to the bottom of the drawer while the result scrolls (Assistant.dc.html:114-115).
    <div className="sticky bottom-0 flex flex-col gap-1.5 bg-card pt-3 pb-0.5">
      {accept}
      <div className="flex items-center justify-center gap-4">
        {extra}
        <button
          type="button"
          onClick={onDismiss}
          className="touch-target h-9 cursor-pointer text-13 font-semibold text-ink-2 transition-colors hover:text-ink"
        >
          Dismiss
        </button>
      </div>
      <p className="text-center text-13 text-ink-2">{note}</p>
    </div>
  );
}

/**
 * The result's one orchestrated moment: its sections rise in, one after another (500ms, the
 * Notch ease). Under reduced motion they simply show. Results only ever appear after the
 * student asks, so the start state is set in useGSAP's layout effect, before the first paint
 * of the result: no data-draw-in, which would hide sections that appear later (editing).
 * Keyed by the result, so the same result does not replay.
 */
export function RevealResult({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  const scope = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const parts = gsap.utils.toArray<HTMLElement>("[data-result-part]", scope.current);
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES.motionOk, () => {
        gsap.fromTo(parts, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, stagger: 0.06 });
      });
      mm.add(MOTION_QUERIES.reduceMotion, () => {
        gsap.set(parts, { autoAlpha: 1, y: 0 });
      });
      return () => mm.revert();
    },
    { scope, dependencies: [id], revertOnUpdate: true },
  );
  return (
    <div ref={scope} className={className}>
      {children}
    </div>
  );
}
