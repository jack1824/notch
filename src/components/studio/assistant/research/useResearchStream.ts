"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { planTerms } from "@/lib/research/aliases";
import type { ReadProgress } from "@/lib/research/read";
import { parseEvents } from "@/lib/research/sse";
import type {
  PlaceCard,
  ResearchAnswer,
  ResearchEvent,
  ResearchPlan,
  ResearchSnapshot,
  Resource,
  ResourceDraft,
  Scope,
  SourceReport,
  YourItemCard,
} from "@/lib/research/types";

// The research panel's connection to POST /api/ai/research (the research judge report §5): the
// question goes out with fetch, the answer comes back as server-sent events read from the body,
// and each event moves the panel along: plan, sources, cards, pages read, the answer, places,
// done. A phone that switches apps drops the stream; the run carries on on the server, so the
// panel asks GET /api/ai/research/[runId] for the stored run every 2 s (and at once when the tab
// comes back) until it is done. Stop aborts the stream and asks the server to stop the run.
//
// A run outlives the panel: closing the drawer, switching to another Assistant tab or reloading
// unmounts it, while the server finishes and stores the run. The panel remembers the latest run
// per project and stage for the browser tab (sessionStorage) and opens it again from
// GET /api/ai/research/[runId] when it mounts, so a counted answer is never lost; "Asked here
// before" opens a stored run the same way.

export type Phase = "idle" | "starting" | "restoring" | "planning" | "searching" | "reading" | "writing" | "reconnecting" | "done" | "error";

export type DoneEvent = Extract<ResearchEvent, { type: "done" }>;

export interface ResearchState {
  phase: Phase;
  runId: string | null;
  question: string;
  scope: Scope;
  projectId: string | null;
  stage: string | null;
  stageLabel: string | null;
  plan: { restated: string; terms: string[]; clarify: ResearchPlan["clarify"]; by: ResearchPlan["by"] } | null;
  /** The sources the plan asked, for the Tape: answered / asked. */
  asked: { id: string; label: string }[];
  reports: SourceReport[];
  /** Cards as they stream in, before the final order. */
  drafts: ResourceDraft[];
  /** The final cards, R1..R24. */
  resources: Resource[];
  yours: YourItemCard[];
  reading: ReadProgress | null;
  passages: number | null;
  answer: ResearchAnswer | null;
  places: PlaceCard[];
  done: DoneEvent | null;
  /** A sentence when the run could not start or broke. */
  error: string | null;
  /** Whether trying again can help (not for "20 searches in the last hour"). */
  errorRetry: boolean;
}

export const INITIAL: ResearchState = {
  phase: "idle",
  runId: null,
  question: "",
  scope: "all",
  projectId: null,
  stage: null,
  stageLabel: null,
  plan: null,
  asked: [],
  reports: [],
  drafts: [],
  resources: [],
  yours: [],
  reading: null,
  passages: null,
  answer: null,
  places: [],
  done: null,
  error: null,
  errorRetry: true,
};

export type Action =
  | { type: "start"; question: string; scope: Scope; keep?: ResearchState }
  | { type: "event"; event: ResearchEvent }
  | { type: "snapshot"; snapshot: ResearchSnapshot }
  | { type: "reconnecting" }
  | { type: "restore"; runId: string; question: string }
  | { type: "failed"; message: string; retry?: boolean }
  | { type: "reset" };

const TRY_AGAIN = "That did not work. Try again.";

export function reduce(state: ResearchState, action: Action): ResearchState {
  switch (action.type) {
    case "start":
      // "Get the answer" keeps the run's cards and places while the answer is written.
      return action.keep
        ? { ...action.keep, phase: "writing", done: null, error: null }
        : { ...INITIAL, phase: "starting", question: action.question, scope: action.scope };
    case "reset":
      return INITIAL;
    case "restore":
      return { ...INITIAL, phase: "restoring", runId: action.runId, question: action.question };
    case "reconnecting":
      return state.phase === "done" ? state : { ...state, phase: "reconnecting" };
    case "failed":
      return { ...state, phase: "error", error: action.message, errorRetry: action.retry ?? true };
    case "snapshot": {
      const snap = action.snapshot;
      const outcome = snap.outcome;
      return {
        ...state,
        runId: snap.runId,
        question: snap.question,
        scope: snap.scope,
        projectId: snap.projectId,
        stage: snap.stage,
        stageLabel: snap.stageLabel ?? state.stageLabel,
        plan: snap.plan
          ? { restated: snap.plan.restated, terms: planTerms(snap.plan.mustTerms, snap.plan.expandTerms), clarify: snap.plan.clarify, by: snap.plan.by }
          : state.plan,
        reports: snap.sources.length > 0 ? snap.sources : state.reports,
        resources: snap.resources.length > 0 ? snap.resources : state.resources,
        answer: outcome?.written ?? state.answer,
        places: outcome?.places ?? state.places,
        yours: outcome?.yours ?? state.yours,
        phase: snap.status === "running" ? "reconnecting" : "done",
        done:
          snap.status === "running"
            ? null
            : {
                type: "done",
                status: snap.status,
                counted: snap.counted,
                summary: outcome?.summary ?? "",
                allowanceLeft: null,
                skipped: outcome?.skipped ?? null,
                notice: outcome?.notice ?? null,
              },
      };
    }
    case "event": {
      const event = action.event;
      switch (event.type) {
        case "run":
          return {
            ...state,
            runId: event.runId,
            question: event.question,
            scope: event.scope,
            projectId: event.projectId,
            stage: event.stage,
            stageLabel: event.stageLabel,
            phase: state.phase === "writing" ? "writing" : "planning",
          };
        case "plan":
          return { ...state, phase: "searching", plan: { restated: event.restated, terms: event.terms, clarify: event.clarify, by: event.by }, asked: event.sources };
        case "source":
          return { ...state, reports: [...state.reports.filter((report) => report.source !== event.report.source), event.report] };
        case "resources":
          if (event.op === "add") {
            const known = new Set(state.drafts.map((draft) => draft.ref));
            return { ...state, drafts: [...state.drafts, ...event.resources.filter((draft) => !known.has(draft.ref))] };
          }
          return { ...state, resources: event.resources };
        case "yours":
          return { ...state, yours: event.items };
        case "reading":
          return { ...state, phase: "reading", reading: { done: event.done, total: event.total, title: event.title, publisher: event.publisher } };
        case "queued":
          return state;
        case "writing":
          return { ...state, phase: "writing", passages: event.passages };
        case "answer":
          return { ...state, answer: event.answer };
        case "places":
          return { ...state, places: event.places };
        case "done":
          return { ...state, phase: "done", done: event };
        case "error":
          return { ...state, error: event.message };
      }
    }
  }
  return state;
}

const POLL_MS = 2_000;
const POLL_LIMIT_MS = 180_000;

// The latest run per project and stage, for this browser tab: { runId, question, at }.
const LAST_KEY = "notch-research-last:";
/** A run older than this is not opened again on its own (the student has moved on). */
export const LAST_RUN_MS = 12 * 60 * 60 * 1000;

interface LastRun {
  runId: string;
  question: string;
  at: number;
}

function lastKey(projectId: string, stage: string | null): string {
  return `${LAST_KEY}${projectId}:${stage ?? ""}`;
}

/** The run to open again when the panel mounts, or null. */
export function readLastRun(projectId: string, stage: string | null, now = Date.now()): LastRun | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(lastKey(projectId, stage)) ?? "null") as Partial<LastRun> | null;
    if (!value || typeof value.runId !== "string" || typeof value.at !== "number" || now - value.at > LAST_RUN_MS) return null;
    return { runId: value.runId, question: typeof value.question === "string" ? value.question : "", at: value.at };
  } catch {
    return null;
  }
}

function writeLastRun(projectId: string, stage: string | null, run: LastRun | null): void {
  try {
    if (run) window.sessionStorage.setItem(lastKey(projectId, stage), JSON.stringify(run));
    else window.sessionStorage.removeItem(lastKey(projectId, stage));
  } catch {
    // Private windows: the run is not reopened, and nothing else changes.
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    return typeof body.error === "string" && body.error ? body.error : TRY_AGAIN;
  } catch {
    return TRY_AGAIN;
  }
}

export interface ResearchStream {
  state: ResearchState;
  /** Starts a run. */
  start(question: string, scope: Scope): void;
  /** Opens a stored run of the student's ("Asked here before", or the last run on mount). */
  open(runId: string, question: string): void;
  /** "Get the answer" for the current run (resources only, or the answer did not work). */
  getAnswer(): void;
  /** Stops the run: nothing is counted. */
  stop(): void;
  /** Back to the empty question. */
  reset(): void;
}

export function useResearchStream(projectId: string, stage: string | null): ResearchStream {
  const [state, dispatch] = useReducer(reduce, INITIAL);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const controller = useRef<AbortController | null>(null);
  const polling = useRef<{ timer: ReturnType<typeof setTimeout> | null; until: number } | null>(null);

  const stopPolling = useCallback(() => {
    if (polling.current?.timer) clearTimeout(polling.current.timer);
    polling.current = null;
  }, []);

  const poll = useCallback(
    async (runId: string) => {
      if (polling.current?.timer) clearTimeout(polling.current.timer);
      polling.current ??= { timer: null, until: Date.now() + POLL_LIMIT_MS };
      try {
        const response = await fetch(`/api/ai/research/${encodeURIComponent(runId)}`, { cache: "no-store" });
        if (response.ok) {
          const snapshot = (await response.json()) as ResearchSnapshot;
          dispatch({ type: "snapshot", snapshot });
          if (snapshot.status !== "running") {
            stopPolling();
            return;
          }
        } else if (response.status === 404) {
          stopPolling();
          dispatch({ type: "failed", message: await readError(response) });
          return;
        }
      } catch {
        // Offline for a moment: try again on the next tick.
      }
      if (!polling.current) return;
      if (Date.now() > polling.current.until) {
        stopPolling();
        dispatch({ type: "failed", message: TRY_AGAIN });
        return;
      }
      polling.current.timer = setTimeout(() => void poll(runId), POLL_MS);
    },
    [stopPolling],
  );

  const run = useCallback(
    async (body: Record<string, unknown>) => {
      controller.current?.abort();
      stopPolling();
      const ours = new AbortController();
      controller.current = ours;
      let response: Response;
      try {
        response = await fetch("/api/ai/research", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
          body: JSON.stringify(body),
          signal: ours.signal,
          cache: "no-store",
        });
      } catch {
        if (!ours.signal.aborted) dispatch({ type: "failed", message: TRY_AGAIN });
        return;
      }
      if (!response.ok || !response.body || !(response.headers.get("content-type") ?? "").includes("text/event-stream")) {
        // 429: the hour's searches are used; trying again at once is refused again.
        dispatch({ type: "failed", message: await readError(response), retry: response.status !== 429 });
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parsed = parseEvents(buffer);
          buffer = parsed.rest;
          for (const event of parsed.events) {
            dispatch({ type: "event", event });
            if (event.type === "done") finished = true;
          }
        }
      } catch {
        // The stream broke (the phone switched apps, the network dropped): the snapshot path catches up.
      }
      if (ours.signal.aborted || finished) return;
      const runId = stateRef.current.runId;
      if (runId) {
        dispatch({ type: "reconnecting" });
        void poll(runId);
      } else {
        dispatch({ type: "failed", message: TRY_AGAIN });
      }
    },
    [poll, stopPolling],
  );

  // Back on the tab while a stream had dropped: ask for the stored run at once.
  useEffect(() => {
    const onVisible = () => {
      const current = stateRef.current;
      if (document.visibilityState === "visible" && current.phase === "reconnecting" && current.runId) void poll(current.runId);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [poll]);

  // Leaving the panel ends the stream; a run past its answer call still finishes on the server.
  useEffect(
    () => () => {
      controller.current?.abort();
      stopPolling();
    },
    [stopPolling],
  );

  // The latest run, remembered for this tab so the panel can open it again.
  useEffect(() => {
    if (state.runId && state.question) writeLastRun(projectId, stage, { runId: state.runId, question: state.question, at: Date.now() });
  }, [projectId, stage, state.runId, state.question]);

  const open = useCallback(
    (runId: string, question: string) => {
      controller.current?.abort();
      stopPolling();
      dispatch({ type: "restore", runId, question });
      void (async () => {
        try {
          const response = await fetch(`/api/ai/research/${encodeURIComponent(runId)}`, { cache: "no-store" });
          if (!response.ok) throw new Error(String(response.status));
          const snapshot = (await response.json()) as ResearchSnapshot;
          dispatch({ type: "snapshot", snapshot });
          if (snapshot.status === "running") void poll(runId);
        } catch {
          // Gone (another student's, removed) or offline: back to the question, quietly.
          writeLastRun(projectId, stage, null);
          dispatch({ type: "reset" });
        }
      })();
    },
    [poll, stopPolling, projectId, stage],
  );

  // Opening the panel again (the drawer closed, another tab, a reload): the latest run comes back.
  useEffect(() => {
    const last = readLastRun(projectId, stage);
    if (last && stateRef.current.phase === "idle") open(last.runId, last.question);
  }, [projectId, stage, open]);

  const start = useCallback(
    (question: string, scope: Scope) => {
      // A run of this tab still going is replaced by the new question (other tabs wait for it).
      const replaces = stateRef.current.runId;
      dispatch({ type: "start", question, scope });
      void run({ question, scope, projectId, stage, answerFor: null, replaces });
    },
    [projectId, stage, run],
  );

  const getAnswer = useCallback(() => {
    const current = stateRef.current;
    if (!current.runId) return;
    dispatch({ type: "start", question: current.question, scope: current.scope, keep: current });
    void run({ question: current.question, scope: current.scope, projectId, stage, answerFor: current.runId, replaces: current.runId });
  }, [projectId, stage, run]);

  const stop = useCallback(() => {
    const runId = stateRef.current.runId;
    controller.current?.abort();
    stopPolling();
    if (runId) void fetch(`/api/ai/research/${encodeURIComponent(runId)}`, { method: "DELETE" }).catch(() => undefined);
    dispatch({ type: "event", event: { type: "done", status: "stopped", counted: false, summary: "", allowanceLeft: null, skipped: null, notice: null } });
  }, [stopPolling]);

  const reset = useCallback(() => {
    controller.current?.abort();
    stopPolling();
    writeLastRun(projectId, stage, null);
    dispatch({ type: "reset" });
  }, [stopPolling, projectId, stage]);

  return { state, start, open, getAnswer, stop, reset };
}
