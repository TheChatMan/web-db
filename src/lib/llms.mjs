import { CLASS_2_STATUTE } from "./class-copy.mjs";
import { DISCLAIMER, SCOPE } from "./copy.mjs";
import { counties } from "./data.mjs";
import { absUrl, countyHref, parkHref, trailHref } from "./paths.mjs";
import { countyModel, snapshotDate, trailModel, verifiedTotals } from "./place.mjs";
import { isPendingStatus, slugify } from "./rules.mjs";
import { PARK_HUBS, hubRecords, segmentLabel, trailRecords } from "./trails.mjs";

const CLASS_LINES = [
  "Class 1: the motor assists only while you pedal, and it stops assisting at 20 mph.",
  CLASS_2_STATUTE,
  "Class 3: the motor assists only while you pedal, and it stops assisting at 28 mph. Riders under 16 may not operate one. A Class 3 bike needs a speedometer.",
];

function countyRows() {
  return [...counties].sort((a, b) => a.county_name.localeCompare(b.county_name));
}

function verifiedCountyLines() {
  return countyRows()
    .filter((county) => !isPendingStatus(county.research_status))
    .map((county) => {
      const view = countyModel(county);
      const date = view.verified || "date not listed";
      return `- [${county.county_name}](${absUrl(countyHref(view.slug))}): verified ${date}`;
    });
}

function pendingCountyLines() {
  return countyRows()
    .filter((county) => isPendingStatus(county.research_status))
    .map((county) => `- [${county.county_name}](${absUrl(countyHref(slugify(county.county_name)))}): pending verification`);
}

function trailLines() {
  return trailRecords().map((record) => {
    const view = trailModel(record);
    const date = view.verified || record.rule.last_verified_date || "date not listed";
    return `- [${segmentLabel(record.rule)}](${absUrl(trailHref(record.slug))}): verified ${date}`;
  });
}

function parkLines() {
  return PARK_HUBS.map((hub) => {
    const dates = hubRecords(hub)
      .map((record) => trailModel(record).verified)
      .filter(Boolean)
      .sort();
    const date = dates.at(-1) || "date not listed";
    return `- [${hub.title} segments](${absUrl(parkHref(hub.slug))}): verified ${date}`;
  });
}

function header() {
  const totals = verifiedTotals();
  const updated = snapshotDate();
  return [
    "# US eBike Database",
    "",
    "> Free lookup of Wisconsin e-bike rules for Class 1, Class 2 and Class 3 e-bikes, by county, state trail and state park. Each rule carries its citation, a link to the source, and the date it was last checked. A Chatman.Solutions project run by Jameson Chatman.",
    "",
    `Scope: ${SCOPE}`,
    "",
    DISCLAIMER,
    "",
    `Wisconsin coverage: ${totals.verified} of ${totals.total} counties are verified. Data last updated ${updated}.`,
    "",
    "## State law summary",
    "",
    "These rules come from Wisconsin statutes and Wisconsin DNR pages. They are the baseline under county ordinances.",
    "Wisconsin defines three classes in Wis. Stat. 340.01(15ph). An electric bicycle has fully operative pedals and a motor of 750 watts or less.",
    ...CLASS_LINES.map((line) => `- ${line}`),
    "",
    `State and DNR rules: ${absUrl("/wi/state-law/")}`,
    "",
    "## Start here",
    "",
    `- [Home](${absUrl("/")}): search a trail or county and pick an e-bike class.`,
    `- [Wisconsin e-bike map](${absUrl("/wi/")}): every Wisconsin county, with verified and pending status.`,
    `- [Wisconsin statute and DNR rules](${absUrl("/wi/state-law/")}): the state and DNR baseline, including the state trail list.`,
    `- [Rules export](${absUrl("/data/wi-rules.json")}): machine-readable Wisconsin rules built from the site data.`,
    "",
    "## How the data is kept",
    "",
    `- [How we verify](${absUrl("/how-we-verify/")}): how each rule is checked against statutes, ordinances, DNR pages and written county statements.`,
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

export function llmsTxt() {
  return [
    ...header(),
    "## Verified counties",
    "",
    ...verifiedCountyLines(),
    "",
    "## Pending counties",
    "",
    ...pendingCountyLines(),
    "",
    "## State trails",
    "",
    ...trailLines(),
    "",
    "## Trail segment pages",
    "",
    ...parkLines(),
    "",
    "## Optional",
    "",
    `- Full URL list: ${absUrl("/sitemap.xml")}`,
    `- Full text: ${absUrl("/llms-full.txt")}`,
    "",
  ].join("\n");
}

export function llmsFullTxt() {
  const countyBlocks = countyRows()
    .filter((county) => !isPendingStatus(county.research_status))
    .flatMap((county) => {
      const view = countyModel(county);
      const date = view.verified || "date not listed";
      return [
        `### ${county.county_name}`,
        "",
        `${absUrl(countyHref(view.slug))}`,
        `Verified ${date}. ${view.overall.label}.`,
        ...view.classes.map((item) => `- ${item.line}`),
        "",
      ];
    });
  const pendingBlocks = countyRows()
    .filter((county) => isPendingStatus(county.research_status))
    .flatMap((county) => [
      `### ${county.county_name}`,
      "",
      `${absUrl(countyHref(slugify(county.county_name)))}`,
      "Pending verification. This county is still being checked. No county answer is shown.",
      "",
    ]);
  const trailBlocks = trailRecords().flatMap((record) => {
    const view = trailModel(record);
    const date = view.verified || record.rule.last_verified_date || "date not listed";
    return [
      `### ${segmentLabel(record.rule)}`,
      "",
      `${absUrl(trailHref(record.slug))}`,
      `Verified ${date}. ${view.overall.label}.`,
      ...view.classes.map((item) => `- Class ${item.classId}: ${item.headline}. ${item.detail}`),
      "",
    ];
  });
  return [
    ...header(),
    "## Verified counties",
    "",
    ...countyBlocks,
    "## Pending counties",
    "",
    ...pendingBlocks,
    "## State trails",
    "",
    ...trailBlocks,
    "## Trail segment pages",
    "",
    ...parkLines(),
    "",
    `- [How we verify](${absUrl("/how-we-verify/")})`,
    `- [Sources](${absUrl("/sources/")})`,
    `- Full URL list: ${absUrl("/sitemap.xml")}`,
    "",
  ].join("\n");
}
