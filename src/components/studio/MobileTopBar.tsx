"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { cx } from "@/lib/cx";
import type { StudioUserView } from "@/lib/data/studio";
import { useCommandMenu } from "./StudioUI";

// The Studio's top bar below lg, where the sidebar gives way to the bottom tab bar
// (docs/SCREENS.md §3, Mobile): the logo with the notch mark in the Studio accent, a search
// button that opens the command menu, and the student's avatar linking to their portfolio.

export interface MobileTopBarProps {
  user: StudioUserView;
  className?: string;
}

export function MobileTopBar({ user, className }: MobileTopBarProps) {
  const command = useCommandMenu();

  return (
    <header
      className={cx(
        "sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-paper px-4 lg:hidden",
        className,
      )}
    >
      <Logo size="app" markColor="accent" />
      <div className="flex items-center gap-3">
        <Button
          variant="quiet"
          size="sm"
          icon={Search}
          aria-label="Search or jump to"
          aria-keyshortcuts="Control+K Meta+K"
          aria-haspopup="dialog"
          onClick={command.open}
        />
        <Link
          href={user.portfolioHref}
          aria-label="View portfolio"
          className="inline-flex rounded-full touch-target"
        >
          <Avatar name={user.fullName} color={user.avatarColor} size={32} decorative />
        </Link>
      </div>
    </header>
  );
}
