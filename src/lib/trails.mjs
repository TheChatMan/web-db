import { stateData } from "./data.mjs";
import { trailLabel } from "./format.mjs";
import { defaultState } from "./states.mjs";
import { countiesInField, isDisplayable, shortName, slugify } from "./rules.mjs";

function pack(code) {
  return stateData(code || defaultState().code);
}

export function trailSlug(name, state) {
  return trailLabel(name, state)
    .toLowerCase()
    .replace(/['’.']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function trailRecords(code) {
  const { state, rules } = pack(code);
  const prefix = state.trail_rule_prefix || "DNR-T-";
  const rows = rules
    .filter((rule) => isDisplayable(rule) && String(rule.rule_id).startsWith(prefix))
    .map((rule) => ({
      rule,
      slug: trailSlug(rule.jurisdiction_name, state),
      name: trailLabel(rule.jurisdiction_name, state),
    }));
  const seen = new Map();
  for (const row of rows) {
    if (seen.has(row.slug)) row.slug = `${row.slug}-${row.rule.rule_id.toLowerCase()}`;
    seen.set(row.slug, row);
  }
  return rows;
}

export function trailBySlug(slug, code) {
  return trailRecords(code).find((row) => row.slug === slug);
}

export function parkHubs(code) {
  return pack(code).state.parks || [];
}

export const PARK_HUBS = parkHubs();

export function segmentLabel(rule, code) {
  const { state } = pack(code);
  const labels = state.segment_labels || {};
  return labels[rule.rule_id] || trailLabel(rule.jurisdiction_name, state);
}

export function hubForRule(ruleId, code) {
  return parkHubs(code).find((hub) => hub.ids.includes(ruleId)) || null;
}

export function hubRecords(hub, code) {
  const byId = new Map(trailRecords(code).map((record) => [record.rule.rule_id, record]));
  return hub.ids.map((id) => byId.get(id)).filter(Boolean);
}

export function trailCounties(rule, code) {
  const { state, counties } = pack(code);
  return countiesInField(rule.county)
    .map((name) => counties.find((county) => shortName(county.county_name, state.jurisdiction_unit) === name))
    .filter(Boolean)
    .map((county) => ({
      county,
      slug: slugify(county.county_name, state.jurisdiction_unit),
    }));
}
