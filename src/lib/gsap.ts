import "client-only";

import { gsap } from "gsap";
import { useGSAP } from "@gsap/react";
import { CustomEase } from "gsap/CustomEase";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { Flip } from "gsap/Flip";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

// The single place GSAP is configured. Client components import gsap and its plugins from
// here, never from "gsap" directly, so every animation shares the Notch ease and timings
// (docs/DESIGN_SYSTEM.md, Motion). GSAP is for the one orchestrated moment per page; quick
// interaction feedback stays in CSS with var(--ease-notch).

gsap.registerPlugin(useGSAP, CustomEase, DrawSVGPlugin, Flip, ScrollTrigger, SplitText);

/** cubic-bezier(.2,.7,.2,1). Mirrors --ease-notch in src/styles/tokens.css. Nothing bouncy. */
export const NOTCH_EASE = CustomEase.create("notch", ".2,.7,.2,1");

/** Seconds. Mirrors the --duration-* tokens. Orchestrated moments use base to slow. */
export const DURATION = {
  quick: 0.18,
  base: 0.5,
  slow: 0.7,
} as const;

gsap.defaults({ ease: NOTCH_EASE, duration: DURATION.base });

/**
 * Conditions for gsap.matchMedia(). Every animation needs a reduceMotion branch that shows
 * the final state instantly.
 */
export const MOTION_QUERIES = {
  motionOk: "(prefers-reduced-motion: no-preference)",
  reduceMotion: "(prefers-reduced-motion: reduce)",
} as const;

export { gsap, useGSAP, CustomEase, DrawSVGPlugin, Flip, ScrollTrigger, SplitText };
