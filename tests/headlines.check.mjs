import assert from "node:assert/strict";
import test from "node:test";
import { counties } from "../src/lib/data.mjs";
import { countyModel } from "../src/lib/place.mjs";

function classes(name) {
  const county = counties.find((item) => item.county_name === name);
  return countyModel(county).classes;
}

test("Milwaukee headlines ignore out-of-class rows", () => {
  for (const banner of classes("Milwaukee County")) {
    assert.equal(banner.headline, "Yes, with limits");
    assert.notEqual(banner.key, "no");
    assert.match(banner.line, /conditional on trails and parks/);
    assert.doesNotMatch(banner.line, /not allowed/);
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

test("Waukesha classes 2 and 3 stay No", () => {
  const [one, two, three] = classes("Waukesha County");
  assert.equal(one.headline, "Yes, with limits");
  assert.equal(two.headline, "No");
  assert.equal(two.key, "no");
  assert.equal(three.headline, "No");
  assert.equal(three.key, "no");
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
