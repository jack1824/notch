"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Settings } from "lucide-react";
import type { ReactElement } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import { cx } from "@/lib/cx";
import type { StudioUserView } from "@/lib/data/studio";
import { activeNavKey, mobileNavKeys, MORE_STUDIO_NAV, navLabel, sidebarToolGroups } from "@/lib/studio-nav";
import { NAV_GROUP_LABEL, navItemClasses } from "./navStyles";
import { useNavHref } from "./useNavHref";

// The phone tab bar's "More" (docs/SCREENS.md §3, Mobile): the Studio items that have no tab
// (Someday, Calendar, Opportunities, and Material library and Collaborators, which left the
// sidebar in v2), then the tools for the student's discipline in the sidebar's groups
// ("Textile tools" or "Fashion design tools", then "Shared tools"), and at the foot the
// portfolio link and Settings (round 3, N1), as 48px rows with the sidebar's active style. The discipline and year sit under the title,
// as under the sidebar's logo. A bottom sheet; every row closes it as it navigates.

export interface MoreSheetProps {
  user: StudioUserView;
  /** The button that opens it (the tab bar's "More"). */
  trigger: ReactElement;
}

export function MoreSheet({ user, trigger }: MoreSheetProps) {
  const pathname = usePathname();
  const hrefFor = useNavHref();
  const groups = sidebarToolGroups(user.discipline);
  // Marked as in the tab bar: the most specific of the tabs and the sheet's rows.
  const active = activeNavKey(pathname, mobileNavKeys(user.discipline));

  return (
    <Sheet title="More" description={user.disciplineLine} trigger={trigger}>
      <nav aria-label="More Studio sections" className="flex flex-col gap-1">
        <ul className="flex flex-col gap-1">
          {MORE_STUDIO_NAV.filter((item) => item.key !== "settings").map((item) => (
            <MoreRow key={item.key} label={item.label} href={item.href} active={active === item.key} />
          ))}
        </ul>
        {groups.map((group) => {
          const labelId = `studio-more-${group.key}`;
          return (
            <div key={group.key} className="flex flex-col gap-1">
              <span id={labelId} className={cx(NAV_GROUP_LABEL, "pt-4 pb-1.5")}>
                {group.label}
              </span>
              <ul aria-labelledby={labelId} className="flex flex-col gap-1">
                {group.tools.map((id) => (
                  <MoreRow key={id} label={navLabel(id)} href={hrefFor(id)} active={active === id} />
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="flex flex-col gap-1 border-t border-line pt-3">
        <SheetClose asChild>
          <Link
            href={user.portfolioHref}
            className="flex min-h-12 items-center gap-3 rounded-nav px-3 text-15 text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink"
          >
            <Avatar name={user.fullName} color={user.avatarColor} size={32} decorative />
            View portfolio
          </Link>
        </SheetClose>
        <SheetClose asChild>
          <Link
            href="/studio/settings"
            aria-current={active === "settings" ? "page" : undefined}
            className={cx(navItemClasses({ active: active === "settings", row: "sheet" }), "gap-3")}
          >
            <span aria-hidden="true" className="inline-flex size-8 items-center justify-center">
              <Settings size={18} strokeWidth={1.75} />
            </span>
            Settings
          </Link>
        </SheetClose>
      </div>
    </Sheet>
  );
}

function MoreRow({ label, href, active }: { label: string; href: string; active: boolean }) {
  return (
    <li>
      <SheetClose asChild>
        <Link href={href} aria-current={active ? "page" : undefined} className={navItemClasses({ active, row: "sheet" })}>
          {label}
        </Link>
      </SheetClose>
    </li>
  );
}
