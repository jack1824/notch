"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartLine, Ellipsis, House, Scissors, SwatchBook, type LucideIcon } from "lucide-react";
import { cx } from "@/lib/cx";
import type { StudioUserView } from "@/lib/data/studio";
import { activeNavKey, MOBILE_TABS, mobileNavKeys, STUDIO_NAV, type StudioNavKey } from "@/lib/studio-nav";
import { MoreSheet } from "./MoreSheet";

// The phone tab bar (docs/SCREENS.md §3, Mobile): below lg the sidebar becomes Today,
// Swatchbook, Workbench, Front Row and More. The active tab is ink at 600 with a 2px bar in
// the Studio accent along its top edge. "More" opens a sheet with everything else (the other
// Studio items and the student's tools); it looks active while one of those pages is open.
// A page neither lists (a tool reached from a stage) marks the tab it belongs under, such as
// Workbench for a project's tools. Fixed to the bottom edge, clear of the home indicator (safe
// area); the layout pads <main> so it never covers content.

const ICONS: Partial<Record<StudioNavKey, LucideIcon>> = {
  today: House,
  swatchbook: SwatchBook,
  workbench: Scissors,
  frontrow: ChartLine,
};

const TABS = MOBILE_TABS.map((key) => STUDIO_NAV.find((item) => item.key === key)).filter(
  (item) => item !== undefined,
);

const TAB = "relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-12 transition-colors";

export interface BottomTabBarProps {
  user: StudioUserView;
  className?: string;
}

export function BottomTabBar({ user, className }: BottomTabBarProps) {
  const active = activeNavKey(usePathname(), mobileNavKeys(user.discipline));
  const moreActive = active !== null && !MOBILE_TABS.includes(active);

  return (
    <nav
      aria-label="Studio sections"
      className={cx(
        "fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper-2 pb-[env(safe-area-inset-bottom)] lg:hidden",
        className,
      )}
    >
      <ul className="grid grid-cols-5">
        {TABS.map((item) => {
          const Icon = ICONS[item.key] ?? House;
          const current = active === item.key;
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cx(TAB, current ? "font-semibold text-ink" : "text-ink-2 hover:text-ink")}
              >
                {current ? <ActiveBar /> : null}
                <Icon size={20} strokeWidth={1.75} aria-hidden />
                <span className="leading-none">{item.label}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <MoreSheet
            user={user}
            trigger={
              <button
                type="button"
                className={cx(
                  TAB,
                  "w-full cursor-pointer",
                  moreActive ? "font-semibold text-ink" : "text-ink-2 hover:text-ink",
                )}
              >
                {moreActive ? <ActiveBar /> : null}
                <Ellipsis size={20} strokeWidth={1.75} aria-hidden />
                <span className="leading-none">More</span>
              </button>
            }
          />
        </li>
      </ul>
    </nav>
  );
}

/** The 2px accent bar over the active tab, on top of the bar's border line. */
function ActiveBar() {
  return <span aria-hidden="true" className="absolute inset-x-3 -top-px h-0.5 bg-accent" />;
}
