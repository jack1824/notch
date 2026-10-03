import type { ComponentProps } from "react";

import { cx } from "@/lib/cx";
import type { CraftChapterView, PictureView } from "@/lib/data/public";
import { paragraphsOf } from "@/lib/pdf/layout";

import { Picture } from "./Picture";
import { RevealGroup } from "./RevealGroup";
import type { ChapterLayout } from "./template-look";

export interface CraftChapterProps extends Omit<ComponentProps<"section">, "children" | "id"> {
  chapter: CraftChapterView;
  /** The project template's picture side (Chapter's layout); a line-up keeps the text beside the steps. */
  layout?: ChapterLayout;
}

// The same section frame and heading as Chapter, so a craft study reads as one of the
// project's chapters and ChapterNav tracks it like the others.
const section =
  "scroll-mt-[var(--chapter-nav-height,68px)] px-5 pt-10 outline-none md:scroll-mt-[var(--chapter-nav-height,73px)] md:px-20 md:pt-14";
const heading = "font-serif text-28 leading-[1.05] md:text-40 md:leading-[1.05]";
const subheading = "text-15 font-semibold text-ink";
const prose = "max-w-[640px] text-16 leading-[1.65] whitespace-pre-line text-ink-2";

function Paragraphs({ text, className }: { text: string; className: string }) {
  return paragraphsOf(text).map((paragraph, index) => (
    <p key={index} className={className}>
      {paragraph}
    </p>
  ));
}

/** A step's photos: up to three 4:3 tiles a row, revealed as they scroll in. */
function StepPictures({ pictures, label }: { pictures: PictureView[]; label: string }) {
  return (
    <RevealGroup
      role="group"
      aria-label={`${label}, ${pictures.length} ${pictures.length === 1 ? "picture" : "pictures"}`}
      className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:gap-3"
    >
      {pictures.map((picture, index) => (
        <div key={`${picture.id}-${index}`} data-draw-in="" className="min-w-0">
          <Picture picture={picture} className="aspect-[4/3] w-full" />
        </div>
      ))}
    </RevealGroup>
  );
}

/**
 * A craft study on the public project page (docs/SCREENS.md §19: "published, it becomes a
 * portfolio chapter"; CraftDoc.dc.html): the study's title in the chapter heading, where and
 * when the student visited and the artisans who agreed to be credited, by their credit; then
 * the process step by step (numbered as in the Studio, with the step's photos), the tools and
 * materials, the motifs with their meaning as the artisans told it, and the student's design
 * interventions. Only what publicCraftDoc lets out reaches it: consenting artisans, no
 * placeholders, no private names.
 */
export function CraftChapter({ chapter, layout = "beside", className, ...props }: CraftChapterProps) {
  const headingId = `${chapter.anchor}-heading`;
  return (
    <section
      {...props}
      id={chapter.anchor}
      tabIndex={-1}
      aria-labelledby={headingId}
      className={cx(section, className)}
    >
      <div
        className={cx(
          "flex flex-col gap-6 lg:flex-row lg:gap-10 xl:gap-14",
          layout === "beside-reverse" && "lg:flex-row-reverse",
        )}
      >
        <div className="flex shrink-0 flex-col gap-3 lg:w-[300px] xl:w-[360px]">
          <h3 id={headingId} className={heading}>
            <span className="sr-only">{`${chapter.label}: `}</span>
            {chapter.title}
          </h3>
          <p className="text-14 text-ink-2">{chapter.label}</p>
          {chapter.meta && <p className="font-mono text-12 whitespace-pre-wrap text-ink-2">{chapter.meta}</p>}
          {chapter.artisans && <p className="max-w-[560px] text-16 leading-[1.6] text-ink-2">{chapter.artisans}</p>}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-8">
          {chapter.steps.length > 0 && (
            <ol aria-label="Process" className="flex flex-col border-b border-line-soft">
              {chapter.steps.map((step) => (
                <li key={step.number} className="flex gap-4 border-t border-line-soft py-4">
                  <span aria-hidden="true" className="w-6 shrink-0 pt-0.5 font-mono text-12 text-indigo">
                    {step.number}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    {step.title && <h4 className={subheading}>{step.title}</h4>}
                    {step.notes && <Paragraphs text={step.notes} className={prose} />}
                    {step.pictures.length > 0 && (
                      <StepPictures pictures={step.pictures} label={step.title || `Step ${step.number}`} />
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}

          {chapter.tools && (
            <div className="flex flex-col gap-1.5">
              <h4 className={subheading}>Tools and materials</h4>
              <Paragraphs text={chapter.tools} className={prose} />
            </div>
          )}

          {chapter.motifs.length > 0 && (
            <div className="flex flex-col gap-3">
              <h4 className={subheading}>Motifs</h4>
              <ul className="grid grid-cols-1 gap-x-3 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
                {chapter.motifs.map((motif, index) => (
                  <li key={`${motif.name}-${index}`} className="flex min-w-0 flex-col gap-2">
                    {motif.picture && <Picture picture={motif.picture} className="aspect-square w-full" />}
                    {motif.name && <span className="text-15 font-semibold text-ink">{motif.name}</span>}
                    {motif.meaning && (
                      <span className="text-15 leading-[1.55] whitespace-pre-line text-ink-2">{motif.meaning}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {chapter.interventions && (
            <div className="flex flex-col gap-1.5">
              <h4 className={subheading}>Design interventions</h4>
              <Paragraphs text={chapter.interventions} className={prose} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
