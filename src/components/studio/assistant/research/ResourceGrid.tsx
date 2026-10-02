"use client";

import { useRef } from "react";
import { gsap, MOTION_QUERIES, useGSAP } from "@/lib/gsap";
import type { Resource, ResourceDraft } from "@/lib/research/types";
import { cx } from "@/lib/cx";
import { ResourceCard } from "./ResourceCard";
import type { SaveState } from "./useResourceSaves";

// The research cards as a masonry of columns (two in the drawer, three or four in the wide view,
// two on phones), with skeletons in the shape of cards while the sources answer. The panel's one
// orchestrated moment: each card that arrives rises in (8px, 500ms, the Notch ease, a short
// stagger), once; under reduced motion cards simply appear. Only transform and opacity move.

export interface ResourceGridProps {
  resources: readonly (Resource | ResourceDraft)[];
  /** Skeleton cards to show while sources are still answering. */
  pending?: number;
  states?: Partial<Record<string, SaveState>>;
  onSave?: (resource: Resource) => void;
  onOpenDetail?: (resource: Resource) => void;
  size?: "drawer" | "wide";
  className?: string;
}

function Skeleton({ tall }: { tall: boolean }) {
  return (
    <div aria-hidden="true" className="mb-2.5 flex break-inside-avoid flex-col gap-1.5">
      <span className={cx("w-full bg-paper-2", tall ? "h-40" : "h-28")} />
      <span className="h-2.5 w-1/3 bg-paper-2" />
      <span className="h-3 w-5/6 bg-paper-2" />
      <span className="h-3 w-2/3 bg-paper-2" />
    </div>
  );
}

export function ResourceGrid({ resources, pending = 0, states = {}, onSave, onOpenDetail, size = "drawer", className }: ResourceGridProps) {
  const scope = useRef<HTMLDivElement>(null);
  const keys = resources.map((resource) => resource.ref).join("|");

  useGSAP(
    () => {
      const fresh = gsap.utils.toArray<HTMLElement>("[data-card]:not([data-shown])", scope.current);
      if (fresh.length === 0) return;
      for (const card of fresh) card.setAttribute("data-shown", "");
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES.motionOk, () => {
        gsap.fromTo(fresh, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, stagger: 0.04, clearProps: "transform,opacity,visibility" });
      });
      mm.add(MOTION_QUERIES.reduceMotion, () => {
        gsap.set(fresh, { autoAlpha: 1, y: 0, clearProps: "transform,opacity,visibility" });
      });
    },
    { scope, dependencies: [keys] },
  );

  return (
    <div ref={scope} className={cx(size === "wide" ? "columns-2 gap-3 md:columns-3 lg:columns-4" : "columns-2 gap-2.5", className)}>
      {resources.map((resource) => {
        const id = "id" in resource ? (resource as Resource).id : null;
        return (
          <div key={resource.ref} className={cx("break-inside-avoid", size === "wide" ? "mb-4" : "mb-3")}>
            <ResourceCard resource={resource} saveState={id ? states[id] : undefined} onSave={onSave} onOpenDetail={onOpenDetail} size={size} />
          </div>
        );
      })}
      {Array.from({ length: pending }, (_, i) => (
        <Skeleton key={`skeleton-${i}`} tall={i % 2 === 0} />
      ))}
    </div>
  );
}
