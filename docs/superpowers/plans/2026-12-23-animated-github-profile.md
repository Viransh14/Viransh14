# Animated GitHub Profile README Implementation Plan

> **For agentic workers:** Executing inline in this session task-by-task with verification before completion.

**Goal:** Build a deterministic, accessible, fully animated GitHub Profile README generator for Viransh Jain (`Viransh14`) using pure CSS-keyframe SVGs in both dark and light themes, automated daily via GitHub Actions.

**Architecture:** Node.js 22+ ES module pipeline split into `profile/config.json` (central configuration), `profile/fetch.mjs` (GitHub GraphQL API fetcher with pagination, rate-limit handling, and labeled sample/unavailable fallback), `profile/lib/` (focused helpers for palette, portrait pixel-art quantization, 5×7 pixel font, font subsetting, icons, streak math, XML escaping, SVG layout primitives), and `profile/render.mjs` (orchestrator emitting light/dark SVG cards, `README.md`, and `profile/preview.html`).

**Tech Stack:** Node.js v24.14.0 ESM, `sharp` 0.35.6, `simple-icons` 16.41.0, `subset-font` 2.10.0, `@fontsource/jetbrains-mono` 5.3.1 (OFL-1.1), `node:test` + `node:assert/strict`.

## Global Constraints

- Pure CSS `@keyframes` inside SVGs; zero JavaScript inside SVGs; zero external network resources required by rendered SVGs.
- 10–14s loop cycle (12s standard across cards) with build → hold (readable most of cycle) → clear → rebuild.
- Full `@media (prefers-reduced-motion: reduce)` support showing the completed static card; default static frame is complete.
- Dark palette: bg `#080B10`, card `#0D1117`, border `#212B3A`, text `#E6EDF3`, muted `#8B949E`, accent `#58A6FF`.
- Light palette: bg `#FFFFFF`, card `#F6F8FA`, border `#D0D7DE`, text `#1F2328`, muted `#59636E`, accent `#0969DA`.
- 7 accessible electric-blue accent shades generated deterministically per theme for portrait and contribution squares.
- Header 1280×420, portrait cropped around face and converted to 40×40 rounded pixel-art squares, `VIRANSH` in 5×7 pixel font.
- Stats card ~630px wide with logarithmic contribution-block towers.
- Languages card ~630px wide with exact 10×10 (100 squares) largest-remainder rounding.
- Streak card handles UTC/configured timezone dates and incomplete current day without breaking streaks.
- Featured projects strictly verified against `https://api.github.com/users/Viransh14/repos`; `FORGE` is not public so `Synthetic-Vulnerability-Scanner` replaces it as the 4th verified card.
- Omit unconfigured social/contact links (only GitHub verified right now).
- Never commit secrets or fabricate dates/metrics/URLs; stay on `feature/animated-profile`.

## Review Focus

1. Missing `GITHUB_TOKEN` must never throw or emit fake "live" stats — output must set `isSample: true` and render visible `SAMPLE DATA` badges.
2. Language percentages must sum to *exactly* 100 squares via largest-remainder rounding even with tiny shares (0.1%) or zero total bytes.
3. Current incomplete day with `contributionCount === 0` must not reset an active streak if yesterday had contributions; timezone boundary must be respected.
4. XML special characters (`&`, `<`, `>`, `"`, `'`) in repository descriptions, titles, or taglines must be escaped so every SVG parses as strict XML.
5. Deterministic generation: running `node profile/render.mjs` twice with identical inputs must produce byte-for-byte identical SVG and Markdown outputs.

---

### Task 1: Project scaffold & pinned dependencies
- Create `package.json` (ESM, Node `>=22`, exact pinned versions), `.gitignore`, `npm install`, verify `simple-icons` exports for all 16 technologies (including fallbacks if a slug like `java` is absent in v16), and copy JetBrains Mono license file to `profile/fonts/LICENSE.txt`.

### Task 2: Configuration & GitHub GraphQL fetcher
- Create `profile/config.json` with verified personal info, theme palettes, verified 4 public projects, 16 tech items, about git log items (no fabricated dates), social links (only GitHub configured).
- Create `profile/fetch.mjs` with GraphQL queries, pagination for repositories & languages, retry/rate-limit handling, CLI flags (`--sample`, `--unavailable`), and clear `source` metadata (`live` | `sample` | `unavailable`).

### Task 3: Core rendering library (`profile/lib/`)
- `palette.mjs`: 7-shade electric-blue ramp generator + WCAG contrast verification helpers.
- `xml.mjs`: strict XML escaping, SVG validation helpers, deterministic formatting.
- `pixel-font.mjs`: 5×7 bitmap font glyphs for `VIRANSH` (and full uppercase ASCII fallback).
- `portrait.mjs`: `sharp` face-centered square crop of `profile/avatar.jpg` → 40×40 rounded pixel-art grid quantized into 7 shades with luminance contrast stretching and white-background handling.
- `font.mjs`: `subset-font` WOFF2 subsetting of JetBrains Mono (400, 600, 700) embedded as base64 data URIs with OFL-1.1 license bundled.
- `icons.mjs`: `simple-icons` lookup for the 16 technologies + social icons (and crisp monoline SVG fallback only if Simple Icons lacks a brand such as Java or generic SQL/Email).
- `stats.mjs`: streak calculation (timezone-aware, incomplete current day handling), logarithmic tower scaling, largest-remainder 100-square language grid.
- `svg-shell.mjs`: shared SVG frame, embedded font styles, reduced-motion rules, and common animation timing tokens.

### Task 4: Card generators (`profile/lib/cards/`) + orchestrator (`profile/render.mjs`)
- `header.mjs` (1280×420): 40×40 pixel portrait, contribution-grid reveal into `VIRANSH`, light sweep, role/education/tagline.
- `about.mjs` (1280px wide): animated `git log --graph` with branch lines, commit indicators (`HEAD -> main`), sequential reveal, no fabricated dates.
- `tech.mjs` (1280px wide): 8×2 grid of 16 technology tiles with official icons, readable labels, staggered entrance.
- `stats.mjs` (630px wide): commits, PRs, issues, stars, repositories as log-scaled contribution-block towers with real numbers.
- `languages.mjs` (630px wide): exact 10×10 (100 squares) contribution-square grid + accurate legend.
- `streak.mjs` (1280px wide): 52-week contribution calendar with sequential longest-streak highlight + total, current streak, longest streak.
- `projects.mjs` (630px wide each, 4 cards): clickable project cards with name, description, language, tags.
- `contact.mjs` (small card(s)): renders configured links only (GitHub now; LinkedIn/Email/Instagram automatically omitted when empty).
- `footer.mjs` (1280px wide): animated terminal `git push origin main` → contribution-square progress bar → `Everything up-to-date.`.
- `profile/render.mjs`: generates `profile/cards/*.svg` (dark & light), `README.md` with `<picture>` + `prefers-color-scheme`, and `profile/preview.html`.

### Task 5: GitHub Actions workflow
- Create `.github/workflows/profile-cards.yml`: daily cron, `workflow_dispatch`, push trigger on `main` excluding `profile/cards/**`, `README.md`, `profile/data/**`, `contents: write`, concurrency group, `npm ci`, fetch, render, validate, commit only if changed with `[skip ci]` guard.

### Task 6: Comprehensive test suite (`profile/tests/`)
- Unit & integration tests with `node:test` covering XML validity, no JS/external URLs in SVGs, animation timing & reduced motion, 100-square rounding, streak calculation & incomplete day, logarithmic tower scaling, portrait dimensions & 7-shade quantization, deterministic output, missing-token sample/unavailable behavior, project URL verification, README `<picture>` markup, workflow YAML safety, and secret scanning.

### Task 7: Preview, visual/animation inspection & CodeRabbit review
- Generate cards, start local preview server, capture light/dark desktop & mobile screenshots + animated frame sequence via headless Edge/Chrome or browser tool, inspect `profile/avatar.jpg` pixel-art likeness and all cards carefully, fix any clipping/overlap/contrast/timing issues, run UI Animation review rubric, run full test suite, and run CodeRabbit CLI review if auth is accessible.
