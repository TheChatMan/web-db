import counties from "../../data/counties.json" with { type: "json" };
import rules from "../../data/rules.json" with { type: "json" };
import sources from "../../data/sources.json" with { type: "json" };
import changelog from "../../data/changelog.json" with { type: "json" };
import contributors from "../../data/contributors.json" with { type: "json" };
import mapData from "../../data/county-paths.json" with { type: "json" };
import simpleMap from "../../data/wi-counties-s.json" with { type: "json" };
import { isDisplayable, ruleTouchesCounty, shortName, slugify } from "./rules.mjs";

export { counties, rules, sources, changelog, contributors, mapData, simpleMap };

export function bySlug(slug) {
  return counties.find((county) => slugify(county.county_name) === slug);
}

export function verifiedCount() {
  return counties.filter((county) => county.research_status === "Verified").length;
}

export function searchBlob(county) {
  const short = shortName(county.county_name);
  const bits = [county.county_name, short, county.county_seat];
  for (const rule of rules) {
    if (!isDisplayable(rule)) continue;
    if (!ruleTouchesCounty(rule, short)) continue;
    bits.push(rule.jurisdiction_name, rule.location_type);
  }
  return bits.filter(Boolean).join(" ").toLowerCase();
}

export function sortedChangelog() {
  return [...changelog].sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
