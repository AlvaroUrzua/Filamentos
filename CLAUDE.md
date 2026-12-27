# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Filamentos: a static single-page app to track 3D-printing filament stock (Bambu Lab focused), in Spanish (Chile). No backend, no package.json, no npm — React 18 (UMD) is vendored in `vendor/` and the app is a single JSX file (`app.jsx`) compiled ahead of time to `app.js`.

This is the **v2 rewrite**: a deliberate simplification down to a single data model (physical spools). The old v1 (two overlapping ownership models, ~3200-line `index.html`) was replaced on 2026-07-04. On 2026-07-24 Babel Standalone was removed from the runtime (it was 3 MB compiled in the browser on every load) in favour of the `build.sh` step below.

## Running / developing

```sh
./build.sh          # app.jsx -> app.js   (obligatorio tras editar app.jsx)
```

- Edit `app.jsx` (all components) or `styles.css`, run `./build.sh`, reload. **`index.html` loads `app.js`, not `app.jsx`** — forgetting the build means the page silently keeps the old behaviour.
- `app.js` is generated but **committed** (GitHub Pages serves it as-is). Never hand-edit it; it carries a "GENERADO" header.
- `build.sh` runs in well under a second and installs nothing. It feeds Babel Standalone (cached in `.build-cache/`, gitignored) to whichever JS engine exists: Node if present, otherwise the `jsc` binary inside macOS's JavaScriptCore framework — the fallback for machines without Node (this one has had Node since late 2026, so Node is the path used here). `jsc` needs `console` and timer shims, which `build.sh` provides. (Do **not** reach for headless Chrome as a build engine: the first launch against a fresh `--user-data-dir` hangs indefinitely on this machine, which is why that approach was abandoned. Chrome is still fine for *smoke tests* when run against its default profile.)
- Open `index.html` directly (`file://`) or serve the directory statically — both work, and the app runs fully offline (only webfonts come from the network, with system-font fallbacks).
- Deployment is via GitHub Pages, which serves this directory statically.

There are no lint/test commands. Verify changes by opening the page and exercising the UI. For an automated smoke test, serve the dir and render with headless Chrome (`--dump-dom` + `--enable-logging=stderr`), seeding `localStorage` with a `<script>` inserted before `<link rel="stylesheet">` to render populated views; to assert on post-mount state, append a probe `<script>` that writes results into a DOM attribute after a `setTimeout` (base64 it if the payload contains markup).

## File layout

- `index.html` — page shell only: `<head>` (including the pre-paint theme script, see below), the Bambu Lab reference catalog, and the three `<script src>` tags in order: `vendor/react` → `vendor/react-dom` → `app.js`.
  - The catalog is a plain inline script defining `window.FILAMENT_DATA` (`id, code, family, line, name, color, color2?, priceCLP, tempNozzle, tempBed, weight, finish?, needsAMS?, legacy?`). It must load before `app.js`. Codes, names and hex values come from Bambu Studio's official `resources/profiles/BBL/filament/filaments_color_codes.json` (regenerated 2026-12-10; the 2.85 mm TPU 75A is left out); `priceCLP`, temps and weights are per-line estimates. Entries with `legacy:true` are the old pre-2026-12 catalog rows that don't exist in the official list: `PICKER_CATALOG` hides them, but they stay so v1 backups referencing those ids still resolve — **never delete a catalog id**, mark it `legacy` instead. Official rows that matched an old row by family+line+code kept the old id for the same reason. **`priceCLP` is the price of the spool, not per kilo** — several entries weigh 500 g — so always normalize with `catalogPricePerKg(f)`. This catalog is **reference only**: it powers the color picker when creating a spool and resolves old v1 backups on import; the real stock lives in the spools the user creates.
- `app.jsx` — the whole app (source of truth). `app.js` — its compiled output.
- `styles.css` — all styling, plain CSS with design-token custom properties on `:root` (light) and `[data-theme="dark"]`. Single palette (green/teal). **The app's default theme is dark** (`SETTINGS_DEFAULTS.theme`), even though the `:root` tokens are the light set — that mismatch is why `index.html` has an inline script in `<head>` that reads the saved theme and stamps `data-theme` (plus `<meta name="theme-color">`) before first paint. Keep it in sync with `THEME_COLORS` in `app.jsx`.
- `vendor/` — React + ReactDOM UMD builds, same-origin (no CDN, no SRI needed, works offline).
- `build.sh` — the JSX compiler. `logo.png` — favicon and brand mark (256×256 ≈ 59 KB; it used to be 1254×1254 / 1.1 MB, don't let it grow back).

## Architecture (inside `app.jsx`)

**Data model — a single concept: the physical spool.** Each spool is self-contained with its color denormalized (no runtime dependency on the catalog):
```
{ id, colorName, hex, hex2|null, material, line, code|null, brand,
  initialG, entries:[{id,date,grams,note,kind?,measuredG?}], amsSlot|null, sealed, archived,
  pricePerKg|null, createdAt }
```
- Remaining grams = `initialG − Σ entries.grams`, clamped ≥ 0 (`spoolRemaining`); `spoolPct` is the % for the ring/bar, always measured against `FULL_SPOOL_G` (1 kg) rather than the spool's own initial weight. "Low" is a fixed `LOW_G` (150 g) via `spoolIsLow`. `spoolValue` prorates `pricePerKg` over what's left; `gramsCost(sp, g)` costs an arbitrary number of grams at the spool's price (used per usage entry and for the live preview in `LogPrintModal`), and `spoolSpent` is that over everything used. All three return `null` when the spool has no price. Registering a print appends an entry (and auto-unseals). The color inventory and total kg remaining are **derived** by aggregating spools — there is no separate inventory store.
- **Weighings are entries too.** An entry with `kind === WEIGH` (`"pesaje"`) records that the spool was put on a scale: `measuredG` is the filament-only weight. `WeighModal` asks for the raw scale reading and subtracts the tare ticked in the modal (empty spool, cardboard, storage bag — grams editable and remembered in `settings.tare`); only the net result is stored, never the tare or the raw reading. `grams` is the signed adjustment `(initialG − Σ grams) − measured`, computed from the **unclamped** remaining (an overdrawn spool shows 0 g but its excess must be given back too), that makes `spoolRemaining` land exactly on it. So a weighing **can carry negative grams** — the one exception to the ≥ 0 rule, honoured in `sanitizeSpools` and in `gramsCost` (which therefore accepts negatives, and whose result is printed with `formatCLPSigned` so it doesn't render as `$-456`). Keeping the adjustment inside `entries` is what keeps `remaining = initialG − Σ grams` true everywhere and lets a bad weighing be undone with the same X as any usage row. `isWeigh(e)` tests an entry; `lastWeighing(sp)` returns `{date, measuredG, printsSince}` for the most recent one — `printsSince > 0` means prints were logged on top of the measurement, so the number is estimated again and the ⚖ badge renders dimmed (`.badge--weigh.is-stale`). Weighing does **not** unseal a spool (you can weigh a sealed one); `addEntry` in `App()` branches on `isWeigh` for that.

**State & persistence.** `App()` (bottom of the file) is the root. Persistent state is JSON in `localStorage` via the `useLocal(key, initial)` hook (a `useState`+`useEffect` wrapper; handles both array and object initials; its third return value is `true` when the last write failed, which `App` surfaces as a warning banner) under exactly three keys:
- `filamentos_v2_spools` — the spool array (the entire stock).
- `filamentos_v2_settings` — `{ theme, amsUnits, sort, tare }`, normalized by `sanitizeSettings` (`tare` = `{ <key>G, <key> }` per item of `TARE_ITEMS`, via `sanitizeTare`: empty spool 211 g and cardboard 27 g ticked by default, sealed bag with clip + silica 27 g unticked. To add a tare item, add it to `TARE_ITEMS`; modal, defaults and sanitizer follow).
- `filamentos_v2_calc` — calculator inputs (`CALC_DEFAULTS`).

A legacy fourth key (`filamentos_v2_sort`) is migrated into `settings.sort` on mount and deleted; anything persisted must live in these three keys or it won't be in backups.

**Export/import.** `exportData` bundles all three into one backup (`filamentos-backup-*.json`, `version:2`). `importData` detects the format: a `version:2` bundle (array `spools`) or an old v1 bundle (`inventory` / `spools.items` / `customs`) run through `migrateV1` — old spools become new spools (color resolved from `FILAMENT_DATA` + the backup's customs by `filamentId`), and old simple `inventory[id]` quantities become that many sealed full spools. **Both paths go through `sanitizeSpools`**, which drops junk, forces unique ids (spools and entries), validates hex colors and AMS slots (`/^[A-D][1-4]$/`, unique, never on archived spools) and coerces every numeric field. Trust nothing from an imported file.

**Views.** `App()` switches on `view` (`"carretes" | "impresiones" | "ams" | "calc"`), navigable via top nav (desktop) / bottom nav (mobile):
- `CarretesView` — summary stat tiles + search/material filter + sort + archived toggle, then a grid of `SpoolCard`s. The material options derive from whichever list is showing (active or archived), and switching that toggle resets the material filter. Sort lives in `settings.sort`, passed down from `App`. `SpoolCard` shows the `Swatch` (color disc with a remaining-% ring), badges (AMS slot, sealed, weighed, low), a remaining bar, remaining value in CLP, and actions (register print, weigh, edit, seal, archive, delete, expandable history — each entry shows date, grams, cost in CLP and note, closed by a total row; weighing rows are labelled "⚖ Pesaje: N g" and the toggle says "registros" instead of "usos" when any exists).
- `ImpresionesView` — the global log: every entry of every spool (archived included) flattened by `allEntries(spools)` into `{...entry, spool, cost}` rows, so a past print's cost can be found without opening each card. Local filter state (not persisted): search over note+color+material+line, period (`periodRange` returns an ISO `{from,to}` compared as text), material, record type (prints only / prints+weighings / weighings only) and sort (`HIST_SORT_OPTIONS`). Stat tiles are computed over the *filtered* rows (count, grams, total cost, average — the average skips price-less spools, whose count is disclosed under the list). When sorted by date the rows are grouped under `monthLabel(date)` headers. Clicking a row's spool jumps to `CarretesView` filtered by that color (same `search` state the palette drives); the X removes the entry via `removeEntry` (which asks for confirmation).
- `AMSView` — configurable AMS units (`UNIT_LABELS` A–D × `SLOTS_PER_UNIT` = 4). Tapping a slot opens `AssignModal` to load/unload a spool; assigning to an occupied slot frees the previous occupant. Slot ids are strings like `"A1"`.
- `CalcView` — print cost/pricing calculator (filament, energy, machine wear, labor, failure margin → price with markup/margin mode and optional IVA). Can pull a spool's `pricePerKg`. In "margen sobre precio" mode a margin ≥ 100% is impossible, so it's capped at 95% and warned about instead of silently returning the cost.

**Modals & shared UI.** `Modal` (bottom-sheet) is a proper dialog: `role="dialog"`/`aria-modal`/`aria-labelledby`, Esc and overlay-click to close, body scroll locked, focus moved in on mount (respecting a child's `autoFocus`), Tab trapped inside, and focus restored to the opener on close. Its mount effect runs **once** — `onClose` is held in a ref precisely so a parent re-render can't re-run it and steal focus mid-typing; keep that invariant if you touch it. Then `SpoolForm` (create/edit, with catalog search picker + manual fields), `LogPrintModal` (grams used + date + note, quick-gram chips), `WeighModal` (raw scale reading − ticked tare + date + note, with a live reading−tare/measured/estimated/adjustment preview; a reading below the tare blocks saving), `AssignModal`, and `PaletteModal` — a "Mis colores" quick-access (palette button in the topbar) showing only owned colors, deduplicated via `ownedColors(spools)` (grouped by material+name+hex, with per-color total remaining, spool count and sealed count); tapping a color jumps to `CarretesView` filtered by it. The Carretes search query is lifted to `App` state (`search`) so the palette can drive it. Shared: `Swatch`, `Bar`, `Field`, and the inline-SVG `Icon` set (built by the `svg(children)` factory).

**Formatting helpers** (top of the file): `formatCLP`/`formatCLPSigned`, `formatG`/`formatKg`/`roundG`, `parseNum`, `weightToGrams`, `catalogPricePerKg`, `todayISO`/`fmtDate`, `uid`, the spool aggregates `spoolUsed`/`spoolRemaining`/`spoolPct`/`spoolValue`/`spoolIsLow`/`gramsCost`/`spoolSpent`/`isWeigh`/`lastWeighing`/`allEntries`/`monthLabel`, and the sanitizers `sanitizeSpools`/`sanitizeSettings`.

## Working conventions

- All UI copy is Spanish (Chile) — keep new strings consistent (e.g. "Carretes", "Registrar impresión", CLP formatting via `formatCLP`).
- **Every user-entered number goes through `parseNum`**, never `parseFloat`. It understands Chilean formatting: `"16.990"` is 16990 (thousands) and `"16,99"` is 16.99 (decimal). Plain `parseFloat("16.990")` silently yields 16.99 — that was a real bug.
- `app.jsx` is one file; prefer targeted `Edit`s. Components are delimited by `function ComponentName(...) {` and grouped by section-comment banners. Always re-run `./build.sh` afterwards.
- The catalog (`window.FILAMENT_DATA`) is reference data for the picker/migration only — adding a catalog entry does not create stock. Real stock is always spool objects the user creates.
- Nothing to `npm install`; the only build artifact is `app.js`.
