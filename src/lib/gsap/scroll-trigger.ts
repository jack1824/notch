import "client-only";

import { ScrollTrigger } from "gsap/ScrollTrigger";
import { gsap } from "./index";

// Scroll-linked animation: portfolio image reveals and chapter tracking.
gsap.registerPlugin(ScrollTrigger);

export { ScrollTrigger };
