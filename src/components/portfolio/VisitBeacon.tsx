"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { landingSource } from "@/lib/analytics/sources";
import { OWNER_MARK } from "@/lib/analytics/owner";
import { isValidUsername } from "@/lib/constants";
import type { EventSource } from "@/lib/types";

// The public pages' visit recorder (docs/DATA_MODEL.md, "How events are recorded";
// docs/plans/round3/m8.md §2.3). Mounted once in src/app/[username]/layout.tsx, it renders
// nothing and, after the page shows (never while it renders, so prefetches and bots are not
// counted), posts to POST /api/events:
// - a view of the portfolio home or a project page, with the visit's source on the first one
//   only (?ref=, else the referrer), and ?ref= then taken out of the address bar;
// - a "leave" with the time the page was visible, and on a project page the time per
//   chapter (the chapter crossing a line 40% down the window, as ChapterNav reads it), sent
//   each time the page is hidden, left or navigated away from, as running totals;
// - Download PDF (the print dialog opening, or a [data-notch-event] control) and Get in
//   touch (a mailto link, the footer's contact links, or a [data-notch-event] control).
// While the page stays open the totals also go every 30 seconds, since a browser may drop
// what a closing page sends (phones often do).
// Nothing is sent for the portfolio's owner (the mark the Studio leaves in this browser),
// or with Do Not Track or Global Privacy Control on. No cookie, nothing stored here; the
// route filters bots, the owner's persona cookie and repeats.

const ENDPOINT = "/api/events";
/** The route's caps (src/lib/analytics/payload.ts), kept here so the public pages do not load zod. */
const MAX_VISIT_MS = 7_200_000;
const MAX_CHAPTER_MS = 1_800_000;
const MAX_CHAPTERS = 20;
const PAGE = /^\/([a-z0-9_]{3,30})(?:\/([a-z0-9-]{1,120}))?\/?$/;
const STAGE_KEY = /^[a-z0-9_]{1,40}$/;
const HEARTBEAT_MS = 30_000;
/** A chapter section: its id is the stage key and its heading is "{id}-heading" (Chapter.tsx). */
const CHAPTERS = "[data-chapter], section[id][aria-labelledby]";

type ClickEvent = "pdf_download" | "contact_click";

interface PageVisit {
  path: string;
  username: string;
  slug: string | null;
  key: string;
  /** The visit's source: only the first page of a visit carries one. */
  source: EventSource | null;
  visibleMs: number;
  chapters: Record<string, number>;
  current: string | null;
  /** When the running stretch of visible time started (performance.now()), or null while hidden. */
  since: number | null;
}

// One visit per tab: the first page viewed is the landing.
let landed = false;
// A page view whose leave is about to go: kept for a moment so React's development double
// effect (StrictMode) picks the same page view up again instead of counting a second one.
let leaving: { visit: PageVisit; timer: ReturnType<typeof setTimeout> } | null = null;

function newKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // randomUUID needs a secure page (https or localhost); a phone on the local network has neither.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function optedOut(username: string): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.globalPrivacyControl === true || nav.doNotTrack === "1") return true;
  try {
    return window.localStorage.getItem(OWNER_MARK) === username;
  } catch {
    return false;
  }
}

function post(body: object, beacon = false) {
  const json = JSON.stringify(body);
  try {
    if (beacon && typeof navigator.sendBeacon === "function" && navigator.sendBeacon(ENDPOINT, new Blob([json], { type: "text/plain" }))) {
      return;
    }
    void fetch(ENDPOINT, { method: "POST", keepalive: true, headers: { "Content-Type": "text/plain" }, body: json }).catch(() => {});
  } catch {
    // A visit that cannot be recorded is not the visitor's problem.
  }
}

/** Adds the running stretch of visible time to the page and its current chapter. */
function flush(visit: PageVisit) {
  if (visit.since === null) return;
  const now = performance.now();
  const elapsed = now - visit.since;
  visit.visibleMs += elapsed;
  if (visit.current) visit.chapters[visit.current] = (visit.chapters[visit.current] ?? 0) + elapsed;
  visit.since = now;
}

function sendLeave(visit: PageVisit) {
  flush(visit);
  const chapters = Object.entries(visit.chapters)
    .filter(([, ms]) => ms >= 1)
    .slice(0, MAX_CHAPTERS)
    .map(([stage, ms]) => [stage, Math.min(MAX_CHAPTER_MS, Math.round(ms))] as const);
  post(
    {
      t: "leave",
      k: visit.key,
      d: Math.min(MAX_VISIT_MS, Math.round(visit.visibleMs)),
      ...(visit.slug && chapters.length > 0 ? { c: Object.fromEntries(chapters) } : {}),
    },
    true,
  );
}

/** The ?ref= tag, read once and taken out of the address bar (the link's tag is not the page's address). */
function takeRef(): string | null {
  const url = new URL(window.location.href);
  const ref = url.searchParams.get("ref");
  if (ref === null) return null;
  url.searchParams.delete("ref");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  return ref;
}

function clickEventOf(target: EventTarget | null): ClickEvent | null {
  if (!(target instanceof Element)) return null;
  const marked = target.closest<HTMLElement>("[data-notch-event]")?.dataset.notchEvent;
  if (marked === "pdf_download" || marked === "contact_click") return marked;
  const link = target.closest<HTMLAnchorElement>("a[href]");
  if (!link) return null;
  const href = link.getAttribute("href") ?? "";
  if (href.startsWith("mailto:") || href === "#contact") return "contact_click";
  // The footer's contact links (Instagram, LinkedIn): links off the site, not "Made with Notch".
  if (link.closest("#contact") && link.host !== window.location.host) return "contact_click";
  return null;
}

export function VisitBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    const match = PAGE.exec(pathname ?? "");
    if (!match || !isValidUsername(match[1])) return;
    const [, username, slug = null] = match;
    if (optedOut(username)) return;

    let visit: PageVisit;
    if (leaving && leaving.visit.path === pathname) {
      // The same page view, mounted again (development's double effect).
      clearTimeout(leaving.timer);
      visit = leaving.visit;
      leaving = null;
    } else {
      const ref = takeRef();
      visit = {
        path: pathname,
        username,
        slug,
        key: newKey(),
        source: landed ? null : landingSource(ref, document.referrer, window.location.host),
        visibleMs: 0,
        chapters: {},
        current: null,
        since: null,
      };
      landed = true;
      post({ t: "view", u: username, p: slug, s: visit.source, k: visit.key });
    }
    const page = visit;
    page.since = document.visibilityState === "visible" ? performance.now() : null;

    function onVisibility() {
      if (document.visibilityState === "visible") {
        page.since = performance.now();
      } else {
        sendLeave(page);
        page.since = null;
      }
    }
    function onPageHide() {
      if (page.since !== null) sendLeave(page);
    }
    function onClick(event: MouseEvent) {
      const type = clickEventOf(event.target);
      if (type) post({ t: type, u: page.username, p: page.slug, s: page.source, k: page.key });
    }
    // "Download PDF" opens the print dialog (Save as PDF); the route keeps one per page view.
    function onPrint() {
      post({ t: "pdf_download", u: page.username, p: page.slug, s: page.source, k: page.key });
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeprint", onPrint);
    const heartbeat = setInterval(() => {
      if (page.since !== null) sendLeave(page);
    }, HEARTBEAT_MS);

    // Time per chapter, on project pages: the chapter in a thin band 40% down the window.
    let observer: IntersectionObserver | null = null;
    let lookAgain: ReturnType<typeof setTimeout> | undefined;
    if (page.slug && typeof IntersectionObserver === "function") {
      const inBand = new Set<string>();
      const stageOf = (element: Element): string | null => {
        const marked = (element as HTMLElement).dataset.chapter;
        if (marked) return STAGE_KEY.test(marked) ? marked : null;
        const id = element.id;
        return STAGE_KEY.test(id) && element.getAttribute("aria-labelledby") === `${id}-heading` ? id : null;
      };
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const stage = stageOf(entry.target);
            if (!stage) continue;
            if (entry.isIntersecting) inBand.add(stage);
            else inBand.delete(stage);
          }
          const next = [...inBand].at(-1) ?? null;
          if (next !== page.current) {
            flush(page);
            page.current = next;
          }
        },
        { rootMargin: "-40% 0px -59% 0px" },
      );
      const watch = () => document.querySelectorAll(CHAPTERS).forEach((element) => observer?.observe(element));
      watch();
      // After a client navigation the chapters may arrive a moment after the address changes.
      lookAgain = setTimeout(watch, 1000);
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeprint", onPrint);
      clearInterval(heartbeat);
      observer?.disconnect();
      clearTimeout(lookAgain);
      flush(page);
      page.current = null;
      if (leaving) {
        clearTimeout(leaving.timer);
        sendLeave(leaving.visit);
      }
      leaving = {
        visit: page,
        timer: setTimeout(() => {
          leaving = null;
          sendLeave(page);
        }, 0),
      };
    };
  }, [pathname]);

  return null;
}
