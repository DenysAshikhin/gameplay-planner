import type { Page } from "@playwright/test";
import { test, expect } from "./support";
import { AD_SCRIPT_SRC } from "../src/app/util/ads";

// The talent tree page is ad-free (agreed with its creator). The ad script, once a page with ads starts it, stays
// in the document across in-app route changes, so the page must be reached by a fresh load. (Ad requests are
// blocked in tests, but the script tag still shows whether the ad code was started.)

const hasAdScript = (page: Page) =>
  page.evaluate((src) => document.querySelector(`script[src="${src}"]`) !== null, AD_SCRIPT_SRC);

test("ordinary in-app links keep the ad script (what the talent tree links must avoid)", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect.poll(() => hasAdScript(page)).toBe(true);
  await page.getByRole("link", { name: "Zones" }).click();
  await expect(page).toHaveURL(/\/zones$/);
  expect(await hasAdScript(page)).toBe(true);
});

test("the nav bar link loads the talent tree without the ad script", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect.poll(() => hasAdScript(page)).toBe(true);
  await page.getByRole("link", { name: "Talent Tree" }).click();
  await expect(page).toHaveURL(/\/talent_tree$/);
  await expect(page.locator("#treeBoard")).toBeVisible();
  expect(await hasAdScript(page)).toBe(false);
});

test("the planner card loads the talent tree without the ad script", async ({ page }) => {
  await page.goto("/page_selection", { waitUntil: "networkidle" });
  await expect.poll(() => hasAdScript(page)).toBe(true);
  await page.locator('a.card[href="/talent_tree"]').click();
  await expect(page).toHaveURL(/\/talent_tree$/);
  await expect(page.locator("#treeBoard")).toBeVisible();
  expect(await hasAdScript(page)).toBe(false);
});

test("going Back to the talent tree from a page with ads drops the ad script", async ({ page }) => {
  await page.goto("/talent_tree", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: "Zones" }).click();
  await expect(page).toHaveURL(/\/zones$/);
  await expect.poll(() => hasAdScript(page)).toBe(true);
  await page.goBack();
  await expect(page).toHaveURL(/\/talent_tree$/);
  await expect(page.locator("#treeBoard")).toBeVisible();
  await expect.poll(() => hasAdScript(page)).toBe(false);
});
