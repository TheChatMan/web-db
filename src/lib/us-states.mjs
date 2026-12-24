import theme from "../../design/states.json" with { type: "json" };
import { liveStates } from "./states.mjs";

export const STATE_GRID = [
  ["AK", "Alaska", 0, 0],
  ["ME", "Maine", 10, 0],
  ["WI", "Wisconsin", 5, 1],
  ["VT", "Vermont", 9, 1],
  ["NH", "New Hampshire", 10, 1],
  ["WA", "Washington", 0, 2],
  ["ID", "Idaho", 1, 2],
  ["MT", "Montana", 2, 2],
  ["ND", "North Dakota", 3, 2],
  ["MN", "Minnesota", 4, 2],
  ["IL", "Illinois", 5, 2],
  ["MI", "Michigan", 6, 2],
  ["NY", "New York", 8, 2],
  ["MA", "Massachusetts", 9, 2],
  ["OR", "Oregon", 0, 3],
  ["NV", "Nevada", 1, 3],
  ["WY", "Wyoming", 2, 3],
  ["SD", "South Dakota", 3, 3],
  ["IA", "Iowa", 4, 3],
  ["IN", "Indiana", 5, 3],
  ["OH", "Ohio", 6, 3],
  ["PA", "Pennsylvania", 7, 3],
  ["NJ", "New Jersey", 8, 3],
  ["CT", "Connecticut", 9, 3],
  ["RI", "Rhode Island", 10, 3],
  ["CA", "California", 0, 4],
  ["UT", "Utah", 1, 4],
  ["CO", "Colorado", 2, 4],
  ["NE", "Nebraska", 3, 4],
  ["MO", "Missouri", 4, 4],
  ["KY", "Kentucky", 5, 4],
  ["WV", "West Virginia", 6, 4],
  ["VA", "Virginia", 7, 4],
  ["MD", "Maryland", 8, 4],
  ["DE", "Delaware", 9, 4],
  ["AZ", "Arizona", 1, 5],
  ["NM", "New Mexico", 2, 5],
  ["KS", "Kansas", 3, 5],
  ["AR", "Arkansas", 4, 5],
  ["TN", "Tennessee", 5, 5],
  ["NC", "North Carolina", 6, 5],
  ["SC", "South Carolina", 7, 5],
  ["OK", "Oklahoma", 3, 6],
  ["LA", "Louisiana", 4, 6],
  ["MS", "Mississippi", 5, 6],
  ["AL", "Alabama", 6, 6],
  ["GA", "Georgia", 7, 6],
  ["HI", "Hawaii", 0, 7],
  ["TX", "Texas", 3, 7],
  ["FL", "Florida", 8, 7],
];

const next = new Set((theme.next || []).map((code) => String(code).toUpperCase()));

export function gridStatus(postal) {
  const live = new Set(liveStates().map((state) => String(state.code).toUpperCase()));
  if (live.has(String(postal || "").toUpperCase())) return "live";
  if (next.has(postal)) return "next";
  return "planned";
}

export function liveHref(postal) {
  const code = String(postal || "").toLowerCase();
  return liveStates().some((state) => state.code === code) ? `/${code}/` : "";
}

export function statusPhrase(status) {
  if (status === "live") return "live";
  if (status === "next") return "next up";
  return "planned";
}
