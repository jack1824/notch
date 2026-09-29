"use client";

import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Command } from "cmdk";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import type { StudioProjectRef, StudioUserView } from "@/lib/data/studio";
import { STUDIO_NAV, TOOLS_NAV, type StudioNavItem } from "@/lib/studio-nav";
import { useStudioAccent } from "./StudioAccent";
import { useCapture, useCommandMenu } from "./StudioUI";
import { useNavHref } from "./useNavHref";

// The command menu (docs/SCREENS.md §3): Ctrl K or Cmd K anywhere in the Studio, the Today
// command bar or the phone top bar's search button open it. Go to any Studio page or tool,
// open a project, start a new one, capture a reference, or search the Swatchbook for what
// was typed. A Radix Dialog (focus trap, Escape, focus returns to what opened it) around
// cmdk's Command, which filters as you type and moves with the arrow keys.

export interface CommandMenuProps {
  /** The active projects, for "Open {title}". */
  projects: StudioProjectRef[];
  user: StudioUserView;
}

/** Marks the menu's own dialog (data-command-menu), so Ctrl K inside it closes it instead of being ignored. */
const MENU_ATTR = "data-command-menu";

export function CommandMenu({ projects, user }: CommandMenuProps) {
  const { isOpen, setOpen } = useCommandMenu();
  const capture = useCapture();
  // Runs once the menu has closed and handed focus back, e.g. opening the capture sheet.
  const afterClose = useRef<(() => void) | null>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) {
        return;
      }
      // Another dialog (the capture sheet, New project) keeps the keyboard to itself.
      const dialog = event.target instanceof Element ? event.target.closest('[role="dialog"]') : null;
      if (dialog && !dialog.hasAttribute(MENU_ATTR)) return;
      event.preventDefault();
      setOpen(!isOpen);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, setOpen]);

  function openCaptureAfterClose() {
    afterClose.current = capture.open;
    setOpen(false);
  }

  return (
    <Dialog.Root open={isOpen} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-night/40 data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
        <Dialog.Content
          data-command-menu=""
          onCloseAutoFocus={() => {
            const next = afterClose.current;
            afterClose.current = null;
            // After the default focus return, so the next dialog returns focus to the same place.
            if (next) window.setTimeout(next, 0);
          }}
          className="fixed top-[12vh] left-1/2 z-50 w-[560px] max-w-[calc(100vw-32px)] -translate-x-1/2 overflow-hidden rounded-command border border-line bg-card text-ink outline-none data-[state=open]:animate-rise-in data-[state=closed]:animate-fade-out"
        >
          <Dialog.Title className="sr-only">Command menu</Dialog.Title>
          <Dialog.Description className="sr-only">
            Type to find a page, a project or an action. Move with the arrow keys and press Enter to open it.
          </Dialog.Description>
          <CommandPanel
            projects={projects}
            user={user}
            onNavigate={() => setOpen(false)}
            onCapture={openCaptureAfterClose}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface CommandPanelProps extends CommandMenuProps {
  onNavigate: () => void;
  onCapture: () => void;
}

/** The menu's contents. Mounted only while the menu is open, so each opening starts empty. */
function CommandPanel({ projects, user, onNavigate, onCapture }: CommandPanelProps) {
  const router = useRouter();
  const hrefFor = useNavHref();
  const { activeProject } = useStudioAccent();
  const [search, setSearch] = useState("");
  const query = search.trim();

  function go(href: string) {
    onNavigate();
    router.push(href);
  }

  const packProject = activeProject ?? projects[0] ?? null;

  function navItem(item: StudioNavItem) {
    return (
      <Item
        key={item.key}
        value={item.label}
        keywords={["go to", "open", "page"]}
        onSelect={() => go(hrefFor(item))}
        hint={item.soon ? "Coming soon" : item.key === "techpack" ? packProject?.title : undefined}
      >
        {item.label}
      </Item>
    );
  }

  return (
    <Command label="Command menu" loop vimBindings={false}>
      {/* The indigo rule under the field is the input's focus indicator: the global ring
          would be clipped by the panel's edge. The field is focused whenever the menu is open. */}
      <div className="flex h-[46px] items-center gap-2.5 border-b border-line px-3.5 focus-within:border-indigo focus-within:shadow-[inset_0_-1px_0_var(--indigo)]">
        <Search size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-chalk" />
        <Command.Input
          value={search}
          onValueChange={setSearch}
          placeholder="Search or do anything"
          className="h-full min-w-0 flex-1 bg-transparent text-15 text-ink outline-none placeholder:text-chalk"
        />
      </div>
      <Command.List className="max-h-[360px] overflow-y-auto overscroll-contain pb-1.5">
        {/* Always mounted and never matched by the filter, so cmdk's sorting leaves it first.
            It holds the search item only while something is typed. */}
        <Command.Group value="search" forceMount>
          {query ? (
            <Item
              value="search-swatchbook"
              forceMount
              onSelect={() => go(`/studio/swatchbook?q=${encodeURIComponent(query)}`)}
              className="mt-1.5"
            >
              <span className="min-w-0 truncate">
                Search Swatchbook for <span className="font-semibold">{query}</span>
              </span>
            </Item>
          ) : null}
        </Command.Group>

        <Command.Empty className="px-3 pt-4 pb-3 text-14 text-ink-2">
          No matches. Try a page, a project or a color.
        </Command.Empty>

        <Command.Group heading={<Heading>Go to</Heading>}>
          {STUDIO_NAV.map(navItem)}
          {TOOLS_NAV.map(navItem)}
        </Command.Group>

        {projects.length > 0 ? (
          <Command.Group heading={<Heading>Projects</Heading>}>
            {projects.map((project) => (
              <Item
                key={project.id}
                value={`Open ${project.title}`}
                keywords={["project", "workbench"]}
                onSelect={() => go(project.href)}
              >
                <span aria-hidden="true" className="size-3 shrink-0" style={{ backgroundColor: project.color }} />
                <span className="min-w-0 truncate">Open {project.title}</span>
              </Item>
            ))}
          </Command.Group>
        ) : null}

        <Command.Group heading={<Heading>Actions</Heading>}>
          <Item value="New project" keywords={["create", "start", "workbench"]} onSelect={() => go("/studio/workbench?new=1")}>
            New project
          </Item>
          <Item
            value="Capture a reference"
            keywords={["save", "photo", "upload", "image", "link", "note", "add"]}
            onSelect={onCapture}
          >
            Capture a reference
          </Item>
          <Item value="View portfolio" keywords={["public", "page", "profile"]} onSelect={() => go(user.portfolioHref)}>
            View portfolio
          </Item>
        </Command.Group>
      </Command.List>
    </Command>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return <span className="block px-3 pt-3 pb-1 text-12 text-chalk">{children}</span>;
}

interface ItemProps {
  value: string;
  keywords?: string[];
  onSelect: () => void;
  forceMount?: boolean;
  /** A quiet note on the right: "Coming soon", or the project the tech pack builder opens. */
  hint?: string;
  className?: string;
  children: ReactNode;
}

function Item({ value, keywords, onSelect, forceMount, hint, className, children }: ItemProps) {
  return (
    <Command.Item
      value={value}
      keywords={keywords}
      onSelect={onSelect}
      forceMount={forceMount}
      className={cx(
        "mx-1.5 flex h-10 cursor-pointer items-center gap-2.5 rounded-nav px-3 text-14 text-ink pointer-coarse:h-11 data-[selected=true]:bg-paper-2",
        className,
      )}
    >
      {children}
      {hint ? <span className="ml-auto min-w-0 shrink truncate pl-3 text-13 text-chalk">{hint}</span> : null}
    </Command.Item>
  );
}
