import { CircleAlert } from "lucide-react";
import type { SaveState } from "@/components/studio/tech-pack/autosave";
import { cx } from "@/lib/cx";

// The autosave line, as the tech pack builder shows it: "Saving" while a change is on its way,
// "Saved" once the store has it, "Not saved" with an icon when it failed (a toast says why, and
// the next change tries again). A polite status, so a screen reader hears it without losing
// its place.

const LINE: Record<SaveState, string> = { idle: "", saving: "Saving", saved: "Saved", failed: "Not saved" };

export function SaveStatus({ state, className }: { state: SaveState; className?: string }) {
  return (
    <p
      role="status"
      className={cx(
        "flex min-h-5 items-center gap-1.5 text-13 whitespace-nowrap",
        state === "failed" ? "font-semibold text-ink" : "text-chalk",
        className,
      )}
    >
      {state === "failed" ? <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" /> : null}
      {LINE[state]}
    </p>
  );
}
