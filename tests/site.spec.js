import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { readFileSync } from "node:fs";
import { countyMatrix } from "../src/components/county-matrix.mjs";
import { DISCLAIMER as disclaimer } from "../src/lib/copy.mjs";
import { rules as ruleRows, stateData } from "../src/lib/data.mjs";
import { pageModel, slugify } from "../src/lib/rules.mjs";
import { liveStates, unitPlural } from "../src/lib/states.mjs";

const counties = JSON.parse(readFileSync(new URL("../data/states/wi/counties.json", import.meta.url), "utf8"));
const pending = ["Barron", "Iron", "Menominee", "Sawyer", "Trempealeau"];

async function expectClean(page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

test("home search finds Waukesha and the class control is reachable", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Can I ride");
  await expect(page.locator(".hero-side .tilemap")).toBeVisible();
  await expect(page.locator(".stats")).toHaveCount(0);
  await expectClean(page);
  await page.locator("#county-search").fill("Waukesha");
  await expect(page.locator("#search-results a").filter({ hasText: "Waukesha County" }).first()).toBeVisible();
  await expect(page.locator("#search-results a").first()).toContainText("Waukesha");
  await page.locator("#county-search").focus();
  const outline = await page.locator("#county-search").evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
});

test("deep link shows the Class 2 answer", async ({ page }) => {
  await page.goto("/wi/waukesha/c2/");
  const answer = page.locator("[data-county-answer]");
  await expect(answer).toContainText("Class 2");
  await expect(answer).toBeVisible();
  await page.locator("a[data-class='1']").locator("visible=true").click();
  await expect(page).toHaveURL(/\/wi\/waukesha\/c1\/$/);
  await expect(page.locator("[data-county-answer]")).toContainText("Class 1");
});

test("share falls back to copy when canShare is missing", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
  });
  await page.goto("/wi/waukesha/c2/");
  await page.getByRole("button", { name: "Share my answer" }).click();
  await expect(page.getByText("Link copied")).toBeVisible();
  await expect(page.getByRole("link", { name: "Download image" })).toBeVisible();
});

const MATRIX_LABELS = new Set([
  "Yes",
  "No",
  "Mixed",
  "Yes, with limits",
  "State law applies",
  "See the conditions",
  "No clear local yes or no",
  "Read the rules",
  "Pending verification",
]);

function pdfPageCount(bytes) {
  const text = Buffer.from(bytes).toString("latin1");
  return (text.match(/\/Type\s*\/Page(?!s)/g) || []).length;
}

test("every county page renders, with citations, the disclaimer, and the glance matrix", async ({ page }) => {
  test.setTimeout(180000);
  expect(counties).toHaveLength(72);
  for (const county of counties) {
    const slug = slugify(county.county_name);
    const response = await page.goto(`/wi/${slug}/`);
    expect(response?.status(), slug).toBeLessThan(400);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(county.county_name);
    await expect(page.getByText(disclaimer).first()).toBeVisible();
    const matrix = page.locator("[data-county-matrix]");
    await expect(matrix).toBeVisible();
    await expect(matrix.locator("tbody tr")).toHaveCount(3);
    await expect(matrix.getByRole("columnheader", { name: "Roads" })).toBeVisible();
    await expect(matrix.getByRole("columnheader", { name: "Trails/parks" })).toBeVisible();
    await expect(matrix.getByRole("columnheader", { name: "Notes" })).toBeVisible();
    const expectedRows = countyMatrix(pageModel(county, ruleRows));
    for (const classId of ["1", "2", "3"]) {
      const row = matrix.locator(`tr[data-class="${classId}"]`);
      await expect(row.getByRole("rowheader", { name: `Class ${classId}` })).toBeVisible();
      for (const col of ["roads", "trails"]) {
        const text = (await row.locator(`[data-col="${col}"]`).innerText()).trim();
        expect(MATRIX_LABELS.has(text), `${slug} class ${classId} ${col}: ${text}`).toBeTruthy();
      }
      const expected = expectedRows.find((item) => item.classId === classId);
      const note = row.locator(`[data-col="notes"]`);
      await expect(note).toHaveText(expected.notes.text);
      if (expected.notes.href) {
        await expect(note.locator("a")).toHaveAttribute("href", expected.notes.href);
      }
    }
    await expect(page.getByRole("button", { name: "Print / Save as PDF" })).toBeVisible();
    const rules = page.locator("[data-rule]:not([hidden])");
    const count = await rules.count();
    expect(count, slug).toBeGreaterThan(0);
    for (let index = 0; index < count; index += 1) {
      const rule = rules.nth(index);
      await expect(rule.locator("[data-citation]")).not.toHaveText(/^\s*$/);
      const links = await rule.locator("a[data-source-link]").count();
      const onFile = await rule.locator("[data-source-onfile]").count();
      expect(links + onFile, `${slug} rule ${index}`).toBeGreaterThan(0);
    }
  }
});

test("pending counties show pending verification and no county answer", async ({ page }) => {
  for (const name of pending) {
    await page.goto(`/wi/${slugify(`${name} County`)}/`);
    await expect(page.getByText("Pending verification").first()).toBeVisible();
    await expect(page.locator("[data-county-answer]")).toHaveCount(0);
    const cells = page.locator("[data-county-matrix] [data-col]");
    await expect(cells).toHaveCount(9);
    for (let index = 0; index < 9; index += 1) {
      await expect(cells.nth(index)).toHaveText("Pending verification");
    }
    await expect(page.locator('meta[name="googlebot"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByRole("heading", { level: 2, name: "State", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "DNR", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "County", exact: true })).toHaveCount(0);
  }
  const sitemap = await page.request.get("/sitemap.xml");
  const index = await sitemap.text();
  expect(index).toContain("/sitemap-core.xml");
  expect(index).toContain("/sitemap-wi.xml");
  expect(index).toContain("/sitemap-il.xml");
  expect(index).toContain("/sitemap-mi.xml");
  expect(index).toContain("/sitemap-mn.xml");
  expect(index).toContain("/sitemap-in.xml");
  expect(index).toContain("/sitemap-ia.xml");
  expect(index).toContain("/sitemap-oh.xml");
  expect(index).toContain("/sitemap-mo.xml");
  expect(index).toContain("/sitemap-ne.xml");
  expect(index).toContain("/sitemap-nd.xml");
  expect(index).toContain("/sitemap-sd.xml");
  expect(index).toContain("/sitemap-ks.xml");
  expect(index).toContain("/sitemap-co.xml");
  expect(index).toContain("/sitemap-ut.xml");
  expect(index).toContain("/sitemap-az.xml");
  expect(index).toContain("/sitemap-mt.xml");
  expect(index).toContain("/sitemap-id.xml");
  expect(index).toContain("/sitemap-wy.xml");
  expect(index).toContain("/sitemap-nv.xml");
  expect(index).toContain("/sitemap-nm.xml");
  expect(index).toContain("/sitemap-wa.xml");
  expect(index).toContain("/sitemap-or.xml");
  expect(index).toContain("/sitemap-ca.xml");
  expect(index).toContain("/sitemap-ak.xml");
  expect(index).toContain("/sitemap-hi.xml");
  expect(index).toContain("/sitemap-tx.xml");
  expect(index).toContain("/sitemap-fl.xml");
  expect(index).toContain("/sitemap-nc.xml");
  expect(index).toContain("/sitemap-va.xml");
  expect(index).toContain("/sitemap-tn.xml");
  expect(index).toContain("/sitemap-ga.xml");
  expect(index).toContain("/sitemap-sc.xml");
  expect(index).toContain("/sitemap-al.xml");
  expect(index).toContain("/sitemap-ky.xml");
  expect(index).toContain("/sitemap-la.xml");
  expect(index).toContain("/sitemap-ms.xml");
  expect(index).toContain("/sitemap-ar.xml");
  expect(index).toContain("/sitemap-md.xml");
  expect(index).toContain("/sitemap-ok.xml");
  expect(index).toContain("/sitemap-de.xml");
  expect(index).toContain("/sitemap-wv.xml");
  expect(index).toContain("/sitemap-pa.xml");
  expect(index).toContain("/sitemap-ny.xml");
  expect(index).toContain("/sitemap-nj.xml");
  expect(index).toContain("/sitemap-ma.xml");
  expect(index).toContain("/sitemap-ct.xml");
  expect(index).toContain("/sitemap-ri.xml");
  expect(index).toContain("/sitemap-nh.xml");
  expect(index).toContain("/sitemap-vt.xml");
  expect(index).toContain("/sitemap-me.xml");
  const stateMap = await page.request.get("/sitemap-wi.xml");
  const body = await stateMap.text();
  expect(body).not.toContain("/wi/barron/");
  expect(body).toContain("/wi/waukesha/");
  expect(body).toContain("<lastmod>");
});

test("state law page carries the disclaimer and trail list", async ({ page }) => {
  await page.goto("/wi/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and DNR");
  await expect(page.getByText(disclaimer).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "State trail list" })).toBeVisible();
  await expect(page.locator(".trail-jump a").first()).toBeVisible();
  await page.goto("/state/");
  await expect(page).toHaveURL(/\/wi\/state-law\/$/);
});

test("report form has a honeypot and posts without a live submit", async ({ page }) => {
  const requests = [];
  const endpoint = "https://script.google.com/macros/s/AKfycbxUYPCPmpUmriiTWYrNUg3j8HW3wSVkpBk0M-GPhQRpd7FZInWZfopSGb7d8clGKnY5/exec";
  await page.route(endpoint, async (route) => {
    requests.push(route.request());
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await page.goto("/report-error/?county=waukesha");
  await expect(page.locator("input[name='_gotcha']")).toHaveCount(1);
  await expect(page.locator("input[name='source']")).toHaveValue("report");
  await expect(page.locator("input[name='form_type']")).toHaveValue("report");
  await expect(page.locator("input[name='site']")).toHaveValue("usebikedb");
  await expect(page.getByText("Your note comes straight to me.").first()).toBeVisible();
  await expect(page.locator("select[name='county']")).toHaveValue("waukesha");
  await page.locator("select[name='what_changed']").selectOption("sign");
  await page.locator("textarea[name='message']").fill("The trail note is out of date.");
  await page.locator("button[type='submit']").click();
  await expect(page).toHaveURL(/\/thanks\/?$/);
  expect(requests).toHaveLength(1);
  expect(requests[0].url()).toBe(endpoint);
  expect(requests[0].headers()["content-type"] || "").toContain("application/x-www-form-urlencoded");
  const body = new URLSearchParams(requests[0].postData() || "");
  expect(body.get("source")).toBe("report");
  expect(body.get("form_type")).toBe("report");
  expect(body.get("site")).toBe("usebikedb");
  expect(body.get("county")).toBe("waukesha");
  expect(body.get("what_changed")).toBe("sign");
  expect(body.get("message")).toContain("Site: US eBike Database");
  expect(body.get("message")).toContain("What changed: sign");
  expect(body.get("message")).toContain("County: waukesha");
  expect(body.get("message")).toContain("The trail note is out of date.");
});

test("honeypot skips the network", async ({ page }) => {
  let called = false;
  await page.route("https://script.google.com/**", async (route) => {
    called = true;
    await route.abort();
  });
  await page.goto("/report-error/");
  await page.locator("select[name='what_changed']").selectOption("missing");
  await page.locator("select[name='county']").selectOption("dane");
  await page.locator("textarea[name='message']").fill("This should not be sent.");
  await page.locator("input[name='_gotcha']").fill("spam", { force: true });
  await page.locator("button[type='submit']").click();
  await expect(page).toHaveURL(/\/thanks\/?$/);
  expect(called).toBe(false);
});

test("request my state prefills the form", async ({ page }) => {
  await page.goto("/progress/");
  await page.getByRole("link", { name: "Request my state" }).click();
  await expect(page).toHaveURL(/request=state/);
  await expect(page.locator("select[name='what_changed']")).toHaveValue("state");
});

test("dark home class picker passes axe", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "team");
  await expect(page.locator("#theme-select")).toHaveValue("team");
  await expectClean(page);
  await page.evaluate(() => localStorage.setItem("webdb-theme", "light"));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
  await expectClean(page);
  await page.evaluate(() => localStorage.setItem("webdb-theme", "dark"));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
  await expectClean(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expectClean(page);
});

test("axe is clean on every page type", async ({ page }) => {
  test.setTimeout(300000);
  const paths = [
    "/",
    "/wi/",
    "/wi/waukesha/",
    "/wi/waukesha/c2/",
    "/wi/barron/",
    "/wi/walworth/",
    "/wi/state-law/",
    "/il/",
    "/il/cook/",
    "/il/dupage/",
    "/il/will/",
    "/il/adams/",
    "/il/state-law/",
    "/mi/",
    "/mi/oakland/",
    "/mi/kent/",
    "/mi/mackinac/",
    "/mi/state-law/",
    "/mn/",
    "/mn/dakota/",
    "/mn/ramsey/",
    "/mn/hennepin/",
    "/mn/state-law/",
    "/in/",
    "/in/hamilton/",
    "/in/lake/",
    "/in/porter/",
    "/in/allen/",
    "/in/state-law/",
    "/ia/",
    "/ia/dickinson/",
    "/ia/polk/",
    "/ia/clinton/",
    "/ia/johnson/",
    "/ia/state-law/",
    "/oh/",
    "/oh/cuyahoga/",
    "/oh/summit/",
    "/oh/franklin/",
    "/oh/state-law/",
    "/mo/",
    "/mo/jackson/",
    "/mo/boone/",
    "/mo/adair/",
    "/mo/state-law/",
    "/ne/",
    "/ne/lancaster/",
    "/ne/douglas/",
    "/ne/state-law/",
    "/nd/",
    "/nd/burleigh/",
    "/nd/cass/",
    "/nd/state-law/",
    "/sd/",
    "/sd/minnehaha/",
    "/sd/pennington/",
    "/sd/brown/",
    "/sd/state-law/",
    "/ks/",
    "/ks/johnson/",
    "/ks/sedgwick/",
    "/ks/state-law/",
    "/co/",
    "/co/denver/",
    "/co/adams/",
    "/co/state-law/",
    "/ut/",
    "/ut/wasatch/",
    "/ut/beaver/",
    "/ut/state-law/",
    "/az/",
    "/az/maricopa/",
    "/az/apache/",
    "/az/state-law/",
    "/mt/",
    "/mt/missoula/",
    "/mt/beaverhead/",
    "/mt/state-law/",
    "/id/",
    "/id/ada/",
    "/id/adams/",
    "/id/state-law/",
    "/wy/",
    "/wy/teton/",
    "/wy/albany/",
    "/wy/state-law/",
    "/nv/",
    "/nv/clark/",
    "/nv/carson-city/",
    "/nv/state-law/",
    "/nm/",
    "/nm/santa-fe/",
    "/nm/bernalillo/",
    "/nm/state-law/",
    "/wa/",
    "/wa/king/",
    "/wa/adams/",
    "/wa/state-law/",
    "/or/",
    "/or/hood-river/",
    "/or/baker/",
    "/or/state-law/",
    "/ca/",
    "/ca/alameda/",
    "/ca/alpine/",
    "/ca/state-law/",
    "/ak/",
    "/ak/anchorage/",
    "/ak/aleutians-east/",
    "/ak/state-law/",
    "/hi/",
    "/hi/honolulu/",
    "/hi/hawaii/",
    "/hi/state-law/",
    "/tx/",
    "/tx/travis/",
    "/tx/harris/",
    "/tx/state-law/",
    "/fl/",
    "/fl/orange/",
    "/fl/alachua/",
    "/fl/state-law/",
    "/nc/",
    "/nc/wake/",
    "/nc/alamance/",
    "/nc/state-law/",
    "/va/",
    "/va/arlington/",
    "/va/accomack/",
    "/va/fairfax/",
    "/va/fairfax-city/",
    "/va/state-law/",
    "/tn/",
    "/tn/hamilton/",
    "/tn/anderson/",
    "/tn/state-law/",
    "/ga/",
    "/ga/dekalb/",
    "/ga/appling/",
    "/ga/state-law/",
    "/sc/",
    "/sc/charleston/",
    "/sc/abbeville/",
    "/sc/state-law/",
    "/al/",
    "/al/baldwin/",
    "/al/autauga/",
    "/al/state-law/",
    "/ky/",
    "/ky/jefferson/",
    "/ky/adair/",
    "/ky/fayette/",
    "/ky/state-law/",
    "/la/",
    "/la/orleans/",
    "/la/st-tammany/",
    "/la/acadia/",
    "/la/state-law/",
    "/ms/",
    "/ms/hinds/",
    "/ms/adams/",
    "/ms/union/",
    "/ms/state-law/",
    "/ar/",
    "/ar/benton/",
    "/ar/arkansas/",
    "/ar/garland/",
    "/ar/state-law/",
    "/md/",
    "/md/montgomery/",
    "/md/baltimore/",
    "/md/baltimore-city/",
    "/md/allegany/",
    "/md/state-law/",
    "/ok/",
    "/ok/oklahoma/",
    "/ok/adair/",
    "/ok/tulsa/",
    "/ok/state-law/",
    "/de/",
    "/de/new-castle/",
    "/de/kent/",
    "/de/sussex/",
    "/de/state-law/",
    "/wv/",
    "/wv/kanawha/",
    "/wv/barbour/",
    "/wv/ohio/",
    "/wv/state-law/",
    "/pa/",
    "/pa/montgomery/",
    "/pa/york/",
    "/pa/allegheny/",
    "/pa/state-law/",
    "/ny/",
    "/ny/new-york/",
    "/ny/westchester/",
    "/ny/albany/",
    "/ny/state-law/",
    "/nj/",
    "/nj/bergen/",
    "/nj/monmouth/",
    "/nj/essex/",
    "/nj/state-law/",
    "/ma/",
    "/ma/middlesex/",
    "/ma/suffolk/",
    "/ma/nantucket/",
    "/ma/state-law/",
    "/ct/",
    "/ct/hartford/",
    "/ct/fairfield/",
    "/ct/new-haven/",
    "/ct/state-law/",
    "/ri/",
    "/ri/providence/",
    "/ri/newport/",
    "/ri/washington/",
    "/ri/state-law/",
    "/nh/",
    "/nh/hillsborough/",
    "/nh/cheshire/",
    "/nh/rockingham/",
    "/nh/sullivan/",
    "/nh/state-law/",
    "/vt/",
    "/vt/chittenden/",
    "/vt/windsor/",
    "/vt/washington/",
    "/vt/state-law/",
    "/me/",
    "/me/cumberland/",
    "/me/hancock/",
    "/me/piscataquis/",
    "/me/state-law/",
    "/progress/",
    "/map/",
    "/how-we-verify/",
    "/guides/ebike-classes/",
    "/sources/",
    "/changelog/",
    "/contributors/",
    "/report-error/",
    "/contact/",
    "/thanks/",
    "/support/",
    "/about/",
    "/pro/",
    "/offline/",
  ];
  for (const path of paths) {
    await page.goto(path);
    await expectClean(page);
  }
  await page.addInitScript(() => localStorage.setItem("webdb-mode", "dark"));
  await page.goto("/");
  await expectClean(page);
  await page.goto("/wi/waukesha/");
  await expectClean(page);
  await page.goto("/support/");
  await expectClean(page);
  const missing = await page.goto("/not-a-real-page/");
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expectClean(page);
});

test("on-file rules use the staff statement label and placeholder citations stay off the page", async ({ page }) => {
  await page.goto("/wi/vernon/");
  await expect(page.locator("[data-source-onfile]")).toHaveText("Source: written statement from county staff, on file");
  await page.goto("/wi/walworth/");
  const wal = page.locator("#WAL-004");
  await expect(wal).toBeVisible();
  await expect(wal).not.toContainText("Source: written statement from county staff, on file");
  await expect(wal).toContainText("Rule checked");
  await expect(wal.getByText("Needs verification")).toHaveCount(0);
  await expect(wal.locator("a[data-source-link]")).toHaveAttribute(
    "href",
    "https://www.co.walworth.wi.us/AgendaCenter/ViewFile/Minutes/_10192026-2413",
  );
  await expect(page.locator("#WAL-001")).toContainText("Rule checked");
  await expect(page.locator("#WAL-002")).toContainText("Rule checked");
  await expect(page.locator("#WAL-003")).toContainText("Rule checked");
  await page.goto("/wi/milwaukee/");
  await expect(page.locator("#GFD-001")).toHaveCount(0);
  await expect(page.locator("#WTO-001")).toBeVisible();
  await page.goto("/wi/ozaukee/");
  await expect(page.locator("#FRE-001")).toBeVisible();
  await page.goto("/wi/brown/");
  await expect(page.locator("#HOB-001")).toBeVisible();
});

test("glance matrix fits a phone and the print sheet is one letter page", async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/wi/waukesha/", { waitUntil: "load" });
  await page.evaluate(() => (document.fonts ? document.fonts.ready : null));
  const matrix = page.locator("[data-county-matrix]");
  await expect(matrix).toBeVisible();
  const fit = await matrix.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    return {
      table: el.scrollWidth - el.clientWidth,
      right: rect.right - width,
      left: rect.left,
      page: document.documentElement.scrollWidth - width,
    };
  });
  expect(fit.table).toBeLessThanOrEqual(1);
  expect(fit.right).toBeLessThanOrEqual(1);
  expect(fit.left).toBeGreaterThanOrEqual(-1);
  expect(fit.page).toBeLessThanOrEqual(1);
  const button = page.getByRole("button", { name: "Print / Save as PDF" });
  await expect(button).toBeVisible();
  const markup = await button.evaluate((el) => el.outerHTML);
  expect(markup).not.toMatch(/onclick/i);

  async function letterPages(path) {
    await page.goto(path, { waitUntil: "load" });
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".logo")).toBeHidden();
    await expect(page.locator(".tabbar")).toBeHidden();
    await expect(page.locator(".foot")).toBeHidden();
    await expect(page.locator("[data-print]")).toBeHidden();
    await expect(page.locator("[data-print-qr] svg")).toBeVisible();
    await expect(page.locator("[data-print-map] svg")).toBeVisible();
    const paint = await page.locator("[data-print-map] path").evaluate((el) => {
      const style = getComputedStyle(el);
      return { fill: style.fill, stroke: style.stroke };
    });
    expect(paint.stroke).not.toBe("none");
    expect(paint.fill).not.toBe("rgb(32, 55, 49)");
    await expect(page.locator("[data-print-sources]")).toBeVisible();
    await expect(page.locator("[data-print-checked]")).toBeVisible();
    await expect(page.locator("[data-county-matrix]")).toBeVisible();
    const pdf = await page.pdf({
      format: "Letter",
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });
    await page.emulateMedia({ media: "screen" });
    return pdfPageCount(pdf);
  }

  expect(await letterPages("/wi/waukesha/")).toBe(1);
  expect(await letterPages("/wi/brown/")).toBe(1);
  expect(await letterPages("/il/cook/")).toBe(1);
  expect(await letterPages("/il/dupage/")).toBe(1);
  expect(await letterPages("/il/will/")).toBe(1);
  expect(await letterPages("/mi/oakland/")).toBe(1);
  expect(await letterPages("/mi/kent/")).toBe(1);
  expect(await letterPages("/mn/dakota/")).toBe(1);
  expect(await letterPages("/mn/ramsey/")).toBe(1);
  expect(await letterPages("/in/hamilton/")).toBe(1);
  expect(await letterPages("/ia/dickinson/")).toBe(1);
  expect(await letterPages("/oh/cuyahoga/")).toBe(1);
  expect(await letterPages("/mo/jackson/")).toBe(1);
  expect(await letterPages("/ne/lancaster/")).toBe(1);
  expect(await letterPages("/nd/burleigh/")).toBe(1);
  expect(await letterPages("/sd/minnehaha/")).toBe(1);
  expect(await letterPages("/ks/johnson/")).toBe(1);
  expect(await letterPages("/co/denver/")).toBe(1);
  expect(await letterPages("/ut/wasatch/")).toBe(1);
  expect(await letterPages("/az/maricopa/")).toBe(1);
  expect(await letterPages("/mt/missoula/")).toBe(1);
  expect(await letterPages("/id/ada/")).toBe(1);
  expect(await letterPages("/wy/teton/")).toBe(1);
  expect(await letterPages("/nv/clark/")).toBe(1);
  expect(await letterPages("/nm/santa-fe/")).toBe(1);
  expect(await letterPages("/wa/king/")).toBe(1);
  expect(await letterPages("/or/hood-river/")).toBe(1);
  expect(await letterPages("/ca/alameda/")).toBe(1);
  expect(await letterPages("/ak/anchorage/")).toBe(1);
  expect(await letterPages("/hi/honolulu/")).toBe(1);
  expect(await letterPages("/tx/travis/")).toBe(1);
  expect(await letterPages("/fl/orange/")).toBe(1);
  expect(await letterPages("/nc/wake/")).toBe(1);
  expect(await letterPages("/va/arlington/")).toBe(1);
  expect(await letterPages("/tn/hamilton/")).toBe(1);
  expect(await letterPages("/ga/dekalb/")).toBe(1);
  expect(await letterPages("/sc/charleston/")).toBe(1);
  expect(await letterPages("/al/baldwin/")).toBe(1);
  expect(await letterPages("/ky/jefferson/")).toBe(1);
  expect(await letterPages("/la/orleans/")).toBe(1);
  expect(await letterPages("/ms/hinds/")).toBe(1);
  expect(await letterPages("/ar/benton/")).toBe(1);
  expect(await letterPages("/md/montgomery/")).toBe(1);
  expect(await letterPages("/ok/oklahoma/")).toBe(1);
  expect(await letterPages("/de/new-castle/")).toBe(1);
  expect(await letterPages("/wv/kanawha/")).toBe(1);
  expect(await letterPages("/pa/allegheny/")).toBe(1);
  expect(await letterPages("/ny/new-york/")).toBe(1);
  expect(await letterPages("/nj/essex/")).toBe(1);
  expect(await letterPages("/ma/middlesex/")).toBe(1);
  expect(await letterPages("/ct/hartford/")).toBe(1);
  expect(await letterPages("/ri/providence/")).toBe(1);
  expect(await letterPages("/nh/hillsborough/")).toBe(1);
  expect(await letterPages("/vt/chittenden/")).toBe(1);
  expect(await letterPages("/me/cumberland/")).toBe(1);
});

test("county pages note municipal ordinances without changing the county banner", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/wi/milwaukee/");
  await expect(page.locator("[data-county-answer]")).toContainText("Yes, with limits");
  const milwaukeeNote = page.locator("[data-muni-note]");
  await expect(milwaukeeNote).toBeVisible();
  await expect(milwaukeeNote).toContainText("A city or village ordinance may be in effect in parts of this county.");
  await expect(milwaukeeNote.getByRole("link", { name: "Village of Whitefish Bay" })).toHaveAttribute(
    "href",
    "https://www.wfbvillage.gov/DocumentCenter/View/3589/Ordinance-No-1933-Bicycles-and-e-bikes",
  );
  await expect(page.locator("#WFB-001")).toBeVisible();
  const milwaukeeNoteBox = await milwaukeeNote.boundingBox();
  expect(milwaukeeNoteBox.x).toBeGreaterThanOrEqual(0);
  expect(milwaukeeNoteBox.x + milwaukeeNoteBox.width).toBeLessThanOrEqual(390);

  await page.goto("/wi/waukesha/");
  await expect(page.locator("[data-county-answer]")).toContainText("Yes, with limits");
  const waukeshaNote = page.locator("[data-muni-note]");
  await expect(waukeshaNote).toBeVisible();
  await expect(waukeshaNote.getByRole("link", { name: "City of Waukesha" })).toHaveAttribute(
    "href",
    "https://www.waukesha-wi.gov/Document_Center/Government/Clerk-Treasurer/Recently%20Passed%20Ordinances/2026/Ord.%202026-13%20Regarding%20Bicylces,%20Electric%20Bicycles,%20Scooters,%20Electric%20Scooters,%20and%20Similar%20Vehicles.pdf",
  );
  await expect(waukeshaNote.getByRole("link", { name: "City of Delafield" })).toHaveAttribute(
    "href",
    "https://www.cityofdelafieldwi.gov/AgendaCenter/ViewFile/Minutes/_09212026-1320",
  );
  await expect(page.locator("#CWK-001")).toBeVisible();
  await expect(page.locator("#DEL-001")).toBeVisible();
  const waukeshaNoteBox = await waukeshaNote.boundingBox();
  expect(waukeshaNoteBox.x).toBeGreaterThanOrEqual(0);
  expect(waukeshaNoteBox.x + waukeshaNoteBox.width).toBeLessThanOrEqual(390);

  await page.goto("/wi/waukesha/c2/");
  await expect(page.locator("[data-county-answer]")).toContainText("No");
});

test("old county paths redirect and offline page loads with the network off", async ({ page, context }) => {
  await page.goto("/county/waukesha/");
  await expect(page).toHaveURL(/\/wi\/waukesha\/$/);
  await page.goto("/");
  await page.waitForFunction(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.goto("/offline/");
  await expect(page.getByRole("heading", { name: /offline/i })).toBeVisible();
});

test("reduced motion removes the class animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const name = await page.locator(".cls").first().evaluate((el) => getComputedStyle(el).animationName);
  expect(name).toBe("none");
});

test("support page donate section", async ({ page, context }) => {
  const donateUrl = "https://ebike.chatman.solutions/support/#donate";
  const stripeUrl = "https://donate.stripe.com/8x28wP7LMgCv6YrbsPawo01";
  const addresses = [
    "bc1qlcrqcanntfrtddsy3zmpf0alk3a9z48f997w4u",
    "0x90AF617ab4f7c878F6ec23C93F6B5222C1c862B3",
    "2yx2vqnGWSgtNgUX3Xn1sfciUvwPP2ERKE5YDpJbwGR3",
  ];
  const copyNames = ["Copy Bitcoin address", "Copy Ethereum address", "Copy Solana address"];

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/support/");
  await expect(page).toHaveTitle("Support the build | US eBike Database");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://ebike.chatman.solutions/support/");
  await expect(page.getByRole("heading", { level: 1, name: "Support the build" })).toBeVisible();
  await expect(page.getByText("The database stays free for riders.")).toBeVisible();
  await expect(page.getByText("There is no checkout on this page.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Coming soon" })).toHaveCount(0);
  await expect(page.locator("button[disabled]")).toHaveCount(0);

  await page.goto("/support/#donate");
  const donate = page.locator("#donate");
  await expect(donate).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Donate" })).toBeVisible();
  const donateTop = await donate.evaluate((el) => el.getBoundingClientRect().top);
  expect(donateTop).toBeGreaterThan(-20);
  expect(donateTop).toBeLessThan(80);

  const stripe = page.getByRole("link", { name: "Donate with Stripe" });
  await expect(stripe).toBeVisible();
  await expect(stripe).toHaveAttribute("href", stripeUrl);
  await expect(stripe).not.toHaveAttribute("target", /_blank/);
  const stripeBox = await stripe.boundingBox();
  expect(stripeBox.height).toBeGreaterThanOrEqual(52);
  expect(stripeBox.width).toBeGreaterThanOrEqual(300);

  const cash = page.getByRole("link", { name: "$TheChatman" });
  await expect(cash).toBeVisible();
  await expect(cash).toHaveAttribute("href", "https://cash.app/$TheChatman");
  await expect(page.locator("#donate")).toContainText("Cash App");
  const venmo = page.getByRole("link", { name: "@chatmansolutions" });
  await expect(venmo).toBeVisible();
  await expect(venmo).toHaveAttribute("href", "https://venmo.com/u/chatmansolutions");
  await expect(page.locator("#donate")).toContainText("Venmo");
  const xmoney = page.locator("#donate .donate-rows li").filter({ hasText: "X Money" });
  await expect(xmoney).toContainText("@The_Chatman");
  await expect(xmoney.locator("a")).toHaveCount(0);
  await expect(page.locator('#donate a[href*="The_Chatman"], #donate a[href*="x.com"], #donate a[href*="twitter.com"]')).toHaveCount(0);
  const rowHeights = await page.locator("#donate .donate-rows li").evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height));
  for (const height of rowHeights) expect(height).toBeGreaterThanOrEqual(44);

  const details = page.locator("#donate details");
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => el.open)).toBe(false);
  const warning = page.getByText("Send only on the listed network. Coins sent on the wrong network can be lost.");
  await expect(warning).toBeHidden();
  expect(await tabOrder()).toEqual(["Donate with Stripe", "$TheChatman", "@chatmansolutions", "More ways", "Share"]);
  await page.locator("#donate summary").click();
  await expect(warning).toBeVisible();
  const codes = page.locator("#donate code");
  await expect(codes).toHaveCount(3);
  for (let index = 0; index < addresses.length; index += 1) {
    await expect(codes.nth(index)).toHaveText(addresses[index]);
    const copy = page.getByRole("button", { name: copyNames[index], exact: true });
    await expect(copy).toBeVisible();
    await expect(copy).toHaveAttribute("data-copy", "");
    await expect(copy).toHaveAttribute("data-url", addresses[index]);
    await expect(copy).toHaveAttribute("data-copied", "Copied");
    const copyBox = await copy.boundingBox();
    expect(copyBox.width).toBeGreaterThanOrEqual(44);
    expect(copyBox.height).toBeGreaterThanOrEqual(44);
  }
  await expect(page.locator("#donate .donate-net").nth(1)).toHaveText("ETH (Base preferred, also Ethereum mainnet and Avalanche C-Chain)");

  const share = page.getByRole("button", { name: "Share", exact: true });
  await expect(share).toBeVisible();
  await expect(share).toHaveAttribute("data-copy", "");
  await expect(share).toHaveAttribute("data-url", donateUrl);
  await expect(share).not.toHaveAttribute("data-copied", /.+/);
  await expect(share).not.toHaveAttribute("data-share", /.+/);

  const qr = page.getByRole("img", { name: "QR code that opens the Wisconsin E-Bike Database donate page" });
  await expect(qr).toBeVisible();
  await expect(qr).toHaveAttribute("src", "/images/donate-qr.png");
  const qrResponse = await page.request.get("/images/donate-qr.png");
  expect(qrResponse.status()).toBe(200);
  expect(qrResponse.headers()["content-type"] || "").toContain("image/png");
  async function expectWhiteQr() {
    const colors = await page.locator(".donate-qr").evaluate((el) => {
      const img = el.querySelector("img");
      const frame = getComputedStyle(el);
      const image = getComputedStyle(img);
      return { frame: frame.backgroundColor, image: image.backgroundColor, filter: image.filter };
    });
    expect(colors.frame).toBe("rgb(255, 255, 255)");
    expect(colors.image).toBe("rgb(255, 255, 255)");
    expect(colors.filter).toBe("none");
  }
  await expectWhiteQr();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  const shareBox = await share.boundingBox();
  expect(stripeBox.width).toBeGreaterThan(shareBox.width);
  expect(stripeBox.height).toBeGreaterThan(shareBox.height);

  const closedOrder = ["Donate with Stripe", "$TheChatman", "@chatmansolutions", "More ways", "Share"];
  async function tabOrder() {
    return page.locator("#donate").evaluate((root) => {
      return [...root.querySelectorAll("a, button, summary")]
        .filter((el) => {
          if (el.closest("[hidden]")) return false;
          const group = el.closest("details");
          if (group && !group.open && el.tagName !== "SUMMARY") return false;
          return true;
        })
        .map((el) => (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim());
    });
  }
  expect(await tabOrder()).toEqual([
    ...closedOrder.slice(0, 4),
    ...copyNames,
    "Share",
  ]);
  await stripe.focus();
  await expect(stripe).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(cash).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(venmo).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("#donate summary")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: copyNames[0], exact: true })).toBeFocused();

  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: copyNames[0], exact: true }).click();
  await expect(page.locator("[data-toast-text]")).toHaveText("Copied");
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(addresses[0]);
  await share.click();
  await expect(page.locator("[data-toast-text]")).toHaveText("Link copied");
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(donateUrl);

  await expectClean(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.evaluate(() => localStorage.setItem("webdb-mode", "dark"));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
  await page.locator("#donate summary").click();
  await expectWhiteQr();
  const darkOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(darkOverflow).toBeLessThanOrEqual(1);
  await expectClean(page);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/support/#donate");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
  await page.locator("#donate summary").click();
  await expectWhiteQr();
  const wideOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wideOverflow).toBeLessThanOrEqual(1);
  await expectClean(page);

  const csp = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://script.google.com https://script.googleusercontent.com; form-action https://script.google.com; worker-src 'self'; manifest-src 'self'; base-uri 'self'; object-src 'none'";
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute("content", csp);
  const scripts = await page.locator("script[src]").evaluateAll((els) => els.map((el) => el.getAttribute("src")));
  expect(scripts).toContain("/scripts/share-boot.js");
  for (const src of scripts) {
    expect(src.startsWith("/")).toBeTruthy();
    expect(src.toLowerCase()).not.toContain("stripe");
  }
  await expect(page.locator('script[src*="stripe"], iframe')).toHaveCount(0);

  await page.goto("/thanks/");
  await expect(page.getByRole("heading", { level: 1, name: "Thanks" })).toBeVisible();
  await expect(page.getByText("The report was submitted. Nothing is published until it is checked against the source.")).toBeVisible();
  await expect(page.locator('a[href*="donate.stripe.com"]')).toHaveCount(0);
  await page.goto("/report-error/");
  await expect(page.locator("input[name='source']")).toHaveValue("report");
  await expect(page.getByText("Your note comes straight to me.").first()).toBeVisible();

  mkdirSync("test-results/screenshots", { recursive: true });
  async function shoot(name, width, height, mode, openCrypto) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: mode });
    await page.goto("/support/#donate", { waitUntil: "load" });
    await page.evaluate((value) => localStorage.setItem("webdb-mode", value), mode);
    await page.reload({ waitUntil: "load" });
    await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
    if (openCrypto) await page.locator("#donate summary").click();
    if (openCrypto && width < 900) {
      await page.locator(".tabbar").evaluate((el) => { el.style.display = "none"; });
    }
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `test-results/screenshots/${name}.png`, fullPage: true });
  }
  await shoot("donate-390-light", 390, 844, "light", false);
  await shoot("donate-1280-light", 1280, 800, "light", false);
  await shoot("donate-390-crypto", 390, 844, "light", true);
  await shoot("donate-1280-dark-crypto", 1280, 800, "dark", true);
});

test("screenshots at phone and desktop sizes", async ({ page }) => {
  test.setTimeout(180000);
  mkdirSync("test-results/screenshots", { recursive: true });
  const shots = [
    ["home", "/"],
    ["map", "/wi/"],
    ["waukesha", "/wi/waukesha/"],
    ["barron", "/wi/barron/"],
    ["walworth", "/wi/walworth/"],
    ["waukesha-c2", "/wi/waukesha/c2/"],
    ["progress", "/progress/"],
  ];
  for (const [name, path] of shots) {
    for (const mode of name === "home" || name === "waukesha" || name === "map" ? ["light", "dark"] : ["light"]) {
      await page.addInitScript((value) => localStorage.setItem("webdb-mode", value), mode);
      for (const [width, height] of [[390, 844], [1280, 800]]) {
        await page.setViewportSize({ width, height });
        await page.goto(path, { waitUntil: "load" });
        await page.evaluate(() => document.fonts.ready);
        await page.evaluate(() => Promise.all([...document.getAnimations()].filter((animation) => {
          const timing = animation.effect && animation.effect.getTiming();
          return !timing || timing.iterations !== Infinity;
        }).map((animation) => animation.finished)));
        await page.screenshot({
          path: `test-results/screenshots/${name}-${mode}-${width}x${height}.png`,
          fullPage: true,
        });
      }
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  const image = await page.request.get("/og/wi.png");
  expect(image.status()).toBe(200);
  const bytes = await image.body();
  writeFileSync("test-results/screenshots/og-waukesha.png", bytes);
  await page.goto("/og/wi.png");
  await page.screenshot({ path: "test-results/screenshots/og-waukesha-1280x800.png" });
  await page.goto("/wi/waukesha/");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/og\/wi\.png$/);
});

function boxesOverlap(a, b) {
  if (!a || !b) return false;
  const x = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const y = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return x > 1 && y > 1;
}

test("home baseline section keeps heading and copy close", async ({ page }) => {
  for (const [width, height] of [[390, 844], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const gaps = await page.locator("section.below").evaluate((el) => {
      const kids = [...el.children].map((child) => child.getBoundingClientRect());
      return {
        headingToCopy: kids[1].top - kids[0].bottom,
        childCount: kids.length,
        lefts: kids.map((box) => Math.round(box.left)),
      };
    });
    expect(gaps.childCount).toBe(2);
    expect(gaps.headingToCopy).toBeGreaterThanOrEqual(0);
    expect(gaps.headingToCopy).toBeLessThanOrEqual(16);
    expect(new Set(gaps.lefts).size).toBe(1);
  }
});

test("homepage stays compact and mobile Map and Counties leave the top of /", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("section.below a.btn")).toHaveCount(0);
  await expect(page.getByRole("link", { name: / map$/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: / state and .+ rules$/ })).toHaveCount(0);
  const homeText = await page.locator("main").innerText();
  expect(homeText).not.toMatch(/\d+ of \d+ [A-Za-z .]+ (counties|boroughs|parishes|places) are verified\./i);
  await expect(page.getByRole("heading", { name: "State law is the baseline" })).toBeVisible();
  await expect(page.locator("section.below")).toContainText("states are live");
  await expect(page.locator("section.below").getByRole("link", { name: "Progress" })).toHaveAttribute("href", "/progress/");

  const mapTab = page.locator(".tabbar a").filter({ hasText: "Map" });
  const countiesTab = page.locator(".tabbar a").filter({ hasText: /Counties|Places|Boroughs|Parishes/ });
  await expect(mapTab).toHaveAttribute("href", "/map/");
  await expect(countiesTab).toHaveAttribute("href", "/#browse-states");

  await mapTab.click();
  await expect(page).toHaveURL(/\/map\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "US map" })).toBeVisible();
  await expect(page.locator(".tilemap")).toBeVisible();
  await expect(page.locator("#us-map-state")).toBeVisible();
  await expect(page.locator(".us-map-live a").first()).toBeVisible();
  await expectClean(page);

  await page.goto("/");
  const browseBefore = await page.locator("#browse-states").evaluate((el) => el.getBoundingClientRect().top);
  await expect(page.locator(".tabbar a").filter({ hasText: "Home" })).toHaveClass(/on/);
  await countiesTab.click();
  await expect(page).toHaveURL(/\/#browse-states$/);
  await expect(countiesTab).toHaveClass(/on/);
  await expect(countiesTab).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".tabbar a").filter({ hasText: "Home" })).not.toHaveClass(/on/);
  await expect(page.locator(".tabbar a").filter({ hasText: "Home" })).not.toHaveAttribute("aria-current", "page");
  await expect(page.locator("#browse-states")).toBeInViewport();
  await expect(page.getByRole("heading", { name: "Live states" })).toBeInViewport();
  await expect(page.locator("section.home-counties")).toHaveCount(1);
  await expect(page.locator("#counties")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Browse counties by state" })).toBeVisible();
  await expect(page.locator("#browse-counties-state")).toBeVisible();
  await expect(page.getByRole("button", { name: "Open state counties" })).toBeVisible();
  const browseAfter = await page.locator("#browse-states").evaluate((el) => el.getBoundingClientRect().top);
  expect(browseAfter).toBeLessThanOrEqual(browseBefore);
  expect(browseAfter).toBeLessThan(200);

  await page.goto("/wi/");
  await expect(page.locator(".tabbar a").filter({ hasText: "Map" })).toHaveAttribute("href", "/wi/");
  await expect(page.locator(".tabbar a").filter({ hasText: /Counties|Places|Boroughs|Parishes/ })).toHaveAttribute("href", "/wi/#counties");
  await page.goto("/wi/waukesha/");
  await expect(page.locator(".tabbar a").filter({ hasText: "Map" })).toHaveAttribute("href", "/wi/");
  await expect(page.locator(".tabbar a").filter({ hasText: /Counties|Places|Boroughs|Parishes/ })).toHaveAttribute("href", "/wi/#counties");
  await page.locator(".tabbar a").filter({ hasText: /Counties|Places|Boroughs|Parishes/ }).click();
  await expect(page).toHaveURL(/\/wi\/#counties$/);
  await expect(page.locator("#counties")).toBeVisible();
  await page.goto("/wi/");
  await page.locator(".tabbar a").filter({ hasText: /Counties|Places|Boroughs|Parishes/ }).click();
  await expect(page).toHaveURL(/\/wi\/#counties$/);
  await expect(page.locator(".tabbar a").filter({ hasText: /Counties|Places|Boroughs|Parishes/ })).toHaveClass(/on/);
  await expect(page.locator(".tabbar a").filter({ hasText: "Map" })).not.toHaveClass(/on/);
});

test("footer social links, contact form, and wide map columns", async ({ page }) => {
  test.setTimeout(180000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".tabbar a")).toHaveCount(4);
  const social = page.locator("footer .social.icons a");
  await expect(social).toHaveCount(3);
  await expect(social.nth(0)).toHaveAttribute("href", "https://x.com/usebikedb");
  await expect(social.nth(1)).toHaveAttribute("href", "https://www.instagram.com/usebikedb/");
  await expect(social.nth(2)).toHaveAttribute("href", "https://www.linkedin.com/company/usebikedb/");
  for (let index = 0; index < 3; index += 1) {
    const link = social.nth(index);
    const rel = await link.getAttribute("rel");
    expect(rel).toContain("noopener");
    expect(rel).toContain("me");
    await expect(link).toHaveAttribute("aria-label", /.+/);
    const box = await link.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const socialBox = await page.locator("footer .social.icons").boundingBox();
  const tabBox = await page.locator(".tabbar").boundingBox();
  expect(socialBox.y + socialBox.height).toBeLessThanOrEqual(tabBox.y + 1);
  await social.nth(0).focus();
  await expect(social.nth(0)).toBeFocused();
  const focusStyle = await social.nth(0).evaluate((el) => {
    const style = getComputedStyle(el);
    return { style: style.outlineStyle, width: parseFloat(style.outlineWidth), color: style.outlineColor };
  });
  expect(focusStyle.style).not.toBe("none");
  expect(focusStyle.width).toBeGreaterThanOrEqual(2);
  expect(focusStyle.color).not.toBe("rgba(0, 0, 0, 0)");

  await page.goto("/contact/");
  await expect(page).toHaveTitle("Contact | US eBike Database");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://ebike.chatman.solutions/contact/");
  await expect(page.getByRole("heading", { level: 1, name: "Say hello" })).toBeVisible();
  const mainText = await page.locator("main").innerText();
  expect(mainText).not.toContain("\u2014");
  await expect(page.locator("main .social.buttons a")).toHaveCount(3);
  await expect(page.getByRole("link", { name: "Report a change" }).first()).toHaveAttribute("href", "/report-error/");
  expect(mainText.toLowerCase().includes("form" + "submit")).toBe(false);
  await expect(page.getByText("Your note comes straight to me.")).toBeVisible();
  await expect(page.locator("input[name='source']")).toHaveValue("contact");
  await expect(page.locator("input[name='form_type']")).toHaveValue("contact");
  await expect(page.locator("input[name='site']")).toHaveValue("usebikedb");
  await expect(page.locator("input[name='_gotcha']")).toHaveCount(1);
  await expect(page.locator("input[name='_honey']")).toHaveCount(0);
  await expect(page.locator("#contact-form")).toHaveAttribute("action", "https://script.google.com/macros/s/AKfycbxUYPCPmpUmriiTWYrNUg3j8HW3wSVkpBk0M-GPhQRpd7FZInWZfopSGb7d8clGKnY5/exec");
  const big = await page.locator("main .social.buttons a").first().boundingBox();
  expect(big.height).toBeGreaterThanOrEqual(44);
  await page.locator("input[name='name']").focus();
  const fieldFocus = await page.locator("input[name='name']").evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(fieldFocus).not.toBe("none");
  const rideStill = await page.locator(".ride-roll").evaluate((el) => getComputedStyle(el).animationName);
  expect(rideStill).not.toBe("none");
  await expectClean(page);

  const requests = [];
  const endpoint = "https://script.google.com/macros/s/AKfycbxUYPCPmpUmriiTWYrNUg3j8HW3wSVkpBk0M-GPhQRpd7FZInWZfopSGb7d8clGKnY5/exec";
  await page.route(endpoint, async (route) => {
    requests.push(route.request());
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  await page.locator("input[name='name']").fill("Rider");
  await page.locator("input[name='email']").fill("rider@example.com");
  await page.locator("select[name='topic']").selectOption("County info");
  await page.locator("textarea[name='message']").fill("The basket has room for one short note.");
  await page.locator("#contact-form button[type='submit']").click();
  await expect(page.locator("#form-status")).toHaveText("Sent. Your note is in the basket.");
  await expect(page).toHaveURL(/\/contact\/?$/);
  expect(requests).toHaveLength(1);
  expect(requests[0].url()).toBe(endpoint);
  expect(requests[0].method()).toBe("POST");
  const headers = requests[0].headers();
  expect(headers["content-type"] || "").toContain("application/x-www-form-urlencoded");
  expect(JSON.stringify(headers)).not.toContain("application/json");
  const body = new URLSearchParams(requests[0].postData() || "");
  expect(body.get("source")).toBe("contact");
  expect(body.get("form_type")).toBe("contact");
  expect(body.get("site")).toBe("usebikedb");
  expect(body.get("topic")).toBe("County info");
  expect(body.get("name")).toBe("Rider");
  expect(body.get("email")).toBe("rider@example.com");
  expect(body.get("_gotcha")).toBe("");
  expect(body.get("message")).toBe("Site: US eBike Database\nTopic: County info\n\nThe basket has room for one short note.");

  await page.locator("input[name='name']").fill("Spam");
  await page.locator("input[name='email']").fill("spam@example.com");
  await page.locator("select[name='topic']").selectOption("Other");
  await page.locator("textarea[name='message']").fill("This note should stay on the bike.");
  await page.locator("input[name='_gotcha']").fill("bot", { force: true });
  const before = requests.length;
  await page.locator("#contact-form button[type='submit']").click();
  await expect(page.locator("#form-status")).toHaveText("Sent. Your note is in the basket.");
  await expect(page).toHaveURL(/\/contact\/?$/);
  expect(requests).toHaveLength(before);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  const reduced = await page.locator(".ride-roll").evaluate((el) => getComputedStyle(el).animationName);
  expect(reduced).toBe("none");
  const markReduced = await page.locator(".contact-mark").evaluate((el) => getComputedStyle(el).animationName);
  expect(markReduced).toBe("none");

  const sitemap = await page.request.get("/sitemap-core.xml");
  expect(await sitemap.text()).toContain("/contact/");
  expect((await page.request.get("/og/contact.png")).status()).toBe(200);

  async function columnBoxes() {
    return {
      map: await page.locator(".mapwrap").boundingBox(),
      list: await page.locator(".map-list").boundingBox(),
      sheet: await page.locator(".sheet").boundingBox(),
      picker: await page.locator(".mapbar .picker").boundingBox(),
    };
  }

  async function expectWideColumns() {
    await page.locator("#county-directory").evaluate((el) => {
      el.open = true;
    });
    const box = await columnBoxes();
    expect(box.list.x).toBeGreaterThan(box.map.x + box.map.width - 2);
    expect(box.sheet.x).toBeGreaterThan(box.list.x + box.list.width - 2);
    expect(box.picker.x).toBeGreaterThan(box.list.x + box.list.width - 8);
    expect(box.picker.y + box.picker.height).toBeLessThanOrEqual(box.sheet.y + 2);
    expect(boxesOverlap(box.map, box.list)).toBe(false);
    expect(boxesOverlap(box.list, box.sheet)).toBe(false);
    expect(boxesOverlap(box.map, box.sheet)).toBe(false);
    expect(boxesOverlap(box.picker, box.sheet)).toBe(false);
    expect(boxesOverlap(box.picker, box.list)).toBe(false);
    const scrolling = await page.locator(".map-list").evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        overflow: style.overflowY,
        maxHeight: style.maxHeight,
        scrolls: el.scrollHeight > el.clientHeight + 4,
      };
    });
    expect(scrolling.overflow).toBe("auto");
    expect(scrolling.maxHeight).not.toBe("none");
    expect(scrolling.scrolls).toBe(true);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    const hit = await page.evaluate(() => {
      function probe(selector) {
        const el = document.querySelector(selector);
        const rect = el.getBoundingClientRect();
        const node = document.elementFromPoint(rect.x + Math.min(24, rect.width / 2), rect.y + Math.min(40, rect.height / 2));
        const owner = node && node.closest(".mapwrap, .map-list, .sheet, .picker");
        return owner ? owner.className : "";
      }
      return { map: probe(".mapwrap"), list: probe(".map-list"), sheet: probe(".sheet") };
    });
    expect(hit.map).toContain("mapwrap");
    expect(hit.list).toContain("map-list");
    expect(hit.sheet).toContain("sheet");
    const mapFit = await page.locator(".mapwrap").evaluate((el) => {
      const style = getComputedStyle(el);
      const wrap = el.getBoundingClientRect();
      const note = el.querySelector("#map-class-note").getBoundingClientRect();
      const legend = el.querySelector(".legend").getBoundingClientRect();
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const path of el.querySelectorAll(".wimap path")) {
        const box = path.getBoundingClientRect();
        if (box.width < 0.5 && box.height < 0.5) continue;
        minX = Math.min(minX, box.left);
        minY = Math.min(minY, box.top);
        maxX = Math.max(maxX, box.right);
        maxY = Math.max(maxY, box.bottom);
      }
      const inside = (top, right, bottom, left, host) => top >= host.top - 1 && right <= host.right + 1 && bottom <= host.bottom + 1 && left >= host.left - 1;
      return {
        overflow: style.overflowY,
        scrolls: el.scrollHeight > el.clientHeight + 2,
        stateInside: inside(minY, maxX, maxY, minX, wrap),
        legendInside: inside(legend.top, legend.right, legend.bottom, legend.left, wrap),
        noteInside: inside(note.top, note.right, note.bottom, note.left, wrap),
        stateInView: minY >= 0 && maxY <= window.innerHeight + 1,
        noteInView: note.top >= 0 && note.bottom <= window.innerHeight + 1,
      };
    });
    expect(mapFit.overflow).not.toBe("auto");
    expect(mapFit.overflow).not.toBe("scroll");
    expect(mapFit.scrolls).toBe(false);
    expect(mapFit.stateInside).toBe(true);
    expect(mapFit.legendInside).toBe(true);
    expect(mapFit.noteInside).toBe(true);
    expect(mapFit.stateInView).toBe(true);
    expect(mapFit.noteInView).toBe(true);
  }

  async function expectStacked() {
    const box = await columnBoxes();
    expect(box.picker.y + box.picker.height).toBeLessThanOrEqual(box.map.y + 2);
    expect(box.sheet.y).toBeGreaterThan(box.map.y + 40);
    expect(box.list.y).toBeGreaterThanOrEqual(box.sheet.y + box.sheet.height - 2);
    expect(boxesOverlap(box.map, box.list)).toBe(false);
    expect(boxesOverlap(box.map, box.sheet)).toBe(false);
  }

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/wi/");
  await expectStacked();
  const narrowOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(narrowOverflow).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 1100, height: 800 });
  await page.goto("/wi/");
  const mid = await columnBoxes();
  expect(mid.sheet.x).toBeGreaterThan(mid.map.x + mid.map.width - 2);
  expect(mid.list.y).toBeGreaterThanOrEqual(mid.map.y + mid.map.height - 2);
  expect(mid.picker.y + mid.picker.height).toBeLessThanOrEqual(mid.map.y + 2);

  for (const [width, height] of [[1280, 800], [1280, 720], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/wi/");
    await expectWideColumns();
  }

  for (const mode of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: mode });
    await page.addInitScript((value) => localStorage.setItem("webdb-theme", value), mode);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/contact/");
    await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
    await page.locator("footer .social.icons a").first().focus();
    const outline = await page.locator("footer .social.icons a").first().evaluate((el) => {
      const style = getComputedStyle(el);
      return { style: style.outlineStyle, color: style.outlineColor };
    });
    expect(outline.style).not.toBe("none");
    expect(outline.color).not.toBe("rgba(0, 0, 0, 0)");
    await expectClean(page);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/wi/");
    await expect(page.locator("html")).toHaveAttribute("data-mode", mode);
    await expectWideColumns();
  }

  expect(errors, errors.join("\n")).toEqual([]);
});

test("trail overrides render only for counties with a different official rule", async ({ page }) => {
  await page.goto("/wi/waukesha/");
  const waukesha = page.locator("[data-trail-overrides]");
  await expect(waukesha).toBeVisible();
  await expect(waukesha.locator("[data-trail-override='TRL-0001'] .trail-name a")).toHaveAttribute("href", /kettle-moraine-state-forest-lapham-peak/);
  await expect(waukesha.locator("[data-trail-override='TRL-0007'] .trail-name a")).toHaveAttribute("href", /glacial-drumlin-state-trail/);
  await expect(waukesha.locator("[data-trail-scope]").first()).toHaveText("Managed by the Wisconsin DNR, so DNR rules apply here instead of Waukesha County's rule.");
  await expect(waukesha.locator("[data-steward-badge]")).toHaveText("Trail steward rule (not law)");
  await expect(waukesha).toContainText("Class 1 ebikes only");
  await expect(waukesha).not.toContainText("Emma Carlin");
  await expect(waukesha).not.toContainText("Lake Country");
  await expect(waukesha).not.toContainText("|");
  await expect(waukesha.locator("[data-trail-override='TRL-0001'] [data-trail-table]")).toHaveText("DNR trail table: e-bikes allowed: No");
  await expect(waukesha.locator("[data-trail-override='TRL-0007'] [data-trail-table]")).toHaveText("DNR trail table: e-bikes allowed: Yes");
  await expect(waukesha.locator("[data-trail-override='TRL-0007']")).toContainText("Class 1 and Class 3: allowed with the motor on, 15 mph limit. Class 2: not listed by DNR.");
  await expect(waukesha.locator("[data-trail-basis-quote]")).toHaveCount(2);

  await page.goto("/wi/milwaukee/");
  const milwaukee = page.locator("[data-trail-overrides]");
  await expect(milwaukee).toBeVisible();
  await expect(milwaukee.locator("[data-trail-override='TRL-0008'] .trail-name a")).toHaveAttribute("href", /hank-aaron-state-trail/);
  await expect(milwaukee.locator("[data-trail-scope]")).toHaveText("Managed by the Wisconsin DNR, so DNR rules apply here instead of Milwaukee County's rule.");
  await expect(milwaukee.locator("[data-steward-badge]")).toHaveCount(0);
  await expect(milwaukee).not.toContainText("Oak Leaf");
  await expect(milwaukee).not.toContainText("|");
  await expect(milwaukee.locator("[data-trail-table]")).toHaveText("DNR trail table: e-bikes allowed: Yes");
  await expect(milwaukee.locator("[data-trail-override='TRL-0008']")).toContainText("Class 1 and Class 3 motor-on is allowed, with a 15 mph limit. Class 2: not listed by DNR.");
  await expect(milwaukee.locator("[data-trail-basis-quote]")).toHaveCount(1);

  for (const slug of ["adams", "jefferson", "walworth", "dane"]) {
    await page.goto(`/wi/${slug}/`);
    await expect(page.locator("[data-trail-overrides]")).toHaveCount(0);
  }
});

test("search for Emma Carlin opens the Southern Unit trail", async ({ page }) => {
  await page.goto("/");
  await page.locator("#county-search").fill("Emma Carlin");
  const links = page.locator("#search-results a");
  await expect(links.first()).toBeVisible();
  const count = await links.count();
  expect(count).toBeGreaterThan(0);
  for (let index = 0; index < count; index += 1) {
    await expect(links.nth(index)).toHaveAttribute("href", /kettle-moraine-state-forest-southern-unit\/c[123]\//);
  }
  await expect(links.filter({ hasText: "Emma Carlin" }).first()).toBeVisible();
});

test("Illinois Cook, DuPage, and Will pages render verified rules", async ({ page }) => {
  await page.goto("/il/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Illinois");
  await expectClean(page);

  await page.goto("/il/cook/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Cook County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#IL-CO-001")).toBeVisible();
  await expect(page.locator("[data-trail-overrides]")).toBeVisible();
  await expect(page.locator("[data-muni-note]")).toBeVisible();

  await page.goto("/il/dupage/");
  await expect(page.locator("#IL-CO-004")).toBeVisible();
  await expect(page.locator("#IL-CO-005")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-IL-012']")).toContainText("DuPage County Division of Transportation");
  await expect(page.locator("[data-trail-override='TRL-IL-012']")).toContainText("all classes of electric bicycles are currently allowed");

  await page.goto("/il/will/");
  await expect(page.locator("#IL-CO-009")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-IL-004']")).toBeVisible();

  await page.goto("/il/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and IDNR");
  await page.goto("/il/trail/i-m-canal-state-trail/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("I&M Canal State Trail");
});

test("Michigan Oakland, Kent, and Mackinac pages render verified rules", async ({ page }) => {
  await page.goto("/mi/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Michigan");
  await expectClean(page);

  await page.goto("/mi/oakland/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Oakland County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#MI-CO-001")).toBeVisible();
  await expect(page.locator("#MI-CO-002")).toBeVisible();
  await expect(page.locator("#MI-HCMA-001")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-MI-002']")).toContainText("Paint Creek Trail");
  await expect(page.locator("[data-trail-override='TRL-MI-002']")).toContainText("Class 1 and Class 2");

  await page.goto("/mi/kent/");
  await expect(page.locator("#MI-CO-003")).toBeVisible();
  await expect(page.locator("#MI-CO-004")).toBeVisible();

  await page.goto("/mi/mackinac/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Mackinac County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("[data-muni-note]")).toBeVisible();
  await expect(page.locator("[data-muni-note]")).toContainText("City of Mackinac Island");
  await expect(page.locator("#MI-DNR-005")).toBeVisible();
  await expect(page.locator("#MI-MU-001")).toBeVisible();

  await page.goto("/mi/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and DNR");
});

test("Minnesota Dakota, Ramsey, and Hennepin pages render verified rules", async ({ page }) => {
  await page.goto("/mn/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Minnesota");
  await expectClean(page);

  await page.goto("/mn/dakota/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Dakota County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#MN-CO-002")).toBeVisible();
  await expect(page.locator("#MN-NPS-003")).toBeVisible();

  await page.goto("/mn/ramsey/");
  await expect(page.locator("#MN-CO-003")).toBeVisible();

  await page.goto("/mn/hennepin/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hennepin County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("[data-muni-note]")).toBeVisible();
  await expect(page.locator("[data-muni-note]")).toContainText("Three Rivers Park District");
  await expect(page.locator("#MN-MU-001")).toBeVisible();

  await page.goto("/mn/goodhue/");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-MN-010']")).toContainText("Cannon Valley Trail");
  await expect(page.locator("[data-trail-override='TRL-MN-010']")).toContainText("Class 1 and Class 2");
  await expect(page.locator("[data-trail-override='TRL-MN-010']")).toContainText("Class 3 e-bikes are not allowed");

  await page.goto("/mn/st-louis/");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-muni-note]")).toContainText("City of Duluth");

  await page.goto("/mn/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and DNR");
});

test("Indiana Hamilton, Lake, Porter, and Allen pages render verified rules", async ({ page }) => {
  await page.goto("/in/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Indiana");
  await expectClean(page);

  await page.goto("/in/hamilton/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hamilton County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#IN-CO-001")).toBeVisible();

  await page.goto("/in/lake/");
  await expect(page.locator("#IN-CO-002")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-IN-004']")).toContainText("Indiana Dunes");

  await page.goto("/in/porter/");
  await expect(page.locator("#IN-CO-003")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-IN-004']")).toBeVisible();

  await page.goto("/in/allen/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Allen County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("[data-muni-note]")).toBeVisible();
  await expect(page.locator("[data-muni-note]")).toContainText("City of Fort Wayne");
  await expect(page.locator("#IN-MU-001")).toBeVisible();

  await page.goto("/in/monroe/");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-muni-note]")).toContainText("City of Bloomington Parks and Recreation");
  await expect(page.locator("#IN-MU-002")).toBeVisible();

  await page.goto("/in/elkhart/");
  await expect(page.getByText("Pending verification").first()).toBeVisible();

  await page.goto("/in/lagrange/");
  await expect(page.getByText("Pending verification").first()).toBeVisible();

  await page.goto("/in/marion/");
  await expect(page.getByText("Pending verification").first()).toBeVisible();

  await page.goto("/in/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and DNR");
});

test("Iowa Dickinson, Polk, Clinton, and Story pages render verified rules", async ({ page }) => {
  await page.goto("/ia/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Iowa");
  await expectClean(page);

  await page.goto("/ia/dickinson/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Dickinson County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#IA-CO-004")).toBeVisible();
  await expect(page.locator("#IA-CO-004")).toContainText("2026-08-12");
  await expect(page.locator("[data-trail-override='TRL-IA-001']")).toContainText("Dickinson County Trails Board");
  await expect(page.locator("[data-trail-override='TRL-IA-001']")).toContainText("20 mph");

  await page.goto("/ia/polk/");
  await expect(page.locator("#IA-CO-001")).toBeVisible();

  await page.goto("/ia/clinton/");
  await expect(page.locator("#IA-CO-002")).toBeVisible();

  await page.goto("/ia/story/");
  await expect(page.locator("#IA-CO-003")).toBeVisible();

  await page.goto("/ia/johnson/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Johnson County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/ia/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and DNR");
});

test("Ohio Cuyahoga, Summit, and Franklin pages render verified rules", async ({ page }) => {
  await page.goto("/oh/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ohio");
  await expectClean(page);

  await page.goto("/oh/cuyahoga/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Cuyahoga County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#OH-CO-001")).toBeVisible();
  await expect(page.locator("#OH-NPS-001")).toBeVisible();

  await page.goto("/oh/summit/");
  await expect(page.locator("#OH-CO-002")).toBeVisible();

  await page.goto("/oh/franklin/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Franklin County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/oh/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and DNR");
  await expect(page.getByText("ORC 4511.01(SSS)").first()).toBeVisible();
});

test("Missouri Jackson, Boone, and Adair pages render verified rules", async ({ page }) => {
  await page.goto("/mo/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Missouri");
  await expectClean(page);

  await page.goto("/mo/jackson/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Jackson County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#MO-CO-001")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-MO-002']")).toContainText("Rock Island Trail");

  await page.goto("/mo/boone/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Boone County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("[data-trail-override='TRL-MO-001']")).toContainText("Katy Trail");
  await expect(page.locator("[data-muni-note]")).toContainText("City of Columbia");

  await page.goto("/mo/adair/");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/mo/st-louis/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("St. Louis County");

  await page.goto("/mo/st-louis-city/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("St. Louis city");

  await page.goto("/mo/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("RSMo 301.010(15)").first()).toBeVisible();
});

test("Nebraska Lancaster and Douglas pages render pending county rules", async ({ page }) => {
  await page.goto("/ne/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Nebraska");
  await expectClean(page);

  await page.goto("/ne/lancaster/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Lancaster County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("[data-muni-note]")).toContainText("Lincoln");

  await page.goto("/ne/douglas/");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/ne/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and NGPC");
  await expect(page.getByText("Neb. Rev. Stat. 60-614.02").first()).toBeVisible();
});

test("North Dakota Burleigh and Cass pages render pending county rules", async ({ page }) => {
  await page.goto("/nd/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("North Dakota");
  await expectClean(page);

  await page.goto("/nd/burleigh/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Burleigh County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("[data-muni-note]")).toContainText("Bismarck");

  await page.goto("/nd/cass/");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/nd/morton/");
  await expect(page.locator("[data-muni-note]")).toContainText("Mandan");

  await page.goto("/nd/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and Parks");
  await expect(page.getByText("NDCC 39-01-01(19)").first()).toBeVisible();
});

test("South Dakota Minnehaha, Pennington, and Brown pages render pending county rules", async ({ page }) => {
  await page.goto("/sd/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("South Dakota");
  await expectClean(page);

  await page.goto("/sd/minnehaha/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Minnehaha County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("[data-muni-note]")).toContainText("Sioux Falls");

  await page.goto("/sd/pennington/");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-SD-001']")).toContainText("Mickelson");
  await expect(page.locator("[data-muni-note]")).toContainText("Rapid City");

  await page.goto("/sd/brown/");
  await expect(page.locator("[data-trail-override='TRL-SD-003']")).toContainText("Aberdeen");

  await page.goto("/sd/oglala-lakota/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Oglala Lakota County");

  await page.goto("/sd/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and GFP");
  await expect(page.getByText("SDCL 32-20B-9").first()).toBeVisible();
});

test("Kansas Johnson and Sedgwick pages render verified rules", async ({ page }) => {
  await page.goto("/ks/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Kansas");
  await expectClean(page);

  await page.goto("/ks/johnson/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Johnson County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#KS-CO-001")).toBeVisible();
  await expect(page.locator("[data-muni-note]")).toContainText("City of Olathe");

  await page.goto("/ks/sedgwick/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sedgwick County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/ks/douglas/");
  await expect(page.locator("[data-muni-note]")).toContainText("Lawrence");

  await page.goto("/ks/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("K.S.A. 8-1489").first()).toBeVisible();
});

test("Colorado Denver and Adams pages render verified rules", async ({ page }) => {
  await page.goto("/co/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Colorado");
  await expectClean(page);

  await page.goto("/co/denver/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Denver County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#CO-CO-009")).toBeVisible();

  await page.goto("/co/adams/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Adams County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#CO-CO-011")).toBeVisible();

  await page.goto("/co/boulder/");
  await expect(page.locator("[data-trail-override='TRL-CO-001']")).toContainText("U.S. 36");

  await page.goto("/co/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and CPW");
  await expect(page.getByText("C.R.S. 42-1-102(28.5)").first()).toBeVisible();
});

test("Utah Wasatch and Beaver pages render verified rules", async ({ page }) => {
  await page.goto("/ut/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Utah");
  await expectClean(page);

  await page.goto("/ut/wasatch/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Wasatch County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#UT-CO-001")).toBeVisible();
  await expect(page.locator("[data-muni-note]")).toContainText("Park City");

  await page.goto("/ut/beaver/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Beaver County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/ut/washington/");
  await expect(page.locator("[data-trail-override='TRL-UT-001']")).toContainText("Pa'rus");

  await page.goto("/ut/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("Utah Code 41-6a-102").first()).toBeVisible();
});

test("Arizona Maricopa and Apache pages render verified rules", async ({ page }) => {
  await page.goto("/az/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Arizona");
  await expectClean(page);

  await page.goto("/az/maricopa/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Maricopa County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#AZ-CO-001")).toBeVisible();
  await expect(page.locator("[data-muni-note]")).toContainText("City of Phoenix");

  await page.goto("/az/apache/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Apache County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/az/pima/");
  await expect(page.locator("#AZ-CO-003")).toBeVisible();
  await expect(page.locator("[data-muni-note]")).toContainText("City of Tucson");

  await page.goto("/az/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and ASPT");
  await expect(page.getByText("A.R.S. 28-101(29)").first()).toBeVisible();
});

test("Montana Missoula and Beaverhead pages render verified rules", async ({ page }) => {
  await page.goto("/mt/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Montana");
  await expectClean(page);

  await page.goto("/mt/missoula/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Missoula County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#MT-CO-001")).toBeVisible();
  await expect(page.locator("[data-muni-note]")).toContainText("City of Missoula");
  await expect(page.locator("[data-trail-override='TRL-MT-002']")).toContainText("Bitterroot");

  await page.goto("/mt/beaverhead/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Beaverhead County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/mt/flathead/");
  await expect(page.locator("[data-trail-override='TRL-MT-001']")).toContainText("Going-to-the-Sun");

  await page.goto("/mt/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and FWP");
  await expect(page.getByText("MCA 61-8-102(7)").first()).toBeVisible();
});

test("Idaho Ada and Adams pages render verified rules", async ({ page }) => {
  await page.goto("/id/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Idaho");
  await expectClean(page);

  await page.goto("/id/ada/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ada County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#ID-CO-001")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-ID-004']")).toContainText("Greenbelt");

  await page.goto("/id/adams/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Adams County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/id/blaine/");
  await expect(page.locator("#ID-CO-002")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-ID-005']")).toContainText("Wood River");

  await page.goto("/id/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("Idaho Code 49-106").first()).toBeVisible();
});

test("Wyoming Teton and Albany pages render verified rules", async ({ page }) => {
  await page.goto("/wy/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Wyoming");
  await expectClean(page);

  await page.goto("/wy/teton/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Teton County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#WY-CO-001")).toBeVisible();

  await page.goto("/wy/albany/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Albany County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/wy/laramie/");
  await expect(page.locator("[data-trail-override='TRL-WY-003']")).toContainText("Greenway");

  await page.goto("/wy/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("W.S. 31-1-101").first()).toBeVisible();
});

test("Nevada Clark and Carson City pages render verified rules", async ({ page }) => {
  await page.goto("/nv/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Nevada");
  await expectClean(page);

  await page.goto("/nv/clark/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Clark County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#NV-CO-001")).toBeVisible();
  await expect(page.locator("[data-muni-note]")).toContainText("Henderson");

  await page.goto("/nv/carson-city/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Carson City");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/nv/washoe/");
  await expect(page.locator("#NV-CO-002")).toBeVisible();

  await page.goto("/nv/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and NDSP");
  await expect(page.getByText("NRS 484B.017").first()).toBeVisible();
});

test("New Mexico Santa Fe and Bernalillo pages render verified rules", async ({ page }) => {
  await page.goto("/nm/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("New Mexico");
  await expectClean(page);

  await page.goto("/nm/santa-fe/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Santa Fe County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#NM-CO-001")).toBeVisible();

  await page.goto("/nm/bernalillo/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Bernalillo County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("[data-trail-override='TRL-NM-001']")).toContainText("Paseo del Bosque");

  await page.goto("/nm/los-alamos/");
  await expect(page.locator("#NM-CO-002")).toBeVisible();

  await page.goto("/nm/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and NMSP");
  await expect(page.getByText("NMSA 1978, 66-1-4.5(A)").first()).toBeVisible();
});

test("Washington King and Adams pages render verified rules", async ({ page }) => {
  await page.goto("/wa/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Washington");
  await expectClean(page);

  await page.goto("/wa/king/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("King County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#WA-CO-001")).toBeVisible();

  await page.goto("/wa/adams/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Adams County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/wa/spokane/");
  await expect(page.locator("#WA-CO-004")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-WA-002']")).toContainText("Spokane River Centennial");

  await page.goto("/wa/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("RCW 46.04.169").first()).toBeVisible();
});

test("Oregon Hood River and Baker pages render verified rules", async ({ page }) => {
  await page.goto("/or/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Oregon");
  await expectClean(page);

  await page.goto("/or/hood-river/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hood River County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#OR-CO-001")).toBeVisible();

  await page.goto("/or/baker/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Baker County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/or/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("ORS 801.258").first()).toBeVisible();
});

test("California Alameda and Alpine pages render verified rules", async ({ page }) => {
  await page.goto("/ca/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("California");
  await expectClean(page);

  await page.goto("/ca/alameda/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Alameda County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#CA-CO-001")).toBeVisible();

  await page.goto("/ca/alpine/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Alpine County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/ca/marin/");
  await expect(page.locator("#CA-CO-002")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-CA-004']")).toContainText("Point Reyes");

  await page.goto("/ca/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and CSP");
  await expect(page.getByText("CVC 312.5").first()).toBeVisible();
});

test("Alaska Anchorage and Aleutians East pages render verified rules", async ({ page }) => {
  await page.goto("/ak/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Alaska");
  await expect(page.getByRole("heading", { name: "Boroughs by name" })).toBeVisible();
  await expectClean(page);

  await page.goto("/ak/anchorage/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Anchorage Municipality");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#AK-CO-001")).toBeVisible();

  await page.goto("/ak/aleutians-east/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Aleutians East Borough");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/ak/juneau/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Juneau City and Borough");
  await expect(page.locator("#AK-CO-002")).toBeVisible();

  await page.goto("/ak/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and AK State Parks");
  await expect(page.getByText("AS 28.90.990").first()).toBeVisible();
});

test("Hawaii Honolulu and Hawaii County pages render verified rules", async ({ page }) => {
  await page.goto("/hi/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hawaii");
  await expectClean(page);

  await page.goto("/hi/honolulu/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Honolulu County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#HI-CO-001")).toBeVisible();

  await page.goto("/hi/hawaii/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hawaii County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("[data-trail-override='TRL-HI-002']")).toContainText("Crater Rim");

  await page.goto("/hi/kauai/");
  await expect(page.locator("#HI-CO-003")).toBeVisible();

  await page.goto("/hi/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and DLNR");
  await expect(page.getByText("HRS 291C-1").first()).toBeVisible();
});

test("Texas Travis and Harris pages render verified rules", async ({ page }) => {
  await page.goto("/tx/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Texas");
  await expectClean(page);

  await page.goto("/tx/travis/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Travis County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#TX-CO-001")).toBeVisible();

  await page.goto("/tx/harris/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Harris County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/tx/williamson/");
  await expect(page.locator("#TX-CO-002")).toBeVisible();

  await page.goto("/tx/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("Texas Transportation Code 664.001").first()).toBeVisible();
});

test("Florida Orange and Alachua pages render verified rules", async ({ page }) => {
  await page.goto("/fl/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Florida");
  await expectClean(page);

  await page.goto("/fl/orange/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Orange County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#FL-CO-002")).toBeVisible();

  await page.goto("/fl/alachua/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Alachua County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/fl/pinellas/");
  await expect(page.locator("#FL-CO-001")).toBeVisible();

  await page.goto("/fl/miami-dade/");
  await expect(page.locator("[data-trail-override='TRL-FL-006']")).toContainText("Shark Valley");

  await page.goto("/fl/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and FSP");
  await expect(page.getByText("F.S. 316.003(23)").first()).toBeVisible();
});

test("North Carolina Wake and Alamance pages render verified rules", async ({ page }) => {
  await page.goto("/nc/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("North Carolina");
  await expectClean(page);

  await page.goto("/nc/wake/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Wake County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#NC-CO-001")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-NC-005']")).toContainText("Cary greenways");

  await page.goto("/nc/alamance/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Alamance County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/nc/forsyth/");
  await expect(page.locator("#NC-CO-002")).toBeVisible();

  await page.goto("/nc/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("N.C.G.S. 20-4.01(7a)").first()).toBeVisible();
});

test("Virginia Arlington and independent city pages keep distinct slugs", async ({ page }) => {
  await page.goto("/va/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Virginia");
  await expectClean(page);

  await page.goto("/va/arlington/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Arlington County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#VA-CO-001")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-VA-001']")).toContainText("W&OD");

  await page.goto("/va/accomack/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Accomack County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/va/fairfax/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Fairfax County");

  await page.goto("/va/fairfax-city/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Fairfax city");

  await page.goto("/va/richmond/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Richmond County");

  await page.goto("/va/richmond-city/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Richmond city");

  await page.goto("/va/virginia-beach-city/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Virginia Beach city");
  await expect(page.locator("#VA-CO-005")).toBeVisible();

  await page.goto("/va/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("Va. Code 46.2-100").first()).toBeVisible();
});

test("Tennessee Hamilton and Anderson pages render municipal notices", async ({ page }) => {
  await page.goto("/tn/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Tennessee");
  await expectClean(page);

  await page.goto("/tn/hamilton/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hamilton County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("#TN-MU-005")).toBeVisible();

  await page.goto("/tn/anderson/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Anderson County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/tn/washington/");
  await expect(page.locator("#TN-MU-001")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-TN-005']")).toContainText("Tweetsie");

  await page.goto("/tn/blount/");
  await expect(page.locator("[data-trail-override='TRL-TN-001']")).toContainText("Cades Cove");

  await page.goto("/tn/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and TSP");
  await expect(page.getByText("T.C.A. 55-8-301").first()).toBeVisible();
});

test("Georgia DeKalb and Appling pages render verified rules", async ({ page }) => {
  await page.goto("/ga/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Georgia");
  await expectClean(page);

  await page.goto("/ga/dekalb/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("DeKalb County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#GA-CO-001")).toBeVisible();

  await page.goto("/ga/appling/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Appling County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/ga/cherokee/");
  await expect(page.locator("#GA-CO-002")).toBeVisible();

  await page.goto("/ga/forsyth/");
  await expect(page.locator("#GA-CO-003")).toBeVisible();

  await page.goto("/ga/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("O.C.G.A. 40-6-300").first()).toBeVisible();
});

test("South Carolina Charleston and Abbeville pages render verified rules", async ({ page }) => {
  await page.goto("/sc/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("South Carolina");
  await expectClean(page);

  await page.goto("/sc/charleston/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Charleston County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#SC-CO-001")).toBeVisible();

  await page.goto("/sc/abbeville/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Abbeville County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/sc/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("S.C. Code 56-1-10(29)").first()).toBeVisible();
});

test("Alabama Baldwin and Autauga pages render municipal notices", async ({ page }) => {
  await page.goto("/al/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Alabama");
  await expectClean(page);

  await page.goto("/al/baldwin/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Baldwin County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("#AL-MU-001")).toBeVisible();
  await expect(page.locator("#AL-MU-002")).toBeVisible();
  await expect(page.locator("#AL-MU-003")).toBeVisible();

  await page.goto("/al/autauga/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Autauga County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/al/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("Ala. Code 32-1-1.1(16)").first()).toBeVisible();
});

test("Kentucky Jefferson and Adair pages render verified rules", async ({ page }) => {
  await page.goto("/ky/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Kentucky");
  await expectClean(page);

  await page.goto("/ky/jefferson/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Jefferson County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#KY-CO-001")).toBeVisible();

  await page.goto("/ky/adair/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Adair County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/ky/fayette/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Fayette County");
  await expect(page.locator("#KY-CO-002")).toBeVisible();

  await page.goto("/ky/campbell/");
  await expect(page.locator("#KY-MU-001")).toBeVisible();

  await page.goto("/ky/edmonson/");
  await expect(page.locator("[data-trail-override='TRL-KY-003']")).toContainText("Mammoth Cave");

  await page.goto("/ky/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and KSP");
  await expect(page.getByText("KRS 189.010").first()).toBeVisible();
});

test("Louisiana Orleans and Acadia pages render Parish labels", async ({ page }) => {
  await page.goto("/la/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Louisiana");
  await expect(page.getByRole("heading", { name: "Parishes by name" })).toBeVisible();
  await expect(page.getByText("Browse all 64 Louisiana parishes")).toBeVisible();
  await expectClean(page);

  await page.goto("/la/orleans/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Orleans Parish");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Parishes", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "All parishes" })).toBeVisible();

  await page.goto("/la/acadia/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Acadia Parish");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/la/st-tammany/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("St. Tammany Parish");
  await expect(page.locator("#LA-MU-001")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-LA-005']")).toContainText("Mandeville Trailhead");

  await page.goto("/la/de-soto/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("De Soto Parish");

  await page.goto("/la/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("La. R.S. 32:1(25)").first()).toBeVisible();
  await expect(page.getByText("baseline under parish ordinances")).toBeVisible();
});

test("Mississippi Hinds and Adams pages render pending counties", async ({ page }) => {
  await page.goto("/ms/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Mississippi");
  await expectClean(page);

  await page.goto("/ms/hinds/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hinds County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/ms/adams/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Adams County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/ms/union/");
  await expect(page.locator("#MS-AG-001")).toBeVisible();

  await page.goto("/ms/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("Miss. Code 63-3-103(l)").first()).toBeVisible();
});

test("Arkansas Benton and Arkansas County pages render municipal notices", async ({ page }) => {
  await page.goto("/ar/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Arkansas");
  await expectClean(page);

  await page.goto("/ar/benton/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Benton County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("#AR-MU-002")).toBeVisible();
  await expect(page.locator("#AR-MU-003")).toBeVisible();

  await page.goto("/ar/arkansas/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Arkansas County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/ar/garland/");
  await expect(page.locator("#AR-MU-001")).toBeVisible();

  await page.goto("/ar/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("Ark. Code Ann. 27-51-1701 and 27-51-1702").first()).toBeVisible();
});

test("Maryland Baltimore County and Baltimore city keep distinct slugs", async ({ page }) => {
  await page.goto("/md/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Maryland");
  await expectClean(page);

  await page.goto("/md/montgomery/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Montgomery County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#MD-CO-001")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-MD-003']")).toContainText("Chesapeake and Ohio Canal Towpath");
  await expect(page.locator("[data-trail-override='TRL-MD-004']")).toContainText("Capital Crescent Trail");

  await page.goto("/md/baltimore/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Baltimore County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/md/baltimore-city/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Baltimore city");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#MD-CO-004")).toBeVisible();

  await page.goto("/md/allegany/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Allegany County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/md/prince-georges/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Prince George's County");
  await expect(page.locator("#MD-CO-002")).toBeVisible();

  await page.goto("/md/anne-arundel/");
  await expect(page.locator("#MD-CO-003")).toBeVisible();

  await page.goto("/md/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and Maryland DNR");
  await expect(page.getByText("Md. Code, Transportation section 11-117.1").first()).toBeVisible();
});

test("Oklahoma Oklahoma County and Adair pages render municipal notices", async ({ page }) => {
  await page.goto("/ok/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Oklahoma");
  await expectClean(page);

  await page.goto("/ok/oklahoma/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Oklahoma County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("#OK-MU-001")).toBeVisible();

  await page.goto("/ok/adair/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Adair County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/ok/tulsa/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Tulsa County");
  await expect(page.locator("#OK-AG-001")).toBeVisible();

  await page.goto("/ok/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("47 O.S. 1-104").first()).toBeVisible();
});

test("Delaware New Castle and Kent pages render pending counties", async ({ page }) => {
  await page.goto("/de/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Delaware");
  await expectClean(page);

  await page.goto("/de/new-castle/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("New Castle County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("#DE-NPS-001")).toBeVisible();

  await page.goto("/de/kent/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Kent County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/de/sussex/");
  await expect(page.locator("#DE-MUN-001")).toBeVisible();

  await page.goto("/de/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("21 Del. C. 101(18)").first()).toBeVisible();
});

test("West Virginia Kanawha and Barbour pages render pending counties", async ({ page }) => {
  await page.goto("/wv/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("West Virginia");
  await expectClean(page);

  await page.goto("/wv/kanawha/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Kanawha County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/wv/barbour/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Barbour County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/wv/ohio/");
  await expect(page.locator("#WV-MU-001")).toBeVisible();

  await page.goto("/wv/fayette/");
  await expect(page.locator("#WV-NPS-001")).toBeVisible();

  await page.goto("/wv/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and State Parks");
  await expect(page.getByText("W. Va. Code 17C-1-70").first()).toBeVisible();
});

test("Pennsylvania Montgomery and York pages render verified county rules", async ({ page }) => {
  await page.goto("/pa/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Pennsylvania");
  await expectClean(page);

  await page.goto("/pa/montgomery/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Montgomery County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#PA-CO-001")).toBeVisible();

  await page.goto("/pa/york/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("York County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#PA-CO-002")).toBeVisible();

  await page.goto("/pa/allegheny/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Allegheny County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/pa/bucks/");
  await expect(page.locator("#PA-MU-001")).toBeVisible();

  await page.goto("/pa/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and PA DCNR");
  await expect(page.getByText("75 Pa.C.S. section 102").first()).toBeVisible();
});

test("New York New York County and Westchester pages render verified rules", async ({ page }) => {
  await page.goto("/ny/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("New York");
  await expectClean(page);

  await page.goto("/ny/new-york/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("New York County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#NY-CO-001")).toBeVisible();

  await page.goto("/ny/westchester/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Westchester County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#NY-CO-005")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-NY-009']")).toContainText("Westchester County Trailway");

  await page.goto("/ny/albany/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Albany County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#NY-CO-006")).toBeVisible();

  await page.goto("/ny/nassau/");
  await expect(page.locator("#NY-MU-001")).toBeVisible();

  await page.goto("/ny/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and NYS Parks");
  await expect(page.getByText("N.Y. Veh. & Traf. Law section 102-c").first()).toBeVisible();
});

test("New Jersey Bergen and Essex pages render the 2026 statute overhaul", async ({ page }) => {
  await page.goto("/nj/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("New Jersey");
  await expectClean(page);

  await page.goto("/nj/bergen/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Bergen County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#NJ-CO-001")).toBeVisible();

  await page.goto("/nj/monmouth/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Monmouth County");
  await expect(page.locator("[data-county-answer]")).toBeVisible();
  await expect(page.locator("#NJ-CO-002")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-NJ-001']")).toContainText("Sandy Hook Multi Use Path");
  await expect(page.locator("[data-trail-override='TRL-NJ-008']")).toContainText("Asbury Park");

  await page.goto("/nj/essex/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Essex County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/nj/hudson/");
  await expect(page.locator("#NJ-MU-001")).toBeVisible();

  await page.goto("/nj/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and NJ State Park Service");
  await expect(page.getByText("P.L.2025, c.285").first()).toBeVisible();
});

test("Connecticut Hartford and Fairfield pages stay pending with municipal notices", async ({ page }) => {
  await page.goto("/ct/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Connecticut");
  await expectClean(page);

  await page.goto("/ct/hartford/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hartford County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/ct/fairfield/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Fairfield County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("#CT-MU-001")).toBeVisible();

  await page.goto("/ct/new-haven/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("New Haven County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();

  await page.goto("/ct/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and CT DEEP");
  await expect(page.getByText("Conn. Gen. Stat. section 14-1").first()).toBeVisible();
});

test("Rhode Island Providence and Newport pages stay pending with refuge notes", async ({ page }) => {
  await page.goto("/ri/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Rhode Island");
  await expectClean(page);

  await page.goto("/ri/providence/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Providence County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/ri/newport/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Newport County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("#RI-FWS-001")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-RI-005']")).toContainText("Sachuest Point");

  await page.goto("/ri/washington/");
  await expect(page.locator("#RI-MUN-001")).toBeVisible();
  await expect(page.locator("#RI-FWS-002")).toBeVisible();

  await page.goto("/ri/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and DEM");
  await expect(page.getByText("R.I. Gen. Laws 31-19.7-1").first()).toBeVisible();
});

test("New Hampshire Hillsborough and Cheshire pages stay pending with city notices", async ({ page }) => {
  await page.goto("/nh/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("New Hampshire");
  await expectClean(page);

  await page.goto("/nh/hillsborough/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hillsborough County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);

  await page.goto("/nh/cheshire/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Cheshire County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("#NH-MU-001")).toBeVisible();

  await page.goto("/nh/rockingham/");
  await expect(page.locator("#NH-MU-002")).toBeVisible();

  await page.goto("/nh/sullivan/");
  await expect(page.locator("[data-trail-override='TRL-NH-007']")).toContainText("Saint-Gaudens");

  await page.goto("/nh/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and NH DNCR");
  await expect(page.getByText("RSA 259:27-a").first()).toBeVisible();
});

test("Vermont Chittenden and Windsor pages stay pending with municipal and park notes", async ({ page }) => {
  await page.goto("/vt/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Vermont");
  await expectClean(page);

  await page.goto("/vt/chittenden/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Chittenden County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("#VT-MU-001")).toBeVisible();

  await page.goto("/vt/windsor/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Windsor County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("#VT-NPS-001")).toBeVisible();

  await page.goto("/vt/washington/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Washington County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();

  await page.goto("/vt/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and VT FPR");
  await expect(page.getByText("23 V.S.A. section 4(46)").first()).toBeVisible();
});

test("Maine Cumberland and Hancock pages stay pending with municipal and park notes", async ({ page }) => {
  await page.goto("/me/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Maine");
  await expectClean(page);

  await page.goto("/me/cumberland/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Cumberland County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("#ME-MUN-001")).toBeVisible();

  await page.goto("/me/hancock/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hancock County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("#ME-MUN-002")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-ME-001']")).toContainText("Acadia");

  await page.goto("/me/piscataquis/");
  await expect(page.locator("#ME-BSP-001")).toBeVisible();
  await expect(page.locator("[data-trail-override='TRL-ME-004']")).toContainText("Baxter");

  await page.goto("/me/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and BPL");
  await expect(page.getByText("29-A M.R.S. section 101(22-B)").first()).toBeVisible();
});

test("Massachusetts Middlesex and Nantucket pages stay pending with municipal notices", async ({ page }) => {
  await page.goto("/ma/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Massachusetts");
  await expectClean(page);

  await page.goto("/ma/middlesex/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Middlesex County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("#MA-MU-002")).toBeVisible();

  await page.goto("/ma/suffolk/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Suffolk County");
  await expect(page.getByText("Pending verification").first()).toBeVisible();
  await expect(page.locator("[data-county-answer]")).toHaveCount(0);
  await expect(page.locator("#MA-MU-001")).toBeVisible();

  await page.goto("/ma/nantucket/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Nantucket County");
  await expect(page.locator("#MA-MU-003")).toBeVisible();

  await page.goto("/ma/state-law/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and MA DCR");
  await expect(page.getByText("M.G.L. c. 90, section 1").first()).toBeVisible();
});

test("Southern Unit trail page lists Emma Carlin and John Muir", async ({ page }) => {
  await page.goto("/wi/trail/kettle-moraine-state-forest-southern-unit/");
  await expect(page.locator("[data-trail-aliases]")).toHaveText("Includes Emma Carlin and John Muir trails.");
  await expect(page.locator("[data-trail-scope]")).toHaveText("Managed by the Wisconsin DNR, so DNR rules apply here instead of the county rule.");
  await expect(page.locator("[data-trail-supplement]")).toContainText("A state trail pass is required for riders 16 years of age and older.");
  await expect(page.locator("[data-trail-note]")).not.toContainText("Jefferson");
  await expect(page.locator("[data-trail-note]")).not.toContainText("Walworth");
});

test("quick-jump dropdowns open a county or trail in two taps", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("#county-search")).toBeVisible();
  await expect(page.locator(".picker")).toBeVisible();
  await expect(page.locator("#home-jump-state")).toBeVisible();
  await expect(page.locator("#home-jump-place")).toBeVisible();
  await page.locator("#home-jump-state").selectOption("/wi/");
  await expect(page).toHaveURL(/\/wi\/$/);
  await page.goto("/");
  await page.locator("#home-jump-place").selectOption("/wi/waukesha/");
  await expect(page).toHaveURL(/\/wi\/waukesha\/c1\/$/);
  await page.goto("/wi/");
  await expect(page.locator("#map-search")).toBeVisible();
  await expect(page.locator(".mapbar .picker")).toBeVisible();
  await page.locator("#map-jump-place").selectOption("/wi/trail/badger-state-trail/");
  await expect(page).toHaveURL(/\/wi\/trail\/badger-state-trail\/c1\/$/);
  const overflowHome = await page.goto("/").then(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth));
  expect(overflowHome).toBeLessThanOrEqual(1);
  await page.goto("/wi/");
  const overflowMap = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflowMap).toBeLessThanOrEqual(1);
  await expectClean(page);
});

test("near me matches a Wisconsin county and falls back outside or when denied", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 43.0389, longitude: -87.9065 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/wi\/milwaukee\/c1\/$/);

  await context.setGeolocation({ latitude: 41.8781, longitude: -87.6298 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/il\/cook\/c1\/$/);

  await context.setGeolocation({ latitude: 42.6389, longitude: -83.2910 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/mi\/oakland\/c1\/$/);

  await context.setGeolocation({ latitude: 44.9778, longitude: -93.2650 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/mn\/hennepin\/c1\/$/);

  await context.setGeolocation({ latitude: 40.0456, longitude: -86.0086 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/in\/hamilton\/c1\/$/);

  await context.setGeolocation({ latitude: 43.4225, longitude: -95.1022 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/ia\/dickinson\/c1\/$/);

  await context.setGeolocation({ latitude: 41.4993, longitude: -81.6944 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/oh\/cuyahoga\/c1\/$/);

  await context.setGeolocation({ latitude: 39.0997, longitude: -94.5786 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/mo\/jackson\/c1\/$/);

  await context.setGeolocation({ latitude: 40.8136, longitude: -96.7026 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/ne\/lancaster\/c1\/$/);

  await context.setGeolocation({ latitude: 46.8083, longitude: -100.7837 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/nd\/burleigh\/c1\/$/);

  await context.setGeolocation({ latitude: 43.5460, longitude: -96.7313 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/sd\/minnehaha\/c1\/$/);

  await context.setGeolocation({ latitude: 38.9822, longitude: -94.6708 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/ks\/johnson\/c1\/$/);

  await context.setGeolocation({ latitude: 39.7392, longitude: -104.9903 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/co\/denver\/c1\/$/);

  await context.setGeolocation({ latitude: 40.7608, longitude: -111.8910 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/ut\/salt-lake\/c1\/$/);

  await context.setGeolocation({ latitude: 33.4484, longitude: -112.0740 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/az\/maricopa\/c1\/$/);

  await context.setGeolocation({ latitude: 46.8721, longitude: -113.9940 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/mt\/missoula\/c1\/$/);

  await context.setGeolocation({ latitude: 47.6062, longitude: -122.3321 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/wa\/king\/c1\/$/);

  await context.setGeolocation({ latitude: 45.7054, longitude: -121.5215 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/or\/hood-river\/c1\/$/);

  await context.setGeolocation({ latitude: 37.8044, longitude: -122.2712 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/ca\/alameda\/c1\/$/);

  await context.setGeolocation({ latitude: 61.2181, longitude: -149.9003 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/ak\/anchorage\/c1\/$/);

  await context.setGeolocation({ latitude: 21.3069, longitude: -157.8583 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/hi\/honolulu\/c1\/$/);

  await context.setGeolocation({ latitude: 30.2672, longitude: -97.7431 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/tx\/travis\/c1\/$/);

  await context.setGeolocation({ latitude: 28.5383, longitude: -81.3792 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/fl\/orange\/c1\/$/);

  await context.setGeolocation({ latitude: 35.7796, longitude: -78.6382 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/nc\/wake\/c1\/$/);

  await context.setGeolocation({ latitude: 38.8816, longitude: -77.0910 });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page).toHaveURL(/\/va\/arlington\/c1\/$/);

  await context.setGeolocation({ latitude: 43.6532, longitude: -79.3832 });
  await page.goto("/wi/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.locator("[data-near-status]")).toHaveText("You are outside the live states. Search or pick a live state instead.");
  await expect(page).toHaveURL(/\/wi\/$/);

  await context.clearPermissions();
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = function (_success, error) {
      error({ code: 1, message: "denied", PERMISSION_DENIED: 1 });
    };
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.locator("[data-near-status]")).toHaveText("Location permission was denied. Search or pick a county instead.");
  await expectClean(page);
});

test("homepage stays compact with one county browse dropdown", async ({ page }) => {
  const live = liveStates();
  for (const [width, height] of [[390, 844], [1280, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.locator("#browse-states")).toHaveCount(1);
    await expect(page.locator("section.home-counties")).toHaveCount(1);
    await expect(page.locator("#live-states-directory")).toBeVisible();
    expect(await page.locator("#live-states-directory").evaluate((el) => el.open)).toBe(false);
    await expect(page.locator("#county-directory")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Browse counties by state" })).toBeVisible();
    const select = page.locator("#browse-counties-state");
    await expect(select).toBeVisible();
    await expect(select.locator("option")).toHaveCount(live.length + 1);
    await expect(select.locator("option", { hasText: "Wisconsin (72 counties)" })).toHaveCount(1);
    await expect(select.locator("option", { hasText: "Alaska (30 boroughs)" })).toHaveCount(1);
    await expect(select.locator("option", { hasText: "Louisiana (64 parishes)" })).toHaveCount(1);
    const homeHtml = await page.content();
    expect(homeHtml).not.toContain('href="/wi/waukesha/"');
    expect(homeHtml).not.toContain("Browse all 72 Wisconsin counties");
    for (const state of live) {
      expect(homeHtml).toContain(`href="/${state.code}/"`);
      const count = stateData(state.code).counties.length;
      expect(homeHtml).toContain(`${state.name} (${count} ${unitPlural(state.jurisdiction_unit, true)})`);
    }
    const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(pageHeight).toBeLessThan(2800);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator(".tabbar a").filter({ hasText: /Counties|Places|Boroughs|Parishes/ }).click();
  await expect(page).toHaveURL(/\/#browse-states$/);
  await expect(page.locator(".tabbar a").filter({ hasText: /Counties|Places|Boroughs|Parishes/ })).toHaveClass(/on/);
  await expect(page.locator(".tabbar a").filter({ hasText: "Home" })).not.toHaveClass(/on/);
  await expect(page.locator("#browse-states")).toBeInViewport();
  await expect(page.locator("#browse-counties-state")).toBeInViewport();
  await expectClean(page);

  await page.locator("#browse-counties-state").selectOption("/wi/#counties");
  await expect(page).toHaveURL(/\/wi\/#counties$/);
  await expect(page.locator("#counties")).toBeVisible();
  await expect(page.locator("#county-directory")).toBeVisible();
  expect(await page.locator("#county-directory").evaluate((el) => el.open)).toBe(true);

  await page.goto("/");
  await page.locator("#browse-counties-state").evaluate((el) => {
    el.value = "/ak/#counties";
  });
  await page.getByRole("button", { name: "Open state counties" }).click();
  await expect(page).toHaveURL(/\/ak\/#counties$/);
  await expect(page.getByText("Browse all 30 Alaska boroughs")).toBeVisible();

  await page.goto("/");
  await page.locator("#browse-counties-state").evaluate((el) => {
    el.value = "/la/#counties";
  });
  await page.getByRole("button", { name: "Open state counties" }).click();
  await expect(page).toHaveURL(/\/la\/#counties$/);
  await expect(page.getByText("Browse all 64 Louisiana parishes")).toBeVisible();
});

test("A-Z county directory stays collapsed and keeps every county link in the HTML", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("#live-states-directory")).toBeVisible();
  expect(await page.locator("#live-states-directory").evaluate((el) => el.open)).toBe(false);
  await expect(page.locator("#county-directory")).toHaveCount(0);
  const homeHtml = await page.content();
  expect(homeHtml).toContain('href="/wi/"');
  expect(homeHtml).toContain('href="/ak/"');
  expect(homeHtml).toContain('href="/la/"');
  expect(homeHtml).toContain("Louisiana (64 parishes)");
  await expectClean(page);

  await page.goto("/wi/");
  const mapDir = page.locator("#county-directory");
  expect(await mapDir.evaluate((el) => el.open)).toBe(false);
  const mapHtml = await page.content();
  for (const county of counties) {
    expect(mapHtml).toContain(`href="/wi/${slugify(county.county_name)}/"`);
  }
  await mapDir.locator("summary").click();
  await expect(mapDir.getByRole("link", { name: /Waukesha County/ })).toBeVisible();
  await mapDir.getByRole("link", { name: "W", exact: true }).click();
  await expect(page.locator("#county-directory-letter-W")).toBeVisible();
  await expectClean(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await page.goto("/ak/");
  const akDir = page.locator("#county-directory");
  expect(await akDir.evaluate((el) => el.open)).toBe(false);
  await expect(page.getByText("Browse all 30 Alaska boroughs")).toBeVisible();
  const akHtml = await page.content();
  for (const county of stateData("ak").counties) {
    expect(akHtml).toContain(`href="/ak/${slugify(county.county_name, "Borough")}/"`);
  }
  await expectClean(page);

  await page.goto("/la/");
  const laDir = page.locator("#county-directory");
  expect(await laDir.evaluate((el) => el.open)).toBe(false);
  await expect(page.getByText("Browse all 64 Louisiana parishes")).toBeVisible();
  const laHtml = await page.content();
  for (const parish of stateData("la").counties) {
    expect(laHtml).toContain(`href="/la/${slugify(parish.county_name, "Parish")}/"`);
  }
  await expectClean(page);
});

test("home search stays lean until focus and finds Delafield", async ({ page }) => {
  const searchRequests = [];
  page.on("request", (request) => {
    if (request.url().includes("/search/")) searchRequests.push(request.url());
  });
  await page.goto("/");
  await expect(page.locator("#county-search")).toHaveAttribute("placeholder", "Search city, county, park, or trail...");
  await expect(page.locator("#county-search")).toHaveAttribute("data-search-scope", "all");
  expect(searchRequests.filter((url) => url.includes("/search/all.json"))).toEqual([]);
  await page.locator("#county-search").focus();
  await expect.poll(() => searchRequests.some((url) => url.includes("/search/all.json"))).toBe(true);
  await page.locator("#county-search").fill("Delafield");
  const hit = page.locator("#search-results a").filter({ hasText: "Delafield, WI · Waukesha County" });
  await expect(hit.first()).toBeVisible();
  await expect(hit.first()).toContainText("City");
  await hit.first().click();
  await expect(page).toHaveURL(/\/wi\/waukesha\/c1\/#DEL-001$/);
  await expect(page.locator("#DEL-001")).toBeVisible();
});

test("home search finds a non-Wisconsin city across live states", async ({ page }) => {
  await page.goto("/");
  await page.locator("#county-search").fill("Evanston");
  const evanston = page.locator("#search-results a").filter({ hasText: "Evanston, IL · Cook County" });
  await expect(evanston.first()).toBeVisible();
  await evanston.first().click();
  await expect(page).toHaveURL(/\/il\/cook\/c1\/#IL-MU-001$/);

  await page.goto("/");
  await page.locator("#county-search").fill("Austin TX");
  const austin = page.locator("#search-results a").filter({ hasText: /Austin, TX · / });
  await expect(austin.first()).toBeVisible();
  await austin.first().click();
  await expect(page).toHaveURL(/\/tx\/[a-z0-9-]+\/c1\/(?:#TX-MU-001)?$/);
});

test("home search finds the Hank Aaron State Trail", async ({ page }) => {
  await page.goto("/");
  await page.locator("#county-search").fill("Hank Aaron");
  const trail = page.locator("#search-results a").filter({ hasText: "Hank Aaron" });
  await expect(trail.first()).toBeVisible();
  await expect(trail.first()).toContainText("Trail");
  await expect(trail.first()).toHaveAttribute("href", /\/wi\/trail\/.+\/c[123]\//);
});

test("state search finds a city, county, park, or trail", async ({ page }) => {
  await page.goto("/wi/");
  await expect(page.locator("#map-search")).toHaveAttribute("placeholder", "Search city, county, park, or trail");
  await page.locator("#map-search").fill("Delafield");
  const hit = page.locator("#search-results a").filter({ hasText: "Delafield, WI · Waukesha County" });
  await expect(hit.first()).toBeVisible();
  await hit.first().click();
  await expect(page).toHaveURL(/\/wi\/waukesha\/c1\/#DEL-001$/);
});

async function jsonLdTypes(page) {
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  return blocks.flatMap((block) => {
    const data = JSON.parse(block);
    return (data["@graph"] || [data]).map((item) => item["@type"]);
  });
}

test("class guide page has FAQ JSON-LD, breadcrumbs, and a footer link", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("footer a[href='/guides/ebike-classes/']")).toBeVisible();
  await expect(page.locator("header a[href='/guides/ebike-classes/']")).toHaveCount(0);

  const response = await page.goto("/guides/ebike-classes/");
  expect(response?.ok()).toBeTruthy();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Class 1, 2, and 3 e-bike guide");
  await expect(page.getByRole("heading", { level: 3, name: "Class 1" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Class 2" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Class 3" })).toBeVisible();
  await expect(page.getByText("750 watts or less").first()).toBeVisible();
  await expect(page.locator(".guide-states a[href='/wi/']")).toBeVisible();
  await expect(page.locator(".guide-states a[href='/ak/']")).toBeVisible();
  const types = await jsonLdTypes(page);
  expect(types).toContain("FAQPage");
  expect(types).toContain("BreadcrumbList");
  const faq = JSON.parse(await page.locator('script[type="application/ld+json"]').nth(1).textContent())["@graph"]
    .find((item) => item["@type"] === "FAQPage");
  expect(faq.mainEntity.length).toBeGreaterThanOrEqual(5);
  expect(faq.mainEntity[0].name).toMatch(/Class 1/);
  await expectClean(page);

  const sitemap = await page.request.get("/sitemap-core.xml");
  expect(await sitemap.text()).toContain("/guides/ebike-classes/");
  expect((await page.request.get("/og/guides/ebike-classes.png")).status()).toBe(200);
});

test("state map pages keep the map first and add a verified law summary", async ({ page }) => {
  await page.goto("/wi/");
  const map = page.locator(".mapwrap");
  const guide = page.locator("#state-guide");
  await expect(map).toBeVisible();
  await expect(guide).toBeVisible();
  const mapBox = await map.boundingBox();
  const guideBox = await guide.boundingBox();
  expect(mapBox && guideBox && guideBox.y > mapBox.y).toBeTruthy();
  await expect(guide.getByRole("heading", { level: 2 })).toContainText("Wisconsin e-bike law at a glance");
  await expect(guide).toContainText("Wis. Stat. 340.01(15ph)");
  await expect(guide).toContainText("No person under 16 may operate a Class 3 e-bike");
  await expect(guide.locator("a[href='/wi/state-law/']")).toBeVisible();
  const types = await jsonLdTypes(page);
  expect(types).toContain("FAQPage");
  expect(types).toContain("BreadcrumbList");
  await guide.scrollIntoViewIfNeeded();
  await expectClean(page);

  await page.goto("/ak/");
  await expect(page.locator("#state-guide")).toContainText("does not define 'electric bicycle'");
  await expect(page.locator("#state-guide")).not.toContainText("750 watts or less, in one of 3 classes");
  const akTypes = await jsonLdTypes(page);
  expect(akTypes).toContain("FAQPage");
  expect(akTypes).toContain("BreadcrumbList");
});
