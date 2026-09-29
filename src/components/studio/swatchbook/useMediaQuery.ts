"use client";

import { useCallback, useSyncExternalStore } from "react";

// Media queries and "has hydrated" for the Swatchbook, through useSyncExternalStore: the
// server and the hydrating client both use the server value, then the client switches to the
// real one, so the markup always hydrates cleanly.

/** Tailwind's lg and xl breakpoints (the shell's sidebar, the detail column). */
export const LG = "(min-width: 1024px)";
export const XL = "(min-width: 1280px)";

export function useMediaQuery(query: string, serverValue: boolean): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

const subscribeNothing = () => () => {};

/** False on the server and while hydrating, true after. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}
