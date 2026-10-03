"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { addResearchToStage, researchStarters } from "@/app/studio/research/actions";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { drawerPick, gridResources, linkOuts, noResultsLine, silentLine, silentSources } from "@/lib/research/labels";
import type { Resource, Scope } from "@/lib/research/types";
import { SAVE_FAILED } from "@/lib/saving";
import { AssistantButton } from "../AssistantButton";
import { ALLOWANCE_EVENT } from "../client";
import { ConfirmFooter, LoggedNote, ProblemState, RevealResult } from "../ResultParts";
import { AnswerCard } from "./AnswerCard";
import { LookCloser } from "./LookCloser";
import { LookFurther } from "./LookFurther";
import { NextQuestions } from "./NextQuestions";
import { NotFoundList } from "./NotFoundList";
import { PlacesList } from "./PlacesList";
import { ResearchAsk, type RecentQuestion } from "./ResearchAsk";
import { ResearchProgress } from "./ResearchProgress";
import { ResourceDetail } from "./ResourceDetail";
import { ResourceGrid } from "./ResourceGrid";
import { ResultsView } from "./ResultsView";
import { ThemeGroups } from "./ThemeGroups";
import { useResourceSaves } from "./useResourceSaves";
import type { ResearchStream } from "./useResearchStream";
import { YourItems } from "./YourItems";

// The research panel's body (the research judge report §1 and §6; Assistant.dc.html's sections,
// lines and footer): the question, then, as the run goes, what it looks for, each source as it
// answers and the cards as they arrive; when it is done, the cards first (the top six, and "See
// all" for the rest), then the cited answer, the themes, "Look closer", "No reliable source
// found" with who to ask, next questions, places to go and see, and searches to take further.
// Saving is one tap; adding the answer to the stage's notes waits for the student's confirm.
// Every state has its own words: resources only, the answer not ready ("Get the answer"),
// sources that did not answer, nothing found, stopped, and a run that did not work.

export interface ResearchViewProps {
  stream: ResearchStream;
  projectId: string;
  stage: string | null;
}

const TOP = 6;
const RECENT_KEY = "notch-research-recent:";

function readRecent(projectId: string): RecentQuestion[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(RECENT_KEY + projectId) ?? "[]") as unknown;
    if (!Array.isArray(value)) return [];
    return value
      .map((entry): RecentQuestion | null =>
        typeof entry === "string"
          ? { question: entry, runId: null }
          : entry && typeof entry === "object" && typeof (entry as RecentQuestion).question === "string"
            ? { question: (entry as RecentQuestion).question, runId: typeof (entry as RecentQuestion).runId === "string" ? (entry as RecentQuestion).runId : null }
            : null,
      )
      .filter((entry): entry is RecentQuestion => entry !== null)
      .slice(0, 3);
  } catch {
    return [];
  }
}

function writeRecent(projectId: string, list: RecentQuestion[]): RecentQuestion[] {
  try {
    window.localStorage.setItem(RECENT_KEY + projectId, JSON.stringify(list));
  } catch {
    // Private windows: the list simply is not kept.
  }
  return list;
}

/** A new question goes first. */
function remember(projectId: string, question: string): RecentQuestion[] {
  const same = (entry: RecentQuestion) => entry.question.toLowerCase() === question.toLowerCase();
  return writeRecent(projectId, [{ question, runId: null }, ...readRecent(projectId).filter((entry) => !same(entry))].slice(0, 3));
}

/** The run a question started, so "Asked here before" opens it. */
function attachRun(projectId: string, question: string, runId: string): RecentQuestion[] {
  const list = readRecent(projectId);
  const at = list.findIndex((entry) => entry.question.toLowerCase() === question.toLowerCase());
  if (at === -1 || list[at].runId === runId) return list;
  return writeRecent(projectId, list.map((entry, i) => (i === at ? { ...entry, runId } : entry)));
}

export function ResearchView({ stream, projectId, stage }: ResearchViewProps) {
  const { state } = stream;
  const router = useRouter();
  const { toast } = useToast();
  const [question, setQuestion] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const [recent, setRecent] = useState<RecentQuestion[]>([]);
  const [clarifyDismissed, setClarifyDismissed] = useState(false);
  const [detail, setDetail] = useState<Resource | null>(null);
  const [wide, setWide] = useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const [notes, setNotes] = useState<"idle" | "adding" | "added">("idle");
  const [starters, setStarters] = useState<string[]>([]);
  const saves = useResourceSaves(state.runId, state.projectId ?? projectId, state.stage ?? stage, state.stageLabel, state.resources);

  useEffect(() => {
    // The browser's own list, read after the first paint (it is not there on the server).
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after mount
    setRecent(readRecent(projectId));
  }, [projectId]);

  // Two questions to start from, built from the project (or Notch's craft list) on the server.
  useEffect(() => {
    let live = true;
    void researchStarters(projectId)
      .then((result) => {
        if (live && result.ok) setStarters(result.value);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [projectId]);

  // Once the server names the run, "Asked here before" opens it.
  useEffect(() => {
    if (!state.runId || !state.question) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the run id arrives from the stream; localStorage is the browser's own list
    setRecent(attachRun(projectId, state.question, state.runId));
  }, [projectId, state.runId, state.question]);

  // The drawer shows the month's allowance: tell it the new count when a written answer counted.
  useEffect(() => {
    if (state.done?.counted && state.done.allowanceLeft !== null) {
      window.dispatchEvent(new CustomEvent(ALLOWANCE_EVENT, { detail: { left: state.done.allowanceLeft } }));
    }
  }, [state.done]);

  const ask = (text: string, nextScope: Scope = scope) => {
    const trimmed = text.trim();
    if (trimmed.length < 3) return;
    setRecent(remember(projectId, trimmed));
    setClarifyDismissed(false);
    setNotes("idle");
    setQuestion(trimmed);
    stream.start(trimmed, nextScope);
  };

  const startOver = (prefill = "") => {
    stream.reset();
    setQuestion(prefill);
    setNotes("idle");
  };

  const openRecent = (entry: RecentQuestion) => {
    setQuestion(entry.question);
    if (entry.runId) {
      setNotes("idle");
      stream.open(entry.runId, entry.question);
    }
  };

  if (state.phase === "idle" || (state.phase === "error" && !state.runId)) {
    return (
      <div className="flex flex-col">
        <ResearchAsk question={question} onQuestionChange={setQuestion} scope={scope} onScopeChange={setScope} onAsk={() => ask(question)} recent={recent} onOpenRecent={openRecent} suggestions={starters} />
        {state.phase === "error" ? (
          <ProblemState message={state.error ?? "That did not work. Try again."} onRetry={state.errorRetry ? () => ask(question) : undefined} />
        ) : null}
      </div>
    );
  }

  const done = state.phase === "done" ? state.done : null;
  const running = !done && state.phase !== "error" && state.phase !== "restoring";
  const cards = gridResources(state.resources);
  const streaming = running && cards.length === 0 ? state.drafts.filter((draft) => draft.kind !== "search_link") : [];
  const answer = state.answer;
  const silent = silentLine(silentSources(state.reports));
  const asked = state.asked.length || state.reports.length;
  const retryable = done?.skipped === "busy" || done?.skipped === "failed";
  const status = done?.status ?? null;

  const addToNotes = async () => {
    if (!state.runId || !state.stage || !state.projectId) return;
    setNotes("adding");
    let result: Awaited<ReturnType<typeof addResearchToStage>>;
    try {
      result = await addResearchToStage({ runId: state.runId, projectId: state.projectId, stage: state.stage });
    } catch {
      result = { ok: false, error: SAVE_FAILED };
    }
    if (!result.ok) {
      setNotes("idle");
      toast({ title: result.error });
      return;
    }
    setNotes("added");
    toast({ title: state.stageLabel ? `Added to ${state.stageLabel} notes` : "Added to the stage notes" });
    router.refresh();
  };

  const saveAll = async (resources: Resource[]) => {
    setSavingAll(true);
    await saves.saveAll(resources);
    setSavingAll(false);
  };

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-start gap-3 pt-2 pb-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-12 text-ink-2">Your question</span>
          <p className="text-15 leading-[1.45] font-semibold break-words">{state.question}</p>
          {state.plan && state.plan.restated && state.plan.restated.toLowerCase() !== state.question.toLowerCase() ? (
            <p className="text-13 leading-[1.45] text-ink-2">{state.plan.restated}</p>
          ) : null}
        </div>
        {running ? (
          <Button variant="outline" size="sm" onClick={stream.stop} className="shrink-0">
            Stop
          </Button>
        ) : (
          <button type="button" onClick={() => startOver()} className="touch-target h-9 shrink-0 cursor-pointer text-13 font-semibold text-indigo hover:underline">
            New question
          </button>
        )}
      </div>

      <ResearchProgress state={state} onClarify={(option) => ask(option)} onDismissClarify={() => setClarifyDismissed(true)} clarifyDismissed={clarifyDismissed} />

      {state.phase === "error" ? (
        <ProblemState message={state.error ?? "That did not work. Try again."} onRetry={state.errorRetry ? () => ask(state.question, state.scope) : undefined} />
      ) : null}
      {status === "stopped" ? (
        <div role="status" className="flex flex-col items-start gap-3 border-t border-line py-3">
          <p className="text-14">Stopped. Nothing was counted.</p>
          <Button variant="outline" size="sm" onClick={() => ask(state.question, state.scope)}>
            Ask again
          </Button>
        </div>
      ) : null}
      {status === "failed" ? <ProblemState message="That did not work. Try again." onRetry={() => ask(state.question, state.scope)} /> : null}

      {status === "no_results" ? (
        <div className="flex flex-col gap-2 border-t border-line py-3">
          <p className="text-14">{asked > 0 ? noResultsLine(state.question, asked) : "No source for this kind of search is switched on yet. Try All, or search the archives below."}</p>
          {state.plan && state.plan.terms.length > 0 ? <p className="text-13 text-ink-2">Searched for: {state.plan.terms.join(", ")}.</p> : null}
          <p className="text-13 leading-[1.5] text-ink-2">Try another spelling, or take the question to your faculty, a library or the artisans who practise the craft.</p>
          <button
            type="button"
            onClick={() => void navigator.clipboard?.writeText(state.question).then(() => toast({ title: "Question copied" }))}
            className="touch-target h-9 cursor-pointer self-start text-13 font-semibold text-indigo hover:underline"
          >
            Copy question for faculty
          </button>
        </div>
      ) : null}

      {done && (status === "complete" || status === "partial" || status === "resources_only") && (done.notice || silent) ? (
        <div role="status" className="flex flex-col items-start gap-2 border-t border-line py-3">
          {done.notice ? <p className="text-14">{done.notice}</p> : null}
          {silent ? (
            <div className="flex flex-col items-start gap-0.5">
              <p className="text-13 text-ink-2">{silent}</p>
              <button
                type="button"
                onClick={() => ask(state.question, state.scope)}
                className="touch-target h-9 cursor-pointer text-13 font-semibold text-indigo hover:text-indigo-hover hover:underline"
              >
                Search all sources again
              </button>
              {answer ? <p className="text-12 text-ink-2">A new search writes a new answer, which uses one of this month&apos;s Assistant actions.</p> : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {cards.length > 0 || streaming.length > 0 || (running && state.phase !== "starting" && state.phase !== "planning") ? (
        <section aria-label="Resources" className="flex flex-col gap-2 border-t border-line py-3">
          <h3 className="text-14 font-semibold">
            Resources
            {cards.length > 0 ? <span className="ml-1.5 font-mono text-12 font-normal text-ink-2">{cards.length}</span> : null}
          </h3>
          <ResourceGrid
            resources={cards.length > 0 ? drawerPick(cards, TOP) : streaming.slice(0, TOP)}
            pending={running && cards.length === 0 ? Math.max(0, Math.min(4, TOP - streaming.length)) : 0}
            states={saves.states}
            onSave={(resource) => void saves.save(resource)}
            onOpenDetail={setDetail}
          />
          {cards.length > TOP ? (
            <Button variant="outline" size="sm" onClick={() => setWide(true)} className="self-start">
              See all {cards.length} resources
            </Button>
          ) : null}
        </section>
      ) : null}

      {done && (state.yours.length > 0 || answer || state.places.length > 0 || linkOuts(state.resources).length > 0) ? (
        <RevealResult id={state.runId ?? "run"} className="flex flex-col">
          <YourItems items={state.yours} />
          {answer ? (
            <>
              <AnswerCard answer={answer} resources={state.resources} onOpenResource={setDetail} />
              <ThemeGroups groups={answer.groups} resources={state.resources} onOpenResource={setDetail} onSaveAll={(resources) => void saveAll(resources)} saving={savingAll} />
              <LookCloser prompts={answer.lookCloser} resources={state.resources} onOpenResource={setDetail} />
              <NotFoundList gaps={answer.notFound} />
              <NextQuestions questions={answer.nextQuestions} onPick={(next) => startOver(next)} />
            </>
          ) : null}
          <PlacesList places={state.places} />
          <LookFurther links={linkOuts(state.resources)} />
          {answer && !answer.cached && answer.claims.length === 0 && !done.counted ? (
            <p className="pt-1 text-12 text-chalk">Logged in this project&apos;s AI log. An answer that found no reliable source is not counted.</p>
          ) : answer ? (
            <LoggedNote cached={Boolean(answer.cached)} />
          ) : state.plan?.by === "model" && (status === "resources_only" || status === "partial") ? (
            <p className="pt-1 text-12 text-chalk">Logged in this project&apos;s AI log. A search without a written answer is not counted.</p>
          ) : null}
        </RevealResult>
      ) : null}

      {done && answer && state.stage ? (
        <ConfirmFooter
          accept={
            <Button variant="primary" size="md" onClick={() => void addToNotes()} disabled={notes !== "idle"} className="w-full">
              {notes === "added" ? "Added to stage notes" : notes === "adding" ? "Adding" : "Add answer to stage notes"}
            </Button>
          }
          onDismiss={() => startOver()}
        />
      ) : done && retryable && cards.length > 0 ? (
        <div className="sticky bottom-0 flex flex-col items-start gap-2 bg-card pt-3 pb-0.5">
          <AssistantButton onClick={stream.getAnswer}>Get the answer</AssistantButton>
          <p className="text-13 text-ink-2">Uses one of this month&apos;s Assistant actions when it works.</p>
        </div>
      ) : null}

      <ResourceDetail
        resource={detail}
        onOpenChange={(open) => {
          if (!open) setDetail(null);
        }}
        saveState={detail ? saves.states[detail.id] : undefined}
        onSave={(resource, target) => void saves.save(resource, target)}
        stageLabel={state.stageLabel}
        projectId={state.projectId ?? projectId}
      />
      <ResultsView
        open={wide}
        onOpenChange={setWide}
        topic={state.plan?.terms[0] ?? state.question}
        resources={cards}
        groups={answer?.groups ?? []}
        states={saves.states}
        onSave={(resource) => void saves.save(resource)}
        onSaveAll={(resources) => void saveAll(resources)}
        onOpenDetail={setDetail}
      />
    </div>
  );
}
