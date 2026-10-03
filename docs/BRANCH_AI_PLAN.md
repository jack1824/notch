# Branch toolkits, AI studio assistant and Print Studio

Status: approved plan. This extends the core build (M0–M8). It does not replace it.
Scope: two branches first, **Fashion Design (FD)** and **Textile Design (TD)**.
Other branches (Fashion Communication, Accessory, Apparel Production, Knitwear, Leather,
Fashion Interiors) come later and must be possible without restructuring.

---

## 1. Why (research summary)

1. **Students want AI for early ideas, not finished designs.** Studies of fashion students
   using generative AI show they value it for early exploration and see it as support, not
   a replacement. Outputs are unfinished starting points that need human judgement
   ("generative friction"). AI-generated garments often lack technical accuracy: seams,
   fabric behavior, constructability.
2. **AI image generation is a crowded, paid market** (The New Black, NewArc, Refabric,
   Resleeve, CLO and Browzwear for 3D). Roughly $19–50/month individual tiers.
   We do NOT compete on generating garment images.
3. **Textile software is expensive and fragmented.** Weaving CAD like ArahWeave costs
   around 1,000 EUR for a personal licence; repeat tools are mostly paid Photoshop and
   Illustrator plugins. Free browser tools are a real gap.
4. **Print file mistakes are common and costly.** Broken repeats (edges that don't match)
   are the most common reason fabric printers reject files. Resolution must be judged at
   printed size (150 DPI minimum, 300 DPI standard for fashion). Tiles should fit standard
   fabric widths or printers scale or crop them. Digital printing works at single-metre
   quantities, so student sampling is affordable when files are right.
5. NIFT Chennai offers both FD and TD, so Chennai is the first testing ground.

## 2. Positioning

Notch is where FD and TD students think, make and document their work, with AI as a
studio assistant that **asks questions, checks the work and handles chores**. It never
replaces the design. Others generate pictures; we help students build better, provable
process. This is also the pitch to faculty.

**Updated AI rule (replaces "AI does chores only" in CLAUDE.md):**
AI helps students think and saves them time, but the design is always the student's, and
the process shows what AI helped with.

---

## 3. Branch-aware foundation (build this first)

### Disciplines
`profiles.discipline`: `fashion_design` | `textile_design` for now. Stored as text so new
branches are added without migrations to the type. Chosen at onboarding, changeable in
settings.

### Stage templates
Stages are no longer a fixed seven. Each discipline has a template defined in code:
`src/lib/disciplines/fashion-design.ts`, `src/lib/disciplines/textile-design.ts`,
exported through `src/lib/disciplines/index.ts`.

Each stage definition: `key`, `label`, `hint`, `defaultChecklist[]`, `tools[]` (tool ids
shown in that stage), `assistant[]` (AI capabilities offered in that stage).

**Fashion Design**
| # | key | label | tools | assistant |
|---|---|---|---|---|
| 1 | brief | Brief | | brief_decoder |
| 2 | research | Research | research_boards | research_partner |
| 3 | concept | Concept and mood | research_boards | provocations, writing |
| 4 | ideation | Ideation sketches | croqui_library | provocations |
| 5 | range | Range plan | range_planner, lineup | range_critic |
| 6 | materials | Fabric and trims | materials_tracker | |
| 7 | fit | Pattern, toile and fit | fit_log | |
| 8 | techpack | Tech pack | tech_pack | technical_checker |
| 9 | final | Final looks | portfolio_generator, motion_ad | writing, mock_jury |

**Textile Design**
| # | key | label | tools | assistant |
|---|---|---|---|---|
| 1 | brief | Brief | | brief_decoder |
| 2 | research | Research and craft study | craft_documenter, research_boards | research_partner |
| 3 | mood | Mood and color | research_boards | provocations, writing |
| 4 | motif | Motif development | motif_tracer | provocations |
| 5 | develop | Repeats, colorways and weaves | repeat_maker, colorway_studio, weave_studio | technical_checker |
| 6 | sampling | Sampling | sample_log | |
| 7 | application | Application (garment or product) | tech_pack | |
| 8 | final | Final collection | portfolio_generator, motion_ad, print_studio | writing, mock_jury |

Students can rename, skip, reorder or add custom stages per project (briefs vary).
Creating a project copies the discipline template into `project_stages` rows.

### UI effects
- Sidebar: the branch's own tools ("Textile tools": Repeat Maker, Colorway Studio, Weave Draft
  Studio; "Fashion design tools": Range Planner, Fit Log), then "Shared tools", the same for
  every branch (round 3, the user's call of 2026-10-03): Portfolio generator, 3D motion ads,
  Tech pack builder, Fabric and trims (per project), Sample Log, Craft studies, Print Studio.
  Stage panels still offer the tools their template stage names.
- Workbench stage track renders however many stages the project has (not fixed at 7).
  Tape progress = completed / total non-skipped stages.
- Each stage panel shows its tools and an **Assistant** drawer with that stage's capabilities.
- Public portfolio chapter nav uses the project's stage labels.

---

## 4. Textile Design toolkit (browser-based, free)

### 4.1 Repeat Maker — route `/studio/tools/repeat-maker`
- Upload a motif (PNG/JPG/SVG) or pick from Swatchbook / Motif Tracer output.
- Layouts: straight (block), half-drop, brick (half-step), mirror, and custom drop/step offset (%).
- Controls: motif scale, rotation, spacing, background color, tile size in **cm** (real-world).
- Live tiled preview (at least 3 x 3) on a pattern-paper canvas, with a toggle to show tile boundaries.
- **Edge check** runs continuously (see Preflight 6.1) and highlights mismatched edges.
- Export: PNG and TIFF at chosen DPI (default 300), SVG when the motif is vector, plus a "tile only" file for printers.
- Saves as a `repeats` record and an `items` image for the project.
- Tech: canvas 2D or WebGL; large exports rendered in a Web Worker with OffscreenCanvas.

### 4.2 Colorway Studio — route `/studio/tools/colorways`
- Input: any print (from Repeat Maker or uploaded).
- Quantize to N colors (default 6, adjustable 2–16), show the color list.
- Recolor by mapping each source color to a target palette from the Swatchbook, the project, or manual picks.
- Generate 6–8 colorways side by side; lock colors you like, regenerate the rest.
- AI chore (optional): "suggest palettes from my project references" returns palettes only.
- Export a colorway sheet (A3, with color names and hex) and individual files.
- Stored in `colorways`.

### 4.3 Weave Draft Studio — route `/studio/tools/weave-studio`
- Grid editor for threading, tie-up and treadling; live drawdown.
- v1 limits: up to 8 shafts, 10 treadles, 400 x 400 drawdown (raise later).
- Warp and weft color sequences; EPI and PPI fields.
- Library: plain, 2/1 and 2/2 twill, 3/1 twill, 5-end and 8-end satin, basket, basic dobby.
- Float-length warning (configurable, default > 7 threads).
- Export: PNG of drawdown and full draft, and **WIF** (Weaving Information File, plain-text standard) for loom software.
- Stored in `weave_drafts`.

### 4.4 Sample Log — route `/studio/samples`
- Record per physical sample: photo(s), technique (woven, block print, screen print, digital print, dyed, embroidered, other), fibre, yarn count, GSM, dye, dye recipe (structured rows), mordant, wash test result and notes, tags, linked project and stage.
- Filters by technique, fibre, color, project. Builds into a four-year library.
- Stored in `samples`.

### 4.5 Craft Cluster Documenter — route `/studio/crafts/[id]`
- Structured template: craft name, region, cluster, date of visit; artisans (name, role, **consent recorded yes/no**, how they want to be credited); tools and materials; process steps (ordered, each with photos and notes); motifs (image, name, meaning as told by artisans); design interventions proposed.
- Artisans without recorded consent are never shown on public pages.
- Exports into the project's Research stage and into the portfolio as a chapter.
- Stored in `craft_docs`.

### 4.6 Motif Tracer — route `/studio/tools/motif-tracer`
- Photograph a motif (block print, kolam, carving). Steps: crop, perspective correct, threshold, clean (erase / brush), vectorize.
- Vectorization in the browser (e.g. a potrace port; ask before adding the dependency).
- Output SVG to Swatchbook and to Repeat Maker. Redrawing and refinement stay with the student.

## 5. Fashion Design toolkit

### 5.1 Research Boards
Themed boards per project built from Swatchbook items (reuse the Cutting table component).

### 5.2 Croqui Library and Illustration Boards — route `/studio/tools/croquis`
- Figure templates: several poses (front, three-quarter, back, walking) and body types, as SVG, printable at A4/A3 and usable as an underlay.
- Illustration boards: layout presets that place uploaded illustrations with title and notes.
- Source figures must be original or properly licensed; do not scrape.

### 5.3 Range Planner — route `/studio/workbench/[projectId]/range`
- Grid: rows = looks, columns = garment slots (top, bottom, dress, outerwear, accessory).
- Each cell: sketch thumbnail, category, length (crop, hip, knee, midi, ankle, floor), color (from project palette), fabric (from materials tracker).
- Summary strip: counts by category, length and color; flags repetition and gaps (e.g. "all midi", "no outerwear", "one color dominates 70%").
- Drag sketches from the Ideation stage into cells.
- Stored in `range_plans`.

### 5.4 Line-up Generator
Takes the range plan's illustrations, removes backgrounds, normalizes figure height, aligns on a baseline, labels looks. Export A3 landscape and PNG.

### 5.5 Fabric and Trims Tracker — route `/studio/workbench/[projectId]/materials`
- Rows: kind (fabric or trim), name, swatch, supplier, city, price per unit, unit (m, piece, card), quantity per look, total quantity, total cost.
- Totals per look and for the collection.
- Feeds the tech pack BOM.
- Stored in `materials`.

### 5.6 Fit Log — route `/studio/workbench/[projectId]/fit`
- Per look: fittings in order (fit 1, 2, 3...), date, photos (front, side, back), issues, changes made, next steps.
- Side-by-side compare of two fittings.
- Can be shown as a portfolio chapter ("Development").
- Stored in `fittings`.

### 5.7 Tech Pack Builder
Already specified in SCREENS.md. Now: BOM pulls from the materials tracker; looks come from the range plan.

---

## 6. Print Studio

### 6.1 Preflight rules (`src/lib/preflight/`)
Every check returns `{ id, level: "error" | "warning" | "info", message, fix? }` with
plain-language messages. Fixes are one click when possible.

**Fabric prints**
| Check | Rule | Level |
|---|---|---|
| Seamless edges | Compare opposite edge pixel strips (2px) after applying the repeat offset; mean color difference above threshold (tune, start at deltaE 6) | error |
| Resolution at print size | effective DPI = pixels / (tile cm / 2.54). Below 150 error; 150–299 warning; 300+ ok | error / warning |
| Fabric width fit | Common usable widths: 36" (91 cm), 44" (112 cm), 58" (147 cm), 60" (152 cm), plus custom. Warn when width / tile width leaves a partial tile larger than 2% | warning |
| File format | PNG or TIFF recommended; JPEG gets a warning | warning |
| Color mode | RGB for digital textile printing; note that mills may ask for CMYK | info |
| Screen-print colors | Distinct colors after quantization greater than the chosen screen count (default 8) | warning |
| Tile cropped to repeat | Exported tile contains exactly one repeat, no margins | error |

**Paper**
| Check | Rule | Level |
|---|---|---|
| Page size | Matches preset (A4, A3, A2) | error |
| Bleed | 3 mm on all sides when content touches edges | warning |
| Image resolution | Every image at least 300 DPI at placed size (warning below 200) | warning |
| Fonts | Embedded in PDF | error |

### 6.2 Export presets
Fabric sample file, A3 jury board, A2 display board, A4 portfolio, tech pack (A4), spec sheet (A4), colorway sheet (A3).

### 6.3 Print partners (pilot: Chennai)
- `print_partners` table: name, city, type (textile or paper), services, contact, notes, active.
- Students send a preflighted file to a partner: v1 = generate a share link plus a WhatsApp/email message with specs (size, fabric, quantity) prefilled. No payments, no in-app ordering yet.
- Record sends in `print_exports` to learn what students print.
- Add in-app ordering only after students actually use handoff.

---

## 7. AI studio assistant

### 7.1 Principles (put in every system prompt)
1. The student is the designer. Offer questions, observations, checks and drafts for the student to edit. Never produce finished design work.
2. Ground answers in the student's own material (their references, sketches, notes, brief) whenever possible.
3. Factual claims about crafts, history and techniques must cite a source. If no reliable source is available, say so plainly instead of guessing.
4. Be specific and brief. Speak like a good studio tutor: direct, kind, practical.
5. Respect cultural context: credit crafts and artisans correctly; never invent meanings of motifs.
6. Output structured JSON matching the capability's schema so the UI can render it.

### 7.2 Capabilities
All run from server routes `src/app/api/ai/<capability>/route.ts`, calling providers' REST
APIs with fetch from a small adapter layer (`src/lib/ai/`). Providers (decided 2026-10-02
after research; the user ruled out Anthropic on cost):

- **Text: Groq**, paid Developer tier, its OpenAI-compatible chat completions with strict
  JSON-schema output (`openai/gpt-oss-120b`, and `openai/gpt-oss-20b` for short calls, as of
  the research; ids live in env only). Zero Data Retention on, a spend limit, separate dev and
  prod projects.
- **Images: Google Gemini**, paid tier only, through the Interactions API with `store:false`
  on every request (enforced in the adapter and tested), `gemini-3.5-flash-lite` for most
  image work and `gemini-3.8-flash` for `range_critic` and `technical_checker`. Gemini's and
  Google Cloud's terms forbid services likely to be used by under-18s: **Notch accounts are
  18+** (the user's call, 2026-10-02), confirmed at onboarding (M4).
- **Free keys for the prototype** (the user's call, 2026-10-02): Groq and Gemini free tiers
  and free tiers of search and archive APIs while the prototype is tested. On Gemini's free
  tier Google may use prompts to improve its products and reviewers may read them, so move to
  the paid tiers before real students' unpublished work goes through. The NVIDIA hosted trial
  forbids production use: offline comparisons on made-up fixtures only; config refuses it in
  production.
- **Research agent:** `research_partner` is a design research agent (search, museum and
  archive APIs, scholarly and craft sources, resource cards saved to the Swatchbook in one
  tap). Its design comes from the research of 2026-10-02 and is recorded below when built.
- Env (server only): `AI_ENABLED` (kill switch), `GROQ_API_KEY`, `GEMINI_API_KEY`,
  `NVIDIA_API_KEY` (development only), `AI_MODEL_TEXT`, `AI_MODEL_FAST`, `AI_MODEL_VISION`,
  `AI_MODEL_VISION_STRONG`, `AI_MODEL_FALLBACK_TEXT`, optional `AI_MODEL_<CAPABILITY>` and
  `AI_FALLBACK_<CAPABILITY>` (each written `provider:model`, split at the first colon),
  `AI_MONTHLY_FREE_ACTIONS` (100), `AI_RATE_PER_MINUTE` (6), `AI_CACHE_DAYS` (7),
  `AI_TIMEOUT_MS` (45000), `AI_MAX_IMAGES_PER_CALL`, `AI_SOURCES_CONTACT`.
- Before choosing models for good, a spike runs about 30 golden cases per the eval set on
  fixtures and takes the cheapest model within 0.3 rubric points of the best with at least 95%
  first-try schema validity and no principle violations; the results are recorded here.
- **Spike, 2026-10-03** (100 capped calls on synthetic fixtures, free keys; scratchpad
  ai-spike, independently re-scored): all three text routes scored within 0.2 rubric points;
  gpt-oss-20b missed the 95% first-try validity gate; gpt-oss-120b invented facts in three
  answers (a "confirmed" colourfastness test, an unnamed organisation). So, provisionally:
  `AI_MODEL_TEXT=gemini:gemini-3.5-flash-lite`, `AI_MODEL_FAST=groq:openai/gpt-oss-20b`
  (mock-jury feedback), `AI_MODEL_FALLBACK_TEXT=groq:openai/gpt-oss-120b`,
  `AI_MODEL_BRIEF_DECODER=groq:openai/gpt-oss-120b`, vision as above with Flash-Lite as the
  fallback for range_critic and technical_checker. Five fixes land first (Gemini array bounds
  in the wire schema; `sources` left out of research_partner's wire schema; an empty brief
  decode is repaired; invented-fact guards in writing and research_partner; Gemini
  `raw_prompt_token` logged), then a short guarded re-run decides whether text moves to
  gpt-oss-120b. Free tiers allow about 2 text actions a minute on Groq.
- Estimated cost: about $2–6 a month for the pilot, $170–625 a month at 2,000 students for
  the full assistant (research of 2026-10-02; re-measure from `ai_actions`).

| Capability | Stage | Input | Output | Notes |
|---|---|---|---|---|
| `brief_decoder` | Brief | brief text or photo, jury date | requirements[], deliverables[] (with counts), constraints[], open questions for faculty[], milestones[] (date, task) | Milestones are back-planned from the jury date; user confirms before they are added to the calendar and stage checklists |
| `research_partner` | Research | question and/or selected Swatchbook items and notes | answer, sources[] (title, url), themes[] (name, supporting item ids), follow-up questions[] | Themes mode reads the student's own references and finds connections. Sourced answers come from Notch's own retrieval (`craft_sources`, curated, plus open sources such as Wikimedia), never a model's web search: the model cites only passage ids it was sent, code checks every quote, and anything without a source shows "No reliable source found" (`not_found[]`) |
| `provocations` | Concept, Ideation, Motif, Mood | project research summary, palette, current sketches (optional) | 5–8 provocations: { type: question / constraint / combination / reversal, text, grounded_in (item ids) } | Never outputs images or garment descriptions presented as designs |
| `range_critic` | Range plan | range plan JSON + sketch images | observations[] { area: cohesion / gaps / color / proportion / silhouette / fabric, finding, looks involved, suggestion as a question } | Describes; never redraws |
| `technical_checker` | Tech pack, Repeats | tech pack JSON (FD) or repeat file + preflight results (TD) | issues[] { severity, location, finding, suggested fix } | Runs deterministic checks first (preflight, missing fields, grading consistency); AI explains and catches what rules miss (notes contradicting flats) |
| `writing` | any | student notes, project data, target (concept note, design statement, caption, bio), tone | draft text + what it was based on | Always in the student's voice from their notes; marked as draft until edited |
| `mock_jury` | Final (any) | full project | 8–12 questions ordered easy to hard, each with what a good answer covers | Optional practice mode: student types answers, AI gives brief feedback |
| chores | everywhere | varies | varies | Palette suggestions for colorways, tagging, layout, reference organizing |

**No image generation in v1.** If interviews show strong demand, add later only inside
the Research stage, labeled "AI reference" in the UI, the AI log and the portfolio.

### 7.3 AI transparency log
- Every capability call writes an `ai_actions` row: capability, stage, a one-line summary ("Brief decoded", "Mock jury, 12 questions", "8 colorways generated"), token counts, and provider, model, status, counted, prompt_version, latency_ms, tokens_reasoning, applied_at.
- Project page shows an **AI log** tab. Student chooses per project whether it appears on the public portfolio (`projects.show_ai_log`, default true for honesty, student can turn off).
- Portfolio shows it as a small "How AI was used" section.

### 7.4 Quotas and cost control
- Monthly free allowance per student, env `AI_MONTHLY_FREE_ACTIONS`: 100 (the mockup's "62 of 100"). Each action the student starts counts once (a mock jury session is one); cache hits, failures, retries and repair calls do not. The month is the calendar month in Asia/Kolkata.
- Hard stops: the Groq spend limit and the Gemini project cap, plus `AI_ENABLED`.
- Show remaining allowance in the Assistant drawer.
- Cache identical requests by hash (input + capability + model) for 7 days.
- Rate limit per user per minute.
- Never expose the API key to the browser.

### 7.5 UI
- **Assistant drawer** in each Workbench stage (right side on desktop, bottom sheet on mobile) listing that stage's capabilities as buttons with one-line descriptions.
- Results render as structured cards the student can accept into checklists, calendar, notes or discard.
- Everything from AI is labeled "Assistant" with the notch mark, and editable.

---

## 8. Data model additions

Add as new migrations. Do not edit applied migrations.

- `profiles.discipline text not null default 'fashion_design'`
- `project_stages`: `stage` becomes free-text key; add `label text`, `is_custom boolean default false`, `skipped_at timestamptz null`; `position` stays.
- `projects.show_ai_log boolean default true`, `projects.discipline text` (copied at creation).
- `repeats`: id, owner_id, project_id, motif_item_id, layout, offset_x_pct, offset_y_pct, tile_w_cm, tile_h_cm, dpi, settings jsonb, output_item_id, preflight jsonb, created_at.
- `colorways`: id, owner_id, project_id, source_item_id, repeat_id null, palette jsonb, output_item_id, created_at.
- `weave_drafts`: id, owner_id, project_id, name, shafts, treadles, threading int[], tieup jsonb, treadling int[], warp_colors jsonb, weft_colors jsonb, epi, ppi, created_at, updated_at.
- `samples`: id, owner_id, project_id null, stage null, photo_item_ids uuid[], technique, fibre, yarn_count, gsm, dye, recipe jsonb, mordant, wash_test, notes, tags text[], created_at.
- `craft_docs`: id, owner_id, project_id, craft, region, cluster, visited_on, artisans jsonb, tools text, steps jsonb, motifs jsonb, interventions text, created_at.
- `range_plans`: project_id pk, looks jsonb, updated_at.
- `materials`: id, owner_id, project_id, kind, name, swatch_item_id, supplier, city, unit_price, unit, qty_per_look jsonb, notes.
- `fittings`: id, project_id, look_no, fit_no, fitted_on, photo_item_ids uuid[], issues text, changes text, next_steps text.
- `ai_actions`: id, owner_id, project_id null, capability, stage null, summary, input_hash, output jsonb, tokens_in, tokens_out, created_at.
- `print_partners`: id, name, city, type, services text[], contact jsonb, notes, active.
- `print_exports`: id, owner_id, project_id null, preset, source_item_id, preflight jsonb, storage_path, partner_id null, sent_at null, created_at.

RLS: owner-only on everything above, except `print_partners` (read for all logged-in users, write admin only) and published-project reads for tables that appear on public portfolio pages (`craft_docs` with consented artisans only, `fittings`, `range_plans`, `samples` linked to published projects, `ai_actions` summaries when `show_ai_log` is true).

---

## 9. Milestones

Insert **B0** into the current work at the earliest safe point (before or during M4–M6),
then add N1–N6 after the core loop.

**B0: Branch-aware core (small, do early)**
- [ ] `profiles.discipline` and onboarding step
- [ ] Discipline templates in `src/lib/disciplines/`
- [ ] `project_stages` flexible (labels, custom, skip), project creation copies template
- [ ] Workbench stage track supports any stage count
- [ ] Mock data: one FD project and one TD project

**N1: Branch foundation (2 weeks)**
- [ ] Discipline-specific sidebar tools and stage tools
- [ ] Assistant drawer shell (no AI yet), stage checklists from templates
- [ ] Settings: change discipline, edit stages

**N2: Textile toolkit v1 (3 weeks)**
- [ ] Repeat Maker with edge check and real-size export
- [ ] Preflight library for fabric prints (section 6.1)
- [ ] Colorway Studio
- [ ] Sample Log

**N3: AI assistant v1 (3 weeks)**
- [ ] AI server routes, env model, quotas, caching, rate limits
- [ ] `ai_actions` log + AI log tab + portfolio section
- [ ] brief_decoder, research_partner (with sources and themes), writing, mock_jury
- [ ] **Test with NIFT Chennai FD and TD students here**

**N4: Fashion Design toolkit (3 weeks)**
- [ ] Range Planner, Line-up Generator, Fabric and Trims Tracker, Fit Log, Croqui Library
- [x] range_critic, technical_checker (FD), provocations (round 3: /api/ai/range_critic,
  /api/ai/technical_checker, /api/ai/provocations; the Range Planner's counted notes are
  Notch's own rules and are saved as plain notes, not the Assistant's)

**N5: Textile toolkit v2 (2–3 weeks)**
- [ ] Weave Draft Studio with WIF export
- [ ] Craft Cluster Documenter with consent handling
- [ ] Motif Tracer
- [x] technical_checker (TD) (round 3: on a Repeat Maker repeat and its saved print check)

**N6: Print Studio (2 weeks)**
- [ ] Paper preflight + all export presets
- [ ] Print partners table and handoff flow
- [ ] Chennai pilot partners added

**Minimum if time runs short:** Repeat Maker with preflight, Range Planner, Brief Decoder,
Mock Jury, AI log.

---

## 10. Risks and counters

- **Craft facts:** AI can be confidently wrong about regional crafts. Always cite; say "not sure" when unsourced. Later: partner with craft experts or repositories.
- **Adobe habits:** complement Photoshop and Illustrator, don't replace them. Export PNG, TIFF, SVG, PDF everywhere.
- **Faculty skepticism:** show faculty the AI log early. A few faculty allies matter more than any feature.
- **Scope:** 13 tools and 7 AI capabilities is a lot for one developer. Protect the minimum list above.
- **Cost:** AI quotas and caching from day one.

## 11. Interview questions (Chennai)

**Textile students:** How do you make repeats and colorways today, and in what software?
What went wrong the last time you sent a file for printing? How do you record samples?

**Fashion Design students:** How do you plan your range? How do you track fittings?
What would you want an AI to check in your work?

**Both:** What does your faculty allow with AI, and what would make them comfortable with it?