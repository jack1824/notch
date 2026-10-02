# journeys

## Summary
Scoped the completeness audit for Notch after this round, read only. The deliverable is an executable checklist, 43 journeys J00 to J42 plus global checks G1 to G13. Each journey lists the steps, the expected result, what must survive a reload, cross-page effects, failure states, persona differences, 390px checks and mockup line references. A no-dependency CDP harness runs it on an isolated clone of the working tree at localhost:3100, with a fresh seed store and five env profiles: normal, AI off, keys missing, allowance 0, invalid keys with rate 1. The user's server on :3000 and .data stay read only, and the AI budget is about 15 calls with at most 3 Tavily searches. Reading HEAD found 12 gaps that will fail the audit unless fixed; several overlap the M6, M7, M8 and N1 round-3 scopes. Main gaps: stage panels never link their tools; non-brief stage text is public but cannot be edited; /login is developer scaffolding; the template never reaches the public page; the Materials panel and Today's Someday list are mock; no item delete; no editing of color or due date; the BOM is not fed by Fabric and trims; the Front Row reorder only toasts; an archived project's tech pack link 404s; new projects have show_ai_log false. The nine toolkit routes are still 404 at HEAD. The disk hit 100% during scoping, so the harness avoids extra Turbopack caches. The full checklist is saved at /private/tmp/claude-501/-Users-arpitverma-Desktop-sideproject/7d08d01b-8940-44f4-b1cd-9c70e3d60434/scratchpad/round3/AUDIT_CHECKLIST.md and repeated in the spec.

## Spec
# Completeness audit checklist (round 3): build spec

## What to build
An auditor agent builds a small, dependency-free harness in the scratchpad and runs the checklist below against an isolated clone of the working tree. The audit never edits the repo, never commits and never writes to the user's server or store. The same checklist text is saved at:
`/private/tmp/claude-501/-Users-arpitverma-Desktop-sideproject/7d08d01b-8940-44f4-b1cd-9c70e3d60434/scratchpad/round3/AUDIT_CHECKLIST.md`

## Key facts from scoping (2026-10-03, HEAD cd0a619)
1. **Disk is the binding constraint.** The volume had 7.8 GB free at 02:00 IST. It hit 100% at 02:15 (373 MB free, and a scoping write failed with ENOSPC), then recovered to 9.9 GB. `toile/.next/dev/cache` is 2.0 GB of Turbopack cache. Builders and the user's dev server can fail with ENOSPC. Clearing that cache needs :3000 stopped, so it needs the user's OK.
2. **Builds still in progress.** At HEAD the nine toolkit routes return 404: tools.ts marks them built before their pages exist. Also not there yet: `src/app/api/ai/*`, the Assistant drawer, the research routes and the mock-jury page. Run the audit only after T1 to T4, A1, R1 and U land.
3. **Twelve gaps found by reading HEAD will FAIL** (section 7). Several are also scoped this round by M6, M7, M8 and N1 (their notes are in round3/). Schedule each fix once.
4. **Isolation design.**
   - A second `next dev` in the same folder is refused by Next's lockfile. The audit therefore uses an rsync clone with APFS-cloned node_modules (`cp -cR`) and a symlinked .env.local.
   - Turbopack's file-system cache is turned off in the clone.
   - The clone runs on port 3100 with `NOTCH_DATA_DIR` set to a fresh seed store per profile.
   - Env profiles: AI off, keys missing, allowance 0, invalid keys plus rate 1. Process env wins over .env.local in Next.

---

# Notch completeness audit, round 3 (executable checklist)

Scoped 2026-10-03 against HEAD cd0a619 plus the builders' plan (scratchpad/next/DECISIONS.md, FOUNDATION-API.md). Run it only after the toolkit (T1 to T4), Assistant (A1), research (R1) and polish (U) work has landed.

The user's bar: every feature is finished and works end to end with what exists now (local store, free keys, keyless APIs). Where a paid resource is missing, the app degrades with a plain sentence. No dead ends.

Result per line: PASS / FAIL(sev) / BLOCKED(reason) / NA(reason). Severity:
- **BLOCKER:** a 500 or crash; data loss; a save that says it worked but is gone after reload; private data on a public page (source URL, credit, note, AI output, tokens, model, an artisan without consent); a key in the browser; any write to the user's store on :3000.
- **HIGH:** a dead end (a button that does nothing, a link to a 404, "coming soon" on something marked built); a state that does not survive reload; a missing cross-page effect; AI output without the Assistant label; a failure with no message (spinner over 60 s).
- **MEDIUM:** copy against the spec; overflow at 390; an axe serious or critical violation; layout clearly off the mockup.
- **LOW:** copy nits, visual nits, nice-to-haves.

## 0. Ground rules (read first)
1. Never write to http://localhost:3000 or `toile/.data/`. That server and store belong to the user. Only GET pages there (J00), with no clicks that save. Never press "Reset to the seed" on :3000.
2. Never edit the repo, commit, or stop :3000. Everything the audit makes lives under `$R3=/private/tmp/claude-501/-Users-arpitverma-Desktop-sideproject/7d08d01b-8940-44f4-b1cd-9c70e3d60434/scratchpad/round3/`.
3. All interactive checks run on a clone of the working tree on **http://localhost:3100**, with a **fresh seed store** (`NOTCH_DATA_DIR=$R3/audit/data-<profile>`; an empty folder seeds itself from the mock data). AI calls therefore only ever see seed data (Aditi, Kabir), never the user's rows.
4. AI budget (free keys): at most **20 counted model actions** across the whole audit, and at most **3 Tavily searches**.
   - Space text calls at least 35 s apart (Groq's free tier allows about 2 a minute).
   - Log every call in `$R3/audit/ai-ledger.jsonl` (journey, capability, time, cached, counted).
   - If a provider answers 429 twice, stop the AI phase and record BLOCKED.
5. Disk is the binding constraint.
   - The volume had 7.8 GB free at 02:00 IST on 2026-10-03 and hit 100% (373 MB to 1.9 GB free) by 02:15 while the builders ran. `toile/.next/dev/cache` alone is 2.0 GB.
   - Run `df -h /private/tmp` before setup and stop if under 3 GB free. Check again between phases, and stop the clone server if free space drops under 1 GB.
   - Copy node_modules with APFS clones (`cp -cR`, near zero space), never a plain copy.
   - In the clone only, turn off Turbopack's dev cache (`experimental.turbopackFileSystemCacheForDev: false`, and `turbopackFileSystemCacheForBuild: false` for P5), so the clone's .next stays small.
   - Skip P5 unless 5 GB are free. Keep screenshots to the steps that need them.
6. Never print key values. When checking for leaks, compare in code and print only "found" or "not found".

## 1. Setup

### 1.1 Clone and serve (`$R3/audit/serve.sh <profile>`)
```
SRC=/Users/arpitverma/Desktop/sideproject/toile
APP=$R3/audit/app
rsync -a --delete --exclude .next --exclude .data --exclude node_modules --exclude .git \
      --exclude .env.local --exclude .mcp.json "$SRC/" "$APP/"
[ -e "$APP/node_modules" ] || cp -cR "$SRC/node_modules" "$APP/node_modules"   # APFS clone
ln -sf "$SRC/.env.local" "$APP/.env.local"        # keys stay in one place
# clone only: no Turbopack dev cache (2 GB in toile/.next/dev/cache)
perl -0pi -e 's/experimental: \{/experimental: {\n    turbopackFileSystemCacheForDev: false,\n    turbopackFileSystemCacheForBuild: false,/' "$APP/next.config.ts"
df -h /private/tmp | tail -1                        # stop if under 3 GB free
lsof -ti tcp:3100 | xargs -r kill                 # never port 3000
mkdir -p "$R3/audit/data-$PROFILE"
cd "$APP" && env NOTCH_DATA_DIR="$R3/audit/data-$PROFILE" $PROFILE_ENV \
  npx next dev -p 3100 > "$R3/audit/server-$PROFILE.log" 2>&1 &
# wait until curl -s -o /dev/null -w '%{http_code}' localhost:3100/ is 200
```
A second `next dev` in the same folder is refused by Next's lockfile, hence the clone. Process env wins over .env.local in Next: an empty `GROQ_API_KEY=` in env really unsets it (@next/env only fills undefined keys).

| Profile | `$PROFILE_ENV` | Used for |
|---|---|---|
| P0 | (none) | every functional journey and the real AI calls |
| P1 | `AI_ENABLED=false` | J37.1 kill switch |
| P2 | `GROQ_API_KEY= GEMINI_API_KEY= TAVILY_API_KEY= NVIDIA_API_KEY= OPENALEX_API_KEY=` | J37.2 missing keys |
| P3 | `AI_MONTHLY_FREE_ACTIONS=0` | J37.3 allowance used up |
| P4 | `AI_RATE_PER_MINUTE=1 TAVILY_API_KEY= GROQ_API_KEY=invalid-groq-key GEMINI_API_KEY=invalid-gemini-key` | J37.4 provider failure, J37.5 rate limit |
| P5 (optional) | `npx next build && NOTCH_DATA_DIR=... npx next start -p 3101` | J39 production behavior |

Teardown: kill 3100 and 3101, delete `$APP` (keep `results/`, the logs and the ledger), then check `df -h` again.

### 1.2 Store reader (`$R3/audit/store.mjs`)
`node store.mjs <profile> <table> [field=value ...]` prints the matching rows of `$R3/audit/data-<profile>/notch.json` (JSON, `tables.<name>`). Use it after every save to prove the row exists (G10), and to read ids (projects, items, ai_actions).

### 1.3 Driver (`$R3/audit/journey.mjs`, no dependencies, CDP over WebSocket)
Extend the pattern of `scratchpad/cdp-check.mjs` (steps JSON).

Browser: `~/Library/Caches/ms-playwright/chromium-1234/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`, with these flags:
`--headless=new --use-angle=swiftshader --enable-unsafe-swiftshader --autoplay-policy=no-user-gesture-required`

This gives WebGL and MediaRecorder for the motion ad; the headless shell lacks them. Use one fresh `--user-data-dir` per journey run (cookies persist inside a run only).

Run: `node journey.mjs <steps.json> --base http://localhost:3100 --width 1440|390 --out $R3/audit/results/<id>`

Each step logs `{i, op, ok, detail}`. Any console error, uncaught exception, React warning or hydration mismatch during a step is recorded against that step.

Step vocabulary:
- **Session:**
  - `{"persona":"aditirao"|"kabirmenon"}`: GET /dev/persona?as=..., which sets the cookie.
  - `{"goto":"/path"}`: navigate, then wait for load plus 1.5 s of quiet.
- **Input:**
  - `{"click":LOC}`, `{"dblclick":LOC}`: scroll into view, then real `Input.dispatchMouseEvent` presses at the box center. Radix menus open on pointerdown, so `element.click()` is not enough.
  - `{"type":{"into":LOC,"text":"...","clear":true}}`: focus, select all, `Input.insertText`.
  - `{"press":"Enter"|"Escape"|"Tab"|"ArrowRight"|"Meta+k"|"Control+k"|"Delete"}`: modifiers go through `Input.dispatchKeyEvent` `modifiers` (4 Meta, 2 Control).
- **Files and drag:**
  - `{"upload":{"into":LOC,"files":["fixtures/photo.jpg"]}}`: `DOM.setFileInputFiles` on the `input[type=file]`. LOC may name the button; use the nearest file input.
  - `{"dropFiles":{"onto":LOC,"files":[...]}}`: `Input.dispatchDragEvent` dragEnter, dragOver, then drop, with `data.files` paths.
  - `{"drag":{"from":LOC,"to":LOC,"steps":12}}`: mouse down, 12 moves (dnd-kit needs over 6 px), up.
- **Environment:**
  - `{"offline":true|false}`, `{"latency":4000}`: `Network.emulateNetworkConditions`.
  - `{"reload":true}`, `{"width":390}`, `{"reducedMotion":true}`, `{"colorScheme":"dark"}`, `{"noJs":true}` (before goto).
- **Assertions:**
  - `{"waitFor":LOC,"timeout":ms}`.
  - `{"expect":{"text":"...","present":true|false}}`.
  - `{"expectUrl":"regex"}`.
  - `{"expectCount":{"css":"...","n":3}}`.
  - `{"overflow":true}`: fail when `document.documentElement.scrollWidth > innerWidth`.
  - `{"axe":true}`: inject `toile/node_modules/axe-core/axe.min.js`, run wcag2a and wcag2aa, and record serious and critical violations.
- **Outputs:**
  - `{"download":{"click":LOC,"ext":".pdf","minBytes":1000}}`: `Browser.setDownloadBehavior` (allowAndName) into `out/downloads`, then wait for `Browser.downloadProgress` completed.
  - `{"clipboard":"substring"}`: grant `clipboardReadWrite`, then read `navigator.clipboard.readText()`.
  - `{"http":{"method":"POST","path":"/api/...","headers":{},"body":"..."}}`: a node-side fetch that records status and body, for routes the UI cannot misuse.
  - `{"eval":"js","label":"..."}`, `{"shot":"name"}`.

Locators (LOC): `text=Exact visible text`, `role=button:Accessible name`, `label=Field label`, `css=selector`. Prefer role and text: the checklist names elements by accessible name.

### 1.4 Fixtures (`$R3/audit/fixtures.mjs`, made in the browser with canvas, no dependencies)
- `photo.jpg`: 2400 x 3200 garment-like picture (a colored shape on a gradient), about 1 to 2 MB.
- `motif.png`: 800 x 800 flower with a transparent background (like RepeatMaker.dc.html:37-41).
- `tile-seamless.png`: 600 x 600, drawn so opposite edges match.
- `tile-broken.png`: 600 x 600, with a shape cut off at the right edge (the edge check fails).
- `tile-lowres.png`: 200 x 200 (under 150 DPI at 28 cm, so a resolution error).
- `tile.jpg`: the seamless tile as JPEG (format warning).
- `huge.png`: random noise, about 2600 x 2600, over 15 MB (refused).
- `fake.jpg`: the bytes of a text file named .jpg (refused by the byte check).
- `tiny.gif`: a 1 x 1 GIF from a known base64.
- `note.txt`: "Indigo vat notes from the cluster visit https://example.com/page,".
- `board.pdf`: a hand-written one-page A3 PDF (only if Print Studio takes uploaded PDFs).
- Brief texts:
  - TD: the faculty brief in Assistant.dc.html:59-62. Leave out the "[jury date]" placeholders and give a date in the field instead.
  - FD: "Design a capsule of 6 workwear looks using zero-waste cutting from a single 58 inch width. Present a range plan, one full tech pack and a toile for each look. Jury in eight weeks."

### 1.5 Harness self-tests (before any journey)
- [ ] H1 `serve.sh P0`: http://localhost:3100/ answers 200 within 90 s. :3000 still answers 200, and its `.data/notch.json` modification time is unchanged.
- [ ] H2 `store.mjs P0 profiles` prints 4 profiles (aditirao, kabirmenon, meeraiyer, rheadsouza). `store.mjs P0 projects` prints the 8 seed projects. Record the item, ai_actions (0) and research_runs (0) counts as the baseline.
- [ ] H3 Fixtures: `file` reports JPEG, PNG and GIF as expected; `huge.png` is over 15 MB; `fake.jpg` is text.
- [ ] H4 Driver:
  - a smoke journey on `/` at 1440 and 390 passes;
  - a deliberately false `expect` reports FAIL with a screenshot (proves failures are caught);
  - a console error injected with `eval: "console.error('x')"` is reported against its step.
- [ ] H5 Persona: `{"persona":"kabirmenon"}`, then `/studio` shows "Fashion design tools".

### 1.6 Order of work
1. Setup, fixtures, harness self-tests H1 to H5.
2. P0 at 1440, three sessions in parallel, each with its own browser profile and projects:
   - A (Aditi): J05 to J17, J21 to J26.
   - B (Kabir): J05, J06, J11 to J13, J15, J27 to J29.
   - C (public and dev): J01 to J04, J10, J19, J20.
   - Run the /dev reset only before the sessions start.
3. P0 AI phase, one session, sequential, budgeted: J30 to J36.
4. P0 at 390: the 390 lines of every journey (section 6 lists them).
5. P0 sweeps: the cross-page matrix (section 4), the G8 key leak check, the G9 public leak check.
6. P0: J38 tampering, J40 polish, J41 repo gates in the clone, J42 dead-end sweep.
7. P1 to P4 failure profiles (J37); P5 optional (J39).
8. :3000 read-only (J00). Teardown.

## 2. Global checks (apply on every page state the journeys visit)
- [ ] G1 No console error, warning, uncaught exception, React key warning or hydration mismatch, on load and after each action.
- [ ] G2 No failed request (4xx or 5xx) other than the ones a step expects. The clone's server log has no stack trace for the step.
- [ ] G3 No horizontal overflow at 1440 and 390 (public pages also at 320).
- [ ] G4 Copy:
  - no "NIFT";
  - no "→" in buttons;
  - no all-caps labels (computed `text-transform: uppercase` on labels);
  - no em dash in UI copy; no emoji;
  - no "undefined", "null", "NaN", "[object Object]", "Lorem" or "TODO" as words in visible text.
  - Bracketed placeholders ("[date]", "[Artisan name]") are allowed where the docs say so.
- [ ] G5 Every AI result:
  - shows the indigo notch mark and "Assistant";
  - ends with "Logged in this project's AI log";
  - changes nothing until the student confirms;
  - has an accept action and "Dismiss".
  - Writing help is marked "Draft" until edited.
  - AI actions use the dashed `assistant` button, never the primary button.
  - AI output never uses the serif insight style, tape yellow or status colors (DESIGN_SYSTEM.md "AI output", lines 239-262).
- [ ] G6 Keyboard: Tab reaches every control, with a visible focus ring. Sheets, dialogs and the drawer trap focus, close on Escape and return focus to their trigger.
- [ ] G7 axe: 0 serious or critical violations on each distinct state (idle, result, error, 390). Baseline at HEAD (round3/m8-axe-baseline.txt): 0 on 16 routes at two widths, except /studio/swatchbook image-redundant-alt (cards named "Upload" with img alt "Upload").
- [ ] G8 No secret reaches the browser. For each page, fetch the HTML and every `/_next/static/**.js` it loads, and test in code whether any of these appear:
  - a value from .env.local of GROQ_API_KEY, GEMINI_API_KEY, TAVILY_API_KEY, OPENALEX_API_KEY, NVIDIA_API_KEY, SUPABASE_SECRET_KEY or CLOUDINARY_API_SECRET;
  - the prefixes `gsk_`, `AIza`, `tvly-`.
  - The NEXT_PUBLIC_ values are public by design. Print found or not found only.
- [ ] G9 Public pages (`/[username]`, `/[username]/[project]`) never contain:
  - a Swatchbook item's `url`, `source_label`, `credit`, `licence` or `note`;
  - an AI output text, token counts, or provider or model names (groq, gemini, gpt-oss, flash);
  - an artisan without consent;
  - any Studio chrome.

  Search the whole HTML response, including the RSC flight data in the `<script>` tags, not only the visible text. `src/lib/data/public.ts` builds a `credit` (label and source href) on every PictureView "as data only", so a picture passed to a client component would carry it into the page. The seed's stage pictures have no `url`, so test with:
  - the research save of J35.5 (it lands in a stage with url, credit and licence) on a published project;
  - a shared link saved to a project.
- [ ] G10 Every save survives a reload, and its row is in the profile's notch.json (store.mjs).
- [ ] G11 Reduced motion: GSAP pages show their final states (landing, public portfolio reveals).
- [ ] G12 Spot check on each new tool page:
  - status colors (success, warning, error) appear only on check results;
  - tape yellow only on progress and measurement;
  - mono only for data.
- [ ] G13 On phones, controls on new pages have 44 px hit areas (spot check with `getBoundingClientRect` on buttons without the `touch-target` class).

## 3. Journeys
Ids are stable: report "J12.4 FAIL(HIGH) ...". "Reload" means reload and check the same state. "Cross" lists what must change on other pages. "Fail" lists failure states to try. "Personas" notes where Aditi (Textile design, 8 stages) and Kabir (Fashion design, 9 stages) differ. "390" is the phone check.

### J00 The user's live store on :3000 (read only, after the polish builder's cleanup)
- [ ] J00.1 GET these pages with each persona cookie; all return 200: /, /studio, /studio/workbench, /studio/swatchbook, /aditirao, /kabirmenon, /aditirao/monsoon-reworked-in-khadi.
- [ ] J00.2 The cleanup happened. Read `.data/notch.json` with node; never write. Expected:
  - no project titled "Test PDF without pictures" (id ends 700f594a8d91) or "Test M5 builder B uploads" (428a990926e6);
  - no other "Test ..." rows from agents;
  - the agents' test motion ads are gone from `generated_assets` (13 rows on 2026-10-03);
  - the seed projects and the user's own rows are still there.
- [ ] J00.3 A backup copy taken before the cleanup exists in `.data/` and still contains those two projects.
- [ ] J00.4 The store's version equals SEED_VERSION, and the dev log has no StoreVersionError.

### J01 Landing page `/` (docs/mockups/landing.html, docs/LANDING.md "Done when")
- [ ] J01.1 At 1440 and 390: loads, G1, G3; section anchors scroll (Lenis); the hero sews on scroll.
- [ ] J01.2 The footer theme toggle switches dark and light and survives reload (saved on the device). Hang tags stay manila in dark.
- [ ] J01.3 "Start your portfolio" (nav and hero) scrolls to the closing call to action; its button goes to /login.
- [ ] J01.4 Leaving to /login removes Lenis and the pins; Back restores them (as scratchpad/steps-route.json did).
- [ ] J01.5 Reduced motion: no pinning or scrubbing, final states shown. JavaScript off: all copy and buttons visible after 4 s.
- [ ] J01.6 390: the tags are a scroll-snap row along the thread; the repeat switcher fits on one line.

### J02 Log in `/login`
- [ ] J02.1 The landing page's main call to action lands here. PASS only if the page gives a working next step into the prototype (for example "Try the Studio" to /onboarding, or a persona choice) and shows no developer scaffolding. At HEAD it renders PlaceholderPage: "Built in M4" and the full dev route index. That is a dead end for a visitor: FAIL(HIGH), gap GAP-3.
- [ ] J02.2 390: no overflow.

### J03 Onboarding `/onboarding` (Onboarding.dc.html:23-46; SCREENS §12)
- [ ] J03.1 At 390 and 1440:
  - "What do you study?" with the "Step 2 of 4" progress;
  - Fashion Design and Textile Design as large radio choices, each with "Your tools" ("Range planning, fittings, tech packs" / "Repeats, colorways, weaves, samples");
  - other branches listed as "Coming soon", not selectable.
- [ ] J03.2 Continue with nothing chosen: "Choose your branch to continue."
- [ ] J03.3 Choose Fashion Design, then Continue ("Setting up your Studio"): /studio opens as Kabir. The sidebar reads "Fashion design tools" (Range Planner, Fit Log, Tech pack builder), then "Shared tools"; the discipline and year sit under the logo.
- [ ] J03.4 Choose Textile Design: back to Aditi with "Textile tools". Reload: the choice sticks.
- [ ] J03.5 Keyboard: arrows move between the radios; Enter continues.

### J04 Development pages `/dev`, `/dev/persona`, `/dev/components`, `/dev/motion`
- [ ] J04.1 /dev lists the persona switch and "Reset data". On P0 only, "Reset to the seed":
  - asks "Every change made in the Studio is thrown away. Reset the data?";
  - then says "The data is back to the seed.";
  - and the Studio shows seed data.
- [ ] J04.2 /dev/persona?as=kabirmenon redirects to /studio as Kabir; ?as=nobody is 404.
- [ ] J04.3 /dev/components renders every section with no G1 problem, including the polish builder's new ones: PaletteTags, SaveToChoice, ItemDetails (Escape cancels), ShareSheet, ShareMessage, ShareSaved, the capture sheet, AdStage, DepthTile, RenderPanel, MirrorPreview, PdfExportButton. /dev/components/share-page renders. 390: no overflow.
- [ ] J04.4 /dev/motion renders.

### J05 Studio shell (StudioNav.dc.html:16-35; SCREENS §3)
- [ ] J05.1 Aditi's sidebar:
  - Studio pages: Today, Swatchbook, Workbench, Someday, Front Row, Calendar, Opportunities;
  - "Textile tools": Repeat Maker, Colorway Studio, Weave Draft Studio, Sample Log, Craft studies;
  - "Shared tools": Portfolio generator, 3D motion ads, Tech pack builder, Print Studio.
  - Every link returns 200, and the built tools open the real tool, not a coming-soon page. At HEAD all nine toolkit routes are 404 until the builders land.
- [ ] J05.2 Kabir's sidebar:
  - "Fashion design tools": Range Planner, Fit Log, Tech pack builder;
  - "Shared tools": Portfolio generator, 3D motion ads, Print Studio.
  - Per-project tools open his active project.
- [ ] J05.3 Active item: ink fill, paper text, a 3 px left bar in the project accent. Opening a project switches the accent.
- [ ] J05.4 Coming-soon pages: Someday, Calendar, Opportunities, Material library, Collaborators, Reel generator, Motif Tracer, Croqui library, Research boards, Line-up. Each one:
  - says what the page will do, and when it arrives where known;
  - leads back ("Back to Today" or "Back to the project").
  - Mock jury is no longer a coming-soon page once A1 lands.
- [ ] J05.5 Command menu:
  - Meta+K and Control+K open it; Escape closes it.
  - "Repeat" (Aditi) finds Repeat Maker with no "Coming soon" hint.
  - "Fabric" (Kabir) finds Fabric and trims.
  - "New project" opens the sheet; "Capture a reference" opens capture; "Open Monsoon..." opens it.
  - "rain" offers "Search Swatchbook for rain", which lands on /studio/swatchbook?q=rain with the search applied (it does not pick "Capture a reference").
  - Gibberish says "No pages, projects or actions match." above the Swatchbook search.
- [ ] J05.6 The capture button shows on Today, Swatchbook, Workbench and Front Row. It is absent on /studio/tools/*, /studio/samples, /studio/crafts and /studio/workbench/<id>/<tool>.
- [ ] J05.7 390:
  - a 56 px top bar (logo, a search button that opens the command menu, avatar);
  - a bottom tab bar: Today, Swatchbook, Workbench, Front Row, More;
  - More lists the other Studio pages and the branch tools;
  - the capture button sits above the tab bar and never covers the last row.

### J06 Today `/studio` (Studio.dc.html:23-113; SCREENS §4)
- [ ] J06.1 "Good morning|afternoon|evening, Aditi" matches the IST hour.
- [ ] J06.2 "On the workbench": at most 3 active projects. Each row has the color tile, name, "Stage N of M, <label>", the Tape and mono meta.
  - Clicking a row switches the accent and the palette strip.
  - "Open" or double-click opens the Workbench project.
  - A palette dot opens /studio/swatchbook?color=<hex>, already filtered.
- [ ] J06.3 Aditi's Front Row card: the insight's "Move it to the top" saves, toasts "Monsoon is first on your portfolio" with "View portfolio", and /aditirao lists Monsoon first after reload. The seed already has Monsoon first (sort_order 1) and new projects go last, so this only proves the action answers. There is no other control for portfolio order (LOW, GAP-12).
- [ ] J06.4 Kabir's card: "Share your portfolio link to start seeing who looks." Its copy action puts http://localhost:3100/kabirmenon on the clipboard and toasts "Link copied".
- [ ] J06.5 "Just saved to your Swatchbook": the latest 6 pictures with source captions ("From camera" and so on). After J08 the new picture is first.
- [ ] J06.6 Someday mini-list: after J07.7 tags an item Someday, its title shows here. At HEAD the list shows mock lines for Aditi, and "Ideas you save for later show here." for everyone else whatever they tag: FAIL(MEDIUM), gap GAP-6.
- [ ] J06.7 "Coming up": calendar entries and due dates, by date. After J31.5 confirms milestones, they appear here.
- [ ] J06.8 /studio?empty=1: "Start here" with Collect, Create, Publish; each button works.
- [ ] J06.9 390: panels stack, G3.
- Personas: Kabir sees empty-state lines where Aditi has demo activity (B0 acceptance).

### J07 Swatchbook `/studio/swatchbook` (Swatchbook.dc.html:25-110; SCREENS §5)
- [ ] J07.1 Grid and Cutting table switch (SegmentedControl "View"). Record whether the choice survives reload (LOW if not).
- [ ] J07.2 Filters: about 7 color dots named by palette names, tag chips, the count "N saved | M match", ?q= search, and combinations of these. No match says "Nothing you have saved matches these filters." with a way to clear.
- [ ] J07.3 Selecting a card opens the 340 px detail (a sheet below xl), with:
  - picture, title, "Saved from ...";
  - the source link for saved links (private);
  - note, "Tagged automatically", palette with mono names;
  - "Add to project", "Looks similar".
  - ?item=<id> opens it directly.
- [ ] J07.4 Pencil "Edit details": Title, "Describe the picture", Note. "Save details" says "Details saved"; reload keeps them; Escape cancels. A note item with no text says "Write the note first."
- [ ] J07.5 "Add to project": toast "Added to <project>" with "Open project". The project's references strip shows it after reload. Doing it again says "Already in <project>".
- [ ] J07.6 Drag a card onto a sidebar project ("Drop on a project"; the row says "Drop to add"): added, with the same toast; the references strip shows it.
- [ ] J07.7 "Add to project", then Someday: "Added to Someday"; the card gets a "Someday" tag; the Someday tag filter shows it.
- [ ] J07.8 Cutting table:
  - drag a card, reload, and it stays;
  - keyboard nudges with the arrows announce "Moved left" and so on, and persist;
  - zoom in and out work; the palette card moves.
- [ ] J07.9 Drop `photo.jpg` on the page: "Drop to save to your Swatchbook", then toast "Saved to Swatchbook" with palette names. Drop `note.txt`: "Only images can be saved here".
- [ ] J07.10 Pictures saved without a palette (links, shares) get palette chips after the Swatchbook opens; reload shows them.
- [ ] J07.11 "Import Pinterest boards" and "Get the browser extension" each explain they are coming soon (toasts), never silent.
- [ ] J07.12 After J35, a research save shows its credit and licence in the detail panel (how to credit it), and nowhere public.
- [ ] J07.13 A student can delete a saved item they no longer want, and it leaves its projects. No delete exists at HEAD (no edit, action or UI): FAIL(HIGH), gap GAP-7.
- [ ] J07.14 ?empty=1 shows the empty canvas line "Save your first reference. Drop images here, or share from Instagram on your phone."
- [ ] J07.15 390: two-column grid, details in a sheet, the filter row scrolls sideways, G3.

### J08 Capture sheet (capture button; MobileCapture.dc.html:39-48 for "Save to")
- [ ] J08.1 "Save to Notch" offers:
  - Take a photo, Upload an image, Paste a link, Write a note;
  - "Save to": Swatchbook only, each active project, Someday;
  - "Note, optional" with "What caught your eye?".
- [ ] J08.2 Upload `photo.jpg` to Swatchbook only: toast "Saved to Swatchbook" with palette names and "Open Swatchbook"; the card is first, with palette tags. Cross: it is first in Today's "Just saved".
- [ ] J08.3 Same with a project chosen: it is also on that project's references strip. With Someday: tagged Someday.
- [ ] J08.4 "Take a photo" has a capture file input. Uploading the fixture through it saves the same way (source camera, caption "From camera").
- [ ] J08.5 "Write a note" saves a note card; an empty note is refused with a sentence.
- [ ] J08.6 Refused files, with nothing saved (the count is unchanged after reload):
  - `huge.png`: "That image is over 15 MB. Save a smaller one."
  - `fake.jpg`: "Save a JPEG, PNG, WebP, GIF or AVIF image."
- [ ] J08.7 Offline, then upload: "That did not save. Try again." After going online and reloading there is no phantom card, and a retry works.
- [ ] J08.8 390: the sheet fits and scrolls; Save is reachable above the keyboard area.

### J09 Link capture (src/lib/saving.ts LINK_PROBLEM_TEXT)
- [ ] J09.1 https://en.wikipedia.org/wiki/Ajrakh: the picture is saved ("Saved to Swatchbook"); the detail shows the source link; the caption names the site.
- [ ] J09.2 https://example.com: the link is saved without a picture, with the notice "That page has no picture Notch can save. Add one yourself to keep it." and "Add the picture". Adding `motif.png` says "Added the picture in Swatchbook"; reload shows the picture.
- [ ] J09.3 "not a link": "That does not look like a link. Paste the full address."; nothing saved.
- [ ] J09.4 http://192.168.1.1/ and http://localhost:3100/: "Notch cannot open that address. Paste a link to a public page."; nothing saved.
- [ ] J09.5 https://nonexistent-host.invalid/: the link is kept, with "Notch could not reach that site. Add the picture yourself to keep it."
- [ ] J09.6 https://www.pinterest.com/pinterest/: "That is a Pinterest board or profile. Share a single pin to save its picture."
- [ ] J09.7 The text "Look at this https://example.com/page," saves https://example.com/page.

### J10 Share target (SCREENS §11; MobileCapture.dc.html:28-48)
- [ ] J10.1 GET /app.webmanifest: `share_target` posts multipart to /share-target/receive and accepts images, text and url; the icons return 200.
- [ ] J10.2 POST multipart to /share-target/receive.
  - Send fields `images` (files), `title`, `text` and `url` (src/lib/pwa.ts), with `photo.jpg`, `Sec-Fetch-Site: same-origin`, `Origin: http://localhost:3100` and the persona cookie.
  - Expect a 303 to /share-target?item=<id>.
  - The page shows the saved item, the "Tagged for you" palette, "Save to" (Swatchbook only, projects, Someday), a note field and "Done".
  - Done files it (project or Someday) and adds the note; a reload of the Swatchbook shows it there.
- [ ] J10.3 POST text with a link: the link's picture is saved. Text only: a note.
- [ ] J10.4 POST with `Origin: https://evil.example` and `Sec-Fetch-Site: cross-site`: 403 "Notch takes shares from its own app only."; nothing saved.
- [ ] J10.5 POST `huge.png` plus a link: the page says why the picture was refused and keeps the link. An empty POST shows the "Nothing saved" sheet.
- [ ] J10.6 /share-target?item=<a well-formed id that is not the student's>: "That share is not in your Swatchbook."
- [ ] J10.7 390: the bottom sheet over the night page, G3.

### J11 Workbench list and New project (Workbench.dc.html; SCREENS §6)
- [ ] J11.1 /studio/workbench lists projects with "Published" tags and "N% done".
- [ ] J11.2 "New project" (and ?new=1) opens the sheet with "Project name" and a color choice.
  - An empty name says "Give the project a name."
  - Create shows "Creating project", then the project page and the toast "Project created".
- [ ] J11.3 Personas, each with the Brief current:
  - Aditi's new project has the 8 Textile stages: Brief; Research and craft study; Mood and color; Motif development; Repeats, colorways and weaves; Sampling; Application; Final collection.
  - Kabir's has the 9 Fashion stages: Brief; Research; Concept and mood; Ideation sketches; Range plan; Fabric and trims; Pattern, toile and fit; Tech pack; Final looks.
- [ ] J11.4 Cross: the project shows in Today (if among the 3 newest active), the sidebar drop list, the command menu ("Open ..."), the generator and motion-ad project switchers, and the toolkit project pickers (Repeat Maker for Aditi; Range Planner, Fit Log and Fabric and trims for Kabir). It is not on public pages.
- [ ] J11.5 Two projects with the same name both work and publish to distinct URLs.
- [ ] J11.6 A 201-character name is refused with a sentence (or trimmed with a notice). Creating offline shows an error, and there is no project after reload.

### J12 Workbench project page (Workbench.dc.html:26-96; Assistant.dc.html:29-51 for 8 stages)
- [ ] J12.1 Rename with the pencil ("Rename project"): Enter saves, Escape cancels, an empty name is refused. Reload keeps it; Today, the sidebar and the command menu show the new title.
- [ ] J12.2 Stage track: one column per stage (8 or 9); arrow keys move the selection. The Tape is (done stages + current checklist share) / non-skipped stages.
- [ ] J12.3 "Still needed" checklist: a tick moves the Tape at once and survives reload; Today's row and the Workbench list percent follow.
- [ ] J12.4 "Mark stage done" and "Mark as not done": the status labels and the Tape update and persist; the current stage moves on.
- [ ] J12.5 Brief: typing shows "Saving", then "Saved"; reload keeps it.
- [ ] J12.6 Picture stages: "Upload images" shows tiles at once and keeps them after reload; a refused file is named in a toast. On the final stage the first picture is the hero.
- [ ] J12.7 Tech pack stage (Kabir: Tech pack; Aditi: Application): the flat preview with "Open in tech pack builder", or "Start a tech pack". Both open the builder for this project.
- [ ] J12.8 Each stage panel links the tools its template names. SCREENS §6 and the §13 rules say tools outside the sidebar are "reached from their stage". Built tools open with this project; unbuilt ones open their coming-soon page. At HEAD StagePanel renders no tool links (WorkbenchStageView.tools is unused): FAIL(HIGH), gap GAP-1.
- [ ] J12.9 Stage notes: every stage that offers "Add to stage notes" (J32, J33, J35) shows that text in the Workbench and lets the student edit or remove it. At HEAD only the Brief's body is editable. Other stages show their body as the hint line, yet the public page prints it as chapter text: FAIL(HIGH) once anything writes there, gap GAP-2.
- [ ] J12.10 The references strip shows items added from the Swatchbook, capture, the generator and research.
- [ ] J12.11 Right column:
  - "Made from this project" (J14).
  - "Materials" lists the project's real fabrics and trims (J29), with a way to the tracker. At HEAD it shows mock rows from studioMock and a sentence with no link: FAIL(MEDIUM), gap GAP-5.
  - "Collaborators" links to its coming-soon page.
- [ ] J12.12 Project color, due date, description and planned looks can be edited (M6; the due date drives Today and the brief decoder). Not possible at HEAD: FAIL(MEDIUM), gap GAP-8.
- [ ] J12.13 Slow save: with `latency:4000`, tick an item, then click "Today" in the sidebar. Today shows within 1.5 s; back on the project, the tick is saved.
- [ ] J12.14 An offline tick reverts with "That did not save. Try again."
- [ ] J12.15 390: the track scrolls sideways with snapping; the panel and right column stack; G3.
- [ ] J12.16 A finished (archived) project's tech pack stage: "Open in tech pack builder" opens the builder. At HEAD it 404s; techPackView reads active projects only (checked on ...0204 by the M6 scoper): FAIL(HIGH).
- [ ] J12.17 A new project gets a palette once pictures land on its mood stage (or the student can set one), so the mood board chapter, Today's strip and the public palette appear. At HEAD a new project's palette stays [] forever (M6 scoper): FAIL(MEDIUM).
- [ ] J12.18 Stage edits, if N1 is built this round: rename, skip and bring back, move, add and remove a custom stage. Each persists, and the Tape and the public chapters follow. A skipped stage's panel offers a way back (at HEAD it is a dead end). Not built: NA (N1 scope).

### J13 Publish and unpublish (SCREENS §6; Portfolio.dc.html)
- [ ] J13.1 Kolam (no brief body, no final look): "Publish to portfolio" shows "Add a brief and a final look before you publish." with "Go to Brief" and "Go to <final label>" buttons that select those stages.
- [ ] J13.2 Write a brief, upload a final look, publish:
  - toast "Published" with "View page";
  - /aditirao/<slug> is 200 signed out (no cookie), and the hero is the final look;
  - chapters appear only for stages with content, numbered 01 to N with the template labels;
  - /aditirao lists it, and the other project pages' "More work" includes it.
- [ ] J13.3 Edit the brief, then "Update portfolio page": toast "Portfolio page updated"; the public page shows the change.
- [ ] J13.4 "Publishing options", then "Unpublish": toast "Unpublished".
  - The public page is 404.
  - The project leaves /aditirao and "More work".
  - The button reads "Publish to portfolio" again.
- [ ] J13.5 "Preview portfolio page" on an unpublished project in progress opens the generator for it. On a finished unpublished project it toasts "Previewing a finished project is coming soon" (LOW, gap GAP-11).
- [ ] J13.6 Offline publish: an error toast; the state is unchanged after reload.
- Personas: Kabir's new project publishes with 9 Fashion chapters.

### J14 "Made from this project" (Workbench.dc.html:83-86)
- [ ] J14.1 After J17, a row "<text>, Reel <n> s" with "Ready" links to the video file.
- [ ] J14.2 Remove asks first ("Its video file is deleted too. This cannot be undone.").
  - Keep cancels.
  - Remove deletes the row ("Removed ..."); reload confirms; a GET of the old /api/files/... URL is 404.
  - The portfolio PDF row has no Remove.
- [ ] J14.3 With nothing made: "Nothing yet. Make a motion ad or a portfolio PDF from this project.", and both links open the tools with this project.

### J15 Tech pack builder `/studio/tools/tech-pack/<projectId>` (TechPack.dc.html:31-81; SCREENS §10)
- [ ] J15.1 Monsoon:
  - rename the look with the pencil;
  - tabs Flats and measurements, Bill of materials;
  - Construction, Print placement and Colorways show coming-soon panels;
  - "Share with a factory" toasts "Sharing with a factory is coming soon".
- [ ] J15.2 Flats: "Add a callout" places the next letter; dragging moves it; Delete removes it. "Replace flat" toasts "Uploading your own flats is coming soon".
- [ ] J15.3 Measurements:
  - edit a cell (decimal); add and remove a size and a point of measure; tolerance;
  - "Grading +N" grades the girth rows ("Graded N girth rows from size M");
  - with an empty sample size: "Nothing to grade yet".
- [ ] J15.4 BOM: add and remove rows.
- [ ] J15.5 Autosave shows "Saving", then "Saved"; reload keeps every edit. Offline shows "Not saved", and it saves once online.
- [ ] J15.6 "Export tech pack PDF": "Making PDF", then a .pdf download over 10 KB and the toast "Downloaded <file>". The PDF text contains the look name and an edited measurement.
- [ ] J15.7 Kolam (no tech pack): the empty state's "Start a tech pack" creates one; it persists.
- [ ] J15.8 Cross: the published Monsoon page's tech pack chapter shows the edited measurement.
- [ ] J15.9 Kabir: the BOM can take the project's fabrics and trims (BRANCH_AI_PLAN §5.7, SCREENS §24). Not possible at HEAD: FAIL(MEDIUM), gap GAP-9.
- [ ] J15.10 390: tables scroll inside their box; page G3.

### J16 Portfolio generator `/studio/tools/portfolio-generator` (Generator.dc.html:24-61; SCREENS §8)
- [ ] J16.1 Project switcher and ?project=. The 8 templates (Editorial, Atelier, Monochrome, Zine, Runway, Archive, Swiss, Craft) sit in two columns; the selected one has the 2 px indigo border and a description line; arrow keys move. Choosing Zine survives reload.
- [ ] J16.2 "Add photos or sketches" adds tiles, which reach the Swatchbook and the references strip. "Palette pulled from your images." shows. "Backgrounds are removed when you export." is gone (polish).
- [ ] J16.3 "Export PDF": a .pdf download in the template's look, with the toast "Downloaded ...". A project with no pictures says so in the toast.
- [ ] J16.4 "Publish web portfolio": "Published" with "View page". A missing brief or final look gives the error with "Open Workbench".
- [ ] J16.5 The public project page uses the chosen template (SCREENS §8; M7 open item). At HEAD it ignores `project.template`; only the PDF uses it: FAIL(MEDIUM), gap GAP-4.
- [ ] J16.6 390: usable, G3.

### J17 3D motion ad `/studio/tools/motion-ad` (MotionAd.dc.html:26-91; SCREENS §9)
- [ ] J17.1 "Reel from lookbook" shows its coming-soon panel with a link to the reel page.
- [ ] J17.2 With no photo, the render button explains "Choose a photo first: the ad is made from it."
- [ ] J17.3 Upload `photo.jpg`, or pick a stored photo. Expect, in order:
  - "Downloading the depth model, N MB, once..." (or "Loading the depth model");
  - "Finding the depth in your photo...";
  - the depth tile with "Lighter means closer...";
  - the preview plays, and Pause and Play work.
- [ ] J17.4 Each control changes the preview: camera move (Orbit, Push in, Float, Drift), depth strength, text on the ad, length (6, 10, 15 s), format (Reel, Story, Square), the Notch credit checkbox.
- [ ] J17.5 Render at 6 s: Tape progress "Rendering the video...", then "Your video is ready and saved to <project>." with a download. The file is WebM or MP4 and over 50 KB.
- [ ] J17.6 Cross: the J14.1 row appears on the Workbench.
- [ ] J17.7 "Stop rendering" mid-way: nothing is saved.
- [ ] J17.8 Offline at save time: "Your video is ready but not saved to the project. ...", with a way to save again or download.
- [ ] J17.9 390: settings in a bottom sheet, the preview on top.

### J18 Front Row `/studio/front-row` (FrontRow.dc.html:25-92; SCREENS §7)
- [ ] J18.1 Aditi: 7 days, 30 days and Season change the chart and the numbers. The insight action ("Reorder portfolio") must really reorder, as J06.3. At HEAD it only toasts (M8 scoper): FAIL(HIGH). The analytics themselves are mock until M8: note, not a fail.
- [ ] J18.2 Kabir and ?empty=1: "Your first views will show up here after you publish and share your link", with a copy-link button (clipboard, "Link copied").
- [ ] J18.3 390: the charts fit, G3.

### J19 Public portfolio `/[username]` (Portfolio.dc.html:21-123; MobilePortfolio.dc.html:21-44)
- [ ] J19.1 /aditirao: name, bio, Work, About, Download PDF, and Get in touch only when contact details exist. Published projects appear in sort order. The only branding is "Made with Notch".
- [ ] J19.2 /rheadsouza is dark; /meeraiyer renders; /nobody-here is 404.
- [ ] J19.3 "Download PDF" opens the print dialog with no error.
- [ ] J19.4 390 and 320: the mobile layout, with the sticky bottom bar "Save PDF" (and "Get in touch" when there is contact); G3, G9, G11.
- [ ] J19.5 If view events are recorded this round (M8):
  - a visit adds one `events` row with the `?ref=` source, and no raw IP;
  - the audit's own headless visits (user agent HeadlessChrome) are not counted;
  - Front Row then reads real numbers.
  - Not built: NA (M8 scope).

### J20 Public project page `/[username]/[project]`
- [ ] J20.1 Monsoon:
  - hero, title, description;
  - the chapter nav with the Textile labels numbered 01 to N, sticky, with the active chapter's 3 px indigo bar following the scroll;
  - mood board palette chips with mono names;
  - the tech pack chapter with the flat and a mono measurement table;
  - "More work".
- [ ] J20.2 A picture given alt text in J07.4 is read out by it (img alt).
- [ ] J20.3 Kabir's Indigo workwear shows the Fashion chapters.
- [ ] J20.4 "How AI was used" appears only as J36 describes.
- [ ] J20.5 A craft study added as a chapter (J26.7) shows, with consented artisans only.
- [ ] J20.6 A Fit Log shown as a "Development" chapter (J28.4) shows.
- [ ] J20.7 An unpublished slug is 404; G9 holds on every project page; at 390 the chapter chips scroll sideways.
- [ ] J20.8 A brief or stage text written in paragraphs keeps its paragraphs on the public page. At HEAD Chapter.tsx renders the body as one <p>: FAIL(LOW).

### J21 Repeat Maker `/studio/tools/repeat-maker` (RepeatMaker.dc.html:25-110, logic 113-162; SCREENS §15; BRANCH_AI_PLAN §4.1, §6.1)
- [ ] J21.1 Aditi opens on the Bagru demo repeat, with the context line "Monsoon, reworked in khadi | Stage 5, Repeats, colorways and weaves" and the buttons "Make colorways" and "Export for printing".
- [ ] J21.2 Motif:
  - "Replace motif" works from an upload (`tile-seamless.png`) and from a Swatchbook item;
  - background swatches;
  - "Show tile lines".
- [ ] J21.3 Layouts: Straight, Half-drop, Brick, Mirror, and Custom (drop % and step %).
  - Controls for scale, rotation, spacing, tile width and height in cm, DPI (default 300), fabric width.
  - The preview is at least 3 x 3 tiles.
  - The mono line "Repeat tile 28 x 28 cm | Half-drop" follows the settings.
- [ ] J21.4 The print check runs on every change:
  - `tile-broken.png` gives a "Seamless edges" error, and the mismatched edge is outlined in the preview;
  - `tile-lowres.png` at 28 cm gives a resolution error (under 150 DPI), with a warning band at 150 to 299;
  - a partial tile over 2% of the fabric width warns;
  - `tile.jpg` warns on format;
  - the summary is computed ("Ready to print" or "N things to fix: ...").
- [ ] J21.5 Export:
  - PNG and TIFF at the DPI download with pixel size = tile cm / 2.54 x DPI;
  - a "tile only" file;
  - SVG when the motif is vector (if offered);
  - exports with an error are refused, with the reason.
- [ ] J21.6 Save writes a `repeats` row and an output item. Reload restores the layout and size. The item shows in the Swatchbook and on the project's "Repeats, colorways and weaves" stage.
- [ ] J21.7 "Make colorways" opens Colorway Studio with this print. "Export for printing" opens Print Studio on the fabric sample preset with this file.
- [ ] J21.8 Refused input (a tile of 0 cm or over 500 cm, DPI over 1200): a sentence, no save.
- [ ] J21.9 Kabir (URL only): a clear state with a way out; no 500.
- [ ] J21.10 390: settings in a sheet, the preview on top, G3.

### J22 Print Studio `/studio/tools/print-studio` (PrintStudio.dc.html:25-90, logic 92-125; SCREENS §26)
- [ ] J22.1 "What are you printing?" lists Fabric sample, A3 jury board, A2 display board, A4 portfolio, Tech pack, Spec sheet and Colorway sheet, each with mono size meta.
- [ ] J22.2 Pick a file (a project item, a repeat output, or an upload).
  - Fabric runs the seven fabric checks.
  - Paper presets (and the colorway sheet) run the four paper checks.
  - Every check has a level (error, warning, info or ok) in plain words, and the summary is computed.
- [ ] J22.3 One-click fixes where offered: "Add 3 mm bleed for me" turns the bleed check ok.
- [ ] J22.4 Errors block "Download files", with the reason; warnings do not.
- [ ] J22.5 "Download files" downloads the export (PDF and TIFF arrive as attachments) and writes a `print_exports` row with the preflight snapshot.
- [ ] J22.6 "Send to a print partner":
  - "Print partners in Chennai" lists only the bracketed placeholders ("[Digital textile printer]"), with no "NIFT";
  - the prefilled message names the size, fabric, quantity and the student;
  - the WhatsApp (wa.me with text) and email (mailto) links open;
  - each send writes a new `print_exports` row, with `partner_id` null for a placeholder.
- [ ] J22.7 Kabir: it works for his files (Print Studio is shared). 390: G3.

### J23 Colorway Studio `/studio/tools/colorways` (Colorways.dc.html:25-80, logic 87-117; SCREENS §16)
- [ ] J23.1 Opens on the Laterite demo, with a header context like "Bagru flower, half-drop, 32 cm"; the print comes from the Repeat Maker or an upload.
- [ ] J23.2 N colors (default 6, 2 to 16) are listed with names and mono hex. "Palette source" (Swatchbook, project, manual) changes the targets.
- [ ] J23.3 6 to 8 colorways. Selecting one fills "Selected" with mapping rows; Lock works per color; "Regenerate unlocked" keeps the locked colors.
- [ ] J23.4 "Export colorway sheet (A3)" downloads with names and hex; single files download.
- [ ] J23.5 "Save to project" writes a `colorways` row and an output item (Swatchbook and the develop stage); reload shows it saved. "Back to Repeat Maker" works.
- [ ] J23.6 If "Suggest palettes from my project references" is offered: Assistant label, logged as "Palette suggestions", counts one action (budget: 1 call).
- [ ] J23.7 Kabir (URL only): a clear state. 390: G3.

### J24 Sample Log `/studio/samples` (SampleLog.dc.html:30-75; SCREENS §17)
- [ ] J24.1 A grid of samples (photo, technique, fibre, mono GSM and yarn count), a computed count "N samples", and filters by technique, fibre, color and project.
- [ ] J24.2 A sample opens its detail: title, "Monsoon ... | Sampling stage", spec rows, recipe table, wash test, notes, tags.
- [ ] J24.3 "Log a sample" takes photos, technique (7), fibre, yarn count, GSM, dye, recipe rows, mordant, wash test, notes, tags, and project and stage. It saves, survives reload, can be edited, and deletes with a confirm.
- [ ] J24.4 GSM "-5" or "abc", or no technique: a sentence, no save.
- [ ] J24.5 Kabir: it works or explains. 390: two columns, the form in a sheet, G3.

### J25 Weave Draft Studio `/studio/tools/weave-studio` (WeaveStudio.dc.html:27-95, logic 101-157; SCREENS §18)
- [ ] J25.1 Library: plain, 2/1 twill, 2/2 twill, 3/1 twill, 5-end satin, 8-end satin, basket, basic dobby. Picking one redraws the grids.
- [ ] J25.2 Clicking threading, tie-up and treadling cells updates the drawdown at once. Also: shaft (up to 8) and treadle (up to 10) steppers, warp and weft color sequences, EPI and PPI.
- [ ] J25.3 "Longest float: N threads", with the warning over 7.
- [ ] J25.4 "Save draft" writes a `weave_drafts` row; reload restores it with its name.
- [ ] J25.5 Exports:
  - "Export PNG" (drawdown and full draft) downloads PNGs.
  - "Export WIF for loom software" downloads a .wif starting "[WIF]", whose THREADING, TIEUP and TREADLING match the grid.
- [ ] J25.6 "Save to Sample Log": a woven sample appears in the Sample Log, linked to the project.
- [ ] J25.7 A 9th shaft is refused or clamped, with a sentence. Kabir: a clear state. 390: G3.

### J26 Craft studies `/studio/crafts` and `/studio/crafts/<id>` (CraftDoc.dc.html:29-66; SCREENS §19)
- [ ] J26.1 The list shows the Dabu study; a new study can be started for a project.
- [ ] J26.2 The header "Dabu mud-resist printing, Bagru" with its context line; "Add to portfolio as a chapter" and "Add a step"; tabs Process, Artisans, Tools and materials, Motifs, Design interventions.
- [ ] J26.3 The placeholders "[Artisan name]", "[as told by the artisan]" and "[date]" stay until the student writes over them.
- [ ] J26.4 Artisans: add "Audit Consented" (consent yes) and "Audit Unconsented" (consent no). The note "Artisans without recorded consent are never shown on your public portfolio." sits by the consent field. The toggles persist.
- [ ] J26.5 Steps with photos and notes can be reordered and persist. Motifs take an image, a name and the meaning as told. "Trace a motif for your own work" goes somewhere real (the Repeat Maker or the Motif Tracer page).
- [ ] J26.6 A 121-character region: "Shorten the region to 120 characters or fewer."
- [ ] J26.7 "Add to portfolio as a chapter" on a published project: the public page shows the chapter with "Audit Consented", and never "Audit Unconsented" (G9). Placeholders left in are flagged before it goes public.
- [ ] J26.8 Any Assistant help here never fills in motif meanings or process details.
- [ ] J26.9 Kabir: a clear state. 390: G3.

### J27 Range Planner `/studio/workbench/<id>/range` (RangePlanner.dc.html:26-75, logic 79-126; SCREENS §23)
- [ ] J27.1 Kabir's Indigo workwear: the context "Indigo workwear, zero waste | Stage 5, Range plan"; 6 looks by Top, Bottom, Dress, Outerwear, Accessory.
- [ ] J27.2 A cell takes:
  - a sketch from the Ideation stage;
  - a category;
  - a length (crop, hip, knee, midi, ankle, floor);
  - a color from the project palette;
  - a fabric from Fabric and trims.
- [ ] J27.3 The summary strip is computed:
  - length counts, with a dominance flag;
  - color shares, with "dominates" over 70%;
  - piece counts, with gaps ("No outerwear in looks 1 to 3").
- [ ] J27.4 Looks can be added, moved and removed.
  - Removing a look with fittings says "Look 4 has fittings logged. Delete them with the look, or keep the look."
  - Saving survives reload.
  - The Fit Log follows the renumbering.
- [ ] J27.5 "Make line-up" opens the Line-up coming-soon page for this project (not nothing).
- [ ] J27.6 The Range Critic button either runs live or is absent or plainly explained. A button that does nothing: FAIL(HIGH), risk GAP-10. Live means (budget 1 call):
  - the Assistant label and "Read your N looks ...";
  - observations with "Add to stage notes" and "Dismiss";
  - "Logged in this project's AI log".
- [ ] J27.7 Aditi on /studio/workbench/<monsoon>/range: a clear state, no 500. 390: G3.

### J28 Fit Log `/studio/workbench/<id>/fit` (FitLog.dc.html:25-81, logic 87-108; SCREENS §25)
- [ ] J28.1 Kabir: the looks list; Look 4, chore coat, with fits 1 and 2. "Log fitting 3" opens a form (date, front, side and back photos, issues, changes, next steps); it saves and survives reload.
- [ ] J28.2 "Compare fit 1 with" shows fit 2 side by side.
- [ ] J28.3 A missing or invalid date gives a sentence. A fitting can be deleted.
- [ ] J28.4 "This log can appear on your portfolio as a Development chapter...": the student can turn it on, and the published page then shows it (J20.6). Copy that promises it with no way to do it: FAIL(MEDIUM), risk GAP-10.
- [ ] J28.5 Aditi (URL): a clear state. 390: G3.

### J29 Fabric and trims `/studio/workbench/<id>/materials` (SCREENS §24, no mockup; DESIGN_SYSTEM)
- [ ] J29.1 Kabir's table:
  - columns: kind, name, swatch, supplier, city, price per unit, unit (m, piece, card), quantity per look, total quantity, total cost (mono);
  - totals per look and for the collection, computed.
- [ ] J29.2 Rows can be added, edited and deleted, and persist. Deleting a fabric used in the range leaves the cell's fabric name.
- [ ] J29.3 It is reachable from the command menu ("Fabric and trims") and from the Fabric and trims stage (J12.8). 390: G3.

### J30 Assistant drawer (Assistant.dc.html:83-115; SCREENS §13; BRANCH_AI_PLAN §7.5)
- [ ] J30.1 Each stage with capabilities has an "Assistant" button. The drawer is 380 px on the right at 1440, and a bottom sheet at 390. Escape closes it, and focus returns.
- [ ] J30.2 Header: the notch mark, "Assistant", and the mono "N of 100 left this month" (fresh store: 100 of 100). The number matches `aiAllowance` from the store after every action.
- [ ] J30.3 Capability matrix: pills, each with a one-line plain description.
  - Aditi:
    - Brief: Decode brief.
    - Research and craft study: Research (and Find themes).
    - Mood and color: provocations, Writing help.
    - Motif development: provocations.
    - Repeats, colorways and weaves: technical checker.
    - Sampling, Application: none.
    - Final collection: Writing help, Mock jury.
  - Kabir:
    - Brief: Decode brief.
    - Research: Research.
    - Concept and mood: provocations, Writing help.
    - Ideation sketches: provocations.
    - Range plan: range critic.
    - Fabric and trims; Pattern, toile and fit: none.
    - Tech pack: technical checker.
    - Final looks: Writing help, Mock jury.
  - Every pill shown must work end to end. A capability with no route must not show as a live pill (risk GAP-10). Stages with none show no button, or a quiet line.
- [ ] J30.4 States:
  - "Working on it" (a plain line; no Tape, except research's real progress);
  - result;
  - "That did not work. Try again." with a retry;
  - allowance used up, with the reset date;
  - off.
  - Never a spinner over 60 s.
- [ ] J30.5 G5 holds on every result; results can be dismissed.

### J31 Brief decoder (budget: 2 calls)
- [ ] J31.1 Kolam (empty brief): Decode says it needs the brief first (needs_input, e.g. "Add a little more to this stage first."); nothing counted.
- [ ] J31.2 Monsoon with the TD fixture brief and jury date 2026-10-14. After "Working on it", the result shows:
  - Deliverables, Constraints, Requirements;
  - "Ask your faculty" with "Copy questions" (the clipboard holds them);
  - "Plan back from the jury", with milestones dated on or before the jury date;
  - "Add milestones and checklists", and "Nothing is added until you confirm".
- [ ] J31.3 The allowance drops by one. A new `ai_actions` row has capability brief_decoder, stage brief, status ok, counted true, and a summary like "Brief decoded into 3 deliverables, ...".
- [ ] J31.4 Decoding again, unchanged, gives the same result from cache; the allowance is unchanged and there is no new row.
- [ ] J31.5 "Add milestones and checklists":
  - the items land in the stage checklists and the calendar;
  - Today's "Coming up" lists the milestones (J06.7);
  - `applied_at` is set;
  - reload keeps all of it.
  - This needs calendar and checklist edits in the store files: risk GAP-10.
- [ ] J31.6 Dismiss removes the card and adds nothing.
- [ ] J31.7 Kabir with the FD fixture brief and no due date: the milestones are relative (weeks), or it asks for the jury date. It never invents a date.

### J32 Writing help (budget: 1 call)
- [ ] J32.1 Aditi, Mood and color: choose a target (concept note, design statement, caption, bio) and a tone. The draft says what it was based on and is marked as a draft.
- [ ] J32.2 "Add to stage notes" puts it where the student can see and edit it (J12.9), with the Assistant label. Reload keeps it; the AI log has the row.
- [ ] J32.3 With no notes to work from: a needs-input sentence; nothing counted.

### J33 Provocations, technical checker, range critic (whatever is offered; budget: 1 call each)
- [ ] J33.1 Provocations (Mood and color): 5 to 8 items, each typed question, constraint, combination or reversal, and grounded in item ids that exist. Never a design, or a garment description presented as one.
- [ ] J33.2 Technical checker (Kabir's Tech pack; Aditi's Repeats stage): deterministic checks are shown first, then AI issues with severity, location, finding and a suggested fix.
- [ ] J33.3 Range critic: see J27.6.

### J34 Mock jury `/studio/workbench/<id>/mock-jury` (MockJury.dc.html:25-56; SCREENS §27; budget: 2 calls)
- [ ] J34.1 Reached from the Final stage's drawer; the page is no longer a coming-soon page.
- [ ] J34.2 Questions:
  - 8 to 12 from the project, easiest first, numbered on the left with levels (Warm-up, Core, Hard);
  - "Question N of M | level";
  - "What does a good answer cover?" and "Hide what a good answer covers".
- [ ] J34.3 "Your answer" and "Get feedback" (an empty answer: disabled, or a sentence). Feedback reads "Strong ... Missing ..." with the Assistant label. "Next question" moves on.
- [ ] J34.4 One counted action for the session ("Mock jury, N questions" in the AI log); feedback does not count again.
- [ ] J34.5 Reload: the same questions come back without a new action (allowance unchanged). Typed answers are kept across question switches; losing them across a reload is LOW.
- [ ] J34.6 390: the questions list collapses or scrolls, G3.

### J35 Research agent and save to Swatchbook (judge.md §1, §5, §6; budget: 3 model calls, at most 2 Tavily searches)
- [ ] J35.1 Aditi, Research and craft study, drawer "Research":
  - the field "Ask about a craft, technique, designer or period";
  - scope chips All, Objects, Images, Read, Watch, Places;
  - two suggestions;
  - "Searches museums, archives, papers and Notch's craft list".
- [ ] J35.2 Ask "Ajrakh block printing: objects with dates and makers". Expect, in order:
  - "Planning the search" and the "Looking for" chips;
  - per-source lines with a small Tape;
  - cards within about 5 s;
  - "Reading N pages";
  - "Writing the answer from N passages".
- [ ] J35.3 Done:
  - claims with numbered source chips (a chip shows the quote, publisher, licence and checked date);
  - Themes;
  - "No reliable source found for: ..." with "Copy questions";
  - Look closer prompts;
  - "Go and see" places (Chennai first) with checked dates;
  - the top cards and "See all N resources";
  - "Add answer to stage notes";
  - "Logged in this project's AI log".
- [ ] J35.4 Cards:
  - kind chip, title, mono date, place, accession;
  - maker, or "Maker not recorded";
  - source and licence labels ("Design © its maker" on garments);
  - Save and Open.
  - Links carry rel="noopener noreferrer nofollow"; images use referrerpolicy no-referrer.
- [ ] J35.5 Save a card:
  - toast "Saved to Research and craft study" with Undo;
  - the card says "In your Swatchbook";
  - the Swatchbook has it (source research, credit, licence; note, alt text and tags left empty);
  - the stage shows it, and Today's "Just saved" does if it is a picture;
  - reload keeps "In your Swatchbook".
- [ ] J35.6 Undo removes the item from the Swatchbook and the stage. This needs an item delete (risk GAP-7 and GAP-10).
- [ ] J35.7 Stop during a run: "Stopped. Nothing was counted."; the allowance is unchanged.
- [ ] J35.8 Reload mid-run: the run resumes from its snapshot and finishes.
- [ ] J35.9 A second run while one is in flight is refused with the busy sentence.
- [ ] J35.10 Gibberish "zzqxv blorft": "Nothing found in N sources for '...'" with "Copy question for faculty"; not counted.
- [ ] J35.11 Sources:
  - missing optional keys (YouTube, Europeana, Openverse) are skipped silently; no error line names them;
  - OpenAlex is not queried even though OPENALEX_API_KEY is set (the user's call, DECISIONS.md "Budget update": OFF); the run's `sources_status` shows it off or absent;
  - papers come from Crossref with the project URL as contact, never an email address.
- [ ] J35.12 Public pages never show the research credit or licence (G9), even when the saved picture sits in a published stage.
- [ ] J35.13 Kabir, Research stage: the same flow works. Run it only if the budget allows; else NA.
- [ ] J35.14 390: the drawer sheet scrolls; cards sit in two columns, G3.

### J36 AI log and "How AI was used" (Assistant.dc.html:34-37, 67-81, rows 132-139; SCREENS §14)
- [ ] J36.1 The project page has "Stages" and "AI log" tabs. The log reads:
  - "How AI was used";
  - "Show on my portfolio" (on by default);
  - "Every time the Assistant helps on this project, it's recorded here. Faculty and recruiters can see exactly what was yours."
- [ ] J36.2 Rows, newest first: the mono date, the capability (sentence case, from one registry), the one-line summary and the stage label. Before any action: an empty-state line, not a blank panel.
- [ ] J36.3 A published project with the switch on: the public page ends with "How AI was used", with summaries grouped by stage. No outputs, no token counts, no model or provider names (G9).
- [ ] J36.4 Switch off: it survives reload, and the public section disappears. On again: it returns.
- [ ] J36.5 Failed actions and cache hits do not add misleading rows; `counted` matches the allowance.
- [ ] J36.6 A project created in J11 has "Show on my portfolio" on by default (DATA_MODEL `show_ai_log` default true). At HEAD createProject sets it false (N1 scoper): FAIL(MEDIUM).

### J37 AI failure modes (profiles P1 to P4; no counted calls)
- [ ] J37.1 P1 (AI_ENABLED=false):
  - the drawer says "The Assistant is off right now. Your work is all here, and nothing was sent." (src/lib/ai-server/reply.ts AI_OFF);
  - the pills are disabled or lead to that line;
  - research still returns resources only with a plain line (preferred), or the off line (record which);
  - the rest of the Studio works;
  - no `ai_actions` rows.
- [ ] J37.2 P2 (keys missing): the same off behavior. The research agent still searches the keyless sources (V&A, Met, Cleveland, Wikipedia, Commons, Open Library, Crossref, the craft list) and finishes "resources only"; no Tavily.
- [ ] J37.3 P3 (allowance 0): the header shows "0 of 0" or "0 of N left". A request says "You have used this month's Assistant actions." with the reset date ("1 November"); nothing is sent.
- [ ] J37.4 P4 (invalid keys): "That did not work. Try again." with a working retry button. The failed row is `status failed`, `counted false`, with no output stored.
- [ ] J37.5 P4 rate: a second request within 60 s says "That is a lot at once. Wait a minute, then try again." After 60 s it is allowed again.
- [ ] J37.6 Any profile:
  - POST /api/ai/<route> with no Origin: 403, "Notch takes Assistant requests from its own pages only.";
  - malformed JSON with a good Origin: 400, "That is not something the Assistant can do here. Reload the page and try again.";
  - another student's projectId: "That project is not in your Studio.";
  - GET on a POST route: 405.
- [ ] J37.7 Client offline (P0), then Decode: "That did not work. Try again." (no spinner); nothing counted.

### J38 Ownership and URL tampering (P0)
- [ ] J38.1 As Aditi, open Kabir's ids: /studio/workbench/<kabir>, its /range, /fit, /materials and /mock-jury, /studio/tools/tech-pack/<kabir>, and ?project=<kabir> on the generator, the motion ad and every toolkit tool. Each gives a 404 or the student's own default, never Kabir's data.
- [ ] J38.2 Bogus ids (?project=00000000-0000-4000-8000-000000000999, /studio/crafts/<bogus>): a 404 or a clear state, never a 500.
- [ ] J38.3 Server actions called with another owner's ids (a tampered form in the UI, or a replayed request with a changed id) are refused with a sentence.

### J39 Production build (optional, P5)
- [ ] J39.1 `next build` passes in the clone. With `next start -p 3101`: /dev, /dev/persona and /dev/components are 404; the Studio works as Aditi; G1 holds on the main pages.
- [ ] J39.2 The AI config treats this as production (NVIDIA refused); no key in the client (G8).

### J40 Polish follow-ups (from DECISIONS.md "FOLLOW-UPS UI builder")
- [ ] J40.1 Stored pictures (possibly transparent cut-outs) sit on a neutral paper-2 backdrop, not their own first palette color, in: public Picture, SwatchCard and SwatchItemCard, Today's Just saved, PictureBoard, the share page and the motion-ad source picks. Items without a file keep their color tile.
- [ ] J40.2 The generator no longer promises background removal (J16.2).
- [ ] J40.3 "Made from this project" Remove with a confirm (J14.2).
- [ ] J40.4 /dev/components sections (J04.3).

### J41 Repo gates (in the clone, never in toile/)
- [ ] J41.1 `npx vitest run` passes (record the count; 1736 at cd0a619).
- [ ] J41.2 `npx eslint` and `npx tsc --noEmit -p .` are clean.
- [ ] J41.3 `next build` passes (part of J39).

### J42 Dead-end sweep (P0, both personas, automated, then triaged by hand)
- [ ] J42.1 Links: on every page in section 6's list, collect the same-origin `a[href]`. Each target answers 200 (or a deliberate 404 for a tampered id). Any 404 or 500 from a real link is FAIL(HIGH).
- [ ] J42.2 Buttons: for each enabled button whose name does not match /delete|remove|reset|unpublish|publish|render|send|stop|log out/i, load the page fresh, click it, and watch 1.5 s for any effect:
  - a URL change;
  - a dialog or sheet;
  - a toast or status text;
  - an `aria-pressed`, `aria-expanded` or `aria-selected` change;
  - a download;
  - any DOM mutation in the main region.

  List the buttons with no effect and triage each by hand; a dead button is FAIL(HIGH).
- [ ] J42.3 Every "coming soon" the sweep meets is on the allowed list: section 7's "Known, not a fail" row, the coming-soon pages of J05.4, the tech pack tabs, the reel mode, Pinterest import, the browser extension, factory sharing and flat upload. Anything else saying "coming soon" is FAIL(HIGH).

## 4. Cross-page matrix (verify each cell after reload)
| Action (journey) | Today | Swatchbook | Workbench | Tools | Public |
|---|---|---|---|---|---|
| Capture or share a picture (J08, J10) | first in Just saved | first card, palette tags | references strip when saved to a project | picker lists it (Repeat Maker motif, Range sketch if in Ideation) | nothing |
| Someday (J07.7) | Someday list (GAP-6) | Someday tag and filter | - | - | nothing |
| New project (J11) | top 3 active | Add to project lists it | list row | all project pickers | nothing |
| Tick or stage done (J12) | Tape and stage text | - | Tape, list percent | context line stage | chapters unchanged until update |
| Rename (J12.1) | row title | Add to project options | header, list | context lines | after update |
| Publish (J13) | - | - | Update button, menu | generator Publish state | page 200, listed, More work |
| Unpublish (J13.4) | - | - | Publish button | - | 404, unlisted |
| Template (J16) | - | - | - | generator, PDF | page look (GAP-4) |
| Tech pack edit (J15) | - | - | flat preview | PDF | tech pack chapter |
| Motion ad render (J17) | - | - | Made from this project | - | nothing |
| Repeat save (J21) | Just saved if picture | output item | develop stage pictures | Colorways and Print Studio sources | develop chapter if published stage |
| Colorway save (J23) | as above | output item | develop stage | Print Studio colorway sheet source | as above |
| Weave to Sample Log (J25) | - | - | - | Sample Log card | nothing |
| Craft chapter (J26.7) | - | - | Research stage | - | chapter, consented artisans only |
| Range edit (J27) | - | - | - | Fit Log look numbers | Range chapter if shown |
| Material add (J29) | - | - | Materials panel (GAP-5) | Range fabrics, tech pack BOM (GAP-9) | nothing |
| Brief decode confirm (J31.5) | Coming up milestones | - | stage checklists, AI log | - | AI log summary |
| Any AI action (J31 to J35) | - | research saves | AI log row, allowance | - | "How AI was used" when on |
| Research save (J35.5) | Just saved | item with credit, licence | Research stage | - | picture only, never credit |

## 5. Failure-state matrix
| Failure | How | Where to try | Expected |
|---|---|---|---|
| Client offline | `offline:true` after load | J08.7, J12.14, J13.6, J15.5, J17.8, J37.7, one save in each toolkit tool | "That did not save. Try again." or the tool's own sentence; change reverts; nothing after reload; works once online |
| Slow server | `latency:4000` | J12.13 and one toolkit tool | navigation is never held back by a pending save |
| Refused input | fixtures and long text | J07.4, J08.6, J09, J10.4-5, J11.6, J21.8, J24.4, J25.7, J26.6, J28.3 | a plain sentence naming the problem; no save |
| AI off, keys missing, allowance, rate, provider error | P1 to P4 | J37 | the reply.ts sentences; nothing counted; no spinner |
| Cross-site or malformed API calls | `http` steps | J10.4, J37.6 | 403 or 400 with a sentence |
| Another student's ids | URLs and forms | J38 | 404 or refusal |
| Unbuilt feature | any link | J05.4 and every "coming soon" | says what it will do and leads back |

## 6. 390 px pass (P0, `--width 390`, mobile emulation)
On each page check G3 and G13, no clipped headings, sticky bars not covering content, and sheets that scroll:
- public and entry: /, /login, /onboarding, /share-target;
- Studio: /studio; /studio/swatchbook (grid, table, detail sheet); /studio/workbench; a project (each stage type, the drawer sheet, the AI log tab); /studio/front-row;
- tools: the tech pack builder, the generator, the motion ad (settings sheet), every toolkit tool (settings in a sheet), the mock jury;
- portfolio: /aditirao (and at 320), a project page (and at 320), /rheadsouza;
- the coming-soon pages and /dev/components.

## 7. Gaps found by reading HEAD (expected FAILs, for the orchestrator to schedule)
Several are also scoped in round 3 by the other scopers (their notes are in this folder):
- N1 (n1-notes.md): GAP-1, J12.18.
- M6 (m6-notes.txt): GAP-2, GAP-7, GAP-8, GAP-11, J12.16, J12.17, J20.8.
- M7 (m7-notes.md): GAP-4.
- M8 (m8-facts.txt): GAP-12, J18.1, J19.5.

Schedule each once. When the audit runs after those builds, their lines become required; before, they are expected FAILs.

| Id | Gap | Evidence | Suggested fix | Files a fixer touches |
|---|---|---|---|---|
| GAP-1 | Stage panels do not link their tools | StagePanel.tsx renders no `stage.tools`. SCREENS §6 and the v2 rules say tools are "reached from their stage"; otherwise Fabric and trims is only in Kabir's command menu | A "Tools for this stage" row from the registry: built tools link with ?project or the per-project route; unbuilt ones go to their coming-soon page | src/components/studio/workbench/StagePanel.tsx (A1 adds the Assistant button there: do after A1) |
| GAP-2 | Text in stages other than the Brief cannot be seen or edited, yet is public | studio.ts stageViews uses a non-brief body as the hint; public.ts prints `body` as chapter text; saveStageBody already accepts any stage key | A notes field per stage (generalize BriefContent), with the Assistant label on AI-added text | WorkbenchProject.tsx, StagePanel.tsx, BriefContent.tsx, src/lib/data/studio.ts |
| GAP-3 | /login is developer scaffolding (the landing CTA's target) | src/app/login/page.tsx uses PlaceholderPage with the route index | A prototype page ("Accounts are coming. Try the Studio now") leading to /onboarding; no route index | src/app/login/page.tsx |
| GAP-4 | The chosen template does not reach the public page | public.ts and [project]/page.tsx never read `project.template` | Apply the template's background, text color and headline face to the public project page, or say in the generator that it applies to the PDF | src/app/[username]/[project]/page.tsx, src/lib/data/public.ts, src/components/portfolio/* (A1 edits the project page for the AI log: sequence) |
| GAP-5 | The Workbench "Materials" panel is mock data | studio.ts: `studioMock.materials[project.id]` | Read the `materials` table; link to Fabric and trims (FD) | src/lib/data/studio.ts, ProjectSidePanels.tsx (U edits it now: after U) |
| GAP-6 | Today's Someday list ignores the student's Someday items | todayView: `activity ? studioMock.someday : []` | Items tagged SOMEDAY_TAG, newest 3 | src/lib/data/studio.ts |
| GAP-7 | No way to delete a saved item or take a picture off a stage | No delete edit or action (edits.ts, actions.ts); research Undo depends on it; M6 lists every table that references an item | `deleteItem` (owner check; removes project_items links and the file; clears references in hero_item_id, flats, toolkit rows); "Delete" in the Swatchbook detail with a confirm; "Remove from this stage" on PictureBoard and the references strip | src/lib/store/edits.ts, src/lib/store/student.ts, src/app/studio/actions.ts, SwatchDetail.tsx, PictureBoard.tsx, ReferencesStrip.tsx |
| GAP-8 | Color, due date, description and planned looks cannot be edited (M6) | Only renameProject exists | A "Project details" sheet on the Workbench header | edits.ts, actions.ts, WorkbenchProject.tsx, a new ProjectDetailsSheet.tsx |
| GAP-9 | The tech pack BOM does not take Fabric and trims | BomTable.tsx has no source; plan §5.7 | "Add from Fabric and trims", using src/lib/materials (bill of materials per look) | src/components/studio/tech-pack/BomTable.tsx, TechPackBuilder.tsx, the tech pack view in studio.ts |
| GAP-10 | Risks in the builds in progress (verify; fix if failing) | DECISIONS gives A1 routes for writing, brief_decoder and mock_jury only; builders may not edit store or public files | (a) no live pill without a route (provocations, range_critic, technical_checker); (b) brief confirm needs calendar_entries and checklist edits; (c) the craft chapter and the Development chapter need the public page; (d) research Undo needs GAP-7; (e) the Range Critic button; (f) the Repeat Maker hand-offs to Colorways and Print Studio; (g) Weave "Save to Sample Log" | the owning builders' files; store and public edits go through the orchestrator |
| GAP-11 | Previewing a finished unpublished project is "coming soon" | WorkbenchProject.tsx preview() | An owner preview of the project page | a new preview route reusing the public components |
| GAP-12 | The student cannot choose the order of projects on the portfolio | moveProjectToFront is only reached from the mock Monsoon insight; the Front Row "Reorder portfolio" only toasts | "Move to the top" on published rows of the Workbench list, and a real Front Row action | src/components/studio/workbench/ProjectListRow.tsx, src/app/studio/workbench/page.tsx, src/components/studio/front-row/FrontRowInsights.tsx |
| Known, not a fail | Front Row, Today's insight, the this-week lines and Opportunities are mock until M8; Calendar, the Someday page and Collaborators are coming soon by scope | - | - | - |

Also found while scoping (FAIL lines above):
- the archived project's tech pack 404 (J12.16);
- new projects never get a palette (J12.17);
- createProject sets show_ai_log false (J36.6);
- public chapter text loses its paragraphs (J20.8);
- /api/files serves any upload to anyone until M4 (known L0 note; not an audit line).

## 8. AI and search budget ledger (P0)
| Journey | Capability | Real calls | Counted |
|---|---|---|---|
| J31.2 | brief_decoder (Aditi) | 1 (+1 repair at most) | 1 |
| J31.4 | brief_decoder repeat | 0 (cache) | 0 |
| J31.7 | brief_decoder (Kabir) | 1 | 1 |
| J32 | writing | 1 | 1 |
| J33 | provocations, technical_checker, range_critic (each if offered) | up to 3 | up to 3 |
| J23.6 | colorway palette chore (if offered) | 1 | 1 |
| J34 | mock_jury questions and one feedback | 2 | 1 |
| J35.2 | research plan and answer | 2, Tavily at most 1 | 1 |
| J35.10 | research no-results plan | 1, Tavily at most 1 | 0 |
| Total | | about 13 to 15 | about 9 to 11 |

## 9. Report
Write evidence under `$R3/audit/results/<journey>/` (driver JSON, screenshots, downloads). Return findings as structured output, with for each line:
- line id, status, severity, expected, actual, evidence path;
- the owning area: T1 (Repeat and Print), T2 (Colorways and Samples), T3 (Weave and Crafts), T4 (Range, Fit and Materials), A1 (Assistant), R1 (research), U (polish) or core;
- whether it is a known GAP;
- for every FAIL, a one-line fix suggestion and the files it touches.

## How to verify the harness itself
Run H1 to H5 (section 1.5) before any journey: the clone serves on 3100 while :3000's store mtime stays unchanged, the store reader shows the seed baseline, the fixtures have the right types and sizes, the driver reports a deliberate false expectation and an injected console error, and the persona switch works.

## Files
- CREATE /private/tmp/claude-501/-Users-arpitverma-Desktop-sideproject/7d08d01b-8940-44f4-b1cd-9c70e3d60434/scratchpad/round3/AUDIT_CHECKLIST.md (written by this scoping: the checklist, same text as the spec)
- CREATE /private/tmp/claude-501/-Users-arpitverma-Desktop-sideproject/7d08d01b-8940-44f4-b1cd-9c70e3d60434/scratchpad/round3/audit/serve.sh (clone, profile env, start and stop the clone server on port 3100; never port 3000)
- CREATE /private/tmp/claude-501/-Users-arpitverma-Desktop-sideproject/7d08d01b-8940-44f4-b1cd-9c70e3d60434/scratchpad/round3/audit/journey.mjs (CDP step driver, extending scratchpad/cdp-check.mjs)
- CREATE /private/tmp/claude-501/-Users-arpitverma-Desktop-sideproject/7d08d01b-8940-44f4-b1cd-9c70e3d60434/scratchpad/round3/audit/fixtures.mjs and audit/fixtures/* (photo.jpg, motif.png, tile-seamless.png, tile-broken.png, tile-lowres.png, tile.jpg, huge.png, fake.jpg, tiny.gif, note.txt, board.pdf)
- CREATE /private/tmp/claude-501/-Users-arpitverma-Desktop-sideproject/7d08d01b-8940-44f4-b1cd-9c70e3d60434/scratchpad/round3/audit/store.mjs (read-only reader of the isolated stores)
- CREATE /private/tmp/claude-501/-Users-arpitverma-Desktop-sideproject/7d08d01b-8940-44f4-b1cd-9c70e3d60434/scratchpad/round3/audit/journeys/J00.json ... J42.json (step files)
- CREATE /private/tmp/claude-501/-Users-arpitverma-Desktop-sideproject/7d08d01b-8940-44f4-b1cd-9c70e3d60434/scratchpad/round3/audit/results/**, ai-ledger.jsonl, server-P0..P4.log (evidence)
- TEMPORARY /private/tmp/claude-501/-Users-arpitverma-Desktop-sideproject/7d08d01b-8940-44f4-b1cd-9c70e3d60434/scratchpad/round3/audit/app/ (clone of toile, deleted at teardown) and audit/data-P0..P4/ (isolated seed stores)
- REPO: none. The audit edits no file in /Users/arpitverma/Desktop/sideproject/toile and never writes to toile/.data
- ONLY IF GAP FIXES ARE SCHEDULED (for collision planning, see spec section 7): src/components/studio/workbench/StagePanel.tsx (GAP-1, after A1)
- ONLY IF GAP FIXES ARE SCHEDULED: src/components/studio/workbench/WorkbenchProject.tsx, BriefContent.tsx, src/lib/data/studio.ts (GAP-2, GAP-5, GAP-6, GAP-8)
- ONLY IF GAP FIXES ARE SCHEDULED: src/app/login/page.tsx (GAP-3)
- ONLY IF GAP FIXES ARE SCHEDULED: src/app/[username]/[project]/page.tsx, src/lib/data/public.ts, src/components/portfolio/* (GAP-4, after A1's AI log edit)
- ONLY IF GAP FIXES ARE SCHEDULED: src/components/studio/workbench/ProjectSidePanels.tsx (GAP-5, after U)
- ONLY IF GAP FIXES ARE SCHEDULED: src/lib/store/edits.ts, src/lib/store/student.ts, src/app/studio/actions.ts, src/components/studio/swatchbook/SwatchDetail.tsx, src/components/studio/workbench/PictureBoard.tsx, ReferencesStrip.tsx (GAP-7, GAP-8)
- ONLY IF GAP FIXES ARE SCHEDULED: src/components/studio/tech-pack/BomTable.tsx, TechPackBuilder.tsx (GAP-9)
- ONLY IF GAP FIXES ARE SCHEDULED: src/components/studio/workbench/ProjectListRow.tsx, src/app/studio/workbench/page.tsx, src/components/studio/front-row/FrontRowInsights.tsx (GAP-12)

## Depends on
- T1 Repeat Maker and Print Studio pages (/studio/tools/repeat-maker, /studio/tools/print-studio): 404 at HEAD
- T2 Colorway Studio and Sample Log pages (/studio/tools/colorways, /studio/samples)
- T3 Weave Draft Studio and Craft studies pages (/studio/tools/weave-studio, /studio/crafts, /studio/crafts/[id])
- T4 Range Planner, Fit Log and Fabric and trims pages (/studio/workbench/[projectId]/range, /fit, /materials)
- A1 live Assistant: the five AI fixes, src/app/api/ai/* routes, src/lib/ai-server (reply.ts copy is already in the tree), the drawer, the AI log tab, 'How AI was used' on the public page, mock jury practice
- R1 research agent: src/lib/research, /api/ai/research (SSE, snapshot, stop, image proxy), the save-resource action, ResearchPanel in the drawer
- U polish follow-ups: /dev/components sections, the neutral backdrop for stored pictures, the generator copy, Remove for generated assets with a confirm, and the store cleanup with a backup copy (J00)
- Orchestrator's needsOutside edits the builders cannot make: calendar_entries and checklist apply for the brief decoder, item delete for research Undo, public-page chapters for craft studies and the Fit Log
- Enough free disk: at least 3 GB before setup (the volume hit 100% during scoping)
- Optional: the round-3 builds scoped by M6, M7, M8 and N1. When present, their audit lines become required instead of expected FAILs

## Open questions
- The disk reached 100% (373 MB free) at about 02:15 IST while the builders ran, then recovered to 9.9 GB, and a scoping write failed with ENOSPC. Should the user clear toile/.next/dev/cache (2.0 GB of Turbopack cache, rebuilt on the next dev start) or free other space before the audit and the remaining builds run?
- /login before M4: should the landing page's main call to action go to a prototype entry (onboarding or a persona choice) instead of the developer placeholder with its route index (GAP-3)?
- May the audit spend about 13 to 15 real model calls and at most 3 Tavily searches on the free keys, on seed data only, to prove the Assistant and research end to end?
- May the auditor run a second next dev server from a clone of the working tree on port 3100? It uses APFS-cloned node_modules, the Turbopack cache is off, and its .next is a few hundred MB. Five env profiles are needed to test AI off, missing keys, allowance used up and rate limits without touching :3000.
- Template on the public page (GAP-4): apply the chosen template to the public project page, or relabel the generator so the template applies only to the PDF?
- Should GAP-1 to GAP-12 be fixed in this round, so the audit can pass, or recorded as known FAILs? Several overlap the M6, M7, M8 and N1 scopes and touch files A1 and U are editing now (StagePanel.tsx, the public project page, ProjectSidePanels.tsx).
- Assistant capabilities with no route this round (provocations, range_critic, technical_checker): hide their pills, show a plain 'not yet' line, or have A1 add a generic route? All seven capability definitions already exist in src/lib/ai/capabilities.
- Mock jury: must typed answers survive a reload (needs storage), or is surviving a switch between questions enough?
- Front Row and Today's insight stay mock for Aditi until M8. Acceptable for this round, given the user's 'no fake features' bar?