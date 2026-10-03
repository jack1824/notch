import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Log in" };

// /login before accounts (M4): nothing links here any more (the landing page's buttons go to
// /onboarding and /studio), but a visitor who types the address gets a real next step, in
// the not-found page's layout: start a portfolio now, or go back to the homepage.

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[1440px] flex-col justify-center px-5 py-16 sm:px-16">
      <Link
        href="/"
        aria-label="Notch home"
        className="-mx-2 flex min-h-11 items-center gap-2.5 self-start px-2 text-ink"
      >
        <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
          <path d="M1 2 L17 2 L9 16 Z" className="fill-indigo" />
        </svg>
        <span className="font-serif text-28 leading-none">Notch</span>
      </Link>
      <h1 className="mt-10 font-serif text-56 leading-[0.95] sm:text-88">Accounts are coming</h1>
      <p className="mt-5 max-w-[520px] text-17 leading-[1.55] text-ink-2">
        Signing in with your email or Google comes soon. Until then, start your portfolio here: tell us what you
        study and your Studio opens with your first project.
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Link
          href="/onboarding"
          className="inline-flex h-12 items-center rounded-full bg-indigo px-6 text-15 font-semibold whitespace-nowrap text-on-indigo transition-colors hover:bg-indigo-hover"
        >
          Start your portfolio
        </Link>
        <Link
          href="/"
          className="inline-flex h-12 items-center rounded-full border border-line px-6 text-15 font-semibold whitespace-nowrap text-ink transition-colors hover:border-ink"
        >
          Go to the homepage
        </Link>
      </div>
    </main>
  );
}
