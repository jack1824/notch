import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { getPortfolio } from "@/lib/data/public";
import { demoPersonas } from "@/lib/demo";
import { disciplineLabel } from "@/lib/disciplines";

// The public demo: the seeded demo students (src/lib/demo.ts), each with their public
// portfolio and a way into their Studio (/demo/enter) without an account. A shareable link for
// anyone who wants to see inside Notch before signing up.

export const metadata: Metadata = {
  title: "See the demo",
  description: "Look around a design student's Studio and portfolio on Notch before you sign up.",
};

export const dynamic = "force-dynamic";

export default async function DemoPage() {
  const portfolios = (await Promise.all(demoPersonas().map((username) => getPortfolio(username)))).filter(
    (portfolio) => portfolio !== null,
  );

  return (
    <main className="min-h-dvh bg-paper text-ink">
      <div className="mx-auto flex max-w-[880px] flex-col gap-12 px-4 py-14 md:px-8 md:py-20">
        <header className="flex flex-col gap-4">
          <Logo size="app" className="self-start" />
          <h1 className="font-serif text-44 leading-[1.05] md:text-60">See inside a student&rsquo;s Studio</h1>
          <p className="max-w-[560px] text-17 leading-[1.55] text-ink-2">
            Pick a student and look around: their projects, Swatchbook, tools and published portfolio. No
            account needed. The demo is shared, so other visitors may see what you change, and it resets
            from time to time.
          </p>
        </header>

        <ul className="grid gap-6 md:grid-cols-2">
          {portfolios.map(({ profile, projects }) => {
            const facts = [disciplineLabel(profile.discipline), profile.year, profile.city].filter(Boolean).join(", ");
            return (
              <li key={profile.username} className="flex flex-col gap-5 border border-line bg-card p-6">
                <div className="flex flex-col gap-1">
                  <h2 className="font-serif text-30 leading-[1.15]">{profile.full_name}</h2>
                  {facts ? <p className="text-15 text-ink-2">{facts}</p> : null}
                </div>
                {profile.bio ? <p className="text-15 leading-[1.55] text-ink-2">{profile.bio}</p> : null}
                <p className="text-14 text-ink-2">
                  {projects.length === 1 ? "1 published project" : `${projects.length} published projects`}
                </p>
                <div className="mt-auto flex flex-wrap gap-3">
                  <Button asChild variant="primary" size="md">
                    <a href={`/demo/enter?as=${encodeURIComponent(profile.username)}`}>Open {profile.full_name.split(" ")[0]}&rsquo;s Studio</a>
                  </Button>
                  <Button asChild variant="outline" size="md">
                    <Link href={`/${profile.username}`}>View portfolio</Link>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>

        <footer className="flex flex-wrap items-center gap-4 border-t border-line pt-8">
          <p className="flex-1 text-15 text-ink-2">Ready to make your own?</p>
          <Button asChild variant="dark" size="md">
            <Link href="/onboarding">Start your portfolio</Link>
          </Button>
        </footer>
      </div>
    </main>
  );
}
