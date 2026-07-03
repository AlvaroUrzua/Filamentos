# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Filamentos: a static single-page inventory manager for 3D-printing filament (Bambu Lab focused), in Spanish. No backend, no build step, no package.json — it's a single `index.html` that pulls React 18 (UMD), ReactDOM, and Babel Standalone from unpkg CDN and compiles an inline JSX `<script type="text/babel">` block in the browser on every load.

## Running / developing

There is no build or test tooling. To develop:
- Open `index.html` directly in a browser (`file://`), or serve the directory with any static file server (e.g. `python3 -m http.server`) — either works since there's no bundler and no CORS-sensitive fetches for app code.
- Changes are made by editing `index.html` directly and reloading the browser; Babel recompiles the JSX client-side on each page load.
- Deployment is via GitHub Pages, which just serves this directory statically.

There are no lint/test/build commands to run — verify changes by opening the page and exercising the UI manually.

## File layout

- `index.html` — everything: catalog data, all React components, and the mount call, all in two inline `<script>` blocks. This is the only file that matters at runtime.
  - First `<script>` (plain, not Babel): defines `window.BAMBU_CATALOG` (lookup table keyed by Bambu Lab's 5-digit product code → family/line/name/color/temps) and `window.FILAMENT_DATA` (the full sellable catalog array, each item derived from/aligned with `BAMBU_CATALOG` entries plus price in CLP). This must stay as a plain script (not `type="text/babel"`) so `window.FILAMENT_DATA` exists before the JSX script runs, and so it works from `file://` without CORS issues.
  - Second `<script type="text/babel" data-presets="react">` — all components and the `ReactDOM.createRoot(...).render(<App />)` call.
- `styles.css` — all styling, plain CSS with custom properties (design tokens) for theming. Note: there are **two** `:root` / `[data-theme="dark"]` token blocks in this file (an original warm-neutral palette near the top, then a "Redesign shell" section near the bottom that redefines the same custom properties with a green/teal palette). The later declarations win — if changing theme colors, edit the bottom "Redesign shell" block, not the first one.
- `catalog.js` — **not loaded by `index.html`** (no `<script src="catalog.js">` anywhere) and is a stale, smaller subset of the same `BAMBU_CATALOG`/`FILAMENT_DATA` data now embedded inline in `index.html`. Treat `index.html`'s inline data as the single source of truth; don't expect edits to `catalog.js` to have any effect on the running app.
- `logo.png` — app icon/favicon and sidebar brand mark.

## Architecture (inside `index.html`)

**State & persistence.** `App()` (bottom of the file) is the root component. All persistent state is plain JSON in `localStorage` via the `useLocal(key, initial)` hook (a `useState` + `useEffect` wrapper that JSON-encodes to a given key), under these keys:
- `filamentos_inventory_v1` — per-filament-id ownership/quantity/custom price (`STORAGE_KEY`)
- `filamentos_tweaks_v1` — UI display prefs: theme, swatch size/shape, density, collapsed sections (`TWEAKS_KEY`, defaults in `TWEAK_DEFAULTS`)
- `filamentos_custom_v1` — user-added custom filament colors, merged into the catalog at runtime (`CUSTOMS_KEY`)
- `filamentos_spools_v1` — actual physical spools owned, with usage entries/AMS slot/sealed/archived state (`SPOOLS_KEY`)
- `filamentos_calc_v1` — pricing calculator inputs (`CALC_KEY`, defaults in `CALC_DEFAULTS`)
- A few narrower keys for spool sort order, AMS filter, archive filter, and collapsed-entries state.

Export/import (`exportData`/`importData` in `App()`) bundle all of the above into one downloadable JSON backup (`filamentos-backup-*.json`, gitignored) and can restore from it.

**Data model.** `data` = `window.FILAMENT_DATA` concatenated with user customs (`customs.items`). Each filament item has `id`, `family` (PLA, PETG, PETG-HF, ABS, ASA, TPU, PA, PC, Support, etc.), `line`, `name`, `color` (+ optional `color2` for dual/marble finishes), `priceCLP`, temps, `weight`, optional `finish` (matte/metallic/translucent/sparkle/marble/dual/flex/glow) and optional `needsAMS`. Catalog items with a Bambu product code carry `code` (5-digit string) used to cross-reference `BAMBU_CATALOG`.

**Two distinct "ownership" concepts** that get merged into `ownedIds`:
1. `inventory[id]` — simple owned/quantity tracking (legacy/simple mode).
2. `spools` — richer per-physical-spool tracking with usage entries (grams used per print, with dates/notes), AMS slot assignment, sealed/archived flags. `spoolStatsByFilament` aggregates spools by `filamentId` for display (remaining %, count, sealed count) via `spoolUsed`/`spoolRemaining` helpers.

An item counts as "owned" if either has a positive quantity — see `ownedIds` computation in `App()`.

**Views.** `App()` switches on `view` state (`"dashboard" | "catalog" | "spools" | "calculator"`), each rendered by its own top-level component:
- `DashboardView` — summary/alerts, quick links into spools/catalog.
- Catalog view (inline in `App()`, not extracted) — filterable/searchable grid of `Swatch` components grouped by family → line, opens `DetailPanel` on selection.
- `SpoolsView` — list of `SpoolCard`s (physical spool tracking, drag-to-reorder, AMS assignment, sealed/archived toggles), backed by `NewSpoolModal` / `NewPrintModal`.
- `CalculatorView` — print cost/pricing calculator (cost, margin, IVA, suggested price).

CSS classes for a `project-*`/`calc` "Projects" concept exist in `styles.css` (`.project-card`, `.project-list`, etc.) but there is no corresponding `ProjectsView`/`ProjectCard` component or `view` case wired up yet — that CSS is currently dead/unused.

**Swatch rendering.** `Swatch` renders color chips in multiple shapes (`rounded`, `square`, `pill`, `circle`, `spool`). The `spool` shape draws a full SVG side-view spool (flanges, wound-filament cylinder that visually shrinks as remaining % drops, seal/lock indicators) — this is the most visually complex component in the file; if tweaking swatch visuals, search for `swatch-spool-svg` and the gradient defs (`flangeId`, `filamentId`, `sideId`, etc.) inside `Swatch`.

**Formatting helpers** (top of the Babel script): `formatCLP` (Chilean peso formatting), and near line 880: `parseGrams`/`roundGrams`/`formatG`/`weightToGrams`/`todayISO`/`spoolUsed`/`spoolRemaining` and usage-validation helpers (`usageExceedsRemaining`, `canUseRemaining`, `normalizeUsageForRemaining`) used by spool print-entry logic.

## Working conventions

- All UI copy is in Spanish (Chile) — keep new strings consistent with that (e.g. "Carretes", "Agregar color personalizado", CLP currency formatting).
- Since everything lives in one `index.html`, prefer targeted edits (Edit tool) over rewriting large sections; the file is ~3200 lines and components are clearly delimited by `function ComponentName(...) {`.
- When adding to the catalog data, add to `window.FILAMENT_DATA` (and `window.BAMBU_CATALOG` if it has an official Bambu product code) directly in `index.html`, not in `catalog.js`.
- No package manager, module bundler, or transpile step to keep in sync — there's nothing to `npm install` or build.
