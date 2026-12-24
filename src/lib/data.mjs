import { readFileSync } from "node:fs";
import { join } from "node:path";
import contributors from "../../data/contributors.json" with { type: "json" };
import { defaultState, liveStates, stateByCode, stateDir } from "./states.mjs";
import { isDisplayable, ruleTouchesCounty, shortName, slugify } from "./rules.mjs";

export { contributors };

const cache = new Map();

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function stateData(code = defaultState().code) {
  const key = String(code || defaultState().code).trim().toLowerCase();
  if (cache.has(key)) return cache.get(key);
  const state = stateByCode(key);
  if (!state) throw new Error(`unknown state ${key}`);
  const dir = stateDir(key);
  const pack = {
    state,
    counties: readJson(join(dir, "counties.json")),
    rules: readJson(join(dir, "rules.json")),
    sources: readJson(join(dir, "sources.json")),
    changelog: readJson(join(dir, "changelog.json")),
    trailRules: readJson(join(dir, "trail-rules.json")),
    mapData: readJson(join(dir, state.map.paths)),
    simpleMap: readJson(join(dir, state.map.simple)),
    snapshot: readJson(join(dir, "snapshot.json")),
  };
  cache.set(key, pack);
  return pack;
}

const current = stateData();
export const counties = current.counties;
export const rules = current.rules;
export const sources = current.sources;
export const changelog = current.changelog;
export const mapData = current.mapData;
export const simpleMap = current.simpleMap;
export const trailRules = current.trailRules;

export function bySlug(slug, code) {
  const pack = stateData(code);
  return pack.counties.find((county) => slugify(county.county_name, pack.state.jurisdiction_unit) === slug);
}

export function verifiedCount(code) {
  return stateData(code).counties.filter((county) => county.research_status === "Verified").length;
}

export function searchBlob(county, code) {
  const pack = stateData(code);
  const short = shortName(county.county_name, pack.state.jurisdiction_unit);
  const bits = [county.county_name, short, county.county_seat];
  for (const rule of pack.rules) {
    if (!isDisplayable(rule)) continue;
    if (!ruleTouchesCounty(rule, short)) continue;
    bits.push(rule.jurisdiction_name, rule.location_type);
  }
  return bits.filter(Boolean).join(" ").toLowerCase();
}

export function sortedChangelog(code) {
  const rows = code
    ? stateData(code).changelog
    : liveStates().flatMap((state) => stateData(state.code).changelog);
  return [...rows].sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

export function allLiveSources() {
  return liveStates().flatMap((state) => stateData(state.code).sources);
}
