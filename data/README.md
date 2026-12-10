# Data

The source of truth is the master sheet. This folder is a snapshot. Refresh it by exporting the sheet again. Do not put the sheet ID in this repo, and do not edit these files by hand.

The December 6, 2026 export is stored here, with December 8, 2026 corrections for the Winnebago Ch. 19 dates, the Buffalo County ordinance index link, and a site polish round, and December 9, 2026 corrections for WAL-004, BUR-002, and POL-003, pretty-printed:

- `counties.json`: 72 counties
- `rules.json`: 229 rules
- `sources.json`: 196 sources
- `changelog.json`: 114 changelog rows

`scripts/validate-data.mjs` checks those row counts and the sha256 of each file's canonical JSON (the same bytes as the minified export).

`county-paths.json` is a simplified map of Wisconsin counties from the US Census Bureau cartographic boundary file `cb_2023_us_county_20m` (STATEFP 55). It is public-domain boundary data, committed so the site build does not download anything. Regenerate it with `node scripts/generate-county-map.mjs` after replacing `wi-counties.geojson`.

`wi-counties-s.json` is the drawing used by the county map. `contributors.json` is a moderated list of handles. It is not part of the snapshot hash and it can be empty.

`trail-rules.json` is the trail-level override list. It is not part of the snapshot hash. Append a row to add a trail. County pages, trail pages, and search read the file. A new row does not need a code change.
