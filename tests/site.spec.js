import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import { slugify } from "../src/lib/rules.mjs";

const counties = JSON.parse(readFileSync(new URL("../data/counties.json", import.meta.url), "utf8"));
const pending = ["Barron", "Iron", "Menominee", "Sawyer", "Trempealeau"];
const disclaimer = "Official posted signs and the source control. Not legal advice.";

async function expectClean(page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

test("home search finds Waukesha and the class links are present", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Wisconsin e-bike rules");
  await expect(page.getByText("Counties verified: 67 of 72")).toBeVisible();
  await expectClean(page);
  await page.locator("#county-search").fill("Waukesha");
  const visible = page.locator("[data-search-row]:not([hidden])");
  await expect(visible).toHaveCount(1);
  await expect(visible.getByRole("link", { name: /Waukesha County/ })).toBeVisible();
  await page.locator("#county-search").focus();
  const outline = await page.locator("#county-search").evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");
});

test("class picker changes the Waukesha answer", async ({ page }) => {
  await page.goto("/county/waukesha/?class=1");
  const first = page.locator("[data-county-answer]:not([hidden])");
  await expect(first).toContainText("Class 1:");
  const before = await first.innerText();
  await page.locator(".class-picker a[data-class='2']").click();
  await expect(page).toHaveURL(/class=2/);
  const second = page.locator("[data-county-answer]:not([hidden])");
  await expect(second).toContainText("Class 2:");
  expect(await second.innerText()).not.toBe(before);
});

test("every county page renders, with citations and the disclaimer", async ({ page }) => {
  expect(counties).toHaveLength(72);
  for (const county of counties) {
    const slug = slugify(county.county_name);
    const response = await page.goto(`/county/${slug}/`);
    expect(response?.status(), slug).toBeLessThan(400);
    await expect(page.getByRole("heading", { level: 1, name: county.county_name })).toBeVisible();
    await expect(page.getByText(disclaimer)).toBeVisible();
    const rules = page.locator("[data-rule]:not([hidden])");
    const count = await rules.count();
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
    await page.goto(`/county/${slugify(`${name} County`)}/`);
    await expect(page.getByText("Pending verification").first()).toBeVisible();
    await expect(page.locator("[data-county-answer]")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 2, name: "State", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "DNR", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "County", exact: true })).toHaveCount(0);
  }
});

test("state page carries the disclaimer and trail list", async ({ page }) => {
  await page.goto("/state/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("State and DNR");
  await expect(page.getByText(disclaimer)).toBeVisible();
  await expect(page.getByRole("heading", { name: "State trail list" })).toBeVisible();
  await expect(page.locator("[data-rule]").first()).toBeVisible();
  const rules = page.locator("[data-rule]");
  const count = await rules.count();
  expect(count).toBeGreaterThan(10);
  for (let index = 0; index < count; index += 1) {
    const rule = rules.nth(index);
    await expect(rule.locator("[data-citation]")).not.toHaveText(/^\s*$/);
    expect(await rule.locator("a[data-source-link]").count() + await rule.locator("[data-source-onfile]").count()).toBeGreaterThan(0);
  }
});

test("report form has a honeypot and posts to FormSubmit without a live submit", async ({ page }) => {
  const requests = [];
  await page.route("https://formsubmit.co/**", async (route) => {
    requests.push(route.request());
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true }),
    });
  });
  await page.goto("/report-error/?county=waukesha");
  await expect(page.locator("input[name='_honey']")).toHaveCount(1);
  await expect(page.locator("input[name='_subject']")).toHaveValue("WEB Db error report");
  await expect(page.locator("input[name='_template']")).toHaveValue("table");
  await expect(page.locator("input[name='_captcha']")).toHaveValue("false");
  await expect(page.locator("input[name='_next']")).toHaveValue("https://ebike.chatman.solutions/report-error/thanks/");
  await expect(page.locator("select[name='county']")).toHaveValue("waukesha");
  await page.locator("textarea[name='message']").fill("The trail note is out of date.");
  await page.locator("button[type='submit']").click();
  await expect(page).toHaveURL(/\/report-error\/thanks\/?$/);
  expect(requests).toHaveLength(1);
  expect(requests[0].url()).toBe("https://formsubmit.co/ajax/f5e3fbe34f93d6f3de31b1617048d4ff");
  expect(requests[0].method()).toBe("POST");
  const body = requests[0].postDataJSON();
  expect(body.county).toBe("waukesha");
  expect(body._subject).toBe("WEB Db error report");
  expect(body._captcha).toBe("false");
});

test("honeypot skips the network", async ({ page }) => {
  let called = false;
  await page.route("https://formsubmit.co/**", async (route) => {
    called = true;
    await route.abort();
  });
  await page.goto("/report-error/");
  await page.locator("select[name='county']").selectOption("dane");
  await page.locator("textarea[name='message']").fill("This should not be sent.");
  await page.locator("input[name='_honey']").fill("spam", { force: true });
  await page.locator("button[type='submit']").click();
  await expect(page).toHaveURL(/\/report-error\/thanks\/?$/);
  expect(called).toBe(false);
});

test("axe is clean on every page type", async ({ page }) => {
  const paths = [
    "/",
    "/county/waukesha/",
    "/county/barron/",
    "/state/",
    "/how-we-verify/",
    "/sources/",
    "/changelog/",
    "/report-error/",
    "/report-error/thanks/",
    "/support/",
    "/about/",
  ];
  for (const path of paths) {
    await page.goto(path);
    await expectClean(page);
  }
  const missing = await page.goto("/not-a-real-page/");
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expectClean(page);
});

test("on-file rules use the staff statement label and placeholder citations stay off the page", async ({ page }) => {
  await page.goto("/county/walworth/");
  await expect(page.getByText("Source: written statement from county staff, on file")).toBeVisible();
  await expect(page.locator("#WAL-004")).toBeVisible();
  for (const [slug, id] of [["milwaukee", "WTO-001"], ["milwaukee", "GFD-001"], ["ozaukee", "FRE-001"], ["brown", "HOB-001"]]) {
    await page.goto(`/county/${slug}/`);
    await expect(page.locator(`#${id}`)).toHaveCount(0);
  }
  await page.goto("/changelog/");
  await expect(page.getByRole("heading", { level: 1, name: "Changelog" })).toBeVisible();
  await expect(page.locator(".log li").first()).toBeVisible();
  await page.goto("/sources/");
  await expect(page.getByText("180 sources in this snapshot.")).toBeVisible();
});

test("screenshots at phone and desktop sizes", async ({ page }) => {
  const shots = [
    ["home", "/"],
    ["verified-waukesha", "/county/waukesha/"],
    ["pending-barron", "/county/barron/"],
    ["onfile-walworth", "/county/walworth/"],
    ["state", "/state/"],
    ["changelog", "/changelog/"],
    ["report-error", "/report-error/"],
  ];
  for (const [name, path] of shots) {
    for (const [width, height] of [[390, 844], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await page.goto(path);
      await page.screenshot({
        path: `test-results/screenshots/${name}-${width}x${height}.png`,
        fullPage: true,
      });
    }
  }
});
