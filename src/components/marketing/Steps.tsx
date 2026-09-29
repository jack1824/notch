import type { ComponentProps } from "react";
import { cx } from "@/lib/cx";

// "From first reference to first offer" (Main.dc.html:90-117; docs/SCREENS.md, Homepage 4):
// the split section header and four numbered steps. Numbered because it is a sequence, so
// the mono 01 to 04 is on the allow-list. The mockup sets these captions at line-height
// normal (1.3 for Hanken Grotesk); leading-[normal] keeps that where the size token's own
// line height differs.

const STEPS = [
  {
    title: "Collect",
    body: "Save from Pinterest, Instagram, any website or your camera. Everything gets tagged by color, fabric and silhouette.",
  },
  {
    title: "Create",
    body: "Move each project from brief to final garment. Drag references in, build tech packs and line-ups as you go.",
  },
  {
    title: "Publish",
    body: "One click turns a finished project into an editorial portfolio page, a PDF, a Reel and a 3D ad.",
  },
  {
    title: "Get found",
    body: "Brands search by skill and see your whole process. You see who looked, and what caught their eye.",
  },
] as const;

export type StepsProps = Omit<ComponentProps<"section">, "children">;

export function Steps({ className, ...props }: StepsProps) {
  return (
    <section
      aria-labelledby="steps-title"
      {...props}
      className={cx(
        "mx-auto flex max-w-[1440px] flex-col gap-10 px-5 pt-16 pb-16 md:px-16 md:pt-24 md:pb-22 lg:gap-12",
        className,
      )}
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
        <h2 id="steps-title" className="max-w-[640px] font-serif text-40 md:text-64">
          From first reference to first offer
        </h2>
        <p className="max-w-[380px] text-17 text-ink-2">
          Everything you do in the Studio feeds your portfolio, so it builds itself while you
          work.
        </p>
      </div>

      <ol className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex flex-col gap-3.5 border-t-2 border-ink pt-4.5">
            <span className="font-mono text-13 leading-[normal] text-indigo">
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3 className="text-22 leading-[normal] font-semibold">{step.title}</h3>
            <p className="text-16 leading-[1.55] text-ink-2">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
