"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

// The Range Critic notes a student has dismissed, per project, in this browser (a per-viewer
// convenience: nothing else reads it). The engine gives each finding a stable id (RangeFlag.id
// in src/lib/range/checks.ts), and a finding that spreads to another look gets a new one, so it
// comes back. Read through useSyncExternalStore with an empty server snapshot, so the server
// render and hydration agree; storage that throws (a private window, blocked site data) reads
// as nothing dismissed.

const listeners = new Set<() => void>();

const keyOf = (projectId: string) => `notch:range-dismissed:${projectId}`;

function read(projectId: string): string {
  try {
    return window.localStorage.getItem(keyOf(projectId)) ?? "[]";
  } catch {
    return "[]";
  }
}

function write(projectId: string, ids: readonly string[]): void {
  try {
    if (ids.length === 0) window.localStorage.removeItem(keyOf(projectId));
    else window.localStorage.setItem(keyOf(projectId), JSON.stringify(ids));
  } catch {
    // Nothing kept: the note simply shows again next time.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function parse(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function useDismissed(projectId: string) {
  const raw = useSyncExternalStore(
    subscribe,
    () => read(projectId),
    () => "[]",
  );
  const ids = useMemo(() => parse(raw), [raw]);
  const dismiss = useCallback((id: string) => write(projectId, [...new Set([...parse(read(projectId)), id])]), [projectId]);
  const restoreAll = useCallback(() => write(projectId, []), [projectId]);
  return { ids, dismiss, restoreAll };
}
