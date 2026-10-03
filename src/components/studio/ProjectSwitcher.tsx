"use client";

import { Check, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { useEffect, useRef } from "react";
import { controlClasses } from "@/components/ui/Field";
import { cx } from "@/lib/cx";
import type { StudioProjectRef } from "@/lib/data/studio";
import type { UUID } from "@/lib/types";

// The project a tool works on, in the portfolio generator's files and the motion ad's
// source: a button that looks like the Studio select and opens the list of projects. A
// project opens only when it is picked (a click, Enter or Space), never while the arrow keys
// move through the list, so browsing is safe (WCAG 3.2.2). Each tool is keyed by project, so
// opening another one remounts it; focus then comes back to this control in the new tool
// instead of falling to the page.
//
// Radix DropdownMenu: the arrow keys and typing move through the projects, Escape closes the
// list and focus returns to the button.
//
// onBeforeOpen runs before another project opens, so a tool can send a save that is still
// waiting (the Range Planner's grid, a tech pack) or ask first: it answers false (or a promise
// of false) to stay on this project.

/** The project whose switcher takes focus when it mounts: the one just picked. */
let focusOnMount: UUID | null = null;

export interface ProjectSwitcherProps {
  /** Every active project. */
  projects: StudioProjectRef[];
  /** The project the tool shows. */
  value: StudioProjectRef;
  /** The tool's page; a pick opens `${basePath}?project=<id>`. */
  basePath: string;
  /** Called before another project opens; false (or a promise of false) stays on this one. */
  onBeforeOpen?: (projectId: UUID) => boolean | void | Promise<boolean | void>;
  className?: string;
}

export function ProjectSwitcher({ projects, value, basePath, onBeforeOpen, className }: ProjectSwitcherProps) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (focusOnMount !== value.id) return;
    focusOnMount = null;
    triggerRef.current?.focus();
  }, [value.id]);

  async function open(id: string) {
    if (id === value.id) return;
    if (onBeforeOpen) {
      let go: boolean | void;
      try {
        go = await onBeforeOpen(id);
      } catch {
        go = false;
      }
      if (go === false) {
        triggerRef.current?.focus();
        return;
      }
    }
    focusOnMount = id;
    // Focus brings the control back into view, so the page need not jump to the top.
    router.push(`${basePath}?project=${encodeURIComponent(id)}`, { scroll: false });
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        ref={triggerRef}
        className={cx(
          controlClasses({ size: "md", fill: "paper" }),
          "relative flex cursor-pointer items-center gap-2.5 pr-10 text-left data-[state=open]:bg-paper-2",
          className,
        )}
      >
        <span aria-hidden="true" className="size-3 shrink-0" style={{ backgroundColor: value.color }} />
        <span className="min-w-0 truncate">
          <span className="sr-only">Project: </span>
          {value.title}
        </span>
        <ChevronDown
          size={16}
          strokeWidth={1.75}
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-2"
        />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          collisionPadding={16}
          aria-label="Projects"
          className={cx(
            "z-50 max-h-(--radix-dropdown-menu-content-available-height) w-max max-w-[min(360px,calc(100vw-32px))] min-w-(--radix-dropdown-menu-trigger-width)",
            "overflow-y-auto overscroll-contain border border-line bg-card py-1.5 text-ink shadow-card",
            "data-[state=open]:animate-rise-in data-[state=closed]:animate-fade-out",
          )}
        >
          <DropdownMenu.RadioGroup value={value.id} onValueChange={(id) => void open(id)}>
            {projects.map((project) => (
              <DropdownMenu.RadioItem
                key={project.id}
                value={project.id}
                className="flex h-10 cursor-pointer items-center gap-2.5 px-3 text-14 outline-none select-none pointer-coarse:h-11 data-highlighted:bg-paper-2"
              >
                <span aria-hidden="true" className="size-3 shrink-0" style={{ backgroundColor: project.color }} />
                <span className="min-w-0 flex-1 truncate">{project.title}</span>
                <span className="grid size-4 shrink-0 place-items-center">
                  <DropdownMenu.ItemIndicator>
                    <Check size={16} strokeWidth={1.75} aria-hidden />
                  </DropdownMenu.ItemIndicator>
                </span>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
