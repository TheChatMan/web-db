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

export function trailCounties(rule) {
  return countiesInField(rule.county)
    .map((name) => counties.find((county) => shortName(county.county_name) === name))
    .filter(Boolean)
    .map((county) => ({
      county,
      slug: slugify(county.county_name),
    }));
}
