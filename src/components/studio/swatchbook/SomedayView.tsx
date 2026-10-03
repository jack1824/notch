"use client";

import { Link2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { setSomeday } from "@/app/studio/actions";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import type { SwatchItemView } from "@/lib/data/studio";
import { settle } from "@/lib/saving";
import { cardCaption, itemLabel, toBookItem, type BookItem } from "./model";

// The Someday page (/studio/someday): the saves the student is keeping for later (the
// "Someday" tag), newest first, as a masonry like the Swatchbook's grid. Each card opens the
// save in the Swatchbook (where it can go into a project) and can be taken out of Someday;
// a card taken out goes at once and comes back if the save fails. With none, the page says
// how a save gets here and leads to the Swatchbook.

const NO_IDS: ReadonlySet<string> = new Set();

function swatchbookHref(id: string): string {
  return `/studio/swatchbook?item=${encodeURIComponent(id)}`;
}

/** The picture block: the photo on the neutral backdrop, the note, a link's site, or the save's color. */
function SomedayPicture({ item }: { item: BookItem }) {
  if (item.kind === "note") {
    return <p className="bg-note p-3.5 text-14 leading-[1.45] whitespace-pre-line wrap-anywhere text-ink">{item.note}</p>;
  }
  return (
    <span
      className="flex w-full items-center justify-center overflow-hidden bg-paper-2 forced-color-adjust-none"
      style={{
        aspectRatio: `${item.tableWidth} / ${item.tableHeight}`,
        backgroundColor: item.imageSrc ? undefined : (item.color ?? undefined),
      }}
    >
      {item.imageSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={item.imageSrc}
          alt={item.altText ?? ""}
          width={item.tableWidth}
          height={item.tableHeight}
          loading="lazy"
          decoding="async"
          className="block size-full object-cover"
        />
      ) : item.kind === "link" ? (
        <span className="flex min-w-0 flex-col items-center gap-1.5 px-3 text-center text-ink-2">
          <Link2 size={18} strokeWidth={1.75} aria-hidden />
          {item.site ? <span className="text-12 wrap-anywhere">{item.site}</span> : null}
        </span>
      ) : null}
    </span>
  );
}

function SomedayCard({ item, onTakeOut }: { item: BookItem; onTakeOut: (item: BookItem) => void }) {
  const label = itemLabel(item);
  const caption = cardCaption(item);
  return (
    <li className="mb-4 flex break-inside-avoid flex-col gap-2 border border-line bg-card p-2 pb-2.5">
      <Link href={swatchbookHref(item.id)} className="flex flex-col gap-2 outline-offset-2">
        <SomedayPicture item={item} />
        <span className="flex min-w-0 flex-col gap-0.5 px-0.5">
          {item.kind === "note" ? null : <span className="text-14 font-medium wrap-anywhere text-ink">{label}</span>}
          {/* Where it came from, unless that is its name already (an upload's file name). */}
          {caption !== label ? <span className="font-mono text-11 wrap-anywhere text-ink-2">{caption}</span> : null}
        </span>
      </Link>
      <Button
        variant="quiet"
        size="sm"
        className="self-start"
        aria-label={`Take ${item.kind === "note" ? "this note" : label} out of Someday`}
        onClick={() => onTakeOut(item)}
      >
        Take out
      </Button>
    </li>
  );
}

export interface SomedayViewProps {
  items: readonly SwatchItemView[];
}

export function SomedayView({ items }: SomedayViewProps) {
  const { toast } = useToast();
  // Cards taken out: hidden at once, back if the save fails.
  const [takenOut, setTakenOut] = useState<ReadonlySet<string>>(NO_IDS);
  const shown = items.map(toBookItem).filter((item) => !takenOut.has(item.id));

  async function takeOut(item: BookItem) {
    setTakenOut((current) => new Set([...current, item.id]));
    const result = await settle(setSomeday(item.id, false));
    if (!result.ok) {
      setTakenOut((current) => {
        const next = new Set(current);
        next.delete(item.id);
        return next;
      });
      toast({ title: result.error });
      return;
    }
    toast({
      title: "Taken out of Someday",
      description: "It stays in your Swatchbook.",
      action: { label: "Open in Swatchbook", href: swatchbookHref(item.id) },
    });
  }

  return (
    <div className="flex flex-col gap-4 px-4 pt-5 pb-24 md:px-7 md:pt-6 lg:min-h-dvh">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 font-serif text-34 md:text-44">Someday</h1>
        {shown.length > 0 ? (
          <Button asChild variant="quiet" size="sm">
            <Link href="/studio/swatchbook">Open Swatchbook</Link>
          </Button>
        ) : null}
      </div>

      {shown.length > 0 ? (
        <>
          <p className="max-w-[640px] text-16 text-ink-2">
            {shown.length === 1 ? "One idea" : `${shown.length} ideas`} you are keeping for later. Open one in the
            Swatchbook to add it to a project when it is ready.
          </p>
          <ul aria-label="Saved for someday" className="columns-2 gap-4 md:columns-3 xl:columns-4">
            {shown.map((item) => (
              <SomedayCard key={item.id} item={item} onTakeOut={(chosen) => void takeOut(chosen)} />
            ))}
          </ul>
        </>
      ) : (
        <div className="flex min-h-[360px] flex-1 items-center justify-center border border-line bg-canvas p-8 pattern-dots">
          <div className="flex max-w-[460px] flex-col items-center gap-4 text-center">
            <p className="text-18 leading-normal text-ink-2">
              Nothing is waiting in Someday. Keep an idea for later from the Swatchbook: open a save and choose Someday under
              Add to project.
            </p>
            <Button asChild variant="accent" size="md" className="mt-2">
              <Link href="/studio/swatchbook">Open Swatchbook</Link>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
