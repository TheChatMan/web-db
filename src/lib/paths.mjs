import { defaultState, isLiveState, liveStates } from "./states.mjs";

export const SITE = "https://ebike.chatman.solutions";

function stateCode(state) {
  if (!state) return defaultState().code;
  if (typeof state === "string") return state.toLowerCase();
  return String(state.code || defaultState().code).toLowerCase();
}

export function stateHref(state) {
  return `/${stateCode(state)}/`;
}

export function stateLawHref(state) {
  return `/${stateCode(state)}/state-law/`;
}

export function ogImagePath(canonicalPath) {
  const path = String(canonicalPath || "/");
  if (path === "/") return "/og/home.png";
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 1 && isLiveState(parts[0])) return `/og/${parts[0]}.png`;
  if (parts[1] === "state-law" && isLiveState(parts[0])) return `/og/${parts[0]}/state-law.png`;
  if (isLiveState(parts[0])) return `/og/${parts[0]}.png`;
  return `/og${path.replace(/\/$/, "")}.png`;
}

export function countyHref(slug, classId, state) {
  const code = stateCode(state);
  if (classId) return `/${code}/${slug}/c${classId}/`;
  return `/${code}/${slug}/`;
}

export function trailHref(slug, classId, state) {
  const code = stateCode(state);
  if (classId) return `/${code}/trail/${slug}/c${classId}/`;
  return `/${code}/trail/${slug}/`;
}

export function parkHref(slug, state) {
  return `/${stateCode(state)}/park/${slug}/`;
}

export function absUrl(path) {
  return new URL(path, SITE).href;
}

export function liveStatePrefixes() {
  return liveStates().map((state) => `/${state.code}/`);
}
