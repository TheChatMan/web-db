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

function trailName(rule, state) {
  const labeled = trailLabel(rule.jurisdiction_name, state);
  const agency = String(state?.agency_name_prefix || state?.state_agency_name || "").trim();
  if (labeled && labeled !== agency && labeled !== state?.state_agency_name) return labeled;
  const loc = String(rule.location_type || "");
  const match = loc.match(/\(([^)]+)\)/);
  return match ? match[1] : loc || labeled;
}

export function trailRecords(code) {
  const { state, rules, trailRules } = pack(code);
  const prefix = state.trail_rule_prefix || "DNR-T-";
  const linked = new Set((trailRules || []).map((row) => row.site_page).filter(Boolean));
  const rows = rules
    .filter((rule) => isDisplayable(rule) && (String(rule.rule_id).startsWith(prefix) || linked.has(rule.rule_id)))
    .map((rule) => {
      const name = trailName(rule, state);
      return {
        rule,
        slug: trailSlug(name, state),
        name,
      };
    });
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
  return labels[rule.rule_id] || trailName(rule, state);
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
