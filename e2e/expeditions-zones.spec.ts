import type { Locator, Page } from "@playwright/test";
import { test, expect, openSettled, domSnapshot } from "./support";

const AREA = "expeditions-zones";
const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const PARKED_MOUSE = { x: 0, y: 0 };

test.describe.configure({ timeout: 300_000 });

async function open(page: Page, route: string, name: string): Promise<void> {
  expect(await openSettled(page, route)).toMatchSnapshot([AREA, `${name}.txt`]);
}

/** Moves the mouse off any hover-popover target, then snapshots the settled DOM. */
async function snap(page: Page, name: string): Promise<void> {
  await page.mouse.move(PARKED_MOUSE.x, PARKED_MOUSE.y);
  expect(await domSnapshot(page)).toMatchSnapshot([AREA, `${name}.txt`]);
}

async function reload(page: Page, name: string): Promise<void> {
  await page.reload({ waitUntil: "networkidle" });
  await snap(page, name);
}

/** Whitelisted pets that no group could take must not render "(Group: NaN)". */
async function expectNoNaN(page: Page): Promise<void> {
  await expect(page.locator("body")).not.toContainText("NaN");
}

/** Number inputs hold "" or a finite number; reads the React-synced attribute since `.value` is sanitized to "". */
async function expectValidNumberInputs(page: Page): Promise<void> {
  const values = await page.locator("input[type=number]").evaluateAll((inputs) => inputs.map((input) => input.getAttribute("value") ?? ""));
  expect(values.length).toBeGreaterThan(0);
  expect(values.filter((value) => value !== "" && !Number.isFinite(Number(value)))).toEqual([]);
}

/** Seeds localStorage once per test session (before the first page load), like support.ts seeds the save. */
async function seedStorage(page: Page, entries: Record<string, string>): Promise<void> {
  await page.addInitScript((items) => {
    if (sessionStorage.getItem("e2e-area-seeded")) return;
    for (const [key, value] of Object.entries(items)) localStorage.setItem(key, value);
    sessionStorage.setItem("e2e-area-seeded", "1");
  }, entries);
}

/** Selects the first autocomplete option (scoped to the listbox; native <select> options also have role "option"). */
async function pickFirstOption(page: Page, input: Locator, text: string): Promise<void> {
  await input.click();
  await input.fill(text);
  await page.getByRole("listbox").getByRole("option").first().click();
}

/** Clicks a checkbox and waits for its state; controlled boxes update a render later (storage → effect), so `check()` can misfire. */
async function setChecked(box: Locator, checked: boolean): Promise<void> {
  await box.click();
  await expect(box).toBeChecked({ checked });
}

function priorityItem(page: Page, label: string): Locator {
  return page.getByRole("listitem").filter({ has: page.getByText(label, { exact: true }) });
}

/** Zone card in the A14+ "Expedition Selection" list (label div's parent holds the pin + card images). */
function zoneCard(page: Page, label: string): Locator {
  return page.locator(`xpath=//div[normalize-space(text())="${label}"]/..`);
}

async function viewportContent(page: Page): Promise<string | null> {
  return page.locator('meta[name="viewport"]').first().getAttribute("content");
}

test.describe("/zones (A<14, default save: ExpeditionFocus)", () => {
  test.use({ saveMode: "default" });

  // zones/expedition_focus.tsx:L41 L48 L55, zones/priority_list.tsx:L29, zones/page_content.tsx:L290 L291
  test("bonus ratio inputs: boundaries, per-row reset, persistence", async ({ page }) => {
    await open(page, "/zones", "zones-default-ratios-initial");
    await expectValidNumberInputs(page);
    const reinc = priorityItem(page, "Reincarnation Exp").getByLabel("Select how the bonus will be rewarded");
    const leader = priorityItem(page, "Item Rating").getByLabel("Select how the bonus will be rewarded");
    await expect(leader).toBeDisabled();
    // The leader and bonuses without a default ratio (e.g. Card Power) show an empty input.
    await expect(leader).toHaveAttribute("value", "");
    await expect(priorityItem(page, "Card Power").getByLabel("Select how the bonus will be rewarded")).toHaveAttribute("value", "");
    await expect(reinc).toHaveAttribute("value", "100");

    await reinc.fill("50");
    await snap(page, "zones-default-ratios-reinc-50");
    await reinc.fill("0");
    await snap(page, "zones-default-ratios-reinc-0");
    await reinc.fill("100");
    await snap(page, "zones-default-ratios-reinc-100");
    await reinc.fill("101");
    await snap(page, "zones-default-ratios-reinc-101-rejected");
    await reinc.fill("-1");
    await snap(page, "zones-default-ratios-reinc-negative-rejected");

    const attHp = priorityItem(page, "Attack/Hp").getByLabel("Select how the bonus will be rewarded");
    await attHp.fill("35");
    await snap(page, "zones-default-ratios-atthp-35");
    await reload(page, "zones-default-ratios-reloaded");
    await expectValidNumberInputs(page);

    await priorityItem(page, "Attack/Hp").getByAltText("reset, 2 arrows in a circle").click();
    await snap(page, "zones-default-ratios-atthp-reset");
    await reload(page, "zones-default-ratios-reset-reloaded");
  });

  // zones/expedition_focus.tsx:L48, zones/priority_list.tsx:L29 (drag reorder + list reset)
  test("priority list drag reorder, reset to default, persistence", async ({ page }) => {
    await open(page, "/zones", "zones-default-priority-initial");
    const source = priorityItem(page, "Reincarnation Exp").getByText("Reincarnation Exp", { exact: true });
    const target = priorityItem(page, "Card Power");
    const from = await source.boundingBox();
    const to = await target.boundingBox();
    if (from === null || to === null) throw new Error("priority items are not visible");
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2, to.y + 5, { steps: 30 });
    await page.mouse.up();
    await snap(page, "zones-default-priority-reinc-dragged-top");
    await expect(priorityItem(page, "Reincarnation Exp").getByLabel("Select how the bonus will be rewarded")).toBeDisabled();
    await expectValidNumberInputs(page);
    await reload(page, "zones-default-priority-dragged-reloaded");

    await page.getByAltText("reset, 2 arrows in a circle").first().click();
    await snap(page, "zones-default-priority-reset");
    await reload(page, "zones-default-priority-reset-reloaded");
  });

  // zones/page_content.tsx:L290 L291 (targetWave reset on save load), zones/expedition_focus.tsx:L41
  test("time to clear: zone, wave boundaries, team; reload resets", async ({ page }) => {
    await open(page, "/zones", "zones-default-ttc-initial");
    await expectValidNumberInputs(page);
    const wave = page.getByLabel("What wave we want to get to");
    await wave.fill("50");
    await snap(page, "zones-default-ttc-wave-50");
    await wave.fill("0");
    await snap(page, "zones-default-ttc-wave-0-rejected");

    await page.getByLabel("Select which zone to run to use").selectOption({ label: "Cheddar Plain" });
    await snap(page, "zones-default-ttc-zone-cheddar");
    await wave.fill("40");
    await snap(page, "zones-default-ttc-cheddar-wave-40");
    await page.getByLabel("Select which team to use").selectOption({ label: "Loadout 2" });
    await snap(page, "zones-default-ttc-team-2");

    await page.getByLabel("Select which zone to run to use").selectOption({ label: "Next Unlock" });
    await snap(page, "zones-default-ttc-next-unlock");
    await reload(page, "zones-default-ttc-reloaded");
  });
});

test.describe("/zones (A>=14, latest save: CardFocus)", () => {
  // zones/card_focus.tsx:L294 (current/recommended zones + pins derived from save), zones/page_content.tsx:L291
  test("expedition pins and current/recommended presets", async ({ page }) => {
    await open(page, "/zones", "zones-latest-pins-initial");
    await zoneCard(page, "Cheddar Plain").getByAltText("push pin").click();
    await snap(page, "zones-latest-pins-cheddar-pinned");
    await zoneCard(page, "Orange Mountain").getByAltText("push pin").click();
    await snap(page, "zones-latest-pins-orange-unpinned");

    const presetSelect = page.getByLabel("Specify which custom preset to load in");
    await presetSelect.selectOption("recommended");
    await snap(page, "zones-latest-pins-recommended");
    await presetSelect.selectOption("current");
    await snap(page, "zones-latest-pins-current");
    await reload(page, "zones-latest-pins-reloaded");
  });

  // zones/card_focus.tsx:L318 (client_card_presets), L294
  test("custom presets: name validation, save, load, delete, persistence", async ({ page }) => {
    await open(page, "/zones", "zones-latest-presets-initial");
    const name = page.getByLabel("Specify name of the current preset to save it under");
    const save = page.getByRole("button", { name: "Save Current" });
    await expect(save).toBeDisabled();
    await name.fill("   ");
    await expect(save).toBeDisabled();
    await name.fill(" Current ");
    await expect(save).toBeDisabled();
    await name.fill("recommended");
    await expect(save).toBeDisabled();

    await zoneCard(page, "Cheddar Plain").getByAltText("push pin").click();
    await name.fill("Farm Run");
    await expect(save).toBeEnabled();
    await save.click();
    await snap(page, "zones-latest-presets-saved");
    await reload(page, "zones-latest-presets-saved-reloaded");

    await page.getByLabel("Specify which custom preset to load in").selectOption("Farm Run");
    await snap(page, "zones-latest-presets-loaded");
    await page.getByLabel("Specify which custom preset to delete").selectOption("Farm Run");
    await snap(page, "zones-latest-presets-deleted");
    await reload(page, "zones-latest-presets-deleted-reloaded");
  });

  // zones/card_focus.tsx:L324 (client_showA14Hint)
  test("A14 hint hide/show persistence", async ({ page }) => {
    await open(page, "/zones", "zones-latest-hint-initial");
    await page.getByRole("button", { name: "hide" }).click();
    await snap(page, "zones-latest-hint-hidden");
    await reload(page, "zones-latest-hint-hidden-reloaded");
    await page.getByRole("button", { name: "show" }).click();
    await snap(page, "zones-latest-hint-shown");
    await reload(page, "zones-latest-hint-shown-reloaded");
  });

  // zones/page_content.tsx:L290 L291 (targetWave reset when the save loads), zones/expedition_focus.tsx:L41
  test("time to clear: zone, wave boundaries, team; reload resets", async ({ page }) => {
    await open(page, "/zones", "zones-latest-ttc-initial");
    await expectValidNumberInputs(page);
    const wave = page.getByLabel("What wave we want to get to");
    await wave.fill("300");
    await snap(page, "zones-latest-ttc-wave-300");
    await wave.fill("1");
    await snap(page, "zones-latest-ttc-wave-1-rejected");

    await page.getByLabel("Select which zone to run to use").selectOption({ index: 2 });
    await snap(page, "zones-latest-ttc-zone-index-2");
    await page.getByLabel("Select which team to use").selectOption({ index: 1 });
    await snap(page, "zones-latest-ttc-team-index-1");
    await reload(page, "zones-latest-ttc-reloaded");
  });
});

test.describe("mobile user agent", () => {
  test.use({ userAgent: IPHONE_UA });

  // zones/page_content.tsx:L275 (isMobile → viewport meta rewrite)
  test("zones rewrites the viewport meta on mobile", async ({ page }) => {
    await open(page, "/zones", "zones-mobile-initial");
    await expect.poll(() => viewportContent(page)).toBe("width=1200");
  });

  // expeditions/page_content.tsx:L138 (isMobile → viewport meta rewrite)
  test("expeditions rewrites the viewport meta on mobile", async ({ page }) => {
    await open(page, "/expeditions", "expeditions-mobile-initial");
    await expect.poll(() => viewportContent(page)).toBe("width=1200");
  });
});

test.describe("desktop user agent keeps the viewport meta", () => {
  // expeditions/page_content.tsx:L138, zones/page_content.tsx:L275 (non-mobile branch)
  test("viewport meta unchanged on desktop", async ({ page }) => {
    await page.goto("/expeditions", { waitUntil: "networkidle" });
    await domSnapshot(page);
    expect(await viewportContent(page)).not.toBe("width=1200");
    await page.goto("/zones", { waitUntil: "networkidle" });
    await domSnapshot(page);
    expect(await viewportContent(page)).not.toBe("width=1200");
  });
});

test.describe("/expeditions (default save)", () => {
  test.use({ saveMode: "default" });

  // expeditions/page_content.tsx:L154 L174 L184 L191 L200 L209 L218 L225 L234 L243 L252 L261 L270 L276 L285 L291 L300
  // L343 L409 L413 L478 — every storage→runtime effect and the load effect, on the embedded save
  test("initial load", async ({ page }) => {
    await open(page, "/expeditions", "expeditions-default-initial");
  });

  // expeditions/page_content.tsx:L291 (max teams = ExpeditionLimit + 1 branches on save), L343, L478
  test("number of teams boundaries", async ({ page }) => {
    await open(page, "/expeditions", "expeditions-default-teams-initial");
    const teams = page.getByLabel("Number of teams to calculate");
    await teams.fill("6");
    await snap(page, "expeditions-default-teams-6-max");
    await teams.fill("7");
    await snap(page, "expeditions-default-teams-7-rejected");
    await reload(page, "expeditions-default-teams-reloaded");
  });
});

test.describe("/expeditions (latest save)", () => {
  // expeditions/page_content.tsx:L154 + L413 (petDamageBD shown in group tooltip), L300 (groupsCache), L343, L409, L478
  test("initial load and group score tooltip", async ({ page }) => {
    await open(page, "/expeditions", "expeditions-latest-initial");
    await page.getByAltText('letter "I" in a circle, shows more information on hover').nth(1).hover();
    expect(await domSnapshot(page)).toMatchSnapshot([AREA, "expeditions-latest-group-tooltip.txt"]);
  });

  // expeditions/page_content.tsx:L276 (defaultRank), L478, L343
  test("ignore pets rank toggle and persistence", async ({ page }) => {
    await open(page, "/expeditions", "expeditions-latest-rank-initial");
    const rank = page.getByLabel("Force pets to rank 1");
    await setChecked(rank, false);
    await snap(page, "expeditions-latest-rank-off");
    await setChecked(rank, true);
    await snap(page, "expeditions-latest-rank-on");
    await setChecked(rank, false);
    await reload(page, "expeditions-latest-rank-off-reloaded");
  });

  // expeditions/page_content.tsx:L285 (comboSelector), L409-L428 (reset from save on load), L478
  test("exp reward combo select and reload reset", async ({ page }) => {
    await open(page, "/expeditions", "expeditions-latest-combo-initial");
    const combo = page.getByLabel("Specify desired combo bonus");
    await combo.selectOption("1.1");
    await snap(page, "expeditions-latest-combo-1.1");
    await combo.selectOption("1.2");
    await snap(page, "expeditions-latest-combo-1.2");
    await combo.selectOption("1");
    await snap(page, "expeditions-latest-combo-1.0");
    await combo.selectOption("1.2");
    await reload(page, "expeditions-latest-combo-reloaded");
  });

  // expeditions/page_content.tsx:L291 (numTeams), L343, L478
  test("number of teams boundaries and persistence", async ({ page }) => {
    await open(page, "/expeditions", "expeditions-latest-teams-initial");
    const teams = page.getByLabel("Number of teams to calculate");
    await teams.fill("3");
    await snap(page, "expeditions-latest-teams-3");
    await teams.fill("0");
    await snap(page, "expeditions-latest-teams-0-rejected");
    await teams.fill("9");
    await snap(page, "expeditions-latest-teams-9-max");
    await teams.fill("10");
    await snap(page, "expeditions-latest-teams-10-rejected");
    await reload(page, "expeditions-latest-teams-reloaded");
  });

  // expeditions/page_content.tsx:L291 + L431 (numTeams === -1 → ExpeditionLimit on load)
  test("stored numTeams -1 resolves to expedition limit", async ({ page }) => {
    await seedStorage(page, { numTeams: "-1" });
    await open(page, "/expeditions", "expeditions-latest-teams-minus1");
  });

  // expeditions/page_content.tsx:L234 (showAllBonusTally), L225 (enabledBonusHighlight)
  test("bonus tally and highlight toggles with persistence", async ({ page }) => {
    await open(page, "/expeditions", "expeditions-latest-tally-initial");
    const tally = page.getByLabel("Displays bonuses whose backgrounds can be coloured in");
    await tally.check();
    await snap(page, "expeditions-latest-tally-on");
    const firstHighlight = page.getByLabel("Enables the highlight for this bonus").first();
    const secondHighlight = page.getByLabel("Enables highlighting of pets with this bonus").first();
    await setChecked(firstHighlight, true);
    await snap(page, "expeditions-latest-tally-highlight-first-on");
    await setChecked(secondHighlight, true);
    await snap(page, "expeditions-latest-tally-highlight-second-on");
    await setChecked(firstHighlight, false);
    await snap(page, "expeditions-latest-tally-highlight-first-off");
    await reload(page, "expeditions-latest-tally-reloaded");

    // After reload the checkbox is uncontrolled (unchecked) while the stored tally flag stays true.
    await tally.check();
    await snap(page, "expeditions-latest-tally-recheck-after-reload");
    await tally.uncheck();
    await snap(page, "expeditions-latest-tally-off");
    await reload(page, "expeditions-latest-tally-off-reloaded");
  });

  // expeditions/page_content.tsx:L261 (activeCustomBonuses; no UI adds entries, so seeded via storage), L234, L343, L478
  test("stored custom bonus damage bias input boundaries", async ({ page }) => {
    await seedStorage(page, {
      activeCustomBonuses: JSON.stringify([{ id: 1016, placement: "rel", relThresh: 20, equation: "min", amount: 1 }]),
      showAllBonusTally: "true",
    });
    await open(page, "/expeditions", "expeditions-latest-bias-initial");
    const bias = page.getByLabel("Damage bias to control when a pet should be put in").first();
    await bias.fill("50");
    await snap(page, "expeditions-latest-bias-50");
    await bias.fill("0");
    await snap(page, "expeditions-latest-bias-0");
    await bias.fill("100");
    await snap(page, "expeditions-latest-bias-100");
    await bias.fill("101");
    await snap(page, "expeditions-latest-bias-101-rejected");
    await reload(page, "expeditions-latest-bias-reloaded");
  });

  // expeditions/page_content.tsx:L270 (groupRankCriteria; no UI control anywhere, set via storage).
  // Criteria 2 is not covered: it currently throws `"undefined" is not valid JSON` on load.
  test("stored group rank criteria 3", async ({ page }) => {
    await seedStorage(page, { groupRankCriteria: "3" });
    await open(page, "/expeditions", "expeditions-latest-criteria-3");
  });

  // expeditions/page_content.tsx:L191 (usePromos), L200 (maxTopStat) feed the recommended-team builder; set via /pets storage
  test("stored promos/max-top-stat flags with recommended team", async ({ page }) => {
    await seedStorage(page, { usePromos: "true", maxTopStat: "true" });
    await open(page, "/expeditions", "expeditions-latest-flags-initial");
    await page.getByLabel("Select a default team preset").selectOption("Gear Team");
    await snap(page, "expeditions-latest-flags-gear-team");
    await expectNoNaN(page);
  });

  // expeditions/page_content.tsx:L209 (ignorePetRanksPets), L218 (clientEqualisePets) feed findBestGroups; set via /pets storage
  test("stored ignore-ranks/equalise flags", async ({ page }) => {
    await seedStorage(page, { ignorePetRanksPets: "true", clientEqualisePets: "true" });
    await open(page, "/expeditions", "expeditions-latest-equalise-initial");
  });

  // expeditions/page_content.tsx:L252 (hideLocked)
  test("hide locked toggle and persistence", async ({ page }) => {
    // react-ga4 v3 rejects non-numeric event values with a console warning.
    const gaValueWarnings: string[] = [];
    page.on("console", (msg) => {
      if (msg.text().includes("args.value")) gaValueWarnings.push(msg.text());
    });
    await open(page, "/expeditions", "expeditions-latest-locked-initial");
    await page.getByText("Hide Locked", { exact: true }).click();
    await snap(page, "expeditions-latest-locked-hidden");
    await reload(page, "expeditions-latest-locked-hidden-reloaded");
    await page.getByText("Show Locked", { exact: true }).click();
    await snap(page, "expeditions-latest-locked-shown");
    expect(gaValueWarnings).toEqual([]);
  });

  // expeditions/page_content.tsx:L243 (leftOverBonus1)
  test("pet bonus finder selection and persistence", async ({ page }) => {
    await open(page, "/expeditions", "expeditions-latest-finder-initial");
    await pickFirstOption(page, page.getByPlaceholder("Enter a bonus"), "Residue");
    await snap(page, "expeditions-latest-finder-residue");
    await reload(page, "expeditions-latest-finder-reloaded");
  });

  // expeditions/page_content.tsx:L184 (manualEnabledPets), L409 (selection rebuilt from manualEnabledPets on load), L343
  test("available pets toggles, enable/disable/reset and persistence", async ({ page }) => {
    await open(page, "/expeditions", "expeditions-latest-pets-initial");
    const strawberry = page.getByAltText("in game image of Strawberry").last();
    await strawberry.click();
    await snap(page, "expeditions-latest-pets-strawberry-toggled");
    await strawberry.click();
    await snap(page, "expeditions-latest-pets-strawberry-toggled-back");
    await page.getByAltText("in game image of Blue Bloon").last().click();
    await snap(page, "expeditions-latest-pets-bluebloon-toggled");
    await reload(page, "expeditions-latest-pets-toggled-reloaded");

    await page.getByText("Disable All", { exact: true }).click();
    await snap(page, "expeditions-latest-pets-disabled-all");
    await reload(page, "expeditions-latest-pets-disabled-all-reloaded");
    await page.getByText("Enable All", { exact: true }).click();
    await snap(page, "expeditions-latest-pets-enabled-all");
    await page.getByText("Reset", { exact: true }).click();
    await snap(page, "expeditions-latest-pets-reset");
    await reload(page, "expeditions-latest-pets-reset-reloaded");
  });

  // expeditions/page_content.tsx:L174 (petWhiteList), L343, L478
  test("whitelist add, placement, team, blacklist, clear and persistence", async ({ page }) => {
    await open(page, "/expeditions", "expeditions-latest-whitelist-initial");
    await page.getByLabel("Number of teams to calculate").fill("2");
    await snap(page, "expeditions-latest-whitelist-two-teams");

    await pickFirstOption(page, page.getByPlaceholder("Enter a pet"), "");
    await snap(page, "expeditions-latest-whitelist-added");
    const placement = page.getByLabel("Select what kind of placement the pet will have").first();
    await placement.selectOption("team");
    await snap(page, "expeditions-latest-whitelist-placement-group");
    await page.getByLabel("Select what team the pet will be placed in").first().selectOption("1");
    await snap(page, "expeditions-latest-whitelist-group-2");
    await reload(page, "expeditions-latest-whitelist-group-reloaded");

    await page.getByLabel("Select what kind of placement the pet will have").first().selectOption("blacklist");
    await snap(page, "expeditions-latest-whitelist-blacklisted");
    await page.getByRole("button", { name: "Clear Whitelist" }).click();
    await snap(page, "expeditions-latest-whitelist-clear-whitelist-keeps-blacklist");
    await page.getByRole("button", { name: "Clear Blacklist" }).click();
    await snap(page, "expeditions-latest-whitelist-clear-blacklist");

    await page.getByAltText("push pin").first().click();
    await snap(page, "expeditions-latest-whitelist-group-pin");
    await page.getByAltText("trash can").first().click();
    await snap(page, "expeditions-latest-whitelist-group-trash");
    await page.getByAltText("X (cross to remove)").first().click();
    await snap(page, "expeditions-latest-whitelist-row-removed");
    await reload(page, "expeditions-latest-whitelist-final-reloaded");
  });

  // expeditions/page_content.tsx:L174 (team/recommended presets push into petWhiteList), L343
  test("team presets and recommended teams", async ({ page }) => {
    await open(page, "/expeditions", "expeditions-latest-presets-initial");
    await page.getByLabel("Select your in game teams to quickly add those pets to whitelist").selectOption({ index: 1 });
    await snap(page, "expeditions-latest-presets-ingame-team");
    await expectNoNaN(page);
    await page.getByRole("button", { name: "Clear Whitelist" }).click();
    await snap(page, "expeditions-latest-presets-cleared");

    const recommended = page.getByLabel("Select a default team preset");
    await recommended.selectOption("Gear Team");
    await snap(page, "expeditions-latest-presets-gear-team");
    // Placed pets keep their group label; overflow pets (1 team, 3 per type) show none.
    await expect(page.getByText("(Group: 1)", { exact: true })).toHaveCount(4);
    await expectNoNaN(page);
    await recommended.selectOption("Seed Team");
    await snap(page, "expeditions-latest-presets-seed-team-added");
    await expectNoNaN(page);
    await recommended.selectOption("None");
    await snap(page, "expeditions-latest-presets-blank");
    await expectNoNaN(page);
    await reload(page, "expeditions-latest-presets-reloaded");
    await expectNoNaN(page);
  });

  // expeditions/page_content.tsx:L161-L174 (legacy "rel" whitelist entries dropped and written back on load)
  test("legacy rel whitelist entries are migrated away on load", async ({ page }) => {
    await open(page, "/expeditions", "expeditions-latest-legacy-initial");
    await pickFirstOption(page, page.getByPlaceholder("Enter a pet"), "");
    await snap(page, "expeditions-latest-legacy-auto-added");
    await page.evaluate(() => {
      const raw = localStorage.getItem("petWhiteList") ?? "[]";
      const legacy = '{"label":"Legacy","id":1,"placement":"rel","parameters":{"team":0,"damageBias":17}}';
      localStorage.setItem("petWhiteList", raw === "[]" ? `[${legacy}]` : raw.replace(/\]$/, `,${legacy}]`));
    });
    await reload(page, "expeditions-latest-legacy-reloaded");
    const stored = await page.evaluate(() => localStorage.getItem("petWhiteList"));
    expect(stored).not.toContain('"placement":"rel"');
    expect(stored).toContain('"placement":"auto"');
  });
});
