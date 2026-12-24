export const ON_FILE_IDS = ["VER-003", "WPC-002", "MAR-003"];
export const ON_FILE = new Set(ON_FILE_IDS);
export const PLACEHOLDER_IDS = ["WTO-001", "HOB-001", "FRE-001", "GFD-001"];
export const PENDING_SHORT = ["Barron", "Iron", "Menominee", "Sawyer", "Trempealeau"];
export const GROUP_ORDER = ["State", "DNR", "Agency", "County", "Municipality", "Trail/Tribal"];
export const ORDINANCE_FIELD = "code_of_ordinances_url (WSLL list, not individually verified)";

const BOROUGH_SUFFIXES = [" City and Borough", " Census Area", " Municipality", " Borough"];

export function slugify(countyName, unit = "County") {
  return shortName(countyName, unit)
    .toLowerCase()
    .replace(/['’.']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function shortName(countyName, unit = "County") {
  const name = String(countyName || "");
  if (unit === "Borough") {
    for (const suffix of BOROUGH_SUFFIXES) {
      if (name.toLowerCase().endsWith(suffix.toLowerCase())) return name.slice(0, -suffix.length);
    }
    return name;
  }
  const suffix = new RegExp(` ${unit}$`, "i");
  return name.replace(suffix, "");
}

export function isPendingStatus(status) {
  return status === "In progress";
}

export function isPlaceholderCitation(rule) {
  return /needs verification/i.test(String(rule.citation || ""));
}

export function httpUrl(value) {
  return /^https?:\/\//i.test(String(value || "").trim());
}

export function ordinanceHref(county) {
  const direct = String(county?.ordinance_url || "").trim();
  if (httpUrl(direct)) return direct;
  return String(county?.[ORDINANCE_FIELD] || "").trim();
}

export function sourceMode(rule) {
  const url = String(rule.source_url || "").trim();
  if (httpUrl(url)) return { type: "link", url };
  if (ON_FILE.has(rule.rule_id)) return { type: "onfile" };
  return { type: "missing" };
}

export function showsCheckedBadge(rule) {
  if (rule.needs_verification) return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(String(rule.last_verified_date || "").trim());
}

export function isDisplayable(rule) {
  if (isPlaceholderCitation(rule)) return false;
  if (!String(rule.citation || "").trim()) return false;
  if (!String(rule.last_verified_date || "").trim()) return false;
  return sourceMode(rule).type !== "missing";
}

export function countiesInField(value) {
  return String(value || "")
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
}

export function ruleTouchesCounty(rule, short) {
  return countiesInField(rule.county).includes(short);
}

export function groupName(rule, state) {
  const level = rule.jurisdiction_level;
  const name = String(rule.jurisdiction_name || "");
  const prefix = state?.agency_name_prefix || "Wisconsin DNR";
  if (level === "State") return "State";
  if (level === "Agency" && name.startsWith(prefix)) return "DNR";
  if (level === "Agency") return "Agency";
  if (level === "County" || level === "Borough" || level === "Parish") return "County";
  if (level === "Municipality") return "Municipality";
  return "Trail/Tribal";
}

function ruleAppliesHere(rule, short) {
  const field = countiesInField(rule.county);
  if (!field.length || field.includes("Statewide")) return true;
  return field.includes(short);
}

export function pageModel(county, rules, state) {
  const unit = state?.jurisdiction_unit || "County";
  const short = shortName(county.county_name, unit);
  const pending = isPendingStatus(county.research_status);
  const shown = rules.filter(isDisplayable);
  const agencyPrefix = state?.agency_rule_prefix || "WI-DNR-";
  const trailPrefix = state?.trail_rule_prefix || "DNR-T-";
  const stateRules = shown.filter((rule) => groupName(rule, state) === "State");
  const dnrGeneral = shown.filter((rule) => (
    String(rule.rule_id).startsWith(agencyPrefix)
    && groupName(rule, state) === "DNR"
    && ruleAppliesHere(rule, short)
  ));
  const groups = {
    State: stateRules,
    DNR: dnrGeneral,
    Agency: [],
    County: [],
    Municipality: [],
    "Trail/Tribal": [],
  };
  const trails = shown.filter(
    (rule) => String(rule.rule_id).startsWith(trailPrefix) && ruleTouchesCounty(rule, short),
  );
  const dnrIds = new Set(dnrGeneral.map((rule) => rule.rule_id));
  groups.DNR = [...dnrGeneral, ...trails.filter((rule) => !dnrIds.has(rule.rule_id))];
  const placed = new Set(groups.DNR.map((rule) => rule.rule_id));
  for (const rule of shown) {
    if (placed.has(rule.rule_id)) continue;
    const group = groupName(rule, state);
    if (group === "Agency") {
      if (!ruleAppliesHere(rule, short)) continue;
    } else if (!ruleTouchesCounty(rule, short)) {
      continue;
    }
    if (group === "State" || group === "DNR") continue;
    if (pending && group === "County") continue;
    groups[group].push(rule);
  }
  const local = pending ? [] : [...groups.County, ...groups.Agency, ...groups.Municipality, ...groups["Trail/Tribal"]];
  return { pending, short, groups, local };
}
