"use client";

import { useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { accentStyle } from "@/lib/color";
import { cx } from "@/lib/cx";
import type { StudioProjectRef } from "@/lib/data/studio";
import { techPackHref } from "@/lib/studio-nav";
import type { Hex, UUID } from "@/lib/types";

// The Studio accent that follows the active project (docs/DESIGN_SYSTEM.md, "Studio accent
// that follows the project"). Picking a project on Today, or opening one on the Workbench or
// in a tool, makes it active: --accent switches to its color (contrast-checked by
// accentStyle), which the capture button, the notch mark, the active nav item's bar and the
// Workbench publish button use. Neutrals never change. With no active project the accent is
// indigo.
//
// The provider sits in the Studio layout, which stays mounted while the student moves
// between Studio pages, so the choice carries from Today to the Swatchbook and back.
//
// Only a project the tools can open becomes active: one of the student's active projects, or
// a draft just made with "New project". A finished (archived) project's page colors itself
// with accentStyle and leaves the Studio's active project alone, so the tech pack builder
// link never leads to a project that has no builder.

/** The id of a project just made with "New project" (/studio/workbench/draft?title=&color=). */
const DRAFT_ID = "draft";

/** A project that can be active, with the tech pack builder link the Tools nav uses. */
export interface ActiveProjectRef extends StudioProjectRef {
  techPackHref: string;
}

interface StudioAccentValue {
  activeProjectId: UUID | null;
  activeProject: ActiveProjectRef | null;
  setActiveProjectId: (id: UUID | null) => void;
  /** Registers the draft project (not in `projects`) so it can be made active. */
  setDraftProject: (project: ActiveProjectRef | null) => void;
  /** Every project that can be active besides a draft (the student's active projects). */
  projects: StudioProjectRef[];
}

const StudioAccentContext = createContext<StudioAccentValue | null>(null);

export interface StudioAccentProviderProps {
  projects: StudioProjectRef[];
  children: ReactNode;
  className?: string;
}

/** Wraps the Studio in an element that carries --accent and --on-accent. */
export function StudioAccentProvider({ projects, children, className }: StudioAccentProviderProps) {
  const [activeProjectId, setActiveProjectId] = useState<UUID | null>(null);
  // The draft from "New project", which the list does not hold, with its own title and color.
  const [draft, setDraftProject] = useState<ActiveProjectRef | null>(null);

  const value = useMemo(() => {
    const known = projects.find((project) => project.id === activeProjectId);
    const activeProject: ActiveProjectRef | null = known
      ? { ...known, techPackHref: techPackHref(known.id) }
      : draft && draft.id === activeProjectId
        ? draft
        : null;
    return { activeProjectId, activeProject, setActiveProjectId, setDraftProject, projects };
  }, [activeProjectId, draft, projects]);
  const { activeProject } = value;

  return (
    <StudioAccentContext.Provider value={value}>
      <div
        className={cx("transition-colors", className)}
        style={activeProject ? (accentStyle(activeProject.color) as CSSProperties) : undefined}
      >
        {children}
      </div>
    </StudioAccentContext.Provider>
  );
}

export function useStudioAccent(): StudioAccentValue {
  const value = useContext(StudioAccentContext);
  if (!value) throw new Error("useStudioAccent needs the StudioAccentProvider (the Studio layout has one).");
  return value;
}

export interface ActivateProjectProps {
  id: UUID;
  /** A draft's color. Required for a draft; an active project brings its own. */
  color?: Hex;
  /** A draft's title. Left out, it is read from the page's ?title= as the draft routes carry it. */
  title?: string;
  /** A draft's tech pack builder link. Left out, it is built from the title and color. */
  techPackHref?: string;
}

/**
 * Makes a project active while the page that renders it is open: the Workbench project page
 * and the tools render `<ActivateProject id={project.id} />`. Renders nothing. A draft
 * (id "draft") becomes active too when its `color` is passed; a finished project does not
 * (see the note at the top).
 */
export function ActivateProject({ id, color, title, techPackHref: packHref }: ActivateProjectProps) {
  if (id === DRAFT_ID) {
    return color ? <ActivateDraft color={color} title={title} techPackHref={packHref} /> : null;
  }
  return <ActivateKnownProject id={id} />;
}

function ActivateKnownProject({ id }: { id: UUID }) {
  const { setActiveProjectId, projects } = useStudioAccent();
  const known = projects.some((project) => project.id === id);
  useEffect(() => {
    if (known) setActiveProjectId(id);
  }, [id, known, setActiveProjectId]);
  return null;
}

/** The query that carries a draft between pages: title and color without "#". */
function draftQuery(title: string, color: Hex): string {
  return new URLSearchParams({ title, color: color.replace(/^#/, "") }).toString();
}

/**
 * Registers and activates the draft. Only the draft routes render it, and they read their
 * search parameters on the server, so useSearchParams needs no Suspense boundary here.
 */
function ActivateDraft({ color, title, techPackHref: packHref }: Omit<ActivateProjectProps, "id"> & { color: Hex }) {
  const { setActiveProjectId, setDraftProject } = useStudioAccent();
  const fromAddress = useSearchParams().get("title");
  // As the Workbench page reads it: spaces collapsed, at most 120 characters.
  const name = title ?? (fromAddress?.trim().replace(/\s+/g, " ").slice(0, 120) || "Untitled project");
  const query = draftQuery(name, color);
  const pack = packHref ?? `/studio/tools/tech-pack/${DRAFT_ID}?${query}`;

  useEffect(() => {
    setDraftProject({
      id: DRAFT_ID,
      title: name,
      color,
      palette: [],
      href: `/studio/workbench/${DRAFT_ID}?${query}`,
      techPackHref: pack,
    });
    setActiveProjectId(DRAFT_ID);
  }, [name, color, query, pack, setDraftProject, setActiveProjectId]);
  return null;
}
