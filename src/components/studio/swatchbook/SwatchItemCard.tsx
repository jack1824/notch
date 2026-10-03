"use client";

import { useDraggable } from "@dnd-kit/core";
import { Link2 } from "lucide-react";
import { useCallback, type CSSProperties, type KeyboardEvent } from "react";
import { itemDragData } from "@/components/studio/StudioDnd";
import { GarmentFlat } from "@/components/ui/GarmentPlaceholder";
import { NoteCard, SwatchCard, type SwatchPlacement } from "@/components/ui/SwatchCard";
import { strokeOn } from "@/lib/color";
import { cx } from "@/lib/cx";
import { cardCaption, itemLabel, type BookItem } from "./model";

// One Swatchbook card, on the cutting table or in the grid, draggable with dnd-kit onto a
// project in the sidebar (and, on the table, to a new place). The shell's DndContext has a
// pointer sensor only, with a 6px move before a drag starts, so a click still selects the
// card and Enter and Space keep selecting it: the listeners are pointer listeners, never a
// keyboard sensor. The card keeps its identity across the two views through data-flip-id,
// which the grid and cutting-table switch animates with GSAP Flip. A stored image (imageSrc)
// fills the card's image block on paper-2, never its own first color (a background-removed
// cut-out would vanish into it); the seed's items keep their color tile. A picture still
// uploading moves on the table but carries no drag data, so the sidebar offers it no
// projects until it has a saved id.

/**
 * Drawn inside the image block of a card without a picture: a sketch scan's outline, or a
 * link's site (a link saved without its picture).
 */
export function CardContent({ item }: { item: BookItem }) {
  if (item.imageSrc) return null;
  if (item.kind === "link") {
    return (
      <span className="flex min-w-0 flex-col items-center gap-1.5 px-3 text-center text-ink-2">
        <Link2 size={18} strokeWidth={1.75} aria-hidden />
        {item.site ? <span className="text-12 wrap-anywhere">{item.site}</span> : null}
      </span>
    );
  }
  if (!item.sketch) return null;
  return (
    <GarmentFlat
      garment={item.sketch}
      detail={false}
      strokeWidth={1.2}
      // Full ink on light tiles, as the mockup's sketch scan (Swatchbook.dc.html:63).
      tone={item.color && strokeOn(item.color) === "light" ? "light" : "ink"}
      width={80}
      height={112}
      className="h-auto w-[47%]"
    />
  );
}

export interface SwatchItemCardProps {
  item: BookItem;
  placement: SwatchPlacement;
  selected: boolean;
  onSelect: (id: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>, item: BookItem) => void;
  /** Stacking on the table: cards moved last sit on top. */
  zIndex?: number;
  /** Keeps a handle on the DOM node (focus after a nudge, scrolling into view). */
  register?: (id: string, node: HTMLElement | null) => void;
  className?: string;
}

export function SwatchItemCard({
  item,
  placement,
  selected,
  onSelect,
  onKeyDown,
  zIndex,
  register,
  className,
}: SwatchItemCardProps) {
  const label = itemLabel(item);
  const caption = cardCaption(item);
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({
    id: item.id,
    data: item.saving ? undefined : itemDragData(item.id, label, item.projectIds),
  });
  const onTable = placement === "table";
  const ref = useCallback(
    (node: HTMLElement | null) => {
      setNodeRef(node);
      register?.(item.id, node);
    },
    [setNodeRef, register, item.id],
  );

  const shared = {
    ref,
    "data-flip-id": item.id,
    placement,
    x: item.x,
    y: item.y,
    rotation: item.rotation,
    selected,
    onSelect: () => onSelect(item.id),
    onKeyDown: onKeyDown ? (event: KeyboardEvent<HTMLElement>) => onKeyDown(event, item) : undefined,
    // Only the instructions id: the card is a real toggle button already, so dnd-kit's role,
    // tabIndex and roledescription are left out. SwatchCard adds it to the caption's id.
    "aria-describedby": attributes["aria-describedby"],
    ...listeners,
    // On the table a touch on a card moves it, and the table still pans from the space
    // between cards. In the grid touch scrolls the page (there is no sidebar to drop on
    // from a phone); a mouse still drags.
    className: cx(onTable ? "touch-none" : "mb-4 break-inside-avoid", className),
    style: { zIndex, opacity: isDragging ? 0.4 : undefined } satisfies CSSProperties,
  };

  if (item.kind === "note") {
    // A note can hold a long address with no spaces: it breaks anywhere rather than widen the page.
    return (
      <NoteCard {...shared} className={cx(shared.className, "wrap-anywhere")}>
        {item.note}
      </NoteCard>
    );
  }

  return (
    <SwatchCard
      {...shared}
      // Named by its label (never a bare "Upload"); the caption says where it came from. The
      // picture's alt is the student's description, or empty when it would only repeat the name.
      title={label !== caption ? label : undefined}
      caption={caption}
      color={item.imageSrc ? undefined : (item.color ?? undefined)}
      image={item.imageSrc ? { src: item.imageSrc, alt: item.altText && item.altText !== label ? item.altText : "" } : undefined}
      imageWidth={item.tableWidth}
      imageHeight={item.tableHeight}
    >
      <CardContent item={item} />
    </SwatchCard>
  );
}
