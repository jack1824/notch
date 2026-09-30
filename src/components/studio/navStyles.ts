import { cx } from "@/lib/cx";

// The nav item look (StudioNav.dc.html v2, its `mk` styles), shared by the sidebar (38px rows)
// and the phone "More" sheet (48px rows). Inactive: ink-2 text with a quiet hover. Active: an
// ink pill with on-ink text at 600 and a 3px inset bar in the Studio accent on its left edge,
// which follows the active project.

export function navItemClasses({ active, row }: { active: boolean; row: "sidebar" | "sheet" }): string {
  return cx(
    "flex items-center rounded-nav px-3 text-15 transition-colors",
    // Sidebar rows are 38px (34px on screens under 900px tall, see Sidebar) with a 44px tap
    // area on touch screens; the sheet's are 48px.
    row === "sidebar" ? "h-[38px] touch-target [@media(max-height:900px)]:h-[34px]" : "min-h-12",
    active
      ? "bg-ink font-semibold text-on-ink shadow-[inset_3px_0_0_var(--accent)]"
      : cx("text-ink-2 hover:text-ink", row === "sidebar" ? "hover:bg-paper" : "hover:bg-paper-2"),
  );
}

/** A group label over a list of nav items: 13px chalk (StudioNav.dc.html v2, "Textile tools"). */
export const NAV_GROUP_LABEL = "px-3 text-13 text-chalk";
