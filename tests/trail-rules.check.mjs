import assert from "node:assert/strict";
import test from "node:test";
import { countyOverrideModel, extraSearchRows, trailPageForRuleId, trailPageModel } from "../src/lib/trail-rules.mjs";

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

test("Northern Unit names its three property counties", () => {
  const page = trailPageForRuleId("DNR-T-067");
  const model = trailPageModel("DNR-T-067", page.name);
  assert.equal(model.aliasLine, "Includes Greenbush, New Fane, and Lake to Lake trails.");
  assert.match(model.scope, /Sheboygan, Fond du Lac, and Washington/);
  assert.match(model.countyQuote, /across Sheboygan, Fond du Lac and Washington Counties/);
});
