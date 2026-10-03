"use client";

import { Plus, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AssistantButton } from "@/components/studio/assistant/AssistantButton";
import { Button } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Chip";
import { Checkbox, TextInput } from "@/components/ui/Field";
import { Panel } from "@/components/ui/Panel";
import { cx } from "@/lib/cx";
import type { StageStatus, WorkbenchStageView } from "@/lib/data/studio";
import type { StageToolLink } from "@/lib/stage-tools";
import { MAX_ITEM_LABEL, MAX_ITEMS, STATUS_LABEL, type LiveStage } from "./stage-state";
import { StageMenu, type StageMenuProps } from "./StageMenu";
import { StageTools } from "./StageTools";

// The stage panel (Workbench.dc.html:50-79), the tab panel of the stage track: the stage's
// serif title, its status, the Assistant and the stage's options (StageMenu), its hint
// sentence, the tools the stage offers (StageTools), the stage's content beside the "Still
// needed" checklist, and the project's references along the bottom. "Rename stage" turns the
// title into a field (Enter or leaving it saves, Escape puts the name back; focus returns to
// the options button). The list takes new items at its foot and loses one with the X at its
// end (always shown on touch screens, on hover or focus otherwise). A skipped stage says so
// and offers "Bring this stage back". Ticking an item, adding one or marking the stage done
// updates the tape and the tabs at once; WorkbenchProject saves it. The whole panel takes
// tiles dropped from the Swatchbook tray: while one is over it, an ink outline and a tag in
// the middle say what letting go does.

export interface StagePanelProps {
  stage: WorkbenchStageView;
  status: StageStatus;
  live: LiveStage;
  onToggleItem: (index: number) => void;
  onToggleDone: () => void;
  onAddItem: (label: string) => void;
  onRemoveItem: (index: number) => void;
  /** Saves a new name for the stage. */
  onRename: (label: string) => void;
  /** The stage options, less the rename (handled here). */
  menu: Omit<StageMenuProps, "stage" | "skipped" | "onRename">;
  /** The stage's tools as links (stageToolLinks); none for a finished project. */
  toolLinks?: readonly StageToolLink[];
  /** The stage's content: its text and pictures, or the tech pack. */
  children: ReactNode;
  /** The references strip, under the content. */
  footer: ReactNode;
  id: string;
  tabId: string;
  /** Opens the Assistant drawer with this stage's capabilities (docs/SCREENS.md §6, §13). */
  onOpenAssistant?: () => void;
  /** Whether the drawer is open, for the button's aria-expanded. */
  assistantOpen?: boolean;
  /** The panel as a drop target for the Swatchbook tray (useStageDrop). */
  dropRef?: (node: HTMLElement | null) => void;
  /** What letting go of the tile over the panel does, while one is over it. */
  dropHint?: string | null;
  className?: string;
}

export function StagePanel({
  stage,
  status,
  live,
  onToggleItem,
  onToggleDone,
  onAddItem,
  onRemoveItem,
  onRename,
  menu,
  toolLinks = [],
  children,
  footer,
  id,
  tabId,
  onOpenAssistant,
  assistantOpen = false,
  dropRef,
  dropHint = null,
  className,
}: StagePanelProps) {
  const neededId = useId();
  const headerRef = useRef<HTMLDivElement>(null);
  const [renaming, setRenaming] = useState(false);
  const skipped = status === "skipped";

  // Another stage on screen: the rename field closes.
  const [shownKey, setShownKey] = useState(stage.key);
  if (shownKey !== stage.key) {
    setShownKey(stage.key);
    setRenaming(false);
  }

  function endRename(focusMenu: boolean) {
    setRenaming(false);
    if (focusMenu) {
      window.requestAnimationFrame(() =>
        headerRef.current?.querySelector<HTMLElement>(`button[aria-haspopup="menu"]`)?.focus(),
      );
    }
  }

  return (
    <Panel
      as="div"
      role="tabpanel"
      id={id}
      aria-labelledby={tabId}
      padding={22}
      gap={16}
      ref={dropRef}
      className={cx("relative min-w-0", dropHint && "outline-2 outline-ink", className)}
    >
      {dropHint ? (
        <Tag className="pointer-events-none absolute top-1/2 left-1/2 z-10 -translate-1/2 border border-ink font-semibold shadow-card">
          {dropHint}
        </Tag>
      ) : null}
      <div ref={headerRef} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {renaming ? (
          <StageNameField
            label={stage.label}
            onSave={(next) => {
              if (next !== stage.label) onRename(next);
            }}
            onClose={endRename}
          />
        ) : (
          <h2 className="min-w-0 font-serif text-34 leading-none wrap-break-word">{stage.label}</h2>
        )}
        <div className="flex shrink-0 items-center gap-3">
          <span className="text-14 text-ink-2">{STATUS_LABEL[status]}</span>
          {onOpenAssistant ? (
            <AssistantButton onClick={onOpenAssistant} aria-expanded={assistantOpen} data-assistant-opener="">
              Assistant
            </AssistantButton>
          ) : null}
          <StageMenu {...menu} stage={stage} skipped={skipped} onRename={() => setRenaming(true)} />
        </div>
      </div>
      <p className="max-w-[620px] text-15 leading-[1.55] text-ink-2">{stage.hint}</p>
      {/* A skipped stage is left out of the project, so it offers no tools. */}
      {skipped ? null : <StageTools links={toolLinks} />}

      <div className="flex flex-1 flex-col gap-4 md:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-4">{children}</div>

        {/* Below lg each checkbox row is a 44px target already, so the rows sit closer. */}
        <div role="group" aria-labelledby={neededId} className="flex flex-col gap-1 md:w-[260px] md:shrink-0 lg:gap-2.5">
          <span id={neededId} className="text-13 text-ink-2">
            Still needed
          </span>
          {skipped ? (
            // A skipped stage counts for nothing, so it has nothing to tick or finish
            // (docs/BRANCH_AI_PLAN.md §3).
            <>
              <p className="text-14 text-ink-2">
                This stage is skipped, so it is left out of your progress and your portfolio page.
              </p>
              <Button variant="outline" size="sm" onClick={() => menu.onSkip(false)} className="mt-1.5 self-start">
                Bring this stage back
              </Button>
            </>
          ) : (
            <>
              {live.checklist.length > 0 ? (
                <ul className="flex flex-col gap-1 lg:gap-2.5">
                  {live.checklist.map((item, index) => (
                    <li key={`${index}-${item.label}`} className="group flex items-center gap-1">
                      <Checkbox tone="accent" checked={item.done} onChange={() => onToggleItem(index)} className="min-w-0 flex-1">
                        {item.label}
                      </Checkbox>
                      <button
                        type="button"
                        aria-label={`Remove ${item.label} from the list`}
                        onClick={() => onRemoveItem(index)}
                        className="touch-target grid size-7 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 pointer-coarse:opacity-100"
                      >
                        <X size={16} strokeWidth={1.75} aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-14 text-ink-2">
                  {live.done
                    ? "Nothing left for this stage."
                    : stage.isCustom
                      ? "Nothing listed yet. Add what this stage still needs."
                      : "Nothing listed for this stage yet."}
                </p>
              )}
              <AddItemForm full={live.checklist.length >= MAX_ITEMS} onAdd={onAddItem} />
              <Button variant="outline" size="sm" onClick={onToggleDone} className="mt-1.5 self-start">
                {live.done ? "Mark as not done" : "Mark stage done"}
              </Button>
            </>
          )}
        </div>
      </div>

      {footer}
    </Panel>
  );
}

/** The stage's name in place of its heading, in the same type. */
function StageNameField({ label, onSave, onClose }: { label: string; onSave: (label: string) => void; onClose: (focusMenu: boolean) => void }) {
  const [value, setValue] = useState(label);
  const inputRef = useRef<HTMLInputElement>(null);
  // Escape closes the field; the blur that follows must not save.
  const cancelled = useRef(false);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  function save(focusMenu: boolean) {
    if (cancelled.current) return;
    const next = value.replace(/\s+/g, " ").trim();
    if (next) onSave(next);
    onClose(focusMenu);
  }

  return (
    <input
      ref={inputRef}
      type="text"
      aria-label="Stage name"
      value={value}
      maxLength={60}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => save(false)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          save(true);
          cancelled.current = true;
        } else if (event.key === "Escape") {
          event.preventDefault();
          cancelled.current = true;
          onClose(true);
        }
      }}
      className="min-w-0 flex-1 border-0 border-b border-ink bg-transparent p-0 font-serif text-34 leading-none text-ink"
    />
  );
}

/** "Add something still needed" at the foot of the list: Enter adds and keeps the field for the next. */
function AddItemForm({ full, onAdd }: { full: boolean; onAdd: (label: string) => void }) {
  const [value, setValue] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const label = value.replace(/\s+/g, " ").trim();
    if (!label || full) return;
    onAdd(label);
    setValue("");
  }

  return (
    <form noValidate onSubmit={submit} className="mt-1 flex items-center gap-1.5">
      <TextInput
        border="line"
        aria-label="Add to the list"
        placeholder={full ? "The list is full" : "Add something still needed"}
        maxLength={MAX_ITEM_LABEL}
        disabled={full}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className="min-w-0 flex-1"
      />
      <Button type="submit" variant="quiet" size="sm" icon={Plus} aria-label="Add to the list" aria-disabled={full || !value.trim() || undefined} />
    </form>
  );
}
