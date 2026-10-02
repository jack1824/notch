import { ExternalLink } from "lucide-react";
import { checkedLabel } from "@/lib/research/labels";
import type { PlaceCard } from "@/lib/research/types";
import { ResultSection } from "../ResultParts";

// "Go and see" (the research judge report §1.3): up to three places, Chennai first, chosen by
// code from research_places. Only facts a cited page states: what is there, how to get in when a
// page says so, and the date it was checked.

export interface PlacesListProps {
  places: readonly PlaceCard[];
}

export function PlacesList({ places }: PlacesListProps) {
  if (places.length === 0) return null;
  return (
    <ResultSection title="Go and see">
      {places.map((place) => {
        const checked = checkedLabel(place.checkedOn);
        return (
          <div key={place.id} className="flex flex-col gap-0.5 border-l-2 border-line pl-3">
            <p className="text-14 font-semibold">
              {place.name}
              <span className="font-normal text-ink-2">, {place.city}</span>
            </p>
            <p className="text-13 leading-[1.5]">{place.whatIsThere}</p>
            {place.accessRules ? <p className="text-13 leading-[1.5] text-ink-2">{place.accessRules}</p> : null}
            <p className="flex flex-wrap items-center gap-x-3 text-12 text-ink-2">
              {checked ? <span className="font-mono text-11 text-chalk">{checked}</span> : null}
              <a href={place.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="touch-target inline-flex h-8 items-center gap-1 font-semibold text-indigo hover:underline">
                Where this is from
                <ExternalLink size={12} strokeWidth={1.75} aria-hidden />
              </a>
              {place.contactUrl && place.contactUrl !== place.sourceUrl ? (
                <a href={place.contactUrl} target="_blank" rel="noopener noreferrer nofollow" className="touch-target inline-flex h-8 items-center gap-1 font-semibold text-indigo hover:underline">
                  Their site
                  <ExternalLink size={12} strokeWidth={1.75} aria-hidden />
                </a>
              ) : null}
            </p>
          </div>
        );
      })}
    </ResultSection>
  );
}
