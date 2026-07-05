# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Filamentos: a static single-page app to track 3D-printing filament stock (Bambu Lab focused), in Spanish (Chile). No backend, no build step, no package.json — a single `index.html` pulls React 18 (UMD), ReactDOM and Babel Standalone from the unpkg CDN and compiles an inline JSX `<script type="text/babel">` block in the browser on every load.

This is the **v2 rewrite**: a deliberate simplification down to a single data model (physical spools). The old v1 (two overlapping ownership models, ~3200-line `index.html`) was replaced on 2026-07-04.

## Running / developing

There is no build or test tooling. To develop:
- Open `index.html` directly (`file://`) or serve the directory with any static server (e.g. `python3 -m http.server`) — both work since there's no bundler and no CORS-sensitive fetches for app code.
- Edit `index.html` / `styles.css` and reload; Babel recompiles the JSX client-side each load.
- Deployment is via GitHub Pages, which serves this directory statically.

There are no lint/test/build commands — verify changes by opening the page and exercising the UI. For an automated smoke test, serve the dir and render with headless Chrome (`--dump-dom` + `--enable-logging=stderr`), optionally seeding `localStorage` with a `<script>` placed just before the Babel block to render populated views.

## File layout

- `index.html` — everything at runtime, in two inline `<script>` blocks:
  - First (plain, **not** Babel): defines `window.FILAMENT_DATA`, the Bambu Lab reference catalog array (`id, code, family, line, name, color, color2?, priceCLP, tempNozzle, tempBed, weight, finish?, needsAMS?`). Must stay a plain script (not `type="text/babel"`) so it exists before the JSX runs and works from `file://`. This catalog is **reference only** — it powers the color picker when creating a spool and resolves old v1 backups on import; the real stock lives in the spools the user creates. (v1's separate `window.BAMBU_CATALOG` lookup was removed as redundant.)
  - Second (`type="text/babel" data-presets="react"`): all components + the `ReactDOM.createRoot(...).render(<App />)` call.
- `styles.css` — all styling, plain CSS with design-token custom properties on `:root` and `[data-theme="dark"]`. Single palette (green/teal); light is default, dark toggled via `data-theme` on `<html>`. To change theme colors edit the token blocks at the top.
- `logo.png` — favicon and sidebar brand mark.
- `catalog.js` was deleted (it was stale and unused).

## Architecture (inside `index.html`)

**Data model — a single concept: the physical spool.** Each spool is self-contained with its color denormalized (no runtime dependency on the catalog):
```
{ id, colorName, hex, hex2|null, material, line, code|null, brand,
  initialG, entries:[{id,date,grams,note}], amsSlot|null, sealed, archived,
  pricePerKg|null, createdAt }
```
- Remaining grams = `initialG − Σ entries.grams`, clamped ≥ 0 (`spoolRemaining`); `spoolPct` is the % for the ring/bar. Registering a print appends an entry (and auto-unseals). The color inventory and total kg remaining are **derived** by aggregating spools — there is no separate inventory store.

**State & persistence.** `App()` (bottom of the file) is the root. Persistent state is JSON in `localStorage` via the `useLocal(key, initial)` hook (a `useState`+`useEffect` wrapper; handles both array and object initials) under three keys:
- `filamentos_v2_spools` — the spool array (the entire stock).
- `filamentos_v2_settings` — `{ theme, amsUnits }`.
- `filamentos_v2_calc` — calculator inputs (`CALC_DEFAULTS`).

**Export/import.** `exportData` bundles all three into one backup (`filamentos-backup-*.json`, `version:2`). `importData` detects the format: a `version:2` bundle (array `spools`) loads directly; an old v1 bundle (`inventory` / `spools.items` / `customs`) is run through `migrateV1` — old spools become new spools (color resolved from `FILAMENT_DATA` + the backup's customs by `filamentId`), and old simple `inventory[id]` quantities become that many sealed full spools.

**Views.** `App()` switches on `view` (`"carretes" | "ams" | "calc"`), navigable via top nav (desktop) / bottom nav (mobile):
- `CarretesView` — summary stat tiles + search/material filter + archived toggle, then a grid of `SpoolCard`s. `SpoolCard` shows the `Swatch` (color disc with a remaining-% ring), badges (AMS slot, sealed, low), a remaining bar, and actions (register print, edit, seal, archive, delete, expandable usage history).
- `AMSView` — configurable AMS units (`UNIT_LABELS` A–D × `SLOTS_PER_UNIT` = 4). Tapping a slot opens `AssignModal` to load/unload a spool; assigning to an occupied slot frees the previous occupant. Slot ids are strings like `"A1"`.
- `CalcView` — print cost/pricing calculator (filament, energy, machine wear, labor, failure margin → price with markup/margin mode and optional IVA). Can pull a spool's `pricePerKg`.

**Modals & shared UI.** `Modal` (bottom-sheet, Esc to close), `SpoolForm` (create/edit, with catalog search picker + manual fields), `LogPrintModal` (grams used + date + note, quick-gram chips), `AssignModal`, and `PaletteModal` — a "Mis colores" quick-access (palette button in the topbar) showing only owned colors, deduplicated via `ownedColors(spools)` (grouped by material+name+hex, with per-color total remaining, spool count and sealed count); tapping a color jumps to `CarretesView` filtered by it. The Carretes search query is lifted to `App` state (`search`) so the palette can drive it. Shared: `Swatch`, `Bar`, `Field`, and the inline-SVG `Icon` set (built by the `svg(children)` factory).

**Formatting helpers** (top of the Babel script): `formatCLP`, `formatG`/`formatKg`/`roundG`, `parseNum`, `weightToGrams`, `todayISO`/`fmtDate`, `uid`, and the spool aggregates `spoolUsed`/`spoolRemaining`/`spoolPct`.

## Working conventions

- All UI copy is Spanish (Chile) — keep new strings consistent (e.g. "Carretes", "Registrar impresión", CLP formatting via `formatCLP`).
- Everything is one `index.html`; prefer targeted `Edit`s. Components are delimited by `function ComponentName(...) {` and grouped by section-comment banners.
- The catalog (`window.FILAMENT_DATA`) is reference data for the picker/migration only — adding a catalog entry does not create stock. Real stock is always spool objects the user creates.
- No package manager, bundler, or transpile step to keep in sync — nothing to `npm install` or build.
