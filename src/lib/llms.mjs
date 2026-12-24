import { CLASS_2_STATUTE } from "./class-copy.mjs";
import { DISCLAIMER, SCOPE } from "./copy.mjs";
import { stateData } from "./data.mjs";
import { absUrl, countyHref, parkHref, stateHref, stateLawHref, trailHref } from "./paths.mjs";
import { countyModel, snapshotDate, trailModel, verifiedTotals } from "./place.mjs";
import { defaultState, liveStates, liveUnitLabel, unitPlural } from "./states.mjs";
import { isPendingStatus, slugify } from "./rules.mjs";
import { hubRecords, parkHubs, segmentLabel, trailRecords } from "./trails.mjs";

const CLASS_LINES = [
  "Class 1: the motor assists only while you pedal, and it stops assisting at 20 mph.",
  CLASS_2_STATUTE,
  "Class 3: the motor assists only while you pedal, and it stops assisting at 28 mph. Riders under 16 may not operate one. A Class 3 bike needs a speedometer.",
];

function countyRows(code) {
  return [...stateData(code).counties].sort((a, b) => a.county_name.localeCompare(b.county_name));
}

function verifiedCountyLines(code) {
  const state = stateData(code).state;
  return countyRows(code)
    .filter((county) => !isPendingStatus(county.research_status))
    .map((county) => {
      const view = countyModel(county, code);
      const date = view.verified || "date not listed";
      return `- [${county.county_name}](${absUrl(countyHref(view.slug, undefined, state.code))}): verified ${date}`;
    });
}

function pendingCountyLines(code) {
  const state = stateData(code).state;
  return countyRows(code)
    .filter((county) => isPendingStatus(county.research_status))
    .map((county) => `- [${county.county_name}](${absUrl(countyHref(slugify(county.county_name, state.jurisdiction_unit), undefined, state.code))}): pending verification`);
}

function trailLines(code) {
  const state = stateData(code).state;
  return trailRecords(code).map((record) => {
    const view = trailModel(record);
    const date = view.verified || record.rule.last_verified_date || "date not listed";
    return `- [${segmentLabel(record.rule, code)}](${absUrl(trailHref(record.slug, undefined, state.code))}): verified ${date}`;
  });
}

function parkLines(code) {
  const state = stateData(code).state;
  return parkHubs(code).map((hub) => {
    const dates = hubRecords(hub, code)
      .map((record) => trailModel(record).verified)
      .filter(Boolean)
      .sort();
    const date = dates.at(-1) || "date not listed";
    return `- [${hub.title} segments](${absUrl(parkHref(hub.slug, state.code))}): verified ${date}`;
  });
}

function nationalHeader() {
  const live = liveStates();
  return [
    "# US eBike Database",
    "",
    `> Free lookup of e-bike rules for Class 1, Class 2 and Class 3 e-bikes, by state, ${liveUnitLabel(false, true)}, state trail and state park. Each rule carries its citation, a link to the source, and the date it was last checked. A Chatman.Solutions project run by Jameson Chatman.`,
    "",
    `Scope: ${live.map((state) => state.scope || SCOPE).join(" ")}`,
    "",
    DISCLAIMER,
    "",
    `Live states: ${live.map((state) => state.name).join(", ")}.`,
    "",
    "## Live states",
    "",
    ...live.flatMap((state) => [
      `- [${state.name} map](${absUrl(stateHref(state.code))})`,
      `- [${state.name} rules export](${absUrl(`/data/${state.code}-rules.json`)})`,
      `- [${state.name} llms](${absUrl(`/llms-${state.code}.txt`)})`,
    ]),
    "",
    "## How the data is kept",
    "",
    `- [How we verify](${absUrl("/how-we-verify/")}): how each rule is checked against statutes, ordinances, agency pages and written ${liveUnitLabel(false, true)} statements.`,
    `- [Sources](${absUrl("/sources/")}): the list of checked sources.`,
    `- [Changelog](${absUrl("/changelog/")}): dated record of changes.`,
    "",
    "## About and contact",
    "",
    `- [About](${absUrl("/about/")}): who runs the site and the disclosure.`,
    `- [Contact](${absUrl("/contact/")})`,
    `- [Report a change](${absUrl("/report-error/")})`,
    "",
    `- Full URL list: ${absUrl("/sitemap.xml")}`,
    `- Full text: ${absUrl("/llms-full.txt")}`,
    "",
  ].filter((line, index, rows) => line !== "" || rows[index - 1] !== "");
}

function stateHeader(code) {
  const { state } = stateData(code);
  const totals = verifiedTotals(code);
  const updated = snapshotDate(code);
  const unit = unitPlural(state.jurisdiction_unit, true);
  return [
    `# ${state.name} e-bike rules`,
    "",
    `> Free lookup of ${state.name} e-bike rules for Class 1, Class 2 and Class 3 e-bikes, by ${state.jurisdiction_unit.toLowerCase()}, state trail and state park. Each rule carries its citation, a link to the source, and the date it was last checked. A Chatman.Solutions project run by Jameson Chatman.`,
    "",
    `Scope: ${state.scope || SCOPE}`,
    "",
    DISCLAIMER,
    "",
    `${state.name} coverage: ${totals.verified} of ${totals.total} ${unit} are verified. Data last updated ${updated}.`,
    "",
    "## State law summary",
    "",
    `These rules come from ${state.name} statutes and ${state.state_agency_name} pages. They are the baseline under ${state.jurisdiction_unit.toLowerCase()} ordinances.`,
    `${state.name} class definitions are listed on the state law page.`,
    ...CLASS_LINES.map((line) => `- ${line}`),
    "",
    `State and ${state.agency_label} rules: ${absUrl(stateLawHref(state.code))}`,
    "",
    "## Start here",
    "",
    `- [Home](${absUrl("/")}): search a trail or ${state.jurisdiction_unit.toLowerCase()} and pick an e-bike class.`,
    `- [${state.name} e-bike map](${absUrl(stateHref(state.code))}): every ${state.name} ${state.jurisdiction_unit.toLowerCase()}, with verified and pending status.`,
    `- [${state.name} statute and ${state.agency_label} rules](${absUrl(stateLawHref(state.code))}): the state and ${state.agency_label} baseline, including the state trail list.`,
    `- [Rules export](${absUrl(`/data/${state.code}-rules.json`)}): machine-readable ${state.name} rules built from the site data.`,
    "",
    "## How the data is kept",
    "",
    `- [How we verify](${absUrl("/how-we-verify/")}): how each rule is checked against statutes, ordinances, ${state.agency_label} pages and written ${state.jurisdiction_unit.toLowerCase()} statements.`,
    `- [Sources](${absUrl("/sources/")}): the list of checked sources.`,
    `- [Changelog](${absUrl("/changelog/")}): dated record of changes.`,
    "",
    "## About and contact",
    "",
    `- [About](${absUrl("/about/")}): who runs the site and the disclosure.`,
    `- [Contact](${absUrl("/contact/")})`,
    `- [Report a change](${absUrl("/report-error/")})`,
    "",
  ];
}

export function llmsStateTxt(code = defaultState().code) {
  return [
    ...stateHeader(code),
    `## Verified ${unitPlural(stateData(code).state.jurisdiction_unit, true)}`,
    "",
    ...verifiedCountyLines(code),
    "",
    `## Pending ${unitPlural(stateData(code).state.jurisdiction_unit, true)}`,
    "",
    ...pendingCountyLines(code),
    "",
    "## State trails",
    "",
    ...trailLines(code),
    "",
    "## Trail segment pages",
    "",
    ...parkLines(code),
    "",
    "## Optional",
    "",
    `- Full URL list: ${absUrl("/sitemap.xml")}`,
    `- Full text: ${absUrl("/llms-full.txt")}`,
    "",
  ].join("\n");
}

export function llmsTxt() {
  return nationalHeader().join("\n");
}

export function llmsFullTxt() {
  return liveStates().map((state) => llmsStateFullTxt(state.code)).join("\n");
}

export function llmsStateFullTxt(code = defaultState().code) {
  const state = stateData(code).state;
  const countyBlocks = countyRows(code)
    .filter((county) => !isPendingStatus(county.research_status))
    .flatMap((county) => {
      const view = countyModel(county, code);
      const date = view.verified || "date not listed";
      return [
        `### ${county.county_name}`,
        "",
        `${absUrl(countyHref(view.slug, undefined, state.code))}`,
        `Verified ${date}. ${view.overall.label}.`,
        ...view.classes.map((item) => `- ${item.line}`),
        "",
      ];
    });
  const pendingBlocks = countyRows(code)
    .filter((county) => isPendingStatus(county.research_status))
    .flatMap((county) => [
      `### ${county.county_name}`,
      "",
      `${absUrl(countyHref(slugify(county.county_name, state.jurisdiction_unit), undefined, state.code))}`,
      `Pending verification. This ${state.jurisdiction_unit.toLowerCase()} is still being checked. No ${state.jurisdiction_unit.toLowerCase()} answer is shown.`,
      "",
    ]);
  const trailBlocks = trailRecords(code).flatMap((record) => {
    const view = trailModel(record);
    const date = view.verified || record.rule.last_verified_date || "date not listed";
    return [
      `### ${segmentLabel(record.rule, code)}`,
      "",
      `${absUrl(trailHref(record.slug, undefined, state.code))}`,
      `Verified ${date}. ${view.overall.label}.`,
      ...view.classes.map((item) => `- Class ${item.classId}: ${item.headline}. ${item.detail}`),
      "",
    ];
  });
  return [
    ...stateHeader(code),
    `## Verified ${unitPlural(state.jurisdiction_unit, true)}`,
    "",
    ...countyBlocks,
    `## Pending ${unitPlural(state.jurisdiction_unit, true)}`,
    "",
    ...pendingBlocks,
    "## State trails",
    "",
    ...trailBlocks,
    "## Trail segment pages",
    "",
    ...parkLines(code),
    "",
    `- [How we verify](${absUrl("/how-we-verify/")})`,
    `- [Sources](${absUrl("/sources/")})`,
    `- Full URL list: ${absUrl("/sitemap.xml")}`,
    "",
  ].join("\n");
}
