import { counties, contributors, rules, simpleMap } from "./data.mjs";
import { classBanner, latestDate, overallStatus } from "./banner.mjs";
import { isDisplayable, pageModel, shortName, slugify } from "./rules.mjs";

const handlePattern = /^@?[A-Za-z0-9_]{1,32}$/;

export function handleLabel(handle) {
  return `@${String(handle || "").replace(/^@/, "")}`;
}

export function safeCredits() {
  return contributors.filter((item) => handlePattern.test(String(item.handle || "")));
}

export function creditsForCounty(slug) {
  return safeCredits().filter((item) => item.county === slug);
}

export function creditForRule(ruleId) {
  return safeCredits().find((item) => item.change_id === ruleId) || null;
}

export function countyBySlug(slug) {
  return counties.find((county) => slugify(county.county_name) === slug);
}

export function neighbors(slug) {
  const rows = [...counties].sort((a, b) => a.county_name.localeCompare(b.county_name));
  const index = rows.findIndex((county) => slugify(county.county_name) === slug);
  return {
    prev: index > 0 ? rows[index - 1] : null,
    next: index >= 0 && index < rows.length - 1 ? rows[index + 1] : null,
  };
}

function bannerRules(model) {
  return (model.local || []).filter((rule) => rule.jurisdiction_level !== "Municipality");
}

export function countyModel(county) {
  const model = pageModel(county, rules);
  const slug = slugify(county.county_name);
  const classes = ["1", "2", "3"].map((id) => classBanner(id, bannerRules(model), model.pending, model.groups.DNR));
  const shown = Object.values(model.groups).flat();
  return {
    county,
    model,
    slug,
    classes,
    overall: overallStatus(classes, model.pending),
    verified: latestDate(shown),
    credits: creditsForCounty(slug),
  };
}

function motorOffTrail(rule) {
  const summary = String(rule.rule_summary || "");
  const conditions = String(rule.conditions || "");
  return /motor not engaged are allowed/i.test(summary) && /motor must be off/i.test(conditions);
}

export function trailModel(record) {
  const local = [record.rule];
  const classes = ["1", "2", "3"].map((id) => {
    const banner = classBanner(id, local, false, [], { trailPage: true });
    if (banner.headline === "No" && motorOffTrail(record.rule)) {
      banner.headline = "No with the motor on. Motor off is allowed";
    }
    return banner;
  });
  return {
    ...record,
    classes,
    overall: overallStatus(classes, false),
    verified: latestDate(local),
  };
}

let fills;

export function mapFills() {
  if (fills) return fills;
  const byFips = new Map(counties.map((county) => [county.fips_code, county]));
  fills = simpleMap.counties.map(([fips, short, d]) => {
    const county = byFips.get(fips);
    const pending = !county || county.research_status === "In progress";
    const model = county ? pageModel(county, rules) : { local: [], pending: true, groups: {} };
    const classes = ["1", "2", "3"].map((id) => classBanner(id, bannerRules(model), pending, model.groups.DNR));
    return {
      fips,
      short: county ? shortName(county.county_name) : short,
      name: county ? county.county_name : `${short} County`,
      slug: county ? slugify(county.county_name) : "",
      d,
      pending,
      classes,
      overall: overallStatus(classes, pending).key,
      verified: county
        ? latestDate(Object.values(model.groups).flat())
        : "",
    };
  });
  return fills;
}

export function snapshotDate() {
  return latestDate(rules.filter(isDisplayable));
}

export function verifiedTotals() {
  const verified = counties.filter((county) => county.research_status === "Verified").length;
  return { verified, pending: counties.length - verified, total: counties.length };
}
