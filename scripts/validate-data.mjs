import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative } from "node:path";
import { mapClasses } from "../src/lib/classes.mjs";
import { DISCLAIMER } from "../src/lib/copy.mjs";
import { answerLine } from "../src/lib/answers.mjs";
import { classBanner } from "../src/lib/banner.mjs";
import trailRules from "../data/trail-rules.json" with { type: "json" };
import { trailRecords } from "../src/lib/trails.mjs";
import {
  GROUP_ORDER,
  ON_FILE_IDS,
  ORDINANCE_FIELD,
  PENDING_SHORT,
  PLACEHOLDER_IDS,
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

async function readJson(name) {
  const file = join(root, "data", name);
  return JSON.parse(await readFile(file, "utf8"));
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

const counties = await readJson("counties.json");
const rules = await readJson("rules.json");
const sources = await readJson("sources.json");
const changelog = await readJson("changelog.json");
const mapData = await readJson("county-paths.json");

const snapshots = [
  ["counties.json", counties, 72, "458a4a6fef3f6bdbc1c75c0cc6de9e4112001ac34b901f4e2312d6088786f392"],
  ["rules.json", rules, 229, "b01553494c68e4cccc7a6498d0e7329f7e725a1350ab47ae000c2c8939c18498"],
  ["sources.json", sources, 194, "444939c6447d8161032fc039cf3b5a87fb8a559cda816ed519651d9424fd2621"],
  ["changelog.json", changelog, 113, "7597c30d7e6024e5727d1fc6d259d95548ad40f83205b6bd862e29df2ce62977"],
];
for (const [file, data, count, sha256] of snapshots) {
  if (!Array.isArray(data) || data.length !== count) {
    fail(`${file} expected ${count} rows, found ${data?.length}`);
  }
  const digest = createHash("sha256").update(Buffer.from(JSON.stringify(data))).digest("hex");
  if (digest !== sha256) fail(`${file} sha256 ${digest} does not match the snapshot`);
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
    if (!String(county[field] || "").trim()) fail(`${county.county_name || "county"} missing ${field}`);
  }
  if (!("county_website_url" in county)) fail(`${county.county_name} missing county_website_url`);
  if (county.county_website_url && !httpUrl(county.county_website_url)) {
    fail(`${county.county_name} website is not http(s)`);
  }
  if (!httpUrl(county[ORDINANCE_FIELD])) fail(`${county.county_name} ordinance list is not http(s)`);
  const slug = slugify(county.county_name);
  if (slugs.has(slug)) fail(`duplicate slug ${slug}`);
  slugs.add(slug);
}

const pending = counties
  .filter((county) => county.research_status === "In progress")
  .map((county) => shortName(county.county_name))
  .sort();
const expectedPending = [...PENDING_SHORT].sort();
if (pending.join("|") !== expectedPending.join("|")) {
  fail(`pending counties are ${pending.join(", ")}`);
}
const verified = counties.filter((county) => county.research_status === "Verified").length;
if (verified !== 67) fail(`verified count is ${verified}, expected 67`);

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
const levels = new Set(["State", "Agency", "County", "Municipality", "Tribal"]);
const placeholders = [];
const onFile = [];
const ids = new Set();

for (const rule of rules) {
  if (ids.has(rule.rule_id)) fail(`duplicate rule ${rule.rule_id}`);
  ids.add(rule.rule_id);
  for (const field of requiredRule) {
    if (!(field in rule)) fail(`${rule.rule_id || "rule"} missing field ${field}`);
  }
  if (!levels.has(rule.jurisdiction_level)) fail(`${rule.rule_id} bad jurisdiction_level`);
  if (isPlaceholderCitation(rule)) {
    placeholders.push(rule.rule_id);
    continue;
  }
  if (!String(rule.citation || "").trim()) fail(`${rule.rule_id} missing citation`);
  if (!String(rule.last_verified_date || "").trim()) fail(`${rule.rule_id} missing last_verified_date`);
  const source = sourceMode(rule);
  if (source.type === "onfile") onFile.push(rule.rule_id);
  if (source.type === "missing") fail(`${rule.rule_id} has no http(s) source_url and is not an on-file rule`);
  if (source.type === "link" && !httpUrl(source.url)) fail(`${rule.rule_id} source_url is not http(s)`);
}

const dashHits = [];
walkStrings({ counties, rules, sources, changelog, trailRules }, "data", dashHits);
if (dashHits.length) fail(`dashes in data: ${dashHits.slice(0, 12).join(", ")}`);

const sourceTypes = new Set(["official", "steward"]);
const relations = new Set(["stricter", "differs", "matches", "unverified"]);
const statuses = new Set(["verified", "unverified", "steward-only"]);
const countyShorts = new Set(counties.map((county) => shortName(county.county_name)));
const trailIds = new Set(trailRecords().map((record) => record.rule.rule_id));
const seenTrailIds = new Set();
if (!Array.isArray(trailRules) || !trailRules.length) fail("trail-rules.json needs at least one row");
for (const row of trailRules) {
  const id = row.trail_id || "trail";
  if (!row.trail_id || seenTrailIds.has(row.trail_id)) fail(`trail id ${id} is missing or duplicated`);
  seenTrailIds.add(row.trail_id);
  for (const field of ["name", "aliases", "manager", "counties", "source_type", "relation_to_county", "rule_summary", "source_url", "checked", "status", "site_page"]) {
    if (!(field in row)) fail(`${id} missing ${field}`);
  }
  if (!sourceTypes.has(row.source_type)) fail(`${id} bad source_type`);
  if (!relations.has(row.relation_to_county)) fail(`${id} bad relation_to_county`);
  if (!statuses.has(row.status)) fail(`${id} bad status`);
  if (!Array.isArray(row.aliases) || !Array.isArray(row.counties)) fail(`${id} aliases and counties must be arrays`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(row.checked || ""))) fail(`${id} checked date is not YYYY-MM-DD`);
  if (row.site_page && !trailIds.has(row.site_page)) fail(`${id} site_page ${row.site_page} is not a trail page`);
  for (const county of [...row.counties, ...(row.relation_counties || [])]) {
    if (!countyShorts.has(county)) fail(`${id} unknown county ${county}`);
  }
  if (Array.isArray(row.relation_counties)) {
    for (const county of row.relation_counties) {
      if (!row.counties.includes(county)) fail(`${id} relation county ${county} is not in counties`);
    }
  }
  const quotes = [...(Array.isArray(row.quotes) ? row.quotes : []), row.quote].filter((quote) => String(quote || "").trim());
  if (row.status !== "unverified" && !quotes.length) fail(`${id} needs a quote`);
  if (row.status !== "unverified" && !httpUrl(row.source_url)) fail(`${id} source_url is not http(s)`);
  if (row.status === "verified" && row.source_type !== "official") fail(`${id} verified rows are official`);
  if (row.status === "steward-only" && row.source_type !== "steward") fail(`${id} steward rows use source_type steward`);
  if (row.source_type === "steward" && (row.relation_to_county === "stricter" || row.relation_to_county === "differs")) {
    fail(`${id} steward row cannot use a legal override relation`);
  }
  if ((row.county_quote && !httpUrl(row.county_source_url)) || (row.county_source_url && !row.county_quote)) {
    fail(`${id} county quote and county source must be set together`);
  }
  for (const item of row.supplements || []) {
    if (!String(item.quote || "").trim() || !httpUrl(item.source_url)) fail(`${id} supplement needs a quote and http(s) source`);
  }
}
if (/wheel\s*&\s*sprocket/i.test(JSON.stringify(trailRules))) fail("trail rules name a retailer");

const email = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const phone = /\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/;
const blob = JSON.stringify({ counties, rules, sources, changelog });
if (email.test(blob)) fail("email address found in data");
if (phone.test(blob)) fail("phone number found in data");

if (mapData.counties?.length !== 72) fail("county map does not have 72 shapes");
const simpleMap = await readJson("wi-counties-s.json");
if (simpleMap.counties?.length !== 72) fail("simplified county map does not have 72 shapes");
const simpleFips = new Set((simpleMap.counties || []).map((row) => row[0]));
if (simpleFips.size !== 72) fail("simplified county map has duplicate shapes");
const fips = new Set(counties.map((county) => county.fips_code));
for (const shape of mapData.counties || []) {
  if (!fips.has(shape.fips)) fail(`map fips ${shape.fips} is not a county`);
}
for (const code of simpleFips) {
  if (!fips.has(code)) fail(`simplified map fips ${code} is not a county`);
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

for (const county of counties.filter((item) => item.research_status === "In progress")) {
  const model = pageModel(county, rules);
  if (!model.pending) fail(`${county.county_name} was not treated as pending`);
  if (model.local.length) fail(`${county.county_name} built a local rule list`);
  for (const classId of ["1", "2", "3", "unsure"]) {
    if (answerLine(classId, model.local).length && model.local.length) {
      fail(`${county.county_name} would render a local answer`);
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
const expectedPlaceholders = [...PLACEHOLDER_IDS].sort();
if (placeholderIds.join("|") !== expectedPlaceholders.join("|")) {
  fail(`placeholder rules are ${placeholderIds.join(", ") || "none"}`);
}
const onFileIds = [...onFile].sort();
const expectedOnFile = [...ON_FILE_IDS].sort();
if (onFileIds.join("|") !== expectedOnFile.join("|")) {
  fail(`on-file rules are ${onFileIds.join(", ") || "none"}`);
}
for (const id of PLACEHOLDER_IDS) {
  const rule = rules.find((item) => item.rule_id === id);
  if (!rule || !isPlaceholderCitation(rule)) fail(`${id} must be excluded as an unverified citation`);
}
for (const id of ON_FILE_IDS) {
  const rule = rules.find((item) => item.rule_id === id);
  if (!rule) fail(`${id} is missing`);
  else if (sourceMode(rule).type !== "onfile") fail(`${id} must use the on-file source label`);
}

console.log(`Counties: ${counties.length}. Verified: ${verified}. Pending: ${pending.join(", ")}.`);
console.log(`Rules: ${rules.length}. Sources: ${sources.length}. Changelog: ${changelog.length}.`);
console.log(`Placeholder citation rules excluded: ${placeholderIds.join(", ")}.`);
console.log(`On-file source rules: ${onFileIds.join(", ")}.`);
console.log("Class mapping (unconfident rows show for every class):");
for (const [text, mapped] of [...applies.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  console.log(`  ${mapped.confident ? "confident" : "unmapped "} [${mapped.ids.join(",")}] ${text}`);
}
console.log(`Rule groups: ${GROUP_ORDER.join(", ")}.`);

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
  for (const short of PENDING_SHORT) {
    const slug = slugify(`${short} County`);
    const file = join(dist, "wi", slug, "index.html");
    const html = await readFile(file, "utf8");
    if (!html.includes("Pending verification")) fail(`${slug} page does not say Pending verification`);
    if (html.includes("data-county-answer")) fail(`${slug} page renders a rule answer`);
    if (!html.includes('name="googlebot" content="noindex, follow"')) fail(`${slug} is missing a search noindex`);
    const deep = await readFile(join(dist, "wi", slug, "c2", "index.html"), "utf8");
    if (deep.includes("data-county-answer")) fail(`${slug} class page renders a rule answer`);
  }
  const sitemap = await readFile(join(dist, "sitemap.xml"), "utf8");
  for (const short of PENDING_SHORT) {
    const slug = slugify(`${short} County`);
    if (sitemap.includes(`/wi/${slug}/`)) fail(`${short} is in the sitemap`);
  }
  for (const county of counties) {
    const file = join(dist, "wi", slugify(county.county_name), "index.html");
    const html = await readFile(file, "utf8");
    if (!html.includes(DISCLAIMER)) {
      fail(`${county.county_name} page is missing the disclaimer`);
    }
  }
  const classTwo = await readFile(join(dist, "wi", "waukesha", "c2", "index.html"), "utf8");
  if (!classTwo.includes("Class 2")) fail("Waukesha class 2 page is missing the class");
  if (!classTwo.includes("noindex")) fail("class deep link should be noindex");
  const moved = await readFile(join(dist, "county", "waukesha", "index.html"), "utf8");
  if (!moved.includes("/wi/waukesha/")) fail("old county path does not point at /wi/waukesha/");
  const og = await readFile(join(dist, "og", "wi", "waukesha.png"));
  if (og[0] !== 0x89 || og[1] !== 0x50) fail("county card is not a png");
  if (og.length > 80 * 1024) fail(`county card is ${og.length} bytes`);
  const barron = counties.find((county) => shortName(county.county_name) === "Barron");
  const barronBanner = classBanner("2", [], true);
  if (barronBanner.headline !== "Pending verification" || barronBanner.answer) {
    fail("pending banner would guess an answer");
  }
  if (!barron) fail("Barron is missing");
}

if (errors.length) {
  console.error(`Validation failed (${errors.length}):`);
  for (const message of errors) console.error(`- ${message}`);
  process.exit(1);
}
console.log("Snapshot sha256 checks passed for counties, rules, sources, and changelog.");
console.log(checkDist ? "Dist validation passed." : "Data validation passed.");
