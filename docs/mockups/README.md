# Mockups

The approved screen designs, exported from the design canvas. They are the source of truth
for layout, sizes, colors and copy. They are NOT app code.

| File | Screen | Size |
|---|---|---|
| Main.dc.html | Homepage | 1440 x 3480 |
| Portfolio.dc.html | Public portfolio, project page | 1440 x 2480 |
| MobilePortfolio.dc.html | Portfolio on mobile | 390 x 844 |
| StudioNav.dc.html | Studio sidebar, branch-aware (v2; the first version is StudioNav-v1.dc.html) | 248 x 1000 |
| Studio.dc.html | Studio, Today | 1440 x 1000 |
| Swatchbook.dc.html | Swatchbook, cutting table view | 1440 x 1000 |
| Workbench.dc.html | Workbench project | 1440 x 1000 |
| FrontRow.dc.html | Front Row analytics | 1440 x 1000 |
| Generator.dc.html | Portfolio generator | 1440 x 960 |
| MotionAd.dc.html | 3D motion ad | 1440 x 960 |
| TechPack.dc.html | Tech pack builder | 1440 x 960 |
| MobileCapture.dc.html | Save to Notch share sheet | 390 x 844 |

The v2 set for docs/BRANCH_AI_PLAN.md (branch toolkits, the AI assistant, Print Studio) is
listed in `README-v2.md`: Assistant, Colorways, CraftDoc, FitLog, MockJury, Onboarding,
PrintStudio, RangePlanner, RepeatMaker, SampleLog, WeaveStudio. Its branch-aware sidebar
replaced `StudioNav.dc.html`; the app moves to it in B0. The first sidebar, which M3 was
built on, is kept as `StudioNav-v1.dc.html` until then.

## How to read them

- They use a design-canvas runtime (`support.js`, not included), so they will not render
  on their own. Read the markup.
- Inline `style="…"` attributes hold the exact values: widths, paddings, gaps, font sizes, hex colors.
- `<helmet><style>` holds font imports and a few helper classes (`.serif`, `.mono`, `.dots`, `.tape`).
- `{{name}}` holes, `<sc-for>`, `<sc-if>` and `<dc-import>` are the runtime's template syntax.
  `<sc-for list="{{items}}">` means "repeat for each item"; `<dc-import name="StudioNav">`
  means "the sidebar component goes here".
- The `<script type="text/x-dc">` block at the bottom holds sample data and interaction
  logic (for example the 8 generator templates and the 4 motion-ad camera paths). Use it
  as a behavior spec, then rewrite it as normal React.
- Never copy this runtime syntax into the app.
