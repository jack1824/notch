"use client";

import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Command, defaultFilter } from "cmdk";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { StudioProjectRef, StudioUserView } from "@/lib/data/studio";
import {
  isComingSoon,
  isToolId,
  navLabel,
  reachableToolGroups,
  REEL_GENERATOR,
  STUDIO_NAV,
  workbenchHref,
  type StudioNavKey,
} from "@/lib/studio-nav";
import { TOOLS } from "@/lib/tools";
import { useCapture, useCommandMenu } from "./StudioUI";
import { useNavHref, useNavProject } from "./useNavHref";

// The command menu (docs/SCREENS.md §3): Ctrl K or Cmd K anywhere in the Studio, the Today
// command bar or the phone top bar's search button open it. Go to any Studio page (Material
// library and Collaborators too, which left the sidebar in v2) or any tool the student can
// reach, in the sidebar's groups for their discipline ("Textile tools" or "Fashion design
// tools", with the tools their stages offer, then "Shared tools" with the reel generator);
// open a project, start a new one, capture a reference, or search the Swatchbook for what
// was typed. A Radix Dialog (focus trap, Escape) around cmdk's Command, which moves with the
// arrow keys. It has no Dialog.Trigger (three openers and a shortcut), so it returns focus
// itself, as Sheet does, to whatever had it when it opened.
//
// The filtering and ordering are done here rather than by cmdk, so the best match comes first
// and Enter opens it: "Workbench" then Enter opens the Workbench. "Search Swatchbook for ..."
// always comes last, and is the only item (so Enter searches) when nothing else matches.

export interface CommandMenuProps {
  /** The active projects, for "Open {title}". */
  projects: StudioProjectRef[];
  user: StudioUserView;
}

/** What finds Settings besides its name. */
const SETTINGS_KEYWORDS = ["profile", "name", "bio", "contact", "branch", "discipline", "stages", "theme", "dark", "account"];

/** Marks the menu's own dialog (data-command-menu), so Ctrl K inside it closes it instead of being ignored. */
const MENU_ATTR = "data-command-menu";

export function CommandMenu({ projects, user }: CommandMenuProps) {
  const { isOpen, setOpen } = useCommandMenu();
  const capture = useCapture();
  // What had focus when the menu opened, to give it back when the menu closes.
  const returnTo = useRef<HTMLElement | null>(null);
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
          onOpenAutoFocus={() => {
            const active = document.activeElement;
            returnTo.current = active instanceof HTMLElement && active !== document.body ? active : null;
          }}
          onCloseAutoFocus={(event) => {
            // Radix would focus the (missing) trigger, which leaves focus on the page body.
            event.preventDefault();
            const target = returnTo.current;
            returnTo.current = null;
            if (target?.isConnected) target.focus();
            // After focus is back, so a sheet opened next records the same place to return to.
            const next = afterClose.current;
            afterClose.current = null;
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

/** One command. `value` is what the typed text is matched against, with the keywords. */
interface Entry {
  value: string;
  /**
   * Tells the command apart when its value is not unique: two projects can share a title, and
   * cmdk selects by value, so "Open {title}" alone would highlight and open the same one.
   * Defaults to the value.
   */
  id?: string;
  keywords?: string[];
  onSelect: () => void;
  /** A quiet note on the right: "Coming soon", or the project the tech pack builder opens. */
  hint?: string;
  children: ReactNode;
}

interface Section {
  heading: string;
  entries: Entry[];
}

/**
 * The least cmdk score that counts as a match: the typed text starts a word of the command or
 * of its keywords (0.8 and up). Letters picked out across words score 0.17 or less, and would
 * let "rain" open "Capture a reference" instead of searching the Swatchbook for it.
 */
const MIN_SCORE = 0.5;

/**
 * The sections with only the entries that match `query`, best first: entries by score within
 * a section, sections by their best entry (cmdk's own ordering). With no query, as written.
 */
function matchSections(sections: Section[], query: string): Section[] {
  if (!query) return sections.filter((section) => section.entries.length > 0);
  return sections
    .map((section) => {
      const scored = section.entries
        .map((entry) => ({ entry, score: defaultFilter(entry.value, query, entry.keywords ?? []) }))
        .filter(({ score }) => score >= MIN_SCORE)
        .sort((a, b) => b.score - a.score);
      return { section: { ...section, entries: scored.map(({ entry }) => entry) }, best: scored[0]?.score ?? 0 };
    })
    .filter(({ best }) => best > 0)
    .sort((a, b) => b.best - a.best)
    .map(({ section }) => section);
}

/** How long typing has to pause before the result count is read out. */
const ANNOUNCE_DELAY = 600;

/** The menu's contents. Mounted only while the menu is open, so each opening starts empty. */
function CommandPanel({ projects, user, onNavigate, onCapture }: CommandPanelProps) {
  const router = useRouter();
  const hrefFor = useNavHref();
  const navProject = useNavProject();
  const [search, setSearch] = useState("");
  const query = search.trim();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  function go(href: string) {
    onNavigate();
    router.push(href);
  }

  /** A page or tool. The hint says it is not built yet, or which project a project's tool opens. */
  function navEntry(key: StudioNavKey, keywords: string[]): Entry {
    const label = navLabel(key);
    const perProject = isToolId(key) && TOOLS[key].perProject;
    return {
      value: label,
      keywords: ["go to", "open", ...keywords],
      onSelect: () => go(hrefFor(key)),
      hint: isComingSoon(key) ? "Coming soon" : perProject ? navProject?.title : undefined,
      children: label,
    };
  }

  const toolGroups = reachableToolGroups(user.discipline);
  const sections = matchSections(
    [
      {
        heading: "Go to",
        entries: STUDIO_NAV.map((item) =>
          navEntry(item.key, item.key === "settings" ? ["page", ...SETTINGS_KEYWORDS] : ["page"]),
        ),
      },
      ...toolGroups.map((group, index) => ({
        heading: group.label,
        entries: [
          ...group.tools.map((id) => navEntry(id, ["tool"])),
          // The reel generator left the sidebar; it is found here, with the shared tools.
          ...(index === toolGroups.length - 1 ? [navEntry(REEL_GENERATOR.key, ["tool"])] : []),
        ],
      })),
      {
        heading: "Projects",
        entries: projects.map((project) => ({
          value: `Open ${project.title}`,
          id: `project-${project.id}`,
          keywords: ["project", "workbench"],
          onSelect: () => go(project.href),
          children: (
            <>
              <span aria-hidden="true" className="size-3 shrink-0" style={{ backgroundColor: project.color }} />
              <span className="min-w-0 truncate">Open {project.title}</span>
            </>
          ),
        })),
      },
      {
        heading: "Actions",
        entries: [
          {
            value: "New project",
            keywords: ["create", "start", "workbench"],
            onSelect: () => go("/studio/workbench?new=1"),
            children: "New project",
          },
          {
            value: "Capture a reference",
            keywords: ["save", "photo", "upload", "image", "link", "note", "add"],
            onSelect: onCapture,
            children: "Capture a reference",
          },
          {
            // The active project's stage editor, or Settings, which lists every project's.
            value: "Edit stages",
            keywords: ["rename", "skip", "reorder", "add stage", "stages", "project"],
            onSelect: () => go(navProject ? `${workbenchHref(navProject.id)}?edit=stages` : "/studio/settings"),
            hint: navProject?.title,
            children: "Edit stages",
          },
          {
            value: "View portfolio",
            keywords: ["public", "page", "profile"],
            onSelect: () => go(user.portfolioHref),
            children: "View portfolio",
          },
        ],
      },
    ],
    query,
  );
  const matchCount = sections.reduce((count, section) => count + section.entries.length, 0);

  // cmdk highlights the first item but only tells the input (aria-activedescendant) after an
  // arrow key, so a screen reader would not hear what Enter is about to run. Keep the input
  // in step with the highlighted item in the DOM. Observer callbacks run after React's
  // commit, so they win over cmdk's stale value.
  useEffect(() => {
    const input = inputRef.current;
    const list = listRef.current;
    if (!input || !list) return;
    const sync = () => {
      const id = list.querySelector<HTMLElement>('[cmdk-item][aria-selected="true"]')?.id;
      if (id) {
        if (input.getAttribute("aria-activedescendant") !== id) input.setAttribute("aria-activedescendant", id);
      } else if (input.hasAttribute("aria-activedescendant")) {
        input.removeAttribute("aria-activedescendant");
      }
    };
    const observer = new MutationObserver(sync);
    observer.observe(list, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-selected"] });
    observer.observe(input, { attributes: true, attributeFilter: ["aria-activedescendant"] });
    sync();
    return () => observer.disconnect();
  }, []);

  // Read the result count out once typing pauses.
  const [announcement, setAnnouncement] = useState("");
  const summary = !query
    ? ""
    : matchCount === 0
      ? "No pages, projects or actions match."
      : `${matchCount} ${matchCount === 1 ? "result" : "results"}.`;
  useEffect(() => {
    const timer = window.setTimeout(() => setAnnouncement(summary), ANNOUNCE_DELAY);
    return () => window.clearTimeout(timer);
  }, [summary, query]);

  return (
    <Command label="Command menu" loop vimBindings={false} shouldFilter={false}>
      {/* The indigo rule under the field is the input's focus indicator: the global ring
          would be clipped by the panel's edge. The field is focused whenever the menu is open. */}
      <div className="flex h-[46px] items-center gap-2.5 border-b border-line px-3.5 focus-within:border-indigo focus-within:shadow-[inset_0_-1px_0_var(--indigo)]">
        <Search size={16} strokeWidth={1.75} aria-hidden className="shrink-0 text-chalk" />
        <Command.Input
          ref={inputRef}
          value={search}
          onValueChange={setSearch}
          placeholder="Search or do anything"
          className="h-full min-w-0 flex-1 bg-transparent text-15 text-ink outline-none placeholder:text-chalk"
        />
      </div>
      <Command.List ref={listRef} className="max-h-[360px] overflow-y-auto overscroll-contain pb-1.5">
        {query && matchCount === 0 ? (
          <p className="px-3 pt-4 pb-1 text-14 text-ink-2">No pages, projects or actions match.</p>
        ) : null}

        {sections.map((section) => (
          <Command.Group key={section.heading} heading={<Heading>{section.heading}</Heading>}>
            {section.entries.map((entry) => (
              <Item key={entry.id ?? entry.value} value={entry.id ?? entry.value} onSelect={entry.onSelect} hint={entry.hint}>
                {entry.children}
              </Item>
            ))}
          </Command.Group>
        ))}

        {query ? (
          <Command.Group heading={<Heading>Swatchbook</Heading>}>
            <Item value="search-swatchbook" onSelect={() => go(`/studio/swatchbook?q=${encodeURIComponent(query)}`)}>
              <span className="min-w-0 truncate">
                Search Swatchbook for <span className="font-semibold">{query}</span>
              </span>
            </Item>
          </Command.Group>
        ) : null}
      </Command.List>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </Command>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return <span className="block px-3 pt-3 pb-1 text-12 text-chalk">{children}</span>;
}

type ItemProps = Omit<Entry, "keywords" | "id">;

function Item({ value, onSelect, hint, children }: ItemProps) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="mx-1.5 flex h-10 cursor-pointer items-center gap-2.5 rounded-nav px-3 text-14 text-ink pointer-coarse:h-11 data-[selected=true]:bg-paper-2"
    >
      {children}
      {hint ? <span className="ml-auto min-w-0 shrink truncate pl-3 text-13 text-chalk">{hint}</span> : null}
    </Command.Item>
  );
}
