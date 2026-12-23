import assert from "node:assert/strict";
import test from "node:test";
import { counties, rules, sources, changelog } from "../src/lib/data.mjs";
import { countyModel } from "../src/lib/place.mjs";
import { ON_FILE, showsCheckedBadge, sourceMode } from "../src/lib/rules.mjs";

function ruleById(id) {
  return rules.find((rule) => rule.rule_id === id);
}

function sourceByUrl(url) {
  return sources.find((source) => source.url === url);
}

function classes(name) {
  const county = counties.find((item) => item.county_name === name);
  return countyModel(county).classes;
}

test("Milwaukee headlines follow the Whitefish Bay sidewalk ban", () => {
  for (const banner of classes("Milwaukee County")) {
    assert.equal(banner.headline, "No");
    assert.equal(banner.key, "no");
    assert.match(banner.line, /conditional on trails and parks/);
    assert.match(banner.line, /not allowed on other local places/);
  }
});

test("Brown class 2 does not treat every trail as default state law", () => {
  const two = classes("Brown County")[1];
  assert.equal(two.headline, "Mixed");
  assert.doesNotMatch(two.line, /trails and parks follow default state law/);
  assert.match(two.line, /Class 1 only/);
  assert.match(two.line, /Class 1 and Class 3/);
  assert.match(two.line, /DNR land is Class 2 with the motor off/);
  assert.match(two.line, /default state law covers/);
});

test("Waukesha classes 2 and 3 are Mixed with the city ordinance", () => {
  const [one, two, three] = classes("Waukesha County");
  assert.equal(one.headline, "Yes, with limits");
  assert.equal(two.headline, "Mixed");
  assert.equal(two.key, "cond");
  assert.equal(three.headline, "Mixed");
  assert.equal(three.key, "cond");
});

test("St. Croix class 3 is No", () => {
  assert.equal(classes("St. Croix County")[2].headline, "No");
});

test("Bayfield classes 2 and 3 are Mixed", () => {
  const [one, two, three] = classes("Bayfield County");
  assert.equal(one.headline, "Yes, with limits");
  assert.equal(two.headline, "Mixed");
  assert.equal(three.headline, "Mixed");
});

test("Calumet is Mixed for every class", () => {
  for (const banner of classes("Calumet County")) {
    assert.equal(banner.headline, "Mixed");
  }
});

test("Pierce, Polk, and Monroe have no clear local yes or no", () => {
  for (const name of ["Pierce County", "Polk County", "Monroe County"]) {
    for (const banner of classes(name)) {
      assert.equal(banner.headline, "No clear local yes or no");
    }
  }
});

test("Kenosha class 2 has no clear local yes or no", () => {
  const [one, two, three] = classes("Kenosha County");
  assert.equal(one.headline, "Yes, with limits");
  assert.equal(two.headline, "No clear local yes or no");
  assert.equal(three.headline, "Yes, with limits");
});

test("Vernon is mixed when parks allow the class", () => {
  const [one, two, three] = classes("Vernon County");
  assert.equal(one.headline, "Mixed");
  assert.notEqual(one.key, "no");
  assert.equal(three.headline, "Mixed");
  assert.notEqual(three.key, "no");
  assert.match(one.line, /not allowed on some trails and parks, with conditions on others/);
  assert.equal(two.headline, "No");
  assert.equal(two.key, "no");
  assert.match(two.line, /not allowed on trails and parks/);
});

test("WAL-004, BUR-002, and POL-003 match the 2026-12-09 sheet", () => {
  const wal = ruleById("WAL-004");
  const bur = ruleById("BUR-002");
  const pol = ruleById("POL-003");
  const walMinutes = "https://www.co.walworth.wi.us/AgendaCenter/ViewFile/Minutes/_10192026-2413";
  const walEarlier = "https://www.co.walworth.wi.us/AgendaCenter/ViewFile/Minutes/_07202026-2411";
  const parkRules = "https://www.burnettcountywi.gov/200/Park-Rules-and-Regulations";
  const polkCode = "https://library.municode.com/wi/polk_county/codes/code_of_ordinances?nodeId=COOR_CH26PARE_ARTIIIPAUSRE_S26-49USRE";
  const polkForest = "https://www.polkcountywi.gov/government/divisions_and_departments/environmental_services_division/forestry/forestry.php";

  assert.equal(wal.applies_to, "Class 1, Class 2, Class 3");
  assert.equal(wal.location_type, "county parks and trails");
  assert.equal(wal.allowed, "N/A (no e-bike-specific ordinance)");
  assert.equal(wal.conditions, "");
  assert.equal(wal.effective_date, "");
  assert.equal(wal.last_verified_date, "2026-12-09");
  assert.equal(wal.needs_verification, undefined);
  assert.equal(wal.source_url, walMinutes);
  assert.match(wal.rule_summary, /on 2026-07-20 it asked for an e-bike ordinance to be drafted/);
  assert.match(wal.rule_summary, /on 2026-10-19 it deferred action until the State provides further direction/);
  assert.equal(
    wal.citation,
    "Walworth Co. Public Works Committee minutes 2026-10-19 (item 8a) and 2026-07-20 (item 9b); Walworth Co. Code of Ordinances (Municode, codified through Ord. 1402-05/26) has no e-bike text; no e-bike ordinance adopted",
  );
  assert.equal(showsCheckedBadge(wal), true);
  assert.equal(sourceMode(wal).type, "link");
  assert.equal(ON_FILE.has("WAL-004"), false);
  assert.equal(sourceByUrl(walMinutes).type, "official county committee minutes");
  assert.equal(sourceByUrl(walEarlier).type, "official county committee minutes");
  assert.equal(sourceByUrl(walEarlier).url, walEarlier);

  assert.equal(bur.applies_to, "all (not named)");
  assert.equal(bur.location_type, "county park (Class 1 recreation areas)");
  assert.equal(bur.allowed, "Unknown");
  assert.equal(bur.conditions, "");
  assert.equal(bur.effective_date, "");
  assert.equal(bur.last_verified_date, "2026-12-09");
  assert.equal(bur.needs_verification, true);
  assert.equal(bur.source_url, parkRules);
  assert.match(bur.rule_summary, /licensed street legal vehicles/);
  assert.match(bur.rule_summary, /UNVERIFIED as ordinance text/);
  assert.match(bur.citation, /official agency page/);
  assert.match(bur.citation, /licensed street-legal vehicles/);
  assert.equal(showsCheckedBadge(bur), false);
  assert.equal(sourceByUrl(parkRules).type, "official agency page");
  assert.equal(
    sourceByUrl("https://library.municode.com/wi/burnett_county/codes/code_of_ordinances?nodeId=CD_ORD_CH38PAREFO_ARTIIREAR_S38-21CL1REARRU").type,
    "County ordinance / code",
  );

  assert.equal(pol.applies_to, "all vehicles (e-bikes not named)");
  assert.equal(pol.location_type, "county parks; county forest roads and trails");
  assert.equal(pol.allowed, "Unknown (speed limits only; e-bikes not named)");
  assert.equal(pol.conditions, "15 mph in parks unless posted; 25 mph on forest roads/trails");
  assert.equal(pol.citation, "Polk Co. Code ss. 26-49(15), 26-27(d)(7)");
  assert.equal(pol.effective_date, "2021-08-17");
  assert.equal(pol.last_verified_date, "2026-12-09");
  assert.equal(pol.needs_verification, undefined);
  assert.equal(pol.source_url, polkCode);
  assert.match(pol.rule_summary, /s\. 26-49\(15\): "No person shall operate any vehicle in a county park in excess of 15 miles per hour unless otherwise posted\."/);
  assert.match(pol.rule_summary, /s\. 26-27\(d\)\(7\): "The speed limit on all designated county forest roads and trails is 25 mph\."/);
  assert.equal(showsCheckedBadge(pol), true);
  assert.equal(sourceByUrl(polkCode).type, "ordinance (codified)");
  assert.equal(sourceByUrl(polkForest).type, "county corroboration");

  const entry = changelog.find((row) => row.date === "2026-12-09" && row.rule_id === "WAL-004; BUR-002; POL-003");
  assert.ok(entry);
  assert.match(entry.change, /WAL-004/);
  assert.match(entry.change, /BUR-002/);
  assert.match(entry.change, /POL-003/);
});
