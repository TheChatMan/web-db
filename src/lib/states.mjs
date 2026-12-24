import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

function findRoot() {
  let dir = process.cwd();
  for (let i = 0; i < 8; i += 1) {
    if (existsSync(join(dir, "data", "states.json"))) return dir;
    dir = join(dir, "..");
  }
  throw new Error("data/states.json not found");
}

const root = findRoot();
export const DATA_ROOT = join(root, "data");

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

const registry = readJson(join(DATA_ROOT, "states.json"));

export function allStates() {
  return registry.states || [];
}

export function liveStates() {
  return allStates().filter((state) => state.status === "live");
}

export function stateByCode(code) {
  const key = String(code || "").trim().toLowerCase();
  return allStates().find((state) => state.code === key) || null;
}

export function defaultState() {
  const live = liveStates();
  if (!live.length) throw new Error("no live state in data/states.json");
  return live[0];
}

export function isLiveState(code) {
  const state = stateByCode(code);
  return Boolean(state && state.status === "live");
}

export function stateDir(code) {
  return join(DATA_ROOT, "states", String(code || "").trim().toLowerCase());
}

export function liveStateCodes() {
  return liveStates().map((state) => state.code);
}

export const JURISDICTION_UNITS = ["County", "Borough", "Parish"];

const UNIT_PLURALS = {
  County: "Counties",
  Borough: "Boroughs",
  Parish: "Parishes",
};

export function isJurisdictionUnit(unit) {
  return JURISDICTION_UNITS.includes(unit);
}

export function unitPlural(unit, lower = false) {
  const plural = UNIT_PLURALS[unit] || `${unit}s`;
  return lower ? plural.toLowerCase() : plural;
}

export function sharedLiveUnit() {
  const units = [...new Set(liveStates().map((state) => state.jurisdiction_unit))];
  return units.length === 1 && isJurisdictionUnit(units[0]) ? units[0] : "";
}

export function liveUnitLabel(plural = false, lower = false) {
  const unit = sharedLiveUnit();
  if (!unit) {
    const word = plural ? "Places" : "Place";
    return lower ? word.toLowerCase() : word;
  }
  const word = plural ? unitPlural(unit) : unit;
  return lower ? word.toLowerCase() : word;
}
