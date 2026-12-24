# Data

The source of truth is the master sheet. This folder holds the state registry and per-state snapshots. Refresh a state by exporting the sheet again. Do not put the sheet ID in this repo, and do not edit snapshot files by hand.

`states.json` lists each state the site knows about. A live row has `status` `"live"`, a two-letter `code`, `name`, `jurisdiction_unit`, `state_agency_name`, `last_verified`, and map file names.

Each live state lives under `states/<code>/`:

- `counties.json`, `rules.json`, `sources.json`, `changelog.json`: hashed snapshot.
- `snapshot.json`: row counts and sha256 of each hashed file's canonical JSON (the same bytes as the minified export).
- `trail-rules.json`: trail overrides. Not part of the snapshot hash. County pages, trail pages, and search read it. A new row does not need a code change.
- Map files named in the registry `map` object. County paths are public-domain boundary data, committed so the site build does not download anything. Regenerate paths with `npm run map` only when replacing the geojson.

`contributors.json` is a moderated list of handles. It is not part of a snapshot hash and it can be empty.

`scripts/validate-data.mjs` checks each live state's hash, schema, and row counts independently.
