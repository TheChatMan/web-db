import { mapClasses } from "./classes.mjs";
import { isDecisive, verdict } from "./status.mjs";

const ROAD = /(?<!off-)road|highway|street|roadway/i;
const TRAIL = /trail|park|forest|bike|bikeway|path|recreation/i;

function places(rule) {
  const loc = String(rule.location_type || "");
  const road = ROAD.test(loc);
  const trail = TRAIL.test(loc);
  return { road, trail, other: !road && !trail };
}

function inBucket(rule, bucket) {
  const found = places(rule);
  if (bucket === "road") return found.road;
  if (bucket === "trail") return found.trail;
  return found.other;
}

function roadPlace(rules, unit = "County") {
  const levels = new Set(rules.map((rule) => rule.jurisdiction_level));
  const local = new Set(["County", "Borough", "Parish"]);
  if (levels.size === 1 && [...levels].every((level) => local.has(level))) {
    return `${String(unit || "County").toLowerCase()} roads`;
  }
  if (levels.size === 1 && levels.has("Municipality")) return "city streets";
  return "roads and streets";
}

/** Out-of-class vehicles shown on every class do not answer a class question. */
export function drivesClassAnswer(rule) {
  const applies = String(rule.applies_to || "").toLowerCase();
  if (/\bnot legal e-bikes?\b/.test(applies)) return false;
  if (/^out-of-class\b/.test(applies)) return false;
  return true;
}

/** A class the row names and then says is not allowed. */
export function deniedClasses(appliesTo) {
  const low = String(appliesTo || "").toLowerCase();
  const denied = new Set();
  const matches = [...low.matchAll(/\bclass\s*([123])\b/g)];
  for (let index = 0; index < matches.length; index += 1) {
    const start = matches[index].index + matches[index][0].length;
    const end = index + 1 < matches.length ? matches[index + 1].index : low.length;
    if (/\bnot allowed\b/.test(low.slice(start, end))) denied.add(Number(matches[index][1]));
  }
  return denied;
}

export function verdictForClass(rule, classId) {
  if (deniedClasses(rule.applies_to).has(Number(classId))) return "no";
  return verdict(rule.allowed);
}

function namesClass(rule, classId) {
  if (deniedClasses(rule.applies_to).has(Number(classId))) return false;
  const low = String(rule.applies_to || "").toLowerCase();
  if (new RegExp(`\\bclass\\s*${classId}\\b`).test(low)) return true;
  return /class\s*1\s*-\s*3\b/.test(low);
}

function isBicycleRule(rule) {
  const applies = String(rule.applies_to || "").toLowerCase();
  if (!/\bbicycles?\b/.test(applies)) return false;
  return !/\bnot legal e-bikes?\b/.test(applies);
}

/** Permit, pass, or fee logistics, with no statement that riding is allowed or banned. */
function isPermitOrFeeNote(rule) {
  const text = `${rule.rule_summary || ""} ${rule.conditions || ""}`.toLowerCase();
  if (!/\b(permit|pass|fee|membership)\b/.test(text)) return false;
  return !/\b(permitted|allowed|not allowed|prohibited|unlawful|barred|shall not operate|may operate|operation of)\b/.test(text);
}

/** A motor-vehicle rule that does not name bicycles, e-bikes, or a class. */
function isMotorizedVehicleBan(rule) {
  const applies = String(rule.applies_to || "").toLowerCase();
  if (/\be-bikes?\b|\belectric bicycle|\bbicycles?\b|\bclass\s*[123]\b/.test(applies)) return false;
  return /\bmotor vehicles?\b|\bmotorized\b/.test(applies);
}

/**
 * Yes, Conditional, or default state law for this class.
 * The row must name the class, or be a bicycle rule that covers e-bikes.
 * Default state law counts when the row applies to the class: it is the
 * state riding rule, not a separate local permission.
 */
export function isRidingAllowance(rule, classId) {
  const kind = verdictForClass(rule, classId);
  if (kind !== "yes" && kind !== "conditional" && kind !== "default") return false;
  if (isMotorizedVehicleBan(rule) || isPermitOrFeeNote(rule)) return false;
  if (namesClass(rule, classId) || isBicycleRule(rule)) return true;
  return kind === "default" && mapClasses(rule.applies_to).ids.includes(Number(classId));
}

function phrase(rules, place, classId) {
  const kinds = new Set(
    rules
      .map((rule) => verdictForClass(rule, classId))
      .filter((kind) => isDecisive(kind)),
  );
  if (!kinds.size) return "";
  const has = (kind) => kinds.has(kind);
  if (kinds.size === 1) {
    if (has("yes")) return `allowed on ${place}`;
    if (has("no")) return `not allowed on ${place}`;
    if (has("conditional")) return `conditional on ${place}`;
    if (has("default")) return `${place} follow default state law`;
    return `${place} have a qualified rule; read it below`;
  }
  if (has("yes") && has("no")) {
    return `${place} do not all say the same thing; read them below`;
  }
  if (has("yes")) return `allowed on some ${place}, with conditions on others`;
  if (has("no") && has("default") && kinds.size === 2) {
    return `not allowed on some ${place}; others follow default state law`;
  }
  if (has("no")) return `not allowed on some ${place}, with conditions on others`;
  return `${place} rules differ; read them below`;
}

function joinLocs(rules) {
  const locs = [];
  for (const rule of rules) {
    const loc = String(rule.location_type || "").replace(/\s+/g, " ").trim();
    if (loc && !locs.includes(loc)) locs.push(loc);
  }
  if (locs.length <= 1) return locs[0] || "these places";
  if (locs.length === 2) return `${locs[0]} and ${locs[1]}`;
  return `${locs.slice(0, -1).join(", ")}, and ${locs.at(-1)}`;
}

function classSetLabel(rule) {
  const ids = mapClasses(rule.applies_to).ids;
  const names = ids.map((id) => `Class ${id}`);
  let list = "another class";
  if (names.length === 1) list = names[0];
  else if (names.length === 2) list = `${names[0]} and ${names[1]}`;
  else if (names.length > 2) list = `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;
  return ids.length === 1 ? `${list} only` : list;
}

function sentence(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function splitText(included, missed, kind) {
  const where = joinLocs(included);
  let lead = `this class has a qualified rule at ${where}`;
  if (kind === "default") lead = `default state law covers ${where}`;
  else if (kind === "yes") lead = `this class is allowed at ${where}`;
  else if (kind === "conditional") lead = `this class is conditional at ${where}`;
  const rest = missed.map((rule) => {
    const loc = String(rule.location_type || "another place").replace(/\s+/g, " ").trim();
    return sentence(`${loc} are ${classSetLabel(rule)}`);
  });
  return `${lead}. Other places on this page: ${rest.join(". ")}`;
}

function dnrClassTwoMotorOff(contextRules) {
  return (contextRules || []).some((rule) => /class\s*2 motor off/i.test(String(rule.conditions || "")));
}

function missedIn(rules, bucket, classId) {
  return rules.filter((rule) => {
    if (!inBucket(rule, bucket)) return false;
    const mapped = mapClasses(rule.applies_to);
    if (!mapped.confident || mapped.ids.includes(classId)) return false;
    const kind = verdict(rule.allowed);
    // A ban aimed at other classes does not limit this class.
    return isDecisive(kind) && kind !== "no";
  });
}

/**
 * One class summary. `split` is true when one verdict does not cover every
 * place in a bucket, because other rules name a different class set.
 */
export function describeClass(classId, localRules, contextRules = [], options = {}) {
  const rules = (localRules || []).filter(drivesClassAnswer);
  const label = classId === "unsure" ? "Not sure" : `Class ${classId}`;
  if (classId === "unsure") {
    return {
      line: `${label}: every local rule is listed below, including rules that do not name a class.`,
      kinds: new Set(),
      split: false,
    };
  }
  const wanted = Number(classId);
  const applicable = rules.filter((rule) => mapClasses(rule.applies_to).ids.includes(wanted));
  const decisive = applicable.filter((rule) => isDecisive(verdictForClass(rule, wanted)));
  const kinds = new Set(decisive.map((rule) => verdictForClass(rule, wanted)));
  const hasAllowance = decisive.some((rule) => isRidingAllowance(rule, wanted));
  const unit = String(options.unit || "County").toLowerCase();
  if (!decisive.length) {
    return {
      line: `${label}: no clear ${unit} yes or no was found. Read the rules below.`,
      kinds,
      split: false,
      hasAllowance: false,
    };
  }

  let split = false;
  const bucketText = (bucket, place) => {
    const rows = decisive.filter((rule) => inBucket(rule, bucket));
    if (!rows.length) return "";
    const rowKinds = new Set(rows.map((rule) => verdictForClass(rule, wanted)));
    const missed = missedIn(rules, bucket, wanted);
    const only = rowKinds.size === 1 ? [...rowKinds][0] : "";
    if (only && only !== "no" && missed.length) {
      split = true;
      let text = splitText(rows, missed, only);
      if (bucket === "trail" && only === "default" && wanted === 2 && dnrClassTwoMotorOff(contextRules)) {
        text = `${text}. DNR land is Class 2 with the motor off`;
      }
      return text;
    }
    return phrase(rows, place, wanted);
  };

  const roadRules = decisive.filter((rule) => inBucket(rule, "road"));
  const bits = [
    bucketText("road", roadPlace(roadRules, options.unit)),
    bucketText("trail", "trails and parks"),
    bucketText("other", "other local places"),
  ].filter(Boolean);
  const hasRoad = decisive.some((rule) => inBucket(rule, "road"));
  const hasTrail = decisive.some((rule) => inBucket(rule, "trail"));
  if (!hasRoad && hasTrail && !options.trailPage) bits.push(`no separate ${unit} road rule was found`);
  return { line: `${label}: ${bits.join("; ")}.`, kinds, split, hasAllowance };
}

export function answerLine(classId, localRules, contextRules = []) {
  return describeClass(classId, localRules, contextRules).line;
}
