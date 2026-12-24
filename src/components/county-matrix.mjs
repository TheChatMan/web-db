import { classBanner } from "../lib/banner.mjs";
import { mapClasses } from "../lib/classes.mjs";
import { drivesClassAnswer } from "../lib/answers.mjs";
import { GROUP_ORDER, groupName, sourceMode } from "../lib/rules.mjs";

/**
 * Glance cells for one county page.
 * Roads and Trails/parks use location_type with the same tests as places() in answers.mjs.
 * The words are classBanner headlines. A bucket with no record is "Pending verification".
 * County and DNR headlines that clash become "Mixed" in those columns.
 * Notes quotes conditions. No records, or no conditions text, is "Pending verification".
 * One distinct conditions value is that text, clipped near 60 characters.
 * More than one is "Varies by location (N rules)" and links to the rule list.
 * A county/DNR clash prefixes "Check both: ".
 */

const ROAD = /(?<!off-)road|highway|street|roadway/i;
const TRAIL = /trail|park|forest|bike|bikeway|path|recreation/i;
const PENDING = { text: "Pending verification", key: "pend" };
const MIXED = { text: "Mixed", key: "cond" };
const SOFT = new Set(["No clear local yes or no", "Read the rules"]);
const ALLOW = new Set(["Yes", "Yes, with limits", "State law applies", "See the conditions"]);

function forClass(rules, classId) {
  const id = Number(classId);
  return rules.filter((rule) => drivesClassAnswer(rule) && mapClasses(rule.applies_to).ids.includes(id));
}

function inBucket(rule, bucket) {
  const loc = String(rule.location_type || "");
  if (bucket === "road") return ROAD.test(loc);
  return TRAIL.test(loc);
}

function splitSides(rules, place) {
  const county = [];
  const dnr = [];
  const state = [];
  for (const rule of rules) {
    const group = groupName(rule, place);
    if (group === "DNR" || group === "Agency") dnr.push(rule);
    else if (group === "State") state.push(rule);
    else if (group !== "Municipality") county.push(rule);
  }
  return [county, dnr, state];
}

function fromBanner(rules, classId) {
  const banner = classBanner(String(classId), rules, false, []);
  return { text: banner.headline, key: banner.key };
}

function reconcile(parts, classId) {
  const union = parts.flat();
  if (!union.length) return PENDING;
  const labels = [];
  for (const rows of parts) {
    if (!rows.length) continue;
    const text = classBanner(String(classId), rows, false, []).headline;
    if (!SOFT.has(text)) labels.push(text);
  }
  const unique = [...new Set(labels)];
  if (unique.length > 1) {
    const hasNo = unique.includes("No");
    const hasMixed = unique.includes("Mixed");
    const hasAllow = unique.some((label) => ALLOW.has(label));
    if ((hasNo && (hasAllow || hasMixed)) || hasMixed) return MIXED;
  }
  return fromBanner(union, classId);
}

function clipCondition(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (text.length <= 60) return text;
  const slice = text.slice(0, 60);
  const cut = slice.lastIndexOf(" ");
  const base = (cut >= 40 ? slice.slice(0, cut) : slice).replace(/[.,;:]+$/, "").trimEnd();
  return `${base}...`;
}

function countyDnrClash(local, dnr, classId) {
  if (!local.length || !dnr.length) return false;
  const countyH = classBanner(String(classId), local, false, []).headline;
  const dnrH = classBanner(String(classId), dnr, false, []).headline;
  if (!countyH || !dnrH || SOFT.has(countyH) || SOFT.has(dnrH) || countyH === dnrH) return false;
  return reconcile([local, dnr], classId).text === "Mixed";
}

function notesFor(rows, classId, place) {
  const local = rows.filter((rule) => {
    const group = groupName(rule, place);
    return group !== "DNR" && group !== "Agency" && group !== "State" && group !== "Municipality";
  });
  const dnr = rows.filter((rule) => groupName(rule, place) === "DNR");
  const scoped = [...local, ...dnr];
  if (!scoped.length) return { text: PENDING.text, key: "pend", href: "", title: "" };
  const values = [];
  for (const rule of scoped) {
    const text = String(rule.conditions || "").replace(/\s+/g, " ").trim();
    if (text && !values.includes(text)) values.push(text);
  }
  let body = PENDING.text;
  let href = "";
  let title = "";
  if (values.length === 1) {
    title = values[0];
    body = clipCondition(values[0]);
    if (body === title) title = "";
  } else if (values.length > 1) {
    body = `Varies by location (${scoped.length} rules)`;
    href = "#the-rules";
  }
  const clash = countyDnrClash(local, dnr, classId);
  const text = clash && body !== PENDING.text ? `Check both: ${body}` : body;
  let key = "note";
  if (text === PENDING.text) key = "pend";
  else if (clash) key = "cond";
  return { text, key, href, title };
}

export function countyMatrix(model, place) {
  const shown = Object.values(model.groups).flat();
  return ["1", "2", "3"].map((classId) => {
    if (model.pending) {
      return {
        classId,
        roads: PENDING,
        trails: PENDING,
        notes: { text: PENDING.text, key: "pend", href: "", title: "" },
      };
    }
    const rows = forClass(shown, classId);
    const bucket = (name) => reconcile(splitSides(rows.filter((rule) => inBucket(rule, name)), place), classId);
    return {
      classId,
      roads: bucket("road"),
      trails: bucket("trail"),
      notes: notesFor(rows, classId, place),
    };
  });
}

export function sheetSources(model, catalog) {
  const byUrl = new Map();
  for (const item of catalog || []) {
    const url = String(item.url || "").trim();
    if (url && !byUrl.has(url)) byUrl.set(url, String(item.source_name || "").trim());
  }
  const seen = new Set();
  const out = [];
  for (const group of GROUP_ORDER) {
    for (const rule of model.groups[group] || []) {
      const mode = sourceMode(rule);
      const key = mode.type === "onfile" ? `onfile:${rule.rule_id}` : mode.url;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (mode.type === "onfile") {
        out.push({ name: "Source: written statement from county staff, on file" });
        continue;
      }
      if (mode.type !== "link") continue;
      out.push({ name: byUrl.get(mode.url) || `Read source for ${rule.rule_id}`, href: mode.url });
    }
  }
  return out;
}
