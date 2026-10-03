"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { restoreBackground, saveCutout } from "@/app/studio/tools/portfolio-generator/actions";
import { useToast } from "@/components/ui/Toast";
import type { CutoutModel } from "@/lib/cutout/assets";
import { CutoutClient, cutoutUnsupported, type CutoutStatus } from "@/lib/cutout/client";
import { cutoutFailureCopy, cutoutFailureKindOf, type CutoutFailureKind } from "@/lib/cutout/failure";
import { browserCutoutModel } from "@/lib/cutout/model";
import { DEFAULT_INFERENCE_MS, type CutoutStep } from "@/lib/cutout/progress";
import { settle } from "@/lib/saving";
import type { BookItem } from "./model";

// Background removal in the Swatchbook (docs/plans/round3/m7.md, Part B; DECISIONS M7): the
// browser removes a photo's background in a worker (src/lib/cutout), then saveCutout keeps
// the transparent copy as the picture's cut-out (items.cutout_path), which the portfolio's
// surfaces show in place of the photo. "Restore background" takes it away again.
//
// One client for the page, so the tool loads once and photos queue behind each other; each
// photo's state is kept here by item id, so a job carries on while the student looks at
// another card. A finished cut-out shows from its object URL until the refreshed data brings
// the saved one, then the URL is freed; a restore shows the photo at once in the same way.
//
// Per-viewer conveniences in localStorage (wrapped, never relied on): whether this browser
// has loaded the tool before (the first-time download note) and how long the model took
// last time (to pace the progress tape).
//
// The portfolio generator's files pane runs the same hook over its pictures (several at a
// time, GeneratorFiles), with its own names and without a toast for each success: its status
// line counts them instead.

export type CutoutJobState =
  | { phase: "queued" }
  | { phase: "model"; bytes: number; loaded: number; cached: boolean }
  | { phase: "step"; step: CutoutStep; at: number }
  | { phase: "saving" }
  | { phase: "restoring" }
  | { phase: "failed"; kind: CutoutFailureKind; message: string; canRetry: boolean };

/** A cut-out shown before the data has it (an object URL), or a restore not yet in the data (null). */
interface Override {
  /** What to show: the new cut-out, or null for the photo. */
  shown: string | null;
  /** The saved address the data will carry, to know when to let go. */
  saved: string | null;
}

const READY_KEY = "notch-cutout-ready";
const TIMING_KEY = "notch-cutout-ms";

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // A private window or blocked storage: the note shows again next time.
  }
}

/** What the hook needs of a picture: its stored photo and its saved cut-out. */
export interface CutoutTarget {
  id: string;
  /** The stored photo, or null for an item without one. */
  imageSrc: string | null;
  cutoutSrc?: string | null;
  /** Still being saved: nothing to cut yet. */
  saving?: boolean;
}

export interface CutoutOptions<T> {
  /** The picture's name in a failure toast ("The background of {name} was not removed."). */
  nameOf: (item: T) => string;
  /** Toast each removal and restore that works (default true); a failure always toasts. */
  announce?: boolean;
}

export interface CutoutControls<T extends CutoutTarget = BookItem> {
  /** The model this browser runs, for the first-time download size. */
  model: CutoutModel;
  /** This browser has loaded the tool before (its files are in the cache). */
  ready: boolean;
  /** Why this browser cannot remove backgrounds (the sentence to show), or null. */
  unsupported: string | null;
  /** The last measured model time, to pace the tape. */
  expectedMs: number;
  jobOf: (id: string) => CutoutJobState | undefined;
  /** The cut-out to show for an item: the saved one, a fresh one, or null. */
  cutoutOf: (item: T) => string | null;
  remove: (item: T) => void;
  stop: (item: T) => void;
  restore: (item: T) => void;
  dismiss: (item: T) => void;
}

export function useCutouts<T extends CutoutTarget>(items: readonly T[], { nameOf, announce = true }: CutoutOptions<T>): CutoutControls<T> {
  const { toast } = useToast();
  const client = useRef<CutoutClient | null>(null);
  const controllers = useRef(new Map<string, AbortController>());
  // The desktop model until the browser is known (the server cannot tell), so the first
  // render matches the server's.
  const [model, setModel] = useState<CutoutModel>("isnet_fp16");
  const [jobs, setJobs] = useState<Record<string, CutoutJobState>>({});
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [ready, setReady] = useState(false);
  const [expectedMs, setExpectedMs] = useState(DEFAULT_INFERENCE_MS);
  const [unsupported, setUnsupported] = useState<string | null>(null);

  // Read once in the browser: storage and the browser's features are not there on the server.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only facts, read after hydration
    setReady(readStorage(READY_KEY) === "1");
    setModel(browserCutoutModel());
    const measured = Number(readStorage(TIMING_KEY));
    if (Number.isFinite(measured) && measured > 0) setExpectedMs(measured);
    if (cutoutUnsupported()) setUnsupported(cutoutFailureCopy("unsupported").message);
  }, []);

  // Once the refreshed data carries a change, the data takes over and the object URL goes.
  const carried = Object.entries(overrides).filter(([id, override]) => {
    const item = items.find((candidate) => candidate.id === id);
    return !item || (item.cutoutSrc ?? null) === override.saved;
  });
  if (carried.length > 0) {
    setOverrides((current) => {
      const next = { ...current };
      for (const [id] of carried) delete next[id];
      return next;
    });
  }
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const live = new Set(Object.values(overrides).map((override) => override.shown));
    for (const url of urls.current) {
      if (live.has(url)) continue;
      URL.revokeObjectURL(url);
      urls.current.delete(url);
    }
  }, [overrides]);

  useEffect(() => {
    const live = urls.current;
    const running = controllers.current;
    return () => {
      running.forEach((controller) => controller.abort());
      client.current?.dispose();
      client.current = null;
      live.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const setJob = useCallback((id: string, state: CutoutJobState | null) => {
    setJobs((current) => {
      if (state === null) {
        if (!(id in current)) return current;
        const next = { ...current };
        delete next[id];
        return next;
      }
      return { ...current, [id]: state };
    });
  }, []);

  function failed(item: T, kind: CutoutFailureKind, message?: string) {
    const copy = cutoutFailureCopy(kind);
    setJob(item.id, { phase: "failed", kind, message: message ?? copy.message, canRetry: copy.canRetry });
    toast({ title: `The background of ${nameOf(item)} was not removed.`, description: message ?? copy.message });
  }

  async function remove(item: T) {
    if (!item.imageSrc || item.saving || controllers.current.has(item.id)) return;
    const missing = cutoutUnsupported();
    if (missing) {
      failed(item, "unsupported");
      return;
    }
    client.current ??= new CutoutClient(model);
    const controller = new AbortController();
    controllers.current.set(item.id, controller);
    setJob(item.id, { phase: "queued" });
    const onStatus = (status: CutoutStatus) => {
      if (status.phase === "model") {
        setJob(item.id, { phase: "model", bytes: status.bytes, loaded: status.loaded, cached: status.cached });
      } else {
        if (status.step === "decode" || status.step === "inference") {
          // The tool is loaded: the first-time note is not needed again in this browser.
          writeStorage(READY_KEY, "1");
          setReady(true);
        }
        setJob(item.id, { phase: "step", step: status.step, at: status.at });
      }
    };
    let blob: Blob;
    try {
      const cutout = await client.current.cut(item.imageSrc, onStatus, controller.signal);
      blob = cutout.blob;
      if (cutout.inferenceMs > 0) {
        setExpectedMs(cutout.inferenceMs);
        writeStorage(TIMING_KEY, String(cutout.inferenceMs));
      }
    } catch (error) {
      controllers.current.delete(item.id);
      if (controller.signal.aborted) {
        setJob(item.id, null);
        return;
      }
      failed(item, cutoutFailureKindOf(error));
      return;
    }
    controllers.current.delete(item.id);
    if (controller.signal.aborted) {
      setJob(item.id, null);
      return;
    }
    setJob(item.id, { phase: "saving" });
    const form = new FormData();
    const type = blob.type === "image/webp" ? "image/webp" : "image/png";
    form.set("file", new File([blob], type === "image/webp" ? "cutout.webp" : "cutout.png", { type }));
    const result = await settle(saveCutout(item.id, form));
    if (!result.ok) {
      setJob(item.id, { phase: "failed", kind: "failed", message: result.error, canRetry: true });
      toast({ title: `The background of ${nameOf(item)} was not removed.`, description: result.error });
      return;
    }
    const url = URL.createObjectURL(blob);
    urls.current.add(url);
    setOverrides((current) => ({ ...current, [item.id]: { shown: url, saved: result.value.cutoutSrc } }));
    setJob(item.id, null);
    if (announce) toast({ title: "Background removed", description: "Your portfolio pages and PDFs show it without the background." });
  }

  function stop(item: T) {
    controllers.current.get(item.id)?.abort();
    controllers.current.delete(item.id);
    setJob(item.id, null);
  }

  async function restore(item: T) {
    if (jobs[item.id]) return;
    setJob(item.id, { phase: "restoring" });
    const result = await settle(restoreBackground(item.id));
    setJob(item.id, null);
    if (!result.ok) {
      toast({ title: result.error });
      return;
    }
    setOverrides((current) => ({ ...current, [item.id]: { shown: null, saved: null } }));
    if (announce) toast({ title: "Background restored" });
  }

  return {
    model,
    ready,
    unsupported,
    expectedMs,
    jobOf: (id) => jobs[id],
    cutoutOf: (item) => (item.id in overrides ? overrides[item.id].shown : (item.cutoutSrc ?? null)),
    remove: (item) => void remove(item),
    stop,
    restore: (item) => void restore(item),
    dismiss: (item) => setJob(item.id, null),
  };
}
