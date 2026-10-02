# Round 3: the orchestrator's decisions (read first; wins over the specs where they differ)

Specs (read the ones for your role in full): ./m6.md (Workbench editing, finish, delete,
preview, portfolio files), ./m7.md (template on the public page, public PDF,
background removal), ./m8.md (events,
Front Row, insights, Coming up, images, accessibility), ./n1.md (N1: settings, stage
editing, stage tools, coming-soon pointers), ./journeys.md (the audit checklist).

## The user's standing rules (non-negotiable)
1. FINISHED FEATURES: every feature works end to end with the resources we have (local store,
   free Groq/Gemini/Tavily keys, keyless APIs). No dead ends, no "coming soon" for anything we
   build, honest empty and error states, graceful degradation where a paid resource is missing.
2. NO HARDCODING: Aditi, Kabir, Monsoon, Indigo workwear are prototype data only. No seed ids,
   names, usernames or seed-only mock content in product code paths. Every feature must work for
   ANY student, ANY project, ANY discipline, including a brand-new student with no data. Mock
   data lives only in src/lib/mock, the seed and tests. Test every feature with a fresh student.
3. The Studio accent follows the active project (indigo by default, the project's color when a
   project is active): new screens use the accent token.
4. No picture credits on public portfolios; sources stay private.
5. Design: the approved mockups and docs/DESIGN_SYSTEM.md, the design-taste and GSAP skills.

## Decisions on the specs' open questions (defaults chosen by the orchestrator)
- M6: brief and final stages are always on (renamable, movable within, never skipped or
  deleted). Deleting an item lists what uses it (stage links, repeats, colorways, fittings,
  exports) and, on confirm, removes the links and deletes repeats/colorways that cannot exist
  without it; fittings photo slots keep their positions (nulls allowed, see store). A
  never-published project's slug stays (no change on rename). Today's "N looks" = look_count
  from Project details, else the range plan's look count. Published pages stay live (L0
  behavior); "Update portfolio page" re-checks and re-syncs the portfolio files.
  Owner-only preview route /[username]/[project]/preview: yes. Local portfolio files: yes per
  spec (copy on publish, /api/portfolio/...).
- M7: the portfolio home stays in the student's light/dark Editorial look; each project page
  wears its own saved template; Editorial stays pixel-identical to the approved page. The
  generator shows "Your published page uses this template" when published. Remove seed demo
  assets 701 and 702 (they can never finish) with a store migration step. Background removal:
  isnet_fp16 on desktop, isnet_quint8 on phones, as specified. items.cutout_path through a
  proper migration step (not an untracked optional field).
- M8: no fake demo visits. Honour DNT and GPC. Sources: add "Other sites", relabel "QR cards
  at the show" to "QR cards". Season = the last 26 weeks. No blur placeholders (no sharp).
  Owner views excluded. The Today insight and the Front Row insights come from the
  DATA_MODEL rules over real events, with honest "nothing yet" states.
- N1: onboarding Continue saves the discipline to the signed-in student's profile (same edit as
  Settings). Settings includes the portfolio theme (light/dark), name, bio, year, city,
  contact links, discipline. Coming-soon pages that must stay (Someday is NOT one of them now:
  see below; Calendar, Opportunities, Material library, Collaborators) get a short "Meanwhile"
  pointer to what works. Motif Tracer and Croqui library stay coming soon this round. The
  landing page's main call to action goes to the prototype entry (onboarding or the Studio),
  not the developer /login placeholder.
- De-hardcoding (rule 2), concrete:
  - Personas become "students in the store": the persona cookie accepts any existing profile
    username; /dev lists every student and offers "Create a test student" (name, branch;
    starts empty, with the discipline's stages on first project). M4 replaces this with auth.
  - Today: the insight from the M8 rules (none yet = honest state); "This week" from real
    events; "Someday" = the student's items tagged Someday (so the Someday page can be a real
    filtered view of those items); "Opportunities" has no data source: an honest empty state,
    no mock rows. "Coming up" from due dates and calendar entries only.
  - Workbench side panels: Materials reads the project's Fabric and trims (materials table);
    Collaborators has no table: show it only when there is data (none yet: hide the panel or a
    one-line honest note, per DESIGN_SYSTEM); "Made from this project" reads generated_assets.
  - Garment flats and item sketches (PLACEHOLDER_GARMENT, ITEM_SKETCH) are prototype visuals for
    seed items without photos: product code must work without them (real pictures first; a
    neutral tile otherwise). Front Row mock analytics are removed from product paths.
  - Stage summaries (STAGE_SUMMARY) and similar per-id mock text: product code reads stage data
    (body, checklist) instead.
- Assistant follow-ups: new projects default show_ai_log TRUE (DATA_MODEL and §7.3); ai_actions
  gains tokens_in_raw; the AI log folds mock-jury feedback rows into their session line; the
  Button gets the DESIGN_SYSTEM "assistant" variant; the drawer listens for the
  'notch:ai-allowance' event; range_critic and technical_checker routes and cards (text mode;
  vision when a picture is involved, on Gemini); the "Suggest palettes from my references"
  chore for Colorway Studio (a capability "palette_suggestions" logged as a chore). Stage notes:
  every stage gets an editable notes/body field (M6), and "Add to stage notes" from the
  Assistant and research appends to it with provenance (a store field marking Assistant text).
- Toolkit follow-ups: fittings.measured jsonb and nullable photo views; print_exports source may
  be a project (nullable source_item_id + project source) so project and tech pack PDFs go
  through Print Studio; a larger cap (50 MB) for tool outputs saved as items (repeat tiles);
  replaceItemImage edit (colorway re-saves replace their picture); --night-2 #2A2B31 token;
  craft_docs.added_to_portfolio + the public project page renders consented craft studies as a
  chapter; colorways.name and samples.title columns; craft_sources rows karuppur-ijtk,
  kovai-ijtk, ajrakh-tsa-dua kind "paper"; toolItems label fallback (never "Upload": use the
  original file name or "Picture, <date>"); ProjectSwitcher onBeforeOpen hook; Sheet stacking
  (a sheet over a sheet dims the first); Colorway Studio reads ?repeat=; Sample Log accepts
  ?from=weave&draft=<id> prefill; a shared CRC32/PNG-with-DPI helper in src/lib; pictures still
  drawn on their own palette color in SwatchDetail and TemplatePreview move to the neutral
  backdrop.
- Test data cleanup waits for the user's answer (A/B/C). Do not delete user-store rows.

## Ownership and phases
Phase 1: ROUND-3 STORE FOUNDATION (one agent, checked, fixed): every store/type/migration/edit
change above (migration step 4: events.stage_ms, items.cutout_path, ai_actions.tokens_in_raw,
fittings.measured and nullable photo views, print_exports project source, craft_docs
added_to_portfolio, colorways.name, samples.title, project_stages provenance for Assistant
text, demo assets 701/702 removed, craft_sources kinds; show_ai_log default true), the persona
generalization (persona.ts, /dev student list and create, studentOf over any profile), all new
edits and actions for M6/N1/M8/M7 data (project details, stage CRUD, stage text and title,
picture add/remove/reorder/cover, finish/reopen, delete project and item with dependents,
portfolio files copy/sync, events recording with dedupe and bot filters, calendar entries
CRUD, settings/profile edits, cutouts), the de-hardcoded data views in src/lib/data (studio.ts,
public.ts, pdf.ts and the rest), tokens (--night-2), and docs/DATA_MODEL.md. It writes the
contract to ./FOUNDATION-API.md.
Phase 2 (after phase 1, two workflows in parallel, strict ownership written per builder in
their prompts): Workbench (M6+N1 stage editing); Swatchbook delete + preview page + public
fixes + craft chapter + portfolio files route; M7 template/PDF/background removal; M8 events,
Front Row, Today, Coming up, images; N1 Settings + onboarding + nav + coming-soon pointers +
landing CTA + /dev students UI; toolkit and Assistant follow-ups UI.
Phase 3: the completeness audit (./journeys.md) as a FRESH student and both personas,
with fixes.

## The user's calls, 2026-10-03 (after trying both servers)
- FRONT ROW THE SAME FOR BOTH BRANCHES: one Front Row with BOTH the analytics and the
  share/copy-link part (copy the portfolio link and the ?ref= links for Instagram, LinkedIn,
  QR), for every student. No "empty Front Row instead of analytics": the share panel is always
  there, the analytics show real recorded events (M8), and the prototype students get seeded
  sample events in the SEED/migration (events rows; seed data is allowed, product code reads
  events generically) so analytics show for both Aditi and Kabir now. Today's Front Row card
  shows the insight (from the rules over events) AND the copy-link action.
- MORE SHARED TOOLS (the user asked for more common features; overrides StudioNav.dc.html's
  lists): Shared tools for every branch = Portfolio generator, 3D motion ads, Tech pack
  builder, Fabric and trims (per project), Sample Log, Craft studies, Print Studio. Branch
  tools: Textile = Repeat Maker, Colorway Studio, Weave Draft Studio; Fashion = Range Planner,
  Fit Log. Update src/lib/tools.ts, studio-nav (and tests), the phone More sheet and the
  command menu, docs/SCREENS.md and docs/BRANCH_AI_PLAN.md to match.
- Two dev servers are the normal setup: :3000 Textile (Aditi, NOTCH_INSTANCE=textile) and
  :3001 Fashion (Kabir, NOTCH_INSTANCE=fashion, NOTCH_DIST_DIR=.next-fashion). Test on both.
