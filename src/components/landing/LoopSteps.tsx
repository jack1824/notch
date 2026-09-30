import type { CSSProperties, ReactNode } from "react";
import { cx } from "@/lib/cx";

// "How it works" (docs/mockups/landing.html:106-132, markup :348-390): the ruler divider, the
// kicker, the heading and the four steps from Collect to Get found, each with a mono number,
// a serif title, a line of text and a 150px sketch of that step. Four columns under an ink
// rule, two below 900px, one below 560px. Static: the file gives this section no motion.

/** Ticks every 12px (6px tall) and every 60px (14px tall), from the bottom edge (:109). */
const RULER: CSSProperties = {
  background:
    "repeating-linear-gradient(90deg,var(--ink) 0 1px,transparent 1px 12px) bottom/100% 6px no-repeat,repeating-linear-gradient(90deg,var(--ink) 0 1px,transparent 1px 60px) bottom/100% 14px no-repeat",
};

/** The tape's inch marks (:127). */
const TAPE_MARKS: CSSProperties = {
  backgroundImage: "repeating-linear-gradient(90deg,rgba(23,24,31,.55) 0 1px,transparent 1px 8px)",
  backgroundSize: "100% 50%",
  backgroundRepeat: "no-repeat",
};

function Step({ index, n, title, children, vis }: { index: number; n: string; title: string; children: ReactNode; vis: ReactNode }) {
  return (
    <div
      className={cx(
        "relative flex flex-col gap-3 pt-[22px] pr-[22px] [@media(max-width:900px)]:pb-7",
        index > 0 && "border-l border-line pl-[22px] [@media(max-width:560px)]:border-l-0 [@media(max-width:560px)]:pl-0",
        index === 2 && "[@media(max-width:900px)]:border-l-0 [@media(max-width:900px)]:pl-0",
      )}
    >
      <span className="font-mono text-13 leading-[normal] font-medium text-indigo">{n}</span>
      <h3 className="m-0 font-serif text-40 leading-none font-normal">{title}</h3>
      <p className="m-0 text-16 leading-[1.55] text-ink-2">{children}</p>
      <div aria-hidden="true" className="relative mt-2.5 h-[150px]">
        {vis}
      </div>
    </div>
  );
}

function MiniSwatch({ left, top, rotate, color }: { left: number; top: number; rotate: number; color: string }) {
  return (
    <span
      className="absolute h-20 w-16 border border-line bg-card p-[5px] shadow-card"
      style={{ left, top, transform: `rotate(${rotate}deg)` }}
    >
      <i className="block h-full" style={{ background: color }} />
    </span>
  );
}

function NoteCard({ label, style, children }: { label: string; style: CSSProperties; children: ReactNode }) {
  // data-surface="dark": text-ink is the light band text on the night card.
  return (
    <span
      data-surface="dark"
      className="absolute inset-x-0 bg-band px-3.5 py-3 text-[13.5px] leading-[1.4] text-ink"
      style={style}
    >
      <b className="mb-1 block font-mono text-11 leading-[normal] font-medium text-tape">{label}</b>
      {children}
    </span>
  );
}

export function LoopSteps() {
  return (
    <section id="loop" aria-labelledby="h-loop" className="relative py-[clamp(80px,12vh,140px)]">
      <div className="mx-auto w-[min(1280px,100%)] px-[clamp(20px,4vw,56px)]">
        <div aria-hidden="true" className="h-[14px] opacity-45" style={RULER} />
        <span className="mt-7 mb-4 block font-mono text-13 leading-[normal] font-medium text-indigo">How it works</span>
        <h2
          id="h-loop"
          className="m-0 font-serif text-[clamp(40px,5.6vw,78px)] leading-[.98] font-normal tracking-[-.01em]"
        >
          From first reference
          <br />
          to first offer
        </h2>

        <div className="mt-14 grid grid-cols-4 border-t border-ink [@media(560px<width<=900px)]:grid-cols-[1fr_1fr] [@media(max-width:560px)]:grid-cols-[1fr]">
          <Step
            index={0}
            n="01"
            title="Collect"
            vis={
              <>
                <MiniSwatch left={0} top={18} rotate={-6} color="#8E3328" />
                <MiniSwatch left={50} top={8} rotate={3} color="#B7793F" />
                <MiniSwatch left={100} top={22} rotate={-2} color="#6F7479" />
                <MiniSwatch left={148} top={6} rotate={5} color="#E6DCC8" />
              </>
            }
          >
            Save from Pinterest, Instagram, any website or your camera. Tagged by color, fabric and silhouette.
          </Step>
          <Step
            index={1}
            n="02"
            title="Create"
            vis={
              <>
                <span className="absolute inset-x-0 top-5 h-[18px] border border-ink bg-paper-2">
                  <i className="absolute inset-y-0 right-[38%] left-0 bg-tape" style={TAPE_MARKS} />
                </span>
                <span className="absolute inset-x-0 top-12 grid grid-cols-[repeat(4,1fr)] gap-1 font-mono text-[10.5px] leading-[normal] text-chalk">
                  <span>Brief</span>
                  <span>Research</span>
                  <span>Motifs</span>
                  <span>Sampling</span>
                </span>
              </>
            }
          >
            Move each project through the stages your branch actually uses, from brief to final collection.
          </Step>
          <Step
            index={2}
            n="03"
            title="Publish"
            vis={
              <span className="absolute inset-y-0 right-[18%] left-0 grid grid-cols-[1.2fr_1fr] gap-2 border border-line bg-card p-2.5">
                <span style={{ background: "#8E3328" }} />
                <span className="flex flex-col gap-1.5">
                  <span className="font-serif text-20 leading-none">Monsoon</span>
                  <span className="flex-1" style={{ background: "#B7793F" }} />
                  <span className="flex-1" style={{ background: "#6F7479" }} />
                </span>
              </span>
            }
          >
            One click turns a finished project into an editorial page, a PDF, a Reel and a 3D ad.
          </Step>
          <Step
            index={3}
            n="04"
            title="Get found"
            vis={
              <>
                <NoteCard label="Front Row" style={{ top: 14 }}>
                  A design lead at a label in Bengaluru viewed Monsoon
                </NoteCard>
                <NoteCard label="Opportunity" style={{ top: 86, left: 14, right: -6, opacity: 0.9 }}>
                  Print design internship, matched to your skills
                </NoteCard>
              </>
            }
          >
            Brands search by skill and see your whole process. You see who looked, and what caught their eye.
          </Step>
        </div>
      </div>
    </section>
  );
}
