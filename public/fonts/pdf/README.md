# PDF fonts

TrueType files that `@react-pdf/renderer` embeds in the project and tech pack PDFs
(`src/lib/pdf/fonts.ts`). The web pages load the same design families through
`next/font/google`; react-pdf cannot use those (they are WOFF2 and subset per page), so the
PDFs carry their own.

Every family is licensed under the SIL Open Font License 1.1, which allows bundling and
redistributing the fonts with software. Each family's license, with its copyright line, is
next to the files (`OFL-<Family>.txt`, copied from the family's folder in
https://github.com/google/fonts/tree/main/ofl). The files are unmodified.

## Design faces

| File | Family, weight | Used for | Source |
|---|---|---|---|
| `InstrumentSerif-Regular.ttf` | Instrument Serif 400 | Headlines (Editorial, Atelier, Monochrome templates; the tech pack's look name) | Google Fonts API, static instance (fonts.gstatic.com/s/instrumentserif/v5) |
| `HankenGrotesk-Regular.ttf` | Hanken Grotesk 400 | Body text | Google Fonts API, static instance (fonts.gstatic.com/s/hankengrotesk/v12) |
| `HankenGrotesk-SemiBold.ttf` | Hanken Grotesk 600 | Names, table headers, section titles | Google Fonts API, static instance (v12) |
| `HankenGrotesk-Bold.ttf` | Hanken Grotesk 700 | The bold kicker of the Zine and Swiss templates | Google Fonts API, static instance (v12) |
| `IBMPlexMono-Regular.ttf` | IBM Plex Mono 400 | Measurements, hex values, sequence and page numbers; the Archive template's titles | github.com/google/fonts, `ofl/ibmplexmono/IBMPlexMono-Regular.ttf` (the API's static file does not parse in fontkit) |
| `BodoniModa-Medium.ttf` | Bodoni Moda 500 | Titles of the Runway and Craft templates | Google Fonts API, static instance (fonts.gstatic.com/s/bodonimoda/v28) |
| `SpaceGrotesk-Bold.ttf` | Space Grotesk 700 | Titles of the Zine and Swiss templates | Google Fonts API, static instance (fonts.gstatic.com/s/spacegrotesk/v22) |

## Fallbacks

The design faces are Latin only, and some lack common signs (Hanken Grotesk has no ₹,
Instrument Serif no ½ or ±). The Noto Sans families draw what they lack: a style names them
after its design face (`src/lib/pdf/faces.ts`), and only the ones a document's text needs, so
react-pdf fetches a fallback only for a PDF that uses it and embeds only the glyphs drawn.

| File | Family | Draws | Source |
|---|---|---|---|
| `NotoSans-Regular.ttf` | Noto Sans 400 | ₹, ½, ±, IAST letters (ṇ, ṭ, ḍ), Greek, Cyrillic | Google Fonts API, static instance (fonts.gstatic.com/s/notosans/v42) |
| `NotoSansDevanagari-Regular.ttf` | Noto Sans Devanagari 400 | Hindi, Marathi and other Devanagari text | Google Fonts API (notosansdevanagari/v30) |
| `NotoSansBengali-Regular.ttf` | Noto Sans Bengali 400 | Bengali, Assamese | Google Fonts API (notosansbengali/v33) |
| `NotoSansGurmukhi-Regular.ttf` | Noto Sans Gurmukhi 400 | Punjabi | Google Fonts API (notosansgurmukhi/v29) |
| `NotoSansGujarati-Regular.ttf` | Noto Sans Gujarati 400 | Gujarati | Google Fonts API (notosansgujarati/v27) |
| `NotoSansOriya-Regular.ttf` | Noto Sans Oriya 400 | Odia | Google Fonts API (notosansoriya/v35) |
| `NotoSansTamil-Regular.ttf` | Noto Sans Tamil 400 | Tamil | Google Fonts API (notosanstamil/v31) |
| `NotoSansTelugu-Regular.ttf` | Noto Sans Telugu 400 | Telugu | Google Fonts API (notosanstelugu/v30) |
| `NotoSansKannada-Regular.ttf` | Noto Sans Kannada 400 | Kannada | Google Fonts API (notosanskannada/v32) |
| `NotoSansMalayalam-Regular.ttf` | Noto Sans Malayalam 400 | Malayalam | Google Fonts API (notosansmalayalam/v29) |

IBM Plex Mono comes last in the other stacks: it draws the arrows (→) Noto Sans lacks.
Emoji are left out of the PDFs (`printable` in `src/lib/pdf/faces.ts`): no face here draws
them. Scripts not listed here (Urdu's Arabic script, for one) have no fallback yet.

## Downloading

The Google Fonts API serves a static TrueType instance of a variable family when asked with
an old user agent, for example:

```bash
curl -A "Mozilla/4.0" "https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;600;700"
```

Downloaded 2026-10-02 (the Noto fallbacks 2026-10-03). To add a weight or a script, fetch
it the same way, add it to `FONT_FILES` in `src/lib/pdf/fonts.ts` (and a script's Unicode
block to `src/lib/pdf/faces.ts`), and check it lays out in fontkit (the PDF render tests in
`src/lib/pdf/render.test.ts` fail if a file does not).
