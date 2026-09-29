import type { ComponentProps } from "react";
import Link from "next/link";
import { Picture } from "@/components/portfolio/Picture";
import { cx } from "@/lib/cx";
import type { ShowcaseEntryView } from "@/lib/data/public";

// "From the graduate show" (Main.dc.html:119-156; docs/SCREENS.md, Homepage 5): one large
// tile, a column of two, one tall tile. The mockup's widths (640, 340 and the 284 left over
// at 1440) become fr tracks, so the grid is exact at 1440 and keeps its proportions below.
// Tablets keep the asymmetry in two columns (the large tile beside the column of two, the
// tall tile across the row under them); phones stack.
//
// The mockup's "See all work" link is left out: there is no graduate show index yet.

type Slot = "large" | "upper" | "lower" | "tall";

// Per slot: grid placement (phones stack in DOM order), tile height, caption size, and the
// garment flat. The flat's stroke is in viewBox units, .8 on the large tile and 1 on the
// others (Main.dc.html:127-150). Its size matches the mockup's flats (364px tall in the
// 600px tile, 182 in the 260px tiles, 200 wide in the 284px tall tile): `flat` resizes the
// box GarmentPlaceholder draws its flat in (two thirds of the tile by default).
interface SlotSpec {
  item: string;
  picture: string;
  flat: string;
  caption: "large" | "small";
  stroke: number;
}

const SLOTS: Record<Slot, SlotSpec> = {
  large: {
    item: "md:col-start-1 md:row-span-2 md:row-start-1",
    picture: "h-[420px] md:h-[600px]",
    flat: "[&>svg]:h-[60.67%]",
    caption: "large",
    stroke: 0.8,
  },
  upper: {
    item: "md:col-start-2 md:row-start-1",
    picture: "h-[260px]",
    flat: "[&>svg]:h-[70%]",
    caption: "small",
    stroke: 1,
  },
  lower: {
    item: "md:col-start-2 md:row-start-2",
    picture: "h-[260px]",
    flat: "[&>svg]:h-[70%]",
    caption: "small",
    stroke: 1,
  },
  tall: {
    item: "md:col-span-2 md:row-start-3 xl:col-span-1 xl:col-start-3 xl:row-span-2 xl:row-start-1",
    picture: "h-[420px] xl:h-[600px]",
    flat: "xl:[&>svg]:w-[70%]",
    caption: "large",
    stroke: 1,
  },
};

const ORDER: Slot[] = ["large", "upper", "lower", "tall"];

// Captions at line-height normal, as the mockup sets them (title 17 or 16, meta 15 or 14).
const CAPTION = {
  large: { gap: "gap-3", title: "text-17", meta: "text-15" },
  small: { gap: "gap-2.5", title: "text-16", meta: "text-14" },
} as const;

export interface GraduateShowProps extends Omit<ComponentProps<"section">, "children"> {
  /** From getShowcase(), in the mockup's order: large, column of two, tall. */
  entries: ShowcaseEntryView[];
}

export function GraduateShow({ entries, className, ...props }: GraduateShowProps) {
  if (entries.length === 0) return null;

  return (
    <section
      id="show"
      aria-labelledby="show-title"
      {...props}
      className={cx(
        "mx-auto flex max-w-[1440px] flex-col gap-8 px-5 pb-16 md:px-16 md:pb-24",
        className,
      )}
    >
      <h2 id="show-title" className="font-serif text-40 md:text-64">
        From the graduate show
      </h2>

      {/* The second row is 1fr so it alone takes up the few pixels by which a spanning tile
          and its caption outrun the column of two: the lower tile stays 24px under the
          upper one, as in the mockup's flex column. */}
      <ul className="grid items-start gap-x-6 gap-y-8 md:grid-cols-[minmax(0,640fr)_minmax(0,340fr)] md:grid-rows-[auto_1fr] md:gap-y-6 xl:grid-cols-[minmax(0,640fr)_minmax(0,340fr)_minmax(0,284fr)]">
        {entries.slice(0, ORDER.length).map(({ card }, index) => {
          const slot = SLOTS[ORDER[index]];
          const caption = CAPTION[slot.caption];
          return (
            <li key={card.id} className={slot.item}>
              <Link href={card.href} className={cx("group flex flex-col text-ink", caption.gap)}>
                <div className="overflow-hidden">
                  <Picture
                    // The caption names the project, so the tile is decorative here.
                    picture={{ ...card.hero, alt: null }}
                    strokeWidth={slot.stroke}
                    className={cx(
                      slot.picture,
                      slot.flat,
                      "motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-notch motion-safe:group-hover:scale-[1.02]",
                    )}
                  />
                </div>
                <span
                  className={cx(
                    caption.title,
                    "leading-[normal] font-semibold transition-colors group-hover:text-indigo group-focus-visible:text-indigo",
                  )}
                >
                  {card.title}
                </span>
                {/* A space, so the link's name does not run the two captions together. */}
                {" "}
                <span className={cx(caption.meta, "leading-[normal] text-ink-2")}>
                  {card.owner.fullName}, {card.owner.discipline.toLowerCase()}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
