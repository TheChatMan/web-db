import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { readFileSync } from "node:fs";
import { slugify } from "../src/lib/rules.mjs";

const counties = JSON.parse(readFileSync(new URL("../data/counties.json", import.meta.url), "utf8"));
const pending = ["Barron", "Iron", "Menominee", "Sawyer", "Trempealeau"];
const disclaimer = "Official posted signs and the source control. Not legal advice.";

async function expectClean(page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

test("home search finds Waukesha and the class control is reachable", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Can I ride");
  await expect(page.getByText("67", { exact: true }).first()).toBeVisible();
  await expectClean(page);
  await page.locator("#county-search").fill("Waukesha");
  await expect(page.locator("#search-results a")).toHaveCount(1);
  await expect(page.locator("#search-results a")).toContainText("Waukesha County");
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

test("every county page renders, with citations and the disclaimer", async ({ page }) => {
  test.setTimeout(180000);
  expect(counties).toHaveLength(72);
  for (const county of counties) {
    const slug = slugify(county.county_name);
    const response = await page.goto(`/wi/${slug}/`);
    expect(response?.status(), slug).toBeLessThan(400);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(county.county_name);
    await expect(page.getByText(disclaimer).first()).toBeVisible();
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
    await expect(page.locator('meta[name="googlebot"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByRole("heading", { level: 2, name: "State", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "DNR", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "County", exact: true })).toHaveCount(0);
  }
  const sitemap = await page.request.get("/sitemap.xml");
  const body = await sitemap.text();
  expect(body).not.toContain("/wi/barron/");
  expect(body).toContain("/wi/waukesha/");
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

test("report form has a honeypot and posts to FormSubmit without a live submit", async ({ page }) => {
  const requests = [];
  await page.route("https://formsubmit.co/**", async (route) => {
    requests.push(route.request());
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true }) });
  });
  await page.goto("/report-error/?county=waukesha");
  await expect(page.locator("input[name='_honey']")).toHaveCount(1);
  await expect(page.locator("input[name='_subject']")).toHaveValue("WEB Db error report");
  await expect(page.locator("input[name='_template']")).toHaveValue("table");
  await expect(page.locator("input[name='_captcha']")).toHaveValue("false");
  await expect(page.locator("input[name='_next']")).toHaveValue("https://ebike.chatman.solutions/thanks/");
  await expect(page.locator("select[name='county']")).toHaveValue("waukesha");
  await page.locator("select[name='what_changed']").selectOption("sign");
  await page.locator("textarea[name='message']").fill("The trail note is out of date.");
  await page.locator("button[type='submit']").click();
  await expect(page).toHaveURL(/\/thanks\/?$/);
  expect(requests).toHaveLength(1);
  expect(requests[0].url()).toBe("https://formsubmit.co/ajax/f5e3fbe34f93d6f3de31b1617048d4ff");
  const body = requests[0].postDataJSON();
  expect(body.county).toBe("waukesha");
  expect(body._subject).toBe("WEB Db error report");
  expect(body.what_changed).toBe("sign");
});

test("honeypot skips the network", async ({ page }) => {
  let called = false;
  await page.route("https://formsubmit.co/**", async (route) => {
    called = true;
    await route.abort();
  });
  await page.goto("/report-error/");
  await page.locator("select[name='what_changed']").selectOption("missing");
  await page.locator("select[name='county']").selectOption("dane");
  await page.locator("textarea[name='message']").fill("This should not be sent.");
  await page.locator("input[name='_honey']").fill("spam", { force: true });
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
  await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
  await expectClean(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expectClean(page);
});

test("axe is clean on every page type", async ({ page }) => {
  test.setTimeout(180000);
  const paths = [
    "/",
    "/wi/",
    "/wi/waukesha/",
    "/wi/waukesha/c2/",
    "/wi/barron/",
    "/wi/walworth/",
    "/wi/state-law/",
    "/progress/",
    "/how-we-verify/",
    "/sources/",
    "/changelog/",
    "/contributors/",
    "/report-error/",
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
  const missing = await page.goto("/not-a-real-page/");
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expectClean(page);
});

test("on-file rules use the staff statement label and placeholder citations stay off the page", async ({ page }) => {
  await page.goto("/wi/walworth/");
  await expect(page.getByText("Source: written statement from county staff, on file")).toBeVisible();
  await expect(page.locator("#WAL-004")).toBeVisible();
  for (const [slug, id] of [["milwaukee", "WTO-001"], ["milwaukee", "GFD-001"], ["ozaukee", "FRE-001"], ["brown", "HOB-001"]]) {
    await page.goto(`/wi/${slug}/`);
    await expect(page.locator(`#${id}`)).toHaveCount(0);
  }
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
  const image = await page.request.get("/og/wi/waukesha.png");
  expect(image.status()).toBe(200);
  const bytes = await image.body();
  writeFileSync("test-results/screenshots/og-waukesha.png", bytes);
  await page.goto("/og/wi/waukesha.png");
  await page.screenshot({ path: "test-results/screenshots/og-waukesha-1280x800.png" });
});
