// The owner mark (docs/DATA_MODEL.md, "How events are recorded"): the Studio leaves the
// signed-in student's username in this browser's localStorage, and the public pages' visit
// recorder (src/components/portfolio/VisitBeacon.tsx) sends nothing on that student's own
// portfolio. Per site address, so each dev server keeps its own. The event route also skips
// the owner's persona cookie; without a cookie it cannot tell, so this mark does that part.

export const OWNER_MARK = "notch-owner";
