"use client";

import { AssistantMark } from "../AssistantMark";
import { ResultSection } from "../ResultParts";
import type { ResearchAnswer, Resource } from "@/lib/research/types";
import { MAX_SAVE_ALL } from "./useResourceSaves";

// Themes (the research judge report §1.3): the Assistant's grouping of the cards, each with a
// line on why it matters for the brief (never a craft fact: facts live only in quoted claims),
// the cards in it, the student's own related references, and "Save all in this theme".

export interface ThemeGroupsProps {
  groups: ResearchAnswer["groups"];
  resources: readonly Resource[];
  onOpenResource: (resource: Resource) => void;
  onSaveAll: (resources: Resource[]) => void;
  saving: boolean;
}

export function ThemeGroups({ groups, resources, onOpenResource, onSaveAll, saving }: ThemeGroupsProps) {
  if (groups.length === 0) return null;
  return (
    <ResultSection title="Themes">
      {groups.map((group) => {
        const cards = group.resourceIds.map((id) => resources.find((resource) => resource.id === id)).filter((card): card is Resource => Boolean(card));
        return (
          <div key={group.name} className="flex flex-col gap-1 border-l-2 border-line pl-3">
            <p className="text-14 font-semibold">{group.name}</p>
            <p className="flex gap-1.5 text-13 leading-[1.45] text-ink-2">
              <AssistantMark size={12} className="mt-[3px]" />
              <span>{group.why}</span>
            </p>
            <ul className="flex flex-col gap-0.5 pt-0.5">
              {cards.map((card) => (
                <li key={card.id}>
                  <button
                    type="button"
                    onClick={() => onOpenResource(card)}
                    className="cursor-pointer text-left text-12 leading-[1.45] text-ink hover:underline pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center"
                  >
                    {card.title}
                  </button>
                </li>
              ))}
            </ul>
            {cards.length > 0 ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => onSaveAll(cards.slice(0, MAX_SAVE_ALL))}
                className="touch-target h-9 cursor-pointer self-start text-13 font-semibold text-indigo hover:text-indigo-hover hover:underline disabled:cursor-wait disabled:text-ink-2"
              >
                {saving ? "Saving" : "Save all in this theme"}
              </button>
            ) : null}
          </div>
        );
      })}
    </ResultSection>
  );
}
