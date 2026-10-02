# Landing page spec

Source of truth: `docs/mockups/landing.html`. It is a complete, working page (HTML, CSS,
vanilla JS with GSAP 3.12.5, ScrollTrigger and Lenis). Open it in a browser to see every
animation. Port it to the Next.js homepage at `/` so it looks and moves the same.

This REPLACES the old homepage design (`docs/mockups/Main.dc.html`). Keep Main.dc.html
only as history.

## Packages
- `gsap` (includes ScrollTrigger) and `@gsap/react` (use the `useGSAP` hook for cleanup)
- `lenis` for smooth scrolling
Ask before adding anything else.

## Components (suggested split, `src/components/landing/`)
| Component | Section in landing.html |
|---|---|
| `LandingNav` | `header.nav` with the measuring-tape scroll progress (`#progress`) |
| `HeroSew` | `.hero`: headline word split, pattern pieces SVG, sew timeline |
| `LoopSteps` | `#loop`: 4 steps, Collect to Get found |
| `BranchTags` + `HangTag` | `#branches`: two branch rows, tools as hang tags on a thread |
| `RepeatDemo` | `#repeat`: working repeat layout switcher |
| `WeaveDemo` | `#weave`: drawdown woven by scroll |
| `AssistantBand` | `#assistant`: brief highlights, provocations, AI log |
| `PrintBolt` | `#print`: fabric bolt unroll and checks |
| `LandingCta` + `LandingFooter` | `#start` and `footer` |
| `useLenis`, `useMagnetic` | smooth scroll and magnetic buttons |

Keep the SVG path data, coordinates and copy exactly as in landing.html.

## Motion spec (must match)
1. **Nav tape:** scaleX 0 to 1 across the whole page scroll, scrub 0.3.
2. **Hero intro (on load):** headline words rise (yPercent 110 to 0, 1.1s, stagger 0.07, power4.out);
   eyebrow, lede, buttons, note fade up (stagger 0.08); pattern outlines draw in with stroke
   dash offset (1.5s, stagger 0.12); grain lines and notch marks fade in.
3. **Hero sew (scroll):** timeline with marks fading, then each piece tweening from its `flat`
   to `sewn` [x, y, rotation] values (see object `P` in the script), transformOrigin 50% 0%;
   then block-print fill (fillOpacity 0 to 1), back pieces hide, caption swaps, annotation
   lines draw, labels appear.
   - Desktop (min-width 901px): pinned, start `top top+=75`, end `+=130%`, scrub 0.7.
   - Mobile: not pinned, scrubbed while the figure passes (start `top 60%`, end `bottom 25%`).
4. **Hang tags:** resting rotations [-2.5, 1.8, -1.2, 2.4, -1.8]; drop in once on scroll
   (y -46, rotation plus or minus 14, elastic.out(1, 0.45), stagger 0.07); on pointer enter,
   swing 9 degrees from the side the pointer came from and settle with elastic.out(1.1, 0.25).
   Pivot is the thread: transformOrigin 50% -38px.
5. **Repeat demo:** buttons switch layouts; tiles tween to new positions (0.9s, power3.inOut,
   delay by distance from centre). Straight, half-drop (odd columns down half a tile),
   brick (odd rows right half a tile), mirror (alternate scaleX and scaleY -1).
6. **Weave:** 24 x 24 twill cells scaleX 0 to 1 in row order, scrubbed; shuttle bar follows
   the current row; "Pick N of 24" counter updates.
7. **Assistant:** highlighter marks grow across key phrases (backgroundSize 0% to 100%),
   margin notes slide in, scrubbed; provocation cards and AI log rise once.
8. **Print:** cloth clip-path unrolls left to right, check dots turn green in sequence, scrubbed.
9. **Magnetic buttons:** only for fine pointers; quickTo x/y, 0.45s.

## Must keep
- `prefers-reduced-motion`: no Lenis, no pinning, no scrubbing; show final states
  (sewn garment, fully woven cloth, highlights on, checks green).
- Dark mode via tokens and the footer toggle. Hang tags stay manila in dark mode.
- Mobile: hang tags become a horizontal scroll-snap row along the thread; repeat switcher
  fits one line; hero stacks.
- Real `<button>` and `<a>` elements, visible focus, 44px targets, aria labels as in the file.
- Parts marked `data-draw-in` are hidden before first paint. If the page's scripts never take
  over (a chunk fails to load, hydration throws), they show after 4s (`globals.css`), so
  the hero copy, its buttons and the tags are never lost. A running page's GSAP states win
  over that safety net.
- Fonts via `next/font/google`: Instrument Serif, Hanken Grotesk, IBM Plex Mono.
- Colors from the existing design tokens; add any missing ones from landing.html
  (for example manila #D9C8A5 for tags) to `tokens.css`.

## Done when
- Side by side with landing.html, at 1440px and 390px, layout and motion match.
- No console errors; ScrollTriggers are cleaned up on route change (useGSAP handles this).
- Lighthouse accessibility 95+, and the page works with JavaScript animations disabled.

## Known differences from landing.html (agreed)
Checked 2026-10-02 by pixel diff at the same scroll positions: 0.15% or less at 1440 and 390,
light and dark, almost all of it the tape below.
- The tape fills over the whole page scroll; the file fills it early because it measures the
  page before the hero pin adds its length.
- The pattern marks fade out with the sew and come back when scrolling up; in the file they
  vanish on the first scroll and never return.
- The "Scroll to sew" hint runs two loops (3.6s) and rests (WCAG 2.2.2); the file loops forever.
- Tag numbers use #5E523E (4.6:1 on manila) instead of #6B5E48 (3.8:1).
- Under reduced motion the tags keep their resting tilt; the file leaves them straight only
  because its script returns early.
- Smooth-scroll anchors move keyboard focus to the section and update the address; modifier
  clicks are left to the browser.
- The closing "Start your portfolio" goes to /login (the file's #top was a placeholder).
