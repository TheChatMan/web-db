import { counties, rules } from "./data.mjs";
import { trailLabel } from "./format.mjs";
import { countiesInField, isDisplayable, shortName, slugify } from "./rules.mjs";

export function trailSlug(name) {
  return trailLabel(name)
    .toLowerCase()
    .replace(/['’.']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function trailRecords() {
  const rows = rules
    .filter((rule) => isDisplayable(rule) && String(rule.rule_id).startsWith("DNR-T-"))
    .map((rule) => ({
      rule,
      slug: trailSlug(rule.jurisdiction_name),
      name: trailLabel(rule.jurisdiction_name),
    }));
  const seen = new Map();
  for (const row of rows) {
    if (seen.has(row.slug)) row.slug = `${row.slug}-${row.rule.rule_id.toLowerCase()}`;
    seen.set(row.slug, row);
  }
  return rows;
}

export function trailBySlug(slug) {
  return trailRecords().find((row) => row.slug === slug);
}

// Miles and trail type from the DNR Bicycle Trails tables opened 2026-12-08.
// Off-road and mountain-bike tables have no per-trail surface column.
const SEGMENT_LABEL = {
  "DNR-T-028": "Peninsula State Park Sunset Bike Trail: 9 miles, limestone, DNR-T-028",
  "DNR-T-039": "Brule River State Forest: 34-mile off-road bicycle trail, DNR-T-039",
  "DNR-T-053": "Northern Highland-American Legion State Forest: 58-mile off-road bicycle trail, DNR-T-053",
  "DNR-T-055": "Peninsula State Park: 12-mile off-road bicycle trail, DNR-T-055",
  "DNR-T-065": "Brule River State Forest: 8.5-mile mountain bike trail, DNR-T-065",
  "DNR-T-071": "Northern Highland-American Legion State Forest: 6-mile mountain bike trail, mixed with non-constructed bike trails, DNR-T-071",
  "DNR-T-072": "Peninsula State Park: 20-mile mountain bike trail, DNR-T-072",
};

export const PARK_HUBS = [
  {
    slug: "peninsula-state-park",
    title: "Peninsula State Park",
    ids: ["DNR-T-055", "DNR-T-072", "DNR-T-028"],
  },
  {
    slug: "brule-river-state-forest",
    title: "Brule River State Forest",
    ids: ["DNR-T-039", "DNR-T-065"],
  },
  {
    slug: "northern-highland-american-legion-state-forest",
    title: "Northern Highland-American Legion State Forest",
    ids: ["DNR-T-053", "DNR-T-071"],
  },
];

export function segmentLabel(rule) {
  return SEGMENT_LABEL[rule.rule_id] || trailLabel(rule.jurisdiction_name);
}

export function hubForRule(ruleId) {
  return PARK_HUBS.find((hub) => hub.ids.includes(ruleId)) || null;
}

export function hubRecords(hub) {
  const byId = new Map(trailRecords().map((record) => [record.rule.rule_id, record]));
  return hub.ids.map((id) => byId.get(id)).filter(Boolean);
}

export function trailCounties(rule) {
  return countiesInField(rule.county)
    .map((name) => counties.find((county) => shortName(county.county_name) === name))
    .filter(Boolean)
    .map((county) => ({
      county,
      slug: slugify(county.county_name),
    }));
}
