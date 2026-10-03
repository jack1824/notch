import type { Metadata } from "next";
import Link from "next/link";
import { getPortfolio } from "@/lib/data/public";
import { disciplineLabel } from "@/lib/disciplines";

// Shareable reference page showing both demo personas. Use this URL when sharing
// Notch with collaborators, students, or investors so they can explore both branches.

export const metadata: Metadata = {
  title: "Notch — Demo portfolios",
  description: "Two live demo portfolios showing Notch: a textile design student and a fashion design student.",
};

async function getDemoProfile(username: string) {
  const portfolio = await getPortfolio(username);
  if (!portfolio) return null;
  return portfolio.profile;
}

export default async function DemoPage() {
  const [aditi, kabir] = await Promise.all([getDemoProfile("aditirao"), getDemoProfile("kabirmenon")]);

  const personas = [
    {
      profile: aditi,
      username: "aditirao",
      color: "#B5603E",
      accent: "bg-[#B5603E]",
      branch: "Textile design",
      tools: ["Repeat Maker", "Colorway Studio", "Weave Draft Studio", "Print Studio"],
    },
    {
      profile: kabir,
      username: "kabirmenon",
      color: "#2A4A3E",
      accent: "bg-[#2A4A3E]",
      branch: "Fashion design",
      tools: ["Range Planner", "Fit Log", "Tech Pack Builder", "Sample Log"],
    },
  ].filter((p) => p.profile !== null);

  return (
    <main className="min-h-screen bg-paper text-ink">
      <div className="mx-auto max-w-3xl px-6 py-16 md:py-24">
        <header className="mb-14">
          <p className="mb-3 text-14 font-medium tracking-widest uppercase text-ink-2">Notch — Demo</p>
          <h1 className="font-serif text-44 leading-tight md:text-60">Two students.<br />Two branches.</h1>
          <p className="mt-5 max-w-lg text-17 leading-relaxed text-ink-2">
            Browse either portfolio below, or open the Studio with their account to explore every feature — no sign-in needed.
          </p>
        </header>

        <div className="flex flex-col gap-8">
          {personas.map(({ profile, username, accent, branch, tools }) => {
            if (!profile) return null;
            const discipline = disciplineLabel(profile.discipline);
            return (
              <article key={username} className="flex flex-col gap-5 rounded-lg border border-line p-6 md:p-8">
                <div className="flex items-start gap-4">
                  <div className={`${accent} mt-1 h-10 w-10 shrink-0 rounded-full`} aria-hidden />
                  <div>
                    <h2 className="font-serif text-28 leading-snug">{profile.full_name}</h2>
                    <p className="mt-0.5 text-15 text-ink-2">
                      {discipline}
                      {profile.city ? ` · ${profile.city}` : ""}
                      {profile.year ? ` · ${profile.year}` : ""}
                    </p>
                  </div>
                </div>

                {profile.bio ? <p className="text-16 leading-relaxed text-ink-2">{profile.bio}</p> : null}

                <div>
                  <p className="mb-2 text-13 font-semibold uppercase tracking-wider text-ink-3">{branch} tools</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {tools.map((tool) => (
                      <li key={tool} className="rounded-full border border-line px-3 py-1 text-13 text-ink-2">
                        {tool}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Link
                    href={`/${username}`}
                    className="inline-flex items-center rounded-full bg-ink px-5 py-2.5 text-14 font-semibold text-paper transition-opacity hover:opacity-80"
                  >
                    View portfolio →
                  </Link>
                  <Link
                    href={`/dev/persona?as=${username}`}
                    className="inline-flex items-center rounded-full border border-line px-5 py-2.5 text-14 font-semibold text-ink transition-colors hover:bg-ink/5"
                  >
                    Open Studio
                  </Link>
                </div>
              </article>
            );
          })}
        </div>

        <footer className="mt-16 border-t border-line pt-8">
          <p className="text-14 text-ink-3">
            Built with{" "}
            <a href="https://github.com/jack1824/notch" className="underline hover:text-ink">
              Next.js · Tailwind · Supabase
            </a>
            . Both portfolios run on demo data seeded at startup — changes reset on the next deploy.
          </p>
        </footer>
      </div>
    </main>
  );
}
