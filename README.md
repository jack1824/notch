# Notch

A portfolio and studio platform for fashion and textile design students — collect inspiration, build projects stage by stage, publish editorial portfolios, and get found by brands.

**Live demo:** https://notch-swart.vercel.app

---

## What it does

### Public portfolio
Each student gets a clean editorial page at `/:username` — their bio, selected projects with craft chapters, and a gallery of swatchbook images. No sign-in needed to view it.

### Studio (private)
The full design workspace. Until real accounts arrive (M4) it opens as a demo student: anyone can look around from `/demo`.

| Area | What's there |
|---|---|
| **Workbench** | Projects by stage (Brief → Research → Development → Sampling → Final). Add/edit/finish/delete projects and stages. AI brief decoder, provocations, mock jury. |
| **Swatchbook** | Drag-and-drop mood board. Link capture (Pinterest, Instagram, any URL). Background removal. Named palettes. Tag and annotate everything. |
| **Front Row** | Portfolio analytics — visits, QR card, shareable links. |
| **Today** | Daily digest of recent events and due tasks. |
| **Calendar** | Date-tagged tasks per project. |
| **Settings** | Profile, city, bio, link in bio. |

### Tools (always on)
Portfolio generator, 3D motion ads, Tech pack builder, Fabric & trims, Sample Log, Craft studies, Print Studio.

**Textile branch only:** Repeat Maker, Colorway Studio, Weave Draft Studio.
**Fashion branch only:** Range Planner, Fit Log.

### AI assistant
Brief decoder, writing coach, provocations, mock jury, range critic, technical checker, palette suggestions — running on Groq and Gemini (free tier keys in `.env.local`).

---

## Run locally

```bash
git clone https://github.com/jack1824/notch.git
cd notch/toile
npm install

# Copy the env template and fill in keys (Supabase, Groq, Gemini, Tavily).
cp .env.example .env.local

# Textile studio — Aditi Rao (default persona)
npx next dev -p 3000

# Fashion studio — Kabir Menon (second instance, same store)
NOTCH_INSTANCE=fashion NOTCH_DEFAULT_PERSONA=kabirmenon NOTCH_DIST_DIR=.next-fashion npx next dev -p 3001
```

Switch students in the browser at `/dev` (lists all students, local only) or open a demo student from `/demo`.

Reset the store to seed data at `/dev` → "Reset store".

---

## Demo personas

| URL | Student | Branch |
|---|---|---|
| `/demo` | Both, each with an "Open <first name>'s Studio" button | |
| `/aditirao` | Aditi Rao, Chennai | Textile design |
| `/kabirmenon` | Kabir Menon | Fashion design |

Both portfolios are seeded with sample projects, swatchbook images, and visit data so every screen has something to show.

---

## Deploy to Vercel

1. Import the repo in Vercel. The framework is detected as Next.js; `vercel.json` pins the Mumbai region.
2. Add the keys from `.env.example` in Project settings > Environment Variables (Supabase, Groq, Gemini,
   Tavily, Europeana) and set `NEXT_PUBLIC_SITE_URL` to the deployment's address.
3. Deploy. No storage setting is needed: on Vercel the prototype's store writes to the server's temporary
   folder (`/tmp`, the only writable place there) and seeds itself on first use. Each server instance keeps
   its own copy and loses it when Vercel recycles it, which suits the demo. Real data moves to Supabase in M4.

Share `/demo` so people can open Aditi's or Kabir's Studio without an account.

---

## Tech stack

- **Next.js 16** (App Router, React 19, Tailwind CSS 4, Turbopack for dev)
- **Local JSON store** (`.data/notch.json`) with cross-process file locking — swapped for Supabase in M4
- **Supabase** (auth + postgres) — keys in `.env.local`, used from M4 onward
- **AI:** Groq (structured JSON output) + Gemini (`store:false`) — never Anthropic
- **Background removal:** `@imgly/background-removal` (AGPL; fine for the prototype)
- **PDF:** `@react-pdf/renderer` for portfolio and tech pack exports
- **Tests:** Vitest, 2,400+ unit tests

---

## Repo layout

```
toile/
├── src/
│   ├── app/           # Next.js App Router pages and server actions
│   ├── components/    # UI components (studio/, landing/, ui/)
│   └── lib/           # Engines: store, AI, preflight, repeat, samples, …
├── docs/              # Design system, screens spec, build plan, mockups
├── .data/             # Local store (gitignored)
└── CLAUDE.md          # Project memory for Claude Code sessions
```

---

## Status

Round 3 complete (2026-10-03): Workbench editing, public page templates, real visit analytics, Settings, onboarding, and the full tool set. See `docs/BUILD_PLAN.md` for the milestone breakdown and open tasks.

**Next:** M4 — real Supabase accounts (magic link + Google login, 18+ onboarding, protected Studio, store → Supabase migrations).
