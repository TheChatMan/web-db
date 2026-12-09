import { counties } from "../lib/data.mjs";
import { isPendingStatus, slugify } from "../lib/rules.mjs";
import { PARK_HUBS, trailRecords } from "../lib/trails.mjs";
import { parkHref } from "../lib/paths.mjs";
import { countyModel } from "../lib/place.mjs";

export function GET({ site }) {
  const staticPaths = [
    ["/", ""],
    ["/wi/", ""],
    ["/wi/state-law/", ""],
    ["/progress/", ""],
    ["/how-we-verify/", ""],
    ["/changelog/", ""],
    ["/contributors/", ""],
    ["/sources/", ""],
    ["/report-error/", ""],
    ["/contact/", ""],
    ["/support/", ""],
    ["/about/", ""],
  ];
  const countyPaths = counties
    .filter((county) => !isPendingStatus(county.research_status))
    .map((county) => {
      const view = countyModel(county);
      return [`/wi/${slugify(county.county_name)}/`, view.verified];
    });
  const trailPaths = trailRecords().map((record) => [`/wi/trail/${record.slug}/`, record.rule.last_verified_date]);
  const parkPaths = PARK_HUBS.map((hub) => [parkHref(hub.slug), ""]);
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...staticPaths, ...countyPaths, ...trailPaths, ...parkPaths]
  .map(([path, lastmod]) => {
    const loc = new URL(path, site).href;
    const mod = lastmod ? `<lastmod>${lastmod}</lastmod>` : "";
    return `  <url><loc>${loc}</loc>${mod}</url>`;
  })
  .join("\n")}
</urlset>
`;
  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
