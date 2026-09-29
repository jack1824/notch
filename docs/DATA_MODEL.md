# Data model (Supabase)

One principle: **everything a student saves is an `item`.** Images, links, notes, sketches
and later swatches and voice notes all share one table, so anything can be dragged
anywhere. Projects reference items; they never copy them.

Write each table as a migration in `supabase/migrations/`. Generate TypeScript types with
`npx supabase gen types typescript --local > src/lib/database.types.ts` and build
app-level types in `src/lib/types.ts` on top of them.

## Tables

### `profiles`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | = `auth.users.id` |
| `username` | text unique | lowercase, `^[a-z0-9_]{3,30}$`, used in `/[username]` |
| `full_name` | text | |
| `bio` | text | |
| `discipline` | text | e.g. "Textile design" |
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
| `created_at`, `updated_at` | timestamptz | |

### `project_stages`
One row per project per stage, created with the project (7 rows).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `project_id` | uuid FK | |
| `stage` | text | `brief`, `research`, `moodboard`, `sketches`, `fabric`, `techpack`, `final` |
| `position` | int | 1–7 |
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
| `title` | text null | |
| `note` | text null | |
| `storage_path` | text null | for images |
| `url` | text null | for links, and original source URL |
| `source` | text | `upload`, `camera`, `share_sheet`, `instagram`, `pinterest`, `web` |
| `source_label` | text null | e.g. "Fort Kochi", "Ajrakh board" |
| `palette` | jsonb | 4–5 `{name, hex}` |
| `tags` | text[] | palette names for now; AI tags later |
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

## Storage buckets

| Bucket | Access | Holds |
|---|---|---|
| `items` | private, owner only | Swatchbook uploads. Path `{owner_id}/{item_id}.{ext}` |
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

## Palette naming (`src/lib/palette.ts`)

1. Extract swatches with `node-vibrant` (Vibrant, Muted, DarkVibrant, DarkMuted, LightMuted).
2. Name each color by nearest match (CIEDE2000 distance) in a curated list of about 60
   fashion and Indian textile color names, e.g. Madder red, Laterite, Indigo, Turmeric,
   Kumkum, Raw khadi, Monsoon grey, Moss, Rust, Sand, Ivory, Charcoal, Temple ochre,
   Faded denim.
3. Store `{name, hex}`. Names also become the item's first tags.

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
