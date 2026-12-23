import { counties, rules } from "./data.mjs";
import { absUrl, countyHref, parkHref, trailHref } from "./paths.mjs";
import { countyModel, snapshotDate, trailModel } from "./place.mjs";
import { isDisplayable, isPendingStatus, slugify } from "./rules.mjs";
import { PARK_HUBS, hubRecords, segmentLabel, trailRecords } from "./trails.mjs";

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

export function wiRulesExport() {
  const countyRows = [...counties]
    .sort((a, b) => a.county_name.localeCompare(b.county_name))
    .map((county) => {
      const view = countyModel(county);
      const pending = isPendingStatus(county.research_status);
      return {
        name: county.county_name,
        slug: view.slug,
        url: absUrl(countyHref(view.slug)),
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
  const trails = trailRecords().map((record) => {
    const view = trailModel(record);
    return {
      rule_id: record.rule.rule_id,
      name: segmentLabel(record.rule),
      slug: record.slug,
      url: absUrl(trailHref(record.slug)),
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
  const parks = PARK_HUBS.map((hub) => ({
    name: hub.title,
    slug: hub.slug,
    url: absUrl(parkHref(hub.slug)),
    segments: hubRecords(hub).map((record) => ({
      rule_id: record.rule.rule_id,
      name: segmentLabel(record.rule),
      url: absUrl(trailHref(record.slug)),
    })),
  }));
  return {
    name: "Wisconsin e-bike rules",
    description: "Machine-readable Wisconsin e-bike rules for counties, state trails, and state parks, with citations, sources, and verified dates.",
    url: absUrl("/data/wi-rules.json"),
    dateModified: snapshotDate(),
    license: absUrl("/about/"),
    counties: countyRows,
    trails,
    parks,
    rules: rules.filter(isDisplayable).map(ruleRow),
  };
}
