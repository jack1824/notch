import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Rotate3d } from "lucide-react";
import { MotionPreview, type MotionLength } from "@/components/motion/MotionPreview";
import { MotionPreviewDialog } from "@/components/motion/MotionPreviewDialog";
import { Button } from "@/components/ui/Button";
import type { Garment } from "@/components/ui/GarmentPlaceholder";
import { Logo } from "@/components/ui/Logo";
import { cx } from "@/lib/cx";
import { COLORS } from "@/lib/mock";
import type { CameraMove, PaletteColor } from "@/lib/types";

// The motion ad preview on its own: the dialog behind "Turn in 3D" on the homepage, the
// mockup's frame at full size (MotionAd.dc.html:41-57), every camera move on the four
// homepage garments (Main.dc.html:126-151), the lengths and the credit. A development page:
// it 404s in production builds unless NOTCH_DEV_PAGES=1.

export const metadata: Metadata = {
  title: "Motion ad preview",
  robots: { index: false, follow: false },
};

interface Sample {
  garment: Garment;
  color: PaletteColor;
  title: string;
  subtitle: string;
}

// The homepage's four garments, with the ad text the tool would suggest: the project's short
// title and the student's name and discipline.
const SAMPLES: Sample[] = [
  {
    garment: "dress",
    color: COLORS.madderRed,
    title: "Monsoon",
    subtitle: "Aditi Rao, textile design",
  },
  {
    garment: "jacket",
    color: COLORS.indigo,
    title: "Indigo workwear",
    subtitle: "Kabir Menon, fashion design",
  },
  {
    garment: "kurta",
    color: COLORS.turmeric,
    title: "Kolam",
    subtitle: "Meera Iyer, knitwear design",
  },
  {
    garment: "trouser",
    color: COLORS.moss,
    title: "Moss",
    subtitle: "Rhea D'Souza, fashion design",
  },
];

const [MONSOON] = SAMPLES;

// CAMERA_MOVES lives in a client module, which a server component cannot read, so the
// names are repeated here.
const MOVES: { value: CameraMove; label: string }[] = [
  { value: "orbit", label: "Orbit" },
  { value: "push_in", label: "Push in" },
  { value: "float", label: "Float" },
  { value: "drift", label: "Drift" },
];

const LENGTHS: { sample: Sample; length: MotionLength; credit: boolean; note: string }[] = [
  { sample: MONSOON, length: 6, credit: true, note: "6 s" },
  { sample: MONSOON, length: 10, credit: true, note: "10 s, the default" },
  { sample: MONSOON, length: 15, credit: false, note: "15 s, without the credit" },
  {
    sample: {
      garment: "dress",
      color: COLORS.rawKhadi,
      title: "Monsoon",
      subtitle: "Aditi Rao, textile design",
    },
    length: 10,
    credit: true,
    note: "Raw khadi: a light wall is held down so the credit reads",
  },
];

const GARMENT_NAMES: Record<Garment, string> = {
  dress: "dress",
  jacket: "jacket",
  kurta: "kurta",
  trouser: "trouser",
};

function sampleProps({ garment, color, title, subtitle }: Sample) {
  return { garment, color: color.hex, title, subtitle };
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

export default function MotionDevPage() {
  if (process.env.NODE_ENV === "production" && process.env.NOTCH_DEV_PAGES !== "1") {
    notFound();
  }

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
            <span className="text-14 text-ink-2">
              Monsoon, reworked in khadi. Aditi Rao, textile design
            </span>
            <MotionPreviewDialog {...sampleProps(MONSOON)}>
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
            <MotionPreview {...sampleProps(MONSOON)} move="orbit" />
          </Stage>
        </Section>

        <Section
          id="moves"
          title="Every move on every garment"
          intro="The backdrop is mixed from the garment color, so each garment gets its own wall and floor. The small size is 216 by 384."
        >
          <Stage className="flex flex-col gap-10 py-8 sm:py-10">
            {MOVES.map((move) => (
              <div key={move.value} className="flex flex-col gap-4">
                <h3 className="px-5 text-15 font-semibold sm:px-10">{move.label}</h3>
                <ul
                  aria-label={`${move.label} on each garment`}
                  className="flex gap-8 overflow-x-auto px-5 pb-2 sm:px-10"
                >
                  {SAMPLES.map((sample) => (
                    <li key={sample.garment} className="flex shrink-0 flex-col gap-3">
                      <MotionPreview {...sampleProps(sample)} move={move.value} size="sm" />
                      <span className="text-13 text-ink-2">
                        {sample.color.name} {GARMENT_NAMES[sample.garment]}
                      </span>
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
            <ul aria-label="Lengths" className="flex gap-8 overflow-x-auto px-5 pb-2 sm:px-10">
              {LENGTHS.map(({ sample, length, credit, note }) => (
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
