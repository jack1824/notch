"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

// Open state for the Studio's two global overlays, so any page can open them: the capture
// sheet (the capture button, "Save your first reference" on an empty Today or Swatchbook,
// the command bar's "Capture a reference") and the command menu (the Today command bar,
// the phone top bar's search button, Ctrl K / Cmd K). The Studio layout renders the
// provider once and the two overlays that read it.
//
// What the capture sheet saves goes to the local store (src/app/studio/actions.ts), and the
// pages that show it get it with their refreshed data, so nothing is kept here.

interface OverlayState {
  isOpen: boolean;
  open: () => void;
  setOpen: (open: boolean) => void;
}

interface StudioUIValue {
  capture: OverlayState;
  command: OverlayState;
}

const StudioUIContext = createContext<StudioUIValue | null>(null);

export function StudioUIProvider({ children }: { children: ReactNode }) {
  const [captureOpen, setCaptureOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const value = useMemo<StudioUIValue>(
    () => ({
      capture: { isOpen: captureOpen, open: () => setCaptureOpen(true), setOpen: setCaptureOpen },
      command: { isOpen: commandOpen, open: () => setCommandOpen(true), setOpen: setCommandOpen },
    }),
    [captureOpen, commandOpen],
  );

  return <StudioUIContext.Provider value={value}>{children}</StudioUIContext.Provider>;
}

function useStudioUI(): StudioUIValue {
  const value = useContext(StudioUIContext);
  if (!value) throw new Error("This needs the StudioUIProvider (the Studio layout has one).");
  return value;
}

/** `const capture = useCapture(); capture.open()` opens the capture sheet. */
export function useCapture(): OverlayState {
  return useStudioUI().capture;
}

/** `const command = useCommandMenu(); command.open()` opens the command menu. */
export function useCommandMenu(): OverlayState {
  return useStudioUI().command;
}
