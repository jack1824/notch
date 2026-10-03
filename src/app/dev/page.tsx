import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ClearVisitsButton } from "@/components/dev/ClearVisitsButton";
import { CreateStudentForm } from "@/components/dev/CreateStudentForm";
import { ResetDataButton } from "@/components/dev/ResetDataButton";
import { RouteIndex } from "@/components/dev/RouteIndex";
import { SignOutButton } from "@/components/dev/SignOutButton";
import { Logo } from "@/components/ui/Logo";
import { studentOf } from "@/lib/data/session";
import { instancePersona, isPersonaUsername, PERSONA_COOKIE } from "@/lib/data/persona";
import { DISCIPLINES, disciplineLabel } from "@/lib/disciplines";
import { readTables } from "@/lib/store/db";

// The development index: who the Studio shows, every route in the build and the component
// sheet. A development page: it 404s in production builds unless NOTCH_DEV_PAGES=1.
//
// "Students" lists every student in the store (round 3: personas are students in the store),
// newest last, with their branch, projects and portfolio, and signs this server's Studio in as
// any of them (/dev/persona sets this instance's cookie and opens the Studio) until M4 brings
// accounts. It says which server this is (NOTCH_INSTANCE) and whether the student shown is
// signed in or the server's default; "Sign out" forgets the signed-in student, so onboarding
// treats the browser as someone new. "Create a test student" adds an empty one. Plain links,
// not <Link>, for the switch: it is a route handler, and a full load starts the Studio fresh.
//
// "Local data" clears the recorded visits or resets the local store (.data/notch.json) to the
// seed, throwing away every change made in the Studio (src/app/dev/actions.ts).

export const metadata: Metadata = {
  title: "Development",
  robots: { index: false, follow: false },
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default async function DevIndexPage() {
  if (process.env.NODE_ENV === "production" && process.env.NOTCH_DEV_PAGES !== "1") {
    notFound();
  }
  const [t, jar] = await Promise.all([readTables(), cookies()]);
  const cookie = jar.get(PERSONA_COOKIE)?.value;
  const signedIn = isPersonaUsername(cookie) && t.profiles.some((profile) => profile.username === cookie) ? cookie : null;
  // Signed out on /dev, or a cookie naming a student the store no longer has: the Studio sends
  // this browser to onboarding (studioSession). Without any cookie it shows the default, read only.
  const signedOut = cookie !== undefined && !signedIn;
  const current = studentOf(t, signedIn ?? "");
  const instance = process.env.NOTCH_INSTANCE?.trim();
  const defaultUsername = instancePersona();
  const branches = DISCIPLINES.filter((discipline) => discipline.available).map(({ key, label }) => ({ key, label }));
  const projectCounts = new Map<string, number>();
  for (const project of t.projects) projectCounts.set(project.owner_id, (projectCounts.get(project.owner_id) ?? 0) + 1);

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

        <div className="mt-12 grid gap-10 lg:grid-cols-3 lg:gap-8">
          <section aria-labelledby="dev-students" className="lg:col-span-2">
            <h2 id="dev-students" className="border-b border-ink pb-3 text-15 font-semibold">
              Students
            </h2>
            <div className="flex flex-col gap-3 border-b border-line py-4 sm:flex-row sm:items-start sm:justify-between">
              <p className="max-w-[560px] text-14 text-ink-2">
                {instance ? (
                  <>
                    This is the <span className="font-semibold text-ink">{instance}</span> server.{" "}
                  </>
                ) : null}
                {signedIn ? (
                  <>
                    Signed in as <span className="font-semibold text-ink">{current.full_name}</span>. Switching
                    here changes this server only.
                  </>
                ) : signedOut ? (
                  <>
                    Signed out on this server: the Studio sends this browser to onboarding, which
                    starts someone new. Choose a student below to sign in again.
                  </>
                ) : (
                  <>
                    Nobody is signed in on this server, so the Studio shows{" "}
                    <span className="font-semibold text-ink">{current.full_name}</span>
                    {defaultUsername === current.username ? ", its default student" : ", the first student in the store"},
                    read only: nothing saves until you choose a student below. Onboarding starts someone new.
                  </>
                )}
              </p>
              {signedIn ? <SignOutButton /> : null}
            </div>
            <ul>
              {t.profiles.map((student) => {
                const isCurrent = !signedOut && student.username === current.username;
                const projects = projectCounts.get(student.id) ?? 0;
                return (
                  <li
                    key={student.id}
                    className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-2"
                  >
                    <a
                      href={`/dev/persona?as=${encodeURIComponent(student.username)}`}
                      aria-current={isCurrent ? "true" : undefined}
                      aria-label={`View the Studio as ${student.full_name}`}
                      className="flex min-h-11 min-w-0 flex-1 flex-col justify-center text-ink transition-colors hover:text-indigo"
                    >
                      <span className="truncate text-15">
                        <span className={isCurrent ? "font-semibold" : undefined}>{student.full_name}</span>
                        {isCurrent ? (
                          <span className="text-ink-2">{signedIn ? ", viewing now" : ", viewing now, read only"}</span>
                        ) : null}
                      </span>
                      <span className="text-13 text-chalk">
                        {disciplineLabel(student.discipline)}, {plural(projects, "project", "projects")}
                      </span>
                    </a>
                    <Link
                      href={`/${student.username}`}
                      className="shrink-0 font-mono text-13 text-ink-2 transition-colors hover:text-indigo touch-target"
                      aria-label={`${student.full_name}'s portfolio, /${student.username}`}
                    >
                      /{student.username}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-labelledby="dev-create">
            <h2 id="dev-create" className="border-b border-ink pb-3 text-15 font-semibold">
              Create a test student
            </h2>
            <p className="mt-3 mb-4 text-14 text-ink-2">
              An empty student: no projects, pictures or visits. Their first project starts with
              their branch&rsquo;s stages.
            </p>
            <CreateStudentForm branches={branches} />
          </section>

          <section aria-labelledby="dev-data" className="lg:col-span-3">
            <h2 id="dev-data" className="border-b border-ink pb-3 text-15 font-semibold">
              Local data
            </h2>
            <div className="mt-3 grid gap-8 sm:grid-cols-2">
              <div>
                <p className="mb-4 max-w-[520px] text-15 text-ink-2">
                  {plural(t.events.length, "recorded visit", "recorded visits")} on this machine. Every
                  one is a test visit until the site is deployed.
                </p>
                <ClearVisitsButton />
              </div>
              <div>
                <p className="mb-4 max-w-[520px] text-15 text-ink-2">
                  The Studio saves to .data/notch.json on this machine, starting from the mock data.
                  Reset it to start again from that seed.
                </p>
                <ResetDataButton />
              </div>
            </div>
          </section>
        </div>

        <div className="mt-12">
          <RouteIndex headingLevel="h2" />
        </div>
      </main>
    </div>
  );
}
