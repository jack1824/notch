import type { ReactNode } from "react";
import { SHARE_PAGE_PATH, SHARE_PAGE_STATES } from "./share-states";

// The share page on /dev/components (docs/SCREENS.md §11, MobileCapture.dc.html:19-49):
// ShareSheet (the page's frame, its own <main> on night), ShareMessage (nothing to file) and
// ShareSaved (what was saved, "Save to", the note and Done). ShareSheet is a whole page, so
// each state is the dev-only page /dev/components/share-page in a frame: at a phone's width,
// where the sheet docks at the bottom, and once from 768px, where it is a 440px panel.

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h3 className="text-15 font-semibold">{title}</h3>
        {note ? <p className="max-w-[640px] text-13 text-chalk">{note}</p> : null}
      </div>
      {children}
    </div>
  );
}

function frameSrc(state: string): string {
  return `${SHARE_PAGE_PATH}?state=${state}`;
}

export function ShareSection() {
  return (
    <section aria-labelledby="share-section-title" className="flex flex-col gap-12">
      <h2 id="share-section-title" className="font-serif text-34">
        Share page
      </h2>

      <Group
        title="On a phone"
        note="Each frame is the share page at 390px, with demo items that are in no store. Opening it writes nothing; Done with a project, Someday or a new note shows the refusal, and Swatchbook only leaves for the Swatchbook, as the real page does."
      >
        <ul className="grid gap-x-12 gap-y-10 md:grid-cols-2 xl:grid-cols-3">
          {SHARE_PAGE_STATES.map((state) => (
            <li key={state.id} className="flex min-w-0 flex-col gap-3">
              <p className="text-13 text-chalk">{state.label}</p>
              <iframe
                src={frameSrc(state.id)}
                title={`Share page, ${state.label.toLowerCase()}`}
                loading="lazy"
                className="h-[820px] w-full max-w-[390px] border border-line bg-night"
              />
            </li>
          ))}
        </ul>
      </Group>

      <Group
        title="From 768px"
        note="The same sheet as a 440px square panel with a line border, in the middle of the night."
      >
        <iframe
          src={frameSrc("picture")}
          title="Share page from 768px, one picture saved"
          loading="lazy"
          className="hidden h-[820px] w-full max-w-[1024px] border border-line bg-night md:block"
        />
        <p className="text-13 text-ink-2 md:hidden">Shown from 768px wide.</p>
      </Group>
    </section>
  );
}
