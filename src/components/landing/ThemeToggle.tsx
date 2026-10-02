"use client";

import { useSyncExternalStore, type ComponentProps } from "react";
import { cx } from "@/lib/cx";

// The landing page's light/dark switch in the footer (landing.html:252, :568, :581-587). The
// page follows the device's dark setting until the visitor picks a theme here; the choice is
// written to data-theme on <html> and kept in localStorage. tokens.css scopes the device
// setting to [data-landing], and LandingRoot applies the saved choice before paint and takes
// it off <html> again when the visitor leaves the page, so the Studio never inherits it.
// The label names what a click does, from the effective theme (device setting included). It
// is read after hydration: the server and the first client render say "Switch to dark", as
// the file's markup does.

/** localStorage key for the visitor's landing theme (landing.html:585). */
export const LANDING_THEME_KEY = "notch-landing-theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function isDark() {
  const theme = document.documentElement.getAttribute("data-theme");
  return theme ? theme === "dark" : window.matchMedia(DARK_QUERY).matches;
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia(DARK_QUERY);
  media.addEventListener("change", onChange);
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => {
    media.removeEventListener("change", onChange);
    observer.disconnect();
  };
}

export type ThemeToggleProps = Omit<ComponentProps<"button">, "type" | "onClick" | "children">;

export function ThemeToggle({ className, ...rest }: ThemeToggleProps) {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  const toggle = () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(LANDING_THEME_KEY, next);
    } catch {
      // Storage blocked (private mode): the choice lasts until the page is left.
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      className={cx(
        // The file sets `font: inherit`, so the label keeps the page's 1.55 line height (landing.html:252).
        "touch-target min-h-10 cursor-pointer rounded-full border border-line bg-transparent px-3.5 text-13 leading-[1.55] text-ink-2",
        className,
      )}
      {...rest}
    >
      {dark ? "Switch to light" : "Switch to dark"}
    </button>
  );
}
