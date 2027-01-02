import { stateData } from "./data.mjs";
import { latestDate } from "./banner.mjs";
import { snapshotDate, countyModel } from "./place.mjs";
import { isPendingStatus, slugify } from "./rules.mjs";
import { hubRecords, parkHubs, trailRecords } from "./trails.mjs";
import { parkHref, stateHref, stateLawHref } from "./paths.mjs";
import { liveStates } from "./states.mjs";

export function coreSitemapEntries() {
  const updated = snapshotDate();
  return [
    ["/", updated],
    ["/progress/", updated],
    ["/how-we-verify/", updated],
    ["/guides/ebike-classes/", updated],
    ["/changelog/", updated],
    ["/contributors/", updated],
    ["/sources/", updated],
    ["/report-error/", updated],
    ["/contact/", updated],
    ["/support/", updated],
    ["/about/", updated],
  ];
}

export function stateSitemapEntries(code) {
  const { state, counties } = stateData(code);
  const updated = snapshotDate(code);
  const staticPaths = [
    [stateHref(state.code), updated],
    [stateLawHref(state.code), updated],
  ];
  const countyPaths = counties
    .filter((county) => !isPendingStatus(county.research_status))
    .map((county) => {
      const view = countyModel(county, state.code);
      return [`/${state.code}/${slugify(county.county_name, state.jurisdiction_unit)}/`, view.verified];
    });
  const trailPaths = trailRecords(state.code).map((record) => [
    `/${state.code}/trail/${record.slug}/`,
    record.rule.last_verified_date,
  ]);
  const parkPaths = parkHubs(state.code).map((hub) => [
    parkHref(hub.slug, state.code),
    latestDate(hubRecords(hub, state.code).map((record) => record.rule)),
  ]);
  return [...staticPaths, ...countyPaths, ...trailPaths, ...parkPaths];
}

export function urlsetXml(site, entries) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(([path, lastmod]) => {
    const loc = new URL(path, site).href;
    const mod = lastmod ? `<lastmod>${lastmod}</lastmod>` : "";
    return `  <url><loc>${loc}</loc>${mod}</url>`;
  })
  .join("\n")}
</urlset>
`;
}

export function sitemapIndexXml(site) {
  const updated = snapshotDate();
  const maps = [
    ["/sitemap-core.xml", updated],
    ...liveStates().map((state) => [`/sitemap-${state.code}.xml`, snapshotDate(state.code)]),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${maps
  .map(([path, lastmod]) => {
    const loc = new URL(path, site).href;
    const mod = lastmod ? `<lastmod>${lastmod}</lastmod>` : "";
    return `  <sitemap><loc>${loc}</loc>${mod}</sitemap>`;
  })
  .join("\n")}
</sitemapindex>
`;
}
