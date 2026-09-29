import type { CameraMove } from "@/lib/types";

// Not a client module, so server components (the /dev/motion page) can read the moves and
// MotionPreviewDialog can offer them without loading the preview itself.

/** The camera moves in the order of the mockup's settings panel (MotionAd.dc.html:101-106). */
export const CAMERA_MOVES: readonly { value: CameraMove; label: string }[] = [
  { value: "orbit", label: "Orbit" },
  { value: "push_in", label: "Push in" },
  { value: "float", label: "Float" },
  { value: "drift", label: "Drift" },
];
