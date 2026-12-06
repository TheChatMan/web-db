# Data

The source of truth is the master sheet. This folder is a snapshot. Refresh it by exporting the sheet again. Do not put the sheet ID in this repo.

The December 6, 2026 export was supplied as a gzipped tar. Private columns were already removed. `counties.json` has the 72 counties. `rules.json` has the rule rows that decoded as complete JSON objects before the archive ended. `sources.json` and `changelog.json` are present for the next full export. Do not edit these files by hand.

`county-paths.json` is a simplified map of Wisconsin counties from the US Census Bureau cartographic boundary file `cb_2023_us_county_20m` (STATEFP 55). It is public-domain boundary data, committed so the site build does not download anything. Regenerate it with `node scripts/generate-county-map.mjs` after replacing `wi-counties.geojson`.
