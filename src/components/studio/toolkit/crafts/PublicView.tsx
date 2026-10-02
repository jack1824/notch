import {
  canPublish,
  craftChecks,
  craftTitle,
  publicCraftDoc,
  stepNumber,
  visitDate,
  type CraftDoc,
} from "@/lib/crafts";
import { leftOutRoles } from "./model";

// What a public page may show of the study: the engine's publicCraftDoc, so only artisans with
// recorded consent appear, by how they want to be credited (never the private name), and any
// text still holding a placeholder or naming an artisan without consent comes out. Drawn on the
// portfolio surface, quiet, as the public page is. Under it, for the student only, a line says
// who is left out, by role alone, and that text still unfinished (or naming them) is too.

export function PublicView({ doc }: { doc: CraftDoc }) {
  const shown = publicCraftDoc(doc);
  const meta = [shown.region, shown.visited_on ? `Visited ${visitDate(shown.visited_on)}` : ""].filter(Boolean);
  const steps = shown.steps
    .map((step, index) => ({ ...step, n: stepNumber(index) }))
    .filter((step) => step.title || step.notes);
  const motifs = shown.motifs.filter((motif) => motif.name || motif.meaning_as_told);
  const leftOut = leftOutRoles(doc);
  // Anything the checks would stop (a placeholder, a hidden name) is what publicCraftDoc empties.
  const heldBack = !canPublish(craftChecks(doc));

  return (
    <div className="flex flex-col gap-3">
      <article
        aria-label="Public view of this craft study"
        className="flex flex-col gap-4 border border-line bg-portfolio px-5 py-5 sm:px-6"
      >
        <header className="flex flex-col gap-1.5">
          <h3 className="font-serif text-28 leading-[1.05]">{craftTitle(shown)}</h3>
          {meta.length > 0 ? (
            <p className="font-mono text-12 whitespace-pre-wrap text-ink-2">{meta.join("  |  ")}</p>
          ) : null}
          {shown.artisans.length > 0 ? (
            <p className="text-14 leading-normal text-ink-2">
              With{" "}
              {shown.artisans
                .map((artisan) => (artisan.role ? `${artisan.credit}, ${artisan.role.toLowerCase()}` : artisan.credit))
                .join("; ")}
            </p>
          ) : null}
        </header>
        {steps.length > 0 ? (
          <ol className="flex flex-col">
            {steps.map((step) => (
              <li key={step.n} className="flex gap-3 border-t border-line-soft py-2.5">
                <span aria-hidden="true" className="w-6 shrink-0 pt-0.5 font-mono text-12 text-indigo">
                  {step.n}
                </span>
                <span className="flex flex-col gap-0.5">
                  {step.title ? <span className="text-15 font-semibold">{step.title}</span> : null}
                  {step.notes ? (
                    <span className="text-14 leading-normal whitespace-pre-line text-ink-2">{step.notes}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-14 text-chalk">No step is finished yet, so none would show.</p>
        )}
        {shown.tools ? (
          <section className="flex flex-col gap-1">
            <h4 className="text-14 font-semibold">Tools and materials</h4>
            <p className="text-14 leading-normal whitespace-pre-line text-ink-2">{shown.tools}</p>
          </section>
        ) : null}
        {motifs.length > 0 ? (
          <section className="flex flex-col gap-1">
            <h4 className="text-14 font-semibold">Motifs</h4>
            <ul className="flex flex-col gap-1">
              {motifs.map((motif, index) => (
                <li key={index} className="text-14 leading-normal text-ink-2">
                  {motif.name ? <span className="font-semibold text-ink">{motif.name}</span> : null}
                  {motif.name && motif.meaning_as_told ? ": " : null}
                  {motif.meaning_as_told}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {shown.interventions ? (
          <section className="flex flex-col gap-1">
            <h4 className="text-14 font-semibold">Design interventions</h4>
            <p className="text-14 leading-normal whitespace-pre-line text-ink-2">{shown.interventions}</p>
          </section>
        ) : null}
      </article>
      <div className="flex flex-col gap-1 text-13 leading-normal text-ink-2">
        {leftOut.length > 0 ? <p>Not shown, as no consent is recorded: {leftOut.join(", ")}.</p> : null}
        {heldBack ? (
          <p>Text that is unfinished, or names an artisan without consent, is left out until you change it.</p>
        ) : null}
      </div>
    </div>
  );
}
