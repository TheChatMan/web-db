import { counties } from "../lib/data.mjs";
import { slugify } from "../lib/rules.mjs";

export function GET({ site }) {
  const paths = [
    "/",
    "/state/",
    "/how-we-verify/",
    "/sources/",
    "/changelog/",
    "/report-error/",
    "/report-error/thanks/",
    "/support/",
    "/about/",
    ...counties.map((county) => `/county/${slugify(county.county_name)}/`),
  ];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths
  .map((path) => `  <url><loc>${new URL(path, site).href}</loc></url>`)
  .join("\n")}
</urlset>
`;
  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
