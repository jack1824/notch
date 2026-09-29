import "client-only";

import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { gsap } from "./index";

// Draws strokes in: annotation leader lines and ruler ticks.
gsap.registerPlugin(DrawSVGPlugin);

export { DrawSVGPlugin };
