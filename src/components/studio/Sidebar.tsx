"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Logo } from "@/components/ui/Logo";
import { cx } from "@/lib/cx";
import type { StudioProjectRef, StudioUserView } from "@/lib/data/studio";
import { activeNavKey, STUDIO_NAV, TOOLS_NAV } from "@/lib/studio-nav";
import { navItemClasses } from "./navStyles";
import { SidebarProjects } from "./SidebarProjects";
import { useNavHref } from "./useNavHref";

// The Studio sidebar (docs/SCREENS.md §3, StudioNav.dc.html): 248px, paper-2, the logo with
// the notch mark in the Studio accent, the nine Studio items, the "Tools" group and a footer
// with the student's avatar, name and portfolio link. The active item is an ink pill with a
// 3px accent bar (StudioNav.dc.html:39-43). From lg up only; phones get MobileTopBar and
// BottomTabBar. Sticky and as tall as the viewport, so it stays put while the page scrolls.
//
// While a Swatchbook card is being dragged, the active projects appear under Workbench as
// drop targets (SidebarProjects).

export interface SidebarProps {
  user: StudioUserView;
  /** The active projects: drop targets while dragging, and the tech pack builder's fallback. */
  projects: StudioProjectRef[];
  className?: string;
}

const TOOLS_LABEL_ID = "studio-nav-tools";

export function Sidebar({ user, projects, className }: SidebarProps) {
  const active = activeNavKey(usePathname());
  const hrefFor = useNavHref();

  return (
    <nav
      aria-label="Studio"
      className={cx(
        "sticky top-0 flex h-dvh w-[248px] shrink-0 flex-col gap-1.5 overflow-y-auto overscroll-contain border-r border-line bg-paper-2 px-4 py-6 max-lg:hidden",
        className,
      )}
    >
      <Logo size="app" markColor="accent" className="px-2 pb-5" />

      <ul className="flex flex-col gap-1.5">
        {STUDIO_NAV.map((item) => (
          <SidebarItem key={item.key} label={item.label} href={hrefFor(item)} active={active === item.key}>
            {item.key === "workbench" ? <SidebarProjects projects={projects} /> : null}
          </SidebarItem>
        ))}
      </ul>

      {/* A list label, not a heading: the sidebar has no outline of its own. */}
      <span id={TOOLS_LABEL_ID} className="px-3 pt-5 pb-1.5 text-13 text-chalk">
        Tools
      </span>
      <ul aria-labelledby={TOOLS_LABEL_ID} className="flex flex-col gap-1.5">
        {TOOLS_NAV.map((item) => (
          <SidebarItem key={item.key} label={item.label} href={hrefFor(item)} active={active === item.key} />
        ))}
      </ul>

      <div className="mt-auto flex items-center gap-2.5 border-t border-line px-2 py-3">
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
