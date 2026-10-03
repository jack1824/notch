"use client";

import { useId, type ReactNode } from "react";
import { AssistantButton } from "@/components/studio/assistant/AssistantButton";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Field";
import { Panel } from "@/components/ui/Panel";
import { cx } from "@/lib/cx";
import type { StageStatus, WorkbenchStageView } from "@/lib/data/studio";
import type { StageToolLink } from "@/lib/stage-tools";
import { STATUS_LABEL, type LiveStage } from "./stage-state";
import { StageTools } from "./StageTools";

// The stage panel (Workbench.dc.html:50-79), the tab panel of the stage track: the stage's
// serif title and status, its hint sentence, the tools the stage offers (StageTools), the
// stage's content beside the "Still needed" checklist, and the project's references along
// the bottom. Ticking an item or marking the
// stage done updates the tape and the tabs at once; WorkbenchProject saves it.

export interface StagePanelProps {
  stage: WorkbenchStageView;
  status: StageStatus;
  live: LiveStage;
  onToggleItem: (index: number) => void;
  onToggleDone: () => void;
  /** The stage's tools as links (stageToolLinks); none for a finished project. */
  toolLinks?: readonly StageToolLink[];
  /** The stage's content: the tech pack flat, the brief, or its pictures. */
  children: ReactNode;
  /** The references strip, under the content. */
  footer: ReactNode;
  id: string;
  tabId: string;
  /** Opens the Assistant drawer with this stage's capabilities (docs/SCREENS.md §6, §13). */
  onOpenAssistant?: () => void;
  /** Whether the drawer is open, for the button's aria-expanded. */
  assistantOpen?: boolean;
  className?: string;
}

export function StagePanel({
  stage,
  status,
  live,
  onToggleItem,
  onToggleDone,
  toolLinks = [],
  children,
  footer,
  id,
  tabId,
  onOpenAssistant,
  assistantOpen = false,
  className,
}: StagePanelProps) {
  const neededId = useId();

  return (
    <Panel
      as="div"
      role="tabpanel"
      id={id}
      aria-labelledby={tabId}
      padding={22}
      gap={16}
      className={cx("min-w-0", className)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h2 className="font-serif text-34 leading-none">{stage.label}</h2>
        <div className="flex shrink-0 items-baseline gap-3">
          <span className="text-14 text-ink-2">{STATUS_LABEL[status]}</span>
          {onOpenAssistant ? (
            <AssistantButton onClick={onOpenAssistant} aria-expanded={assistantOpen} data-assistant-opener="">
              Assistant
            </AssistantButton>
          ) : null}
        </div>
      </div>
      <p className="max-w-[620px] text-15 leading-[1.55] text-ink-2">{stage.hint}</p>
      {/* A skipped stage is left out of the project, so it offers no tools. */}
      {status === "skipped" ? null : <StageTools links={toolLinks} />}

      <div className="flex flex-1 flex-col gap-4 md:flex-row">
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>

        {/* Below lg each checkbox row is a 44px target already, so the rows sit closer. */}
        <div role="group" aria-labelledby={neededId} className="flex flex-col gap-1 md:w-[260px] md:shrink-0 lg:gap-2.5">
          <span id={neededId} className="text-13 text-ink-2">
            Still needed
          </span>
          {status === "skipped" ? (
            // A skipped stage counts for nothing, so it has nothing to tick or finish
            // (docs/BRANCH_AI_PLAN.md §3).
            <p className="text-14 text-ink-2">
              This stage is skipped, so it is left out of your progress and your portfolio page.
            </p>
          ) : live.checklist.length > 0 ? (
            live.checklist.map((item, index) => (
              <Checkbox
                key={`${index}-${item.label}`}
                tone="accent"
                checked={item.done}
                onChange={() => onToggleItem(index)}
              >
                {item.label}
              </Checkbox>
            ))
          ) : (
            <p className="text-14 text-ink-2">
              {live.done ? "Nothing left for this stage." : "Nothing listed for this stage yet."}
            </p>
          )}
          {status === "skipped" ? null : (
            <Button variant="outline" size="sm" onClick={onToggleDone} className="mt-1.5 self-start">
              {live.done ? "Mark as not done" : "Mark stage done"}
            </Button>
          )}
        </div>
      </div>

      {footer}
    </Panel>
  );
}
