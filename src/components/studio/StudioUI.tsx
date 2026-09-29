"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { BookItem } from "./swatchbook/model";

// Open state for the Studio's two global overlays, so any page can open them: the capture
// sheet (the capture button, "Save your first reference" on an empty Today or Swatchbook,
// the command bar's "Capture a reference") and the command menu (the Today command bar,
// the phone top bar's search button, Ctrl K / Cmd K). The Studio layout renders the
// provider once and the two overlays that read it.
//
// It also keeps what the capture sheet saved this session (useCaptures), as Swatchbook
// items, so the Swatchbook shows a capture as soon as it is saved. Like the Studio's other
// edits it lives in client state until the items table exists (M5) and is gone on reload.

interface OverlayState {
  isOpen: boolean;
  open: () => void;
  setOpen: (open: boolean) => void;
}

interface StudioUIValue {
  capture: OverlayState;
  command: OverlayState;
}

export interface CapturesState {
  /** What the capture sheet saved this session, newest first. */
  items: BookItem[];
  /** Keeps a new capture. Its object URL (an image's imageSrc) is freed when the Studio unmounts. */
  add: (item: BookItem) => void;
}

const StudioUIContext = createContext<StudioUIValue | null>(null);
const CapturesContext = createContext<CapturesState | null>(null);

export function StudioUIProvider({ children }: { children: ReactNode }) {
  const [captureOpen, setCaptureOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [captured, setCaptured] = useState<BookItem[]>([]);
  const objectUrls = useRef<string[]>([]);

  useEffect(() => {
    const urls = objectUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const value = useMemo<StudioUIValue>(
    () => ({
      capture: { isOpen: captureOpen, open: () => setCaptureOpen(true), setOpen: setCaptureOpen },
      command: { isOpen: commandOpen, open: () => setCommandOpen(true), setOpen: setCommandOpen },
    }),
    [captureOpen, commandOpen],
  );

  const add = useCallback((item: BookItem) => {
    if (item.imageSrc?.startsWith("blob:")) objectUrls.current.push(item.imageSrc);
    setCaptured((current) => [item, ...current]);
  }, []);
  const captures = useMemo<CapturesState>(() => ({ items: captured, add }), [captured, add]);

  return (
    <StudioUIContext.Provider value={value}>
      <CapturesContext.Provider value={captures}>{children}</CapturesContext.Provider>
    </StudioUIContext.Provider>
  );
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

/** `const captures = useCaptures()`: what the capture sheet saved this session (`items`), and `add`. */
export function useCaptures(): CapturesState {
  const value = useContext(CapturesContext);
  if (!value) throw new Error("useCaptures needs the StudioUIProvider (the Studio layout has one).");
  return value;
}
