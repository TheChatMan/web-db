import { stateData } from "./data.mjs";
import { absUrl, countyHref, parkHref, trailHref } from "./paths.mjs";
import { countyModel, snapshotDate, trailModel } from "./place.mjs";
import { defaultState, unitPlural } from "./states.mjs";
import { isDisplayable, isPendingStatus } from "./rules.mjs";
import { hubRecords, parkHubs, segmentLabel, trailRecords } from "./trails.mjs";

function ruleRow(rule) {
  return {
    rule_id: rule.rule_id,
    jurisdiction_level: rule.jurisdiction_level,
    jurisdiction_name: rule.jurisdiction_name,
    county: rule.county || "",
    location_type: rule.location_type || "",
    applies_to: rule.applies_to || "",
    allowed: rule.allowed || "",
    conditions: rule.conditions || "",
    citation: rule.citation || "",
    source_url: rule.source_url || "",
    last_verified_date: rule.last_verified_date || "",
    rule_summary: rule.rule_summary || "",
  };
}

export function stateRulesExport(code = defaultState().code) {
  const { state, counties, rules } = stateData(code);
  const countyRows = [...counties]
    .sort((a, b) => a.county_name.localeCompare(b.county_name))
    .map((county) => {
      const view = countyModel(county, state.code);
      const pending = isPendingStatus(county.research_status);
      return {
        name: county.county_name,
        slug: view.slug,
        url: absUrl(countyHref(view.slug, undefined, state.code)),
        status: pending ? "pending" : "verified",
        verified: pending ? "" : view.verified || "",
        overall: pending ? "Pending verification" : view.overall.label,
        classes: pending
          ? []
          : view.classes.map((item) => ({
              classId: item.classId,
              headline: item.headline,
              line: item.line,
            })),
      };
    });
  const trails = trailRecords(state.code).map((record) => {
    const view = trailModel(record);
    return {
      rule_id: record.rule.rule_id,
      name: segmentLabel(record.rule, state.code),
      slug: record.slug,
      url: absUrl(trailHref(record.slug, undefined, state.code)),
      verified: view.verified || record.rule.last_verified_date || "",
      overall: view.overall.label,
      classes: view.classes.map((item) => ({
        classId: item.classId,
        headline: item.headline,
        line: item.line,
      })),
      rule: ruleRow(record.rule),
    };
  });
  const parks = parkHubs(state.code).map((hub) => ({
    name: hub.title,
    slug: hub.slug,
    url: absUrl(parkHref(hub.slug, state.code)),
    segments: hubRecords(hub, state.code).map((record) => ({
      rule_id: record.rule.rule_id,
      name: segmentLabel(record.rule, state.code),
      url: absUrl(trailHref(record.slug, undefined, state.code)),
    })),
  }));
  return {
    name: `${state.name} e-bike rules`,
    description: `Machine-readable ${state.name} e-bike rules for ${unitPlural(state.jurisdiction_unit, true)}, state trails, and state parks, with citations, sources, and verified dates.`,
    url: absUrl(`/data/${state.code}-rules.json`),
    dateModified: snapshotDate(state.code),
    license: absUrl("/about/"),
    counties: countyRows,
    trails,
    parks,
    rules: rules.filter(isDisplayable).map(ruleRow),
  };
}

export function wiRulesExport() {
  return stateRulesExport("wi");
}
