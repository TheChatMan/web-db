import { readFileSync } from "node:fs";
import { join } from "node:path";
import { stateData } from "./data.mjs";
import { countyHref, parkHref, trailHref } from "./paths.mjs";
import { countiesInField, isDisplayable, shortName, slugify } from "./rules.mjs";
import { extraSearchRows, searchTermsForPage } from "./trail-rules.mjs";
import { parkHubs, segmentLabel, trailRecords } from "./trails.mjs";
import { DATA_ROOT, liveStates } from "./states.mjs";

const cityPack = JSON.parse(readFileSync(join(DATA_ROOT, "us-cities.json"), "utf8"));

function norm(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function muniName(raw) {
  let name = String(raw || "");
  name = name.replace(/\([^)]*\)/g, " ");
  name = name.split("&")[0];
  name = name.replace(/^(the\s+)?(city|town|village|borough|township)\s+of\s+/i, "");
  name = name.replace(/^incorporated village of\s+/i, "");
  name = name.replace(/\s+municipal corporation$/i, "");
  name = name.replace(/\s+parks(?: and recreation)?$/i, "");
  return name.replace(/\s+/g, " ").trim();
}

function namesMatch(city, muni) {
  const a = norm(city);
  const b = norm(muni);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a === `${b} city` || b === `${a} city`) return true;
  return false;
}

function countyLookup(code) {
  const { state, counties } = stateData(code);
  return counties.map((county) => {
    const slug = slugify(county.county_name, state.jurisdiction_unit);
    return {
      county,
      slug,
      short: shortName(county.county_name, state.jurisdiction_unit),
      href: countyHref(slug, undefined, state.code),
    };
  });
}

function municipalRules(code) {
  return stateData(code).rules.filter((rule) => rule.jurisdiction_level === "Municipality");
}

function matchRule(cityName, countyShorts, rules) {
  const hits = rules.filter((rule) => {
    const counties = countiesInField(rule.county);
    if (counties.length && !counties.some((name) => countyShorts.includes(name) || name === "Statewide")) {
      return false;
    }
    return namesMatch(cityName, muniName(rule.jurisdiction_name));
  });
  hits.sort((a, b) => String(a.rule_id).localeCompare(String(b.rule_id)));
  return hits[0] || null;
}

function cityRowsForState(code, counties) {
  const rules = municipalRules(code);
  const bySlug = new Map(counties.map((row) => [row.slug, row]));
  const used = new Set();
  const rows = [];
  for (const [name, state, slug, incorporated] of cityPack.rows || []) {
    if (state !== code) continue;
    const county = bySlug.get(slug);
    if (!county) continue;
    const rule = matchRule(name, [county.short], rules);
    if (rule) used.add(rule.rule_id);
    rows.push({
      name,
      slug,
      incorporated: incorporated ? 1 : 0,
      ruleId: rule && isDisplayable(rule) ? rule.rule_id : "",
      local: Boolean(rule),
    });
  }
  for (const rule of rules) {
    if (used.has(rule.rule_id)) continue;
    const name = muniName(rule.jurisdiction_name) || String(rule.jurisdiction_name || "").trim();
    if (!name) continue;
    const shorts = countiesInField(rule.county);
    const targets = counties.filter((county) => !shorts.length || shorts.includes(county.short) || shorts.includes("Statewide"));
    const county = targets[0] || counties[0];
    if (!county) continue;
    rows.push({
      name,
      slug: county.slug,
      incorporated: 1,
      ruleId: isDisplayable(rule) ? rule.rule_id : "",
      local: true,
    });
  }
  rows.sort((a, b) => a.name.localeCompare(b.name) || a.slug.localeCompare(b.slug));
  return rows;
}

function trailRows(code) {
  const { state } = stateData(code);
  const trailRows = trailRecords(state.code).map((trail) => {
    const label = segmentLabel(trail.rule, state.code);
    const extra = searchTermsForPage(trail.rule.rule_id, state.code);
    return [label, trailHref(trail.slug, undefined, state.code), `${label} ${trail.name} ${extra}`.toLowerCase()];
  });
  const extras = extraSearchRows(trailRows.map((row) => row[0]), state.code).map((row) => [row[0], row[1], row[3] || row[0].toLowerCase()]);
  return [...trailRows, ...extras];
}

function packForStates(states) {
  const stateRows = states.map((state) => [state.code, state.name, state.jurisdiction_unit]);
  const counties = [];
  const cities = [];
  const parks = [];
  const trails = [];
  states.forEach((state, stateIndex) => {
    const countyRows = countyLookup(state.code);
    const countyOffset = counties.length;
    countyRows.forEach((row) => {
      counties.push([
        stateIndex,
        row.slug,
        row.county.county_name,
        row.short,
        row.county.county_seat || "",
        row.county.research_status === "Verified" ? 1 : 0,
      ]);
    });
    const slugToIndex = new Map(countyRows.map((row, index) => [row.slug, countyOffset + index]));
    for (const city of cityRowsForState(state.code, countyRows)) {
      const countyIndex = slugToIndex.get(city.slug);
      if (countyIndex == null) continue;
      cities.push([countyIndex, city.name, city.incorporated, city.ruleId, city.local ? 1 : 0]);
    }
    for (const hub of parkHubs(state.code)) {
      parks.push([stateIndex, hub.title, hub.slug]);
    }
    for (const trail of trailRows(state.code)) {
      trails.push([stateIndex, trail[0], trail[1], trail[2]]);
    }
  });
  return { v: 1, s: stateRows, c: counties, y: cities, p: parks, t: trails };
}

export function searchPayload(code) {
  const state = liveStates().find((row) => row.code === code);
  if (!state) throw new Error(`unknown state ${code}`);
  return packForStates([state]);
}

export function nationalSearchPayload() {
  return packForStates(liveStates());
}

export function searchRows(code) {
  const { state, counties } = stateData(code);
  const countyRows = counties.map((county) => [
    county.county_name,
    countyHref(slugify(county.county_name, state.jurisdiction_unit), undefined, state.code),
    "c",
    `${shortName(county.county_name, state.jurisdiction_unit)} ${county.county_seat}`.toLowerCase(),
  ]);
  const trailItems = trailRecords(state.code).map((trail) => {
    const label = segmentLabel(trail.rule, state.code);
    const extra = searchTermsForPage(trail.rule.rule_id, state.code);
    return [label, trailHref(trail.slug, undefined, state.code), "t", `${label} ${trail.name} ${extra}`.toLowerCase()];
  });
  const parkRows = parkHubs(state.code).map((hub) => [hub.title, parkHref(hub.slug, state.code), "p", hub.title.toLowerCase()]);
  return [
    ...countyRows,
    ...trailItems,
    ...parkRows,
    ...extraSearchRows([...countyRows, ...trailItems, ...parkRows].map((row) => row[0]), state.code),
  ];
}
