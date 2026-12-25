import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { basisGroups, countyOverrideModel, extraSearchRows, tableLines, trailPageForRuleId, trailPageModel, trailRules } from "../src/lib/trail-rules.mjs";

function ids(model) {
  return model ? model.official.map((row) => row.trail_id) : [];
}

test("override boxes follow verified stricter or differs rows", () => {
  assert.deepEqual(ids(countyOverrideModel("Waukesha County")), ["TRL-0001", "TRL-0007"]);
  assert.deepEqual(ids(countyOverrideModel("Milwaukee County")), ["TRL-0008"]);
  assert.deepEqual(ids(countyOverrideModel("Sheboygan County")), ["TRL-0002"]);
  assert.deepEqual(ids(countyOverrideModel("Fond du Lac County")), ["TRL-0002"]);
  assert.deepEqual(ids(countyOverrideModel("Washington County")), ["TRL-0002"]);
  assert.equal(countyOverrideModel("Adams County"), null);
  assert.equal(countyOverrideModel("Dane County"), null);
  assert.equal(countyOverrideModel("Jefferson County"), null);
  assert.equal(countyOverrideModel("Walworth County"), null);
});

test("steward notes stay labeled and unverified rows stay hidden", () => {
  const waukesha = countyOverrideModel("Waukesha County");
  assert.deepEqual(waukesha.stewards.map((row) => row.trail_id), ["TRL-0003S"]);
  assert.equal(waukesha.official.some((row) => row.trail_id === "TRL-0003"), false);
  assert.equal(countyOverrideModel("Washington County").stewards.length, 0);
  assert.equal(countyOverrideModel("Milwaukee County").stewards.length, 0);
});

test("Emma Carlin and John Muir resolve to the Southern Unit page", () => {
  const page = trailPageForRuleId("DNR-T-068");
  assert.match(page.href, /kettle-moraine-state-forest-southern-unit/);
  const model = trailPageModel("DNR-T-068", page.name);
  assert.equal(model.aliasLine, "Includes Emma Carlin and John Muir trails.");
  assert.match(model.scope, /instead of the county rule/);
  assert.doesNotMatch(model.scope, /Jefferson|Walworth/);
  assert.equal(model.countyQuote, "");
  assert.match(model.supplements[0].quote, /state trail pass is required for riders 16 years of age and older/);
  const rows = extraSearchRows([]);
  for (const label of ["Emma Carlin", "John Muir"]) {
    const hit = rows.find((row) => row[0] === label);
    assert.equal(hit[1], page.href);
  }
});

test("reader lines use the table Yes or No and keep the raw row in the file", () => {
  const raw = readFileSync(new URL("../data/states/wi/trail-rules.json", import.meta.url), "utf8");
  assert.match(raw, /Kettle Moraine State Forest - Lapham Peak \| 5 \| -- \| No \|/);
  assert.match(raw, /Glacial Drumlin State Trail \| 52 \| \$ \| \.\.\. \| Yes \|/);
  const byId = Object.fromEntries(trailRules.map((row) => [row.trail_id, row]));
  assert.deepEqual(tableLines(byId["TRL-0001"]), ["DNR trail table: e-bikes allowed: No"]);
  assert.deepEqual(tableLines(byId["TRL-0002"]), ["DNR trail table: e-bikes allowed: No"]);
  assert.deepEqual(tableLines(byId["TRL-0007"]), ["DNR trail table: e-bikes allowed: Yes"]);
  assert.deepEqual(tableLines(byId["TRL-0008"]), ["DNR trail table: e-bikes allowed: Yes"]);
  assert.equal(byId["TRL-0007"].rule_summary, "Class 1 and Class 3: allowed with the motor on, 15 mph limit. Class 2: not listed by DNR.");
  assert.equal(byId["TRL-0008"].rule_summary, "Class 1 and Class 3 motor-on is allowed, with a 15 mph limit. Class 2: not listed by DNR.");
  const groups = basisGroups(countyOverrideModel("Waukesha County").official);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].rows.length, 1);
  assert.equal(groups[1].rows.length, 1);
  assert.notEqual(groups[0].basis, groups[1].basis);
});

test("DuPage keeps the forest preserve default and shows the County DOT trail note", () => {
  const model = countyOverrideModel("DuPage County", "il");
  assert.deepEqual(ids(model), ["TRL-IL-012"]);
  assert.match(model.official[0].rule_summary, /all classes of electric bicycles are currently allowed/);
  assert.match(model.official[0].quote, /All classes of electric bicycles are currently allowed/);
});

test("Oakland keeps the county parks default and shows the Paint Creek trail note", () => {
  const model = countyOverrideModel("Oakland County", "mi");
  assert.deepEqual(ids(model), ["TRL-MI-002"]);
  assert.match(model.official[0].rule_summary, /Class 1 and Class 2/);
  assert.match(model.official[0].quote, /Class 2 electric bicycle use for everyone/);
});

test("Goodhue stays pending and shows the Cannon Valley Class 1 and 2 trail note", () => {
  const model = countyOverrideModel("Goodhue County", "mn");
  assert.deepEqual(ids(model), ["TRL-MN-010"]);
  assert.match(model.official[0].rule_summary, /Class 1 and Class 2/);
  assert.match(model.official[0].rule_summary, /Class 3 e-bikes are not allowed/);
  assert.match(model.official[0].quote, /Class 3 e-bikes are not allowed/);
});

test("Lake and Porter show the Indiana Dunes paved-trail note", () => {
  for (const county of ["Lake County", "Porter County"]) {
    const model = countyOverrideModel(county, "in");
    assert.deepEqual(ids(model), ["TRL-IN-004"]);
    assert.match(model.official[0].rule_summary, /15 mph/);
  }
});

test("Dickinson keeps the Conservation Board banner rule and shows the Trails Board note", () => {
  const model = countyOverrideModel("Dickinson County", "ia");
  assert.deepEqual(ids(model), ["TRL-IA-001"]);
  assert.match(model.official[0].rule_summary, /Dickinson County Trails/);
  assert.match(model.official[0].rule_summary, /20 mph/);
  assert.match(model.official[0].quote, /Iowa Code section 321.1, subsection 36A/);
});

test("Cuyahoga Towpath row matches county Class 1 and 2 and is not an override box", () => {
  assert.equal(countyOverrideModel("Cuyahoga County", "oh"), null);
});

test("Boone shows the Katy Trail State Park note", () => {
  const model = countyOverrideModel("Boone County", "mo");
  assert.deepEqual(ids(model), ["TRL-MO-001"]);
  assert.match(model.official[0].rule_summary, /maximum speed of 20 mph/);
  assert.match(model.official[0].quote, /Electrically assisted pedal-powered bicycles and tricycles/);
});

test("Jackson shows the Rock Island Trail note and Johnson matching row is not an override box", () => {
  const jackson = countyOverrideModel("Jackson County", "mo");
  assert.deepEqual(ids(jackson), ["TRL-MO-002"]);
  assert.match(jackson.official[0].rule_summary, /Jackson County Code 5013.5/);
  assert.equal(countyOverrideModel("Johnson County", "ks"), null);
});

test("Pennington shows the Mickelson Trail Class 1 note", () => {
  const model = countyOverrideModel("Pennington County", "sd");
  assert.deepEqual(ids(model), ["TRL-SD-001"]);
  assert.match(model.official[0].rule_summary, /Class 1 e-bikes only/);
});

test("Brown shows the Aberdeen recreational trail note", () => {
  const model = countyOverrideModel("Brown County", "sd");
  assert.deepEqual(ids(model), ["TRL-SD-003"]);
  assert.match(model.official[0].quote, /pedal assisted E-bikes/);
});

test("Boulder shows the U.S. 36 Bikeway Class 3 note", () => {
  const model = countyOverrideModel("Boulder County", "co");
  assert.deepEqual(ids(model), ["TRL-CO-001"]);
  assert.match(model.official[0].rule_summary, /Class 3 e-bikes are allowed/);
});

test("Washington shows the Zion Pa'rus Class 1 note", () => {
  const model = countyOverrideModel("Washington County", "ut");
  assert.deepEqual(ids(model), ["TRL-UT-001"]);
  assert.match(model.official[0].quote, /Only Class 1 pedal-assist E-bikes/);
});

test("Pima Loop matching row is not an override box", () => {
  assert.equal(countyOverrideModel("Pima County", "az"), null);
});

test("Missoula shows the Bitterroot Trail note and Flathead shows Going-to-the-Sun", () => {
  const missoula = countyOverrideModel("Missoula County", "mt");
  assert.deepEqual(ids(missoula), ["TRL-MT-002"]);
  assert.match(missoula.official[0].quote, /Primary Commuter Trails/);
  const flathead = countyOverrideModel("Flathead County", "mt");
  assert.deepEqual(ids(flathead), ["TRL-MT-001"]);
  assert.match(flathead.official[0].rule_summary, /Going-to-the-Sun Road/);
});

test("Ada shows the Boise River Greenbelt note and Blaine shows the Wood River Trail", () => {
  const ada = countyOverrideModel("Ada County", "id");
  assert.deepEqual(ids(ada), ["TRL-ID-004"]);
  assert.match(ada.official[0].quote, /E-bikes are permitted on the Greenbelt/);
  const blaine = countyOverrideModel("Blaine County", "id");
  assert.deepEqual(ids(blaine), ["TRL-ID-005"]);
  assert.match(blaine.official[0].rule_summary, /no more than 20 mph/);
});

test("Laramie shows the Cheyenne Greenway note and Teton matching rows are not override boxes", () => {
  const laramie = countyOverrideModel("Laramie County", "wy");
  assert.deepEqual(ids(laramie), ["TRL-WY-003"]);
  assert.match(laramie.official[0].quote, /Class 1 and 2 E-Bikes/);
  assert.equal(countyOverrideModel("Teton County", "wy"), null);
});

test("Clark River Mountains matching rows are not override boxes", () => {
  assert.equal(countyOverrideModel("Clark County", "nv"), null);
});

test("Bernalillo shows the Paseo del Bosque note and Santa Fe matching row is not an override box", () => {
  const bernalillo = countyOverrideModel("Bernalillo County", "nm");
  assert.deepEqual(ids(bernalillo), ["TRL-NM-001"]);
  assert.match(bernalillo.official[0].rule_summary, /Paseo del Bosque/);
  assert.equal(countyOverrideModel("Santa Fe County", "nm"), null);
});

test("Spokane shows the Centennial Trail note and King matching row is not an override box", () => {
  const spokane = countyOverrideModel("Spokane County", "wa");
  assert.deepEqual(ids(spokane), ["TRL-WA-002"]);
  assert.match(spokane.official[0].rule_summary, /Spokane County Parks prohibits Class 2/);
  assert.equal(countyOverrideModel("King County", "wa"), null);
});

test("Hood River matching trail rows are not override boxes", () => {
  assert.equal(countyOverrideModel("Hood River County", "or"), null);
});

test("Marin shows the Point Reyes Class 1 note and Alameda matching row is not an override box", () => {
  const marin = countyOverrideModel("Marin County", "ca");
  assert.deepEqual(ids(marin), ["TRL-CA-003", "TRL-CA-004", "TRL-CA-005"]);
  assert.match(marin.official.find((row) => row.trail_id === "TRL-CA-004").rule_summary, /Only Class 1/);
  assert.equal(countyOverrideModel("Alameda County", "ca"), null);
});

test("Anchorage matching trail rows are not override boxes", () => {
  assert.equal(countyOverrideModel("Anchorage Municipality", "ak"), null);
});

test("Hawaii County shows the Crater Rim Trail note and Honolulu matching row is not an override box", () => {
  const hawaii = countyOverrideModel("Hawaii County", "hi");
  assert.deepEqual(ids(hawaii), ["TRL-HI-002"]);
  assert.match(hawaii.official[0].rule_summary, /Class 1 and 3/);
  assert.equal(countyOverrideModel("Honolulu County", "hi"), null);
});

test("Travis matching trail rows are not override boxes", () => {
  assert.equal(countyOverrideModel("Travis County", "tx"), null);
});

test("Miami-Dade shows the Shark Valley note and Pinellas matching row is not an override box", () => {
  const miami = countyOverrideModel("Miami-Dade County", "fl");
  assert.deepEqual(ids(miami), ["TRL-FL-006"]);
  assert.match(miami.official[0].rule_summary, /Shark Valley Tram Road/);
  assert.equal(countyOverrideModel("Pinellas County", "fl"), null);
});

test("Wake shows the Cary greenways note and Alamance matching rows are not override boxes", () => {
  const wake = countyOverrideModel("Wake County", "nc");
  assert.deepEqual(ids(wake), ["TRL-NC-005"]);
  assert.match(wake.official[0].rule_summary, /only while pedaling/);
  assert.equal(countyOverrideModel("Alamance County", "nc"), null);
});

test("Arlington shows W&OD and Mount Vernon notes and Fairfax city stays distinct", () => {
  const arlington = countyOverrideModel("Arlington County", "va");
  assert.deepEqual(ids(arlington), ["TRL-VA-001", "TRL-VA-002"]);
  assert.match(arlington.official[0].rule_summary, /Class 3/);
  const fairfax = countyOverrideModel("Fairfax County", "va");
  assert.deepEqual(ids(fairfax), ["TRL-VA-001", "TRL-VA-002"]);
  assert.equal(countyOverrideModel("Fairfax city", "va"), null);
});

test("Blount shows the Cades Cove note and Davidson matching row is not an override box", () => {
  const blount = countyOverrideModel("Blount County", "tn");
  assert.deepEqual(ids(blount), ["TRL-TN-001"]);
  assert.match(blount.official[0].rule_summary, /Class 1 and Class 2/);
  assert.equal(countyOverrideModel("Davidson County", "tn"), null);
});

test("Forsyth Big Creek matching row is not an override box", () => {
  assert.equal(countyOverrideModel("Forsyth County", "ga"), null);
});

test("Charleston matching trail rows are not override boxes", () => {
  assert.equal(countyOverrideModel("Charleston County", "sc"), null);
});

test("Baldwin matching trail rows are not override boxes", () => {
  assert.equal(countyOverrideModel("Baldwin County", "al"), null);
});

test("Edmonson shows the Mammoth Cave note and Jefferson matching row is not an override box", () => {
  const edmonson = countyOverrideModel("Edmonson County", "ky");
  assert.deepEqual(ids(edmonson), ["TRL-KY-003"]);
  assert.match(edmonson.official[0].rule_summary, /3-wheeled e-bikes/);
  assert.equal(countyOverrideModel("Jefferson County", "ky"), null);
  assert.equal(countyOverrideModel("Fayette County", "ky"), null);
});

test("St. Tammany shows the Mandeville Trailhead note and Orleans matching row is not an override box", () => {
  const tammany = countyOverrideModel("St. Tammany Parish", "la");
  assert.deepEqual(ids(tammany), ["TRL-LA-005"]);
  assert.match(tammany.official[0].rule_summary, /Mandeville Trailhead/);
  assert.equal(countyOverrideModel("Orleans Parish", "la"), null);
});

test("Union matching trail rows are not override boxes", () => {
  assert.equal(countyOverrideModel("Union County", "ms"), null);
  assert.equal(countyOverrideModel("Hinds County", "ms"), null);
});

test("Benton matching trail rows are not override boxes", () => {
  assert.equal(countyOverrideModel("Benton County", "ar"), null);
  assert.equal(countyOverrideModel("Garland County", "ar"), null);
});

test("Montgomery shows C and O notes and Baltimore city stays distinct from Baltimore County", () => {
  const montgomery = countyOverrideModel("Montgomery County", "md");
  assert.deepEqual(ids(montgomery), ["TRL-MD-003", "TRL-MD-004"]);
  assert.match(montgomery.official[0].rule_summary, /Canal Towpath/);
  assert.equal(countyOverrideModel("Baltimore County", "md"), null);
  assert.equal(countyOverrideModel("Baltimore city", "md"), null);
  assert.equal(countyOverrideModel("Anne Arundel County", "md"), null);
});

test("Tulsa matching trail rows are not override boxes", () => {
  assert.equal(countyOverrideModel("Tulsa County", "ok"), null);
  assert.equal(countyOverrideModel("Oklahoma County", "ok"), null);
});

test("New Castle matching trail rows are not override boxes", () => {
  assert.equal(countyOverrideModel("New Castle County", "de"), null);
  assert.equal(countyOverrideModel("Sussex County", "de"), null);
});

test("Fayette matching trail rows are not override boxes", () => {
  assert.equal(countyOverrideModel("Fayette County", "wv"), null);
  assert.equal(countyOverrideModel("Kanawha County", "wv"), null);
});

test("Pennsylvania matching trail rows are not override boxes", () => {
  assert.equal(countyOverrideModel("Montgomery County", "pa"), null);
  assert.equal(countyOverrideModel("York County", "pa"), null);
  assert.equal(countyOverrideModel("Allegheny County", "pa"), null);
});

test("Westchester shows the trailway e-bike ban and New York County matching rows stay hidden", () => {
  const westchester = countyOverrideModel("Westchester County", "ny");
  assert.deepEqual(ids(westchester), ["TRL-NY-009"]);
  assert.match(westchester.official[0].rule_summary, /No motorized vehicles\/e-bikes/);
  assert.equal(countyOverrideModel("New York County", "ny"), null);
  assert.equal(countyOverrideModel("Albany County", "ny"), null);
});

test("Monmouth shows Sandy Hook and Asbury Park notes and Bergen matching rows stay hidden", () => {
  const monmouth = countyOverrideModel("Monmouth County", "nj");
  assert.deepEqual(ids(monmouth), ["TRL-NJ-001", "TRL-NJ-008"]);
  assert.match(monmouth.official[0].rule_summary, /Sandy Hook/);
  assert.equal(countyOverrideModel("Bergen County", "nj"), null);
  assert.equal(countyOverrideModel("Essex County", "nj"), null);
});

test("Massachusetts unverified trail rows are not override boxes", () => {
  assert.equal(countyOverrideModel("Middlesex County", "ma"), null);
  assert.equal(countyOverrideModel("Suffolk County", "ma"), null);
  assert.equal(countyOverrideModel("Nantucket County", "ma"), null);
});

test("Connecticut unverified trail rows are not override boxes", () => {
  assert.equal(countyOverrideModel("Hartford County", "ct"), null);
  assert.equal(countyOverrideModel("Fairfield County", "ct"), null);
  assert.equal(countyOverrideModel("New Haven County", "ct"), null);
});

test("Newport shows the Sachuest Point trail note and Providence matching rows stay hidden", () => {
  const newport = countyOverrideModel("Newport County", "ri");
  assert.deepEqual(ids(newport), ["TRL-RI-005"]);
  assert.match(newport.official[0].rule_summary, /Bikes are not allowed/);
  assert.equal(countyOverrideModel("Providence County", "ri"), null);
  assert.equal(countyOverrideModel("Washington County", "ri"), null);
});

test("Sullivan shows the Saint-Gaudens note and Hillsborough matching rows stay hidden", () => {
  const sullivan = countyOverrideModel("Sullivan County", "nh");
  assert.deepEqual(ids(sullivan), ["TRL-NH-007"]);
  assert.match(sullivan.official[0].rule_summary, /Saint-Gaudens|nature trails/);
  const grafton = countyOverrideModel("Grafton County", "nh");
  assert.deepEqual(ids(grafton), ["TRL-NH-008", "TRL-NH-009"]);
  assert.equal(countyOverrideModel("Hillsborough County", "nh"), null);
  assert.equal(countyOverrideModel("Merrimack County", "nh"), null);
});

test("Vermont unverified trail rows are not override boxes", () => {
  assert.equal(countyOverrideModel("Chittenden County", "vt"), null);
  assert.equal(countyOverrideModel("Windsor County", "vt"), null);
  assert.equal(countyOverrideModel("Washington County", "vt"), null);
});

test("Hancock shows the Acadia carriage road note and Cumberland matching rows stay hidden", () => {
  const hancock = countyOverrideModel("Hancock County", "me");
  assert.deepEqual(ids(hancock), ["TRL-ME-001"]);
  assert.match(hancock.official[0].rule_summary, /Class 1 E-bikes are permitted on carriage roads/);
  const piscataquis = countyOverrideModel("Piscataquis County", "me");
  assert.deepEqual(ids(piscataquis), ["TRL-ME-004"]);
  assert.match(piscataquis.official[0].rule_summary, /Dwelley Pond Trail|maintained roads/);
  assert.equal(countyOverrideModel("Cumberland County", "me"), null);
  assert.equal(countyOverrideModel("Washington County", "me")?.official.map((row) => row.trail_id).join(","), "TRL-ME-002");
});

test("Northern Unit names its three property counties", () => {
  const page = trailPageForRuleId("DNR-T-067");
  const model = trailPageModel("DNR-T-067", page.name);
  assert.equal(model.aliasLine, "Includes Greenbush, New Fane, and Lake to Lake trails.");
  assert.match(model.scope, /Sheboygan, Fond du Lac, and Washington/);
  assert.match(model.countyQuote, /across Sheboygan, Fond du Lac and Washington Counties/);
});
