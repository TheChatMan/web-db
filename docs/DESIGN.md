# US eBike Database design

Trailhead is the look for the public site. Wisconsin uses two colors. Everything else is shared or derived.

- Primary `#203731` and accent `#FFB612` for Wisconsin, set with `data-state="wi"`.
- Shared neutrals: cream `#FBF7EA`, ink `#14201C`, muted `#4F5C55`.
- Status colors do not change per state: yes `#1B7F45`, yes with limits `#B45309`, no `#B3261E`, pending `#5F6B72`. Each status uses an icon, a map texture, and a word.
- Accent is a fill. Text on accent is ink. Accent text is only used on the deep primary or on the dark background.
- `design/contrast.py` reads `design/states.json` and fails when a pair is under 4.5:1 for text or 3:1 for icons.
- Headings use the self-hosted Barlow Condensed 800 file. Body and citations use the system font stack. No third-party font host.
- Team colors are the default. Light and dark are saved choices. The system color scheme does not override a first visit.
- Motion stays under 600ms and turns off for `prefers-reduced-motion`.
- Touch targets are at least 44px.
- County URLs are `/wi/{county}/`, with class links at `/c1/`, `/c2/`, and `/c3/`. Old `/county/{slug}/` pages redirect there.
- Pending counties stay out of the sitemap and send noindex to the major crawlers.
- Contributor credits are handles in `data/contributors.json`. The list can be empty. A report is not published by itself.
- The bolt is the site mark. Do not add team names, sports marks, or political copy.

To add a state later: add its two colors to `design/states.json` and `src/styles/tokens.css`, run `python3 design/contrast.py`, then add that state's data and routes.
