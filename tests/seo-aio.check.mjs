import assert from "node:assert/strict";
import test from "node:test";
import { counties } from "../src/lib/data.mjs";
import { DISCLOSURE } from "../src/lib/copy.mjs";
import { llmsFullTxt, llmsTxt } from "../src/lib/llms.mjs";
import { countyModel, trailModel } from "../src/lib/place.mjs";
import { wiRulesExport } from "../src/lib/rules-export.mjs";
import { isPendingStatus, slugify } from "../src/lib/rules.mjs";
import { organization, rulesDataset, SOCIAL_URLS } from "../src/lib/schema.mjs";
import { countyPageTitle, trailPageDescription } from "../src/lib/seo.mjs";
import { PARK_HUBS, segmentLabel, trailRecords } from "../src/lib/trails.mjs";

test("FAQ answer lines do not use the word snapshot", () => {
  for (const county of counties) {
    const view = countyModel(county);
    if (view.model.pending) continue;
    for (const item of view.classes) {
      assert.doesNotMatch(item.line, /snapshot/i, `${county.county_name} class ${item.classId}`);
    }
  }
  for (const record of trailRecords()) {
    for (const item of trailModel(record).classes) {
      assert.doesNotMatch(item.line, /snapshot/i, record.slug);
    }
  }
});

test("county titles stay at 60 characters or less", () => {
  for (const county of counties) {
    const title = countyPageTitle(county.county_name);
    assert.ok(title.length <= 60, `${title} is ${title.length}`);
  }
});

test("trail meta descriptions stay between 70 and 160 characters", () => {
  for (const record of trailRecords()) {
    const view = trailModel(record);
    const description = trailPageDescription(segmentLabel(record.rule), record.name, view.classes[0]);
    assert.ok(description.length >= 70, `${record.slug} description is ${description.length}`);
    assert.ok(description.length <= 160, `${record.slug} description is ${description.length}: ${description}`);
  }
});

test("llms.txt files list verified counties, trails, and verify links", () => {
  const short = llmsTxt();
  const full = llmsFullTxt();
  for (const text of [short, full]) {
    assert.match(text, /How we verify/);
    assert.match(text, /\/how-we-verify\//);
    assert.match(text, /\/sources\//);
    assert.match(text, /City, village and town ordinances are not covered/);
    for (const county of counties) {
      const href = `/wi/${slugify(county.county_name)}/`;
      if (isPendingStatus(county.research_status)) {
        assert.match(text, new RegExp(county.county_name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      } else {
        assert.match(text, new RegExp(href.replace(/\//g, "\\/")));
      }
    }
    for (const record of trailRecords()) {
      assert.match(text, new RegExp(`/wi/trail/${record.slug}/`));
    }
  }
  assert.doesNotMatch(short, /[\u2013\u2014]/);
  assert.doesNotMatch(full, /[\u2013\u2014]/);
});

test("rules export includes counties, trails, parks, and displayable rules", () => {
  const data = wiRulesExport();
  assert.equal(data.counties.length, 72);
  assert.equal(data.trails.length, trailRecords().length);
  assert.equal(data.parks.length, PARK_HUBS.length);
  assert.ok(data.rules.length > 0);
  assert.equal(data.url, "https://ebike.chatman.solutions/data/wi-rules.json");
  JSON.parse(JSON.stringify(data));
});

test("Organization and Dataset JSON-LD use the verified social URLs and rules export", () => {
  const org = organization();
  assert.equal(org.name, "US eBike Database");
  assert.equal(org.parentOrganization.name, "Chatman.Solutions");
  assert.deepEqual(org.sameAs, SOCIAL_URLS);
  const dataset = rulesDataset({
    url: "https://ebike.chatman.solutions/wi/",
    name: "Wisconsin e-bike county rules",
    description: "Map of Wisconsin e-bike rules.",
  });
  assert.equal(dataset.distribution.contentUrl, "https://ebike.chatman.solutions/data/wi-rules.json");
  assert.equal(DISCLOSURE.startsWith("Disclosure:"), true);
});
