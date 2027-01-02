#!/usr/bin/env node
/**
 * Build data/us-cities.json from the official US Census 2020
 * national place-by-county file, matched to live states and counties.
 *
 * Usage:
 *   node scripts/build-city-index.mjs [census-file]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const censusPath = process.argv[2]
  || "/cursor/stores/bot/census-places/national_place_by_county2020.txt";
const registry = JSON.parse(readFileSync(join(root, "data", "states.json"), "utf8"));
const live = (registry.states || []).filter((state) => state.status === "live");

const SUFFIXES = [
  " city and borough",
  " municipality",
  " borough",
  " village",
  " town",
  " city",
  " CDP",
];

function slugify(countyName, unit = "County") {
  return shortName(countyName, unit)
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function shortName(countyName, unit = "County") {
  const name = String(countyName || "");
  if (unit === "Borough") {
    for (const suffix of [" City and Borough", " Census Area", " Municipality", " Borough"]) {
      if (name.toLowerCase().endsWith(suffix.toLowerCase())) return name.slice(0, -suffix.length);
    }
    return name;
  }
  return name.replace(new RegExp(` ${unit}$`, "i"), "");
}

function displayName(placeName) {
  let name = String(placeName || "").trim();
  name = name.replace(/\s+\(balance\)$/i, "");
  for (const suffix of SUFFIXES) {
    if (name.endsWith(suffix) && name.length > suffix.length) {
      name = name.slice(0, -suffix.length).trim();
      break;
    }
  }
  return name;
}

function normCounty(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const countiesByFips = new Map();
const countiesByName = new Map();
for (const state of live) {
  const rows = JSON.parse(readFileSync(join(root, "data", "states", state.code, "counties.json"), "utf8"));
  for (const county of rows) {
    const slug = slugify(county.county_name, state.jurisdiction_unit);
    const record = {
      state: state.code,
      slug,
      name: county.county_name,
      fips: String(county.fips_code || ""),
    };
    if (record.fips) countiesByFips.set(record.fips, record);
    countiesByName.set(`${state.code}|${normCounty(county.county_name)}`, record);
    countiesByName.set(`${state.code}|${normCounty(shortName(county.county_name, state.jurisdiction_unit))}`, record);
  }
}

const text = readFileSync(censusPath, "utf8");
const lines = text.split(/\r?\n/).filter(Boolean);
const header = lines[0].split("|");
const idx = Object.fromEntries(header.map((key, i) => [key, i]));
for (const key of ["STATE", "STATEFP", "COUNTYFP", "COUNTYNAME", "PLACENAME", "TYPE"]) {
  if (idx[key] == null) throw new Error(`Census file is missing column ${key}`);
}

const liveCodes = new Set(live.map((state) => state.code.toUpperCase()));
const chosen = new Map();
let skipped = 0;
let unmatched = 0;

for (const line of lines.slice(1)) {
  const cols = line.split("|");
  const st = String(cols[idx.STATE] || "").toUpperCase();
  if (!liveCodes.has(st)) {
    skipped += 1;
    continue;
  }
  const fips = `${cols[idx.STATEFP]}${cols[idx.COUNTYFP]}`;
  const countyName = cols[idx.COUNTYNAME];
  const county = countiesByFips.get(fips) || countiesByName.get(`${st.toLowerCase()}|${normCounty(countyName)}`);
  if (!county) {
    unmatched += 1;
    continue;
  }
  const rawName = cols[idx.PLACENAME];
  const name = displayName(rawName);
  if (!name) continue;
  const incorporated = cols[idx.TYPE] === "INCORPORATED PLACE" ? 1 : 0;
  const key = `${county.state}|${county.slug}|${name.toLowerCase()}`;
  const prev = chosen.get(key);
  if (prev && prev[3] === 1 && incorporated === 0) continue;
  chosen.set(key, [name, county.state, county.slug, incorporated]);
}

if (unmatched) {
  throw new Error(`Census rows unmatched to live counties: ${unmatched}`);
}

const rows = [...chosen.values()].sort((a, b) => (
  a[1].localeCompare(b[1])
  || a[2].localeCompare(b[2])
  || a[0].localeCompare(b[0])
  || b[3] - a[3]
));

const out = {
  source: "US Census Bureau 2020 national place by county (incorporated places and CDPs)",
  file: "national_place_by_county2020.txt",
  count: rows.length,
  rows,
};

writeFileSync(join(root, "data", "us-cities.json"), `${JSON.stringify(out)}\n`);
console.log(`Wrote ${rows.length} city-county rows. Skipped ${skipped} places outside live states.`);
