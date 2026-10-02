"use client";

import Lenis from "lenis";
import "lenis/dist/lenis.css";
import type { RefObject } from "react";
import { gsap, useGSAP, MOTION_QUERIES } from "@/lib/gsap";
import { ScrollTrigger } from "@/lib/gsap/scroll-trigger";

// Smooth scrolling for the landing page (docs/LANDING.md; landing.html:608-617, :770). Lenis
// runs only while motion is allowed, on GSAP's clock (time * 1000, lag smoothing off) and
// feeding ScrollTrigger on every scroll. Hash links inside `scope` scroll through Lenis and
// stop with the section's top 76px down the viewport, just under the sticky nav and its tape.
// Everything is undone when the page unmounts or the visitor switches to reduced motion:
// Lenis destroyed, the ticker callback removed and GSAP's default lag smoothing back, so the
// Studio scrolls natively. ScrollTrigger positions are refreshed once the fonts are ready and
// again on window load, after every section has created its triggers (this hook runs in the
// page root, after its children).

/** The sticky nav: 68px row plus the 7px tape, as the file rounds it. */
const NAV_OFFSET = -76;

export function useLenis(scope: RefObject<HTMLElement | null>) {
  useGSAP(
    () => {
      const root = scope.current;
      if (!root) return;

      let active = true;
      const refresh = () => {
        if (active) ScrollTrigger.refresh();
      };
      document.fonts.ready.then(refresh).catch(() => {});
      window.addEventListener("load", refresh);

      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES.motionOk, () => {
        const lenis = new Lenis({ lerp: 0.1 });
        lenis.on("scroll", () => ScrollTrigger.update());
        const tick = (time: number) => lenis.raf(time * 1000);
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);

        const onClick = (event: MouseEvent) => {
          if (event.defaultPrevented || event.button !== 0) return;
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
          if (!link || !root.contains(link)) return;
          const hash = link.getAttribute("href") ?? "";
          if (hash.length < 2) return;
          const target = document.getElementById(decodeURIComponent(hash.slice(1)));
          if (!target) return;
          event.preventDefault();
          // A number, not the element: given an element, Lenis 1.3 also subtracts the page's
          // 80px scroll-padding (kept for native anchors under reduced motion), and would stop
          // 80px higher than the file's Lenis 1.1 does.
          lenis.scrollTo(target.getBoundingClientRect().top + lenis.animatedScroll + NAV_OFFSET);
          // preventDefault also stops the browser from moving keyboard focus and the address's
          // hash, so do both here: the next Tab continues from the section, not from the link
          // (WCAG 2.4.3). A section that cannot take focus gets tabindex -1; its ring is
          // suppressed in globals.css, since the focus was not the visitor's own.
          if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
          target.focus({ preventScroll: true });
          history.pushState(null, "", hash);
        };
        root.addEventListener("click", onClick);

        return () => {
          root.removeEventListener("click", onClick);
          gsap.ticker.remove(tick);
          gsap.ticker.lagSmoothing(500, 33);
          lenis.destroy();
        };
      });

      return () => {
        active = false;
        window.removeEventListener("load", refresh);
        mm.revert();
      };
    },
    { scope },
  );
}
