import "client-only";

import { Flip } from "gsap/Flip";
import { gsap } from "./index";

// Layout transitions: the Swatchbook grid to cutting table switch.
gsap.registerPlugin(Flip);

export { Flip };
