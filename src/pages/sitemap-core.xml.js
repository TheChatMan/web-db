import { coreSitemapEntries, urlsetXml } from "../lib/sitemap.mjs";

export function GET({ site }) {
  return new Response(urlsetXml(site, coreSitemapEntries()), {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
