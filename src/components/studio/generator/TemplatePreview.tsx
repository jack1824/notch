"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ComponentProps, type CSSProperties } from "react";
import { GarmentFlat, type Garment } from "@/components/ui/GarmentPlaceholder";
import { strokeOn } from "@/lib/color";
import { cx } from "@/lib/cx";
import { titleWeight, type PortfolioTemplate } from "@/lib/templates";
import type { Hex } from "@/lib/types";
import { templateFont } from "./fonts";

// The live preview page of the portfolio generator (Generator.dc.html:43-54, the template
// logic :87-94): one spread of the project in the chosen template, 620 x 440, the picture
// half with the hero picture (the stored photo, or its color with the garment flat), the
// text half with the kicker, title, body and two supporting pictures (photos, or colors).
//
// It scales as a whole to fit its pane. Every length is a multiple of --u, one mockup pixel:
// 1px while the pane is at least 616px wide (the width the mockup's page actually renders
// at in its 672px pane at 1440), and 1/616 of the pane below that. The unit comes from
// container query units on the figure, so the page is laid out, not transformed, at every
// size: the text stays crisp and wraps exactly as it does at full size.
//
// The body gets the room the title leaves: a long title in a large face (Zine) leaves one
// line, a short one seven. The paragraph is clamped to the whole lines that fit, measured
// with a ResizeObserver, so a line is never cut in half (until then the box clips it).

/** A length of n mockup pixels. */
const u = (n: number) => `calc(${n} * var(--u))`;

const BODY_LINE_HEIGHT = 1.6;

const KICKER: Record<PortfolioTemplate["kicker"], { className: string; size: number }> = {
  mono: { className: "font-mono", size: 11 },
  bold: { className: "font-bold", size: 12 },
  normal: { className: "opacity-70", size: 12 },
};

/** A picture on the preview page: a stored photo, or a color tile while there is none. */
export interface PreviewPicture {
  key: string;
  color: Hex;
  /** The stored image, or null for a color tile. */
  src: string | null;
}

export interface TemplatePreviewProps extends ComponentProps<"figure"> {
  template: PortfolioTemplate;
  /** The project title, set in the template's face. */
  title: string;
  /** The small line over the title. */
  kicker: string;
  body: string;
  /** The picture half: the hero photo, or its color with the project's garment flat. */
  hero: Omit<PreviewPicture, "key">;
  garment: Garment;
  /** The two supporting pictures under the text. */
  supporting: PreviewPicture[];
}

export function TemplatePreview({
  template,
  title,
  kicker,
  body,
  hero,
  garment,
  supporting,
  className,
  ...props
}: TemplatePreviewProps) {
  const kick = KICKER[template.kicker];
  const face = templateFont(template.font);
  const bodyBox = useRef<HTMLDivElement>(null);
  const [bodyLines, setBodyLines] = useState<number | null>(null);

  useEffect(() => {
    const box = bodyBox.current;
    const text = box?.firstElementChild;
    if (!box || !(text instanceof HTMLElement)) return;
    // Fires once on observe, then whenever the room changes: another template, a web font
    // arriving, the pane resizing.
    const observer = new ResizeObserver(() => {
      const lineHeight = parseFloat(getComputedStyle(text).fontSize) * BODY_LINE_HEIGHT;
      if (lineHeight > 0) setBodyLines(Math.max(1, Math.floor((box.clientHeight + 0.5) / lineHeight)));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return (
    <figure className={cx("@container w-full", className)} {...props}>
      <div
        className="mx-auto flex overflow-hidden shadow-preview transition-colors"
        style={
          {
            "--u": "min(1px, 100cqw / 616)",
            width: "min(620px, 100cqw)",
            height: u(440),
            // "column" (Runway) is previewed side by side, as the mockup does (:89).
            flexDirection: template.direction === "row-reverse" ? "row-reverse" : "row",
            backgroundColor: template.background,
            color: template.foreground,
          } as CSSProperties
        }
      >
        <div
          className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden"
          style={{ backgroundColor: hero.color }}
        >
          {hero.src ? (
            // The caption names the preview; the pictures in it are decorative. The page's
            // largest picture, on screen at load.
            <Image src={hero.src} alt="" fill unoptimized loading="eager" className="object-cover" />
          ) : (
            <GarmentFlat
              garment={garment}
              tone={strokeOn(hero.color)}
              strokeWidth={0.8}
              detail={false}
              className="shrink-0"
              style={{ width: u(170), height: u(238) }}
            />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col" style={{ padding: u(32), gap: u(14) }}>
          <p className={cx("leading-[normal]", kick.className)} style={{ fontSize: u(kick.size) }}>
            {kicker}
          </p>
          <p
            className={face.className}
            style={{ ...face.style, fontSize: u(template.titleSize), lineHeight: 1, fontWeight: titleWeight(template) }}
          >
            {title}
          </p>
          <div ref={bodyBox} className="min-h-0 flex-1 overflow-hidden">
            <p
              className="opacity-80"
              style={{
                fontSize: u(13),
                lineHeight: BODY_LINE_HEIGHT,
                ...(bodyLines === null
                  ? null
                  : { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: bodyLines, overflow: "hidden" }),
              }}
            >
              {body}
            </p>
          </div>
          <div aria-hidden="true" className="grid shrink-0 grid-cols-2" style={{ gap: u(8) }}>
            {supporting.map((picture) => (
              <div
                key={picture.key}
                className="relative overflow-hidden"
                style={{ height: u(110), backgroundColor: picture.color }}
              >
                {picture.src ? <Image src={picture.src} alt="" fill unoptimized className="object-cover" /> : null}
              </div>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="sr-only">{`Preview of ${title} in the ${template.name} template`}</figcaption>
    </figure>
  );
}
