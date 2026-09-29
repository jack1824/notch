import Link from "next/link";
import { RouteIndex } from "@/components/dev/RouteIndex";
import { STAGE_COUNT, STAGES } from "@/lib/constants";
import { aditi, monsoonLook3, projects, projectStages } from "@/lib/mock";
import { currentStage, projectProgress } from "@/lib/progress";

// Temporary home for M0: shows that fonts, color tokens, the dark theme and mock data work,
// and links to every route. The homepage in docs/mockups/Main.dc.html replaces it in M2.

// Swatch classes must be written out in full for Tailwind to generate them. The hex is
// documentation; the swatch itself renders the live token.
const COLOR_TOKENS = [
  { name: "paper", hex: "#EFF0EB", swatch: "bg-paper" },
  { name: "paper-2", hex: "#E6E8E1", swatch: "bg-paper-2" },
  { name: "card", hex: "#F7F7F4", swatch: "bg-card" },
  { name: "canvas", hex: "#EEF0EA", swatch: "bg-canvas" },
  { name: "portfolio", hex: "#FAFAF8", swatch: "bg-portfolio" },
  { name: "line-soft", hex: "#DADBD5", swatch: "bg-line-soft" },
  { name: "line", hex: "#C9CBC3", swatch: "bg-line" },
  { name: "chalk", hex: "#62656F", swatch: "bg-chalk" },
  { name: "ink-2", hex: "#4A4D57", swatch: "bg-ink-2" },
  { name: "ink", hex: "#17181F", swatch: "bg-ink" },
  { name: "indigo", hex: "#2E3A87", swatch: "bg-indigo" },
  { name: "indigo-hover", hex: "#1E2766", swatch: "bg-indigo-hover" },
  { name: "indigo-soft", hex: "#DCDFEE", swatch: "bg-indigo-soft" },
  { name: "note", hex: "#FFF6CC", swatch: "bg-note" },
] as const;

const sampleMeasurement = monsoonLook3.measurements[0];
const sampleValue = sampleMeasurement.values[monsoonLook3.sample_size];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-6 border-t border-line py-12 md:py-16 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function PortfolioHeaderSample({ label }: { label: string }) {
  return (
    <div className="bg-portfolio p-6 text-ink sm:p-8">
      <p className="text-[13px] text-chalk">{label}</p>
      <p className="mt-5 font-serif text-[40px] leading-[0.95] sm:text-[48px]">{aditi.full_name}</p>
      <p className="mt-3 text-[15px] leading-[1.55] text-ink-2">
        {aditi.discipline}, {aditi.year.toLowerCase()}. {aditi.city}.
      </p>
      <div className="mt-6 flex flex-wrap gap-2.5" aria-hidden="true">
        <span className="inline-flex h-11 items-center whitespace-nowrap rounded-full border border-ink px-5 text-[14px] font-semibold">
          Download PDF
        </span>
        <span className="inline-flex h-11 items-center whitespace-nowrap rounded-full bg-ink px-5 text-[14px] font-semibold text-paper">
          Get in touch
        </span>
        <span className="inline-flex h-11 items-center whitespace-nowrap rounded-full bg-indigo px-5 text-[14px] font-semibold text-on-indigo">
          Publish to portfolio
        </span>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-dvh bg-paper">
      <header className="border-b border-line">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between px-5 sm:h-[84px] sm:px-16">
          <Link
            href="/"
            aria-label="Notch home"
            className="-mx-2 flex min-h-11 items-center gap-2.5 px-2 text-ink"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M1 2 L17 2 L9 16 Z" className="fill-indigo" />
            </svg>
            <span className="font-serif text-[30px] leading-none sm:text-[34px]">Notch</span>
          </Link>
          <Link
            href="/studio"
            className="-mx-2 flex min-h-11 items-center px-2 text-[15px] font-medium text-ink transition-colors hover:text-indigo"
          >
            Open the Studio
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-5 sm:px-16">
        <div className="pt-14 pb-16 sm:pt-20 sm:pb-24">
          <h1 className="font-serif text-[76px] leading-[0.92] tracking-[-1px] sm:text-[112px]">
            Notch
          </h1>
          <p className="mt-7 max-w-[520px] text-[19px] leading-[1.5] text-ink-2 sm:text-[21px]">
            Collect inspiration, build your projects, publish a portfolio that reads like an
            editorial, and get found by the brands hiring designers.
          </p>
          <p className="mt-5 max-w-[520px] text-[14px] leading-[1.55] text-chalk">
            This page checks the M0 setup: fonts, color tokens and mock data. The homepage
            from the approved mockup replaces it in M2.
          </p>
        </div>

        <Section title="Type">
          <dl className="divide-y divide-line">
            <div className="grid gap-2 pb-7 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-baseline sm:gap-6">
              <dt className="text-[13px] text-chalk">Instrument Serif, headlines</dt>
              <dd className="font-serif text-[40px] leading-[1.05] sm:text-[56px] sm:leading-none">
                Your process is the portfolio
              </dd>
            </div>
            <div className="grid gap-2 py-7 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-baseline sm:gap-6">
              <dt className="text-[13px] text-chalk">Hanken Grotesk, interface and body</dt>
              <dd className="max-w-[620px] text-[17px] leading-[1.55]">
                Everything you do in the Studio feeds your portfolio, so it builds itself while
                you work.
              </dd>
            </div>
            <div className="grid gap-2 pt-7 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-baseline sm:gap-6">
              <dt className="text-[13px] text-chalk">IBM Plex Mono, measurements</dt>
              <dd className="font-mono text-[13px] text-indigo">
                {sampleMeasurement.code}&nbsp;&nbsp;{sampleMeasurement.name}
                {sampleValue !== undefined && (
                  <>
                    &nbsp;&nbsp;{sampleValue} cm, sample size {monsoonLook3.sample_size}
                  </>
                )}
              </dd>
            </div>
          </dl>
        </Section>

        <Section title="Color">
          <ul className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 sm:gap-x-4 lg:grid-cols-7">
            {COLOR_TOKENS.map((token) => (
              <li key={token.name}>
                <div className={`aspect-square border border-line ${token.swatch}`} />
                <p className="mt-2.5 text-[14px] font-medium">{token.name}</p>
                <p className="mt-0.5 font-mono text-[12px] text-chalk">{token.hex}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Progress">
          <p className="max-w-[560px] text-[15px] leading-[1.55] text-ink-2">
            Tape yellow is for progress and measurement only. These are Aditi&apos;s three
            projects from the mock data.
          </p>
          <ul className="mt-8 grid gap-6">
            {projects.map((project) => {
              const stages = projectStages.filter((stage) => stage.project_id === project.id);
              const progress = projectProgress(stages);
              const current = currentStage(stages);
              const label = STAGES.find((stage) => stage.key === current?.stage)?.label;
              return (
                <li key={project.id} className="flex items-center gap-4">
                  <span
                    className="size-12 shrink-0"
                    style={{ backgroundColor: project.color }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <span className="text-[16px] font-semibold">{project.title}</span>
                      <span className="text-[13px] text-ink-2">
                        {current
                          ? `Stage ${current.position} of ${STAGE_COUNT}, ${label?.toLowerCase()}`
                          : stages.length === STAGE_COUNT && "All stages done"}
                      </span>
                    </div>
                    <div
                      className="relative mt-2 h-2.5 border border-line bg-paper-2"
                      role="progressbar"
                      aria-label={`${project.title} progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(progress * 100)}
                    >
                      <div
                        className="absolute inset-y-0 left-0 bg-tape"
                        style={{ width: `${progress * 100}%` }}
                      />
                    </div>
                  </div>
                  <span className="w-10 shrink-0 text-right font-mono text-[12px] text-chalk">
                    {Math.round(progress * 100)}%
                  </span>
                </li>
              );
            })}
          </ul>
        </Section>

        <Section title="Themes">
          <p className="max-w-[560px] text-[15px] leading-[1.55] text-ink-2">
            Public portfolios come in light or dark, set per student. The same tokens switch
            with data-theme, and button text stays readable in both.
          </p>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <div className="border border-line">
              <PortfolioHeaderSample label="Light" />
            </div>
            <div data-theme="dark" className="border border-line">
              <PortfolioHeaderSample label="Dark" />
            </div>
          </div>
        </Section>

        <Section title="Pages">
          <p className="mb-8 max-w-[560px] text-[15px] leading-[1.55] text-ink-2">
            Every route exists as a placeholder until its milestone builds it.
          </p>
          <RouteIndex headingLevel="h3" />
        </Section>
      </main>
    </div>
  );
}
