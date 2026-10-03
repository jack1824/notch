"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { Fragment, useRef, type ReactElement } from "react";

// The Workbench's small menus (the project options, a stage's options, a picture's options):
// Radix DropdownMenu, so the arrow keys move through the items, Escape closes it and focus
// returns to the trigger. An item's action runs once the menu has closed and focus is back on
// the trigger, so a sheet it opens returns focus there when it closes, and an inline field it
// opens can take focus. An item with `href` is a link. Items drawn as LookMenu draws them.

export interface WorkbenchMenuItem {
  label: string;
  icon?: LucideIcon;
  onSelect?: () => void;
  /** A link instead of an action. */
  href?: string;
  /** A line above this item. */
  separated?: boolean;
}

export interface WorkbenchMenuProps {
  /** The trigger: a Button (icon-only with an aria-label, or with text). */
  trigger: ReactElement;
  items: readonly (WorkbenchMenuItem | null | false)[];
  align?: "start" | "end";
}

const ITEM =
  "flex h-10 cursor-pointer items-center gap-2.5 px-3 text-14 text-ink outline-none select-none pointer-coarse:h-11 data-highlighted:bg-paper-2";

export function WorkbenchMenu({ trigger, items, align = "end" }: WorkbenchMenuProps) {
  // The item chosen, run once the menu has closed.
  const chosen = useRef<(() => void) | null>(null);
  const shown = items.filter((item): item is WorkbenchMenuItem => Boolean(item));

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={6}
          collisionPadding={16}
          onCloseAutoFocus={() => {
            const action = chosen.current;
            chosen.current = null;
            // After Radix has put focus back on the trigger.
            if (action) window.setTimeout(action, 0);
          }}
          className="z-50 min-w-[220px] border border-line bg-card py-1.5 text-ink shadow-card data-[state=open]:animate-rise-in data-[state=closed]:animate-fade-out"
        >
          {shown.map((item, index) => {
            const Icon = item.icon;
            const content = (
              <>
                {Icon ? <Icon size={16} strokeWidth={1.75} aria-hidden className="shrink-0" /> : null}
                {item.label}
              </>
            );
            return (
              <Fragment key={`${index}-${item.label}`}>
                {item.separated && index > 0 ? <DropdownMenu.Separator className="my-1.5 h-px bg-line" /> : null}
                {item.href ? (
                  <DropdownMenu.Item asChild className={ITEM}>
                    <Link href={item.href}>{content}</Link>
                  </DropdownMenu.Item>
                ) : (
                  <DropdownMenu.Item
                    className={ITEM}
                    onSelect={() => {
                      chosen.current = item.onSelect ?? null;
                    }}
                  >
                    {content}
                  </DropdownMenu.Item>
                )}
              </Fragment>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
