# Build plan

Goal of this plan: turn the approved mockups into a working prototype of the core loop
that can be put in front of about 20 students.

Rules:
- Work milestone by milestone, task by task. Tick `[x]` when a task is done.
- A milestone is done when every task is ticked, `npm run build` passes, and its
  acceptance criteria are checked on desktop and at 390px wide.
- Screens are built with mock data first (M1–M3), then wired to Supabase (M4–M7).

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

- [x] Homepage `/`, all 8 sections, hero load animation with reduced-motion fallback
- [x] Public portfolio `/[username]`
- [x] Project page `/[username]/[project]` with sticky chapter nav, mood board palette, tech pack excerpt
- [x] Mobile layouts for both, matching `MobilePortfolio.dc.html`
- [x] Portfolio dark theme

**Accept:** side by side with `Main.dc.html` and `Portfolio.dc.html`, layout and type match. Lighthouse accessibility 95+.
Checked 2026-09-30: builders measured against the mockups at 1440 and 390; a 12-agent
review (fidelity, accessibility, code, design rules; 32 of 33 findings verified) was fixed;
axe-core (Lighthouse's accessibility engine) reports 0 violations on the public pages; no
horizontal overflow from 320 to 1440.

## M3: Studio and tools UI (mock data)

- [ ] Studio shell: sidebar, active states, `--accent` switching, mobile bottom tab bar
- [ ] Command bar (`cmdk`) with navigation commands
- [ ] Capture button and capture sheet (UI only)
- [ ] Today, including clickable project rows that switch the accent and palette
- [ ] Swatchbook: grid view, cutting table view with draggable cards (positions kept in state), detail panel, filters
- [ ] Workbench: project list and project page with interactive stage track and stage panel
- [ ] Front Row with SVG line chart and bars
- [ ] Portfolio generator with the 8 switchable templates
- [ ] Motion ad UI with CSS parallax preview (real depth comes in M7)
- [ ] Tech pack builder: flats canvas, editable measurement table, BOM table
- [ ] "Coming soon" panel for unbuilt sidebar items
- [ ] Empty states for Today, Swatchbook, Front Row

**Accept:** the whole mock UI is clickable end to end with mock data. This is the version to show students in interviews.

## M4: Auth and profiles

- [ ] Migration: `profiles` + RLS
- [ ] `/login` with magic link and Google
- [ ] Onboarding: name, username, discipline, year, city
- [ ] `/studio` protected by `src/proxy.ts` (Next 16 renamed middleware to proxy)
- [ ] Public portfolio reads the real profile

**Accept:** a new user can sign up, choose a username, and see their empty Studio and empty public page.

## M5: Swatchbook for real

- [ ] Migrations: `items` + RLS, `items` storage bucket
- [ ] Alt text for pictures: an `alt_text` column on `items` (text null; add it to
  `docs/DATA_MODEL.md`, `src/lib/types.ts` and the mock items), written where the title is
  edited. Public pages name a picture by its alt text, then its title (`chaptersOf` in
  `src/lib/data/public.ts`); a picture with neither stays decorative
- [ ] Upload (drag and drop, capture sheet) to storage
- [ ] Client-side palette extraction + naming (`src/lib/palette.ts`), saved to the item
- [ ] Grid and cutting table read real items; cutting table positions persist
- [ ] Color and tag filters on real data
- [ ] PWA manifest + service worker (`@serwist/next`) + `/share-target` saving to the Swatchbook

**Accept:** on an Android phone, sharing an image from the gallery or Instagram saves it to the Swatchbook with a named palette.

## M6: Workbench and publish

- [ ] Migrations: `projects`, `project_stages`, `project_items`, `tech_packs` + RLS
- [ ] Create project (7 stages created automatically), edit title, color, due date
- [ ] Stage content: text, images from upload or Swatchbook, mark stage done, checklist
- [ ] Drag Swatchbook items onto a project (sidebar drop target and references strip)
- [ ] Tech pack builder saves to `tech_packs`
- [ ] Publish and unpublish: copies images to the `portfolio` bucket, sets `published_at`
- [ ] Public project page reads real published data
- [ ] Today reads real projects and progress

**Accept:** a student can go from a saved reference to a published project page, and the page works signed out.

## M7: Tools for real

- [ ] Portfolio generator: template saved per project and used by the public page
- [ ] Background removal in a Web Worker with per-image progress
- [ ] PDF export of a project (`@react-pdf/renderer`) and of a tech pack
- [ ] Motion ad: Depth Anything in a Web Worker, three.js displacement, 4 camera paths, `MediaRecorder` export, saved to `generated_assets`
- [ ] "Made from this project" list reads real assets

**Accept:** a garment photo becomes a 10 second 9:16 video that plays on Instagram, made entirely in the browser.

## M8: Front Row and polish

- [ ] Migration: `events`; server route recording views, PDF downloads, contact clicks, source from `?ref=`
- [ ] Front Row reads real events; insight rules from DATA_MODEL
- [ ] "Coming up" reads project due dates and `calendar_entries`
- [ ] Performance: responsive images via Cloudinary, blur placeholders, lazy loading; test on a throttled 4G profile
- [ ] Accessibility pass (keyboard, focus, contrast, screen reader labels)
- [ ] Deploy to Vercel with production Supabase

**Accept:** ready to hand to 20 students.

---

## After this plan (not now)

Brand side (search, shortlists, posts, pricing), reel generator, mood board maker,
link-in-bio page, QR cards, line-up generator, Pinterest import, browser extension,
AI tagging and visual search (CLIP + pgvector), 3D garment viewer and AR,
print-on-mockup, swatch digitizer, virtual exhibition, Someday, Calendar, Opportunities,
Material library, Collaborators. Full list and order in `docs/project-brief.html`.
