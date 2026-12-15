import { classBanner } from "../lib/banner.mjs";
import { mapClasses } from "../lib/classes.mjs";
import { drivesClassAnswer } from "../lib/answers.mjs";
import { GROUP_ORDER, groupName, sourceMode } from "../lib/rules.mjs";

/**
 * Glance cells for one county page.
 * Roads and Trails/parks use location_type with the same tests as places() in answers.mjs.
 * The words are classBanner headlines. A bucket with no record is "Pending verification".
 * County and DNR headlines that clash become "Mixed".
 * Notes stays "Pending verification" unless that clash is the note. conditions is not
 * collapsed into one cell, because a class usually has more than one conditions value.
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

function splitSides(rules) {
  const county = [];
  const dnr = [];
  const state = [];
  for (const rule of rules) {
    const group = groupName(rule);
    if (group === "DNR") dnr.push(rule);
    else if (group === "State") state.push(rule);
    else county.push(rule);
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

function notesFor(local, dnr, classId) {
  if (!local.length || !dnr.length) return PENDING;
  const countyH = classBanner(String(classId), local, false, []).headline;
  const dnrH = classBanner(String(classId), dnr, false, []).headline;
  if (!countyH || !dnrH || SOFT.has(countyH) || SOFT.has(dnrH) || countyH === dnrH) return PENDING;
  if (reconcile([local, dnr], classId).text === "Mixed") return MIXED;
  return PENDING;
}

export function countyMatrix(model) {
  const shown = Object.values(model.groups).flat();
  return ["1", "2", "3"].map((classId) => {
    if (model.pending) {
      return { classId, roads: PENDING, trails: PENDING, notes: PENDING };
    }
    const rows = forClass(shown, classId);
    const place = (bucket) => reconcile(splitSides(rows.filter((rule) => inBucket(rule, bucket))), classId);
    return {
      classId,
      roads: place("road"),
      trails: place("trail"),
      notes: notesFor(
        rows.filter((rule) => groupName(rule) !== "DNR" && groupName(rule) !== "State"),
        rows.filter((rule) => groupName(rule) === "DNR"),
        classId,
      ),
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
