import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/ui/Logo";
import { ToastProvider } from "@/components/ui/Toast";
import { ButtonSection } from "./_sections/ButtonSection";
import { CaptureSection } from "./_sections/CaptureSection";
import { ControlsSection } from "./_sections/ControlsSection";
import { GarmentSection } from "./_sections/GarmentSection";
import { MeasureSection } from "./_sections/MeasureSection";
import { MotionAdSection } from "./_sections/MotionAdSection";
import { PanelsSection } from "./_sections/PanelsSection";
import { RoundThreeSection } from "./_sections/RoundThreeSection";
import { ShareSection } from "./_sections/ShareSection";
import { StudioControlsSection } from "./_sections/StudioControlsSection";
import { SwatchSection } from "./_sections/SwatchSection";

// Every design-system component in each variant and state (BUILD_PLAN.md, M1). A
// development page: it 404s in production builds unless NOTCH_DEV_PAGES=1. One
// ToastProvider holds the toasts of every section, as the Studio shell holds the Studio's,
// so the page has one "Notifications" region.

export const metadata: Metadata = {
  title: "Components",
  robots: { index: false, follow: false },
};

const SECTIONS = [
  { id: "buttons", label: "Logo and buttons", Section: ButtonSection },
  { id: "controls", label: "Chips, tags, badges and segmented controls", Section: ControlsSection },
  { id: "panels", label: "Panels and avatars", Section: PanelsSection },
  { id: "measure", label: "Tape, ruler and spec labels", Section: MeasureSection },
  { id: "swatches", label: "Swatch cards and color dots", Section: SwatchSection },
  { id: "garments", label: "Garment placeholders", Section: GarmentSection },
  { id: "studio", label: "Fields, option pills, sheets and toasts", Section: StudioControlsSection },
  { id: "capture", label: "Palette tags, save to and item details", Section: CaptureSection },
  { id: "share", label: "Share page", Section: ShareSection },
  { id: "motion-ad", label: "Motion ad and PDF export", Section: MotionAdSection },
  { id: "round-3", label: "Portfolio pages, background removal and stages", Section: RoundThreeSection },
] as const;

export default function ComponentsPage() {
  if (process.env.NODE_ENV === "production" && process.env.NOTCH_DEV_PAGES !== "1") {
    notFound();
  }

  return (
    <ToastProvider>
      <div className="min-h-dvh bg-paper">
        <header className="border-b border-line">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-9">
            <Logo size="app" />
            <Link
              href="/"
              className="-mx-2 flex min-h-11 items-center px-2 text-15 font-medium text-ink transition-colors hover:text-indigo"
            >
              All pages
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-5 pt-12 pb-24 sm:px-9 sm:pt-16">
          <h1 className="font-serif text-44">Components</h1>
          <p className="mt-4 max-w-[620px] text-16 text-ink-2">
            Every design-system component in each variant and state, built from the approved
            mockups. Use Tab to check keyboard focus. This page only exists in development.
          </p>

          <nav aria-label="Sections" className="mt-8">
            <ul className="flex flex-wrap gap-x-6 gap-y-1">
              {SECTIONS.map(({ id, label }) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className="-mx-1 flex min-h-11 items-center px-1 text-14 font-semibold text-indigo transition-colors hover:text-indigo-hover"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {SECTIONS.map(({ id, Section }) => (
            <div key={id} id={id} className="scroll-mt-6 border-t border-line pt-12 pb-16 mt-12">
              <Section />
            </div>
          ))}
        </main>
      </div>
    </ToastProvider>
  );
}
