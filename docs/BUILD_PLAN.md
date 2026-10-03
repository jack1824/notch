# Build plan

Goal of this plan: turn the approved mockups into a working prototype of the core loop
that can be put in front of about 20 students.

Rules:
- Work milestone by milestone, task by task. Tick `[x]` when a task is done.
- A milestone is done when every task is ticked, `npm run build` passes, and its
  acceptance criteria are checked on desktop and at 390px wide.
- Screens are built with mock data first (M1–M3), then wired to Supabase (M4–M7).
- Order changed 2026-09-30 (the user's call): login, auth and Supabase wait. After M3, B0
  and the landing page, the features are built for real on a local store (L0) that runs on
  the user's machine: M5, M6, M7 and M8, then N1–N6. M4 (auth and profiles on Supabase) comes
  when the prototype is ready for other people, and moves the store's tables to Supabase.
- B0 (branch-aware stages) and N1–N6 (branch toolkits, AI studio assistant, Print Studio)
  come from `docs/BRANCH_AI_PLAN.md`, which has the full spec. B0 sits between M3 and M4;
  N1–N6 come after M8. Do not start N1–N6 before the core loop is done unless asked.

---

## M0: Project setup

- [x] Next.js App Router + TypeScript + Tailwind v4 project, all packages from CLAUDE.md installed (`gsap` + `@gsap/react` replace `motion`, agreed at M0)
- [x] Fonts via `next/font/google`: Instrument Serif, Hanken Grotesk, IBM Plex Mono
- [x] `src/styles/tokens.css` + `@theme` mapping from `docs/DESIGN_SYSTEM.md` (light and dark)
- [x] Supabase local project (`npx supabase init`), `.env.local` with Supabase and Cloudinary keys, `.env.example` committed. Keys deferred by decision (2026-09-29): the prototype runs on mock data; a blank `.env.local` exists to fill when Supabase is set up
- [x] `src/lib/supabase/` client, server and proxy helpers (Next 16 renamed middleware to proxy)
- [x] `src/lib/types.ts` with app types matching `docs/DATA_MODEL.md`
- [x] `src/lib/mock/` seeded from mockup content (Aditi Rao, 3 projects, 13 items, 1 tech pack)
- [x] Folder structure from CLAUDE.md in place, ESLint passing

**Accept:** app runs, a blank page shows the correct fonts and paper background.
Checked 2026-09-29 at 1440, 820 and 390px wide.

## M1: Design system components

- [x] `Button` (primary, outline, dark, onDark; also accent, quiet, onDarkOutline and a header size)
- [x] `Chip`, `Badge`, `SegmentedControl` (plus `Tag`)
- [x] `Panel`, `DarkPanel`
- [x] `Tape`, `Ruler`, `SpecLabel` (with leader line) (plus `RulerDrawIn`)
- [x] `SwatchCard`, `ColorDot`, `Avatar` (plus `NoteCard`)
- [x] `GarmentPlaceholder` (dress, jacket, kurta, trouser paths from the mockups)
- [x] A dev-only `/dev/components` page showing every component and state

**Accept:** every component matches the mockups, has visible focus, works with keyboard.
Checked 2026-09-30: a 10-agent review (fidelity, accessibility, code, design rules) with
every finding re-verified, fixes applied, then checked in the browser at 1440 and 390px.

## M2: Public pages (mock data)

- [x] Landing page per docs/LANDING.md (replaces the Main.dc.html homepage built earlier in M2)
- [x] Public portfolio `/[username]`
- [x] Project page `/[username]/[project]` with sticky chapter nav, mood board palette, tech pack excerpt
- [x] Mobile layouts for both, matching `MobilePortfolio.dc.html`
- [x] Portfolio dark theme

**Accept:** side by side with `Portfolio.dc.html`, layout and type match. Lighthouse accessibility 95+.
The landing page, per `docs/LANDING.md` "Done when": side by side with `docs/mockups/landing.html`
at 1440px and 390px, layout and motion match; no console errors, and ScrollTriggers are
cleaned up on route change; Lighthouse accessibility 95+, and the page works with JavaScript
animations disabled.
Landing checked 2026-10-02: pixel diff against landing.html at the same scroll positions,
0.15% or less at 1440 and 390, light and dark (the differences are listed in LANDING.md);
reduced motion matches but for the tags' tilt; axe-core 0 violations at 1440, 390 and dark;
no console errors; leaving for /login removes Lenis, the pin and the theme, and returning
restores them; with JavaScript off everything is visible.
Checked 2026-09-30: builders measured against the mockups at 1440 and 390; a 12-agent
review (fidelity, accessibility, code, design rules; 32 of 33 findings verified) was fixed;
axe-core (Lighthouse's accessibility engine) reports 0 violations on the public pages; no
horizontal overflow from 320 to 1440.

## M3: Studio and tools UI (mock data)

- [x] Studio shell: sidebar, active states, `--accent` switching, mobile bottom tab bar
- [x] Command bar (`cmdk`) with navigation commands
- [x] Capture button and capture sheet (UI only)
- [x] Today, including clickable project rows that switch the accent and palette
- [x] Swatchbook: grid view, cutting table view with draggable cards (positions kept in state), detail panel, filters
- [x] Workbench: project list and project page with interactive stage track and stage panel
- [x] Front Row with SVG line chart and bars
- [x] Portfolio generator with the 8 switchable templates
- [x] Motion ad UI with CSS parallax preview (real depth comes in M7)
- [x] Tech pack builder: flats canvas, editable measurement table, BOM table
- [x] "Coming soon" panel for unbuilt sidebar items
- [x] Empty states for Today, Swatchbook, Front Row

**Accept:** the whole mock UI is clickable end to end with mock data. This is the version to show students in interviews.
Checked 2026-09-30: eight builders measured against the mockups at 1440, 1024 and 390; a
13-agent review (fidelity for the screens and the tools, accessibility and keyboard, code,
rules and clickability) with every finding re-verified, then fixed; `npm run build`, lint and
83 unit tests pass; every Studio route at 1440 and 390 with no console errors or overflow.

## B0: Branch-aware core (docs/BRANCH_AI_PLAN.md §3)

Placed here, between M3 and M4 (proposed 2026-09-30, to confirm): no migrations exist yet, so the first
`profiles` (M4) and `project_stages` (M6) migrations are written branch-aware from the
start and never migrated twice; and M3 finishes first on the approved seven-stage
mockups, so the Studio build is not reshaped halfway. B0 does the code on mock data; its
two database items land in the M4 and M6 migrations and are ticked there.

- [x] Discipline templates in `src/lib/disciplines/` (fashion-design.ts, textile-design.ts,
  index.ts), exactly as the tables in BRANCH_AI_PLAN.md §3, plus the current seven stages as
  a `general` template for branches without a template yet
- [x] Flexible stages in types and helpers: stage keys are strings, labels come from the
  project's stage rows, custom and skipped stages; progress = (completed + current
  checklist share) / non-skipped stages
- [x] Workbench stage track and stage panel render any number of stages
- [x] Portfolio chapter nav and chapters use the project's stage labels, numbered 01 to N,
  skipped stages hidden
- [x] Sidebar split into branch tools and shared tools, as the v2 `StudioNav.dc.html`
  (the discipline and year under the logo, "Textile tools" or "Fashion Design tools", then
  "Shared tools"; unbuilt tools open coming-soon pages)
- [x] Swap personas: Aditi is Textile, Kabir is Fashion Design (docs/mockups/README-v2.md).
  Monsoon moves to the Textile template (8 stages, as Assistant.dc.html); Kabir's Indigo
  workwear uses the Fashion Design template (9 stages); other branches' projects (Meera's
  knitwear) stay on `general`. The public Monsoon page then shows the Textile chapters
- [x] Onboarding discipline step (UI on mock data; saved from M4)
- [x] `profiles.discipline` designed as a key with a label registry (in types.ts and
  DATA_MODEL.md; the column itself is created by the M4 migration)
- [x] `project_stages` designed flexible: free-text key, `label`, `is_custom`, `skipped_at`
  (in types.ts and DATA_MODEL.md; the table itself is created by the M6 migration)

**Accept:** a Fashion Design and a Textile Design project each show their own stages on the
Workbench and their public page, and nothing assumes seven.
Checked 2026-10-02 for both personas (Aditi, Textile design; Kabir, Fashion design): the
Workbench with 8 and 9 stages at 1440, 1024 and 390, Monsoon's 8-chapter public nav, Today
and Front Row empty states for Kabir, every sidebar and page link (200), every tool and
coming-soon route (200, unknown ones 404), onboarding end to end (the Studio switches
branch), axe-core 0 violations on ten pages, no overflow or console errors; 104 unit tests
and the production build pass. Not yet reviewed by agents (the run was stopped at the user's
request); the automated checks above stand in for it.

## L0: Local store (the prototype backend, until M4)

- [x] `src/lib/store/`: the DATA_MODEL tables in `.data/notch.json` (gitignored), seeded from
  the mock data and rebuilt when the seed version changes; queued atomic writes; uploads in
  `.data/uploads`
- [x] The data layer (`src/lib/data/public.ts`, `studio.ts`) reads the store; one signed-in
  student at a time, chosen with a development persona switch until M4 brings accounts
- [x] Server actions for every Studio edit, revalidating the pages that show it
  (`src/app/studio/actions.ts` over the pure edits in `src/lib/store/edits.ts`): new project
  from the template, rename, checklist, stage done, the brief, uploads to a stage, publish and
  unpublish, cutting table positions, add to project, captures (image, link, note), tags
  (Someday), the tech pack (autosave), the generator's template and uploads, and Today's
  "move it to the top"
- [x] Uploaded files served from `/api/files/...`
- [x] `/dev`: switch persona (Aditi, Textile design; Kabir, Fashion design) and reset the store

**Accept:** an edit in the Studio survives a reload and shows on the public pages.
Checked 2026-10-02: as Kabir, a new project with a brief, a tick, a done stage and an
uploaded final look survived a fresh load and, once published, showed on /kabirmenon and its
own page with the stored image; each builder proved its area the same way (Workbench,
Swatchbook and capture, tech pack, generator, Today). A three-agent review (data and
security, client state and accessibility, rules and copy) with every finding checked and
fixed; among them, saves no longer hold back navigation (116 ms with a 4 s save pending, was
4 s). `npm run build`, lint and 130 unit tests pass.

Along the way L0 makes these later tasks real on the local store (ticked below): M5's
uploads and table positions, M6's tech pack saving, public pages and Today. What M5–M7 still
need is listed in each milestone: palette extraction and alt text, editing color and due date,
text and Swatchbook images in every stage, dropping on the references strip, the template on
the public page, and the Supabase migrations and buckets in M4.

## M4: Auth and profiles (deferred until after M8, see the order note above)

- [ ] Migration: `profiles` + RLS, with `discipline` (key, default `fashion_design`) from B0
- [ ] `/login` with magic link and Google
- [ ] Onboarding: name, username, discipline (the B0 step), year, city, and an "I am 18 or
  older" confirmation (Notch accounts are 18+: the AI providers' terms; the user's call, 2026-10-02)
- [ ] `/studio` protected by `src/proxy.ts` (Next 16 renamed middleware to proxy)
- [ ] Public portfolio reads the real profile

**Accept:** a new user can sign up, choose a username, and see their empty Studio and empty public page.

## M5: Swatchbook for real (on the local store until M4)

- [ ] Migrations: `items` + RLS, `items` storage bucket (M4; the local store migrates in place
  meanwhile: step 2 added `alt_text`)
- [x] Alt text for pictures: an `alt_text` column on `items` (text null; add it to
  `docs/DATA_MODEL.md`, `src/lib/types.ts` and the mock items), written where the title is
  edited. Public pages name a picture by its alt text, then its title (`chaptersOf` in
  `src/lib/data/public.ts`); a picture with neither stays decorative
- [x] Upload (drag and drop, capture sheet) to storage (the local store's uploads from L0; the
  `items` bucket in M4)
- [x] Client-side palette extraction + naming (`src/lib/palette.ts`, `palette-extract.ts`,
  `image-prep.ts`), saved to the item; pictures saved on the server get theirs from a fill-in
  pass in the browser
- [x] Grid and cutting table read real items; cutting table positions persist (local store, L0)
- [x] Color and tag filters on real data (palettes and "Looks similar" work by color name)
- [x] Installable app + `/share-target` saving to the Swatchbook: a manifest and icons
  (`src/app/app.webmanifest`, `src/app/app-icon`), POST `/share-target/receive` saving before
  the share page opens. No service worker and no Serwist (removed 2026-10-02: Chrome installs
  and receives shares without one; Serwist did not build with Turbopack)
- [x] Link capture (added 2026-10-02, the user's question): paste or share a Pinterest pin,
  an Instagram post (public) or any page, and the server saves its picture with the source kept
  privately (`src/lib/link-preview.ts`, SSRF protected); otherwise a link with "Add the picture"

**Accept:** on an Android phone, sharing an image from the gallery or Instagram saves it to the Swatchbook with a named palette.
Built and checked 2026-10-03 on the desktop (curl, Chrome's installability check, headless
Chrome at 1440 and 390): three builders and a foundation, each checked by a skeptic, every
finding fixed. Still to do for acceptance: install and share on a real Android phone (Chrome
remote debugging port forwarding to localhost:3000).

## M6: Workbench and publish (on the local store until M4)

- [ ] Migrations: `projects` (with `discipline` and `show_ai_log`), `project_stages` (flexible,
  from B0), `project_items`, `tech_packs` + RLS
- [x] Create project (copies the discipline's stage template into `project_stages`), edit
  title, color, due date (local store, round 3: createProject, updateProjectDetails; finish
  and delete too)
- [x] Stage content: text, images from upload or Swatchbook, mark stage done, checklist
  (round 3: plus stage editing, rename, move, skip, add, delete)
- [ ] Drag Swatchbook items onto a project (sidebar drop target and references strip). Still
  open: the Workbench's "Add from Swatchbook" picker and "Add to project" do this job today
- [x] Tech pack builder saves to `tech_packs` (local store, L0: autosaves as the student types)
- [x] Publish and unpublish: copies images to the `portfolio` bucket, sets `published_at`
  (local store, round 3; the owner's preview at /<username>/<slug>/preview)
- [x] Public project page reads real published data (local store, L0)
- [x] Today reads real projects and progress (local store, L0)

**Accept:** a student can go from a saved reference to a published project page, and the page works signed out.

## M7: Tools for real (on the local store until M4)

- [x] Portfolio generator: template saved per project and used by the public page (round 3,
  template-look.ts; the public page's "Download PDF" wears it too)
- [x] Background removal in a Web Worker with per-image progress (round 3, src/lib/cutout:
  from the Swatchbook details and from the generator's files pane, select, remove with a
  progress tape per tile, restore; still to check on a real Android phone)
- [x] PDF export of a project (`@react-pdf/renderer`) and of a tech pack (drawn in the
  browser, `src/lib/pdf`; OFL fonts with Indian-script fallbacks in `public/fonts/pdf`)
- [x] Motion ad: Depth Anything in a Web Worker, three.js displacement, 4 camera paths, `MediaRecorder` export, saved to `generated_assets` (`src/lib/depth`, `src/lib/motion`; still to check: the recorded MP4 on a real Instagram upload)
- [x] "Made from this project" list reads real assets (`generated_assets`, round 3)

**Accept:** a garment photo becomes a 10 second 9:16 video that plays on Instagram, made entirely in the browser.

## M8: Front Row and polish

- [x] Migration: `events`; server route recording views, PDF downloads, contact clicks, source from `?ref=`
  (local store, round 3: /api/events, VisitBeacon, the owner mark; the Supabase migration comes with M4)
- [x] Front Row reads real events; insight rules from DATA_MODEL (round 3, plus the QR card)
- [x] "Coming up" reads project due dates and `calendar_entries` (round 3, with /studio/calendar)
- [ ] Performance: responsive images via Cloudinary, blur placeholders, lazy loading; test on a throttled 4G profile
- [ ] Accessibility pass (keyboard, focus, contrast, screen reader labels)
- [ ] Deploy to Vercel with production Supabase

**Accept:** ready to hand to 20 students.

---

## N1–N6: Branch toolkits, AI assistant, Print Studio (after M8)

Full spec, routes and data in `docs/BRANCH_AI_PLAN.md` (§4–8), `docs/SCREENS.md` (§13–27)
and `docs/DATA_MODEL.md`. Mockups: the v2 set in `docs/mockups/` (README-v2.md); screens
without one follow `docs/DESIGN_SYSTEM.md` and reuse the existing components. If time runs short, protect the minimum: Repeat Maker with
preflight, Range Planner, Brief Decoder, Mock Jury and the AI log.

### N1: Branch foundation (2 weeks)

- [x] Discipline-specific sidebar tools (stage tool links in the stage panel: round 3)
- [x] Assistant drawer (live, not a shell: N3 landed with it), stage checklists from templates
- [x] Settings: change discipline, edit stages (rename, skip, reorder, add) (round 3,
  /studio/settings; stages are edited per project on the Workbench, "Edit stages")

### N2: Textile toolkit v1 (3 weeks)

- [x] Repeat Maker with edge check and real-size export (PNG and TIFF, in a worker)
- [x] Preflight library for fabric prints (`src/lib/preflight/`, BRANCH_AI_PLAN.md §6.1)
- [x] Colorway Studio
- [x] Sample Log

### N3: AI assistant v1 (3 weeks)

- [x] AI server routes on Groq and Gemini (researched and spiked 2026-10-03; provider and
  model per capability from env, never hardcoded), quotas, caching, rate limits
- [x] `ai_actions` log, AI log tab, "How AI was used" on the portfolio
- [x] brief_decoder, research_partner (a design research agent: museum, archive, craft and
  reference sources, Tavily web search capped at 30 a day, checked quotes), writing, mock_jury

**Test with Fashion Design and Textile Design students in Chennai here, before N4.**

### N4: Fashion Design toolkit (3 weeks)

- [x] Range Planner, Fabric and Trims Tracker, Fit Log
- [ ] Line-up Generator, Croqui Library, Research boards
- [x] provocations
- [x] range_critic, technical_checker (FD)

### N5: Textile toolkit v2 (2–3 weeks)

- [x] Weave Draft Studio with WIF export (and import)
- [x] Craft Cluster Documenter with consent handling
- [ ] Motif Tracer (a vectorizing library is a dependency: ask first)
- [x] technical_checker (TD)

### N6: Print Studio (2 weeks)

- [x] Paper preflight and all export presets
- [x] Print partners table and handoff flow (placeholder partners only)
- [ ] Chennai pilot partners added (real partners, by the user)

---

## After this plan (not now)

Brand side (search, shortlists, posts, pricing), reel generator, mood board maker,
link-in-bio page, QR cards, Pinterest import, browser extension, AI image generation,
visual search (CLIP + pgvector), 3D garment viewer and AR, print-on-mockup, swatch
digitizer, virtual exhibition, in-app print ordering, branches beyond Fashion Design and
Textile Design, Someday, Calendar, Opportunities, Material library, Collaborators. Full
list and order in `docs/project-brief.html`.
