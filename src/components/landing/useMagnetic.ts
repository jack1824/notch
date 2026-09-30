"use client";

import type { RefObject } from "react";
import { gsap, useGSAP } from "@/lib/gsap";

// Magnetic buttons on the landing page (docs/LANDING.md, motion 9; landing.html:758-768): the
// button leans toward the pointer, 30% of the offset across and 40% down, with quickTo over
// 0.45s on power3, and settles back when the pointer leaves. Fine pointers only, and not with
// reduced motion, so touch and keyboard users never see it.

export function useMagnetic(ref: RefObject<HTMLElement | null>, enabled = true) {
  useGSAP(
    () => {
      const el = ref.current;
      if (!el || !enabled) return;
      const mm = gsap.matchMedia();
      mm.add("(pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
        const xTo = gsap.quickTo(el, "x", { duration: 0.45, ease: "power3" });
        const yTo = gsap.quickTo(el, "y", { duration: 0.45, ease: "power3" });
        const move = (event: PointerEvent) => {
          const rect = el.getBoundingClientRect();
          xTo((event.clientX - rect.left - rect.width / 2) * 0.3);
          yTo((event.clientY - rect.top - rect.height / 2) * 0.4);
        };
        const leave = () => {
          xTo(0);
          yTo(0);
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerleave", leave);
        return () => {
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerleave", leave);
          gsap.set(el, { x: 0, y: 0 });
        };
      });
      return () => mm.revert();
    },
    { scope: ref, dependencies: [enabled] },
  );
}
