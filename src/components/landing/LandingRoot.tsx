"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { LANDING_THEME_KEY } from "./ThemeToggle";
import { useLenis } from "./useLenis";

// The landing page's frame (docs/LANDING.md; landing.html:12-45). data-landing scopes the
// page's own rules: tokens.css follows the device's dark setting only under it, globals.css
// sets the scroll padding for the sticky nav. The body styles of the file live here: Hanken
// Grotesk 17px/1.55 on paper, in ink. overflow-x is clip, not hidden, so the nav can stay
// sticky and wide children (the pinned hero, the tag rows) never scroll the page sideways.
//
// Theme: the inline script applies the visitor's saved choice to <html data-theme> before
// the page paints (landing.html:585); the layout effect does the same after a client-side
// navigation, and takes the attribute off <html> when the page unmounts, so no other page
// inherits the landing theme. The script only runs from the server HTML; rendered on the
// client it is an inert data block, which keeps React from warning about it.
// Smooth scrolling and the ScrollTrigger refreshes come from useLenis.

const THEME_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(LANDING_THEME_KEY)});if(t==="dark"||t==="light")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

function applySavedTheme() {
  try {
    const saved = localStorage.getItem(LANDING_THEME_KEY);
    if (saved === "dark" || saved === "light") {
      document.documentElement.setAttribute("data-theme", saved);
    }
  } catch {
    // Storage blocked: the page follows the device setting.
  }
}

export interface LandingRootProps {
  children?: ReactNode;
}

export function LandingRoot({ children }: LandingRootProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  useLenis(rootRef);

  useLayoutEffect(() => {
    applySavedTheme();
    return () => document.documentElement.removeAttribute("data-theme");
  }, []);

  return (
    <div
      ref={rootRef}
      data-landing=""
      className="overflow-x-clip bg-paper pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] font-sans text-17 leading-[1.55] text-ink antialiased"
    >
      <script
        suppressHydrationWarning
        type={typeof window === "undefined" ? undefined : "text/plain"}
        dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
      />
      {children}
    </div>
  );
}
