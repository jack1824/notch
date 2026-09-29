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

interface StudioAccentValue {
  activeProjectId: UUID | null;
  activeProject: StudioProjectRef | null;
  setActiveProjectId: (id: UUID | null) => void;
  /** Registers a project outside `projects` (a draft) so it can be made active. */
  setExtraProject: (project: StudioProjectRef | null) => void;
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
  // A project the list does not hold (a draft from "New project"), with its own color.
  const [extra, setExtra] = useState<StudioProjectRef | null>(null);
  const activeProject =
    projects.find((project) => project.id === activeProjectId) ??
    (extra && extra.id === activeProjectId ? extra : null);

  const value = useMemo(
    () => ({ activeProjectId, activeProject, setActiveProjectId, setExtraProject: setExtra, projects }),
    [activeProjectId, activeProject, projects],
  );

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

/**
 * Makes a project active while the page that renders it is open: the Workbench project page
 * and the tools render `<ActivateProject id={project.id} />`. Renders nothing. A project that
 * is not in the provider's list (a draft) becomes active too when its `color` is passed.
 */
export function ActivateProject({ id, color }: { id: UUID; color?: string }) {
  const { setActiveProjectId, setExtraProject, projects } = useStudioAccent();
  const known = projects.some((project) => project.id === id);
  useEffect(() => {
    if (known) {
      setActiveProjectId(id);
    } else if (color) {
      setExtraProject({ id, title: "", color, palette: [], href: "" });
      setActiveProjectId(id);
    }
  }, [id, color, known, setActiveProjectId, setExtraProject]);
  return null;
}
