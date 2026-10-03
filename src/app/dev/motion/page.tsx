import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Rotate3d } from "lucide-react";
import { MotionPreview, type MotionLength } from "@/components/motion/MotionPreview";
import { MotionPreviewDialog } from "@/components/motion/MotionPreviewDialog";
import { CAMERA_MOVES } from "@/components/motion/moves";
import { Button } from "@/components/ui/Button";
import type { Garment } from "@/components/ui/GarmentPlaceholder";
import { Logo } from "@/components/ui/Logo";
import { cx } from "@/lib/cx";
import { getShowcase } from "@/lib/data/public";
import { COLORS, ID, PLACEHOLDER_GARMENT, SHOWCASE_ID } from "@/lib/mock";
import type { Hex, UUID } from "@/lib/types";

// The motion ad preview on its own: the dialog behind "Turn in 3D" on the homepage, the
// mockup's frame at full size (MotionAd.dc.html:41-57), every camera move on the four
// homepage garments (Main.dc.html:126-151), the lengths and the credit. A development page:
// it 404s in production builds unless NOTCH_DEV_PAGES=1.

export const metadata: Metadata = {
  title: "Motion ad preview",
  robots: { index: false, follow: false },
};

interface Sample {
  id: UUID;
  garment: Garment;
  color: Hex;
  /** Under each small preview: "Madder red dress". */
  label: string;
  /** The line beside the dialog's trigger, as on the homepage hero. */
  caption: string;
  title: string;
  subtitle: string;
}

/** The homepage's graduate show (Main.dc.html:119-156): the seed's four projects, in its order. Prototype data, on a development page. */
const SHOWCASE: UUID[] = [
  ID.project.monsoon,
  SHOWCASE_ID.project.kabirIndigo,
  SHOWCASE_ID.project.meeraKolam,
  SHOWCASE_ID.project.rheaMoss,
];

/** Color names by hex, so a garment is labelled by its color's name. */
const COLOR_NAMES = new Map<string, string>(
  Object.values(COLORS).map(({ hex, name }) => [hex.toLowerCase(), name]),
);

/**
 * The homepage's four garments (getShowcase), with the ad text the tool would suggest and
 * the homepage hero uses: the project's short title, the part before the first comma, and
 * the student's name and discipline.
 */
async function showcaseSamples(): Promise<Sample[]> {
  return (await getShowcase(SHOWCASE)).flatMap(({ card }) => {
    const garment = PLACEHOLDER_GARMENT[card.id] ?? null;
    const { color } = card.hero;
    if (!garment) return [];
    const discipline = card.owner.discipline.toLowerCase();
    const colorName = COLOR_NAMES.get(color.toLowerCase());
    return [
      {
        id: card.id,
        garment,
        color,
        label: colorName ? `${colorName} ${garment}` : `${garment[0].toUpperCase()}${garment.slice(1)}`,
        caption: `${card.title}. ${card.owner.fullName}, ${discipline}`,
        title: card.title.split(",")[0].trim(),
        subtitle: `${card.owner.fullName}, ${discipline}`,
      },
    ];
  });
}

interface LengthSample {
  sample: Sample;
  length: MotionLength;
  credit: boolean;
  note: string;
}

function lengthsFor(monsoon: Sample): LengthSample[] {
  return [
    { sample: monsoon, length: 6, credit: true, note: "6 s" },
    { sample: monsoon, length: 10, credit: true, note: "10 s, the default" },
    { sample: monsoon, length: 15, credit: false, note: "15 s, without the credit" },
    {
      // A light garment the showcase does not have, written by hand.
      sample: { ...monsoon, color: COLORS.rawKhadi.hex },
      length: 10,
      credit: true,
      note: "Raw khadi: a light wall is held down so the credit reads",
    },
  ];
}

function sampleProps({ garment, color, title, subtitle }: Sample) {
  return { garment, color, title, subtitle };
}

function Section({
  id,
  title,
  intro,
  children,
}: {
  id: string;
  title: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="mt-12 flex flex-col gap-6 border-t border-line pt-12"
    >
      <div className="flex flex-col gap-3">
        <h2 id={`${id}-title`} className="font-serif text-34">
          {title}
        </h2>
        <p className="max-w-[640px] text-15 text-ink-2">{intro}</p>
      </div>
      {children}
    </section>
  );
}

/** The dark stage of the motion ad tool (MotionAd.dc.html:41). */
function Stage({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div data-surface="dark" className={cx("bg-night", className)}>
      {children}
    </div>
  );
}

export default async function MotionDevPage() {
  if (process.env.NODE_ENV === "production" && process.env.NOTCH_DEV_PAGES !== "1") {
    notFound();
  }

  const samples = await showcaseSamples();
  const [monsoon] = samples;
  if (!monsoon) notFound();

  return (
    <div className="min-h-dvh bg-paper">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-9">
          <Logo size="app" />
          <Link
            href="/dev"
            className="-mx-2 flex min-h-11 items-center px-2 text-15 font-medium text-ink transition-colors hover:text-indigo"
          >
            All pages
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-5 pt-12 pb-24 sm:px-9 sm:pt-16">
        <h1 className="font-serif text-44">Motion ad preview</h1>
        <p className="mt-4 max-w-[620px] text-16 text-ink-2">
          The parallax preview behind “Turn in 3D” on the homepage and the motion ad tool. The
          real ad, made from the depth in a photo, comes later. Turn on reduced motion to
          check the still end poses. This page only exists in development.
        </p>

        <Section
          id="dialog"
          title="In a dialog"
          intro="Opens from the homepage hero. Focus moves into the dialog and back to the button on close; Escape and a click outside close it. The preview shrinks on shorter screens so the camera moves stay in view."
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 bg-canvas pattern-dots p-6 sm:p-9">
            <span className="text-14 text-ink-2">{monsoon.caption}</span>
            <MotionPreviewDialog {...sampleProps(monsoon)}>
              <Button variant="outline" size="sm" icon={Rotate3d} className="bg-card">
                Turn in 3D
              </Button>
            </MotionPreviewDialog>
          </div>
        </Section>

        <Section
          id="full-size"
          title="Full size"
          intro="The frame at 300 by 533, as on the tool's stage, looping Orbit over 10 seconds."
        >
          <Stage className="flex justify-center px-5 py-12 sm:py-16">
            <MotionPreview {...sampleProps(monsoon)} move="orbit" />
          </Stage>
        </Section>

        <Section
          id="moves"
          title="Every move on every garment"
          intro="The backdrop is mixed from the garment color, so each garment gets its own wall and floor. The small size is 216 by 384."
        >
          <Stage className="flex flex-col gap-10 py-8 sm:py-10">
            {CAMERA_MOVES.map((move) => (
              <div key={move.value} className="flex flex-col gap-4">
                <h3 className="px-5 text-15 font-semibold sm:px-10">{move.label}</h3>
                {/* The rows scroll sideways on narrow screens, so they take focus for the
                    arrow keys. */}
                <ul
                  aria-label={`${move.label} on each garment`}
                  tabIndex={0}
                  className="flex gap-8 overflow-x-auto px-5 pb-2 sm:px-10"
                >
                  {samples.map((sample) => (
                    <li key={sample.id} className="flex shrink-0 flex-col gap-3">
                      <MotionPreview {...sampleProps(sample)} move={move.value} size="sm" />
                      <span className="text-13 text-ink-2">{sample.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Stage>
        </Section>

        <Section
          id="lengths"
          title="Lengths, credit and a light garment"
          intro="One loop, out and back, lasts about as long as the ad. The credit is on by default. On a light garment the wall stays dark enough for the credit to keep 4.5:1."
        >
          <Stage className="py-8 sm:py-10">
            <ul
              aria-label="Lengths"
              tabIndex={0}
              className="flex gap-8 overflow-x-auto px-5 pb-2 sm:px-10"
            >
              {lengthsFor(monsoon).map(({ sample, length, credit, note }) => (
                <li key={note} className="flex w-[216px] shrink-0 flex-col gap-3">
                  <MotionPreview
                    {...sampleProps(sample)}
                    move="drift"
                    lengthSeconds={length}
                    credit={credit}
                    size="sm"
                  />
                  <span className="text-13 text-ink-2">{note}</span>
                </li>
              ))}
            </ul>
          </Stage>
        </Section>
      </main>
    </div>
  );
}
