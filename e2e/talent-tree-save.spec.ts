import { test, expect } from "./support";
import type { Page } from "@playwright/test";
import { TALENT_TREE_DATA, planOrder, defaultPriorityConfig } from "../src/app/talent_tree/engine";

// "Start from: My save" (a gameplayplanner.com addition): the planner replays the class's in-game talent order from
// the imported save, then plans the rest with the original's logic.

// A real 17-point Farmer history: save slots (small 0-8, medium 9-14, large 15), Fries (slot 5) taken twice.
const FARMER_ORDER = [5, 7, 6, 8, 4, 3, 2, 1, 0, 9, 10, 14, 5, 11, 12, 13, 15];
const tree = TALENT_TREE_DATA.farmer;
const SLOTS = [...tree.small, ...tree.medium, ...tree.large];

async function importSave(page: Page, order: number[], assigned: number[]) {
  await page.addInitScript(({ order, assigned }) => {
    if (sessionStorage.getItem("tt-save-seeded")) return;
    const save = JSON.parse(localStorage.getItem("userData") ?? "{}");
    save.CurrentClass = 1;
    save.OrderAgroTalents = order;
    save.AgroTalents = assigned.map((level) => ({ assigned: level, nextAt: 0 }));
    localStorage.setItem("userData", JSON.stringify(save));
    localStorage.setItem("lastUpload", String(Date.parse("2026-10-01T12:00:00Z")));
    sessionStorage.setItem("tt-save-seeded", "1");
  }, { order, assigned });
}

function levelsOf(order: number[]) {
  const levels = new Array(16).fill(0);
  for (const slot of order) levels[slot]++;
  return levels;
}

async function openPlanner(page: Page) {
  await page.goto("/talent_tree");
  await page.locator('.tt-page[data-settings="saved"]').waitFor();
}

test("without an imported save, My save is unavailable", async ({ page }) => {
  await openPlanner(page);
  await expect(page.locator('[data-start-from="save"]')).toBeDisabled();
  await expect(page.locator("#saveNote")).toHaveText("Import your save on the Upload page to start from your own tree.");
});

test("My save starts from the player's tree and plans what comes next", async ({ page }) => {
  await importSave(page, FARMER_ORDER, levelsOf(FARMER_ORDER));
  await openPlanner(page);
  await page.locator('[data-class-id="smasher"]').click();
  await page.locator('[data-start-from="save"]').click();

  // Switches to the save's class and shows the tree as it is now.
  await expect(page.locator(".tt-class-option.active")).toHaveAttribute("data-class-id", "farmer");
  await expect(page.locator("#currentStepValue")).toHaveText("17 / 27");
  await expect(page.locator("#saveNote")).toContainText("Your Farmer tree from your save: 17 points spent.");
  const levels = levelsOf(FARMER_ORDER);
  for (const [slot, id] of SLOTS.entries()) {
    await expect(page.locator(`.tt-talent-card[data-talent-id="${id}"] .tt-talent-count`)).toHaveText(new RegExp(`^${levels[slot]}/`));
  }

  // Next talents continue from the save with the default Adaptive priorities.
  const history = FARMER_ORDER.map((slot) => SLOTS[slot]);
  const expected = planOrder("farmer", "adaptive", defaultPriorityConfig("farmer", "adaptive"), 27, history);
  expect(expected.slice(0, 17)).toEqual(history);
  await expect(page.locator("#nextTalentsList [data-talent-id]")).toHaveCount(10);
  const next = await page.locator("#nextTalentsList [data-talent-id]").evaluateAll((els: HTMLElement[]) => els.map((el) => el.dataset.talentId));
  expect(next).toEqual(expected.slice(17, 27));

  // Points can't go below what the save has spent; the choice survives a reload.
  await page.locator("#pointsInput").fill("5");
  await page.locator("#pointsInput").blur();
  await expect(page.locator("#currentStepValue")).toHaveText("17 / 17");
  await page.reload();
  await page.locator('.tt-page[data-settings="saved"]').waitFor();
  await expect(page.locator('[data-start-from="save"]')).toHaveClass(/active/);

  // Back to an empty tree.
  await page.locator('[data-start-from="scratch"]').click();
  await expect(page.locator("#currentStepValue")).toHaveText("0 / 17");
  await expect(page.locator("#saveNote")).toHaveText("");
});

test("a class without talents in the save starts from an empty tree", async ({ page }) => {
  await importSave(page, FARMER_ORDER, levelsOf(FARMER_ORDER));
  await openPlanner(page);
  await page.locator('[data-start-from="save"]').click();
  await page.locator('[data-class-id="rancher"]').click();
  await expect(page.locator("#saveNote")).toHaveText("Your save has no Rancher talents yet, so this starts from an empty tree.");
  await expect(page.locator("#currentStepValue")).toHaveText("0 / 12");
});

test("a talent order that does not match the save's levels is not used", async ({ page }) => {
  const levels = levelsOf(FARMER_ORDER);
  levels[0]++;
  await importSave(page, FARMER_ORDER, levels);
  await openPlanner(page);
  await page.locator('[data-start-from="save"]').click();
  await expect(page.locator("#saveNote")).toHaveText("Couldn't read your Farmer talents from this save, so this starts from an empty tree.");
  await expect(page.locator("#currentStepValue")).toHaveText("0 / 12");
});

// Search crawlers read the HTML the server sends: it must hold the planner (with the default settings), not a
// loading message.
test("the server sends the planner itself, not a loading message", async ({ request }) => {
  const html = await (await request.get("/talent_tree")).text();
  expect(html).not.toContain("Loading the Talent Tree Planner");
  expect(html).toContain('data-settings="default"');
  expect(html).toMatch(/<h1[^>]*>Talent Tree Planner<\/h1>/);
  expect(html).toContain("913887524gsd");
  for (const label of ["Farmer", "Smasher", "Hoer", "Harvester", "Rancher", "Freeloader", "Next 10 Talents", "Priority"]) {
    expect(html).toContain(label);
  }
  expect(html.match(/class="tt-talent-card /g)).toHaveLength(16);
});
