# Notch: project context for ideation

This is a self-contained briefing about Notch, written so it can be pasted into a fresh
conversation. It describes the product as it exists in code today (October 2026, after the
third round of building), the rules the founder has set, what is still open, and the questions
worth thinking through next. Nothing here needs access to the code to make sense.

The founder is a designer and entrepreneur, not an engineer. The product has been built with
Claude as the engineering partner. Testing so far has been the founder and Claude only; no real
students have used it yet. Public repository: https://github.com/jack1824/notch

"Notch" is a working name, after the small marks cut into the edge of a sewing pattern so
pieces line up. Trademark and domain checks are still to do.

---

## 1. What Notch is

### The one-line version

Notch is a free studio and portfolio platform for design students in India. Students collect
inspiration, build their projects stage by stage, publish portfolios that read like magazine
spreads, and learn who is looking at their work. Later, brands pay to find and hire them.

### Who it is for

- Design students in India, starting with two branches: **Fashion Design** and **Textile
  Design**. The product is structured so other branches (Fashion Communication, Accessory
  Design, Apparel Production, Knitwear, Leather, Fashion Interiors) can be added later without
  rebuilding anything, but they have no templates or tools yet. On the onboarding screen they
  appear as "Coming soon".
- Accounts are for people aged 18 and over. This is a hard rule because the AI providers'
  terms require it.
- The original brief targets students at the big national design institutes and also, more
  importantly, students at private design colleges and smaller institutes, who get weaker
  placement support. The first real testing ground is planned in Chennai, because one major
  campus there teaches both Fashion Design and Textile Design.
- Notch never uses the name of any specific institute in its branding or copy. It says
  "design students".

### The problem

A portfolio site alone is a feature, not a business: Instagram, Behance and others already
let students post work for free. What students actually need is jobs, internships, freelance
income and recognition. What recruiters need is to find the right person fast, and they care
about process, not just finished pictures. With AI imagery everywhere, a documented, original
design process is becoming a trust signal.

Students today spread their work across Pinterest (collecting), WhatsApp and notebooks
(supplier notes, fittings), Photoshop and Illustrator (prints, repeats), expensive or pirated
textile software (weaving), and Instagram (showing). Nothing connects the collecting to the
making to the showing. Notch's bet is that if the studio tools are good, the portfolio builds
itself as a side effect of working.

### Who pays

- Students use Notch free.
- Brands will pay later: mid-size D2C labels, export houses, studios and craft enterprises that
  cannot easily reach campus placements. The brief's thinking is to charge at search or
  shortlist, not per hire, so brands cannot take the conversation off-platform to avoid a fee.
- **The brand side is not built at all.** There is no brand account, search, shortlist, job
  post or billing. Brand pricing is an open decision.

### The core loop

**Collect, Create, Publish, Learn**, and back to Collect.

| Step | Module | What it is |
|---|---|---|
| Collect | Swatchbook | The private inspiration vault |
| Create | Workbench | Projects moving through their stages |
| Publish | Portfolio | Public pages built from the projects |
| Learn | Front Row | Who looked, from where, and what to do about it |

### Brand and design principles

- **The platform is the gallery, not the art.** Student work carries the color; the interface
  stays neutral, like a white gallery wall.
- Identity: an "atelier" look, meaning pattern-paper dot grids, ruler ticks, notch marks, thin
  annotation lines like a tech pack, and a measuring tape that fills as a project progresses.
  Kept to about 10 percent of the surface so it never becomes a gimmick.
- One signature color: **indigo** (#2E3A87), taken from Indian indigo dyeing. **Measuring-tape
  yellow** (#E8B523) is used only for progress and measurement, never decoration. The base is
  a cool pattern-paper off-white (#EFF0EB), not the warm cream most AI-made sites use.
- Type: **Instrument Serif** for headlines, **Hanken Grotesk** for interface and body text,
  **IBM Plex Mono** only for real measurements, specs and data.
- Three volume levels: the marketing site is loudest (big type, scroll animation), the Studio
  is calm and functional, and **public portfolios are the quietest**: near-white or black,
  editorial layouts, almost no Notch branding (just "Made with Notch" in the footer).
- Inside the private Studio, the accent color takes on **the active project's color**, so the
  Studio feels like the student's own work. Anything the AI produced stays indigo, so AI work
  never wears a project's color.
- Copy is plain, active and sentence case. No all-caps labels, no emoji, no gradient washes,
  no bouncy animation. A button says exactly what happens ("Publish to portfolio").
- **Mobile first.** Most students will arrive from Instagram on an Android phone. Every screen
  must work at 390 pixels wide with 44-pixel touch targets and 4.5:1 text contrast.
- The Studio must never feel like homework. Saving takes one tap, and anything that needs
  maintenance gets automated or cut.

---

## 2. Every feature that exists today

Everything below works end to end on the prototype's local data store unless marked
otherwise. "Coming soon" items are listed separately at the end of this section.

### Landing page (the homepage)

A long, animated page. A sticky navigation bar whose measuring tape fills as you scroll; a hero
where flat pattern pieces sew themselves into a dress as you scroll; "How it works" in four
numbered steps; "Built per branch", showing the Textile and Fashion tools as manila hang tags
on a thread that swing when you touch them; a working Repeat Maker demo where tiles rearrange
between straight, half-drop, brick and mirror layouts; a weave drawdown that weaves itself as
you scroll; an Assistant section with highlighted brief phrases, provocation cards and an AI
log; a Print Studio section where a fabric bolt unrolls and checks turn green; a closing call
to action; a footer with a light and dark toggle.

Two calls to action:
- **"Open your Studio"** goes straight into the Studio.
- **"Start your portfolio"** (in the nav, the hero and the closing section) opens onboarding in
  one click.

Links with nowhere to go yet were left out: "See all work" (there is no graduate show index),
"See pricing" (no pricing page), "Privacy" (no privacy page), "Start hiring" (no brand path).

### Onboarding

Someone new gives their name, then picks a branch: Fashion Design or Textile Design, each shown
with a preview of the tools it gives. Other branches are listed as coming soon. "Continue"
creates a new, empty student with that name and branch, signs them in for the prototype, and
opens their empty Studio. A student already signed in sees only the branch step and can change
their branch, or start as someone new. There is no real sign-up, email or age check yet; that
is milestone M4.

### The Studio shell

- **Sidebar**: the student's discipline and year under the logo; Studio items (Today,
  Swatchbook, Workbench, Someday, Front Row, Calendar, Opportunities); the branch's own tools
  ("Textile tools" or "Fashion design tools"); then "Shared tools", the same for every branch.
  The footer has the student's avatar and name, "View portfolio", and a settings gear.
- **Command menu** (Ctrl or Cmd K, or the search button on phones): go to any page, start a new
  project, search the Swatchbook, open any project by name, open a tool, open settings, edit
  stages, capture a reference.
- **Capture button**: a floating button on every Studio page (except tool pages) that opens a
  sheet to take a photo, upload an image, paste a link or add a note, saved to the Swatchbook.
- **On phones**: the sidebar becomes a bottom tab bar (Today, Swatchbook, Workbench, Front Row,
  More). The "More" sheet lists the remaining pages and both tool groups.
- The accent color follows the active project.

### Today

The home screen of the Studio, greeting the student by time of day.
- **On the workbench**: up to three active projects, each with its color, current stage, a
  measuring-tape progress bar, reference count, looks planned and due date. Tapping one makes it
  the active project (the accent changes and the project's palette appears below). Tapping a
  palette color opens the Swatchbook filtered to that color.
- **Front Row card**: one insight sentence drawn from real visit data (for example "Your
  Instagram link brought 12 visits"), with its action, plus a **copy link** button for the
  portfolio. With no data, it honestly says to share the link to start seeing who looks.
- **This week**: up to two real numbers from the last seven days (visits, project views, PDF
  downloads, "Get in touch" clicks).
- **Just saved**: the last six Swatchbook saves with where they came from.
- **Coming up**: the next five dates from project due dates and the student's own calendar
  entries, linking to the Calendar.
- **Someday**: the two newest saves tagged for later.
- **Opportunities**: there is no data source yet, so it says "Nothing here yet" and points to
  Front Row. No fake listings.
- A brand-new student sees a three-step start instead: save your first reference, create a
  project, publish it.

### Swatchbook (Collect)

The private inspiration vault. Nothing in it is ever public.
- **Capture images** by drag and drop, upload, the camera, or the capture sheet.
- **Capture links**: paste a Pinterest pin, a public Instagram post, or any web page, and the
  server fetches its picture safely. The source link is kept privately with the save. If no
  picture can be fetched, the link is kept with "Add the picture".
- **Share from the phone**: once the Studio is installed from Chrome on Android as an app, Notch
  appears in the phone's share sheet. Sharing an image, link or text from Instagram, the gallery
  or any app saves it first, then opens a small sheet to file it into the Swatchbook, a
  project or Someday, with an optional note. (Built and checked on desktop; acceptance on a
  real Android phone is still to do.)
- **Palettes with named colors**: every picture's colors are extracted in the browser and given
  human names. Filter the whole Swatchbook by color; "Looks similar" shows saves that share
  colors.
- **Two views**: a masonry grid, and the "cutting table", a dotted canvas where cards can be
  pinned anywhere like a studio wall (positions are saved).
- **Details**: title, "Describe the picture" (alt text that public pages use for screen
  readers), note, tags, add to a project.
- **Someday**: tag a save for later; it appears on the Someday page.
- **Background removal**: on a stored photo, remove its background in the browser (a model
  downloads the first time, with progress), compare with the original, and restore.
- **Delete with dependents**: deleting asks first and lists exactly what it affects (projects
  and stages it leaves, a cover that moves, repeats and colorways deleted with it).
- Toolbar buttons "Import Pinterest boards" and "Get the browser extension" say coming soon.

### Workbench (Create)

Projects in progress, each moving through stages.
- **New project**: a name and a color (a random free color is suggested from eight project
  colors). The project copies the student's branch template of stages:
  - Fashion Design, 9 stages: Brief; Research; Concept and mood; Ideation sketches; Range plan;
    Fabric and trims; Pattern, toile and fit; Tech pack; Final looks.
  - Textile Design, 8 stages: Brief; Research and craft study; Mood and color; Motif
    development; Repeats, colorways and weaves; Sampling; Application (garment or product);
    Final collection.
- **Stage track**: a measuring tape across the top shows progress (completed stages plus the
  current stage's checklist share, over stages not skipped), with one button per stage.
- **Project details**: name, one-line description, color (from the project's own palette, the
  eight project colors or any hex), due date, looks planned.
- **Stage editing**: rename, move earlier or later, skip or bring back, add a custom stage,
  delete a custom stage. Brief and the final stage are always present.
- **Stage notes**: every stage has its own text ("Write about this stage") and chapter title.
  Text that came from the Assistant is marked "Added from the Assistant" until the student
  edits it.
- **Checklists**: each stage has a "Still needed" list from the template that the student can
  tick, add to and remove from. "Mark stage done" moves the tape.
- **Pictures and cover**: add from the Swatchbook (a picker with search), upload, move, remove,
  and choose the cover on the final stage. On a desktop with a mouse, the Swatchbook docks as a
  tray beside the project and pictures can be dragged into a stage or the references strip.
- **References strip**: the project's linked Swatchbook saves.
- **Palette from the mood board**: on the mood stage, use the pictures' colors as the project
  palette, update it, remove colors.
- **Stage tools**: each stage links to the tools its template names (for example Range Planner
  on the range stage).
- **Assistant** button on each stage (see the AI section) and an **AI log** tab.
- **Side panels**: Materials (from Fabric and trims) and "Made from this project" (videos and
  files the tools produced).
- **Publish and unpublish**: publishing checks the Brief and final stage have content, copies
  the pictures into the portfolio, and makes the public page. "Update portfolio page" re-syncs
  it. A published page stays live while the student keeps working.
- **Preview**: an owner-only preview of the public page, published or not, with a slim banner.
- **Finish and reopen**: mark a project finished, or move it back to in progress.
- **Delete**: a confirmation lists what goes with it and offers "Mark as finished instead".

### Public portfolio and project pages (Publish)

- **Portfolio home** at a simple address, the site plus the student's username (for example /aditirao): name, one-paragraph bio, the published projects,
  "Download PDF" and "Get in touch". It always uses the Editorial look in the student's light
  or dark theme.
- **Project page**: a large hero of the final look, the title, a sticky chapter navigation
  numbered 01 to N using the project's own stage names (empty and skipped stages hidden), each
  chapter with text on the left and an editorial picture grid on the right, the named palette
  as square chips, a tech pack excerpt, and "More work".
- **Templates**: the project page wears the template chosen in the Portfolio generator:
  Editorial, Atelier, Monochrome, Zine, Runway, Archive, Swiss or Craft. Each changes page
  color, heading typeface, scale and layout.
- **Public PDF**: "Download PDF" on a project page builds the project's PDF in its template, in
  the visitor's browser.
- **Craft study chapters**: a craft study the student chose to add appears as a chapter after
  research, showing only artisans who gave recorded consent, by the credit they asked for.
- **"How AI was used"**: a quiet list at the end of the page, if the student keeps it on.
- **No picture credits** are shown on public pages. Sources stay private in the Studio.
- **Light or dark** theme per student.
- On phones: chapter chips scroll sideways and a sticky bottom bar holds "Save PDF" and "Get in
  touch".

### Front Row (Learn)

The same for every branch.
- **Visit analytics from real events**: public pages record visits, project views, time spent
  per chapter, PDF downloads and contact clicks. The owner's own visits are excluded; "Do Not
  Track" and "Global Privacy Control" browser settings are respected; bots are filtered.
- Period: 7 days, 30 days, or the season (the last 26 weeks).
- **Insights** (rule based, no AI): which project gets the most attention and should go first;
  that visitors linger on tech pack chapters and a published project lacks one; which shared
  link brought the most visits. With no data it says so honestly.
- A views line chart, bars per project in each project's color, and **where visitors came
  from** (Instagram bio link, QR cards, LinkedIn, Notch search, other sites, direct).
- **Share links**: copy the portfolio link tagged for Instagram, LinkedIn or QR (it adds
  "?ref=instagram" and so on, which is how sources are counted).
- **QR card**: a printable QR code of the tagged link, saved as PNG or SVG, for graduate shows
  and garment tags.
- "Who looked" shows anonymous viewer kinds for now; recruiter and brand badges arrive with
  brand accounts.
- The two demo students have seeded sample visits so the charts can be seen; every other
  student sees only their real data.

### Calendar, Someday, Settings

- **Calendar**: every date the student keeps, by month: their own entries ("Add a date", edit,
  delete) and project due dates. Past dates fold away.
- **Someday**: the saves tagged Someday, newest first; open one in the Swatchbook or take it out
  of Someday.
- **Settings**: profile (name, bio, year, city, open to internships from, contact email,
  Instagram, LinkedIn), branch, portfolio theme (light or dark), and each project's stages with
  "Edit stages". Every change shows on the public portfolio.

### Shared tools (every branch)

- **Portfolio generator**: pick a project, see a live preview in any of the eight templates,
  save the template (the public page uses it), export a PDF, and remove backgrounds from
  selected photos with per-photo progress.
- **3D motion ads**: pick one garment photo; a depth model runs in the browser and draws a depth
  map ("lighter means closer"); the photo becomes a 3D parallax scene; choose a camera move
  (Orbit, Push in, Float, Drift), depth strength, text on the ad, length (6, 10 or 15 seconds)
  and format (Reel, Story, Square), with an optional small Notch credit; "Render video"
  records it and saves it to the project. Whether the recorded file uploads cleanly to
  Instagram still needs a real test. The "Reel from lookbook" mode is coming soon.
- **Tech pack builder**: front and back flats with measurement letters and callouts, an editable
  measurement table across sizes with tolerance and an optional grading rule, and a bill of
  materials (fed from Fabric and trims). Autosaves; exports a PDF. "Share with a factory" and
  the Construction, Print placement and Colorways tabs are coming soon.
- **Fabric and trims** (per project): each fabric and trim with supplier, city, price per unit,
  unit, quantity per look, totals per look and for the collection.
- **Sample Log**: a record of every physical sample: photos, technique, fibre, yarn count, GSM,
  dye, a dye recipe table, mordant, wash test, notes, tags, linked project and stage. Filters
  by technique, fibre, color and project. Meant to grow into a four-year library.
- **Craft studies**: document a craft cluster visit: craft, region, cluster, date; artisans with
  role, consent recorded yes or no, and how they want to be credited; tools and materials;
  ordered process steps with photos; motifs with meaning "as told by the artisan"; proposed
  design interventions. Artisans without consent never appear publicly. A study can be added
  to the portfolio as a chapter.
- **Print Studio**: pick a file and a preset (fabric sample, A3 jury board, A2 display board, A4
  portfolio, tech pack, spec sheet, colorway sheet). Preflight checks run in plain language:
  for fabric, seamless edges, resolution at print size (150 DPI minimum, 300 standard), fit to
  standard fabric widths (91, 112, 147, 152 cm or custom), file format, color mode, screen
  count, tile cropped to one repeat; for paper, page size, bleed, image resolution, embedded
  fonts. Errors block export, warnings do not. "Send to a printer" makes a share link and a
  prefilled WhatsApp or email message with size, fabric and quantity. The partner list holds
  only placeholders; no real print partners are added yet. No payment or ordering in the app.

### Textile tools

- **Repeat Maker**: upload a motif or pick one from the Swatchbook; straight, half-drop, brick,
  mirror or a custom drop and step; scale, rotation, spacing, background color, tile size in
  centimetres, DPI. A live tiled preview with tile boundaries and mismatched edges outlined.
  The print checks run continuously. Exports PNG and TIFF at real print size and a tile-only
  file for printers, saved to the project.
- **Colorway Studio**: reduce a print to 2 to 16 colors, map each to a target from the
  Swatchbook, the project palette or a manual pick, generate six to eight colorways side by
  side, lock the good ones and regenerate the rest, export an A3 colorway sheet and single
  files. An optional Assistant chore suggests palettes from the project's references.
- **Weave Draft Studio**: a grid editor for threading, tie-up and treadling with a live
  drawdown (up to 8 shafts, 10 treadles); a library of plain, twills, satins, basket and basic
  dobby; warp and weft color sequences; EPI and PPI; a long-float warning; PNG export and WIF
  export and import (the plain-text standard that loom software reads). Can hand a draft to the
  Sample Log.

### Fashion tools

- **Range Planner** (per project): looks as rows, garment slots (top, bottom, dress, outerwear,
  accessory) as columns; each cell has a sketch, category, length, color from the palette and
  fabric from Fabric and trims. A summary strip counts by category, length and color and flags
  repetition and gaps in plain sentences ("All looks are midi", "No outerwear"). The Assistant's
  range critic can comment on it.
- **Fit Log** (per project): per look, fittings in order with date, front, side and back photos,
  issues, changes and next steps; compare two fittings side by side.

### The AI Assistant

Opened from any Workbench stage as a drawer (a bottom sheet on phones). It shows the stage's
capabilities and the remaining monthly allowance. Everything it produces is labeled
"Assistant" with the notch mark, stays editable, and is logged.

- **Brief decoder** (Brief stage): paste or photograph a brief and the jury date; get
  requirements, deliverables with counts, constraints, "Ask your faculty" questions (with
  copy), and milestones planned back from the jury date. Nothing is added until the student
  confirms "Add milestones and checklists".
- **Writing help**: drafts a concept note, design statement, caption or bio from the student's
  own notes and project data, in their voice, marked as a draft with what it was based on.
- **Provocations** (concept, mood, ideation, motif stages): five to eight questions,
  constraints, combinations or reversals, each grounded in the student's own references. Never
  images, never garment descriptions passed off as designs.
- **Mock jury** (final stage): 8 to 12 questions from the student's own project, easiest first,
  each with a hint of what a good answer covers. The student types answers and gets brief
  feedback (what was strong, what was missing). One session counts as one action.
- **Range critic** (Fashion, range stage): observations about cohesion, gaps, color,
  proportion, silhouette and fabric, each phrased as a question. It describes; it never
  redraws. Uses vision when sketches are involved.
- **Technical checker**: for a Fashion tech pack, or a Textile repeat with its print checks.
  Deterministic rules run first (missing fields, grading consistency, preflight), then the AI
  explains and catches what rules miss.
- **Palette suggestions** (in Colorway Studio): palettes only, from the project's references.
- **Add to stage notes**: results can be appended to the stage's notes, marked as Assistant
  text, or dismissed.
- **Allowance**: 100 free actions per student per calendar month (India time). Cache hits,
  failures and retries do not count. There is also a per-minute rate limit and a global off
  switch.
- **AI log**: every action is recorded per project (date, capability, one-line summary, stage).
  The student decides per project whether "How AI was used" shows on the public page; it is
  on by default for honesty. The public version shows summaries only, no outputs.

### The research agent

A design research partner on the Research stage. The student asks a question (scopes: all,
objects, images, reading, watching, places). It:
- Searches **keyless open sources**: the Victoria and Albert Museum, the Metropolitan Museum,
  the Cleveland Museum of Art, Wikipedia, Wikimedia Commons, Open Library and Crossref (papers).
- Searches a **curated craft source list**: 86 passages a person checked against their pages
  (Geographical Indication registry entries, museum records, government reports and so on),
  with known disagreements between sources kept together so the model never silently picks
  one side.
- Suggests **places to visit**, Chennai first, with verified facts only (for example
  DakshinaChitra, the Weavers' Service Centre, the Handloom Design Resource Centre in
  Kancheepuram).
- Uses **Tavily web search**, capped at 30 searches a day across the whole app, cached for 7
  days, sending only a few design keywords, never the student's own text. Shop pages are
  filtered out.
- Writes a short sourced answer in which the model may cite only the passages Notch sent it,
  and **code checks every quote** against the source. Without a reliable source it says "No
  reliable source found" instead of guessing.
- Shows resource cards the student can **save to the Swatchbook** in one tap.
- Limits: 20 searches an hour, 8 written answers a day per student, and the monthly allowance.
  Resource cards alone never count. Stored research expires after 28 days (a museum's terms).

### Coming soon (pages that say what they will do and point to what works now)

Opportunities (jobs, internships, briefs, competitions), Material library (digitized swatches
and supplier notes), Collaborators (photographers, models, stylists), Motif Tracer (photograph a
motif and turn it into a vector), Croqui library (figure templates), Research boards, the
Line-up generator, the Reel generator, Pinterest board import and a browser extension.

---

## 3. How it is built, in plain terms

- **A Next.js web app**: one codebase for the marketing site, the Studio and the public
  portfolios. No native app; the Studio can be installed from Chrome on a phone like an app.
- **A local JSON store for the prototype.** All data lives in one file on the founder's laptop,
  with uploaded files beside it. Milestone M4 moves this to **Supabase** (a hosted database,
  file storage and login) with real accounts. The data was designed to match the future
  database tables exactly, so the move is meant to be mechanical.
- **AI on free keys from Groq and Google Gemini**, chosen over Anthropic for cost. Text
  capabilities run on Gemini or Groq models, image-reading capabilities on Gemini. Model names
  are set only in configuration, never in code, so they can be swapped. Every capability
  returns structured JSON, so the interface renders cards instead of chat text. An NVIDIA trial
  key is allowed for offline comparisons only and is refused in production. A small test run
  of about 100 calls on made-up fixtures was used to pick the provisional models (one model was
  dropped for inventing facts). Estimated cost: about $2 to $6 a month for a pilot, $170 to
  $625 a month at 2,000 students for the full assistant (to be re-measured from the AI log).
- **Heavy image work happens in the student's browser**: palette extraction, background
  removal, the depth map for 3D ads, video recording, repeat rendering and PDFs. This costs
  Notch nothing per student, at the price of a one-time model download and slower phones.
- **Two development servers** for testing side by side: a Textile student on port 3000 and a
  Fashion student on port 3001, sharing one store.
- **Demo students**: Aditi Rao (Textile Design, project "Monsoon, reworked in khadi") and
  Kabir Menon (Fashion Design, project "Indigo workwear"). They are prototype data only; a
  developer page can create any number of fresh test students.
- About **2,400 automated unit tests**, plus browser screenshot checks at desktop and phone
  widths and accessibility scans.

---

## 4. The founder's standing rules and decisions

1. **Finished features only.** Every feature must work end to end with the resources available
   (the local store, free AI keys, keyless APIs). No dead ends, no fake data, honest empty and
   error states. Unbuilt things are clearly marked coming soon.
2. **Nothing hardcoded to demo data.** Every feature must work for any student, any project,
   any branch, including a brand-new student with nothing saved.
3. **The Studio accent follows the active project's color.**
4. **No picture credits on public portfolios.** Where a reference came from stays private in
   the Studio.
5. **AI on Gemini, Groq or NVIDIA, never Anthropic** (cost). Research before choosing.
6. **AI helps students think; it never makes the design.** No AI image generation in version
   one. Everything AI wrote is labeled, editable and logged, and the student chooses whether
   the log is public. The system prompt carries six principles: the student is the designer;
   ground answers in the student's own material; cite sources for craft and history facts or
   say "not sure"; be brief like a good studio tutor; respect cultural context and never
   invent the meaning of a motif; answer in structured JSON.
7. **Accounts are 18+.**
8. **Free keys for now.** Move to paid tiers (with zero data retention) before real students'
   unpublished work goes through the AI.
9. **Sources**: OpenAlex is off because it is paid. YouTube Data API, Europeana and Openverse
   are wired but wait for keys later.
10. **Tight budget.** Testing is just the founder and Claude. The laptop is small and its disk
    is nearly full.
11. **Fashion-first quality bar**: the product should look and feel like it belongs in the
    fashion world, matching the approved mockups exactly.

---

## 5. Status and roadmap

### Done

- **M0** setup, **M1** design system components, **M2** public pages and the landing page,
  **M3** the whole Studio and tools clickable.
- **B0** branch-aware stages: Fashion and Textile templates, any number of stages, branch-aware
  sidebar, onboarding.
- **L0** the local store: every edit saves and survives a reload.
- **M5** the Swatchbook for real: palettes, link capture, alt text, the installable app and
  share target (Android phone acceptance still to do).
- **M7** tools for real: templates on public pages, PDFs, background removal, the 3D motion ad.
- **Toolkit and AI**: Repeat Maker, Colorway Studio, Weave Draft Studio, Sample Log, Craft
  studies, Range Planner, Fit Log, Fabric and trims, Print Studio, the Assistant and the
  research agent.
- **Round 3** (just built): M6 Workbench editing (details, stages, pictures, finish, delete,
  preview), M8 real events with Front Row, Today, Coming up and the QR card, Calendar, Someday,
  Settings, onboarding that creates a student, range critic, technical checker, palette
  suggestions, more shared tools, and removal of all hardcoding to the demo students.

### Still open

- **M4 accounts on Supabase**: magic link and Google login, the "I am 18 or older"
  confirmation, a protected Studio, moving the data off the laptop. Until then, the Studio
  opens as a default student for anyone who visits.
- **Deploy** to Vercel, with Cloudinary for responsive images, and a performance test on a
  throttled 4G connection. A full accessibility pass.
- **Fashion tools**: the line-up generator, the croqui library, research boards.
- **Textile tool**: Motif Tracer (needs a vectorizing library).
- Dragging Swatchbook cards onto a sidebar project (the picker and tray do the job today).
- A "Development" portfolio chapter from the Fit Log.
- Opportunities, Material library, Collaborators, the Reel generator.
- **The brand side that pays**: search, shortlists, job posts, pricing, billing.
- Real Chennai print partners (to be added by the founder).
- Acceptance on a real Android phone (install, share, background removal, video upload to
  Instagram).
- Interviews and testing with real Fashion and Textile students, planned in Chennai.
- A completeness audit of every user journey is running now.

### The original longer-term roadmap (from the brief)

Brand search and shortlists, curated freelance briefs with minimum rates, a virtual graduate
showcase each season, institute partnerships for faculty-verified process, brand-sponsored
competitions, pre-order capsule drops with manufacturing partners, a 3D garment viewer and AR,
print-on-mockup, a fabric swatch digitizer, a virtual exhibition, visual similarity search, and
a monthly portfolio review day with industry designers.

---

## 6. Constraints and risks

- **AI and search costs at scale.** Free tiers allow roughly two text actions a minute on Groq;
  web search is capped at 30 a day for the whole app. Real usage would need paid tiers, and the
  100-action allowance may be too generous or too stingy.
- **Free-tier rate limits** can make the Assistant feel slow or unavailable at busy times.
- **Privacy of unpublished work.** On Gemini's free tier, Google may use prompts to improve its
  products and reviewers may read them. Before real students use it, the AI must move to paid
  tiers with zero data retention. Students already fear plagiarism of their best work.
- **No authentication yet.** Anyone reaching the server sees a default student's Studio. It
  cannot be put in front of real users until M4.
- **License**: the in-browser background-removal library is under the AGPL, fine for a
  prototype, but it needs a commercial license or a replacement before brands pay.
- **Age rule**: 18+ excludes some first-year students and makes campus outreach more careful.
- **Cultural sensitivity**: crafts, clusters and artisans. AI can be confidently wrong about
  regional crafts and motif meanings; artisans must be credited the way they choose and only
  with consent; there is a risk of extracting value from craft communities without return.
- **Faculty skepticism** about AI in student work; the AI log is the answer, but faculty buy-in
  is slow.
- **Two-sided marketplace cold start**: brands come only when there are good students, and
  students stay for jobs only when brands come.
- **Disintermediation**: brands may take hires off-platform.
- **Seasonality**: hiring spikes at graduation; the Studio must keep students active all year.
- **Scope**: many tools for a very small team; the founder is not an engineer.
- **Hardware**: a small laptop with a nearly full disk limits what can be run and tested.
- **Phones**: heavy in-browser work (depth model, background removal) may struggle on budget
  Android phones and slow networks.

---

## 7. Open questions to ideate on

1. **Brand pricing**: per search, per shortlist, per job post, or a subscription? What can a
   mid-size D2C label or an export house in India actually afford, and who signs off?
2. **What brands search for**: skills (draping, pattern making, CLO3D, surface ornamentation,
   craft cluster experience), city, availability, branch, software? What would make a brand
   trust a Notch profile over a PDF emailed to them?
3. **Validation before more building**: how should the founder run the manual test from the
   brief (build 20 portfolios by hand, send shortlists to 10 brands) with what exists now?
4. **Student acquisition through Instagram**: what makes a student share a Notch output (the 3D
   motion ad, a portfolio page, a colorway sheet) so it pulls in classmates?
5. **Campus acquisition**: ambassadors, faculty allies, workshops, jury season? How to approach
   institutes without using their names or seeming to compete with placement cells?
6. **Graduate shows**: how should Notch own graduate show season (QR cards on garments, a
   virtual showcase, a show index page, press and brand invites)?
7. **Which branch next** after Fashion and Textile: Fashion Communication, Accessory, Knitwear,
   Leather, Apparel Production, Interiors? Which has the clearest unmet tool need and the
   best hiring demand?
8. **What AI should do and should not do**: is the current line (questions, checks, drafts,
   never designs or images) right? Would students want AI reference images in research,
   clearly labeled? How should faculty see it?
9. **The AI allowance**: is 100 actions a month the right number? Should more be earned, paid
   for, or sponsored by brands or institutes?
10. **Community and critique**: peer critique, faculty review, a monthly industry review day,
    or nothing social at all? How to avoid it becoming another feed?
11. **Print partner model**: commission, referral fee, a listed directory, or eventually
    in-app ordering? What would make a Chennai digital textile printer want to be listed?
12. **Retention outside jury and graduation season**: what brings a second-year student back
    every week?
13. **Portfolio-to-job pipeline**: how does a published project turn into an interview?
    Should students mark themselves "open to internships" and be notified when a brand looks?
14. **Verified process**: is "process verified by faculty" valuable enough to build, and how
    would verification work without heavy institutional deals?
15. **Craft documentation ethics**: how should Notch handle artisans' knowledge, consent,
    credit and possible payment? Should artisans or clusters ever benefit directly, for
    example through brand commissions?
16. **Monetization beyond brands**: paid AI tiers, print fees, sponsored competitions,
    institute licences, a pro tier for graduates, capsule pre-orders? Which ones do not
    betray "free for students"?
17. **Freelance briefs**: should curated paid briefs (tech packs, prints, illustration) come
    before full-time hiring, as an earlier source of revenue and student income?
18. **Graduates and alumni**: what happens to a student's Notch after they graduate? Does it
    become a professional portfolio, and is that a paid tier?
19. **Positioning against Behance, Instagram, Pinterest, Arts Thread and campus placement**:
    what is the one sentence that makes a design student switch?
20. **Plagiarism fear**: watermarks, private links, view-only PDFs? How much protection do
    students need before they upload their best work?
21. **The 18+ rule**: how to handle first-year students who are 17, and does it change the
    campus strategy?
22. **Name and brand**: is "Notch" right, and what should the public-facing voice sound like
    on Instagram?
23. **Material library and supplier notes**: could a shared, student-built map of fabric
    suppliers (Tiruppur, Surat, Chennai) become a moat, and how to keep it accurate?
24. **Data as value**: anonymous trends (colors, techniques, crafts students are working with)
    could interest brands. Is that acceptable to students, and under what consent?
25. **Co-founder question**: does Notch need a business or engineering co-founder before the
    brand side, and what should that person own?
