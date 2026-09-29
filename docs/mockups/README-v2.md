# Mockups v2: branch toolkits, AI assistant, Print Studio

These extend the original mockups (see README.md in this folder, which explains how to
read the files). They implement docs/BRANCH_AI_PLAN.md. Where a mockup and the plan
differ in layout or wording, follow the mockup. Where they differ in behavior or data,
follow the plan and flag it.

| File | Screen | Plan section | Size |
|---|---|---|---|
| StudioNav.dc.html | Studio sidebar, now branch-aware (REPLACES the old file) | 3 | 248 x 1000 |
| RepeatMaker.dc.html | Repeat Maker with live print check | 4.1, 6.1 | 1440 x 960 |
| Colorways.dc.html | Colorway Studio | 4.2 | 1440 x 960 |
| WeaveStudio.dc.html | Weave Draft Studio with live drawdown | 4.3 | 1440 x 960 |
| SampleLog.dc.html | Sample Log | 4.4 | 1440 x 960 |
| CraftDoc.dc.html | Craft Cluster Documenter | 4.5 | 1440 x 960 |
| RangePlanner.dc.html | Range Planner with Range Critic panel | 5.3, 7.2 | 1440 x 960 |
| FitLog.dc.html | Fit Log with fitting comparison | 5.6 | 1440 x 960 |
| Assistant.dc.html | Workbench (Textile stages) with Assistant drawer and AI log tab | 3, 7.2, 7.3, 7.5 | 1440 x 1000 |
| MockJury.dc.html | Mock Jury practice mode | 7.2 | 1440 x 960 |
| PrintStudio.dc.html | Print Studio: presets, preflight, partner handoff | 6 | 1440 x 960 |
| Onboarding.dc.html | Onboarding step: choose your branch (mobile) | 3 | 390 x 844 |

## Logic worth porting (in each file's script block)

- RepeatMaker: tile positioning for straight, half-drop, brick and mirror layouts, and the
  fabric-width fit check (partial tile over 2% of width = warning). Real edge checking
  must compare pixels, per the plan.
- WeaveStudio: drawdown computed from threading, tie-up and treadling; preset weaves;
  longest-float calculation with a 7-thread limit.
- Colorways: mapping of source colors to target palettes, with per-color locks.
- PrintStudio: fabric vs paper check sets, and the prefilled partner message.
- StudioNav: branch tools list vs shared tools list per discipline.

## Decisions made in these mockups (update the docs to match)

- Personas: Aditi Rao is the Textile Design student (Monsoon project). Kabir Menon is the
  Fashion Design student (Indigo workwear, zero waste). Update src/lib/mock accordingly.
- Sidebar tools are split into "Textile tools" or "Fashion Design tools", plus "Shared tools"
  (Portfolio generator, 3D motion ads, Tech pack builder for textile, Print Studio).
  The sidebar also shows the student's discipline and year under the logo.
- New status colors, used only for check results: success #2F6B3A, warning #B57A00
  (text #8A5A00), error #A12A2A. Add them to the design tokens.
- AI output is always labeled with the notch mark and "Assistant", and shows
  "Logged in this project's AI log" or equivalent.
- The Assistant drawer shows the monthly allowance ("62 of 100 left this month").
- Brief Decoder results are never applied automatically: "Nothing is added until you confirm".
- Craft studies never invent motif meanings or process details: placeholders show
  "[as told by the artisan]" until the student writes them.
- Bracketed text like [date], [Artisan name], [Digital textile printer] is placeholder
  content. Keep it as placeholders in mock data; never invent real names or businesses.
