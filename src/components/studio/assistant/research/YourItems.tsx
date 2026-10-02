import type { YourItemCard } from "@/lib/research/types";
import { ResultSection } from "../ResultParts";

// "From your Swatchbook" (the research judge report §1.1): the student's own saved items that
// use the plan's words, matched by code. Shown, never sent anywhere.

export interface YourItemsProps {
  items: readonly YourItemCard[];
}

export function YourItems({ items }: YourItemsProps) {
  if (items.length === 0) return null;
  return (
    <ResultSection title="From your Swatchbook">
      <ul className="grid grid-cols-3 gap-2">
        {items.map((item) => (
          <li key={item.itemId} className="flex min-w-0 flex-col gap-1">
            {item.imageSrc ? (
              // eslint-disable-next-line @next/next/no-img-element -- the student's own stored picture, already sized
              <img src={item.imageSrc} alt="" loading="lazy" className="aspect-square w-full bg-paper-2 object-cover" />
            ) : (
              <span aria-hidden="true" className="aspect-square w-full bg-paper-2" />
            )}
            <span className="line-clamp-2 text-12 leading-[1.35] text-ink">{item.title}</span>
            {item.matchedOn.length > 0 ? <span className="line-clamp-1 text-11 text-ink-2">{item.matchedOn.join(", ")}</span> : null}
          </li>
        ))}
      </ul>
    </ResultSection>
  );
}
