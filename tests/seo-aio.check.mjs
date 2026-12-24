import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { stateData } from "../src/lib/data.mjs";
import { DISCLOSURE } from "../src/lib/copy.mjs";
import { llmsFullTxt, llmsStateTxt, llmsTxt } from "../src/lib/llms.mjs";
import { countyModel, trailModel } from "../src/lib/place.mjs";
import { stateRulesExport } from "../src/lib/rules-export.mjs";
import { isPendingStatus } from "../src/lib/rules.mjs";
import { organization, rulesDataset, SOCIAL_URLS } from "../src/lib/schema.mjs";
import { countyPageTitle, trailPageDescription } from "../src/lib/seo.mjs";
import { nearMePayload } from "../src/lib/near-me.mjs";
import { isJurisdictionUnit, liveStates, unitPlural } from "../src/lib/states.mjs";
import { shortName, slugify } from "../src/lib/rules.mjs";
import { parkHubs, segmentLabel, trailRecords } from "../src/lib/trails.mjs";

const live = liveStates();

test("jurisdiction units pluralize as County, Borough, and Parish", () => {
  assert.equal(unitPlural("County"), "Counties");
  assert.equal(unitPlural("Borough"), "Boroughs");
  assert.equal(unitPlural("Parish"), "Parishes");
  assert.equal(unitPlural("Parish", true), "parishes");
  assert.equal(isJurisdictionUnit("County"), true);
  assert.equal(isJurisdictionUnit("Borough"), true);
  assert.equal(isJurisdictionUnit("Parish"), true);
  assert.equal(isJurisdictionUnit("District"), false);
  assert.equal(slugify("North Slope Borough", "Borough"), "north-slope");
  assert.equal(shortName("North Slope Borough", "Borough"), "North Slope");
  assert.equal(slugify("Juneau City and Borough", "Borough"), "juneau");
  assert.equal(shortName("Juneau City and Borough", "Borough"), "Juneau");
  assert.equal(slugify("Anchorage Municipality", "Borough"), "anchorage");
  assert.equal(shortName("Anchorage Municipality", "Borough"), "Anchorage");
  assert.equal(slugify("Aleutians West Census Area", "Borough"), "aleutians-west");
  assert.equal(shortName("Aleutians West Census Area", "Borough"), "Aleutians West");
  assert.equal(slugify("Orleans Parish", "Parish"), "orleans");
  assert.equal(shortName("Orleans Parish", "Parish"), "Orleans");
  assert.equal(slugify("Waukesha County", "County"), "waukesha");
  for (const state of live) {
    assert.equal(isJurisdictionUnit(state.jurisdiction_unit), true, `${state.code} ${state.jurisdiction_unit}`);
  }
});

test("FAQ answer lines do not use the word snapshot", () => {
  for (const state of live) {
    const { counties } = stateData(state.code);
    for (const county of counties) {
      const view = countyModel(county, state.code);
      if (view.model.pending) continue;
      for (const item of view.classes) {
        assert.doesNotMatch(item.line, /snapshot/i, `${state.code} ${county.county_name} class ${item.classId}`);
      }
    }
    for (const record of trailRecords(state.code)) {
      for (const item of trailModel(record).classes) {
        assert.doesNotMatch(item.line, /snapshot/i, `${state.code} ${record.slug}`);
      }
    }
  }
});

test("county titles stay at 60 characters or less", () => {
  for (const state of live) {
    for (const county of stateData(state.code).counties) {
      const title = countyPageTitle(county.county_name);
      assert.ok(title.length <= 60, `${title} is ${title.length}`);
    }
  }
});

test("trail meta descriptions stay between 70 and 160 characters", () => {
  for (const state of live) {
    for (const record of trailRecords(state.code)) {
      const view = trailModel(record);
      const description = trailPageDescription(segmentLabel(record.rule, state.code), record.name, view.classes[0]);
      assert.ok(description.length >= 70, `${record.slug} description is ${description.length}`);
      assert.ok(description.length <= 160, `${record.slug} description is ${description.length}: ${description}`);
    }
  }
});

test("llms.txt files list live states, verified counties, trails, and verify links", () => {
  const national = llmsTxt();
  const full = llmsFullTxt();
  assert.match(national, /How we verify/);
  assert.match(national, /\/how-we-verify\//);
  assert.match(national, /\/sources\//);
  assert.match(national, /Wisconsin/);
  assert.match(llmsStateTxt("wi"), /City, village and town ordinances are not covered/);
  for (const state of live) {
    assert.match(national, new RegExp(`/${state.code}/`));
    assert.match(national, new RegExp(`/data/${state.code}-rules\\.json`));
    assert.match(national, new RegExp(`/llms-${state.code}\\.txt`));
    const text = llmsStateTxt(state.code);
    const { counties } = stateData(state.code);
    for (const blob of [text, full]) {
      assert.match(blob, /How we verify/);
      for (const county of counties) {
        const href = `/${state.code}/${slugify(county.county_name, state.jurisdiction_unit)}/`;
        if (isPendingStatus(county.research_status)) {
          assert.match(blob, new RegExp(county.county_name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
        } else {
          assert.match(blob, new RegExp(href.replace(/\//g, "\\/")));
        }
      }
      for (const record of trailRecords(state.code)) {
        assert.match(blob, new RegExp(`/${state.code}/trail/${record.slug}/`));
      }
    }
    assert.doesNotMatch(text, /[\u2013\u2014]/);
  }
  assert.doesNotMatch(national, /[\u2013\u2014]/);
  assert.doesNotMatch(full, /[\u2013\u2014]/);
});

test("rules export includes counties, trails, parks, and displayable rules", () => {
  for (const state of live) {
    const data = stateRulesExport(state.code);
    assert.equal(data.counties.length, stateData(state.code).counties.length);
    assert.equal(data.trails.length, trailRecords(state.code).length);
    assert.equal(data.parks.length, parkHubs(state.code).length);
    assert.ok(data.rules.length > 0);
    assert.equal(data.url, `https://ebike.chatman.solutions/data/${state.code}-rules.json`);
    JSON.parse(JSON.stringify(data));
  }
});

test("near-me payload has live state county centroids in lon/lat order", () => {
  const payload = nearMePayload();
  assert.equal(payload.states.length, live.length);
  for (const state of payload.states) {
    const counties = stateData(state.code).counties;
    assert.equal(state.counties.length, counties.length);
    assert.ok(state.bbox[0] < state.bbox[2]);
    assert.ok(state.bbox[1] < state.bbox[3]);
    assert.ok(state.bbox[0] >= -180 && state.bbox[2] <= 180);
    assert.ok(state.bbox[1] >= -90 && state.bbox[3] <= 90);
    for (const county of state.counties) {
      assert.match(county.href, new RegExp(`^/${state.code}/[a-z0-9-]+/$`));
      assert.ok(county.lon >= state.bbox[0] && county.lon <= state.bbox[2]);
      assert.ok(county.lat >= state.bbox[1] && county.lat <= state.bbox[3]);
      assert.ok(county.rings[0].length >= 4);
    }
  }
});

test("homepage copy stays compact at multi-state scale", () => {
  const home = readFileSync(new URL("../src/pages/index.astro", import.meta.url), "utf8");
  const layout = readFileSync(new URL("../src/layouts/Base.astro", import.meta.url), "utf8");
  const mapPage = readFileSync(new URL("../src/pages/map.astro", import.meta.url), "utf8");
  assert.doesNotMatch(home, /\{state\.name\} map/);
  assert.doesNotMatch(home, /state and \{state\.agency_label\} rules/);
  assert.doesNotMatch(home, /are verified\./);
  assert.match(home, /id="browse-states"/);
  assert.match(home, /id="live-states"/);
  assert.match(home, /Browse live states/);
  assert.match(home, /id="counties"/);
  assert.match(home, /Browse counties by state/);
  assert.match(home, /id="browse-counties-state"/);
  assert.match(home, /Open state counties/);
  assert.doesNotMatch(home, /extraLive/);
  assert.doesNotMatch(home, /counties-\$\{state\.code\}/);
  assert.doesNotMatch(home, /Browse all \$\{/);
  assert.match(home, /href="\/progress\/"/);
  assert.match(layout, /\/map\//);
  assert.match(layout, /\/#browse-states/);
  assert.match(mapPage, /StateTiles/);
  assert.match(mapPage, /canonicalPath="\/map\/"/);
  assert.doesNotMatch(home, /[\u2013\u2014]/);
  assert.doesNotMatch(mapPage, /[\u2013\u2014]/);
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
    exportPath: "/data/wi-rules.json",
  });
  assert.equal(dataset.distribution.contentUrl, "https://ebike.chatman.solutions/data/wi-rules.json");
  assert.equal(DISCLOSURE.startsWith("Disclosure:"), true);
});
