@AGENTS.md

# Notch

## Current status

Updated 2026-09-30.

- **M0 and M1: done.** `npm run build`, `npm run lint` and `npm test` pass. Every component
  and state is on `/dev/components` (development only).
- **M2, public pages: in progress.** Done and committed: the mock data for all published
  work (Aditi's four projects; Kabir, Meera and Rhea for the homepage; Rhea's portfolio is
  dark), `src/lib/data/public.ts` (getPortfolio, getProjectPage, getShowcase, tested),
  `src/components/portfolio/Picture.tsx`, `src/lib/contact.ts`. Built in parallel and NOT yet
  checked or committed: the homepage (`src/components/marketing/*`, `src/app/(marketing)/page.tsx`,
  `src/app/dev/page.tsx`), the motion preview (`src/components/motion/*`, `src/app/dev/motion`),
  the portfolio (`src/components/portfolio/*`, `src/app/[username]/page.tsx`) and the project
  page (`src/app/[username]/[project]/page.tsx`). The full spec each builder worked from is
  in the workflow script `notch-m2-build-wf_2a6699d1-c47.js` under
  `~/.claude/projects/-Users-arpitverma-Desktop-sideproject-toile/*/workflows/scripts/`.
  Remaining for M2: finish anything missing from that spec, delete the scratch route
  `src/app/dev/marketing-top`, check every page against `Main.dc.html`, `Portfolio.dc.html`
  and `MobilePortfolio.dc.html` at 1440 and 390 (`scripts/cdp-shot.mjs`), run a review
  (fidelity, accessibility, code, design rules, each finding re-verified), fix, commit in
  logical steps, tick M2. Then M3.
- **Browser checks:** `node scripts/cdp-shot.mjs <url> <width> <outPrefix> [#id | text=...]`
  (screenshots, overflow check, console errors). Run `next dev` on a spare port if the
  user's own dev server is not running; stop yours when done.
- **Supabase:** the hosted project's keys are in `.env.local` (never print or commit them).
  Used from M4. `.mcp.json` (the user's Supabase MCP config) is deliberately untracked.
  Docker and local Supabase are not needed. Cloudinary is not needed until M8.
- **Open decisions:** where the Today "6 looks" count comes from (no column for it yet).
  M2 left out links with nowhere to go: "See all work" (no graduate show index), "See
  pricing" (no pricing page), footer "Privacy" (no privacy page).
- **Known for later:** `@serwist/next` does not build with Turbopack (sort out in M5; it also
  pins a `browserslist` with a high npm audit advisory). `@imgly/background-removal` is AGPL:
  fine for the prototype, needs a license before brands pay. Validate student colors at the
  data boundary in M4 (a malformed hex throws while rendering). The motion-ad option pills
  (MotionAd.dc.html:108-109) need a larger Chip or pill variant in M3.

## About

Notch (working name) is a platform for fashion and design students. Students collect
inspiration, build projects stage by stage, publish portfolios that read like magazine
spreads, make 3D and motion content from their garments, and get found by brands.

Students use it free. Brands pay (brand side is NOT in the current build).

## Current goal

Build the UI from the approved mockups, then make the core loop real:

**Collect → Create → Publish → Learn**

Swatchbook (collect) → Workbench (create) → Portfolio (publish) → Front Row (learn).

Build order and milestones: `docs/BUILD_PLAN.md`. Always check which milestone we are on
before starting work, and tick off tasks there when they are done.

## Where things are

| File | What it holds |
|---|---|
| `docs/BUILD_PLAN.md` | Milestones, task checklists, acceptance criteria. Start here. |
| `docs/DESIGN_SYSTEM.md` | Colors, type, spacing, motifs, components, design rules. |
| `docs/SCREENS.md` | Every screen: route, layout, components, interactions, states. |
| `docs/DATA_MODEL.md` | Supabase tables, storage buckets, RLS rules. |
| `docs/mockups/` | The approved mockups as HTML. Source of truth for how screens look. |
| `docs/project-brief.html` | Full product brief: strategy, all tools, roadmap. Context only. |

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind CSS v4. Next 16 differs from older
  versions: read `node_modules/next/dist/docs/` before using an API you are unsure of.
- Supabase: auth, Postgres, storage (`@supabase/ssr`, `@supabase/supabase-js`, `supabase` CLI)
- Cloudinary (`next-cloudinary`) for image delivery
- `gsap` + `@gsap/react` for orchestrated animation, CSS transitions for quick feedback,
  `radix-ui` for accessible primitives, `cmdk` command bar, `@dnd-kit` drag and drop,
  `lucide-react` icons
- `node-vibrant` palettes, `@imgly/background-removal` in-browser background removal
- `@huggingface/transformers` (Depth Anything) + `three` (+ `@types/three`) + `@react-three/fiber` for the 3D ad
- `@react-pdf/renderer` PDF export, `react-hook-form` + `zod` (+ `@hookform/resolvers`) forms,
  `@tanstack/react-query` data, `@serwist/next` + `serwist` PWA and share target
- `vitest` (dev only) for unit tests of pure helpers in `src/lib`
- Node 22+ (`engines` in package.json)
- Deploy on Vercel

## Commands

```bash
npm run dev        # local dev server
npm run build      # production build, must pass before a milestone is done
npm run lint
npm test           # vitest unit tests for src/lib
npx supabase start # local Supabase (needs Docker)
npx supabase migration new <name>
npx supabase db reset
```

## Folder structure

This is the target layout. Files appear in the milestone that needs them (for example
`palette.ts` in M5, `depth.ts` in M7, `supabase/migrations/` from M4). `components/dev/` holds
temporary M0 scaffolding (placeholder pages, route index) and goes as real screens land.

```
src/
  proxy.ts                          Next 16 "proxy" (was middleware). Added in M4 to protect /studio
  app/
    (marketing)/page.tsx            Homepage
    [username]/page.tsx             Public portfolio (student home)
    [username]/[project]/page.tsx   Public project page
    studio/
      layout.tsx                    Studio shell: sidebar, command bar, capture button
      page.tsx                      Today
      swatchbook/page.tsx
      workbench/page.tsx            Project list
      workbench/[projectId]/page.tsx
      front-row/page.tsx
      tools/portfolio-generator/page.tsx
      tools/motion-ad/page.tsx
      tools/tech-pack/[projectId]/page.tsx
    share-target/page.tsx           PWA share sheet capture
    login/page.tsx
  components/
    ui/          Button, Chip, Panel, Tape, Ruler, SpecLabel, Swatch, GarmentPlaceholder...
    studio/      Sidebar, CommandBar, CaptureButton, ProjectRow, SwatchCard...
    portfolio/   ChapterNav, PaletteList, MeasurementTable...
    marketing/
  lib/
    supabase/    client.ts, server.ts, proxy.ts (session refresh for src/proxy.ts), env.ts
    mock/        mock data used until each screen is wired to Supabase
    types.ts     app types, 1:1 with docs/DATA_MODEL.md
    constants.ts the 7 stages, username rules, reserved usernames
    progress.ts  project progress for the Tape
    gsap/        index.ts (core, Notch ease, defaults) + one file per plugin
    palette.ts   color extraction and naming
    depth.ts     depth estimation for the motion ad
  styles/tokens.css
supabase/migrations/
docs/
```

## How to work in this repo

1. **Match the mockups.** Before building a screen, open its file in `docs/mockups/`.
   Inline styles there hold the exact sizes, colors and spacing. Translate them into
   Tailwind classes and shared components; never copy the mockup runtime syntax
   (`{{holes}}`, `<sc-for>`, `<dc-import>`, `DCLogic`) into the app.
2. **UI first, with mock data.** Each screen is built against `src/lib/mock/` first,
   then wired to Supabase in a later milestone. Keep mock data shaped exactly like the
   real types in `src/lib/types.ts` so the swap is trivial.
3. **Shared components before screens.** If two screens need the same element
   (panel, tape, chip, swatch card), build it once in `components/ui`.
4. **Small commits, one task at a time.** Finish, run `npm run build`, tick the box in
   `docs/BUILD_PLAN.md`, then move on.
5. **Ask before adding a dependency** that is not in the stack list above.
6. **Mobile first.** Most users arrive from Instagram on Android phones. Every screen
   must work at 390px wide. See the mobile notes in `docs/SCREENS.md`.

## Design rules that must never break

- The platform is the gallery, not the art. Student work carries the color; the UI stays neutral.
- One signature color: indigo `#2E3A87`. Measuring-tape yellow `#E8B523` ONLY for progress and measurement.
- Public portfolios are the quietest surface: near-white or black, almost no Notch branding.
- Instrument Serif for headlines, Hanken Grotesk for UI and body, IBM Plex Mono ONLY for
  real measurements, specs and data (the allow-list in `docs/DESIGN_SYSTEM.md`, Typography).
  Never mono as decoration.
- No all-caps labels. No single italic or colored word inside a headline. No `→` in button text.
- No gradient washes, no emoji in UI, no identical-card grids with the same soft shadow.
- Motion is slow and deliberate. One orchestrated moment per page. Respect `prefers-reduced-motion`.
- Touch targets at least 44px. Text contrast at least 4.5:1. Real `<button>`, `<a>`, `<label>` elements.
- Copy is plain, active and sentence case. A button says exactly what happens ("Publish to portfolio").

### How the design rules are enforced in code

- Tailwind's default color palette is removed (`--color-*: initial` in `globals.css`), and so
  are its default shadow, radius and easing scales. Only Notch tokens exist, so `bg-indigo-500`,
  `bg-white`, `shadow-lg` or `rounded-xl` cannot sneak in. Use `bg-paper`, `text-ink`,
  `border-line`, `bg-indigo`, `bg-tape` and the other tokens in `src/styles/tokens.css`; the three
  shadows are `shadow-capture`, `shadow-card`, `shadow-preview`; pills are `rounded-full`.
- Dark mode follows `data-theme="dark"` (the student's `portfolio_theme`), never the OS
  setting. A dark area inside a light page (DarkPanel, the brand band) is `bg-night` with
  `data-surface="dark"`, so text, line, indigo and focus colors switch to values that pass
  contrast on it. A light element inside a dark area sets `data-surface="light"`.
- Primary buttons use `text-on-indigo`, not white, so they stay readable in dark mode.
  Bare `transition-*` utilities already use the Notch ease at 180ms.
- Type sizes are tokens named by pixel size (`text-13` is 13px, as the mockup writes it);
  Tailwind's rem sizes are removed.
- Mockup pixel sizes under 44px (nav items, color dots, chips) keep their visual size,
  and get a 44px hit area on touch screens with the `touch-target` utility.
- On night (`data-surface="dark"`) use Button `onDark` / `onDarkOutline`, text and links;
  light-surface components (chips, tags, segmented controls, spec labels, swatch cards,
  tapes) need a `data-surface="light"` island there.
- Student colors come from data (inline `style`), never tokens. `src/lib/color.ts` gives
  contrast, the Studio accent (set it only with `accentStyle`), text on a color (`textOn`)
  and garment-flat strokes (`strokeOn`).

## Component conventions

- One component per file in `src/components/<area>/`, PascalCase file and named export
  (`Button.tsx` exports `Button`). No default exports outside `src/app`.
- Server components by default. Add `"use client"` only for state, effects, event handlers,
  Radix primitives or GSAP.
- Props are a typed `<Name>Props` interface. Accept `className` (appended last with `cx`
  from `src/lib/cx.ts`) and pass other native props to the root element. React 19: `ref`
  is a plain prop, no `forwardRef`.
- Style only with tokens (colors, `text-13` sizes, `rounded-full`, `shadow-card`).
  Arbitrary values only for mockup dimensions (`w-[340px]`), never for colors.
- Accessibility: real elements, the global focus ring, 44px hit areas, state in
  `aria-pressed` / `aria-current` / `aria-selected`, decorative SVG `aria-hidden`.
- Primitives from `radix-ui` (`Slot`, `ToggleGroup`, `Tooltip`, `VisuallyHidden`). Icons
  from `lucide-react`, 16–18px, `strokeWidth={1.75}`, `aria-hidden`.
- Every component gets a section on `/dev/components` showing each variant, size and state.
- Pure logic lives in `src/lib` with a `*.test.ts` next to it (`npm test`, vitest).

## Frontend skills

Two skill sets live in `.agents/skills/` (linked into `.claude/skills/`, tracked in
`skills-lock.json`). Use them for every frontend task.

- **GSAP** (`gsap-core`, `gsap-react`, `gsap-timeline`, `gsap-scrolltrigger`, `gsap-plugins`,
  `gsap-performance`, `gsap-utils`, `gsap-frameworks`). Import GSAP only from `src/lib/gsap/`
  (the core from `index.ts`, each plugin from its own file such as `scroll-trigger.ts`, so a
  page loads only what it uses), in `"use client"` components, with `useGSAP` and a scope. GSAP is for
  scroll and runtime-controlled motion: ruler ticks, portfolio image reveals and chapter
  tracking, the Swatchbook grid/cutting-table switch, and the motion-ad preview camera paths.
  The homepage hero's load sequence (headline rises, garment draws, annotation leader lines
  extend) is CSS keyframes instead: it must start at first paint, before any JavaScript
  arrives on a phone on 4G, and needs no runtime control. It is still the page's one
  orchestrated moment, on the same ease and timings. Use the `notch` ease
  (`cubic-bezier(.2,.7,.2,1)`), 400–700ms, never bounce, back or elastic eases. Every
  animation has a reduced-motion path via `gsap.matchMedia()`, and animated parts carry
  `data-draw-in` so they never flash finished before the animation starts. Quick feedback (hover,
  open, select, 150–200ms) is plain CSS with `var(--ease-notch)`.
- **design-taste-frontend** (anti-slop checks). The approved mockups and
  `docs/DESIGN_SYSTEM.md` win every conflict with this skill. In particular these are
  intentional and must stay: Instrument Serif, `lucide-react`, hand-drawn garment flats and
  the notch mark, the pattern-paper dots, the homepage split section headers, the "Free for
  students" line under the hero buttons, numbered 01–04 steps and 01–07 chapters, the Tape
  progress track, and the ink "For brands" band. Never use stock or picsum photos: use
  `GarmentPlaceholder` until real student images exist. Use the skill for what the docs do
  not cover: loading, empty and error states; button and form contrast checks; a copy
  self-audit (plain sentences, no em dashes in UI copy); explicit 390px layouts; animating
  only transform and opacity; no scroll listeners; `min-h-dvh` over `h-screen`; and its
  pre-flight checklist before a screen is called done. It does not apply to dense Studio
  UI beyond those general checks.

## Product rules

- The Studio must never feel like homework. Saving takes one tap. Anything that needs
  maintenance gets automated or cut.
- The Swatchbook is private by default.
- AI does chores only (tagging, layout, background removal). It never generates design work.
- Never use "NIFT" in branding or copy. Say "design students".

## Not in scope yet (do not build)

Brand side (search, shortlists, job posts, billing), freelance briefs, the browser
extension, Pinterest import, AI auto-tagging, visual similarity search, reel generator,
print-on-mockup, swatch digitizer, virtual exhibition, QR cards, line-up generator,
3D garment viewer and AR, Someday / Calendar / Opportunities / Material library /
Collaborators full pages (sidebar links can point to a "coming soon" state).
