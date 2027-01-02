# US eBike Database

Static Astro site for US e-bike rules. Wisconsin is the live state. Read this before editing.

## Site map

- `data/`: state registry and per-state snapshots. `scripts/validate-data.mjs` checks each live state's row counts and sha256 independently. Do not edit a snapshot by hand. See `data/README.md`.
  - `states.json`: live and planned states. A live row has `code`, `name`, `status`, `jurisdiction_unit`, `state_agency_name`, `last_verified`, and `map`.
  - `states/<code>/`: `counties.json`, `rules.json`, `sources.json`, `changelog.json` hashed snapshot; `snapshot.json` hash manifest; `trail-rules.json` trail overrides; map files named in the registry.
  - `trail-rules.json` fields include `trail_id`, `name`, `aliases`, `manager`, `counties`, `source_type`, `relation_to_county`, `rule_summary`, `quote` or `quotes`, `source_url`, `checked`, `status`, `site_page`. Optional `county_quote` only when an official page names the county.
  - `contributors.json`: moderated handles. Not hashed.
- `src/pages/`: routes. Home `index.astro` (`/`). Live state map `[state]/index.astro` (`/wi/`). County `[state]/[county]/index.astro` (`/wi/milwaukee/`) and class `[state]/[county]/[klass].astro` (`/wi/milwaukee/c2/`). State law `[state]/state-law.astro`. Trails `[state]/trail/[slug]/`. Parks `[state]/park/[slug]/`. `county/[slug].astro` and `state.astro` are refresh redirects. Also about, changelog, contact, contributors, how-we-verify, sources, report-error, support, pro, progress, offline, thanks, 404, `sitemap.xml.js`, `sitemap-core.xml.js`, `sitemap-[state].xml.js`, `llms.txt.js`, `llms-[state].txt.js`, `data/[state]-rules.json.js`, `search/[state].json.js`, `og/[...slug].png.ts`.
- `src/components/`: page UI. County answer `CountyView.astro`, print sheet `CountySheet.astro`, rules `RuleCard.astro`, trail boxes `TrailOverrides.astro`, map `CountyMap.astro`.
- `src/lib/`: loaders and page models. State registry `states.mjs`. Trail copy `trail-rules.mjs`. Paths and the live origin `paths.mjs`.
- `src/layouts/Base.astro`: document shell, nav, content security policy.
- `src/styles/`: `global.css`, `base.css`, `site.css`, `theme.css`, `tokens.css`. Breakpoints sit at 720, 900, and 1200.
- `public/`: `CNAME`, icons, fonts, `manifest.webmanifest`, client scripts in `public/scripts/`.
- `scripts/`: `validate-data.mjs`, `check-budget.mjs`, `generate-assets.mjs`, `generate-sw.mjs`, `generate-county-map.mjs`, `verify`.
- `tests/`: `headlines.check.mjs` and `trail-rules.check.mjs` (`node:test`, part of validate). `site.spec.js` is Playwright.
- `design/contrast.py`: contrast check. Fonts and `design/states.json` live beside it.
- `docs/DESIGN.md`: design notes.
- `astro.config.mjs`: `site` is `https://ebike.chatman.solutions`, `trailingSlash` always, styles not inlined.
- `playwright.config.js`: base URL `http://127.0.0.1:4321`, web server `npm run preview`.
- `lighthouserc.cjs`: Lighthouse CI against `dist/`.
- `.github/workflows/site.yml`: the `site` workflow.

## File-to-Responsibility Map

| Path | Primary exports | Responsibility |
| --- | --- | --- |
| `src/pages/index.astro` | default page | Home `/` |
| `src/pages/[state]/index.astro` | `getStaticPaths` | Live state map `/wi/` |
| `src/pages/[state]/[county]/index.astro` | `getStaticPaths` | County page `/wi/milwaukee/` |
| `src/pages/[state]/[county]/[klass].astro` | `getStaticPaths` | Class page `/wi/milwaukee/c2/` |
| `src/pages/[state]/state-law.astro` | `getStaticPaths` | State law `/wi/state-law/` |
| `src/pages/[state]/trail/[slug]/index.astro` | `getStaticPaths` | Trail page |
| `src/components/CountyView.astro` | default component | County answer, banner, municipal note |
| `src/components/RuleCard.astro` | default component | One rule card, citation, source button |
| `src/components/TrailOverrides.astro` | default component | County trail override boxes |
| `src/lib/search-index.mjs` | `searchRows` | Unified search rows |
| `src/pages/search/[state].json.js` | `GET` | Search JSON `/search/wi.json` |
| `public/scripts/search.js` | browser IIFE | County, trail, and park search UI |
| `src/styles/tokens.css` | `--st-primary`, `--st-accent` | Per-state color tokens |
| `src/styles/theme.css` | citation and stamp rules | Theme, stamps, citation strip |
| `src/lib/data.mjs` | `stateData`, `allLiveSources` | Load a state pack |
| `src/lib/rules.mjs` | `pageModel`, `sourceMode`, `slugify` | Rule grouping and source mode |
| `src/lib/status.mjs` | `verdict`, `chipLabel` | Allowed-value verdicts |
| `src/lib/banner.mjs` | `classBanner`, `overallStatus` | County class banner copy |
| `src/lib/trail-rules.mjs` | `countyOverrideModel`, `trailPageModel` | Trail override and note models |
| `scripts/validate-data.mjs` | CLI | Snapshot hashes, schema, row counts |
| `scripts/verify` | CLI | Validate, contrast, build, HTML, links, screenshots |
| `tests/site.spec.js` | Playwright specs | Page, citation, trail, and axe checks |
| `tests/trail-rules.check.mjs` | `node:test` | Trail override model checks |

## Find code efficiently

- Start with this file's site map and the brief's "Read first" list.
- Use `rg` for the symbol or route, then open only matching files and their direct imports, callers, and tests.
- Never list or read the whole repo.
- Before editing, check what calls or imports the code being changed.
- If finding the code takes more than ~10 file reads, stop and report instead of scanning further.

## Commands

Node 22, from the workflow. Install with `npm ci`.

There is no `dev` script. Serve a build with `npm run preview` (`astro preview --host 127.0.0.1 --port 4321`).

- `npm run validate`: `node scripts/validate-data.mjs` and `node --test tests/headlines.check.mjs tests/trail-rules.check.mjs`.
- `npm run contrast`: `python3 design/contrast.py`. The workflow runs this on its own. `prebuild` runs it again.
- `npm run build`: `prebuild` (validate-data, contrast, generate-assets), then `astro build`, `node scripts/generate-sw.mjs`, `node scripts/validate-data.mjs --dist`, `node scripts/check-budget.mjs`.
- `npm test`: `playwright test`. The workflow installs the browser first: `npx playwright install --with-deps chromium`.
- `npm run lhci`: `lhci autorun`.
- `npm run map`: `node scripts/generate-county-map.mjs`.
- `scripts/verify` and `npm run verify`: validate, contrast, build, HTML checks, internal link checks, then screenshots. The log and PNGs go to `test-results/verify/` (already covered by the `test-results/` gitignore). Stdout is one PASS or FAIL line per stage, then a final PASS or FAIL. Screenshot stage needs the Playwright Chromium install above. It does not use the network.

## Deploy

GitHub Pages via the `site` workflow. Pull requests run the `check` job only. The `deploy` job runs after `check` only on a push to `main`. The live site is https://ebike.chatman.solutions (`astro.config.mjs` `site`, `public/CNAME`).

## Do not touch

- `public/CNAME`
- Workflow deploy config (the `deploy` job, Pages permissions, the main-only Pages artifact)
- Data source URLs or quotes, unless the task is about them
- Anything secret

## Content

- Every public fact must be 100% accurate and traceable to an official source in the data file. Flag anything unverifiable instead of publishing it.
- No em dashes.
- No AI-sounding filler or markers.
- Nothing political.
- No personal email or home address.
- Mobile-first, small bundle, no heavy dependencies.
- No secrets in client code. Sanitize input.

## Lessons

- PR CI runs `check` only. Deploy runs after merge to `main`.
- Trail wording should stay consistent across entries (e.g. `Class 2: not listed by DNR`).
- Counties are linked to a trail only when an official DNR page names that county.
- The forms backend is a Google Apps Script web app. It takes urlencoded POSTs and redirects. Clients must follow redirects and must not force the method on the redirect (`curl -L` without `-X POST`).
