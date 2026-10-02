"use client";

import { ArrowDown, ArrowUp, Ellipsis, PenLine, Trash2 } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useRef } from "react";
import { cx } from "@/lib/cx";

// A look's actions in the range grid: name it, move it up or down (the looks after it renumber,
// and the fittings and material quantities that name looks by number follow them), or remove
// it. Radix DropdownMenu: the arrow keys move through the items, Escape closes the menu and
// focus returns to the button. The chosen action runs once the menu has closed and focus is
// back on the button, so a sheet it opens returns focus there when it closes. The button
// carries data-look-menu, so focus can come back to a moved look's menu after the grid renders
// it in its new place.

export interface LookMenuProps {
  lookNo: number;
  lookCount: number;
  onName: () => void;
  onMove: (to: number) => void;
  onRemove: () => void;
  className?: string;
}

const ITEM =
  "flex h-10 cursor-pointer items-center gap-2.5 px-3 text-14 outline-none select-none pointer-coarse:h-11 data-highlighted:bg-paper-2 data-disabled:cursor-not-allowed data-disabled:text-chalk";

export function LookMenu({ lookNo, lookCount, onName, onMove, onRemove, className }: LookMenuProps) {
  // The item chosen, run once the menu has closed.
  const chosen = useRef<(() => void) | null>(null);

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        data-look-menu={lookNo}
        aria-label={`Look ${lookNo} options`}
        className={cx(
          "grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink data-[state=open]:bg-paper-2 touch-target",
          className,
        )}
      >
        <Ellipsis size={18} strokeWidth={1.75} aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          collisionPadding={16}
          onCloseAutoFocus={() => {
            const action = chosen.current;
            chosen.current = null;
            // After Radix has put focus back on the button.
            if (action) window.setTimeout(action, 0);
          }}
          className="z-50 min-w-[200px] border border-line bg-card py-1.5 text-ink shadow-card data-[state=open]:animate-rise-in data-[state=closed]:animate-fade-out"
        >
          <DropdownMenu.Item className={ITEM} onSelect={() => {
              chosen.current = onName;
            }}>
            <PenLine size={16} strokeWidth={1.75} aria-hidden />
            Name this look
          </DropdownMenu.Item>
          <DropdownMenu.Item className={ITEM} disabled={lookNo <= 1} onSelect={() => {
              chosen.current = () => onMove(lookNo - 1);
            }}>
            <ArrowUp size={16} strokeWidth={1.75} aria-hidden />
            Move up
          </DropdownMenu.Item>
          <DropdownMenu.Item className={ITEM} disabled={lookNo >= lookCount} onSelect={() => {
              chosen.current = () => onMove(lookNo + 1);
            }}>
            <ArrowDown size={16} strokeWidth={1.75} aria-hidden />
            Move down
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1.5 h-px bg-line" />
          <DropdownMenu.Item className={ITEM} onSelect={() => {
              chosen.current = onRemove;
            }}>
            <Trash2 size={16} strokeWidth={1.75} aria-hidden />
            {`Remove look ${lookNo}`}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
