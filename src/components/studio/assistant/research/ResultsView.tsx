"use client";

import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useRef, useState } from "react";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { KIND_FILTER_LABELS } from "@/lib/research/labels";
import type { ResearchAnswer, Resource, ResourceKind } from "@/lib/research/types";
import { cx } from "@/lib/cx";
import { AssistantMark } from "../AssistantMark";
import { ResourceGrid } from "./ResourceGrid";
import type { SaveState } from "./useResourceSaves";

// "See all N resources" (the research judge report §6, the wide view): every card of the run
// over the page, at the width the drawer cannot give: "Research: <topic>" in the serif, the kinds
// to filter by, and, when the answer grouped them, the Assistant's themes, each with "Save all in
// this theme". Three or four columns, two on phones. A dialog: Escape and the close button
// return to the drawer.

export interface ResultsViewProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  topic: string;
  resources: readonly Resource[];
  groups: ResearchAnswer["groups"];
  states: Partial<Record<string, SaveState>>;
  onSave: (resource: Resource) => void;
  onSaveAll: (resources: Resource[]) => void;
  onOpenDetail: (resource: Resource) => void;
}

type Filter = "all" | ResourceKind;

const ORDER: ResourceKind[] = ["object", "image", "craft", "text", "paper", "book", "video"];

export function ResultsView({ open, onOpenChange, topic, resources, groups, states, onSave, onSaveAll, onOpenDetail }: ResultsViewProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const content = useRef<HTMLDivElement>(null);
  const kinds = ORDER.filter((kind) => resources.some((resource) => resource.kind === kind));
  const options = [{ value: "all" as Filter, label: "All" }, ...kinds.map((kind) => ({ value: kind as Filter, label: KIND_FILTER_LABELS[kind] }))];
  const shown = filter === "all" ? resources : resources.filter((resource) => resource.kind === filter);
  const grouped = filter === "all" && groups.length > 0;
  const inGroups = new Set(groups.flatMap((group) => group.resourceIds));
  const rest = shown.filter((resource) => !inGroups.has(resource.id));
  const common = { states, onSave, onOpenDetail, size: "wide" as const };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-night/60 data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out" />
        <Dialog.Content
          ref={content}
          aria-describedby={undefined}
          tabIndex={-1}
          // Focus the panel itself, not the close button, so nothing looks pressed on open.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            content.current?.focus({ preventScroll: true });
          }}
          className={cx(
            "fixed z-50 flex flex-col overflow-y-auto overscroll-contain bg-paper text-ink outline-none focus-visible:outline-none",
            "inset-x-0 bottom-0 max-h-[94dvh] rounded-t-sheet px-4 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] max-md:data-[state=open]:animate-sheet-up",
            "md:inset-y-6 md:left-1/2 md:max-h-none md:w-[calc(100vw-64px)] md:max-w-[1120px] md:-translate-x-1/2 md:rounded-none md:border md:border-line md:px-7 md:py-6 md:data-[state=open]:animate-rise-in",
          )}
        >
          <span aria-hidden="true" className="mb-2 h-1 w-10 shrink-0 self-center rounded-full bg-line md:hidden" />
          <div className="flex shrink-0 items-start gap-3 pb-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <Dialog.Title className="font-serif text-34 leading-[1.05] break-words">Research: {topic}</Dialog.Title>
              <p className="text-13 text-ink-2">
                {resources.length} {resources.length === 1 ? "resource" : "resources"}, each from its own record. Save one to your Swatchbook in a tap.
              </p>
            </div>
            <Dialog.Close
              aria-label="Close"
              className="-mt-1 -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-colors hover:bg-paper-2 hover:text-ink"
            >
              <X size={18} strokeWidth={1.75} aria-hidden />
            </Dialog.Close>
          </div>
          {options.length > 2 ? (
            <div className="-mx-4 shrink-0 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0">
              <SegmentedControl aria-label="Show" size="sm" options={options} value={filter} onValueChange={setFilter} className="w-max" />
            </div>
          ) : null}
          {grouped ? (
            <div className="flex shrink-0 flex-col gap-8">
              {groups.map((group) => {
                const cards = group.resourceIds.map((id) => resources.find((resource) => resource.id === id)).filter((card): card is Resource => Boolean(card));
                if (cards.length === 0) return null;
                return (
                  <section key={group.name} className="flex flex-col gap-3 border-t border-line pt-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <h3 className="text-18 font-semibold">{group.name}</h3>
                      <button
                        type="button"
                        onClick={() => onSaveAll(cards)}
                        className="touch-target h-9 cursor-pointer text-13 font-semibold text-indigo hover:text-indigo-hover hover:underline"
                      >
                        Save all in this theme
                      </button>
                    </div>
                    <p className="flex max-w-[640px] gap-1.5 text-14 leading-[1.5] text-ink-2">
                      <AssistantMark size={12} className="mt-1" />
                      <span>{group.why}</span>
                    </p>
                    <ResourceGrid resources={cards} {...common} />
                  </section>
                );
              })}
              {rest.length > 0 ? (
                <section className="flex flex-col gap-3 border-t border-line pt-4">
                  <h3 className="text-18 font-semibold">More resources</h3>
                  <ResourceGrid resources={rest} {...common} />
                </section>
              ) : null}
            </div>
          ) : (
            <ResourceGrid resources={shown} {...common} className="shrink-0" />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
