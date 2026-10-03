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
| `board` | `#F4F5F0` | Hero visual and tool preview boards (Main.dc.html:54, TechPack.dc.html:44) |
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
| `board` | `#1B1C23` |
| `line-soft` | `#2A2C33` |
| `indigo-hover` | `#BAC2F6` |
| `indigo-soft` | `#262B4D` |
| `note` | `#3A3420` |
| `tape` | `#E8B523` (unchanged) |

The original table defined only the first eight dark values. The rest were added at M0
(approved 2026-09-29), except `board`, added in M2 with the light `board` token.

Extra tokens used by the code (not colors a designer picks, but needed for contrast):

| Token | Light | Dark | Use |
|---|---|---|---|
| `on-indigo` | `#FFFFFF` | `#15161C` | Text on primary (indigo) buttons. White on dark-mode indigo is 2.3:1 |
| `on-accent` | `#FFFFFF` | `#15161C` | Text on the project accent (capture button, publish button) |
| `on-ink` | `#EFF0EB` | `#15161C` (`#17181F` in a dark area) | Text on an ink fill: pressed chips, the active segment, dark buttons. Ink turns light in dark scopes, so this turns dark with it |
| `accent-hover` | accent mixed with 16% night | same | Hover fill for accent buttons; only darkens, so on-accent text keeps its contrast |
| `focus` | = `indigo` | = dark `indigo` | Focus ring. Inside dark surfaces it switches to `#9AA6F2` (7.7:1 on ink) |
| `night` | `#17181F` | `#17181F` | Fixed dark surface for DarkPanel and the brand band; does not flip |
| `night-2` | `#2A2B31` | `#2A2B31` | A raised dark surface on night: the Fit Log's photo wells (FitLog.dc.html:54), the camera backdrop (MobileCapture.dc.html:19); does not flip (`bg-night-2`) |
| `chalk-fixed` | `#62656F` | `#62656F` | Chalk that does not flip: the border of outlined buttons on night (Main.dc.html:225) |

Status colors (v2 mockups, docs/mockups/README-v2.md), used **only** for check results:
print preflight, the Repeat Maker's edge and fit checks, weave float warnings and the Range
Planner's summary flags. Never for decoration, UI chrome or anything that is not a check
(an artisan's consent status is ink-2 text with an icon, not green or amber). They are in
`tokens.css` and mapped in `globals.css` (`text-success`, `bg-warning`, `text-warning-ink`,
`text-error`, `text-info`), added with the toolkit's store foundation (step 3). On a dark
area (`data-surface="dark"`) put a check list in a `data-surface="light"` island: the status
colors keep their light values there.

Landing page colors (docs/mockups/landing.html): `manila` `#D9C8A5` for the hang tags, with
`manila-ink` `#231F18`, `manila-ink-2` `#4F4536` and `manila-chalk` `#5E523E` (the file's
`#6B5E48` darkened to 4.6:1) for their text; tags stay manila in dark mode. `band` is the
Assistant band: night, and `#0D0E12` in dark mode.

| Token | Light | Dark | Use |
|---|---|---|---|
| `success` | `#2F6B3A` | `#6FBF7F` | A check that passed ("ok") |
| `warning` | `#B57A00` | `#E0A63A` | Needs attention, does not block. `#B57A00` is 3.4:1 on card, so it is for dots and icons only |
| `warning-ink` | `#8A5A00` | `#E0A63A` | Warning text (5.5:1 on card) |
| `error` | `#A12A2A` | `#F08A80` | Blocks the export |
| `info` | = `chalk` | = dark `chalk` | A note (color mode, "mills may ask for CMYK") |

A check never relies on color alone: each result shows its level as an icon (lucide Check,
TriangleAlert, CircleX, Info) and in words ("2 things to fix: 1 error, 1 warning"). The
summary line takes the color of the worst level present. `#A12A2A` is also the Kumkum
student color; that is data and unrelated.

Inside a dark area on a light page (`bg-night` with `data-surface="dark"`: DarkPanel, the
homepage brand band, the motion-ad stage), `ink`, `ink-2`, `chalk`, `line`, `line-soft`,
`indigo`, `indigo-soft` and `focus` switch to their dark values so text and focus rings pass
contrast on night. Surfaces (paper, card, paper-2) keep their light values there, so the
light-surface components (Chip, Tag, SegmentedControl, Button `outline` and `quiet`,
SpecLabel, SwatchCard, NoteCard, Tape) only read inside a `data-surface="light"` island,
such as the brand band's search card. On night itself use Button `onDark` and
`onDarkOutline`, text and links.

A project's Studio accent is set only with `accentStyle(color)` from `src/lib/color.ts`,
which sets `--accent` (contrast-checked) and its white `--on-accent` together.

### Studio accent that follows the project

Inside the Studio only, the accent can switch to the active project's main color
(`--accent`, default `var(--indigo)`). It is applied to: the capture button, the notch
logo mark, the active nav item's inset bar, the Workbench publish button. Neutrals never
change. Before using a project color as `--accent`, check contrast against white
(4.5:1); if it fails, darken it by 15 percent steps until it passes.

Round 3: the Studio's own text links follow the accent too (`text-accent`,
`hover:text-accent-hover`): the `Panel` header link on a card ("Open Workbench",
"View portfolio"), Coming up, Calendar, the Front Row and Today insight buttons, the
Settings and Print Studio links. A night `Panel` keeps its pale indigo link. The
Assistant's surfaces and its output stay indigo (the `assistant` button variant, the
"Added from the Assistant" label), so AI work never wears a project's color.

## Typography

Load with `next/font/google`:

- **Instrument Serif** (400, regular and italic): headlines, portfolio names, pull quotes,
  insight sentences in Front Row
- **Hanken Grotesk** (400, 500, 600, 700): all UI and body text
- **IBM Plex Mono** (400, 500): the voice for data, and only for data. Allowed:
  measurements, sizes and specs; numbers and counts; dates (calendar, chart markers);
  sequence numbers (01–04 steps, 01–07 chapters and stages); keyboard hints (`Ctrl K`);
  provenance captions on swatch cards ("Camera, Fort Kochi"); named-palette labels;
  annotation and spec labels on garments; hex codes. Never for headings, body text,
  buttons, navigation, section labels or marketing kickers. (Allow-list agreed at M1.)

Fallbacks: `Georgia, serif` / `system-ui, sans-serif` / `ui-monospace, monospace`.

Portfolio templates are the student's page style, not Notch UI, so two of them use faces
outside these three (Generator.dc.html:11): Bodoni Moda (500) for Runway and Craft, Space
Grotesk (500, 700) for Zine and Swiss. They load only where a template is drawn (the
portfolio generator's preview and picker, later the public page), never in the UI.

Sizes are Tailwind tokens named by their pixel size, exactly as the mockups write them:
`font-size: 13px` is `text-13`. The scale is 11, 12, 13, 14, 15, 16, 17, 18, 20, 21, 22, 25,
28, 30, 34, 40, 44, 48, 56, 60, 64, 72, 88, 112 (defined in `src/app/globals.css`, each with
its usual line height). The mockups' 10.5 and 11.5 round to 11 and 12. Tailwind's rem sizes
(`text-sm`, `text-xl`) do not exist.

| Role | Font | Token (line-height) | Where |
|---|---|---|---|
| Display XL | Serif | `text-112` (0.92, tracking -1px) | Homepage hero |
| Display L | Serif | `text-88` (0.95); mobile `text-48` | Portfolio name |
| Band | Serif | `text-72` (0.98) | Homepage brand band headline |
| H1 | Serif | `text-64` (1) | Marketing section titles |
| Project title | Serif | `text-60` (1); mobile `text-30` | Public project page title |
| Workbench title | Serif | `text-48` (1) | Workbench project title |
| H1 app | Serif | `text-44` (1) | Studio page titles, "More work" |
| Tool title | Serif | `text-40` (1.05) | Tool page titles |
| H2 | Serif | `text-34` (1.05) | Stage titles, chapter headings |
| Insight | Serif | `text-30` (1.12) in DarkPanel, `text-25` (1.15) in cards | Front Row insights |
| Wordmark | Serif | `text-34` marketing header, `text-28` sidebar and footer | Logo |
| Card title | Sans 600 | `text-22`, `text-20` | Homepage step and tool cards |
| Panel title | Sans 600 | `text-18`, `text-17`, `text-16` (Workbench side panels) | Panel headings |
| Body L | Sans 400 | `text-21`, `text-18` (1.5) | Marketing lede |
| Body | Sans 400 | `text-16`, `text-15` (1.55) | Default |
| Small | Sans 400 | `text-14`, `text-13` | Meta, buttons, controls |
| Caption | Sans 400 | `text-12` | Tile captions on Today, badges |
| Spec | Mono 400 | `text-11` to `text-13` | Measurements, specs, provenance |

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
| `Logo` | Notch mark (`M1 2 L17 2 L9 16 Z`; `--accent` fill in the Studio, indigo elsewhere) + serif wordmark, `text-34` on marketing, `text-28` in the sidebar and footer. Links home |
| `Button` | Variants: `primary` (indigo fill, `on-indigo` text), `accent` (project `--accent` fill, `on-accent` text; Workbench publish), `outline` (1px ink border), `quiet` (card fill, 1px `line` border; toolbar actions like "Import Pinterest boards"), `dark` (ink fill, `on-ink` text; "Get in touch"), `onDark` (the same ink fill and `on-ink` text: inside a dark area ink is light and on-ink is night, which gives the mockups' light button; paper would turn dark on a dark-theme page), `onDarkOutline` (1px `chalk-fixed` #62656F border, light text, on dark surfaces). Sizes: `sm` 40 (13px, as five of the seven 40px mockup buttons; 44 hit area on touch), `md` 44 (14px), `header` 44 (15px: marketing and portfolio headers), `lg` 48 (15px, marketing), `xl` 52 (mobile save). Pill, 600 (`quiet` 400, as the mockup toolbars), 8px gap for icons, labels never wrap. `aria-disabled` also blocks activation. An icon-only button must have an accessible name. A `<button>`, or a link with `asChild` |
| `Chip` / `Tag` | Height 30 (44 hit area), pill, 13px, padding 0 12. Default `paper-2` fill; selected ink fill + `on-ink` text. A toggle is a `<button aria-pressed>`; a plain tag is a `<span>` |
| `SegmentedControl` | Pill group with 1px ink border, 40px segments (44 hit area), 14px; active segment ink fill, `on-ink` text, 600 (Grid / Cutting table, 7 days / 30 days / Season). One choice at a time, keyboard arrows move it |
| `Panel` | `card` fill, 1px `line` border, padding 18–22, square. Optional header: title (18, 17 or 16) and an action link on its baseline, plus a footer under a divider |
| `DarkPanel` | `night` fill (`bg-night`) with `data-surface="dark"`, so `text-ink` reads light; used for the single most important insight on a screen |
| `Tape` | Props: `value` (0–1), `size`. `sm`: 10px track, 1px `line` border, ink ticks every 8px (Today rows). `lg`: 30px track, 1px ink border, minor ticks every 10px at 40% height and major every 50px at 70% (Workbench stage track). Track `paper-2`, tape fill; ticks in `night` so they stay dark on the yellow in any scope; the fill moves with transforms only; a labelled `progressbar` |
| `Ruler` | Section divider described above |
| `SpecLabel` | Mono `text-12`, indigo, on a chip matching its surface (paper, canvas or card), padding 2px 6px, optional 1px indigo leader line and 7px dot on either side: `[label][line][dot]` or `[dot][line][label]` |
| `SwatchCard` | Image (or the item's first palette color) + mono provenance caption (`sourceCaption` in `src/lib/captions.ts`). `selected` gives a 2px ink outline at offset 0 plus a small check badge (agreed at M1); the indigo ring stays reserved for keyboard focus. `shadow-card` and rotation only on the cutting table, never in the grid. Sticky notes (`NoteCard`, `bg-note`) use a `line` border, not the mockup's tape-yellow one, because tape is for progress and measurement only |
| `ColorDot` | Swatch button named by its color. Circle (26px) when it filters, square (28px) when it is a palette chip. The name shows in a small label above the dot on hover, on keyboard focus and after a tap, and a filter row also names the active colors in text, so color never carries meaning alone. Unselected filter circles always have a 1px `line` border, so light colors keep an edge in both themes. Selected = 2px ink border with a 2px inner paper ring. 44 hit area on touch screens; there, keep 18px between 26px dots and 16px between 28px squares so the areas do not overlap |
| `GarmentPlaceholder` | Colored tile with a garment flat (`detail={false}` draws the outline only, the sketch flat of Swatchbook.dc.html:63) (dress, jacket, kurta, trouser SVG paths are in `docs/mockups/Main.dc.html`). Stroke is light (white at 85%) on dark tiles and dark (ink at 80%) on light ones, via `strokeOn` in `src/lib/color.ts`. Used everywhere until real images exist |
| `CommandBar` | 46px, `card` fill, search icon, placeholder text, `Ctrl K` hint in mono. Opens a `cmdk` dialog |
| `CaptureButton` | Floating, bottom-right, 56px tall pill in `--accent`, plus icon + "Capture" |
| `Avatar` | Circle, 32–36px, a color fill with the student's initials (no avatar images yet) |
| `Badge` | 24px pill, `indigo-soft` fill, indigo text, 12px 600 ("Recruiter", "Brand") |
| `Field` | Native controls, square: text field 44px with a 1px ink border on `card` (MotionAd.dc.html:73), 48px with a `line` border (MobileCapture.dc.html:46); select 44px, ink border, `paper` fill, chevron, a long choice ending in an ellipsis (Swatchbook.dc.html:98); 18px checkbox in `--accent` (Workbench checklist) or indigo; range in indigo. Label 13px ink-2 over the control, or 14px 600 for tool settings; a hint line under it sits outside the label and describes the control (`hintId` + `aria-describedby`). Added at M3 |
| `OptionGroup` | Separate 44px pills where one is chosen (camera move, length, format; MotionAd.dc.html:108-109): off `card` with a `line` border, on ink with `on-ink` text at 600. Radio behavior on Radix ToggleGroup, like SegmentedControl. The larger choice pill M1 left open, added at M3 |
| `Sheet` | A modal panel: a bottom sheet on phones (paper, 20px top corners, grab handle; MobileCapture.dc.html:24-25), a centered square panel with a `line` border from md. Capture, "More", "New project". Added at M3 |
| `Toast` | A night bar with light text and at most one link ("Published", "View page"), square, no shadow; bottom center on desktop, top on phones, clear of the capture button and tab bar. Radix Toast, announced politely; 5 seconds, 8 with a link; F8 focuses the stack. Added at M3 |

Touch targets: a component whose mockup size is under 44px keeps that visual size and gets
a 44px hit area on touch screens with the `touch-target` utility (or `min-h-11` when it can
simply grow).

## Motion

- Easing: `cubic-bezier(.2,.7,.2,1)`. Durations 400–700ms. Nothing bouncy.
- The landing page (`/`) follows its own approved motion spec in `docs/LANDING.md`. Elsewhere,
  allowed moments: homepage hero load (headline rises line by line, annotation lines
  draw in), ruler ticks drawing in once, image reveals on portfolio scroll, parallax
  layers in the motion ad preview.
- Interaction feedback (opening, selecting, dragging) can be quick, 150–200ms. Dialogs,
  sheets, menus and toasts use the `animate-fade-in`, `fade-out`, `rise-in`, `sink-out`,
  `sheet-up` and `sheet-down` utilities (globals.css): opacity and a short move only.
  Tailwind's own spin, ping, pulse and bounce are removed.
- Everything checks `prefers-reduced-motion` and falls back to instant.
- Draw-in animations mark the animated parts `data-draw-in`. They start hidden before first
  paint (only when scripts run and motion is allowed), and the GSAP code shows them once
  its start states are set, so nothing flashes finished and then vanishes. Something
  already on screen when the page loads just shows.

## AI output: the "Assistant" label (v2 mockups)

Everything the AI studio assistant produces is marked so it is never mistaken for the
student's own work (docs/BRANCH_AI_PLAN.md §7.5):

- **The mark:** the notch mark at 14px (12px in buttons), always `indigo`, never `--accent`,
  so AI output reads apart from the student's project color (Assistant.dc.html:84).
- **Drawer header:** mark, 8px gap, "Assistant" as an h2 17px 600 ink, and the monthly
  allowance on the right in mono 11px ink-2 ("62 of 100 left this month"; the number comes
  from `AI_MONTHLY_FREE_ACTIONS`, never hardcoded).
- **A capability's own panel** (the Range Critic, RangePlanner.dc.html:63): mark, the
  capability name 16px 600, and "Assistant" 13px ink-2 on the right.
- **Every result** ends with "Logged in this project's AI log" in 12px chalk, sans (the
  mockup sets it in mono, which the allow-list keeps for data), and changes nothing until
  the student confirms: "Nothing is added until you confirm" (13px ink-2). Each card has an
  accept action ("Add to stage notes", "Add milestones and checklists") and "Dismiss".
  Writing help is marked "Draft" until the student edits it.
- **AI actions** ("Suggest palettes from my references", "Ask the Range Critic") are one
  Button variant, `assistant`: 40px pill, 1px dashed indigo border, card fill, indigo 13px
  600 text, the 12px mark before the label (Colorways.dc.html:42-44). Never a primary
  button: the primary action on a screen stays the student's.
- **AI log rows** (Assistant.dc.html:69-77): date mono 12 ink-2, capability 13px 600
  indigo, summary 14px ink, stage 13px ink-2, 1px line rules. The capability names come
  from one label registry, in sentence case ("Brief decoder", "Mock jury").
- AI output never takes the serif insight style, tape yellow or the status colors; it is
  the calm Studio type.

## Accessibility floor

Visible focus ring: `2px solid indigo`, offset 3px. Icon-only buttons have `aria-label`.
Color filters also show the color name. Never use color alone to carry meaning.
