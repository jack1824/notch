@AGENTS.md

# Notch

## Current status

Updated 2026-10-03.

- **M0, M1 and M2: done**, including M2's reopened homepage task: the approved landing page
  (docs/LANDING.md, docs/mockups/landing.html) replaces the Main.dc.html homepage.
  `npm run build`, `npm run lint` and `npm test` pass. The public pages (/aditirao,
  /aditirao/monsoon-reworked-in-khadi, /rheadsouza for the dark theme) read the local store
  (seeded from the mock data) through `src/lib/data/public.ts`. Development pages: `/dev`,
  `/dev/components`, `/dev/motion` (404 in production unless NOTCH_DEV_PAGES=1).
- **M3: done** (the Studio and tools on mock data: /studio, /studio/swatchbook,
  /studio/workbench, /studio/front-row, the three tools; ?empty=1 shows empty states).
- **Landing page: done** (M2's reopened task, 2026-10-02): matches docs/mockups/landing.html
  by pixel diff, axe clean; the agreed differences are listed in docs/LANDING.md.
- **B0: done** (2026-10-02): stage templates per discipline, flexible stages, the v2 personas
  (Aditi, Textile design; Kabir, Fashion design; switch at /dev/persona?as=kabirmenon), the
  v2 sidebar with coming-soon tool pages, and /onboarding.
- **L0: done** (2026-10-02): the Studio and the public pages read the local store
  (`.data/notch.json`, docs/DATA_MODEL.md "The local store"), and every Studio edit saves
  through the server actions in `src/app/studio/actions.ts` (pure edits in
  `src/lib/store/edits.ts`; shared save messages in `src/lib/saving.ts`). Screens show a change
  at once and keep it over the props while it saves (the Workbench's `usePendingChanges`);
  never await an action inside a transition (it holds back navigation). `/dev` resets the store.
- **M5: built** (2026-10-03; acceptance on a real Android phone still to do): named palettes,
  link capture (Pinterest, Instagram where public, any page) with SSRF-safe fetching, alt text
  and the Swatchbook details editor, the installable app and share target (no service worker).
- **M7: built** (PDF export and the motion ad 2026-10-03; round 3: the template on the public
  page and its PDF, background removal from the Swatchbook and the generator's files pane).
- **Built on the local store (2026-10-03):** the toolkit (Repeat Maker, Print Studio,
  Colorway Studio, Sample Log, Weave Draft Studio, Craft studies, Range Planner, Fit Log,
  Fabric and trims) on tested engines in src/lib/{repeat,preflight,print,weave,colorway,
  samples,crafts,range,fit,materials}; the live Assistant (src/lib/ai, src/lib/ai-server,
  /api/ai/*: brief decoder, writing, provocations, mock jury, the AI log) and the research
  agent (src/lib/research, /api/ai/research) on the free Groq, Gemini and Tavily keys.
- **Two dev servers side by side:** `NOTCH_INSTANCE=textile NOTCH_DEFAULT_PERSONA=aditirao
  npx next dev -p 3000` and `NOTCH_INSTANCE=fashion NOTCH_DEFAULT_PERSONA=kabirmenon
  NOTCH_DIST_DIR=.next-fashion npx next dev -p 3001`; one store, a cross-process lock.
  Turbopack's disk caches are off (the disk is nearly full).
- **Round 3: built** (2026-10-03; plan and specs in docs/plans/round3/, DECISIONS.md first):
  Workbench editing (project details, finish, delete, stage editing, the Swatchbook picker and
  tray), the owner-only preview, the template on public pages, the public "Download PDF", the
  craft study as a portfolio chapter, Swatchbook delete with its confirm, Someday
  (/studio/someday), background removal (Swatchbook details and the generator's files pane),
  real events (VisitBeacon, /api/events, the owner mark), Front Row and Today on them, the QR
  card, Calendar (/studio/calendar), Settings, onboarding that makes a new student,
  range_critic, technical_checker and palette_suggestions; shared tools for both branches;
  no hardcoding (any student works, /dev creates a test student). The user's rules: finished
  features only, nothing hardcoded to the prototype data (Aditi, Kabir, Monsoon, Indigo
  workwear are demo data), the Studio accent follows the active project. Test data left in
  the store by agents: the user chose to leave it for now.
- **Still open after round 3:** dragging Swatchbook cards onto a sidebar project (M6), the
  performance and deploy lines of M8, Opportunities, Material library, Collaborators and the
  reel generator (coming-soon pages), a Development chapter from the Fit Log, and
  acceptance on a real Android phone. A visitor without a persona cookie sees the server's
  default student in the Studio (the prototype's choice until M4): browser checks that save
  in the Studio must sign in first with /dev/persona?as=<test student> in the same run.
- **Pattern that worked:** read the mockups, put shared data and helpers in place first, build
  in parallel with each builder owning its files (exact mockup references in every prompt),
  check in the browser, run a review with a skeptical verifier per finding, fix by area,
  commit, tick, push to GitHub (`origin`, https://github.com/jack1824/notch).
- **Browser checks:** `node scripts/cdp-shot.mjs <url> <width> <outPrefix> [#id | text=...]`
  (screenshots, overflow check, console errors). Run `next dev` on a spare port if the
  user's own dev server is not running; stop yours when done.
- **Supabase:** the hosted project's keys are in `.env.local` (never print or commit them).
  Used from M4. `.mcp.json` (the user's Supabase MCP config) is deliberately untracked.
  Docker and local Supabase are not needed. Cloudinary is not needed until M8.
- **Open decisions:** M2 left out links with nowhere to go: "See all work" (no graduate show index), "See
  pricing" (no pricing page), footer "Privacy" (no privacy page). "Start hiring" in the brand
  band is left out too until a brand path exists (/login is the student Studio).
- **Known for later:** `@imgly/background-removal` is AGPL:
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
| `docs/LANDING.md` | The landing page (the homepage at `/`): components, motion spec, "Done when" checks. Its source of truth is `docs/mockups/landing.html`, a working page. |
| `docs/mockups/` | The approved mockups as HTML. Source of truth for how screens look. |
| `docs/mockups/README-v2.md` | The v2 mockups for docs/BRANCH_AI_PLAN.md (branch toolkits, AI assistant, Print Studio, branch-aware sidebar and onboarding): each file, its plan section, and the decisions they made. Build them the same way as the originals. |
| `docs/project-brief.html` | Full product brief: strategy, all tools, roadmap. Context only. |
| `docs/BRANCH_AI_PLAN.md` | Approved extension: branch-aware stages (B0, between M3 and M4), the textile and fashion toolkits, Print Studio and the AI studio assistant (N1–N6, after M8). |

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind CSS v4. Next 16 differs from older
  versions: read `node_modules/next/dist/docs/` before using an API you are unsure of.
- Supabase: auth, Postgres, storage (`@supabase/ssr`, `@supabase/supabase-js`, `supabase` CLI)
- Cloudinary (`next-cloudinary`) for image delivery
- `gsap` + `@gsap/react` for orchestrated animation, `lenis` for smooth scrolling on the
  landing page only, CSS transitions for quick feedback,
  `radix-ui` for accessible primitives, `cmdk` command bar, `@dnd-kit` drag and drop,
  `lucide-react` icons
- `node-vibrant` palettes, `@imgly/background-removal` in-browser background removal
- `@huggingface/transformers` (Depth Anything) + `three` (+ `@types/three`) + `@react-three/fiber` for the 3D ad
- `@react-pdf/renderer` PDF export, `react-hook-form` + `zod` (+ `@hookform/resolvers`) forms,
  `@tanstack/react-query` data, `@serwist/next` + `serwist` PWA and share target
- `vitest` (dev only) for unit tests of pure helpers in `src/lib`
- Node 22+ (`engines` in package.json)
- Deploy on Vercel
- From N3 (docs/BRANCH_AI_PLAN.md §7, decided 2026-10-02 after research; not Anthropic, the
  user's call on cost): AI from server routes only (`src/app/api/ai/<capability>/route.ts`)
  through `src/lib/ai/` (REST with fetch, no SDK). Text on **Groq** (paid tier, strict JSON
  schema, Zero Data Retention); images on **Gemini** (`store:false` on every request).
  Notch accounts are 18+ (Gemini's terms; the user's call). Free keys for the prototype (the
  user's call): move to paid tiers before real students' unpublished work goes through; never
  the NVIDIA trial in production. Env vars as listed in §7.2: keys server only
  (never `NEXT_PUBLIC_`), models as `provider:model`, never hardcoded,
  `AI_MONTHLY_FREE_ACTIONS=100`. Sourced answers come from Notch's own retrieval; the model
  cites only passage ids we sent and code checks every quote.

## Commands

```bash
npm run dev        # local dev server
npm run build      # production build, must pass before a milestone is done
npm run lint
npm test           # vitest unit tests for src/lib
node scripts/check-secrets.mjs && git push   # every push goes through the secret check
npx supabase start # local Supabase (needs Docker)
npx supabase migration new <name>
npx supabase db reset
```

## Folder structure

This is the target layout. Files appear in the milestone that needs them (for example
`palette.ts` in M5, `depth/` in M7, `supabase/migrations/` from M4). `components/dev/` holds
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
    share-target/page.tsx           the share page (items saved before it opens)
    share-target/receive/route.ts   POST from the phone's share sheet (manifest share_target)
    app.webmanifest/route.ts        the manifest, linked from the Studio and the share page only
    app-icon/[file]/route.tsx       app icons (ImageResponse)
    api/files/[...path]/route.ts    the local store's uploaded files (images and videos)
    api/ai/<capability>/route.ts    the AI assistant (N3)
    login/page.tsx
  components/
    ui/          Button, Chip, Panel, Tape, Ruler, SpecLabel, Swatch, GarmentPlaceholder...
    studio/      Sidebar, CommandBar, CaptureButton, ProjectRow, SwatchCard...
    portfolio/   ChapterNav, PaletteList, MeasurementTable...
    landing/     the landing page (docs/LANDING.md): HeroSew, BranchTags, RepeatDemo, useLenis, useMagnetic...
    onboarding/  the discipline step (B0)
  lib/
    supabase/    client.ts, server.ts, proxy.ts (session refresh for src/proxy.ts), env.ts
    mock/        mock data used until each screen is wired to Supabase
    types.ts     app types, 1:1 with docs/DATA_MODEL.md
    constants.ts the 7 stages, username rules, reserved usernames
    progress.ts  project progress for the Tape
    gsap/        index.ts (core, Notch ease, defaults) + one file per plugin
    store/       the local store until M4: db.ts, migrations.ts, seed.ts, tables.ts, edits*.ts, student.ts
    data/        view builders per screen (pure functions over the tables)
    palette.ts, palette-extract.ts, image-prep.ts   color extraction (browser) and naming
    link-preview.ts  server fetch of a link's picture (SSRF protected)
    pwa.ts, share.ts the manifest and the share form
    pdf/         the project and tech pack PDFs (browser)
    depth/, motion/  Depth Anything worker and the motion ad's camera paths and video
    ai/          the AI assistant: config, providers, run, capabilities, sources, eval
    repeat/ preflight/ print/ weave/ colorway/ samples/ crafts/ range/ fit/ materials/   toolkit engines
  styles/tokens.css
supabase/migrations/
docs/
```

## How to work in this repo

1. **Match the mockups.** Before building a screen, open its file in `docs/mockups/`.
   Inline styles there hold the exact sizes, colors and spacing. Translate them into
   Tailwind classes and shared components; never copy the mockup runtime syntax
   (`{{holes}}`, `<sc-for>`, `<dc-import>`, `DCLogic`) into the app. The same goes for the
   v2 mockups (B0, N1–N6): exact sizes, colors and spacing from the inline styles, and the
   logic in each file's script block (repeat layouts, drawdowns, floats, colorway mapping,
   print checks, the sidebar's tool lists) ported into normal React and `src/lib`.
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
  The landing page (`/`) follows `docs/LANDING.md` and `docs/mockups/landing.html`, which are
  approved for that page and win over the rules in this paragraph where they differ: GSAP
  for its hero intro and sew timeline, several scroll-driven sections, Lenis smooth scroll,
  and the elastic swing of the hang tags. Everywhere else: use the `notch` ease
  (`cubic-bezier(.2,.7,.2,1)`), 400–700ms, never bounce, back or elastic eases. Every
  animation has a reduced-motion path via `gsap.matchMedia()`, and animated parts carry
  `data-draw-in` so they never flash finished before the animation starts. Quick feedback (hover,
  open, select, 150–200ms) is plain CSS with `var(--ease-notch)`.
- **design-taste-frontend** (anti-slop checks). The approved mockups and
  `docs/DESIGN_SYSTEM.md` win every conflict with this skill. In particular these are
  intentional and must stay: Instrument Serif, `lucide-react`, hand-drawn garment flats and
  the notch mark, the pattern-paper dots, everything in the approved landing page
  (docs/mockups/landing.html), numbered 01–04 steps and 01–07 chapters, and the Tape
  progress track. Never use stock or picsum photos: use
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
- AI helps students think and saves them time, but the design is always the student's, and
  the process shows what AI helped with (docs/BRANCH_AI_PLAN.md §2, replacing "AI does chores
  only"). It never generates design work; no image generation in v1.
- The AI studio assistant's principles (docs/BRANCH_AI_PLAN.md §7.1), in every system prompt:
  1. The student is the designer. Offer questions, observations, checks and drafts for the
     student to edit. Never produce finished design work.
  2. Ground answers in the student's own material (references, sketches, notes, brief)
     whenever possible.
  3. Factual claims about crafts, history and techniques cite a source. Without a reliable
     source, say so plainly instead of guessing.
  4. Be specific and brief, like a good studio tutor: direct, kind, practical.
  5. Respect cultural context: credit crafts and artisans correctly; never invent the
     meaning of a motif.
  6. Output structured JSON matching the capability's schema so the UI can render it.
- Everything AI produced is labeled "Assistant", stays editable, and is logged in
  `ai_actions`; the student decides whether the AI log shows on the public portfolio.
- Never use "NIFT" in branding or copy. Say "design students".

## Not in scope yet (do not build)

Planned, but only in its own milestone (docs/BRANCH_AI_PLAN.md, B0 then N1–N6 after M8; do
not start N1–N6 before the core loop is done unless the user says so): branch-aware stages
and disciplines (B0), the textile toolkit (Repeat Maker, Colorway Studio, Weave Draft Studio,
Sample Log, Craft Cluster Documenter, Motif Tracer), the fashion toolkit (Research Boards,
Croqui Library, Range Planner, line-up generator, Fabric and Trims Tracker, Fit Log), Print
Studio (preflight, export presets, print partner handoff) and the AI studio assistant with
its AI log.

Out of scope entirely for now: AI image generation (v1 has none), branches other than
Fashion Design and Textile Design (Fashion Communication, Accessory, Apparel Production,
Knitwear, Leather, Fashion Interiors: the structure must allow them, but no templates or
tools yet), in-app print ordering and payments, the brand side (search, shortlists, job
posts, billing), freelance briefs, the browser extension, Pinterest import, visual
similarity search, the reel generator, print-on-mockup, the swatch digitizer, the virtual
exhibition, the 3D garment viewer and AR, and full Opportunities / Material library /
Collaborators pages (sidebar links point to a "coming soon" state). The QR card, Someday and
Calendar were built in round 3.
