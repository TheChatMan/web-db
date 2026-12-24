import { contributors, stateData } from "./data.mjs";
import { classBanner, latestDate, overallStatus } from "./banner.mjs";
import { defaultState } from "./states.mjs";
import { isDisplayable, pageModel, shortName, slugify } from "./rules.mjs";

const handlePattern = /^@?[A-Za-z0-9_]{1,32}$/;

function pack(code) {
  return stateData(code || defaultState().code);
}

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

export function countyBySlug(slug, code) {
  const { state, counties } = pack(code);
  return counties.find((county) => slugify(county.county_name, state.jurisdiction_unit) === slug);
}

export function neighbors(slug, code) {
  const { state, counties } = pack(code);
  const rows = [...counties].sort((a, b) => a.county_name.localeCompare(b.county_name));
  const index = rows.findIndex((county) => slugify(county.county_name, state.jurisdiction_unit) === slug);
  return {
    prev: index > 0 ? rows[index - 1] : null,
    next: index >= 0 && index < rows.length - 1 ? rows[index + 1] : null,
  };
}

function bannerRules(model, state) {
  return (model.local || []).filter((rule) => {
    if (rule.jurisdiction_level === "Municipality") return false;
    // Agency rows (parks, federal lands) stay off the county banner for states added after Illinois.
    if ((state?.code === "mi" || state?.code === "mn" || state?.code === "in" || state?.code === "ia" || state?.code === "oh" || state?.code === "mo" || state?.code === "ne" || state?.code === "nd" || state?.code === "sd" || state?.code === "ks" || state?.code === "co" || state?.code === "ut" || state?.code === "az" || state?.code === "mt" || state?.code === "id" || state?.code === "wy" || state?.code === "nv" || state?.code === "nm" || state?.code === "wa" || state?.code === "or" || state?.code === "ca" || state?.code === "ak" || state?.code === "hi") && rule.jurisdiction_level === "Agency") return false;
    return true;
  });
}

export function countyModel(county, code) {
  const { state, rules } = pack(code);
  const model = pageModel(county, rules, state);
  const slug = slugify(county.county_name, state.jurisdiction_unit);
  const classes = ["1", "2", "3"].map((id) => classBanner(id, bannerRules(model, state), model.pending, model.groups.DNR, { unit: state.jurisdiction_unit }));
  const shown = Object.values(model.groups).flat();
  return {
    county,
    model,
    slug,
    classes,
    overall: overallStatus(classes, model.pending),
    verified: latestDate(shown),
    credits: creditsForCounty(slug),
    state,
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

const fillCache = new Map();

export function mapFills(code) {
  const key = code || defaultState().code;
  if (fillCache.has(key)) return fillCache.get(key);
  const { state, counties, rules, simpleMap } = pack(key);
  const byFips = new Map(counties.map((county) => [county.fips_code, county]));
  const fills = simpleMap.counties.map(([fips, short, d]) => {
    const county = byFips.get(fips);
    const pending = !county || county.research_status === "In progress";
    const model = county ? pageModel(county, rules, state) : { local: [], pending: true, groups: {} };
    const classes = ["1", "2", "3"].map((id) => classBanner(id, bannerRules(model, state), pending, model.groups.DNR, { unit: state.jurisdiction_unit }));
    return {
      fips,
      short: county ? shortName(county.county_name, state.jurisdiction_unit) : short,
      name: county ? county.county_name : `${short} ${state.jurisdiction_unit}`,
      slug: county ? slugify(county.county_name, state.jurisdiction_unit) : "",
      d,
      pending,
      classes,
      overall: overallStatus(classes, pending).key,
      verified: county
        ? latestDate(Object.values(model.groups).flat())
        : "",
    };
  });
  fillCache.set(key, fills);
  return fills;
}

export function snapshotDate(code) {
  return latestDate(pack(code).rules.filter(isDisplayable));
}

export function verifiedTotals(code) {
  const { counties } = pack(code);
  const verified = counties.filter((county) => county.research_status === "Verified").length;
  return { verified, pending: counties.length - verified, total: counties.length };
}
