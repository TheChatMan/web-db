import { mapClasses } from "./classes.mjs";
import { isDecisive, verdict } from "./status.mjs";

const ROAD = /road|highway|street|roadway/i;
const TRAIL = /trail|park|forest|bike|bikeway|path|recreation/i;

function places(rule) {
  const loc = String(rule.location_type || "");
  const road = ROAD.test(loc);
  const trail = TRAIL.test(loc);
  return { road, trail, other: !road && !trail };
}

function roadPlace(rules) {
  const levels = new Set(rules.map((rule) => rule.jurisdiction_level));
  if (levels.size === 1 && levels.has("County")) return "county roads";
  if (levels.size === 1 && levels.has("Municipality")) return "city streets";
  return "roads and streets";
}

function phrase(rules, place) {
  const kinds = new Set(
    rules
      .map((rule) => verdict(rule.allowed))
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
  if (has("no")) return `not allowed on some ${place}, with conditions on others`;
  return `${place} rules differ; read them below`;
}

export function answerLine(classId, localRules) {
  const label = classId === "unsure" ? "Not sure" : `Class ${classId}`;
  if (classId === "unsure") {
    return `${label}: every local rule is listed below, including rules that do not name a class.`;
  }
  const wanted = Number(classId);
  const applicable = localRules.filter((rule) => mapClasses(rule.applies_to).ids.includes(wanted));
  const decisive = applicable.filter((rule) => isDecisive(verdict(rule.allowed)));
  if (!decisive.length) {
    return `${label}: no clear county yes or no is in this snapshot. Read the rules below.`;
  }
  const roadRules = decisive.filter((rule) => places(rule).road);
  const bits = [
    phrase(roadRules, roadPlace(roadRules)),
    phrase(decisive.filter((rule) => places(rule).trail), "trails and parks"),
    phrase(decisive.filter((rule) => places(rule).other), "other local places"),
  ].filter(Boolean);
  const hasRoad = decisive.some((rule) => places(rule).road);
  const hasTrail = decisive.some((rule) => places(rule).trail);
  if (!hasRoad && hasTrail) bits.push("no separate county road rule is in this snapshot");
  return `${label}: ${bits.join("; ")}.`;
}
