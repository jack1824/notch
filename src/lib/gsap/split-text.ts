import "client-only";

import { SplitText } from "gsap/SplitText";
import { gsap } from "./index";

// Splits headlines into lines for the homepage hero rise.
gsap.registerPlugin(SplitText);

export { SplitText };
