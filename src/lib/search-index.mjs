import { stateData } from "./data.mjs";
import { countyHref, parkHref, trailHref } from "./paths.mjs";
import { shortName, slugify } from "./rules.mjs";
import { extraSearchRows, searchTermsForPage } from "./trail-rules.mjs";
import { parkHubs, segmentLabel, trailRecords } from "./trails.mjs";

export function searchRows(code) {
  const { state, counties } = stateData(code);
  const countyRows = counties.map((county) => [
    county.county_name,
    countyHref(slugify(county.county_name, state.jurisdiction_unit), undefined, state.code),
    "c",
    `${shortName(county.county_name, state.jurisdiction_unit)} ${county.county_seat}`.toLowerCase(),
  ]);
  const trailRows = trailRecords(state.code).map((trail) => {
    const label = segmentLabel(trail.rule, state.code);
    const extra = searchTermsForPage(trail.rule.rule_id, state.code);
    return [label, trailHref(trail.slug, undefined, state.code), "t", `${label} ${trail.name} ${extra}`.toLowerCase()];
  });
  const parkRows = parkHubs(state.code).map((hub) => [hub.title, parkHref(hub.slug, state.code), "p", hub.title.toLowerCase()]);
  return [
    ...countyRows,
    ...trailRows,
    ...parkRows,
    ...extraSearchRows([...countyRows, ...trailRows, ...parkRows].map((row) => row[0]), state.code),
  ];
}
