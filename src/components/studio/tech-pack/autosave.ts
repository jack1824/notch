// The tech pack builder's autosave: edits save once they pause, one save at a time, and
// each save sends the latest value it was given, so a slow save never lands after a newer
// one and never sends a stale pack. A failed save stays pending: the next edit, or flush()
// (the connection is back, the student asks again, the page is hidden or the builder goes)
// sends it again, and pending() tells the builder to warn before the page unloads. No React
// here; the builder owns one and hands it each edit.

export type SaveState = "idle" | "saving" | "saved" | "failed";

export type SaveResult = { ok: true } | { ok: false; error: string };

export interface AutosaveOptions<T> {
  /** How long edits pause, in ms, before the save goes. */
  delay: number;
  /** Sends a value. A rejection counts as a failure with `fallbackError`. */
  save: (value: T) => Promise<SaveResult>;
  onState: (state: SaveState) => void;
  /** A save failed: the sentence to show. */
  onError: (error: string) => void;
  /** What a save that threw (the network, the server) says. */
  fallbackError: string;
}

export interface Autosave<T> {
  /** The value changed: save it once edits pause, or at once with `now`. */
  changed(value: T, now?: boolean): void;
  /** Sends a pending save now: the connection is back, the page is being hidden, or the builder is going. */
  flush(): void;
  /** Some change has not reached the store yet: it waits, is being sent, or failed. */
  pending(): boolean;
}

export function createAutosave<T>({ delay, save, onState, onError, fallbackError }: AutosaveOptions<T>): Autosave<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let latest: T | undefined;
  /** `latest` has not been saved yet. */
  let dirty = false;
  let saving = false;

  function clearTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function send() {
    clearTimer();
    if (!dirty || saving) return;
    dirty = false;
    saving = true;
    onState("saving");
    let request: Promise<SaveResult>;
    try {
      request = save(latest as T);
    } catch {
      request = Promise.reject(new Error("save threw"));
    }
    request
      .catch((): SaveResult => ({ ok: false, error: fallbackError }))
      .then((result) => {
        saving = false;
        if (!result.ok) {
          dirty = true;
          onState("failed");
          onError(result.error);
          return;
        }
        // Edits came in while this one was saving. Their pause is over unless a timer still
        // runs: then the timer sends them.
        if (dirty) {
          if (timer === null) send();
          return;
        }
        onState("saved");
      });
  }

  return {
    changed(value, now = false) {
      latest = value;
      dirty = true;
      onState("saving");
      clearTimer();
      if (now) send();
      else timer = setTimeout(send, delay);
    },
    flush: send,
    pending: () => dirty || saving,
  };
}
