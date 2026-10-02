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

- `.data/notch.json` (gitignored) holds the core tables below (`profiles` to
  `calendar_entries`; the N1–N6 tables join in their milestones) as arrays of rows, keyed by
  table name (`src/lib/store/tables.ts`), with the seed version it was written at. It starts
  from the mock data (`src/lib/store/seed.ts`). `NOTCH_DATA_DIR` moves it.
- **Migrations: the student's rows are never wiped.** When the tables change shape (a new
  column), `SEED_VERSION` goes up by one and `src/lib/store/migrations.ts` gets the step that
  upgrades a store written at the version before (`MIGRATIONS[n]`, keyed by the version it
  produces; give old rows the column's default, never drop or reset anything). On reading an
  older file, `db.ts` applies the missing steps in order and writes the file once (reads that
  arrive together share the one upgrade). A file written by newer code is read as is. Only a
  file no step leads from is started again from the seed, after a copy is kept beside it as
  `notch.v{version}.{time}.json` (logged as a warning). Content-only changes to the mock data
  reach a store through the `/dev` reset, not a version bump. Versions so far: 1 (L0), 2 (M5:
  `items.alt_text`).
- Uploaded files go to `.data/uploads/{owner_id}/{item_id}.{ext}`, the same path an item's
  `storage_path` takes in the `items` bucket, and are served from
  `/api/files/{owner_id}/{item_id}.{ext}` (`src/lib/files.ts`, `fileHref`). A picture added
  to a saved link ("Add the picture") is `{item_id}-{attempt}.{ext}`, a name per attempt, so
  two adds at once never share a file and the one that loses removes only its own. Images
  only: JPEG, PNG, WebP, GIF and AVIF, up to 15 MB, checked by their bytes.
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
| `source` | text | `upload`, `camera`, `share_sheet`, `instagram`, `pinterest`, `web`. A saved link names the platform it resolves to (`pinterest`, `instagram`, `web`), pasted or shared; `share_sheet` is for pictures shared from the gallery |
| `source_label` | text null | e.g. "Fort Kochi", "Ajrakh board"; for a saved link, the credit: the pinner, "@handle" or the site's name |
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
| `project_id` | uuid FK | |
| `look_no`, `fit_no` | int | fit 1, 2, 3 of each look |
| `fitted_on` | date | |
| `photo_item_ids` | uuid[] | front, side, back |
| `issues`, `changes`, `next_steps` | text | |

`range_plans` and `fittings` have no `owner_id`: their policies check ownership through
`projects`. Adding `owner_id` (as every other table has) would make the policies simpler
and faster; decide when N4's migration is written.

#### `ai_actions` (AI transparency log, N3)
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `owner_id` | uuid FK | |
| `project_id` | uuid null FK | |
| `capability` | text | `brief_decoder`, `research_partner`, `provocations`, `range_critic`, `technical_checker`, `writing`, `mock_jury`, `chore` |
| `stage` | text null | the stage key it ran in |
| `summary` | text | one line: "Brief decoded", "Mock jury, 12 questions" |
| `input_hash` | text | capability + model + input; also serves the 7-day cache and the per-minute rate limit |
| `output` | jsonb | the structured result |
| `tokens_in`, `tokens_out` | int | cost tracking and the monthly allowance |
| `created_at` | timestamptz | |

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
    public read `output` or `input_hash`.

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
