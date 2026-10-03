"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Settings } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Logo } from "@/components/ui/Logo";
import { cx } from "@/lib/cx";
import type { StudioProjectRef, StudioUserView } from "@/lib/data/studio";
import {
  activeNavKey,
  navLabel,
  SIDEBAR_STUDIO_NAV,
  sidebarToolGroups,
  type StudioNavKey,
} from "@/lib/studio-nav";
import { NAV_GROUP_LABEL, navItemClasses } from "./navStyles";
import { SignInNotice } from "./nav/SignInNotice";
import { SidebarProjects } from "./SidebarProjects";
import { useNavHref } from "./useNavHref";

// The Studio sidebar (docs/SCREENS.md §3, StudioNav.dc.html v2): 248px, paper-2, the logo with
// the notch mark in the Studio accent, the student's discipline and year under it, the seven
// Studio items, then the tools for the student's discipline: the branch group ("Textile
// tools" or "Fashion design tools") and "Shared tools" (src/lib/tools.ts). Tools that are not
// built open their coming-soon page; the per-project ones open the active project. A footer
// holds the student's avatar, name and portfolio link, and the Settings link at its right end
// (round 3, N1: an icon in a 36px circle, so the footer keeps the mockup's look). The active item is an ink pill with a
// 3px accent bar. From lg up only; phones get MobileTopBar and BottomTabBar. Sticky and as
// tall as the viewport, so it stays put while the page scrolls.
//
// While a Swatchbook card is being dragged, the active projects appear under Workbench as
// drop targets (SidebarProjects).
//
// The mockup is 1000px tall; a laptop browser often shows 790 to 800. Below 900px of height
// the rows tighten to 34px with 2px gaps and the padding around the lists shrinks, so every
// item and the footer fit in 790px. Shorter still, the lists scroll under a footer that
// sticks to the bottom edge, and scroll padding keeps a focused item clear of it.
//
// For a browser nobody has signed in on, SignInNotice sits under the discipline line: the Studio is the
// default student's, read only, until the browser signs in.

export interface SidebarProps {
  user: StudioUserView;
  /** The active projects: drop targets while dragging, and the per-project tools' fallback. */
  projects: StudioProjectRef[];
  /** Nobody is signed in on this browser: the Studio is read only (SignInNotice). */
  readOnly?: boolean;
  className?: string;
}

// The [@media(max-height:900px)] classes tighten it on short screens (see the note above).
// They are written out in full so Tailwind finds them.
const LIST = "flex flex-col gap-1 [@media(max-height:900px)]:gap-0.5";

export function Sidebar({ user, projects, readOnly = false, className }: SidebarProps) {
  const pathname = usePathname();
  const hrefFor = useNavHref();
  const groups = sidebarToolGroups(user.discipline);
  // The most specific item this sidebar shows: a Textile student on the Range Planner's page
  // (reached from a stage) sees Workbench marked, as it has no Range Planner item.
  const shown: StudioNavKey[] = [
    ...SIDEBAR_STUDIO_NAV.map((item) => item.key),
    ...groups.flatMap((group) => group.tools),
  ];
  const active = activeNavKey(pathname, shown);
  const onSettings = activeNavKey(pathname, ["settings"]) === "settings";

  return (
    <nav
      aria-label="Studio"
      className={cx(
        "sticky top-0 flex h-dvh w-[248px] shrink-0 flex-col gap-1 overflow-y-auto overscroll-contain scroll-pb-24 border-r border-line bg-paper-2 px-4 pt-6 max-lg:hidden",
        "[@media(max-height:900px)]:gap-0.5 [@media(max-height:900px)]:pt-3.5",
        className,
      )}
    >
      <Logo size="app" markColor="accent" className="px-2 pb-1.5" />
      <p className="mx-2 mb-3.5 text-12 text-ink-2 [@media(max-height:900px)]:mb-2">{user.disciplineLine}</p>
      {readOnly ? <SignInNotice user={user} placement="sidebar" /> : null}

      <ul className={LIST}>
        {SIDEBAR_STUDIO_NAV.map((item) => (
          <SidebarItem key={item.key} label={item.label} href={item.href} active={active === item.key}>
            {item.key === "workbench" ? <SidebarProjects projects={projects} /> : null}
          </SidebarItem>
        ))}
      </ul>

      {groups.map((group) => {
        const labelId = `studio-nav-${group.key}`;
        return (
          <Fragment key={group.key}>
            {/* A list label, not a heading: the sidebar has no outline of its own. */}
            <span
              id={labelId}
              className={cx(
                NAV_GROUP_LABEL,
                "pt-3.5 pb-1 [@media(max-height:900px)]:pt-2 [@media(max-height:900px)]:pb-0.5",
              )}
            >
              {group.label}
            </span>
            <ul aria-labelledby={labelId} className={LIST}>
              {group.tools.map((id) => (
                <SidebarItem key={id} label={navLabel(id)} href={hrefFor(id)} active={active === id} />
              ))}
            </ul>
          </Fragment>
        );
      })}

      {/* The footer carries the sidebar's bottom padding (12px of its own plus the 24px, or
          8px on short screens, edge), so when it sticks nothing shows through below it. */}
      <div className="sticky bottom-0 mt-auto flex items-center gap-2.5 border-t border-line bg-paper-2 px-2 pt-3 pb-9 [@media(max-height:900px)]:pb-5">
        <Avatar name={user.fullName} color={user.avatarColor} size={36} decorative />
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-14 font-semibold">{user.fullName}</span>
          <Link
            href={user.portfolioHref}
            className="self-start text-13 text-ink-2 transition-colors hover:text-ink touch-target"
          >
            View portfolio
          </Link>
        </div>
        <Link
          href="/studio/settings"
          aria-label="Settings"
          aria-current={onSettings ? "page" : undefined}
          className={cx(
            "ml-auto inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-colors touch-target",
            onSettings ? "bg-ink text-on-ink" : "text-ink-2 hover:bg-paper hover:text-ink",
          )}
        >
          <Settings size={18} strokeWidth={1.75} aria-hidden />
        </Link>
      </div>
    </nav>
  );
}

interface SidebarItemProps {
  label: string;
  href: string;
  active: boolean;
  /** Shown under the link (the drop targets under Workbench). */
  children?: ReactNode;
}

function SidebarItem({ label, href, active, children }: SidebarItemProps) {
  return (
    <li className="flex flex-col">
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={navItemClasses({ active, row: "sidebar" })}
      >
        {label}
      </Link>
      {children}
    </li>
  );
}
