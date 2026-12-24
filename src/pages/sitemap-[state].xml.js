import { stateSitemapEntries, urlsetXml } from "../lib/sitemap.mjs";
import { liveStates } from "../lib/states.mjs";

export function getStaticPaths() {
  return liveStates().map((state) => ({
    params: { state: state.code },
    props: { state },
  }));
}

export function GET({ site, props }) {
  return new Response(urlsetXml(site, stateSitemapEntries(props.state.code)), {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
