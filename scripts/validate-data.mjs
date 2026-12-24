import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative } from "node:path";
import { mapClasses } from "../src/lib/classes.mjs";
import { DISCLAIMER } from "../src/lib/copy.mjs";
import { answerLine } from "../src/lib/answers.mjs";
import { classBanner } from "../src/lib/banner.mjs";
import { stateData } from "../src/lib/data.mjs";
import { isJurisdictionUnit, liveStates, unitPlural } from "../src/lib/states.mjs";
import { trailRecords } from "../src/lib/trails.mjs";
import {
  GROUP_ORDER,
  ordinanceHref,
  httpUrl,
  isPlaceholderCitation,
  pageModel,
  shortName,
  slugify,
  sourceMode,
} from "../src/lib/rules.mjs";

const root = join(import.meta.dirname, "..");
const EM = String.fromCharCode(0x2014);
const EN = String.fromCharCode(0x2013);
const errors = [];
const checkDist = process.argv.includes("--dist");

function fail(message) {
  errors.push(message);
}

function walkStrings(value, path, hits) {
  if (typeof value === "string") {
    if (value.includes(EM) || value.includes(EN)) hits.push(path);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walkStrings(item, `${path}[${index}]`, hits));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      walkStrings(item, `${path}.${key}`, hits);
    }
  }
}

async function filesUnder(dir, exts) {
  const out = [];
  async function walk(current) {
    let entries = [];
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === "node_modules" || entry.name === ".git" || entry.name === ".astro") continue;
      const full = join(current, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (!exts || exts.some((ext) => entry.name.endsWith(ext))) out.push(full);
    }
  }
  await walk(dir);
  return out;
}

const registry = JSON.parse(await readFile(join(root, "data", "states.json"), "utf8"));
if (!Array.isArray(registry.states) || !registry.states.length) fail("data/states.json needs at least one state");
const live = liveStates();
if (!live.length) fail("no live state in data/states.json");

for (const state of live) {
  for (const field of ["code", "name", "status", "jurisdiction_unit", "state_agency_name", "last_verified", "map"]) {
    if (!state[field]) fail(`${state.code || "state"} missing ${field}`);
  }
  if (!/^[a-z]{2}$/.test(state.code)) fail(`${state.code} is not a two-letter code`);
  if (!isJurisdictionUnit(state.jurisdiction_unit)) {
    fail(`${state.code} jurisdiction_unit must be County, Borough, or Parish`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(state.last_verified || ""))) fail(`${state.code} last_verified is not YYYY-MM-DD`);
  if (!state.map?.paths || !state.map?.simple) fail(`${state.code} map config is incomplete`);
}

async function validateState(state) {
  const pack = stateData(state.code);
  const { counties, rules, sources, changelog, mapData, simpleMap, trailRules, snapshot } = pack;
  const unit = state.jurisdiction_unit;
  const prefix = `${state.code}:`;

  const snapshots = Object.entries(snapshot.files || {});
  if (!snapshots.length) fail(`${prefix} snapshot.json has no files`);
  for (const [file, meta] of snapshots) {
    const data = pack[file.replace(".json", "")] || (file === "counties.json" ? counties : file === "rules.json" ? rules : file === "sources.json" ? sources : changelog);
    if (!Array.isArray(data) || data.length !== meta.rows) {
      fail(`${prefix} ${file} expected ${meta.rows} rows, found ${data?.length}`);
    }
    const digest = createHash("sha256").update(Buffer.from(JSON.stringify(data))).digest("hex");
    if (digest !== meta.sha256) fail(`${prefix} ${file} sha256 ${digest} does not match the snapshot`);
  }

  const requiredCounty = [
    "county_name",
    "fips_code",
    "county_seat",
    "research_status",
    "ordinance_host",
  ];
  const slugs = new Set();
  for (const county of counties) {
    for (const field of requiredCounty) {
      if (!String(county[field] || "").trim()) fail(`${prefix} ${county.county_name || "county"} missing ${field}`);
    }
    if (!("county_website_url" in county)) fail(`${prefix} ${county.county_name} missing county_website_url`);
    if (county.county_website_url && !httpUrl(county.county_website_url)) {
      fail(`${prefix} ${county.county_name} website is not http(s)`);
    }
    if (!httpUrl(ordinanceHref(county))) fail(`${prefix} ${county.county_name} ordinance list is not http(s)`);
    const slug = slugify(county.county_name, unit);
    if (slugs.has(slug)) fail(`${prefix} duplicate slug ${slug}`);
    slugs.add(slug);
  }

  const pending = counties
    .filter((county) => county.research_status === "In progress")
    .map((county) => shortName(county.county_name, unit))
    .sort();
  const expectedPending = [...(snapshot.pending || [])].sort();
  if (pending.join("|") !== expectedPending.join("|")) {
    fail(`${prefix} pending counties are ${pending.join(", ")}`);
  }
  const verified = counties.filter((county) => county.research_status === "Verified").length;
  if (verified !== snapshot.verified) fail(`${prefix} verified count is ${verified}, expected ${snapshot.verified}`);

  const requiredRule = [
    "rule_id",
    "jurisdiction_level",
    "jurisdiction_name",
    "county",
    "applies_to",
    "location_type",
    "rule_summary",
    "allowed",
    "conditions",
    "citation",
    "source_url",
    "effective_date",
    "last_verified_date",
  ];
  const levels = new Set(["State", "Agency", "County", "Borough", "Parish", "Municipality", "Tribal"]);
  const placeholders = [];
  const onFile = [];
  const ids = new Set();
  const onFileIds = new Set(snapshot.on_file_ids || []);
  const placeholderIdsExpected = snapshot.placeholder_ids || [];

  for (const rule of rules) {
    if (ids.has(rule.rule_id)) fail(`${prefix} duplicate rule ${rule.rule_id}`);
    ids.add(rule.rule_id);
    for (const field of requiredRule) {
      if (!(field in rule)) fail(`${prefix} ${rule.rule_id || "rule"} missing field ${field}`);
    }
    if (!levels.has(rule.jurisdiction_level)) fail(`${prefix} ${rule.rule_id} bad jurisdiction_level`);
    if (isPlaceholderCitation(rule)) {
      placeholders.push(rule.rule_id);
      continue;
    }
    if (!String(rule.citation || "").trim()) fail(`${prefix} ${rule.rule_id} missing citation`);
    if (!String(rule.last_verified_date || "").trim()) fail(`${prefix} ${rule.rule_id} missing last_verified_date`);
    const source = sourceMode(rule);
    if (source.type === "onfile") onFile.push(rule.rule_id);
    if (source.type === "missing" && !onFileIds.has(rule.rule_id)) {
      fail(`${prefix} ${rule.rule_id} has no http(s) source_url and is not an on-file rule`);
    }
    if (source.type === "link" && !httpUrl(source.url)) fail(`${prefix} ${rule.rule_id} source_url is not http(s)`);
  }

  const dashHits = [];
  walkStrings({ counties, rules, sources, changelog, trailRules }, `data/${state.code}`, dashHits);
  if (dashHits.length) fail(`dashes in data: ${dashHits.slice(0, 12).join(", ")}`);

  const sourceTypes = new Set(["official", "steward"]);
  const relations = new Set(["stricter", "differs", "matches", "unverified"]);
  const statuses = new Set(["verified", "unverified", "steward-only"]);
  const countyShorts = new Set(counties.map((county) => shortName(county.county_name, unit)));
  const trailIds = new Set(trailRecords(state.code).map((record) => record.rule.rule_id));
  const seenTrailIds = new Set();
  if (!Array.isArray(trailRules) || !trailRules.length) fail(`${prefix} trail-rules.json needs at least one row`);
  for (const row of trailRules) {
    const id = row.trail_id || "trail";
    if (!row.trail_id || seenTrailIds.has(row.trail_id)) fail(`${prefix} trail id ${id} is missing or duplicated`);
    seenTrailIds.add(row.trail_id);
    for (const field of ["name", "aliases", "manager", "counties", "source_type", "relation_to_county", "rule_summary", "source_url", "checked", "status", "site_page"]) {
      if (!(field in row)) fail(`${prefix} ${id} missing ${field}`);
    }
    if (!sourceTypes.has(row.source_type)) fail(`${prefix} ${id} bad source_type`);
    if (!relations.has(row.relation_to_county)) fail(`${prefix} ${id} bad relation_to_county`);
    if (!statuses.has(row.status)) fail(`${prefix} ${id} bad status`);
    if (!Array.isArray(row.aliases) || !Array.isArray(row.counties)) fail(`${prefix} ${id} aliases and counties must be arrays`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(row.checked || ""))) fail(`${prefix} ${id} checked date is not YYYY-MM-DD`);
    if (row.site_page && !trailIds.has(row.site_page)) fail(`${prefix} ${id} site_page ${row.site_page} is not a trail page`);
    for (const county of [...row.counties, ...(row.relation_counties || [])]) {
      if (!countyShorts.has(county)) fail(`${prefix} ${id} unknown county ${county}`);
    }
    if (Array.isArray(row.relation_counties)) {
      for (const county of row.relation_counties) {
        if (!row.counties.includes(county)) fail(`${prefix} ${id} relation county ${county} is not in counties`);
      }
    }
    const quotes = [...(Array.isArray(row.quotes) ? row.quotes : []), row.quote].filter((quote) => String(quote || "").trim());
    if (row.status !== "unverified" && !quotes.length) fail(`${prefix} ${id} needs a quote`);
    if (row.status !== "unverified" && !httpUrl(row.source_url)) fail(`${prefix} ${id} source_url is not http(s)`);
    if (row.status === "verified" && row.source_type !== "official") fail(`${prefix} ${id} verified rows are official`);
    if (row.status === "steward-only" && row.source_type !== "steward") fail(`${prefix} ${id} steward rows use source_type steward`);
    if (row.source_type === "steward" && (row.relation_to_county === "stricter" || row.relation_to_county === "differs")) {
      fail(`${prefix} ${id} steward row cannot use a legal override relation`);
    }
    if ((row.county_quote && !httpUrl(row.county_source_url)) || (row.county_source_url && !row.county_quote)) {
      fail(`${prefix} ${id} county quote and county source must be set together`);
    }
    for (const item of row.supplements || []) {
      if (!String(item.quote || "").trim() || !httpUrl(item.source_url)) fail(`${prefix} ${id} supplement needs a quote and http(s) source`);
    }
  }
  if (/wheel\s*&\s*sprocket/i.test(JSON.stringify(trailRules))) fail(`${prefix} trail rules name a retailer`);

  const email = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
  const phone = /\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/g;
  const blob = JSON.stringify({ counties, rules, sources, changelog });
  if (email.test(blob)) fail(`${prefix} email address found in data`);
  const phones = [...blob.matchAll(phone)].filter((match) => {
    const before = blob.slice(Math.max(0, match.index - 40), match.index);
    return !/(?:OAR\b|ruleNumber=)/i.test(before);
  });
  if (phones.length) fail(`${prefix} phone number found in data`);

  const shapeCount = state.map.shape_count || counties.length;
  if (mapData.counties?.length !== shapeCount) fail(`${prefix} county map does not have ${shapeCount} shapes`);
  if (simpleMap.counties?.length !== shapeCount) fail(`${prefix} simplified county map does not have ${shapeCount} shapes`);
  const simpleFips = new Set((simpleMap.counties || []).map((row) => row[0]));
  if (simpleFips.size !== shapeCount) fail(`${prefix} simplified county map has duplicate shapes`);
  const fips = new Set(counties.map((county) => county.fips_code));
  for (const shape of mapData.counties || []) {
    if (!fips.has(shape.fips)) fail(`${prefix} map fips ${shape.fips} is not a county`);
  }
  for (const code of simpleFips) {
    if (!fips.has(code)) fail(`${prefix} simplified map fips ${code} is not a county`);
  }

  for (const county of counties.filter((item) => item.research_status === "In progress")) {
    const model = pageModel(county, rules, state);
    if (!model.pending) fail(`${prefix} ${county.county_name} was not treated as pending`);
    if (model.local.length) fail(`${prefix} ${county.county_name} built a local rule list`);
    for (const classId of ["1", "2", "3", "unsure"]) {
      if (answerLine(classId, model.local).length && model.local.length) {
        fail(`${prefix} ${county.county_name} would render a local answer`);
      }
    }
  }

  const applies = new Map();
  for (const rule of rules) {
    const mapped = mapClasses(rule.applies_to);
    const key = rule.applies_to;
    if (!applies.has(key)) applies.set(key, mapped);
  }

  const placeholderIds = [...placeholders].sort();
  const expectedPlaceholders = [...placeholderIdsExpected].sort();
  if (placeholderIds.join("|") !== expectedPlaceholders.join("|")) {
    fail(`${prefix} placeholder rules are ${placeholderIds.join(", ") || "none"}`);
  }
  const foundOnFile = [...onFile].sort();
  const expectedOnFile = [...(snapshot.on_file_ids || [])].sort();
  if (foundOnFile.join("|") !== expectedOnFile.join("|")) {
    fail(`${prefix} on-file rules are ${foundOnFile.join(", ") || "none"}`);
  }
  for (const id of placeholderIdsExpected) {
    const rule = rules.find((item) => item.rule_id === id);
    if (!rule || !isPlaceholderCitation(rule)) fail(`${prefix} ${id} must be excluded as an unverified citation`);
  }
  for (const id of snapshot.on_file_ids || []) {
    const rule = rules.find((item) => item.rule_id === id);
    if (!rule) fail(`${prefix} ${id} is missing`);
    else if (sourceMode(rule).type !== "onfile") fail(`${prefix} ${id} must use the on-file source label`);
  }

  console.log(`${state.name}: ${unitPlural(unit)} ${counties.length}. Verified: ${verified}. Pending: ${pending.join(", ")}.`);
  console.log(`${state.name} rules: ${rules.length}. Sources: ${sources.length}. Changelog: ${changelog.length}.`);
  console.log(`${state.name} placeholder citation rules excluded: ${placeholderIds.join(", ")}.`);
  console.log(`${state.name} on-file source rules: ${foundOnFile.join(", ")}.`);
  console.log(`${state.name} class mapping (unconfident rows show for every class):`);
  for (const [text, mapped] of [...applies.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`  ${mapped.confident ? "confident" : "unmapped "} [${mapped.ids.join(",")}] ${text}`);
  }
  console.log(`Rule groups: ${GROUP_ORDER.join(", ")}.`);

  return { state, counties, rules, pending, snapshot };
}

const validated = [];
for (const state of live) {
  validated.push(await validateState(state));
}

const textFiles = [
  ...(await filesUnder(join(root, "src"), [".astro", ".css", ".js", ".mjs", ".md"])),
  ...(await filesUnder(join(root, "public"), [".js", ".svg", ".txt", ".html"])),
  ...(await filesUnder(join(root, "scripts"), [".mjs", ".js", ".md"])),
  join(root, "README.md"),
  join(root, "data", "README.md"),
];
for (const file of textFiles) {
  const text = await readFile(file, "utf8");
  if (text.includes(EM) || text.includes(EN)) fail(`dash in ${relative(root, file)}`);
}

if (checkDist) {
  const dist = join(root, "dist");
  try {
    await stat(dist);
  } catch {
    fail("dist/ is missing");
  }
  const built = await filesUnder(dist, [".html", ".css", ".js", ".svg", ".txt", ".xml"]);
  for (const file of built) {
    const text = await readFile(file, "utf8");
    if (text.includes(EM) || text.includes(EN)) fail(`dash in built file ${relative(root, file)}`);
  }
  const sitemap = await readFile(join(dist, "sitemap.xml"), "utf8");
  if (!sitemap.includes("<sitemapindex")) fail("sitemap.xml is not a sitemap index");
  if (!sitemap.includes("/sitemap-core.xml")) fail("sitemap index is missing sitemap-core.xml");
  for (const { state, counties, pending } of validated) {
    const stateMap = await readFile(join(dist, `sitemap-${state.code}.xml`), "utf8");
    if (!sitemap.includes(`/sitemap-${state.code}.xml`)) fail(`sitemap index is missing sitemap-${state.code}.xml`);
    for (const short of pending) {
      const slug = slugify(`${short} ${state.jurisdiction_unit}`, state.jurisdiction_unit);
      const file = join(dist, state.code, slug, "index.html");
      const html = await readFile(file, "utf8");
      if (!html.includes("Pending verification")) fail(`${state.code}/${slug} page does not say Pending verification`);
      if (html.includes("data-county-answer")) fail(`${state.code}/${slug} page renders a rule answer`);
      if (!html.includes('name="googlebot" content="noindex, follow"')) fail(`${state.code}/${slug} is missing a search noindex`);
      const deep = await readFile(join(dist, state.code, slug, "c2", "index.html"), "utf8");
      if (deep.includes("data-county-answer")) fail(`${state.code}/${slug} class page renders a rule answer`);
      if (stateMap.includes(`/${state.code}/${slug}/`)) fail(`${state.code} ${short} is in the sitemap`);
    }
    for (const county of counties) {
      const file = join(dist, state.code, slugify(county.county_name, state.jurisdiction_unit), "index.html");
      const html = await readFile(file, "utf8");
      if (!html.includes(DISCLAIMER)) {
        fail(`${county.county_name} page is missing the disclaimer`);
      }
    }
    const sample = counties.find((county) => shortName(county.county_name, state.jurisdiction_unit) === "Waukesha")
      || counties.find((county) => county.research_status === "Verified");
    if (sample) {
      const slug = slugify(sample.county_name, state.jurisdiction_unit);
      const classTwo = await readFile(join(dist, state.code, slug, "c2", "index.html"), "utf8");
      if (!classTwo.includes("Class 2")) fail(`${state.code} ${slug} class 2 page is missing the class`);
      if (!classTwo.includes("noindex")) fail("class deep link should be noindex");
    }
    const og = await readFile(join(dist, "og", `${state.code}.png`));
    if (og[0] !== 0x89 || og[1] !== 0x50) fail(`${state.code} card is not a png`);
    if (og.length > 80 * 1024) fail(`${state.code} card is ${og.length} bytes`);
    const search = await readFile(join(dist, "search", `${state.code}.json`), "utf8");
    JSON.parse(search);
    const exportFile = await readFile(join(dist, "data", `${state.code}-rules.json`), "utf8");
    JSON.parse(exportFile);
  }
  const moved = await readFile(join(dist, "county", "waukesha", "index.html"), "utf8");
  if (!moved.includes("/wi/waukesha/")) fail("old county path does not point at /wi/waukesha/");
  const pendingBanner = classBanner("2", [], true);
  if (pendingBanner.headline !== "Pending verification" || pendingBanner.answer) {
    fail("pending banner would guess an answer");
  }
}

if (errors.length) {
  console.error(`Validation failed (${errors.length}):`);
  for (const message of errors) console.error(`- ${message}`);
  process.exit(1);
}
console.log("Snapshot sha256 checks passed for each live state.");
console.log(checkDist ? "Dist validation passed." : "Data validation passed.");
