"use client";

import { useEffect, useId, useState } from "react";
import { loadAiLog, setShowAiLog } from "@/app/studio/assistant/actions";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { useToast } from "@/components/ui/Toast";
import { foldPractice } from "@/lib/ai-server/log-fold";
import type { AiLogView } from "@/lib/data/ai-log";
import { cx } from "@/lib/cx";
import { SAVE_FAILED } from "@/lib/saving";

// The Workbench's "AI log" tab (Assistant.dc.html:63-79; docs/SCREENS.md §14;
// docs/BRANCH_AI_PLAN.md §7.3): "How AI was used", the "Show on my portfolio" switch
// (projects.show_ai_log, on by default), and every finished Assistant action on the project,
// newest first: the date (mono), the capability (indigo), the one-line summary and the stage.
// A practice jury's feedback turns fold into their session's line. Read when the tab opens
// (loadAiLog), so a result just made is there; the switch saves at once.

export interface AiLogPanelProps {
  projectId: string;
  /** Opens the Assistant from the empty state. */
  onOpenAssistant: () => void;
  id?: string;
  className?: string;
}

const DATE = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

/** "2026-10-03" → "03 Oct 2026" */
function logDate(day: string): string {
  return DATE.format(new Date(`${day}T00:00:00Z`));
}

type Loaded = { status: "loading" } | { status: "failed"; message: string } | { status: "ready"; view: AiLogView };

export function AiLogPanel({ projectId, onOpenAssistant, id, className }: AiLogPanelProps) {
  const { toast } = useToast();
  const switchId = useId();
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [show, setShow] = useState<boolean | null>(null);

  useEffect(() => {
    let live = true;
    void loadAiLog(projectId)
      .then((result) => {
        if (!live) return;
        setLoaded(result.ok ? { status: "ready", view: result.value } : { status: "failed", message: result.error });
      })
      .catch(() => live && setLoaded({ status: "failed", message: "The AI log did not load. Try again." }));
    return () => {
      live = false;
    };
  }, [projectId, attempt]);

  const showOnPortfolio = show ?? (loaded.status === "ready" ? loaded.view.showOnPortfolio : true);

  async function toggle(next: boolean) {
    setShow(next);
    let result: Awaited<ReturnType<typeof setShowAiLog>>;
    try {
      result = await setShowAiLog(projectId, next);
    } catch {
      result = { ok: false, error: SAVE_FAILED };
    }
    if (!result.ok) {
      setShow(!next);
      toast({ title: result.error });
      return;
    }
    toast({ title: next ? "The AI log shows on your portfolio" : "The AI log is hidden from your portfolio" });
  }

  const rows = loaded.status === "ready" ? foldPractice(loaded.view.rows, "newest_first") : [];

  return (
    <Panel as="section" id={id} aria-labelledby={`${switchId}-title`} padding={22} gap={4} className={cx("min-w-0", className)}>
      <div className="flex flex-col gap-3 pb-2 md:flex-row md:items-baseline md:justify-between">
        <h2 id={`${switchId}-title`} className="font-serif text-34 leading-none">
          How AI was used
        </h2>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-14 lg:min-h-0">
          <input
            type="checkbox"
            checked={showOnPortfolio}
            disabled={loaded.status !== "ready"}
            onChange={(event) => void toggle(event.target.checked)}
            className="size-[18px] shrink-0 cursor-pointer accent-indigo"
          />
          Show on my portfolio
        </label>
      </div>
      <p className="pb-2.5 text-13 text-ink-2">
        Every time the Assistant helps on this project, it&apos;s recorded here. Faculty and recruiters can see exactly what was yours.
      </p>

      {loaded.status === "loading" ? (
        <div role="status" aria-label="Loading the AI log" className="flex flex-col">
          {[0, 1, 2].map((row) => (
            <div key={row} aria-hidden="true" className="flex gap-4 border-t border-line py-3">
              <span className="h-3 w-[90px] bg-paper-2" />
              <span className="h-3 w-[140px] bg-paper-2" />
              <span className="h-3 flex-1 bg-paper-2" />
            </div>
          ))}
        </div>
      ) : loaded.status === "failed" ? (
        <div role="alert" className="flex flex-col items-start gap-3 border-t border-line py-3">
          <p className="text-14">{loaded.message}</p>
          <Button variant="outline" size="sm" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-start gap-3 border-t border-line py-6">
          <p className="text-15">Nothing yet. When the Assistant helps on this project, it is recorded here.</p>
          <Button variant="outline" size="sm" onClick={onOpenAssistant}>
            Open the Assistant
          </Button>
        </div>
      ) : (
        <ol className="flex flex-col">
          {rows.map((row) => (
            <li key={row.id} className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1 border-t border-line py-3 md:flex md:gap-4">
              <span className="font-mono text-12 text-ink-2 md:w-[90px] md:shrink-0">{logDate(row.date)}</span>
              <span className="text-13 font-semibold text-indigo md:w-[170px] md:shrink-0">{row.capabilityLabel}</span>
              <span className="col-span-2 text-14 md:flex-1">{row.summary}</span>
              {row.stageLabel ? <span className="col-span-2 text-13 text-ink-2 md:shrink-0">{row.stageLabel}</span> : null}
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
