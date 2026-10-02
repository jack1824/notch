import { Check } from "lucide-react";
import { useId } from "react";
import type { CSSProperties, FocusEvent, HTMLAttributes, MouseEvent, ReactNode, Ref } from "react";
import { cx } from "@/lib/cx";

// Swatchbook cards, from docs/mockups/Swatchbook.dc.html: the `.sw` card (:18, cards
// :60-65) and the sticky note (:66).
//
// Two placements:
// - "grid": fills its column (the masonry grid view). Never a shadow or a rotation.
// - "table": absolutely positioned at x, y on the cutting table with a slight rotation (the
//   CSS `rotate` property, so a drag library's `transform` still works). Only SwatchCard gets
//   shadow-card there: the mockup gives it to the `.sw` cards (:18) and draws the note
//   without one (:66).
//
// Selected is a 2px ink ring at offset 0 plus a small check badge (agreed at M1). The ring is
// a box-shadow, so the global indigo :focus-visible outline (offset 3px) still draws outside
// it and a focused, selected card shows both.

export type SwatchPlacement = "grid" | "table";

interface CardBaseProps extends Omit<HTMLAttributes<HTMLElement>, "title" | "color" | "onSelect"> {
  /** "grid" fills its column; "table" sits at x, y on the cutting table. Default "grid". */
  placement?: SwatchPlacement;
  /** Table only: canvas_x in px from the table's left edge. */
  x?: number;
  /** Table only: canvas_y in px from the table's top edge. */
  y?: number;
  /** Table only: canvas_rotation in degrees. Ignored in the grid. */
  rotation?: number;
  /** Draws the ink ring and check. With onSelect it is also the aria-pressed state. */
  selected?: boolean;
  /** Makes the card a toggle button (aria-pressed = selected). Without it the card is static. */
  onSelect?: (event: MouseEvent<HTMLButtonElement>) => void;
  /**
   * The item title. Used as the button's accessible name (the caption becomes its
   * description). Not rendered, and not the native title attribute.
   */
  title?: string;
  ref?: Ref<HTMLElement>;
}

interface CardShellProps extends Omit<CardBaseProps, "title"> {
  /** Root element when the card is not a button. */
  staticElement: "figure" | "div";
  /** Fill, padding, width and layout of the specific card. */
  surfaceClassName: string;
  /** Button accessible name. */
  label?: string;
  /** Button accessible description. */
  describedBy?: string;
  children: ReactNode;
}

/** The ink check in the top right corner of a selected card. Decorative: aria-pressed carries the state. */
function CheckBadge({ shown }: { shown: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "pointer-events-none absolute -top-2 -right-2 grid size-5 place-items-center rounded-full bg-ink text-on-ink transition-[opacity,scale]",
        shown ? "scale-100 opacity-100" : "scale-75 opacity-0",
      )}
    >
      {/* absoluteStrokeWidth keeps the 1.75 stroke readable at this small size. */}
      <Check size={14} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
    </span>
  );
}

/**
 * On the table, a card that gets keyboard focus scrolls fully into its scroller, so its focus
 * ring and check badge are not cut off at the edge (give the scroller a little scroll-padding
 * for them). Only for keyboard focus: a click never moves the table.
 */
function revealOnKeyboardFocus(event: FocusEvent<HTMLElement>) {
  const card = event.currentTarget;
  if (card.matches(":focus-visible")) card.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/** Placement, selection and the button-or-static root shared by SwatchCard and NoteCard. */
function CardShell({
  staticElement,
  surfaceClassName,
  label,
  describedBy,
  placement = "grid",
  x,
  y,
  rotation,
  selected,
  onSelect,
  onClick,
  onFocus,
  "aria-describedby": passedDescribedBy,
  className,
  style,
  ref,
  children,
  ...props
}: CardShellProps) {
  const onTable = placement === "table";

  const classes = cx(
    surfaceClassName,
    "border border-line text-left",
    onTable ? "absolute" : "relative",
    selected && "ring-2 ring-ink",
    onSelect && "cursor-pointer transition-colors hover:border-chalk focus-visible:z-10",
    className,
  );

  const placed: CSSProperties = onTable
    ? { left: x, top: y, rotate: rotation ? `${rotation}deg` : undefined }
    : {};

  // The badge goes first so a <figcaption> stays the figure's last child. It is absolutely
  // positioned, so it still paints above the block.
  const content = (
    <>
      {(onSelect || selected !== undefined) && <CheckBadge shown={Boolean(selected)} />}
      {children}
    </>
  );

  if (onSelect) {
    // Draggable cards (the Swatchbook) spread useDraggable's pointer listeners on this button.
    // StudioDnd has no keyboard sensor, so Enter and Space still select; were one added, it
    // would need a separate drag handle (setActivatorNodeRef) or custom keyboardCodes.
    return (
      <button
        ref={ref as Ref<HTMLButtonElement>}
        type="button"
        aria-label={label}
        {...props}
        // After the passed props: the card owns its pressed state, and the caption adds to
        // any description passed in rather than replacing it.
        aria-pressed={selected ?? false}
        aria-describedby={cx(describedBy, passedDescribedBy) || undefined}
        onFocus={(event) => {
          onFocus?.(event);
          if (onTable) revealOnKeyboardFocus(event);
        }}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) onSelect(event);
        }}
        className={classes}
        style={{ ...placed, ...style }}
      >
        {content}
      </button>
    );
  }

  if (staticElement === "figure") {
    return (
      <figure
        ref={ref}
        aria-describedby={passedDescribedBy}
        {...props}
        onClick={onClick}
        onFocus={onFocus}
        className={classes}
        style={{ ...placed, ...style }}
      >
        {content}
      </figure>
    );
  }

  return (
    <div
      ref={ref as Ref<HTMLDivElement>}
      aria-describedby={passedDescribedBy}
      {...props}
      onClick={onClick}
      onFocus={onFocus}
      className={classes}
      style={{ ...placed, ...style }}
    >
      {content}
    </div>
  );
}

export interface SwatchCardProps extends CardBaseProps {
  /** Mono provenance caption, from sourceCaption(item) in src/lib/captions.ts. */
  caption: string;
  /**
   * Block color when there is no image (the item's palette[0].hex). Ignored with an image,
   * which always sits on paper-2: the palette is read from opaque pixels only, so a
   * background-removed cut-out would vanish into its own first color.
   */
  color?: string;
  /** A saved image, on paper-2. Without it the block is a solid `color`, or shows `children`. */
  image?: { src: string; alt: string };
  /**
   * Display size of the image block in px. On the table the block is exactly this size; in
   * the grid the card fills its column and the block keeps this aspect ratio.
   */
  imageWidth: number;
  imageHeight: number;
  /** Drawn inside the block when there is no image, e.g. a GarmentPlaceholder or a garment flat. */
  children?: ReactNode;
}

/** A Swatchbook card: image block (or the item's first palette color) and a mono source caption. */
export function SwatchCard({
  caption,
  color,
  image,
  imageWidth,
  imageHeight,
  children,
  title,
  placement = "grid",
  onSelect,
  ...props
}: SwatchCardProps) {
  const captionId = useId();
  const onTable = placement === "table";
  const Caption = onSelect ? "span" : "figcaption";
  // A stored picture is on the neutral backdrop; only an item without one is its color.
  const fill = image ? undefined : color;

  return (
    <CardShell
      staticElement="figure"
      surfaceClassName={cx(
        "flex flex-col gap-2 bg-card px-2 pt-2 pb-2.5",
        onTable ? "w-min shadow-card" : "w-full",
      )}
      label={title ?? caption}
      describedBy={title ? captionId : undefined}
      placement={placement}
      onSelect={onSelect}
      {...props}
    >
      <span
        className={cx(
          // The swatch color is the content, so it stays in forced-colors mode.
          "flex shrink-0 items-center justify-center overflow-hidden forced-color-adjust-none",
          !fill && "bg-paper-2",
          !onTable && "w-full",
        )}
        style={{
          backgroundColor: fill,
          ...(onTable
            ? { width: imageWidth, height: imageHeight }
            : { aspectRatio: `${imageWidth} / ${imageHeight}` }),
        }}
      >
        {image ? (
          // Saved images come from signed Supabase or Cloudinary URLs that next.config does not
          // know yet, so a plain <img> with its size set up front (no layout shift).
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image.src}
            alt={image.alt}
            width={imageWidth}
            height={imageHeight}
            loading="lazy"
            decoding="async"
            className="block size-full object-cover"
          />
        ) : (
          children
        )}
      </span>
      <Caption id={captionId} className="font-mono text-11 text-ink-2 wrap-anywhere">
        {caption}
      </Caption>
    </CardShell>
  );
}

export interface NoteCardProps extends CardBaseProps {
  /** The note text. Line breaks are kept. */
  children: ReactNode;
}

/**
 * A sticky note (Swatchbook.dc.html:66): note fill, 14px text, no shadow even on the table
 * (the mockup gives one only to the `.sw` cards, :18). The mockup's tape-yellow border is
 * replaced by `line`, since tape yellow is only for progress and measurement.
 */
export function NoteCard({ children, title, placement = "grid", ...props }: NoteCardProps) {
  return (
    <CardShell
      staticElement="div"
      // Table width is the mockup's 190px content box (plus 14px padding and the border).
      surfaceClassName={cx(
        "block bg-note p-3.5 text-14 leading-[1.45] whitespace-pre-line text-ink",
        placement === "table" ? "box-content w-[190px]" : "w-full",
      )}
      label={title}
      placement={placement}
      {...props}
    >
      {children}
    </CardShell>
  );
}
