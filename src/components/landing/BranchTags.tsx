"use client";

import { useEffect, useRef } from "react";
import { MOTION_QUERIES, gsap, useGSAP } from "@/lib/gsap";
import "@/lib/gsap/scroll-trigger";
import { BRANCH_ROWS, tagRest } from "./branch-tags";
import { HangTag } from "./HangTag";

// "Built per branch" (docs/mockups/landing.html:134-170, markup :392-437, script :742-756):
// the Textile Design and Fashion Design tools as hang tags on a diagonal thread. Each list
// drops onto its thread once as it scrolls in (elastic, staggered, alternate tags falling
// from opposite sides), and a tag swings 9 degrees away from the side the pointer comes in
// from, then settles back to its resting angle. Below 1000px the tags become a horizontal
// scroll-snap row that keeps the thread (background-attachment local).
//
// The tags are marked data-draw-in, so they are hidden before first paint while scripts run
// and motion is allowed. The drop-in then holds them at opacity 0 (not visibility hidden) and
// makes them visible, so screen readers find them before they drop, as in the file, which
// animates opacity only. With reduced motion (or no JavaScript) they simply hang at rest.

export function BranchTags() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    (_context, contextSafe) => {
      const section = root.current;
      if (!section || !contextSafe) return;
      const lists = Array.from(section.querySelectorAll<HTMLElement>("[data-hang-tags]"));

      // A tag swings from the side the pointer entered, then settles with an elastic ease.
      // overwrite "auto" ends an earlier swing but, unlike overwrite true, leaves the drop-in
      // of a tag that is still falling alone (it would freeze half faded otherwise).
      const swing = contextSafe((event: PointerEvent) => {
        const tag = event.currentTarget as HTMLElement;
        const rest = tagRest(Number(tag.dataset.index));
        const rect = tag.getBoundingClientRect();
        const dir = event.clientX < rect.left + rect.width / 2 ? 1 : -1;
        gsap.fromTo(
          tag,
          { rotation: rest + dir * 9 },
          { rotation: rest, duration: 1.6, ease: "elastic.out(1.1, 0.25)", overwrite: "auto" },
        );
      });

      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES.motionOk, () => {
        const tags: HTMLElement[] = [];
        lists.forEach((list) => {
          const listTags = Array.from(list.querySelectorAll<HTMLElement>("[data-hang-tag]"));
          listTags.forEach((tag, i) => gsap.set(tag, { rotation: tagRest(i) }));
          gsap.from(listTags, {
            y: -46,
            opacity: 0,
            rotation: (i: number) => (i % 2 ? 14 : -14),
            duration: 1.3,
            stagger: 0.07,
            ease: "elastic.out(1, 0.45)",
            scrollTrigger: { trigger: list, start: "top 82%", once: true },
          });
          // The from() start state already holds them at opacity 0: lift the pre-paint hiding.
          gsap.set(listTags, { visibility: "visible" });
          tags.push(...listTags);
        });
        tags.forEach((tag) => tag.addEventListener("pointerenter", swing));
        return () => tags.forEach((tag) => tag.removeEventListener("pointerenter", swing));
      });
      // Reduced motion: the tags keep the resting angles they render with. No drop, no swing.
    },
    { scope: root },
  );

  // Below 1000px a tag row scrolls sideways: only then is it a tab stop, so keyboard users can
  // scroll it. A row that fits the page stays out of the tab order.
  useEffect(() => {
    const lists = Array.from(root.current?.querySelectorAll<HTMLElement>("[data-hang-tags]") ?? []);
    const sync = () =>
      lists.forEach((list) => {
        const scrolls = getComputedStyle(list).overflowX !== "visible" && list.scrollWidth > list.clientWidth;
        if (scrolls) list.tabIndex = 0;
        else list.removeAttribute("tabindex");
      });
    const observer = new ResizeObserver(sync);
    lists.forEach((list) => observer.observe(list));
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={root}
      id="branches"
      aria-labelledby="h-br"
      className="relative pt-0 pb-[clamp(80px,12vh,140px)]"
    >
      <div className="mx-auto w-[min(1280px,100%)] px-[clamp(20px,4vw,56px)]">
        <span className="mb-4 block font-mono text-13 leading-[normal] font-medium text-indigo">
          Built per branch
        </span>
        <h2
          id="h-br"
          className="m-0 font-serif text-[clamp(40px,5.6vw,78px)] leading-[.98] font-normal tracking-[-.01em]"
        >
          Tools for how your
          <br />
          course actually works
        </h2>
        <p className="mt-[18px] mb-0 max-w-[46ch] text-18 leading-[1.55] text-ink-2">
          Pick your branch and the Studio sets itself up: the right project stages, the right tools, the
          right questions from the Assistant.
        </p>

        {BRANCH_ROWS.map((row, r) => (
          <div key={row.label} className={r === 0 ? "mt-[72px]" : "mt-24"}>
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <span className="mb-3 block font-mono text-13 leading-[normal] text-chalk">{row.label}</span>
                <h3 className="m-0 max-w-[24ch] font-serif text-[clamp(40px,5vw,72px)] leading-[.98] font-normal tracking-[-.01em]">
                  {row.title}
                </h3>
              </div>
              <a
                href={row.go.href}
                className="inline-flex min-h-11 items-center gap-2 text-17 leading-[1.55] font-semibold whitespace-nowrap text-indigo no-underline hover:text-indigo-hover"
              >
                {row.go.label}
              </a>
            </div>
            <div className="relative mt-[30px]">
              {/* The thread is the list's background, so it scrolls with the tags on phones. */}
              <ul
                data-hang-tags=""
                data-allow-scroll=""
                aria-label={row.listLabel}
                className="m-0 grid list-none grid-cols-5 gap-[clamp(12px,1.6vw,22px)] bg-[image:repeating-linear-gradient(115deg,var(--ink-2)_0_2px,var(--chalk)_2px_4px)] bg-size-[100%_3px] bg-[position:0_14px] bg-local bg-no-repeat px-[2px] pt-[52px] pb-7 [@media(max-width:1000px)]:snap-x [@media(max-width:1000px)]:snap-mandatory [@media(560px<width<=1000px)]:auto-cols-[minmax(200px,1fr)] [@media(max-width:1000px)]:grid-flow-col [@media(max-width:1000px)]:grid-cols-none [@media(max-width:1000px)]:overflow-x-auto [@media(max-width:560px)]:auto-cols-[72%]"
              >
                {row.tags.map((tag, i) => (
                  <HangTag key={tag.no} tag={tag} index={i} />
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
