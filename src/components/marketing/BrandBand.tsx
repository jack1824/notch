import type { ComponentProps } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";

// The "For brands" band (Main.dc.html:219-256; docs/SCREENS.md, Homepage 7): night, full
// bleed, the band headline and one button on the left, and on the right a picture of brand
// search. The brand side is not built, so the search card is a static illustration: one
// role="img" with a description, its look reproduced with plain elements (a styled div, not
// an input; spans, not chips). The mockup's "See pricing" button is left out: there is no
// pricing page yet.
//
// The card is 620px of content plus 24px padding, 668px across, as the mockup renders it
// (the mockup has no border-box reset).
// Result colors are the students' colors, set inline.

const SKILLS = [
  { label: "Surface design", selected: true },
  { label: "Hand-block print", selected: true },
  { label: "CLO3D", selected: false },
  { label: "Available from January", selected: false },
] as const;

const RESULTS = [
  {
    name: "Aditi Rao",
    meta: "Textile design, final year. Chennai",
    projects: "4 projects",
    color: "#8E3328",
  },
  {
    name: "Farhan Qureshi",
    meta: "Textile design, third year. Jaipur",
    projects: "3 projects",
    color: "#3D4F6B",
  },
  {
    name: "Meera Iyer",
    meta: "Knitwear design, final year. Bengaluru",
    projects: "5 projects",
    color: "#C9A227",
  },
] as const;

function SearchIllustration() {
  return (
    <div
      role="img"
      aria-label="Example of a brand searching for a textile designer with block printing experience"
      data-surface="light"
      className="w-full max-w-[668px] bg-paper p-5 text-ink sm:p-6 xl:w-[668px]"
    >
      <div aria-hidden="true" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-13 leading-[normal] text-ink-2">Search talent</span>
          <div className="flex h-12 items-center border border-ink bg-card px-3.5 text-15 text-ink">
            <span className="truncate">Textile designer with block printing experience</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {SKILLS.map((skill) => (
            <span
              key={skill.label}
              className={cx(
                "inline-flex h-8 items-center rounded-full px-3 text-13 whitespace-nowrap",
                skill.selected ? "bg-indigo text-on-indigo" : "border border-line text-ink-2",
              )}
            >
              {skill.label}
            </span>
          ))}
        </div>

        <div className="flex flex-col">
          {RESULTS.map((result) => (
            <div
              key={result.name}
              className="flex items-center gap-3.5 border-t border-line py-3.5"
            >
              <div className="size-14 shrink-0" style={{ backgroundColor: result.color }} />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-16 leading-[normal] font-semibold">{result.name}</span>
                <span className="text-14 leading-[normal] text-ink-2">{result.meta}</span>
              </div>
              <span className="shrink-0 text-13 leading-[normal] font-semibold text-indigo">
                {result.projects}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export type BrandBandProps = Omit<ComponentProps<"section">, "children">;

export function BrandBand({ className, ...props }: BrandBandProps) {
  return (
    <section
      id="brands"
      aria-labelledby="brands-title"
      data-surface="dark"
      {...props}
      className={cx("bg-night text-ink", className)}
    >
      <div className="mx-auto flex max-w-[1440px] flex-col gap-12 px-5 py-16 md:px-16 md:py-24 xl:flex-row xl:items-center xl:gap-18">
        {/* 572px is the column the mockup leaves the headline at 1440, enough for two lines;
            between 1280 and 1440 the card gives way instead of the headline. */}
        <div className="flex flex-1 flex-col gap-6 xl:min-w-[572px]">
          <h2 id="brands-title" className="max-w-[620px] font-serif text-48 md:text-72">
            Hire by skill. See the whole process.
          </h2>
          <p className="max-w-[480px] text-18 leading-[1.55] text-ink-2">
            Search design students by what they can actually do, from draping to CLO3D to craft
            cluster work, and see every project from brief to final garment.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="onDark" size="lg">
              <Link href="/login">Start hiring</Link>
            </Button>
          </div>
        </div>

        <SearchIllustration />
      </div>
    </section>
  );
}
