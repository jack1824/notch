# Screens

Every screen below has an approved mockup in `docs/mockups/`. Match layout, sizes and
colors from the mockup; this file adds behavior, data and states the mockups do not show.

Sample content in the mockups (Aditi Rao, "Monsoon, reworked in khadi", etc.) is the
mock data to seed `src/lib/mock/`. Placeholders in square brackets like `[date]` must stay
placeholders or come from real data; never invent facts.

---

## 1. Homepage (landing page)

- **Route:** `/` · **Spec:** `docs/LANDING.md` · **Reference:** `docs/mockups/landing.html`, a
  complete working page (open it in a browser to see every animation). It replaced
  `Main.dc.html`, which stays as history. Layout, copy, SVG paths, coordinates, colors and
  motion come from landing.html exactly; LANDING.md lists the components, the motion spec and
  the "Done when" checks.
- **Sections in order:** sticky nav with the measuring-tape scroll progress; hero (headline,
  lede, buttons, "Free for students" line, and pattern pieces that sew themselves into the
  Monsoon dress as you scroll); How it works (01–04, Collect to Get found); Built per branch
  (Textile Design and Fashion Design tools as hang tags on a thread); the Repeat Maker demo;
  the Weave Draft Studio drawdown woven by scroll; the Assistant band; Print Studio (the fabric
  bolt unrolls, checks pass); the closing call to action; the footer with the theme toggle and
  the big wordmark.
- **Links:** section anchors scroll smoothly (Lenis); "Start your portfolio" in the nav and hero
  goes to the closing call to action, whose button goes to `/login` (the sign-up entry from M4).
- **Motion:** as LANDING.md's motion spec, which is approved for this page and wins over the
  general motion rules here (several scroll moments, the elastic swing of the hang tags).
  Reduced motion: no Lenis, pinning or scrubbing; final states shown.
- **Theme:** follows the device setting on this page, with the footer toggle (saved on the
  device). Everywhere else dark mode stays the student's `portfolio_theme`.
- **Mobile:** as landing.html: the hero stacks, the hang tags become a horizontal scroll-snap
  row along the thread, the repeat switcher fits one line.

## 2. Public portfolio

- **Route:** `/[username]` (lists projects) and `/[username]/[project]` · **Mockups:** `Portfolio.dc.html`, `MobilePortfolio.dc.html`
- **Surface:** quietest. `portfolio` background, no sidebar, no Notch header. Only "Made with Notch" in the footer.
- **Header:** name (Display L serif), one-paragraph bio, nav: Work, About, Download PDF (outline pill), Get in touch (ink pill).
- **Project page:**
  - Hero image of the final garment (720 tall desktop), then project title (serif 60) and one-line description; right side "Process verified by faculty" only if `verified_at` is set.
  - Chapter nav: 7 stages, numbered 01–07 (Brief, Research, Mood board, Sketches, Fabric, Tech pack, Final looks). Sticky under the header on scroll. From B0 the chapters are the project's own stages (its discipline's template, renamed or custom stages included), numbered 01 to N by position, skipped stages hidden; labels come from `project_stages.label`. Active chapter has a 3px indigo top bar. Only stages with content are shown.
  - Each chapter: left column (360) with serif heading + text; right, editorial image grid.
  - Mood board chapter shows the named palette as square chips with mono names.
  - Tech pack chapter shows a flat + an excerpt table (mono values), with "View in 3D" and "View in your room (AR)" buttons hidden until the 3D viewer exists.
  - "More work" row of other projects.
  - **Template (round 3, M7):** the project page wears the portfolio generator template saved with the project. Editorial is the approved page above, in the student's light or dark theme. Any other template re-themes the page through scoped CSS variables (`src/components/portfolio/template-look.ts`): its page and text colors (greys, lines and indigo derived to keep 4.5:1), its heading face, weight and size scale (Bodoni Moda and Space Grotesk load without preload, only on those pages), the pictures on the left of the text from 1024px (Zine, Craft) or a line-up of tall 2:3 tiles under the text (Runway), and the browser bar color. Monochrome is a dark page. The portfolio home always stays Editorial. The generator says "Your published page uses this template." under the picker of a published project.
  - **Download PDF** on a project page makes the project's real PDF in its template in the visitor's browser (react-pdf, from `/[username]/[project]/pdf`: published only, no picture credits); "Save PDF" on phones. The portfolio home keeps the print dialog.
  - **Craft studies:** a study the student added to the page (`craft_docs.added_to_portfolio`) that passes its checks is a chapter after the research chapter, numbered under it (02.1): title, region and visit date, consenting artisans by their credit only, the steps with their photos, tools, motifs and design interventions.
  - **Preview:** `/[username]/[project]/preview` shows the owner exactly this page, published or not, with the Studio's own files and a slim night banner ("Preview of your portfolio page. It is not published yet." or "Preview of your published page.", "Back to the Workbench", "View the live page"). Anyone else gets a 404; never indexed.
- **Mobile:** exactly as `MobilePortfolio.dc.html`: name, hero, chapter chips in a horizontal scroll, sticky bottom bar with "Save PDF" and "Get in touch".
- **Data:** published projects only. Works signed out. Records a `view` event (see DATA_MODEL).
- **Empty state:** a student with no published projects sees "Publish a project from your Workbench to fill this page" with "Open Workbench"; visitors see the header and "No work published yet." There is no Download PDF until something is published, and the portfolio home records no visits until then.
- **Dark mode:** a per-student setting `portfolio_theme` = `light | dark`.

## 3. Studio shell (shared by all Studio screens)

- **Route:** `app/studio/layout.tsx` · **Mockup:** `StudioNav.dc.html` (v2, from B0; M3 was built on `StudioNav-v1.dc.html`)
- **Sidebar (248px, `paper-2`):** logo; Studio items: Today, Swatchbook, Workbench, Someday, Front Row, Calendar, Opportunities, Material library, Collaborators; "Tools" group: Portfolio generator, 3D motion ads, Reel generator, Tech pack builder; footer with avatar, name, "View portfolio". From B0 the sidebar follows the v2 mockup (`StudioNav.dc.html`, which replaced the first one): the discipline and year under the logo ("Textile Design, final year"); Studio items Today, Swatchbook, Workbench, Someday, Front Row, Calendar, Opportunities; a branch group ("Textile tools": Repeat Maker, Colorway Studio, Weave Draft Studio; or "Fashion design tools": Range Planner, Fit Log); and "Shared tools", the same for every branch (round 3, the user's call of 2026-10-03, which overrides StudioNav.dc.html's lists): Portfolio generator, 3D motion ads, Tech pack builder, Fabric and trims (per project, opening the active project from the project switcher), Sample Log, Craft studies, Print Studio. A branch without tools of its own yet shows the shared ones as one "Tools" group. The phone "More" sheet and the command menu list the same groups. Items are 38px with 4px gaps. Tools not built yet open their coming-soon page. Material library, Collaborators and the reel generator leave the sidebar and stay reachable from the command bar.
- **Active item:** ink fill, paper text, 600, inset 3px left bar in `--accent`.
- **Not-yet-built items** (Opportunities, Material library, Collaborators, Reel generator) open a simple "coming soon" panel explaining what it will do, with a pointer to what works in its place. Someday and Calendar are built (round 3, §5a and §7a).
- **Command bar:** `Ctrl K` / `Cmd K` opens a `cmdk` dialog. v1 commands: go to any Studio page, "New project", "Search Swatchbook", open any project by name.
- **Capture button:** floating bottom-right on every Studio page. Opens a sheet: take photo, upload image, paste link, add note. Saves to the Swatchbook. Not on the tool pages (`/studio/tools/*`, decided at M3): their right panels end with the tool's own action ("Render video"), which it would cover, and the command bar offers "Capture a reference" there.
- **Mobile:** sidebar becomes a bottom tab bar (Today, Swatchbook, Workbench, Front Row, More). Capture button sits above the tab bar. A 56px top bar holds the logo, a search button for the command bar and the avatar.
- **Links between screens** (M3): `/studio/swatchbook?color=8E3328` (filter by the color cluster that holds it), `?q=` (search, from the command bar), `?item=` (select a card); `/studio/workbench?new=1` (open New project); `?project=` on the generator and motion ad tools. `?empty=1` on Today, the Swatchbook and Front Row shows the empty state until real accounts exist.
- **Auth:** all `/studio` routes require login; redirect to `/login`.

## 4. Studio, Today

- **Route:** `/studio` · **Mockup:** `Studio.dc.html`
- Title "Good evening, {firstName}" (time-aware: morning, afternoon, evening) + command bar.
- **On the workbench** panel: up to 3 active projects. Row = color tile, name, stage text ("Stage 6 of 7, tech pack"), Tape progress ((completed stages + share of the current stage's checklist done) / 7, see `src/lib/progress.ts`), mono meta (reference count, look count from `projects.look_count`, the student's planned number of looks, due date). Clicking a row makes it the active project: the Studio `--accent` switches to that project's color and the palette strip below shows its palette. Double-click or "Open" goes to the Workbench.
- **Palette strip:** color dots of the active project; clicking one opens the Swatchbook filtered by that color.
- **Front Row** dark panel: one insight sentence (serif) with one action button, plus up to two "this week" lines. Insight rules are in DATA_MODEL (insights).
- **Just saved to your Swatchbook:** last 6 items with source caption ("From camera", "From Instagram").
- **Someday** mini-list: the two newest Someday saves, with "Open Someday". **Opportunities**: no data source yet, so it says "Nothing here yet" and points to Front Row (round 3).
- **Coming up:** personal deadlines from projects' due dates plus manual entries; mono dates in indigo; placeholder industry dates show `[date]`. A due date on the same day as an entry is left out (the entry names it: Monsoon is due on its jury day).
- **Empty state (new user):** replace the panels with a 3-step start: "Save your first reference", "Create a project", "Publish it". Each is a button.

## 5. Swatchbook

- **Route:** `/studio/swatchbook` · **Mockup:** `Swatchbook.dc.html`
- **Toolbar:** title, segmented control Grid / Cutting table, "Import Pinterest boards" and "Get the browser extension" (both show "coming soon" for now).
- **Filter row:** color dots (built from the palettes of all saved items, clustered to about 7 colors), tag chips, count text ("214 saved | 38 match").
- **Grid view:** masonry of SwatchCards.
- **Cutting table view:** dotted canvas; cards are freely positioned (store `x`, `y`, `rotation` per item), draggable with dnd-kit, slight random rotation on first placement; sticky notes; zoom controls. Positions persist.
- **Selecting a card** opens the right panel (340px): large image, title, source (a link to the original page when the item came from one; private, never shown publicly), the student's note, tags, extracted palette (4 chips with names), "Add to project" select, "Looks similar" row (items sharing the most palette color names).
- **Item details:** a pencil beside the title opens Title, "Describe the picture" (the alt text public pages use) and Note, with "Save details" and "Cancel"; Escape cancels the edit, also inside the detail sheet below xl.
- **Drag a card onto a Workbench project** in the sidebar to add it to that project (drop target highlights).
- **Upload:** drag files onto the page, or the capture button. On upload: store image, extract palette client-side with `node-vibrant`, name colors (see `src/lib/palette.ts`), create the item. Pictures saved on the server (shares, links) get their palette from a quiet fill-in pass when the Swatchbook opens.
- **Links:** the capture sheet's "Paste a link" saves the page's picture when the server can get it (Pinterest pins, public Instagram posts, most pages), with the source kept privately; otherwise the link is saved with "Add the picture".
- **Privacy:** every item is private. No sharing UI.
- **Empty state:** dotted canvas with "Save your first reference. Drop images here, or share from Instagram on your phone."
- **Round 3 (built):** "Someday" in "Add to project" (and the capture sheet's "Save to") tags a save for later. "Delete from Swatchbook" at the foot of the details asks first, listing only what applies: the projects and stages it leaves, a cover that moves, the repeats and colorways deleted with it; focus goes to "Keep it", Escape keeps it. "Background" in the details of a stored photo removes its background in this browser (a worker, src/lib/cutout; a first-time download note, a progress tape, Stop, a failure that says why with "Try again" only when it can help), then "Without background / Original" and "Restore background"; the portfolio's surfaces show the cut-out.

### 5a. Someday (round 3, built)

- **Route:** `/studio/someday`. No mockup: the Swatchbook's grid.
- The saves tagged Someday, newest first, as a masonry. Each card opens the save in the Swatchbook (where it can join a project) and can be taken out of Someday (it goes at once and comes back if the save fails). Empty: how a save gets here, and a link to the Swatchbook. `?empty=1` shows it.

## 6. Workbench

- **Routes:** `/studio/workbench` (project list + "New project") and `/studio/workbench/[projectId]` · **Mockup:** `Workbench.dc.html`
- **Header:** breadcrumb "Workbench", project title (serif 48, editable inline), "Preview portfolio page" (outline), "Publish to portfolio" (fill in project color).
- **Stage track:** a 30px bordered Tape across the full width showing progress, with a 7-column grid of stage buttons under it (mono number + label). Completed stages ink text, upcoming chalk, selected stage ink fill. From B0 the grid has one column per stage of the project (any number; 9 for Fashion Design, 8 for Textile Design), skipped stages drawn in chalk with a "Skipped" label, and progress is (completed stages + the current stage's checklist share) / non-skipped stages.
- **Stage tools and assistant** (N1, N3): each stage panel lists the tools its template names (BRANCH_AI_PLAN.md §3) as links, and an "Assistant" button opens the Assistant drawer (§13) with that stage's capabilities. The project page gets an "AI log" tab (§14).
- **Stage panel:** serif stage title, status (Done, In progress, Not started), a hint sentence, the stage's content area (images, text blocks, and for Tech pack a flat preview with "Open in tech pack builder"), and a "Still needed" checklist per stage.
- **References strip:** dashed drop zone showing items linked to the project; accepts drops from the Swatchbook.
- **Right column:** "Made from this project" (generated assets with status: Ready, Rendering, After publish), Materials (mock for now), Collaborators (mock for now).
- **Stage content types:** Brief (rich text), Research (images + notes), Mood board (images + palette), Sketches (images), Fabric (images + notes), Tech pack (link to tech pack), Final looks (images, first one becomes the hero).
- **Mark stage done:** a button in the stage panel; completion drives the Tape.
- **Publish:** validates that Brief and Final looks have content; creates or updates the public project page; shows a toast "Published" with "View page". Unpublish is available from the same menu.
- **New project:** a name and a color; creating it copies the student's discipline template into its stages (all empty, the Brief current) and opens it on the Workbench. Saved to the local store from L0 (docs/DATA_MODEL.md, "The local store").
- **Editing (round 3, M6 and N1; built):** under the title, the project's one line and a mono "Due Oct 14  |  6 looks planned" button that opens Project details. The "..." beside the publish actions ("Project options"): Project details (name, one line, color from the project's palette then the eight project colors or any hex, due date, looks planned), Edit stages, Unpublish while published, Mark as finished / Move back to in progress (a "Finished" tag beside the breadcrumb), Delete project (a confirm listing what goes with it, from the footprint, with "Mark as finished instead" and "Keep project"). "Preview portfolio page" always opens the owner-only preview. Each stage's "..." (beside its status and the Assistant): rename in place, move earlier or later, skip or bring back (never the brief or the final stage), add a stage after it, delete a stage the student added (its pictures move to the references), Edit all stages. "Edit stages" (a sheet, also at ?edit=stages) renames, moves, skips, removes and adds stages; each change saves as it is made. Every stage has its text and chapter title ("Write about this stage"; the Brief keeps its paper sheet), with text the Assistant added marked "Added from the Assistant" while unchanged; the "Still needed" list takes new items and loses one with its X. Pictures: "Add from Swatchbook" (a picker sheet: search, "Not in this project", add to the stage or to the references), "Upload images", and a "..." on each tile (Use as cover on the final stage, move, open in Swatchbook, remove). The mood stage shows the palette block (use the pictures' colors as the project palette, update it, remove colors). The references strip's tiles open a small menu (open, add to the stage on screen, remove). From xl with a fine pointer, "Add from Swatchbook" docks "Your Swatchbook" as a tray in the right column (in place of the side panels; the Assistant drawer and the tray close each other): the same search, filter and select-and-add, and its tiles drag onto the stage panel ("Drop to add to {stage}", "Already in {stage}", "Pictures only"), onto the references strip ("Drop from Swatchbook to add" beside "Open Swatchbook"; "Drop to add to references" while over it) or onto a project in the sidebar. Below xl or on touch it is the picker sheet. Right column: Materials from Fabric and trims, "Made from this project" from generated assets; Collaborators is left out until there is a collaborators record.

## 7. Front Row

- **Route:** `/studio/front-row` · **Mockup:** `FrontRow.dc.html`
- Period segmented control: 7 days, 30 days, Season.
- **Insights row first** (3 cards, the first in DarkPanel), each a plain sentence plus one action.
- **Portfolio views** line chart (all views in indigo, recruiter and brand views in tape yellow) with event markers ("Graduate show"). Build with plain SVG; no chart library needed.
- **Who looked:** role, organisation type, city, what they did; Badge "Recruiter" or "Brand". Only for viewers who are logged-in brand users; everyone else counts anonymously. (Round 3: real events, one row per kind of viewer; brand rows arrive with brand accounts.)
- **Projects:** horizontal bars per project, bar in project color.
- **Where visitors came from:** stacked bar + legend: Instagram bio link, QR cards, LinkedIn, Notch search, Other sites, Direct. Use the `ref` query param and referrer.
- **Share links and QR card (round 3):** copy the portfolio link tagged for Instagram, LinkedIn or a QR card; the QR card draws the `?ref=qr` link and saves it as PNG or SVG for printing.
- **Reels and 3D ads:** what the student made with the tools, newest first, each opening its project; saves and plays are not counted (Instagram does not share them).
- **Recorded (round 3):** visits, project views with time per chapter, PDF downloads and contact clicks, from the public pages (VisitBeacon, /api/events); the owner's own visits are left out (the owner mark).
- **Empty state:** "Your first views will show up here after you publish and share your link", with a copy-link button.

### 7a. Calendar (round 3, built)

- **Route:** `/studio/calendar`. No mockup: Today's Coming up panel and Front Row's layout.
- Every date the student keeps, from today on, by month: their calendar entries ("Add a date", "Edit date") and projects' due dates (opening the project on the Workbench, where the date is set); industry dates still waiting for a day; past dates folded away. Today's Coming up shows the next five and links here.

## 8. Portfolio generator

- **Route:** `/studio/tools/portfolio-generator` · **Mockup:** `Generator.dc.html`
- Header: title, "Export PDF" (outline), "Publish web portfolio" (primary).
- **Left (220):** the project's files, background-removal status, extracted palette, "Add photos or sketches".
- **Center:** dotted canvas with a live preview page of the chosen template.
- **Right (300):** template picker, 8 templates in a 2-column grid: Editorial, Atelier, Monochrome, Zine, Runway, Archive, Swiss, Craft. Selected has a 2px indigo border. One-line description under the grid. Template definitions (background, text color, headline font, layout direction) are in the mockup's script block; move them to `src/lib/templates.ts`.
- **Export PDF:** `@react-pdf/renderer`, one page per chapter, A4 landscape.
- **Background removal:** `@imgly/background-removal` runs in a Web Worker on selected images; show progress per image. Built in round 3 (docs/plans/round3/m7.md, B3): the stored photos in the files pane are toggles (indigo ring and check when selected, a scissors disc on a cut-out); "Remove backgrounds", "Restore backgrounds", "Clear selection", and "Stop" while it runs; queued tiles fade, the working one has a tape bar; the status line counts the selection, the run ("Removing backgrounds, 1 of 3 done.") and the result ("Backgrounds removed on 2 of 3 photos."). The same removal is in the Swatchbook details (§5).
- The chosen template is saved per project and used by the public project page.
- **No project in progress:** the generator opens the student's projects in progress; with none, the tool's page says so and offers "Create a project".

## 9. 3D motion ad

- **Route:** `/studio/tools/motion-ad` · **Mockup:** `MotionAd.dc.html`
- Mode segmented control: "From one photo" (build now) and "Reel from lookbook" (coming soon).
- **Left (240):** source photo picker and the computed depth map preview, with the sentence "Lighter means closer…".
- **Center:** dark stage, 9:16 preview (300 x 533) playing the parallax loop; mono caption "Preview | 9:16 | 10 s".
- **Right (320):** camera move (Orbit, Push in, Float, Drift), depth strength slider, text on the ad, length (6, 10, 15 s), format (Reel, Story, Square), "Add a small Notch credit" checkbox (on by default), "Render video".
- **How it works:** run Depth Anything (small model) in a Web Worker via `@huggingface/transformers`, get a depth map, render the photo on a subdivided plane in three.js with vertex displacement from the depth map, animate the camera along the chosen path, record the canvas with `MediaRecorder` to WebM (MP4 where supported). Save the file to storage as a generated asset on the project.
- **States:** model downloading (first time, show size and progress), computing depth, preview ready, rendering (progress), done (download + "Saved to project").
- **Mobile:** controls move into a bottom sheet; preview stays on top.
- **No project in progress:** as the portfolio generator: the page says so and offers "Create a project".

## 10. Tech pack builder

- **Route:** `/studio/tools/tech-pack/[projectId]` · **Mockup:** `TechPack.dc.html` · every branch ("Shared tools" in the sidebar; opens the active project)
- Header: project name, look name (serif), "Share with a factory" (coming soon), "Export tech pack PDF".
- Tabs: Flats and measurements (build now), Bill of materials (build now), Construction, Print placement, Colorways (coming soon).
- **Flats:** dotted canvas with front and back flats (uploaded images or SVG), measurement letters placed on the flat; "Add a callout" places a SpecLabel with a leader line.
- **Measurements table:** editable grid: point of measure (letter + name), sizes XS–L (configurable), tolerance. Mono numbers. Sample size column highlighted in `indigo-soft`. Optional grading rule "+N per size on girth" to auto-fill.
- **Bill of materials:** item, details, quantity per garment.
- Autosave. Export as PDF.

## 11. Save to Notch (share target)

- **Route:** `/share-target` (the page) and POST `/share-target/receive` (the share sheet's target) · **Mockup:** `MobileCapture.dc.html`
- Registered as a Web Share Target in the app manifest (`/app.webmanifest`, linked from the Studio and this page only; POST, multipart, accepts images, text and URLs). Appears in Android's share sheet as "Notch" once the app is installed from Chrome. No service worker.
- The receive route saves first (each image, a link with its picture fetched on the server, or plain text as a note) and then opens the page with the saved items, so closing the page never loses a share. A link without a picture is kept with "Add the picture"; a picture refused (type or size) says why and keeps the link.
- The page is the mockup's bottom sheet over a night page: the saved items, "Tagged for you" (the palette read in the browser), "Save to" (Swatchbook only, each active project, Someday), an optional note, and "Done" (files it, adds the note, closes the page when the browser allows, else opens the Swatchbook on it). States: nothing shared, saving errors by code, saved.
- Login arrives in M4: until then the share is saved for the development persona. From M4, a logged-out share keeps the file, sends the student to `/login`, then resumes.

## 12. Login

- **Route:** `/login` (no mockup; follow the design system)
- Supabase auth: email magic link and Google. Serif headline "Welcome to your Studio", one field, one primary button.
- After first login: ask for name, username (becomes `/[username]`), discipline, year, city. Then land on the Today empty state.
- **Discipline step** (B0) · **Mockup:** `Onboarding.dc.html` (v2, 390 wide): step 2 of 4, "What do you study?", Fashion Design and Textile Design as two large choices with a line each and a preview of "Your tools", the other branches listed as "Coming soon" (not selectable yet), and "Continue". It sets the stage template for new projects and the sidebar tools. Changeable later in settings.
- **Onboarding until M4** (round 3, N1): every "Start your portfolio" on the landing page opens `/onboarding` in one click. Someone new (no student signed in on this server) gets two steps, "What is your name?" then the discipline step ("Step 1 of 2", "Step 2 of 2"); Continue creates an empty student with that name and branch, signs them in (the persona cookie) and opens their empty Studio. A signed-in student gets the discipline step alone (their branch chosen, "Signed in as {name}. Start as someone new"), and Continue saves the branch to their profile (the same edit as Settings). `/onboarding?new=1` starts as someone new.
- **Settings** (round 3, N1; no mockup) · **Route:** `/studio/settings`, from the sidebar footer's gear icon, the phone "More" sheet and the command menu ("Settings"; "Edit stages" opens the active project's stage editor). One column of panels, at most 880px: "Your profile" (name, bio, year, city, open to internships from, email, Instagram, LinkedIn; one "Save profile", only changed fields are sent), "Your branch" (onboarding's radio cards, the stages and tools the chosen branch gives, "Save branch"), "Your portfolio page" (Light / Dark, saves on change) and "Project stages" (each project's stage summary with "Edit stages", which opens `?edit=stages` on the Workbench). Every save shows on the public portfolio.

---

# Branch toolkits, AI assistant and Print Studio (N1–N6)

Specified in `docs/BRANCH_AI_PLAN.md` (§3–7), data in `docs/DATA_MODEL.md`. Most of these
screens have v2 mockups (`docs/mockups/README-v2.md`); where a mockup and the plan differ in
layout or wording, the mockup wins; in behavior or data, the plan wins and the difference is
flagged. Screens without a mockup (Motif Tracer, Research Boards, Croqui Library, Fabric and
Trims Tracker) are built from `docs/DESIGN_SYSTEM.md` and the existing components
(Panel, DarkPanel, SegmentedControl, OptionGroup, Field, Sheet, Toast, Tape, SpecLabel,
SwatchCard, the dotted canvas, GarmentFlat), and lay tool pages out like the portfolio
generator and motion ad: a header bar with the title and the main actions, a left pane
for sources, a center work area on the dotted canvas, a right pane for settings; one
column on phones with settings in a Sheet. Measurements, sizes, DPI, counts and hex codes
are mono; everything else follows the type roles. Every export shows its preflight
results (§26) before the file is made. AI results are labeled "Assistant" with the notch
mark, always editable, and logged (§14).

### Rules for building from the v2 mockups (from the audit of 2026-09-30)

- **The plan decides behavior and data.** Stage labels are the template's, one string per
  stage everywhere (Workbench, chapter nav, AI log): "Repeats, colorways and weaves",
  "Application" (with "garment or product" as its hint). Tools get the controls the plan
  lists even where a mockup draws fewer: the Repeat Maker's custom drop and step, rotation,
  spacing, tile width and height, DPI and fabric width; all eight weaves, warp and weft
  sequences, shaft and treadle steppers and "Save draft" in the Weave Draft Studio; N colors
  (2 to 16), working locks and single-file export in Colorway Studio; all seven print presets
  and seven fabric checks. The Brief decoder returns requirements too, dates its milestones
  back from the jury date, and every result can be dismissed. Colorway suggestions are the
  "chore" capability, logged as "Palette suggestions".
- **Checks follow the plan's rules:** bleed is a warning, not an error; a partial tile over
  2% of the fabric width warns; resolution is the source's effective DPI at print size; the
  colorway sheet (A3 paper) runs the paper checks; every check has an "ok" level. Counts are
  computed, never typed ("N things to fix", range summaries, float lengths, suggested tile
  sizes).
- **The design rules win over the mockups:** no "NIFT" in copy ("Near the NIFT Chennai
  campus" becomes a plain area); tape yellow only for progress and measurement (the craft
  note border, the mock-jury hint border and the fit-log pins use ink or indigo); type sizes
  from the scale; mono only for data; UI colors from tokens (no white surfaces, no
  `#9FA29A`); selected is the ink ring, the indigo ring is focus; Chip 30px, fields 44px,
  Tape at its two sizes; 44px touch targets; "color" and "°C"; active voice; capability
  names in sentence case from one registry. AI output follows "AI output: the Assistant
  label" in DESIGN_SYSTEM.md, including where a mockup leaves the label out (Mock Jury
  feedback, drawer results).
- **One tool registry** (plan id, label, route, disciplines, stages) drives the sidebar, the
  stage panels and the command bar. Tools not in the sidebar (Motif Tracer, Croqui Library,
  line-up, Fabric and Trims Tracker) are reached from their stage and the command bar.
- **What the mockups do not draw** follows the M3 patterns: phones (the set is 1440 wide
  except Onboarding) put settings and detail panes in a Sheet and grids to two columns; the
  Assistant drawer is a bottom sheet on phones; every screen gets an empty state in the
  Swatchbook's pattern (the dotted canvas, one sentence, one action).

## 13. Assistant drawer

- **Where:** a button in each Workbench stage panel · **Mockup:** `Assistant.dc.html` (v2: the Workbench with Textile stages, the drawer open on the Brief) · **Milestones:** shell N1, AI N3
- A right-side drawer on desktop, a Sheet on phones. "Assistant" with the notch mark, and the remaining monthly allowance ("62 of 100 left this month"). Capability tabs for the stage ("Decode brief", "Writing help").
- Lists the stage's capabilities (BRANCH_AI_PLAN.md §3 and §7.2) as buttons, each with a one-line description in plain words, e.g. Brief: "Decode the brief: list what the jury expects and plan back from the jury date."
- Results render as structured cards (the Brief Decoder: deliverables, constraints, "Ask your faculty" questions with "Copy questions", and "Plan back from the jury" milestones with "Add milestones and checklists"). "Nothing is added until you confirm." Other capabilities offer "Add to stage notes" and "Dismiss", and every result says "Logged in this project's AI log".
- States: working (a plain "Working on it" line; the Tape is only for real progress), result, error ("That did not work. Try again." with a retry), allowance used up (says when it resets).
- Sources: `research_partner` answers list their sources as links; with no reliable source the card says so.

## 14. AI log

- **Where:** the "AI log" tab beside "Stages" on the Workbench project page, and a "How AI was used" section at the end of the public project page · **Mockup:** `Assistant.dc.html` (v2) · **Milestone:** N3
- The tab: "How AI was used", the "Show on my portfolio" switch (`projects.show_ai_log`, on by default) and "Every time the Assistant helps on this project, it's recorded here. Faculty and recruiters can see exactly what was yours." Then every `ai_actions` row, newest first: date (mono), capability, the one-line summary, the stage.
- Public page: a quiet list of summaries grouped by stage, only when the switch is on. No outputs, no token counts.

## 15. Repeat Maker

- **Route:** `/studio/tools/repeat-maker` · **Mockup:** `RepeatMaker.dc.html` (v2; layout math in its script) · **Milestone:** N2 · Textile Design
- Left: the motif (upload, Swatchbook, or Motif Tracer output). Center: a live tiled preview (at least 3 x 3) on the dotted canvas, with a toggle to show tile boundaries; mismatched edges are outlined in the preview. Right: layout (OptionGroup: Straight, Half-drop, Brick, Mirror, Custom with drop and step % fields), scale, rotation, spacing, background color, tile width and height in cm, DPI (default 300).
- The edge check and the other fabric checks (§26) run continuously and show as a short list under the settings.
- Export: PNG and TIFF at the chosen DPI, SVG for vector motifs, and a "tile only" file for printers. Saves a `repeats` row and an item on the project.

## 16. Colorway Studio

- **Route:** `/studio/tools/colorways` · **Mockup:** `Colorways.dc.html` (v2) · **Milestone:** N2 · Textile Design
- Input: a print from the Repeat Maker or an upload. Quantize to N colors (default 6, 2 to 16) and list them with names and hex.
- Map each source color to a target from the Swatchbook, the project palette or a manual pick. Generate 6 to 8 colorways side by side; lock the ones you like and regenerate the rest.
- Optional Assistant chore: "Suggest palettes from my project references" (palettes only).
- Export a colorway sheet (A3, color names and hex) and single files. Saves to `colorways`.

## 17. Sample Log

- **Route:** `/studio/samples` · **Mockup:** `SampleLog.dc.html` (v2) · **Milestone:** N2 · every branch ("Shared tools" in the sidebar since round 3)
- A grid of sample cards (photo, technique, fibre, mono GSM and yarn count), filters by technique, fibre, color and project, like the Swatchbook's filter row.
- A sample opens a form: photos, technique, fibre, yarn count, GSM, dye, a recipe table (structured rows), mordant, wash test result and notes, tags, linked project and stage. Saves to `samples`; it builds into a four-year library.

## 18. Weave Draft Studio

- **Route:** `/studio/tools/weave-studio` · **Mockup:** `WeaveStudio.dc.html` (v2; drawdown and float logic in its script) · **Milestone:** N5 · Textile Design
- A grid editor for threading, tie-up and treadling around a live drawdown (v1: up to 8 shafts, 10 treadles, 400 x 400). Warp and weft color sequences; EPI and PPI.
- A library: plain, 2/1 and 2/2 twill, 3/1 twill, 5-end and 8-end satin, basket, basic dobby. A float-length warning (default over 7 threads).
- Export PNG (drawdown and full draft) and WIF. Saves to `weave_drafts`.

## 19. Craft Cluster Documenter

- **Routes:** `/studio/crafts` (list) and `/studio/crafts/[id]` · **Mockup:** `CraftDoc.dc.html` (v2; "Craft studies" in the sidebar) · **Milestone:** N5 · every branch ("Shared tools" since round 3)
- Placeholders stay placeholders: "[Artisan name]", "[as told by the artisan]", "[date]". The Assistant can help structure notes but never fills in motif meanings or process details.
- A structured form: craft, region, cluster, date of visit; artisans (name, role, consent recorded yes or no, how they want to be credited); tools and materials; ordered process steps with photos and notes; motifs (image, name, meaning as told by the artisans); proposed design interventions.
- Artisans without recorded consent never appear on public pages; the form says so next to the consent field.
- "Add to Research" places it in the project's Research stage; published, it becomes a portfolio chapter.

## 20. Motif Tracer

- **Route:** `/studio/tools/motif-tracer` · **Milestone:** N5 · Textile Design
- Steps as a SegmentedControl: Crop, Straighten, Threshold, Clean, Vectorize. The photo on the dotted canvas, step controls on the right.
- Output an SVG to the Swatchbook and the Repeat Maker. Redrawing and refinement stay with the student. Vectorizing needs a library: ask before adding it.

## 21. Research Boards

- **Route:** `/studio/workbench/[projectId]/boards` · **Milestone:** N4 · Fashion Design
- Themed boards per project built from Swatchbook items: the Swatchbook's cutting table component, one board per theme, with a theme name and notes.

## 22. Croqui Library and Illustration Boards

- **Route:** `/studio/tools/croquis` · **Milestone:** N4 · Fashion Design
- Figure templates as SVG (front, three-quarter, back, walking; several body types), printable at A4 and A3 and usable as an underlay. Figures must be original or properly licensed.
- Illustration boards: layout presets that place uploaded illustrations with a title and notes.

## 23. Range Planner and line-up

- **Route:** `/studio/workbench/[projectId]/range` · **Mockup:** `RangePlanner.dc.html` (v2, with the Range Critic panel) · **Milestone:** N4 · Fashion Design
- A grid: rows are looks, columns are garment slots (top, bottom, dress, outerwear, accessory). Each cell: sketch thumbnail, category, length (crop, hip, knee, midi, ankle, floor), color from the project palette, fabric from the materials tracker. Drag sketches from the Ideation stage into cells.
- A summary strip counts by category, length and color and flags repetition and gaps in plain sentences ("All looks are midi", "No outerwear", "Madder red is 70% of the range").
- "Make a line-up": removes backgrounds, normalizes figure height, aligns on a baseline and labels the looks; export A3 landscape and PNG. Saves to `range_plans`.

## 24. Fabric and Trims Tracker

- **Route:** `/studio/workbench/[projectId]/materials` · **Milestone:** N4 · every branch ("Fabric and trims" in "Shared tools" since round 3; opens the active project)
- A table: kind, name, swatch, supplier, city, price per unit, unit, quantity per look, total quantity, total cost (mono numbers), with totals per look and for the collection. Feeds the tech pack's bill of materials. Saves to `materials`.

## 25. Fit Log

- **Route:** `/studio/workbench/[projectId]/fit` · **Mockup:** `FitLog.dc.html` (v2, with the fitting comparison) · **Milestone:** N4 · Fashion Design
- Per look, fittings in order (fit 1, 2, 3), each with a date, front, side and back photos, issues, changes made and next steps. Compare two fittings side by side. Can be shown on the portfolio as a "Development" chapter. Saves to `fittings`.

## 26. Print Studio

- **Route:** `/studio/tools/print-studio` (moved from `/studio/print` with the toolkit build, 2026-10-03) · **Mockup:** `PrintStudio.dc.html` (v2; check sets and the prefilled message in its script) · **Milestone:** N6 (fabric preflight in N2)
- Pick a file and a preset (fabric sample, A3 jury board, A2 display board, A4 portfolio, tech pack, spec sheet, colorway sheet). The preflight list (BRANCH_AI_PLAN.md §6.1) shows each check as an error, warning or note in plain words, with a one-click fix where there is one. Errors block the export; warnings do not.
- "Send to a printer": pick a partner (Chennai first), then a share link and a prefilled WhatsApp or email message with the specs (size, fabric, quantity). No ordering or payment in the app. Each send is recorded in `print_exports`.

## 27. Mock Jury

- **Route:** `/studio/workbench/[projectId]/mock-jury` · **Mockup:** `MockJury.dc.html` (v2) · **Milestone:** N3
- Practice mode for the `mock_jury` capability: 8 to 12 questions from the student's own project, easiest first, listed on the left. One question at a time with its level, an optional hint of what a good answer covers, "Your answer", "Get feedback" and "Next question". Feedback is short: what was strong, what was missing. Logged in the AI log.
