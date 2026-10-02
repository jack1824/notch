"use client";

import { useCallback, useMemo, useRef, useState } from "react";

// Changes the student has made that are still saving, laid over the saved state from the
// page's props. A change shows at once; when its action fails it is dropped, so the saved
// state shows again, and when it succeeds it stays until the page's refreshed props arrive (a
// new `epoch`, the view object), which carry it.
//
// Plain state rather than useOptimistic: an optimistic value lives only as long as its
// transition, and an action awaited inside a transition holds back every other transition
// until it ends, Next's navigations included, so a slow upload would freeze the Studio's
// links.

interface Entry<C> {
  id: number;
  change: C;
  saved: boolean;
}

export interface PendingChanges<T, C> {
  /** The saved state with every pending change applied, in order. */
  value: T;
  /** The changes still showing, oldest first. */
  changes: readonly C[];
  /** Shows a change at once; returns its id for `saved` or `failed`. */
  add: (change: C) => number;
  /** The change saved: it stays until the refreshed props arrive. `update` amends it (a saved id). */
  saved: (id: number, update?: (change: C) => C) => void;
  /** The change did not save: it goes, and the saved state shows again. */
  failed: (id: number) => void;
}

export function usePendingChanges<T, C>(
  base: T,
  epoch: unknown,
  apply: (value: T, change: C) => T,
): PendingChanges<T, C> {
  const [entries, setEntries] = useState<Entry<C>[]>([]);
  const [seenEpoch, setSeenEpoch] = useState(epoch);
  const nextId = useRef(0);

  // Fresh props carry every change saved so far: those leave the overlay.
  if (epoch !== seenEpoch) {
    setSeenEpoch(epoch);
    setEntries((current) => (current.some((entry) => entry.saved) ? current.filter((entry) => !entry.saved) : current));
  }

  const value = useMemo(() => entries.reduce((state, entry) => apply(state, entry.change), base), [entries, base, apply]);
  const changes = useMemo(() => entries.map((entry) => entry.change), [entries]);

  const add = useCallback((change: C) => {
    const id = ++nextId.current;
    setEntries((current) => [...current, { id, change, saved: false }]);
    return id;
  }, []);

  const saved = useCallback((id: number, update?: (change: C) => C) => {
    setEntries((current) =>
      current.map((entry) =>
        entry.id === id ? { ...entry, saved: true, change: update ? update(entry.change) : entry.change } : entry,
      ),
    );
  }, []);

  const failed = useCallback((id: number) => {
    setEntries((current) => current.filter((entry) => entry.id !== id));
  }, []);

  return { value, changes, add, saved, failed };
}
