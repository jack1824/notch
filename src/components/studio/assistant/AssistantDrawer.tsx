"use client";

import { Dialog } from "radix-ui";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { XL, useMediaQuery } from "@/components/studio/swatchbook/useMediaQuery";
import type { MockJuryFeedbackOutput, MockJuryOutput } from "@/lib/ai/capabilities/mock-jury";
import type { CapabilityId } from "@/lib/ai/types";
import type { AllowanceView, AssistantReply } from "@/lib/ai-server/reply";
import { cx } from "@/lib/cx";
import { AssistantPanel, type RunState, type WritingOptions } from "./AssistantPanel";
import { CAPABILITY_COPY, stageCapabilities } from "./capabilities";
import { ALLOWANCE_EVENT, allowanceFromEvent, callAssistant, fetchAllowance, type AssistantPath } from "./client";
import { MockJuryPractice, type PracticeSessionState } from "./MockJuryPractice";

// The Assistant drawer of a Workbench stage (docs/SCREENS.md §13; Assistant.dc.html; N1 and
// N3): the stage's capabilities, each run through its route (src/app/api/ai/<capability>), and
// their results as cards the student accepts or dismisses. At 1280 and up it sits in the page
// beside the stage panel, 380 wide, in the right column's place; below that it is a dialog, a
// panel from the right on tablets and a bottom sheet on phones. Its state lives here, so
// closing and reopening it, or switching tabs, keeps every result of the page's session; each
// result belongs to the stage it was made in. A practice jury opens over the page
// (MockJuryPractice) and keeps its answers too. The range critic and the technical check
// read the project's saved range plan, tech pack or repeat; their own tools offer them too.
// When an action elsewhere on the page uses the allowance, the header follows it
// ('notch:ai-allowance', client.ts).

export interface AssistantDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  projectTitle: string;
  stage: { key: string; label: string };
  stages: { key: string; label: string }[];
  className?: string;
}

const IDLE: RunState = { status: "idle" };

const PATHS: Partial<Record<CapabilityId, AssistantPath>> = {
  writing: "writing",
  brief_decoder: "brief_decoder",
  mock_jury: "mock_jury",
  provocations: "provocations",
  range_critic: "range_critic",
  technical_checker: "technical_checker",
};

/** Failures where trying again can help (not "off", not the allowance, not a missing brief). */
function retryable(reply: Extract<AssistantReply<unknown>, { ok: false }>): boolean {
  return !["off", "allowance_used", "needs_input", "not_found", "forbidden", "bad_request", "invalid_input"].includes(reply.failure);
}

export function AssistantDrawer({ open, onOpenChange, projectId, projectTitle, stage, stages, className }: AssistantDrawerProps) {
  const inline = useMediaQuery(XL, false);
  const capabilities = useMemo(() => stageCapabilities(stage.key), [stage.key]);
  // ?assistant=<capability> (from /studio/workbench/<id>/mock-jury, or a link to a capability):
  // the drawer opens on it once, with the page, when the stage offers it.
  const asked = useSearchParams().get("assistant");
  const askedCapability = capabilities.find((candidate) => candidate === asked) ?? null;
  const [chosen, setChosen] = useState<Record<string, CapabilityId>>(() => (askedCapability ? { [stage.key]: askedCapability } : {}));
  const selected = chosen[stage.key] && capabilities.includes(chosen[stage.key]) ? chosen[stage.key] : capabilities[0];
  const [runs, setRuns] = useState<Record<string, RunState>>({});
  const [allowance, setAllowance] = useState<AllowanceView | null>(null);
  const [writing, setWriting] = useState<WritingOptions>({ target: "concept_note", tone: "plain", request: "" });
  const [focus, setFocus] = useState("");
  const [practice, setPractice] = useState<PracticeSessionState | null>(null);
  const [practiceOpen, setPracticeOpen] = useState(false);

  // The address drops ?assistant= once read, so a reload opens the page as usual.
  const openAsked = useRef(askedCapability !== null);
  useEffect(() => {
    if (!openAsked.current) return;
    openAsked.current = false;
    const url = new URL(window.location.href);
    url.searchParams.delete("assistant");
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    onOpenChange(true);
  }, [onOpenChange]);

  const asideRef = useRef<HTMLElement>(null);
  // Focus: opening moves it into the drawer (to the selected tab in the page; Radix moves it
  // in the dialog), and closing returns it to whatever opened the drawer, else to the stage's
  // Assistant button (a click does not focus a button in every browser).
  const opener = useRef<HTMLElement | null>(null);
  const rememberOpener = useCallback(() => {
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
  }, []);
  const restoreFocus = useCallback(() => {
    const target = opener.current?.isConnected ? opener.current : document.querySelector<HTMLElement>("[data-assistant-opener]");
    opener.current = null;
    target?.focus();
  }, []);
  const wasOpen = useRef(open);
  useEffect(() => {
    const opened = open && !wasOpen.current;
    const closed = !open && wasOpen.current;
    wasOpen.current = open;
    if (!inline) return;
    if (opened) {
      rememberOpener();
      window.requestAnimationFrame(() => asideRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus());
    } else if (closed) {
      restoreFocus();
    }
  }, [open, inline, rememberOpener, restoreFocus]);

  /** Focus a control in the drawer (the selected tab when it is not there), after the next paint. */
  const focusInDrawer = useCallback((selector: string) => {
    window.requestAnimationFrame(() => {
      const root = document.querySelector<HTMLElement>("[data-assistant-drawer]");
      (root?.querySelector<HTMLElement>(selector) ?? root?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]'))?.focus({ preventScroll: true });
    });
  }, []);

  const key = useCallback((capability: CapabilityId) => `${stage.key}:${capability}`, [stage.key]);
  const runOf = (capability: CapabilityId) => runs[key(capability)] ?? IDLE;

  // The pressed action button gives way to "Working on it", then to the result or the reason
  // there is none: focus would fall to the page, out of the drawer (and out of reach of its
  // Escape). It moves to the panel that now holds the answer instead, only when it was lost.
  const status = runOf(selected).status;
  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active !== document.body && active.isConnected) return;
      document.querySelector<HTMLElement>("[data-assistant-drawer] [role='tabpanel']")?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [status, open]);

  // In the page, Escape closes the drawer from inside it (the aside's onKeyDown); and when focus
  // has fallen to the page anyway (a click on empty space), from there too.
  useEffect(() => {
    if (!open || !inline || practiceOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.activeElement && document.activeElement !== document.body) return;
      onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, inline, practiceOpen, onOpenChange]);
  const setRun = useCallback((runKey: string, state: RunState) => setRuns((current) => ({ ...current, [runKey]: state })), []);

  // The allowance, each time the drawer opens; every reply carries it fresh too.
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void fetchAllowance(controller.signal).then((value) => {
      if (value) setAllowance(value);
    });
    return () => controller.abort();
  }, [open]);

  // An action elsewhere on the page (a research answer, the Range Critic, a palette chore) used
  // one of the month's actions: the header's count follows at once.
  useEffect(() => {
    const onAllowance = (event: Event) => setAllowance((current) => allowanceFromEvent(current, (event as CustomEvent).detail));
    window.addEventListener(ALLOWANCE_EVENT, onAllowance);
    return () => window.removeEventListener(ALLOWANCE_EVENT, onAllowance);
  }, []);

  const noteLabel = useCallback(
    (kind: string, ref: string) => {
      if (kind === "stage") return stages.find((candidate) => candidate.key === ref)?.label ?? "Your notes";
      if (kind === "profile") return "Your profile";
      if (kind === "project") return "Project description";
      return "Your note";
    },
    [stages],
  );

  function bodyFor(capability: CapabilityId, fresh: boolean): unknown {
    const base = { projectId, stage: stage.key };
    switch (capability) {
      case "writing":
        return { ...base, target: writing.target, tone: writing.tone, request: writing.request.trim() || null };
      case "mock_jury":
        return { ...base, mode: "questions", fresh };
      case "provocations":
        return { ...base, focus: focus.trim() || null };
      case "range_critic":
        return { ...base, request: null };
      default:
        return base;
    }
  }

  /** fresh: a new practice session asked for on purpose, never today's session from the cache. */
  async function run(capability: CapabilityId, fresh = false) {
    const path = PATHS[capability];
    if (!path || !CAPABILITY_COPY[capability].ready) return;
    const runKey = key(capability);
    setRun(runKey, { status: "working" });
    const reply = await callAssistant<unknown>(path, bodyFor(capability, fresh));
    if (reply.allowance) setAllowance(reply.allowance);
    if (!reply.ok) {
      setRun(runKey, { status: "problem", message: reply.message, retry: retryable(reply), again: reply.failure === "needs_input" });
      return;
    }
    if (capability === "mock_jury") {
      const output = reply.output as MockJuryOutput;
      setRun(runKey, IDLE);
      if (!reply.actionId) {
        setRun(runKey, { status: "problem", message: "That did not work. Try again.", retry: true });
        return;
      }
      // The same session again (today's, from the cache: after a reload, or asked twice) keeps
      // the answers already typed in this page.
      const actionId = reply.actionId;
      setPractice((current) =>
        current && current.actionId === actionId
          ? { ...current, cached: reply.cached }
          : { actionId, questions: output.questions, answers: {}, feedback: {}, current: 0, cached: reply.cached },
      );
      setPracticeOpen(true);
      return;
    }
    setRun(runKey, { status: "done", output: reply.output, actionId: reply.actionId, cached: reply.cached });
  }

  async function feedback(question: number) {
    if (!practice) return;
    const answer = practice.answers[question]?.trim();
    if (!answer) return;
    const sessionId = practice.actionId;
    const update = (state: PracticeSessionState["feedback"][number]) =>
      setPractice((current) => (current && current.actionId === sessionId ? { ...current, feedback: { ...current.feedback, [question]: state } } : current));
    update({ status: "working" });
    const reply = await callAssistant<MockJuryFeedbackOutput>("mock_jury", {
      mode: "feedback",
      projectId,
      stage: stage.key,
      sessionId,
      question,
      answer,
    });
    if (reply.allowance) setAllowance(reply.allowance);
    update(reply.ok ? { status: "done", output: reply.output, actionId: reply.actionId } : { status: "problem", message: reply.message, retry: retryable(reply) });
  }

  const panelProps = {
    projectId,
    stage,
    stages,
    capabilities,
    selected,
    onSelect: (capability: CapabilityId) => setChosen((current) => ({ ...current, [stage.key]: capability })),
    allowance,
    runOf,
    onRun: (capability: CapabilityId) => void run(capability),
    onDismiss: (capability: CapabilityId) => setRun(key(capability), IDLE),
    writing,
    onWritingChange: setWriting,
    focus,
    onFocusChange: setFocus,
    practice: selected === "mock_jury" ? practice : null,
    onOpenPractice: () => setPracticeOpen(true),
    onNewPractice: () => void run("mock_jury", true),
    noteLabel,
    onClose: () => onOpenChange(false),
  };

  const practiceLayer = practice ? (
    <MockJuryPractice
      open={practiceOpen}
      onOpenChange={setPracticeOpen}
      onClosed={() => focusInDrawer("[data-practice-opener]")}
      projectTitle={projectTitle}
      session={practice}
      onChange={setPractice}
      onFeedback={(question) => void feedback(question)}
    />
  ) : null;

  if (inline) {
    return (
      <>
        {open ? (
          // As tall as the stage panel beside it (Assistant.dc.html: the two share the row), and
          // never shorter than 600: the content is laid over the box, so a long result scrolls
          // inside the drawer, its confirm footer pinned to the bottom, instead of growing the row.
          // It ends 72px up, like the column it replaces, clear of the floating capture button.
          <aside
            ref={asideRef}
            aria-label="Assistant"
            data-assistant-drawer
            onKeyDown={(event) => {
              if (event.key === "Escape" && !event.defaultPrevented) onOpenChange(false);
            }}
            className={cx("relative mb-18 min-h-[600px] w-[380px] shrink-0 border border-line bg-card animate-rise-in", className)}
          >
            <div className="absolute inset-0 flex flex-col p-4.5">
              <AssistantPanel {...panelProps} title={({ className: titleClass, children }) => <h2 className={titleClass}>{children}</h2>} className="min-h-0 flex-1" />
            </div>
          </aside>
        ) : null}
        {practiceLayer}
      </>
    );
  }

  return (
    <>
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-night/40 data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
          <Dialog.Content
            aria-describedby={undefined}
            data-assistant-drawer
            onOpenAutoFocus={rememberOpener}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              restoreFocus();
            }}
            className={cx(
              "fixed z-50 flex flex-col bg-card text-ink outline-none",
              // Phones: a bottom sheet (MobileCapture.dc.html:24-25).
              "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-sheet px-4.5 pt-3 pb-[max(18px,env(safe-area-inset-bottom))]",
              "max-md:data-[state=open]:animate-sheet-up max-md:data-[state=closed]:animate-sheet-down",
              // Tablets: a panel from the right edge, the drawer's 380 plus its padding.
              "md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:w-[416px] md:rounded-none md:border-l md:border-line md:p-4.5",
              "md:data-[state=open]:animate-fade-in md:data-[state=closed]:animate-fade-out",
            )}
          >
            <span aria-hidden="true" className="mb-2 h-1 w-10 shrink-0 self-center rounded-full bg-line md:hidden" />
            <AssistantPanel {...panelProps} title={({ className: titleClass, children }) => <Dialog.Title className={titleClass}>{children}</Dialog.Title>} className="min-h-0 flex-1" />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {practiceLayer}
    </>
  );
}
