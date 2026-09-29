"use client";

import { Search } from "lucide-react";
import { cx } from "@/lib/cx";
import { useCommandMenu } from "./StudioUI";

// The command bar on Today (Studio.dc.html:26-30): it looks like a search field (46px, card,
// 1px line, 10px corners, the search icon, a placeholder line and the mono "Ctrl K" hint) but
// is a button that opens the command menu, where the typing happens. Ctrl K and Cmd K open
// the same menu from anywhere in the Studio. The hint is left out on touch screens, which
// have no keyboard to press it on.

export interface CommandBarProps {
  className?: string;
}

export function CommandBar({ className }: CommandBarProps) {
  const command = useCommandMenu();

  return (
    <button
      type="button"
      onClick={command.open}
      aria-label="Search or do anything"
      aria-keyshortcuts="Control+K Meta+K"
      aria-haspopup="dialog"
      className={cx(
        "flex h-[46px] min-w-0 cursor-text items-center gap-2.5 rounded-command border border-line bg-card px-3.5 text-left transition-colors hover:border-chalk",
        className,
      )}
    >
      <Search size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-chalk" />
      <span className="min-w-0 flex-1 truncate text-14 text-chalk">
        Search or do anything, like find red silk references
      </span>
      <kbd className="shrink-0 rounded-kbd border border-line px-1.5 py-0.5 font-mono text-11 leading-normal text-chalk pointer-coarse:hidden">
        Ctrl K
      </kbd>
    </button>
  );
}
