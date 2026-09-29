"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactElement } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import type { StudioUserView } from "@/lib/data/studio";
import { activeNavKey, MOBILE_TABS, STUDIO_NAV, TOOLS_NAV, type StudioNavItem } from "@/lib/studio-nav";
import { navItemClasses } from "./navStyles";
import { useNavHref } from "./useNavHref";

// The phone tab bar's "More" (docs/SCREENS.md §3, Mobile): the Studio items that have no tab
// (Someday, Calendar, Opportunities, Material library, Collaborators), the Tools group and
// the portfolio link, as 48px rows with the sidebar's active style. A bottom sheet; every
// row closes it as it navigates.

export interface MoreSheetProps {
  user: StudioUserView;
  /** The button that opens it (the tab bar's "More"). */
  trigger: ReactElement;
}

const REST = STUDIO_NAV.filter((item) => !MOBILE_TABS.includes(item.key));
const TOOLS_LABEL_ID = "studio-more-tools";

export function MoreSheet({ user, trigger }: MoreSheetProps) {
  const active = activeNavKey(usePathname());
  const hrefFor = useNavHref();

  return (
    <Sheet title="More" trigger={trigger}>
      <nav aria-label="More Studio sections" className="flex flex-col gap-1">
        <ul className="flex flex-col gap-1">
          {REST.map((item) => (
            <MoreRow key={item.key} item={item} href={hrefFor(item)} active={active === item.key} />
          ))}
        </ul>
        <span id={TOOLS_LABEL_ID} className="px-3 pt-4 pb-1.5 text-13 text-chalk">
          Tools
        </span>
        <ul aria-labelledby={TOOLS_LABEL_ID} className="flex flex-col gap-1">
          {TOOLS_NAV.map((item) => (
            <MoreRow key={item.key} item={item} href={hrefFor(item)} active={active === item.key} />
          ))}
        </ul>
      </nav>
      <div className="border-t border-line pt-3">
        <SheetClose asChild>
          <Link
            href={user.portfolioHref}
            className="flex min-h-12 items-center gap-3 rounded-nav px-3 text-15 text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink"
          >
            <Avatar name={user.fullName} color={user.avatarColor} size={32} decorative />
            View portfolio
          </Link>
        </SheetClose>
      </div>
    </Sheet>
  );
}

function MoreRow({ item, href, active }: { item: StudioNavItem; href: string; active: boolean }) {
  return (
    <li>
      <SheetClose asChild>
        <Link href={href} aria-current={active ? "page" : undefined} className={navItemClasses({ active, row: "sheet" })}>
          {item.label}
        </Link>
      </SheetClose>
    </li>
  );
}
