import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CreateStudentForm } from "@/components/dev/CreateStudentForm";
import { ResetDataButton } from "@/components/dev/ResetDataButton";
import { RouteIndex } from "@/components/dev/RouteIndex";
import { Logo } from "@/components/ui/Logo";
import { studentOf } from "@/lib/data/session";
import { currentStudentUsername } from "@/lib/data/persona";
import { DISCIPLINES, disciplineLabel } from "@/lib/disciplines";
import { readTables } from "@/lib/store/db";

// The development index: the persona switch, every route in the build and the component
// sheet. It took over the route list the M0 home page showed. A development page: it 404s in
// production builds unless NOTCH_DEV_PAGES=1.
//
// "View the Studio as" lists every student in the store, with their branch, and signs this
// server's Studio in as one of them (/dev/persona sets this instance's cookie and opens the
// Studio) until M4 brings accounts; "Create a test student" adds an empty one. Plain links,
// not <Link>: the switch is a route handler, and a full load starts the Studio fresh.
//
// "Local data" resets the local store (.data/notch.json) to the seed, throwing away every
// change made in the Studio (src/app/dev/actions.ts).

export const metadata: Metadata = {
  title: "Development",
  robots: { index: false, follow: false },
};

export default async function DevIndexPage() {
  if (process.env.NODE_ENV === "production" && process.env.NOTCH_DEV_PAGES !== "1") {
    notFound();
  }
  const [t, username] = await Promise.all([readTables(), currentStudentUsername()]);
  const current = studentOf(t, username).username;
  const branches = DISCIPLINES.filter((discipline) => discipline.available).map(({ key, label }) => ({ key, label }));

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
          Choose which student the Studio shows, then open any route in the build, with the
          milestone that makes it real. Each design-system
          component, in every variant and state, is on the{" "}
          <Link
            href="/dev/components"
            className="font-semibold text-indigo underline-offset-4 transition-colors hover:text-indigo-hover hover:underline"
          >
            components page
          </Link>
          . This page only exists in development.
        </p>

        <div className="mt-12 grid gap-10 sm:grid-cols-3 sm:gap-8">
          <section aria-labelledby="dev-persona">
            <h2 id="dev-persona" className="border-b border-ink pb-3 text-15 font-semibold">
              View the Studio as
            </h2>
            <ul>
              {t.profiles.map((persona) => {
                const isCurrent = persona.username === current;
                return (
                  <li key={persona.id} className="border-b border-line">
                    <a
                      href={`/dev/persona?as=${encodeURIComponent(persona.username)}`}
                      aria-current={isCurrent ? "true" : undefined}
                      className="flex min-h-11 items-center justify-between gap-4 py-2 text-15 text-ink transition-colors hover:text-indigo"
                    >
                      <span className={isCurrent ? "font-semibold" : undefined}>
                        {persona.full_name}
                        {isCurrent ? <span className="font-normal text-ink-2">, viewing now</span> : null}
                      </span>
                      <span className="shrink-0 text-13 text-chalk">{disciplineLabel(persona.discipline)}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
            <h3 className="mt-8 mb-3 text-15 font-semibold">Create a test student</h3>
            <p className="mb-4 text-14 text-ink-2">
              An empty student: no projects, pictures or visits. Their first project starts with
              their branch&rsquo;s stages.
            </p>
            <CreateStudentForm branches={branches} />
          </section>
          <section aria-labelledby="dev-data" className="sm:col-span-2">
            <h2 id="dev-data" className="border-b border-ink pb-3 text-15 font-semibold">
              Local data
            </h2>
            <p className="mt-3 mb-4 max-w-[520px] text-15 text-ink-2">
              The Studio saves to .data/notch.json on this machine, starting from the mock data.
              Reset it to start again from that seed.
            </p>
            <ResetDataButton />
          </section>
        </div>

        <div className="mt-12">
          <RouteIndex headingLevel="h2" />
        </div>
      </main>
    </div>
  );
}
