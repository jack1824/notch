"use client";

import { useEffect, useRef, useState } from "react";
import { saveItemPalettes } from "@/app/studio/actions";
import { PALETTE_ATTEMPTS, readPalettes } from "@/lib/image-prep";
import { settle } from "@/lib/saving";
import type { BookItem } from "./model";

// Fills in the palettes of pictures saved without one (docs/BUILD_PLAN.md, M5): shared from
// another app, fetched from a link, or saved when reading the colors took too long. When the
// browser is idle the Swatchbook reads up to eight of them (readPalettes in
// src/lib/image-prep.ts) and saves them with one saveItemPalettes call, which refreshes the
// page with their named palettes, so the color filter and "Looks similar" find them. Quiet:
// nothing is said, and a picture that cannot be read is left for another session.
//
// Paused while a dropped picture uploads or a card is being dragged (Next runs a tab's server
// actions one at a time, so the save would hold theirs back), and stopped when the page
// closes. A pass that is stopped saves nothing and runs again once the pause ends. Each
// picture is tried once per visit; one that arrives later (a link saved from the capture
// sheet) gets a pass of its own.

/** How long the page waits for the browser to be idle before reading. */
const IDLE_TIMEOUT_MS = 2500;

const NONE: ReadonlySet<string> = new Set();

/** A stored picture whose colors have not been read yet. */
function waiting(item: BookItem): boolean {
  return item.needsPalette && item.kind === "image" && Boolean(item.imageSrc) && !item.saving;
}

/** Runs `work` when the browser is idle (or after a short wait where it cannot say); returns a cancel. */
function whenIdle(work: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(work, { timeout: IDLE_TIMEOUT_MS });
    return () => window.cancelIdleCallback(handle);
  }
  const timer = setTimeout(work, 1200);
  return () => clearTimeout(timer);
}

/**
 * Reads and saves the missing palettes of `items` when idle. Returns the ids being read, so
 * the detail panel can say "Reading the colors" for one of them.
 */
export function usePaletteFill(items: readonly BookItem[], paused: boolean): ReadonlySet<string> {
  // Pictures a finished pass has tried this visit.
  const tried = useRef(new Set<string>());
  const [reading, setReading] = useState<ReadonlySet<string>>(NONE);

  // As text, so the effect runs again only when the set of pictures changes.
  const key = JSON.stringify(items.filter(waiting).map((item) => ({ itemId: item.id, src: item.imageSrc as string })));

  useEffect(() => {
    if (paused) return;
    const all: { itemId: string; src: string }[] = JSON.parse(key);
    const pictures = all.filter((picture) => !tried.current.has(picture.itemId));
    if (pictures.length === 0) return;

    const controller = new AbortController();
    const cancelIdle = whenIdle(() => {
      // At most PALETTE_ATTEMPTS are tried in one pass; those are the ones shown as reading.
      setReading(new Set(pictures.slice(0, PALETTE_ATTEMPTS).map((picture) => picture.itemId)));
      void readPalettes(pictures, controller.signal).then(async (entries) => {
        setReading(NONE);
        if (controller.signal.aborted) return;
        for (const picture of pictures) tried.current.add(picture.itemId);
        if (entries.length > 0) await settle(saveItemPalettes(entries));
      });
    });
    return () => {
      cancelIdle();
      controller.abort();
    };
  }, [key, paused]);

  return reading;
}
