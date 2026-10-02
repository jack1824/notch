# Data model (Supabase)

One principle: **everything a student saves is an `item`.** Images, links, notes, sketches
and later swatches and voice notes all share one table, so anything can be dragged
anywhere. Projects reference items; they never copy them.

Write each table as a migration in `supabase/migrations/`. Generate TypeScript types with
`npx supabase gen types typescript --local > src/lib/database.types.ts` and build
app-level types in `src/lib/types.ts` on top of them.

## The local store (L0, until M4)

Until Supabase arrives (docs/BUILD_PLAN.md, the order note), the same tables live in one JSON
file on the student's own machine, so every feature is built for real first:

- `.data/notch.json` (gitignored) holds every table below (`profiles` to `calendar_entries`,
  and since step 3 the N1–N6 tables, `craft_sources`, `research_places` and `research_runs`)
  as arrays of rows, keyed by table name (`src/lib/store/tables.ts`), with the seed version it
  was written at. It starts from the mock data (`src/lib/store/seed.ts`). `NOTCH_DATA_DIR`
  moves it. The toolkit tables use their engines' row types (`src/lib/<engine>/types.ts`), so
  the store and the engines agree.
- **Migrations: the student's rows are never wiped.** When the tables change shape (a new
  column), `SEED_VERSION` goes up by one and `src/lib/store/migrations.ts` gets the step that
  upgrades a store written at the version before (`MIGRATIONS[n]`, keyed by the version it
  produces; give old rows the column's default, never drop or reset anything). On reading an
  older file, `db.ts` applies the missing steps in order and writes the file once (reads that
  arrive together share the one upgrade). A file written by newer code is read as is. A
  versioned file with no step leading to the code's version (SEED_VERSION raised before its
  step was written, as a dev server reloading between the two edits sees it) is never
  replaced: every read and write fails with `StoreVersionError` (logged), the file stays
  byte for byte as it was, and the next read after the step lands upgrades it. Only a file
  without a version, which predates migrations, is started again from the seed, after a copy
  is kept beside it as `notch.v0.{time}.json` (logged as a warning). Content-only changes to
  the mock data reach a store through the `/dev` reset, not a version bump. Still **write the
  step before raising `SEED_VERSION`**, so the app keeps working between the two edits.
  Versions so far: 1 (L0), 2 (M5: `items.alt_text`), 3 (below). The migration tests upgrade a
  copy of the store on this machine and of any `notch.v{n}.*.json` copy beside it, read only.
- **Step 3 (N2–N6, SEED_VERSION 3):** adds `repeats`, `colorways`, `weave_drafts`, `samples`,
  `craft_docs`, `range_plans`, `materials`, `fittings`, `print_partners`, `print_exports`,
  `ai_actions`, `craft_sources`, `research_places` and `research_runs`, and gives every item
  `credit`, `licence` and `source_ref` (null). The rows every store shares join an existing
  store too: the print partner placeholders, the live curated craft sources and the research
  places. The personas' demo rows (Aditi's repeat, colorway, weave draft, two samples and craft
  study; Kabir's range plan, materials and two fittings, `src/lib/mock/toolkit.ts`) join an
  existing store only where their student and project are still there (the project still
  theirs) and their ids are free, so each tool opens on something; they point only at items
  the seed already has, references to missing rows are dropped, and nothing is added to the
  student's own tables. A store without the personas gets no demo rows. Never a student's own
  row is replaced.
- Toolkit edits are in `src/lib/store/edits-toolkit.ts`, the AI log's in `edits-ai.ts` and
  the research store's in `edits-research.ts`, beside the core `edits.ts`; the server-only
  saves that fetch or store files (`storeResearchItem`, `storePrintExport`,
  `deleteGeneratedAsset`) are in `student.ts`.
- Uploaded files go to `.data/uploads/{owner_id}/{item_id}.{ext}`, the same path an item's
  `storage_path` takes in the `items` bucket, and are served from
  `/api/files/{owner_id}/{item_id}.{ext}` (`src/lib/files.ts`, `fileHref`). A picture added
  to a saved link ("Add the picture") is `{item_id}-{attempt}.{ext}`, a name per attempt, so
  two adds at once never share a file and the one that loses removes only its own. Images
  only: JPEG, PNG, WebP, GIF and AVIF, up to 15 MB, checked by their bytes. Print Studio's
  exports are `{export_id}.{ext}` beside them: those images, PDF or TIFF, up to 50 MB
  (`MAX_EXPORT_BYTES`; over 16 MB they are posted to a route handler, as server actions stop
  there), and `/api/files` serves PDF and TIFF as downloads (`Content-Disposition: attachment`).
- Reads go through `readTables()`; the data layers (`src/lib/data/`) build each page's view
  from the tables with pure functions, tested on the seed.
- Every change is a pure function in `src/lib/store/edits.ts` that edits a copy of the tables,
  checks the rows belong to the signed-in student and keeps the rules RLS will keep (a slug
  unique per owner, publishing needs a brief and a final look). The server actions in
  `src/app/studio/actions.ts` validate their input, run one edit through `writeTables()`
  (queued, written atomically) and revalidate the pages.
- The signed-in student is a development persona (the `notch-persona` cookie, switched on
  `/dev`). `/dev` also resets the store to the seed.

M4 moves these tables to Supabase migrations with the same columns, swaps `readTables()` and
the edits for queries, and moves the files to the storage buckets below.

## Tables

### `profiles`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | = `auth.users.id` |
| `username` | text unique | lowercase, `^[a-z0-9_]{3,30}$`, used in `/[username]` |
| `full_name` | text | |
| `bio` | text | |
| `discipline` | text not null default `fashion_design` | a key: `fashion_design`, `textile_design` now; other branches (`knitwear_design`, `fashion_communication`...) later without changing the type. Chosen at onboarding, changeable in settings. Shown through the label registry in `src/lib/disciplines/` ("Textile design"). B0 (docs/BRANCH_AI_PLAN.md §3); until B0 the mock data stores the label |
| `year` | text | e.g. "Final year" |
| `city` | text | |
| `available_from` | date null | "Open to internships from January" |
| `portfolio_theme` | text | `light` or `dark`, default `light` |
| `contact_email`, `instagram`, `linkedin` | text null | |
| `created_at` | timestamptz | |

### `projects`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `owner_id` | uuid FK profiles | |
| `title` | text | |
| `slug` | text | unique per owner, used in `/[username]/[project]` |
| `description` | text | one line |
| `color` | text | main hex, used as Studio accent and bars |
| `palette` | jsonb | `[{ "name": "Madder red", "hex": "#8E3328" }]` |
| `template` | text | portfolio generator template, default `editorial` |
| `due_date` | date null | |
| `look_count` | int null | planned number of looks, shown on Today ("6 looks"); added at M3 |
| `sort_order` | int | order on the portfolio |
| `status` | text | `active`, `archived` |
| `published_at` | timestamptz null | null = not published |
| `verified_at` | timestamptz null | faculty verification, later |
| `hero_item_id` | uuid null FK items | |
| `discipline` | text | the owner's discipline when the project was made; picks its stage template and tools (B0) |
| `show_ai_log` | boolean default true | show "How AI was used" on the public project page (BRANCH_AI_PLAN.md §7.3) |
| `created_at`, `updated_at` | timestamptz | |

### `project_stages`
One row per project per stage. Creating a project copies its discipline's stage template
(`src/lib/disciplines/`) into these rows: 9 for Fashion Design, 8 for Textile Design, and the
seven `general` stages (brief, research, moodboard, sketches, fabric, techpack, final) for
branches without a template yet. Students can rename, skip,
reorder or add stages per project.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `project_id` | uuid FK | |
| `stage` | text | a key from the template (`brief`, `range`, `motif`...) or a custom one; unique per project (`unique (project_id, stage)`); used as the chapter anchor, so lowercase letters, digits and underscores |
| `label` | text | the stage name shown on the Workbench and as the chapter name ("Range plan"); copied from the template, editable |
| `is_custom` | boolean default false | added by the student, not from the template |
| `skipped_at` | timestamptz null | skipped stages are left out of progress and hidden on the portfolio |
| `position` | int | 1 to N, the order |
| `title` | text null | custom chapter title, e.g. "Wet earth, rust and the first grey sky" |
| `body` | text null | rich text as markdown |
| `completed_at` | timestamptz null | drives the Tape |
| `checklist` | jsonb | `[{ "label": "Bill of materials", "done": false }]` |

### `items`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `owner_id` | uuid FK | |
| `kind` | text | `image`, `link`, `note` (later: `swatch`, `voice`, `sketch`) |
| `title` | text null | up to 200 characters; for a saved link, the page's title tidied (never its picture description) |
| `note` | text null | up to 2000 characters, line breaks kept |
| `alt_text` | text null | what the picture shows, in the student's words, up to 300 characters; images only. Written where the title is edited ("Edit details"). Public pages read a picture out by its `alt_text`, then its `title`; with neither it stays decorative. Never filled in from a page's tags (og:image:alt, a pin's title) |
| `storage_path` | text null | for images |
| `url` | text null | for links, and the page a saved picture came from (a pin `/pin/{id}/`, a post `/p/{code}/`, a site's canonical page), tracking parameters removed |
| `source` | text | `upload`, `camera`, `share_sheet`, `instagram`, `pinterest`, `web`, `research`. A saved link names the platform it resolves to (`pinterest`, `instagram`, `web`), pasted or shared; `share_sheet` is for pictures shared from the gallery; `research` for a resource saved from the Assistant's research (step 3) |
| `source_label` | text null | e.g. "Fort Kochi", "Ajrakh board"; for a saved link, the credit: the pinner, "@handle" or the site's name; for a research save, the publisher or institution |
| `credit` | text null | step 3: a research save's ready credit line, up to 300 characters, built by code from the source's own record (never by a model); null otherwise |
| `licence` | text null | step 3: a research save's licence label, up to 120 characters ("CC0", "CC BY-SA 4.0"); null otherwise |
| `source_ref` | text null | step 3: a research save's stable reference ("vam:O132500", "doi:10.1080/..."), so a resource already saved shows as saved and can be checked again; null otherwise. A research save never fills the student's `note`, `alt_text` or tags |
| `palette` | jsonb | 1–5 `{name, hex}`, most used first (Palette naming below); `[]` for notes, links without a picture, and pictures whose colors have not been read yet |
| `tags` | text[] | the palette names first, then the student's own ("Someday"); AI tags later. At most 20 of the student's own (`MAX_TAGS`), the palette's names on top, so naming the colors never drops a tag the student chose |
| `width`, `height` | int | |
| `canvas_x`, `canvas_y`, `canvas_rotation` | real null | Cutting table position |
| `created_at` | timestamptz | |

### `project_items`
| Column | Type | Notes |
|---|---|---|
| `project_id` | uuid FK | |
| `item_id` | uuid FK | |
| `stage` | text null | null = project references strip; otherwise the stage it is shown in |
| `position` | int | order within the stage |
| PK | (`project_id`, `item_id`, `stage`) | |

Postgres does not allow a nullable column in a primary key: the M6 migration uses a
surrogate `id` plus `unique nulls not distinct (project_id, item_id, stage)`. Stages can now
be renamed and custom (B0), so links keep the stage key, which never changes when a stage
is renamed (only `label` does).

### `tech_packs`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `project_id` | uuid FK | |
| `look_name` | text | "Look 3, the rain dress" |
| `sizes` | text[] | default `{XS,S,M,L}` |
| `sample_size` | text | default `M` |
| `measurements` | jsonb | `[{ "code": "A", "name": "Bust, 2.5 below armhole", "values": {"XS":83,...}, "tolerance": 1 }]`. `values` may be missing a size (blank cell) |
| `bom` | jsonb | `[{ "item": "Shell fabric", "details": "...", "qty": "2.8 m" }]` |
| `flats` | jsonb | `{ "front": item_id \| null, "back": item_id \| null, "callouts": [{ "flat": "front", "x": 0.22, "y": 0.29, "label": "A" }] }`. Callout x/y are 0–1 of that flat's box; front/back are null until a flat image is uploaded (the builder shows an SVG flat) |
| `updated_at` | timestamptz | |

### `generated_assets`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `owner_id`, `project_id` | uuid FK | |
| `kind` | text | `motion_ad`, `reel`, `pdf` |
| `status` | text | `rendering`, `ready`, `failed` |
| `storage_path` | text null | |
| `settings` | jsonb | camera move, depth strength (0–100), text on the ad, length, format, credit on/off |
| `created_at` | timestamptz | |

### `events`
| Column | Type | Notes |
|---|---|---|
| `id` | bigint identity PK | |
| `owner_id` | uuid | whose portfolio |
| `project_id` | uuid null | |
| `type` | text | `view`, `pdf_download`, `contact_click`, `asset_save` |
| `source` | text | `instagram`, `qr`, `linkedin`, `search`, `direct` (from `?ref=` or referrer) |
| `viewer_kind` | text | `anonymous`, `student`, `brand` |
| `viewer_meta` | jsonb null | for brand viewers later: role, org type, city |
| `duration_ms` | int null | time on page |
| `created_at` | timestamptz | |

Insert views from a server route (not the client) with basic rate limiting by IP hash, and
never store raw IP addresses.

### `calendar_entries` (small, for "Coming up")
`id`, `owner_id`, `date`, `title`, `kind` (`personal`, `industry`).

### Branch toolkits, AI assistant and Print Studio (N1–N6)

From docs/BRANCH_AI_PLAN.md §8. Each is a new migration in its milestone; never edit an
applied migration. `owner_id` is always `profiles.id`. Screens are in docs/SCREENS.md §13–27.

#### `repeats` (Repeat Maker, N2)
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `owner_id` | uuid FK | |
| `project_id` | uuid FK | |
| `motif_item_id` | uuid FK items | the motif image |
| `layout` | text | `straight`, `half_drop`, `brick`, `mirror`, `custom` |
| `offset_x_pct`, `offset_y_pct` | numeric | custom drop and step offsets |
| `tile_w_cm`, `tile_h_cm` | numeric | real-world tile size |
| `dpi` | int | export resolution, default 300 |
| `settings` | jsonb | scale, rotation, spacing, background color |
| `output_item_id` | uuid null FK items | the exported repeat, saved as an item |
| `preflight` | jsonb | the last preflight results (§6.1) |
| `created_at` | timestamptz | |

#### `colorways` (Colorway Studio, N2)
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `owner_id` | uuid FK | |
| `project_id` | uuid FK | |
| `source_item_id` | uuid FK items | the print it recolors |
| `repeat_id` | uuid null FK repeats | when made from a repeat |
| `palette` | jsonb | `[{ "name", "hex" }]`, the target colors |
| `output_item_id` | uuid null FK items | |
| `created_at` | timestamptz | |

#### `weave_drafts` (Weave Draft Studio, N5)
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `owner_id` | uuid FK | |
| `project_id` | uuid FK | |
| `name` | text | |
| `shafts`, `treadles` | int | v1 limits: 8 shafts, 10 treadles |
| `threading`, `treadling` | int[] | |
| `tieup` | jsonb | |
| `warp_colors`, `weft_colors` | jsonb | color sequences |
| `epi`, `ppi` | int | ends and picks per inch |
| `created_at`, `updated_at` | timestamptz | |

#### `samples` (Sample Log, N2)
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `owner_id` | uuid FK | |
| `project_id` | uuid null FK | |
| `stage` | text null | the stage key it belongs to |
| `photo_item_ids` | uuid[] | |
| `technique` | text | `woven`, `block_print`, `screen_print`, `digital_print`, `dyed`, `embroidered`, `other` |
| `fibre`, `yarn_count`, `dye`, `mordant`, `wash_test` | text null | |
| `gsm` | numeric null | |
| `recipe` | jsonb | dye recipe rows |
| `notes` | text null | |
| `tags` | text[] | |
| `created_at` | timestamptz | |

#### `craft_docs` (Craft Cluster Documenter, N5)
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `owner_id` | uuid FK | |
| `project_id` | uuid FK | |
| `craft`, `region`, `cluster` | text | |
| `visited_on` | date null | |
| `artisans` | jsonb | `[{ name, role, consent: boolean, credit_as }]`; artisans without recorded consent never appear on public pages |
| `tools` | text | |
| `steps` | jsonb | ordered process steps, each with photo item ids and notes |
| `motifs` | jsonb | `[{ item_id, name, meaning_as_told }]` |
| `interventions` | text | proposed design interventions |
| `created_at` | timestamptz | |

Open question: row level security cannot hide one artisan inside a jsonb array, so either
public pages read craft docs through a view or server function that drops unconsented
artisans, or artisans move to their own table with their own policy (safer).

#### `range_plans` (Range Planner, N4)
| Column | Type | Notes |
|---|---|---|
| `project_id` | uuid PK FK | one plan per project |
| `owner_id` | uuid FK | added at step 3 (see below) |
| `looks` | jsonb | rows of looks, each with cells per garment slot (top, bottom, dress, outerwear, accessory): sketch item id, category, length, color, fabric |
| `updated_at` | timestamptz | |

#### `materials` (Fabric and Trims Tracker, N4)
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `owner_id` | uuid FK | |
| `project_id` | uuid FK | |
| `kind` | text | `fabric`, `trim` |
| `name` | text | |
| `swatch_item_id` | uuid null FK items | |
| `supplier`, `city` | text null | |
| `unit_price` | numeric null | |
| `unit` | text | `m`, `piece`, `card` |
| `qty_per_look` | jsonb | look number to quantity |
| `notes` | text null | |

Feeds the tech pack's bill of materials.

#### `fittings` (Fit Log, N4)
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `owner_id` | uuid FK | added at step 3 (see below) |
| `project_id` | uuid FK | |
| `look_no`, `fit_no` | int | fit 1, 2, 3 of each look |
| `fitted_on` | date | |
| `photo_item_ids` | uuid[] | front, side, back |
| `issues`, `changes`, `next_steps` | text | |

`range_plans` and `fittings` carry `owner_id` like every other table (decided at step 3:
simpler and faster owner checks and policies; it always equals the project's owner). Looks
are numbered by position, so fittings and materials' `qty_per_look` follow the plan's
renumbering when looks move or go (`saveRangePlan`); a plan saved with fewer looks than it had
loses its last looks, and a removed look's fittings are deleted only when the student says so. Still
open: a `measured jsonb` column for the measurements taken at a fitting (the comparison takes
them as input until then, src/lib/fit/types.ts), a `title` on `samples` (the Sample Log writes
one from the first photo or the technique and fibre), and storing each colorway target's
source hex (src/lib/colorway/types.ts).

#### `ai_actions` (AI transparency log, N3)
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `owner_id` | uuid FK | |
| `project_id` | uuid null FK | |
| `capability` | text | `brief_decoder`, `research_partner`, `provocations`, `range_critic`, `technical_checker`, `writing`, `mock_jury`, `chore` |
| `stage` | text null | the stage key it ran in |
| `summary` | text | one line: "Brief decoded", "Mock jury, 12 questions" |
| `input_hash` | text | sha256 of capability, prompt version, model, owner and input (src/lib/ai/run.ts); the cache key for `AI_CACHE_DAYS` |
| `output` | jsonb null | the structured result; null for a failed action |
| `tokens_in`, `tokens_out`, `tokens_reasoning` | int | cost tracking (reasoning tokens bill as output) |
| `provider` | text null | `groq`, `gemini` (`nvidia` in development evals only) |
| `model` | text null | the model id that answered |
| `status` | text | `ok` or `failed` (failures after a provider call are logged) |
| `counted` | boolean | used one of the month's free actions (`AI_MONTHLY_FREE_ACTIONS`); never for failures, cache hits (which write no row), retries or repairs |
| `prompt_version` | int | the capability's prompt version |
| `latency_ms` | int | the whole action |
| `applied_at` | timestamptz null | when the student added the result to their work |
| `created_at` | timestamptz | when the action started, as the pipeline reports it, kept only within 15 minutes before the row is written (`MAX_ACTION_AGE_MS`); otherwise the time it is written, so a row can never be dated out of the month's count or the last minute |

The allowance counts `counted` rows of the calendar month in Asia/Kolkata; the per-minute
rate counts every row of the last 60 seconds; the cache answers with the newest `ok` row of
the same hash, student and capability within `AI_CACHE_DAYS` (`src/lib/store/edits-ai.ts`).

#### `print_partners` (Print Studio, N6)
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `name`, `city` | text | Chennai first |
| `type` | text | `textile`, `paper` |
| `services` | text[] | |
| `contact` | jsonb | WhatsApp, email, address |
| `notes` | text null | |
| `active` | boolean | |

Until N6's Chennai pilot partners are added, the table holds the mockup's bracketed
placeholders only ("[Digital textile printer]", src/lib/print/partners.ts), never invented
businesses; a send to a placeholder records no `partner_id`.

#### `print_exports` (Print Studio, N6)
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `owner_id` | uuid FK | |
| `project_id` | uuid null FK | |
| `preset` | text | `fabric_sample`, `a3_jury_board`, `a2_display_board`, `a4_portfolio`, `tech_pack`, `spec_sheet`, `colorway_sheet` |
| `source_item_id` | uuid FK items | |
| `preflight` | jsonb | the results when it was exported |
| `storage_path` | text | |
| `partner_id` | uuid null FK print_partners | |
| `sent_at` | timestamptz null | |
| `created_at` | timestamptz | |

An export whose print check has an error is refused; each send to a partner is recorded (a
second send of the same file is a row of its own). `storage_path` is
`{owner_id}/{export_id}.{ext}` (PNG, JPEG, WebP, PDF or TIFF, up to 50 MB).

#### `craft_sources` (research, step 3)
The curated reading list for sourced answers: passages a person checked against their pages.
Read by every student; written by admins only (later a faculty review).

| Column | Type | Notes |
|---|---|---|
| `id` | text PK | from the list: `gi-15`, `ajrakh-vam-O132500` |
| `craft` | text | "Kanchipuram silk weaving" |
| `aliases` | text[] | other spellings |
| `region` | text | |
| `title`, `url`, `publisher` | text | https only |
| `kind` | text | `SOURCE_KINDS` in src/lib/ai/sources/record.ts (`gi_registry`, `museum_record`, `encyclopedia`, `government_report`, `article`...) |
| `passage` | text null | up to 2,000 characters; null for `link_only` rows, whose terms forbid storing the text |
| `page` | text null | |
| `licence` | text | |
| `terms_note` | text null | what the source's terms allow |
| `use` | text | `quote` or `link_only` |
| `status` | text | `live`, `held` or `retired` |
| `flags` | text[] | problems found on the source |
| `conflict_group` | text null | rows that disagree share a group and are sent together; the model never picks one. A group with one live row (its other side held, or a page not on the list) is one-sided: that row's `notes` say what the other side says (`craftSourceConflicts`) |
| `notes` | text null | the curator's note |
| `gi_facts` | jsonb null | GI registry facts as the registry gives them |
| `checked_on`, `first_checked_on` | date | |
| `reviewed_by`, `reviewed_on` | text null, date null | faculty review, later |

Seeded at step 3 from `src/lib/mock/craft-sources.json`: the 86 live quotable rows and the 3
Global InCH rows as link only (no passage kept anywhere). The 11 D'source rows are held (spam
was found injected on the site) and stay in the file, out of the store. Only `live` `quote`
rows with a passage are ever sent to a model (`craftSourcePassages`). Disagreements come from
`craftSourceConflicts`: five groups in the store (two one-sided, with a note), and
`kanchipuram-weaver-counts` once the D'source rows are released (its numbers are only in the
held row).

#### `research_places` (research, step 3)
Places to go and see, Chennai first, with verified facts only: every row cites its page.

| Column | Type | Notes |
|---|---|---|
| `id` | text PK | `dakshinachitra` |
| `name`, `city` | text | |
| `crafts`, `regions`, `topics` | text[] | for matching a question; crafts in `craft_sources`' names |
| `what_is_there` | text | from the cited page |
| `access_rules` | text null | only when a page says so |
| `contact_url` | text null | |
| `source_url` | text | the page the facts come from |
| `checked_on` | date | |

Seeded with DakshinaChitra, the Kalakshetra Craft Centre, the Weavers' Service Centre in
Chennai, the Handloom Design Resource Centre in Kancheepuram and the Calico Museum (booking
rules from Gujarat Tourism). Left out until verified on a page: Roja Muthiah Research Library,
the Government Museum in Egmore, the Calico Museum's photo ban.

#### `research_runs` (research, step 3; owner only)
One research request and what it found, written at the start, after the resources and when
done (`saveResearchRun`).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `owner_id` | uuid FK | |
| `project_id` | uuid null FK | |
| `stage` | text null | a stage key of that project |
| `question` | text | up to 500 characters |
| `scope` | text | `all`, `objects`, `images`, `read`, `watch`, `places` |
| `plan`, `answer`, `sources_status` | jsonb null | shapes owned by src/lib/research |
| `resources`, `passages` | jsonb | the cards (R1..R24) and the passages sent |
| `status` | text | `running`, `complete`, `partial`, `no_results`, `resources_only`, `stopped`, `failed` |
| `ai_action_id` | uuid null FK ai_actions | the written answer's row |
| `counted` | boolean | |
| `created_at` | timestamptz | |
| `expires_at` | timestamptz | `created_at` + 28 days (the V&A's limit on stored API data); an expired run is refused on read and removed when the next run starts (`saveResearchRun` runs `expireResearchRuns`); the answer stays only in `ai_actions.output` |

Saving a resource re-reads it from the student's own unexpired run, never from what the
browser sends (`ownResearchRun`, then `storeResearchItem`).

## Storage buckets

| Bucket | Access | Holds |
|---|---|---|
| `items` | private, owner only | Swatchbook uploads. Path `{owner_id}/{item_id}.{ext}` (a picture added to a saved link: `{owner_id}/{item_id}-{attempt}.{ext}`) |
| `portfolio` | public read | Images copied or referenced when a project is published |
| `assets` | private, owner; public signed URLs when published | Motion ads, reels, PDFs |

When a project is published, images used in its stages are made available under
`portfolio/{owner_id}/{project_id}/`. Unpublishing removes them. Swatchbook originals stay
private.

## Row level security

Enable RLS on every table.

- `profiles`: anyone can read (portfolios are public); only the owner can update.
- `projects`: owner full access; anyone can `select` where `published_at is not null`.
- `project_stages`, `project_items`, `tech_packs`: owner full access; anyone can `select`
  when the parent project is published.
- `items`: owner only. Public pages read published images from the `portfolio` bucket,
  never from `items`.
- `generated_assets`: owner only.
- `events`: insert only via a server route using the service role; owner can `select`
  their own rows.
- `calendar_entries`: owner only.
- Branch toolkits, AI assistant and Print Studio (N1–N6): owner only on every table, with
  these exceptions:
  - `print_partners`: any logged-in user can `select`; only admins write.
  - Tables that appear on public portfolio pages: anyone can `select` rows linked to a
    published project: `craft_docs` (with consented artisans only, see its open question),
    `fittings`, `range_plans`, `samples` (linked to a published project).
  - `ai_actions`: the public sees only summaries (capability, stage, summary, date) of
    published projects with `show_ai_log` true. RLS works on rows, not columns, so expose
    these through a view or server query that selects only those columns; never let the
    public read `output` or `input_hash` (`publicAiLog` in src/lib/data/ai-log.ts is that
    query on the local store).
  - `craft_sources` and `research_places`: any logged-in user can `select`; only admins
    write. `research_runs`: owner only.

## Palette naming (`src/lib/palette.ts`)

1. **Read in the browser, before saving** (`readImage` in `src/lib/image-prep.ts`): decode the
   picture, draw a copy at most 128 px on its longest side, and quantize its pixels with
   node-vibrant's MMCQ (`src/lib/palette-extract.ts`: `node-vibrant/browser` over a pixel
   ImageClass, so it needs no DOM). Use every quantized color with its population, not the
   Vibrant/Muted role swatches, which can be made up (population 0) and miss a picture's main
   colors. The read gives up after 1.5 s and the save goes ahead without a palette.
2. **Name each color** by its nearest match (CIEDE2000, `ciede2000` in `src/lib/color.ts`) in
   a curated list of 66 fashion and Indian textile names (`PALETTE_NAMES`), e.g. Madder red,
   Laterite, Indigo, Turmeric, Kumkum, Raw khadi, Monsoon grey, Moss, Rust, Sand, Ivory,
   Charcoal, Temple ochre, Faded denim. Every name the mock data uses keeps its hex; other
   names are at least 7.5 apart. Settle a name before it ships: renaming leaves the old name
   in stored palettes and tags.
3. **Choose 1–5** (`namePalette`): colors with the same name form one group (populations add
   up; the group keeps the hex of its most used member, the picture's own color, not the
   list's). Take groups most used first while they cover at least 2% of the picture,
   skipping one closer than 6 to a chosen color and a fourth neutral (C\*ab under 12); with
   room left, chromatic groups down to 0.5% (a red thread on khadi). Most used first, so
   `palette[0]` is the tile and loading color. Never invents a color; `[]` when nothing was
   read.
4. **Store `{name, hex}`.** The browser sends hexes only (repeated `palette` form fields,
   `appendImageFacts`); the server names them again (`paletteFromHexes`) and never trusts a
   name from the browser. The names become the item's first tags (`withPaletteTags`).
5. **Pictures saved without one** (shares, saved links, reads that timed out) are filled in
   by the browser: the Swatchbook (and the share page) reads them in order until 8 give
   colors or 16 have been tried (`readPalettes`, same-origin `/api/files` or object URLs
   only, so the canvas is never tainted) and saves them with one `saveItemPalettes` call,
   which only fills empty palettes and also corrects the picture's size. A picture that
   gives no colors (missing, undecodable, blank) is skipped for the rest of the browser
   session (sessionStorage), so it never holds back the others.
6. **The Swatchbook works by name**: the color filter row counts palette entries by name
   (each dot drawn in its name's reference hex) and groups them by CIE76 distance; "Looks
   similar" ranks pictures by shared names (`src/lib/swatchbook.ts`).

## Insight rules for Front Row (v1, rule based)

Show at most 3, in this priority:

1. **Lead project:** if one project has at least 2x the views of the next and is not
   first in `sort_order`: "{project} gets {n} times more attention than your other work.
   Put it first." Action: move it to the top.
2. **Tech pack attention:** if tech pack chapters have the longest average `duration_ms`
   and some published projects have no tech pack: "Recruiters spend the longest on your
   tech pack pages." Action: open a project missing one.
3. **Best source:** the source with the most views this period: "Your {source} brought
   {n} visits." Action: copy the link with that `ref`.
4. **Nothing yet:** "Share your portfolio link to start seeing who looks."

Only show numbers that come from real data.
