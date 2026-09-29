import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RouteIndex } from "@/components/dev/RouteIndex";
import { Logo } from "@/components/ui/Logo";

// The development index: every route in the build and the component sheet. It took over
// the route list the M0 home page showed. A development page: it 404s in production builds
// unless NOTCH_DEV_PAGES=1.

export const metadata: Metadata = {
  title: "Development",
  robots: { index: false, follow: false },
};

export default function DevIndexPage() {
  if (process.env.NODE_ENV === "production" && process.env.NOTCH_DEV_PAGES !== "1") {
    notFound();
  }

  return (
    <div className="min-h-dvh bg-paper">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center px-5 sm:px-9">
          <Logo size="app" />
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-5 pt-12 pb-24 sm:px-9 sm:pt-16">
        <h1 className="font-serif text-44">Development</h1>
        <p className="mt-4 max-w-[620px] text-16 text-ink-2">
          Every route in the build, with the milestone that makes it real. Each design-system
          component, in every variant and state, is on the{" "}
          <Link
            href="/dev/components"
            className="font-semibold text-indigo underline-offset-4 transition-colors hover:text-indigo-hover hover:underline"
          >
            components page
          </Link>
          . This page only exists in development.
        </p>

        <div className="mt-12">
          <RouteIndex headingLevel="h2" />
        </div>
      </main>
    </div>
  );
}
