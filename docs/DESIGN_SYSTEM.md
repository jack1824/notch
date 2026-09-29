# Design system

Direction: **Atelier identity + editorial layouts.** The visual language comes from the
tools of garment making (pattern paper, measuring tapes, notch marks, tech-pack
annotations), used at about 10 percent. Student work is laid out like a magazine.

Three surfaces, three volumes:

| Surface | Volume | Notes |
|---|---|---|
| Marketing site | Loudest | Big serif type, annotated garment hero, ruler dividers |
| Studio and tools | Calm | Functional. Pattern-paper dots only on canvases and work areas |
| Public portfolio | Quietest | Near-white `#FAFAF8` (or dark), no platform chrome except a footer credit |

## Color tokens

Put these in `src/styles/tokens.css` and expose them to Tailwind v4 via `@theme` in
`globals.css`.

| Token | Hex | Use |
|---|---|---|
| `paper` | `#EFF0EB` | App background (cool pattern-paper white) |
| `paper-2` | `#E6E8E1` | Sidebar, secondary bands, empty tape |
| `card` | `#F7F7F4` | Panels, inputs, cards |
| `canvas` | `#EEF0EA` | Dotted work areas (cutting table, flats) |
| `portfolio` | `#FAFAF8` | Public portfolio background |
| `ink` | `#17181F` | Text, dark bands, active nav |
| `ink-2` | `#4A4D57` | Secondary text |
| `chalk` | `#62656F` | Tertiary text, captions (min 4.5:1 on paper) |
| `line` | `#C9CBC3` | Borders, dividers |
| `line-soft` | `#DADBD5` | Table rows on portfolio |
| `indigo` | `#2E3A87` | THE accent: primary buttons, links, focus, annotations |
| `indigo-hover` | `#1E2766` | Hover |
| `indigo-soft` | `#DCDFEE` | Badges, highlighted table cells |
| `tape` | `#E8B523` | Progress and measurement ONLY |
| `note` | `#FFF6CC` | Sticky notes on the cutting table |

Dark theme (portfolio dark mode and later app dark mode):

| Token | Dark hex |
|---|---|
| `paper` | `#15161C` |
| `paper-2` | `#1C1D25` |
| `card` | `#1B1C23` |
| `ink` | `#ECEDE7` |
| `ink-2` | `#BFC1C8` |
| `chalk` | `#9A9DA8` |
| `line` | `#34363F` |
| `indigo` | `#9AA6F2` |
| `portfolio` | `#15161C` |
| `canvas` | `#1A1B21` |
| `line-soft` | `#2A2C33` |
| `indigo-hover` | `#BAC2F6` |
| `indigo-soft` | `#262B4D` |
| `note` | `#3A3420` |
| `tape` | `#E8B523` (unchanged) |

The last seven dark values were added at M0 (approved 2026-09-29); the original table
defined only the first eight.

Extra tokens used by the code (not colors a designer picks, but needed for contrast):

| Token | Light | Dark | Use |
|---|---|---|---|
| `on-indigo` | `#FFFFFF` | `#15161C` | Text on primary (indigo) buttons. White on dark-mode indigo is 2.3:1 |
| `on-accent` | `#FFFFFF` | `#15161C` | Text on the project accent (capture button, publish button) |
| `focus` | = `indigo` | = dark `indigo` | Focus ring. Inside dark surfaces it switches to `#9AA6F2` (7.7:1 on ink) |
| `night` | `#17181F` | `#17181F` | Fixed dark surface for DarkPanel and the brand band; does not flip |

Inside a dark area on a light page (`bg-night` with `data-surface="dark"`: DarkPanel, the
homepage brand band, the motion-ad stage), `ink`, `ink-2`, `chalk`, `line`, `line-soft`,
`indigo`, `indigo-soft` and `focus` switch to their dark values so text and focus rings pass
contrast on night. A light element inside a dark area (the brand band's search card, a light
button on a dark panel) sets `data-surface="light"` to get the light values back.

### Studio accent that follows the project

Inside the Studio only, the accent can switch to the active project's main color
(`--accent`, default `var(--indigo)`). It is applied to: the capture button, the notch
logo mark, the active nav item's inset bar, the Workbench publish button. Neutrals never
change. Before using a project color as `--accent`, check contrast against white
(4.5:1); if it fails, darken it by 15 percent steps until it passes.

## Typography

Load with `next/font/google`:

- **Instrument Serif** (400, regular and italic): headlines, portfolio names, pull quotes,
  insight sentences in Front Row
- **Hanken Grotesk** (400, 500, 600, 700): all UI and body text
- **IBM Plex Mono** (400, 500): measurements, specs, sizes, dates in the calendar,
  numeric data. Never as decoration.

Fallbacks: `Georgia, serif` / `system-ui, sans-serif` / `ui-monospace, monospace`.

| Role | Font | Size / line-height | Where |
|---|---|---|---|
| Display XL | Serif | 112 / 0.92, tracking -1px | Homepage hero |
| Display L | Serif | 88 / 0.95 | Portfolio name |
| H1 | Serif | 64 / 1 | Marketing section titles |
| H1 app | Serif | 44 / 1 | Studio page titles |
| H2 | Serif | 34–40 / 1.05 | Stage titles, tool titles |
| Insight | Serif | 25–30 / 1.12 | Front Row insight cards |
| Panel title | Sans 600 | 17–18 | Panel headings |
| Body L | Sans 400 | 18–21 / 1.5 | Marketing lede |
| Body | Sans 400 | 15–16 / 1.55 | Default |
| Small | Sans 400 | 13–14 | Captions, meta |
| Spec | Mono 400 | 11–13 | Measurements, specs |

Body text line length under about 70 characters.

## Spacing, radius, elevation

- Spacing scale (px): 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 88, 96.
- Page padding: marketing 64px, portfolio 80px, Studio main 28–36px, mobile 16–20px.
- Radius: pills and buttons `999px`; inputs and command bar `10px` or square; panels,
  images and garment tiles are **square (0)**. Nav items `8px`.
- Borders do the work, not shadows. Shadows only on: floating capture button
  (`0 8px 24px rgb(23 24 31 / .25)`), cards on the cutting table
  (`0 2px 6px rgb(23 24 31 / .08)`), preview pages in tools (`0 12px 32px rgb(23 24 31 / .18)`).

## Atelier motifs

| Motif | Implementation | Where |
|---|---|---|
| Pattern-paper dots | `radial-gradient(rgb(46 58 135 / .2) 1px, transparent 1.3px)` at `22px 22px` | Cutting table, flats, hero visual, tool previews |
| Ruler divider | Two `repeating-linear-gradient`s: minor tick every 12px (6px tall), major every 60px (14px tall), ink at 50% opacity | Between marketing sections |
| Measuring tape progress | Tape yellow fill with ink ticks every 8–10px, major tick every 50px | Project progress, stage track |
| Annotation leader line | Mono label on paper background + 1px indigo line + 7px indigo dot | Hero garment, flats |
| Notch mark logo | Small downward triangle `M1 2 L17 2 L9 16 Z` before the serif wordmark | Logo |
| Swatch card | Image block + mono source caption, slight rotation (-2.5 to 2 deg) on canvas | Swatchbook |

## Components to build (in `src/components/ui`)

| Component | Spec |
|---|---|
| `Button` | Variants: `primary` (indigo fill, white text), `outline` (1px ink border), `dark` (ink fill, paper text), `onDark`. Pill, height 44 (48 on marketing), padding 0 18–24, 14–15px 600 |
| `Chip` / `Tag` | Height 30–32, pill, 13px. Default `paper-2` fill; selected ink fill + paper text |
| `SegmentedControl` | Pill group with 1px ink border, active segment ink fill (Grid / Cutting table, 7 days / 30 days) |
| `Panel` | `card` fill, 1px `line` border, padding 18–22, square |
| `DarkPanel` | `night` fill (`bg-night`) with `data-surface="dark"`, so `text-ink` reads light; used for the single most important insight on a screen |
| `Tape` | Props: `value` (0–1), `height`. Bordered track in `paper-2`, tape fill |
| `Ruler` | Section divider described above |
| `SpecLabel` | Mono, indigo, paper background, optional leader line and dot |
| `SwatchCard` | Image + mono caption; `selected` gives a 2px indigo outline offset 3px |
| `ColorDot` | 26–28px swatch button with `aria-label` of the color name; selected = 2px ink border |
| `GarmentPlaceholder` | Colored tile with a white stroke garment flat (dress, jacket, kurta, trouser SVG paths are in `docs/mockups/Main.dc.html`). Used everywhere until real images exist |
| `CommandBar` | 46px, `card` fill, search icon, placeholder text, `Ctrl K` hint in mono. Opens a `cmdk` dialog |
| `CaptureButton` | Floating, bottom-right, 56px tall pill in `--accent`, plus icon + "Capture" |
| `Avatar` | Circle, 32–36px |
| `Badge` | 24px pill, `indigo-soft` fill, indigo text, 12px 600 ("Recruiter", "Brand") |

## Motion

- Easing: `cubic-bezier(.2,.7,.2,1)`. Durations 400–700ms. Nothing bouncy.
- Allowed moments: homepage hero load (headline rises line by line, annotation lines
  draw in), ruler ticks drawing in once, image reveals on portfolio scroll, parallax
  layers in the motion ad preview.
- Interaction feedback (opening, selecting, dragging) can be quick, 150–200ms.
- Everything checks `prefers-reduced-motion` and falls back to instant.

## Accessibility floor

Visible focus ring: `2px solid indigo`, offset 3px. Icon-only buttons have `aria-label`.
Color filters also show the color name. Never use color alone to carry meaning.
