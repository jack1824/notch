"use client";

import { ChevronDown } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { buttonClasses } from "@/components/ui/Button";
import { cx } from "@/lib/cx";

// "Export PNG" (WeaveStudio.dc.html:32) with the plan's two files (docs/SCREENS.md §18,
// "Export PNG (drawdown and full draft)"): the cloth alone, or the four grids as the editor
// lays them out. A Radix menu: the arrow keys move through the two, Escape closes it and focus
// returns to the button.

export type PngKind = "drawdown" | "full";

const ITEMS: readonly { kind: PngKind; label: string; hint: string }[] = [
  { kind: "drawdown", label: "Drawdown", hint: "The cloth on its own" },
  { kind: "full", label: "Full draft", hint: "Threading, tie-up, treadling and drawdown" },
];

export function ExportPngMenu({ onExport }: { onExport: (kind: PngKind) => void }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className={cx(buttonClasses({ variant: "outline", size: "md" }), "data-[state=open]:bg-paper-2")}
      >
        Export PNG
        <ChevronDown size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          collisionPadding={16}
          className={cx(
            "z-50 w-[260px] border border-line bg-card py-1.5 text-ink shadow-card",
            "data-[state=open]:animate-rise-in data-[state=closed]:animate-fade-out",
          )}
        >
          {ITEMS.map((item) => (
            <DropdownMenu.Item
              key={item.kind}
              onSelect={() => onExport(item.kind)}
              className="flex cursor-pointer flex-col gap-0.5 px-3.5 py-2.5 outline-none select-none data-highlighted:bg-paper-2"
            >
              <span className="text-14 font-semibold">{item.label}</span>
              <span className="text-13 text-ink-2">{item.hint}</span>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
