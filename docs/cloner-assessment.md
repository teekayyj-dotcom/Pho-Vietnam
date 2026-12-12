# Can we use `ai-website-cloner-template` to build a site like FŪDO?

**Short answer: partly. Use it as a research and benchmarking tool, not as a code generator for our app.**

It can give us a runnable local study copy of the reference's page structure, section timings and scroll choreography,
plus screenshots and a page brief. It **cannot** give us our product. It outputs **Next.js 16**, while we build on **Vite 8 + React 19.3**.
It would approximate or skip the reference's **WebGL map** (the part the user likes most), and we need Vietnam, not Japan, anyway.
Its "use the real text and assets" principle also conflicts with what we are allowed to ship. So we run it once in a throwaway copy, learn from it, and write
`frontend/` ourselves.

Related: [reference-analysis.md](./reference-analysis.md) (much of what a clone would teach us is already extracted there) · [implementation-plan.md](./implementation-plan.md) (Phase 1).

---

## How it works

The repo (`tools/ai-website-cloner-template`, v0.6.2, MIT) is **not a scraper or a CLI**. It is two things:

1. **A pre-scaffolded Next.js app**: Next.js 16.4 App Router, React 19.3, TypeScript strict, Tailwind v4 (oklch tokens), shadcn/ui style `base-nova` (Base UI primitives), Lucide,
   `output: "standalone"`, plus a Docker setup.
2. **An agent skill** at `.agents/skills/clone-website/SKILL.md` (+ `references/inspection-guide.md`, `references/framer-and-motion.md`), exposed to Claude Code as the
   slash command `/clone-website <url…>` via `.claude/commands/clone-website.md`. Codex, Cursor and OpenCode read the skill directly.

The *agent* does all the work, using whatever tools it has. The skill prescribes four steps:

| Step | What the agent does | Output |
|---|---|---|
| 1. Map | Maps source URLs to local routes and decides which files each page owns | route map in `docs/research/<site>/` |
| 2. Observe | Opens the page **in a browser** at desktop and mobile widths, scrolls to trigger lazy and pinned content, exercises hover/click/scroll states, reads computed styles, downloads the real fonts, images, SVG and video | screenshots in `docs/design-references/`, a page brief, assets in `public/sites/<site>/` |
| 3. Build | Rebuilds every section as editable React components with working interactions | `src/app/…`, `src/components/sites/<site>/…` |
| 4. Compare | Puts source and local side by side at the same viewport, scroll and state; fixes differences; runs `npm run check` | comparison screenshots, list of remaining gaps |

It has guidance for scroll-driven motion (it recognises Lenis, pinned scenes and scroll-linked progress). For canvas/WebGL it says to use a "matched renderer or disclosed approximation".

## Prerequisites

| Need | Detail |
|---|---|
| Node.js **≥ 24** | `.nvmrc` = 24, `engines.node >= 24`. This machine has Node 25.8, which works |
| An AI coding agent | Claude Code (recommended by the template), Codex, Cursor or OpenCode |
| **Browser access for the agent** | Required for steps 2 and 4. The template ships **no** MCP config. Use one of: Claude in Chrome (extension), Playwright MCP (`claude mcp add playwright -- npx @playwright/mcp@latest`), or Chrome DevTools MCP (`claude mcp add chrome-devtools -- npx chrome-devtools-mcp@latest`). Without a browser, the agent can only do HTTP extraction (what we already did in reference-analysis.md) and cannot verify visuals |
| Run Claude Code **from inside the cloner copy** | `/clone-website` is a project-scoped command, so it only exists when the session's project directory is the cloner folder, not `Pho-Thai/` |
| Time and tokens | A full clone of a long, animated page is a long agent run with many screenshots. Scope it (see below) |

## Compatibility gap with our frontend

| Cloner output | Our `frontend/` | Bridge |
|---|---|---|
| Next.js 16 App Router (`app/layout.tsx`, `page.tsx`, RSC, `"use client"`) | Vite 8 SPA, react-router-dom 7 | Port only presentational components. Drop `"use client"`, replace `next/link` with `Link`, `next/image` with `<img>` + srcset, `next/font` with Fontsource, and metadata exports with `document.title`/head tags |
| shadcn style **`base-nova`** (Base UI primitives) | shadcn style **`radix-nova`** (Radix), CLI 4.24 | Do not copy `components/ui/*` across. Re-add primitives with our CLI (`npx shadcn@latest add …`) |
| Tailwind v4, oklch tokens in `globals.css` | Tailwind v4.3, our identity tokens (architecture §8.2) | Copy *measurements* (spacing, type scale, scroll lengths), not colour tokens. Our palette is the light teal/sand identity, theirs is dark |
| Animation in whatever the agent chose (often CSS/IntersectionObserver, maybe GSAP) | GSAP 3.15 + ScrollTrigger + `@gsap/react` (+ Lenis) | Re-implement with `useGSAP` and our conventions (architecture §7) |
| Real source assets in `public/sites/<site>/` | Our own identity assets and line-art illustrations | **Never copy.** See copyright below |

**Recommended bridge: study, then port knowledge.** Run the cloner in its own workspace under `tools/`. Read its components and research notes. Then implement the equivalent sections
fresh in `frontend/` with our content, palette, i18n (en/th/vi) and map. Do not import anything from the clone at build time, and do not copy the clone's files into `frontend/`.

## What it will and won't capture for this reference

| Will capture well | Will capture partly | Won't capture (expect a disclosed approximation) |
|---|---|---|
| Section order and pinned heights (300vh intro, 200–340vh chapters, 160vh transits) | GSAP `scrub` timings and the exact easing feel (the agent can read values from the bundle, but tuning is manual) | **The three.js contour-terrain map of Japan** (`#worldCanvas`): DEM heightmap → marching-squares contours, CatmullRom camera path, depth-of-field post-processing |
| Info panel layout (translucent panel, 2–3 column topic grid, snap galleries) | The 3D CSS dolly through z-layered images and the pointer tilt | The fog noise shader (`#mvFogCanvas`) and the "second view" shader (`#secondViewCanvas`) |
| Typography scale, colour values, HUD details (latitude rail, km counter) | The curved drifting photo wall (math-driven transforms) | Anything GPU-dependent at matching quality and performance |
| Lenis smooth scroll + reduced-motion switch | Custom cursor | Our requirements: an **interactive** map, Vietnam with Hoàng Sa and Trường Sa, three languages, accessibility |

So the cloner reproduces the *frame* of the experience well. The part we most want, the map, we build ourselves with d3-geo + SVG (architecture §6), designed to be interactive and accessible.

## Step-by-step for our case

Keep the template pristine and clone into a gitignored study folder:

```bash
cd "/Users/macbook/Documents/Documents - Teekayyj/Pho-Thai/tools"

# 1) throwaway copy without the template's git history
rsync -a --exclude .git --exclude node_modules ai-website-cloner-template/ fudo-study/
echo "tools/fudo-study/" >> ../.gitignore

# 2) install and verify the template builds
cd fudo-study
npm ci
npm run check            # lint + typecheck + next build

# 3) give the agent a browser (pick one), scoped to this project
claude mcp add playwright -- npx @playwright/mcp@latest
#   or: claude mcp add chrome-devtools -- npx chrome-devtools-mcp@latest
#   or: use the Claude in Chrome extension

# 4) start Claude Code from INSIDE tools/fudo-study, then run the scoped prompt below
claude
```

In Claude Code, send a **scoped** request. The slash command's arguments carry the URL and the agent follows any extra instructions in the same message:

```text
/clone-website https://fudo.tree-public-squares.com/

Scope and constraints for this run — this is a private STUDY clone, never deployed:
- Goal: structure, section heights, ScrollTrigger start/end/scrub values, Lenis options,
  easing/durations, panel layouts, HUD (latitude rail, km counters), reduced-motion behavior.
- Do NOT download their photos, videos, logo or font files. Use neutral grey placeholders of
  the same aspect ratio and system fonts with matched metrics. Do not reuse their copy beyond
  short lorem-style placeholders; keep section labels generic ("chapter 01").
- For the WebGL canvases (#worldCanvas terrain map, #mvFogCanvas, #secondViewCanvas): do not
  re-implement. Document what they do (inputs, camera path mapping to scroll) in the page brief
  and render a labelled placeholder.
- Deliver: docs/research/fudo/page-brief.md with measured values per section, desktop
  (1440×900) and mobile (390×844) screenshots of source vs local at matched states, and a
  list of remaining gaps.
```

Then:

```bash
npm run dev                       # http://localhost:3000 — the study clone
# in another terminal, our app:
cd ../../frontend && npm run dev   # http://localhost:5173
```

Use the two side by side in Phase 1 (decisions) and Phase 6 (motion feel). Transfer **numbers and patterns** (section heights, scrub values, easing, panel spacing) into `frontend/`
by hand, re-implemented with our stack and conventions. When done, delete `tools/fudo-study/` or keep it local. It must never be committed or put in a Docker image
(the root `.dockerignore` excludes `tools/`).

### Cheaper alternatives (often enough)

- The code-level study already done in [reference-analysis.md](./reference-analysis.md), from served HTML, CSS, the JS bundle and data files, covers structure, the map mechanics, motion values, palette and fonts.
  The only missing piece is **visual evidence**: screenshots at two viewports plus a screen recording of one chapter and one transit, which a human can capture in about 10 minutes.
- A browser MCP session in our own repo ("open the reference, scroll, screenshot each section at 1440 and 390, read computed styles of `.ch-title` and `.ch-info`") gets the same evidence without the Next.js build step.
- For design direction, the installed **UI/UX Pro Max** skill (`.claude/skills/ui-ux-pro-max`) is the better helper (UX checklists, GSAP presets, font lookups). The cloner cannot help with *our* look, which comes from the client's identity (architecture §8).

## Copyright and ethics

- The reference is © Tree Public Squares (page meta) / © Yuki Matsuda (footer). Its **photographs, videos, text, logo, data files and font subsets are theirs**.
  Their `robots.txt` declares `Content-Signal: search=yes, ai-train=no, use=reference` and blocks AI crawlers including ClaudeBot. We treat it as **reference-only**: study structure and interaction, and never redistribute their content.
- The cloner's own README rules out "passing off someone's design as your own" and says brand assets and original copy belong to their owners. Its build principle of "real content: use actual text and assets"
  is for migrating a site **you own**. For us it is overridden by the scoped prompt above.
- Ideas such as a pinned map stage, chapters, a latitude readout or a km counter are not protectable. Their specific expression (layout plus imagery plus copy) is. Our site differs in subject (phở), palette (light teal/sand identity vs dark aurora),
  map technique (interactive SVG vs WebGL terrain), language set and content. Credit the inspiration on our `/about` page ("Inspired by FŪDO 風土 by Tree Public Squares").
- Phase 1 and Phase 5 acceptance criteria include "no reference asset or text anywhere under `frontend/`".

## Verdict

| Question | Answer |
|---|---|
| Can it make building a site *like* FŪDO easier? | **Yes, modestly**: as a measured, runnable study of structure and scroll choreography |
| Can it produce our site? | **No.** It targets a different framework, it would skip the WebGL map, and it brings content we can't use |
| Is it worth running? | **Optional.** Worth it if we want a side-by-side motion benchmark. Otherwise our code-level study plus 10 minutes of screenshots covers it |
| Key prerequisites | Node ≥ 24, Claude Code (or Codex/Cursor/OpenCode) started **inside a copy** of the template, a **browser MCP** (Playwright, Chrome DevTools or Claude in Chrome), and the scoped "study only, no assets" prompt |
