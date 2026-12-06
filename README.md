# WEB Db

WEB Db is a free lookup for Wisconsin e-bike rules. It is a Chatman.Solutions project.

The site is a static Astro build. County pages, the state rules, and the status map are generated from the JSON snapshot in `data/`.

## Scripts

- `npm run validate` checks the snapshot and fails on a broken citation, a missing source, or a dash that does not belong in the copy.
- `npm run build` validates, builds `dist/`, then checks the built pages.
- `npm run preview` serves `dist/` at http://127.0.0.1:4321
- `npm test` runs Playwright and axe against that preview.
- `npm run lhci` runs Lighthouse CI against `dist/`.

Install dependencies with `npm ci`, then build before the tests.

## Preview a pull request

Download the `site-preview` artifact and serve `dist/` locally. GitHub Pages is not turned on in this repo until launch.
