import trailRules from "../../data/trail-rules.json" with { type: "json" };
import { formatDate } from "./format.mjs";
import { countyHref, trailHref } from "./paths.mjs";
import { shortName, slugify } from "./rules.mjs";
import { trailRecords } from "./trails.mjs";

export { trailRules };

const OVERRIDE_RELATIONS = new Set(["stricter", "differs"]);

function norm(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function unique(values) {
  const seen = new Set();
  const out = [];
  for (const value of values) {
    const key = norm(value);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(String(value).trim());
  }
  return out;
}

export function rowQuotes(row) {
  if (Array.isArray(row.quotes) && row.quotes.length) {
    return row.quotes.map((quote) => String(quote || "").trim()).filter(Boolean);
  }
  const quote = String(row.quote || "").trim();
  return quote ? [quote] : [];
}

function isPipeRow(quote) {
  return String(quote || "").includes("|");
}

export function tableLines(row) {
  const allowed = unique(
    rowQuotes(row).filter(isPipeRow).map((quote) => {
      const cells = quote.split("|").map((cell) => cell.trim()).filter(Boolean);
      const last = cells[cells.length - 1];
      return last === "Yes" || last === "No" ? last : "";
    }),
  );
  return allowed.map((value) => `DNR trail table: e-bikes allowed: ${value}`);
}

export function displayQuotes(row) {
  return unique([row.basis_quote, ...rowQuotes(row)]).filter((quote) => !isPipeRow(quote));
}

export function basisGroups(rows) {
  const groups = [];
  const index = new Map();
  for (const row of rows) {
    const basis = String(row.basis_quote || "").trim();
    let group = index.get(basis);
    if (!group) {
      group = { basis, rows: [] };
      index.set(basis, group);
      groups.push(group);
    }
    group.rows.push(row);
  }
  return groups;
}

export function relationCounties(row) {
  if (Array.isArray(row.relation_counties)) return row.relation_counties;
  return Array.isArray(row.counties) ? row.counties : [];
}

export function isOfficialVerified(row) {
  return row.source_type === "official" && row.status === "verified";
}

export function isSteward(row) {
  return row.source_type === "steward" && row.status === "steward-only";
}

export function isOverride(row) {
  return isOfficialVerified(row) && OVERRIDE_RELATIONS.has(row.relation_to_county);
}

export function checkedLabel(iso) {
  const formatted = formatDate(iso);
  return formatted ? `Checked ${formatted}.` : "";
}

export function scopeLine(countyNames) {
  const names = unique(countyNames);
  if (!names.length) {
    return "Managed by the Wisconsin DNR, so DNR rules apply here instead of the county rule.";
  }
  if (names.length === 1) {
    return `Managed by the Wisconsin DNR, so DNR rules apply here instead of ${names[0]} County's rule.`;
  }
  const list = names.length === 2
    ? `${names[0]} and ${names[1]}`
    : `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
  return `Managed by the Wisconsin DNR, so DNR rules apply here instead of the ${list} county rules.`;
}

export function includesLine(labels) {
  const names = unique(labels);
  if (!names.length) return "";
  const body = names.length === 1
    ? names[0]
    : names.length === 2
      ? `${names[0]} and ${names[1]}`
      : `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
  return `Includes ${body} ${names.length === 1 ? "trail" : "trails"}.`;
}

function pageContains(pageName, label) {
  return norm(pageName).includes(norm(label));
}

function includesLabels(rows, pageName) {
  const labels = [];
  for (const row of rows) {
    if (Array.isArray(row.includes) && row.includes.length) {
      labels.push(...row.includes);
      continue;
    }
    if (norm(row.name) !== norm(pageName)) labels.push(row.name);
    else labels.push(...(row.aliases || []));
  }
  return unique(labels);
}

export function trailPageForRuleId(ruleId) {
  if (!ruleId) return null;
  const record = trailRecords().find((row) => row.rule.rule_id === ruleId);
  if (!record) return null;
  return { slug: record.slug, name: record.name, href: trailHref(record.slug) };
}

function destinationHref(row) {
  if (row.site_page) {
    const page = trailPageForRuleId(row.site_page);
    if (page) return page.href;
  }
  const counties = row.counties || [];
  if (counties.length === 1) return countyHref(slugify(`${counties[0]} County`));
  return "";
}

export function countyOverrideModel(countyName) {
  const short = shortName(countyName);
  const official = trailRules
    .filter((row) => isOverride(row) && relationCounties(row).includes(short))
    .sort((a, b) => String(a.trail_id).localeCompare(String(b.trail_id)));
  if (!official.length) return null;
  const stewards = trailRules
    .filter((row) => isSteward(row) && (row.counties || []).includes(short))
    .sort((a, b) => String(a.trail_id).localeCompare(String(b.trail_id)));
  return { short, official, stewards };
}

function supplementsFor(rows) {
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    for (const item of row.supplements || []) {
      const quote = String(item.quote || "").trim();
      if (!quote || seen.has(quote)) continue;
      seen.add(quote);
      out.push(item);
    }
  }
  return out;
}

export function trailPageModel(ruleId, pageName) {
  const linked = trailRules
    .filter((row) => row.site_page === ruleId && row.status !== "unverified")
    .sort((a, b) => String(a.trail_id).localeCompare(String(b.trail_id)));
  if (!linked.length) return null;
  const official = linked.filter(isOfficialVerified);
  const stewards = linked.filter(isSteward);
  const sourceRows = official.length ? official : linked;
  const labels = includesLabels(sourceRows, pageName);
  const aliasLine = labels.every((label) => pageContains(pageName, label)) ? "" : includesLine(labels);
  const dnr = official.filter((row) => row.manager === "Wisconsin DNR");
  const scope = dnr.length ? scopeLine(dnr.flatMap(relationCounties)) : "";
  const countyNote = dnr.find((row) => row.county_quote && row.county_source_url) || null;
  return {
    aliasLine,
    scope,
    countyQuote: countyNote ? countyNote.county_quote : "",
    countySourceUrl: countyNote ? countyNote.county_source_url : "",
    countySourceLabel: countyNote?.county_source_label || "DNR source",
    supplements: supplementsFor(official),
    stewards,
  };
}

export function searchTermsForPage(ruleId) {
  const bits = [];
  for (const row of trailRules) {
    if (row.site_page !== ruleId || row.status === "unverified") continue;
    bits.push(row.name, ...(row.aliases || []), ...(row.includes || []));
  }
  return unique(bits).join(" ");
}

export function extraSearchRows(existingLabels) {
  const taken = new Set((existingLabels || []).map(norm));
  const seen = new Set();
  const out = [];
  for (const row of trailRules) {
    if (row.status === "unverified") continue;
    const href = destinationHref(row);
    if (!href) continue;
    const labels = unique([row.name, ...(row.aliases || []), ...(row.includes || [])]);
    for (const label of labels) {
      const key = `${norm(label)} ${href}`;
      if (taken.has(norm(label)) || seen.has(key)) continue;
      seen.add(key);
      out.push([label, href, "t", labels.join(" ").toLowerCase()]);
    }
  }
  return out;
}
