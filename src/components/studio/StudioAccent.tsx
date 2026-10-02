"use client";

import { createContext, useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { accentStyle } from "@/lib/color";
import { cx } from "@/lib/cx";
import type { StudioProjectRef } from "@/lib/data/studio";
import type { UUID } from "@/lib/types";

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
// Only a project the tools can open becomes active: one of the student's active projects. A
// finished (archived) project's page colors itself with accentStyle and leaves the Studio's
// active project alone, so the tech pack builder link never leads to a project that has no
// builder.

interface StudioAccentValue {
  activeProjectId: UUID | null;
  activeProject: StudioProjectRef | null;
  setActiveProjectId: (id: UUID | null) => void;
  /** Every project that can be active (the student's active projects). */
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

  const value = useMemo(() => {
    const activeProject = projects.find((project) => project.id === activeProjectId) ?? null;
    return { activeProjectId, activeProject, setActiveProjectId, projects };
  }, [activeProjectId, projects]);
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
}

/**
 * Makes a project active while the page that renders it is open: the Workbench project page
 * and the tools render `<ActivateProject id={project.id} />`. Renders nothing. A finished
 * project does not become active (see the note at the top).
 */
export function ActivateProject({ id }: ActivateProjectProps) {
  const { setActiveProjectId, projects } = useStudioAccent();
  const known = projects.some((project) => project.id === id);
  useEffect(() => {
    if (known) setActiveProjectId(id);
  }, [id, known, setActiveProjectId]);
  return null;
}
