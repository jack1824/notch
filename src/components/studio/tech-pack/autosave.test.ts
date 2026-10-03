import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAutosave, type SaveResult, type SaveState } from "./autosave";

/** A save the test resolves by hand, recording the value each call sent. */
function harness() {
  const sent: number[] = [];
  const replies: ((result: SaveResult) => void)[] = [];
  const states: SaveState[] = [];
  const errors: string[] = [];
  const autosave = createAutosave<number>({
    delay: 600,
    save: (value) => {
      sent.push(value);
      return new Promise<SaveResult>((resolve) => replies.push(resolve));
    },
    onState: (state) => states.push(state),
    onError: (error) => errors.push(error),
    fallbackError: "That did not save.",
  });
  return {
    autosave,
    sent,
    states,
    errors,
    edit(next: number, now = false) {
      autosave.changed(next, now);
    },
    async reply(result: SaveResult) {
      replies.shift()?.(result);
      await vi.advanceTimersByTimeAsync(0);
    },
    last: () => states[states.length - 1],
  };
}

describe("createAutosave", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("saves the latest value once edits pause, and says Saved only after it saved", async () => {
    const h = harness();
    h.edit(1);
    await vi.advanceTimersByTimeAsync(300);
    h.edit(2);
    await vi.advanceTimersByTimeAsync(599);
    expect(h.sent).toEqual([]);
    expect(h.last()).toBe("saving");
    await vi.advanceTimersByTimeAsync(1);
    expect(h.sent).toEqual([2]);
    expect(h.last()).toBe("saving");
    await h.reply({ ok: true });
    expect(h.last()).toBe("saved");
  });

  it("saves at once when asked", () => {
    const h = harness();
    h.edit(7, true);
    expect(h.sent).toEqual([7]);
  });

  it("sends one save at a time, then the edits made while it ran", async () => {
    const h = harness();
    h.edit(1, true);
    h.edit(2);
    await vi.advanceTimersByTimeAsync(600);
    // The first save is still out: the second waits for it.
    expect(h.sent).toEqual([1]);
    h.edit(3);
    await h.reply({ ok: true });
    // Their pause is not over yet: nothing goes, and the line still says Saving.
    expect(h.sent).toEqual([1]);
    expect(h.last()).toBe("saving");
    await vi.advanceTimersByTimeAsync(600);
    expect(h.sent).toEqual([1, 3]);
    await h.reply({ ok: true });
    expect(h.last()).toBe("saved");
  });

  it("sends edits whose pause ended during a save as soon as it returns", async () => {
    const h = harness();
    h.edit(1, true);
    h.edit(2);
    await vi.advanceTimersByTimeAsync(600);
    await h.reply({ ok: true });
    expect(h.sent).toEqual([1, 2]);
  });

  it("reports a failure and keeps the change pending for the next edit or a flush", async () => {
    const h = harness();
    h.edit(1, true);
    await h.reply({ ok: false, error: "Something in that change was not valid." });
    expect(h.last()).toBe("failed");
    expect(h.errors).toEqual(["Something in that change was not valid."]);
    // Nothing retries on its own.
    await vi.advanceTimersByTimeAsync(5000);
    expect(h.sent).toEqual([1]);
    // Leaving the page sends it again.
    h.autosave.flush();
    expect(h.sent).toEqual([1, 1]);
    expect(h.last()).toBe("saving");
  });

  it("treats a save that throws as a failure", async () => {
    const h = harness();
    const autosave = createAutosave<number>({
      delay: 600,
      save: () => Promise.reject(new Error("offline")),
      onState: (state) => h.states.push(state),
      onError: (error) => h.errors.push(error),
      fallbackError: "That did not save.",
    });
    autosave.changed(1, true);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.last()).toBe("failed");
    expect(h.errors).toEqual(["That did not save."]);
  });

  it("flush sends a pending edit now and does nothing when all is saved", async () => {
    const h = harness();
    h.autosave.flush();
    expect(h.sent).toEqual([]);
    h.edit(4);
    h.autosave.flush();
    expect(h.sent).toEqual([4]);
    // The edit's timer was cleared with it.
    await vi.advanceTimersByTimeAsync(600);
    expect(h.sent).toEqual([4]);
  });

  it("says a change is pending until the store has it, including after a failure", async () => {
    const h = harness();
    expect(h.autosave.pending()).toBe(false);
    h.edit(1);
    expect(h.autosave.pending()).toBe(true);
    await vi.advanceTimersByTimeAsync(600);
    expect(h.autosave.pending()).toBe(true);
    await h.reply({ ok: false, error: "That did not save." });
    expect(h.autosave.pending()).toBe(true);
    // The connection is back: a flush sends it again, and it lands.
    h.autosave.flush();
    expect(h.sent).toEqual([1, 1]);
    await h.reply({ ok: true });
    expect(h.autosave.pending()).toBe(false);
    expect(h.last()).toBe("saved");
  });
});
