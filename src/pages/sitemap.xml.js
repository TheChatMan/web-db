import { sitemapIndexXml } from "../lib/sitemap.mjs";

export function GET({ site }) {
  return new Response(sitemapIndexXml(site), {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
