import { gzipSync } from "node:zlib";
import type { Locator, Page } from "@playwright/test";
import { test, expect, openSettled, domSnapshot, LATEST_SAVE } from "./support";

// Characterization tests for the "misc-pages" lint findings (React Compiler refactor safety net).
// Note: src/app/Clarity.tsx:20 is unreachable — <Clarity /> is commented out in src/app/layout.tsx:104.

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const DESKTOP_VIEWPORT = "width=device-width, initial-scale=1";
const MOBILE_VIEWPORT = "width=1200";

// Stable "Last Upload" date rendering on the home page.
test.use({ locale: "en-US", timezoneId: "UTC" });

async function snap(page: Page, name: string): Promise<void> {
  expect(await domSnapshot(page)).toMatchSnapshot(["misc-pages", `${name}.txt`]);
}

async function open(page: Page, route: string, name: string): Promise<void> {
  expect(await openSettled(page, route)).toMatchSnapshot(["misc-pages", `${name}.txt`]);
}

/** Seeds localStorage once per tab (survives reloads without re-seeding). Call before the first navigation. */
async function seedStorage(page: Page, items: Record<string, string>): Promise<void> {
  await page.addInitScript((entries) => {
    if (sessionStorage.getItem("e2e-misc-seeded")) return;
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
    sessionStorage.setItem("e2e-misc-seeded", "1");
  }, items);
}

/** Flat JSON object from localStorage as sorted `key:value` lines (order-insensitive). */
async function storedFlatObject(page: Page, key: string): Promise<string> {
  const raw = await page.evaluate((storageKey) => localStorage.getItem(storageKey), key);
  if (raw === null) return "<missing>";
  return raw.slice(1, -1).split(",").sort().join("\n");
}

/** Clicks a checkbox whose checked state round-trips through localStorage + an effect, then waits for the new state. */
async function setChecked(checkbox: Locator, checked: boolean): Promise<void> {
  await checkbox.click();
  if (checked) await expect(checkbox).toBeChecked();
  else await expect(checkbox).not.toBeChecked();
}

function viewportMeta(page: Page): Locator {
  return page.locator('meta[name="viewport"]');
}

const VIEWPORT_ROUTES = [
  { route: "/", name: "index" },
  { route: "/about", name: "about" },
  { route: "/gratitude", name: "gratitude" },
  { route: "/guides", name: "guides" },
  { route: "/guides/cards_explanation", name: "guides-cards_explanation" },
  { route: "/guides/cards_guide", name: "guides-cards_guide" },
  { route: "/guides/expedition_pets_explanation", name: "guides-expedition_pets_explanation" },
  { route: "/guides/expedition_pets_guide", name: "guides-expedition_pets_guide" },
  { route: "/guides/farming_explanation", name: "guides-farming_explanation" },
  { route: "/guides/farming_guide", name: "guides-farming_guide" },
  { route: "/guides/pets_explanation", name: "guides-pets_explanation" },
  { route: "/guides/pets_guide", name: "guides-pets_guide" },
  { route: "/outposts", name: "outposts" },
  { route: "/page_selection", name: "page_selection" },
  { route: "/protein", name: "protein" },
  { route: "/residue", name: "residue" },
  { route: "/cards", name: "cards" },
] as const;

test.describe("desktop viewport", () => {
  for (const { route, name } of VIEWPORT_ROUTES) {
    // Covers isMobile=false branches: about/page_content.tsx:27, gratitude/page_content.tsx:28, guides/page_content.tsx:24,
    // guides/*/page_content.tsx (cards_explanation:46, cards_guide:37, expedition_pets_explanation:46, expedition_pets_guide:38,
    // farming_explanation:45, farming_guide:43, pets_explanation:45, pets_guide:38), outposts/page_content.tsx:34,
    // page_selection/page_content.tsx:33, protein/page_content.tsx:53, residue/page_content.tsx:361, page_content.tsx:203,
    // cards/page_content.tsx:658, util/ads_component.tsx:91 (desktop: ad holders injected, viewport untouched).
    test(`desktop ${route} keeps device-width viewport`, async ({ page }) => {
      await open(page, route, `desktop-${name}`);
      await expect(viewportMeta(page)).toHaveAttribute("content", DESKTOP_VIEWPORT);
    });
  }

  // page_content.tsx:203 — desktop mobileMode=false drives the -50vh hero offset.
  test("desktop home hero offset", async ({ page }) => {
    await openSettled(page, "/");
    await expect(page.getByText("Warning: contains spoilers!").locator("..")).toHaveCSS("margin-top", "-360px");
  });
});

test.describe("mobile user agent", () => {
  test.use({ userAgent: IPHONE_UA });

  for (const { route, name } of VIEWPORT_ROUTES) {
    // Covers isMobile=true branches of the same setMobileMode effects as the desktop loop
    // (about:27, gratitude:28, guides:24, guides/* , outposts:34, page_selection:33, protein:53, residue:361,
    // page_content.tsx:203, cards:658 device-width reset, ads_component.tsx:91 width=1200 + no ad holders).
    test(`mobile ${route} viewport and render`, async ({ page }) => {
      await open(page, route, `mobile-${name}`);
      await expect(viewportMeta(page)).toHaveAttribute("content", route === "/cards" ? DESKTOP_VIEWPORT : MOBILE_VIEWPORT);
    });
  }

  // page_content.tsx:203 — mobileMode=true drives the -20vh hero offset.
  test("mobile home hero offset", async ({ page }) => {
    await openSettled(page, "/");
    await expect(page.getByText("Warning: contains spoilers!").locator("..")).toHaveCSS("margin-top", "-144px");
  });

  // cards/page_content.tsx:658 + util/ads_component.tsx:91 — cards resets the width=1200 forced by other pages.
  test("mobile client navigation to cards resets viewport", async ({ page }) => {
    await open(page, "/about", "mobile-nav-about");
    await expect(viewportMeta(page)).toHaveAttribute("content", MOBILE_VIEWPORT);
    await page.getByRole("link", { name: "Cards / Charges" }).click();
    await page.waitForURL("**/cards");
    await snap(page, "mobile-nav-cards");
    await expect(viewportMeta(page)).toHaveAttribute("content", DESKTOP_VIEWPORT);
  });
});

// util/header_redirect.tsx:13 — clicking the header overlay navigates to /page_selection.
test("header click redirects to page selection", async ({ page }) => {
  await open(page, "/about", "header-about");
  await page.getByText("Against", { exact: true }).click({ force: true });
  await page.waitForURL("**/page_selection");
  await snap(page, "header-page_selection");
});

test.describe("home upload", () => {
  test.use({ saveMode: "default" });

  // page_content.tsx:34 (lastUpload runtime sync) — file upload sets lastUpload and userData, persisted across reload.
  test("file upload imports save and records last upload", async ({ page }) => {
    await open(page, "/", "home-upload-initial");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Choose File" }).click();
    await (await chooser).setFiles({ name: "fapi-save.txt", mimeType: "text/plain", buffer: gzipSync(Buffer.from(LATEST_SAVE)) });
    await page.waitForURL("**/page_selection");
    await snap(page, "home-upload-page_selection");
    await expect(page.getByRole("link", { name: /Cards$/ })).toHaveClass(/blink-red/);
    await page.goto("/", { waitUntil: "networkidle" });
    await snap(page, "home-upload-last-upload");
    await expect(page.getByText("Last Upload: 10/1/2026, 12:00:00 PM")).toBeVisible();
    await page.reload({ waitUntil: "networkidle" });
    await snap(page, "home-upload-last-upload-reload");
  });

  // page_content.tsx:34 — invalid pasted string leaves lastUpload unset; valid string imports and redirects.
  test("pasted save string import", async ({ page }) => {
    await open(page, "/", "home-paste-initial");
    const input = page.getByPlaceholder("Paste save string here");
    await input.fill("not a save string");
    await page.getByRole("button", { name: "Load" }).click();
    await snap(page, "home-paste-invalid");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText(/Last Upload:/)).toHaveCount(0);
    await input.fill(Buffer.from(LATEST_SAVE).toString("base64"));
    await page.getByRole("button", { name: "Load" }).click();
    await page.waitForURL("**/page_selection");
    await snap(page, "home-paste-page_selection");
    await page.goto("/", { waitUntil: "networkidle" });
    await snap(page, "home-paste-last-upload");
  });
});

test.describe("page selection highlights", () => {
  // page_selection/page_content.tsx:56 (data) + :59 (specialPetTeamSeen merge) — latest save: max charges and unseen pet teams.
  test("latest save highlights pets and cards", async ({ page }) => {
    await open(page, "/page_selection", "page_selection-latest");
    await expect(page.getByRole("link", { name: /Equip Pets$/ })).toHaveClass(/blink-red/);
    await expect(page.getByRole("link", { name: /Cards$/ })).toHaveClass(/blink-red/);
  });

  // page_selection/page_content.tsx:59 — all teams seen clears the pets highlight.
  test("all special pet teams seen", async ({ page }) => {
    await seedStorage(page, { specialPetTeamSeen: JSON.stringify({ renown: true, portalStarter: true, seed: true, subclassExp: true }) });
    await open(page, "/page_selection", "page_selection-all-seen");
    await expect(page.getByRole("link", { name: /Equip Pets$/ })).not.toHaveClass(/blink-red/);
    await expect(page.getByRole("link", { name: /Cards$/ })).toHaveClass(/blink-red/);
  });

  // page_selection/page_content.tsx:59 — partial stored object merges with defaults (missing subclassExp=false).
  test("partial special pet teams seen merges defaults", async ({ page }) => {
    await seedStorage(page, { specialPetTeamSeen: JSON.stringify({ renown: true, portalStarter: true, seed: true }) });
    await open(page, "/page_selection", "page_selection-partial-seen");
    await expect(page.getByRole("link", { name: /Equip Pets$/ })).toHaveClass(/blink-red/);
  });

  test.describe("default save", () => {
    test.use({ saveMode: "default" });
    // page_selection/page_content.tsx:56 — default save (asc 9, charges 1/2): no highlights.
    test("default save has no highlights", async ({ page }) => {
      await open(page, "/page_selection", "page_selection-default");
      await expect(page.getByRole("link", { name: /Equip Pets$/ })).not.toHaveClass(/blink-red/);
      await expect(page.getByRole("link", { name: /Cards$/ })).not.toHaveClass(/blink-red/);
    });
  });
});

test.describe("cards", () => {
  // cards/page_content.tsx:115 (CardCard math effect), :694 (resetCardWeights), :699 (data load), :710 (display mode), :716 (hide unfound)
  test("display mode select and hide unfound toggle persist", async ({ page }) => {
    await open(page, "/cards", "cards-initial");
    const mode = page.getByLabel("Select a default team preset");
    for (const value of ["future", "%gain", "xgain", "current"] as const) {
      await mode.selectOption(value);
      await snap(page, `cards-mode-${value.replace("%", "pct")}`);
    }
    await mode.selectOption("xgain");
    const hide = page.getByLabel("Hide cards that were never found");
    await setChecked(hide, false);
    await snap(page, "cards-show-unfound");
    await page.reload({ waitUntil: "networkidle" });
    await snap(page, "cards-reload-xgain-show-unfound");
    await expect(mode).toHaveValue("xgain");
    await expect(hide).not.toBeChecked();
    await setChecked(hide, true);
    await snap(page, "cards-hide-unfound");
  });

  // cards/page_content.tsx:115 (refreshMath / cardMap updates), :684 (newCardWeights runtime sync)
  test("card weight input boundaries, reset and persistence", async ({ page }) => {
    await open(page, "/cards", "cards-weight-initial");
    const weight = page.getByLabel("Specify the weight/importance for this card").first();
    for (const [value, name] of [["0", "zero"], ["5", "typical"], ["999999", "max"], ["1000000", "over-max"], ["-1", "negative"]] as const) {
      await weight.fill(value);
      await snap(page, `cards-weight-${name}`);
    }
    await weight.fill("7");
    await page.getByLabel("Specify the weight/importance for this card").nth(1).fill("3");
    await snap(page, "cards-weight-two-custom");
    await page.reload({ waitUntil: "networkidle" });
    await snap(page, "cards-weight-reload");
    await expect(weight).toHaveValue("7");
    await page.getByRole("button", { name: "Reset Weights" }).click();
    await snap(page, "cards-weight-reset");
    await page.reload({ waitUntil: "networkidle" });
    await snap(page, "cards-weight-reset-reload");
  });

  // cards/page_content.tsx:115 (CardCard recompute on rerender) — reinc charge + skip ascension inputs (non-persisted state).
  test("reinc charges and skip ascensions inputs", async ({ page }) => {
    await open(page, "/cards", "cards-reinc-initial");
    const charges = page.getByLabel("How many reinc card charges to simulate being charged");
    for (const [value, name] of [["5", "typical"], ["99", "max"], ["100", "over-max"], ["0", "zero"], ["1", "min"]] as const) {
      await charges.fill(value);
      await snap(page, `cards-charges-${name}`);
    }
    const skip = page.getByText("Skip", { exact: true }).locator("xpath=following-sibling::input[1]");
    for (const [value, name] of [["1", "one"], ["3", "typical"], ["99", "max"], ["100", "over-max"], ["-1", "negative"], ["0", "zero"]] as const) {
      await skip.fill(value);
      await snap(page, `cards-skip-${name}`);
    }
    await skip.fill("2");
    await page.reload({ waitUntil: "networkidle" });
    await snap(page, "cards-reinc-reload");
  });

  // cards/page_content.tsx:684-685 — stored weights missing card 40 are replaced by defaults.
  test("outdated stored card weights are reset", async ({ page }) => {
    await seedStorage(page, { newCardWeights: JSON.stringify({ 17: 7, 1: 3 }) });
    await open(page, "/cards", "cards-stale-weights");
    expect(await storedFlatObject(page, "newCardWeights")).toMatchSnapshot(["misc-pages", "cards-stale-weights-storage.txt"]);
  });

  // cards/page_content.tsx:687 branch of the :684 effect — complete stored weights are used as-is.
  test("complete stored card weights are applied", async ({ page }) => {
    // Complete id set 1..49 (mirrors cardMapping.ts defaultWeights).
    const weights: Record<string, number> = Object.fromEntries(Array.from({ length: 49 }, (_, i) => [String(i + 1), i + 1 === 17 ? 7 : -1]));
    await seedStorage(page, { newCardWeights: JSON.stringify(weights) });
    await open(page, "/cards", "cards-complete-weights");
    await expect(page.getByLabel("Specify the weight/importance for this card").first()).toHaveValue("7");
  });

  // cards/page_content.tsx:629 — sparse stored weights (card 40 present, others missing) fall back to defaults per card.
  test("sparse stored card weights fall back to defaults", async ({ page }) => {
    await seedStorage(page, { newCardWeights: JSON.stringify({ 17: 7, 40: -1 }) });
    // Same render as the complete set {17: 7, rest -1}: missing cards use their default weight.
    await open(page, "/cards", "cards-complete-weights");
    const weight = page.getByLabel("Specify the weight/importance for this card");
    await expect(weight.first()).toHaveValue("7");
    await expect(weight.first()).toHaveCSS("color", "rgb(0, 0, 0)");
    await expect(weight.nth(1)).toHaveCSS("color", "rgb(128, 128, 128)");
    await expect(page.locator("body")).not.toContainText("NaN");
  });

  // A stored weight of 0 for card 40 is a valid weight, not an outdated cache.
  test("zero weight for card 40 keeps stored weights", async ({ page }) => {
    await seedStorage(page, { newCardWeights: JSON.stringify({ 17: 7, 40: 0 }) });
    await open(page, "/cards", "cards-card40-zero");
    await expect(page.getByLabel("Specify the weight/importance for this card").first()).toHaveValue("7");
    expect(await page.evaluate(() => localStorage.getItem("newCardWeights"))).toBe(JSON.stringify({ 17: 7, 40: 0 }));
  });

  test.describe("default save", () => {
    test.use({ saveMode: "default" });
    // cards/page_content.tsx:699 / :716 / :115 — default save (asc 9) card filtering + unfound toggle.
    test("default save cards and unfound toggle", async ({ page }) => {
      await open(page, "/cards", "cards-default-initial");
      await setChecked(page.getByLabel("Hide cards that were never found"), false);
      await snap(page, "cards-default-show-unfound");
    });
  });
});

test.describe("contagion", () => {
  // contagion/page_content.tsx:36 (data), :66 (extra gh id); contagion_line.tsx:70 (enable), :74 (weights)
  test("extra gh select persists", async ({ page }) => {
    await open(page, "/contagion", "contagion-initial");
    const extra = page.getByLabel("Specify which contagion will receive extra gh");
    await extra.selectOption("2");
    await snap(page, "contagion-extra-2");
    await extra.selectOption("12");
    await snap(page, "contagion-extra-12");
    await page.reload({ waitUntil: "networkidle" });
    await snap(page, "contagion-extra-reload");
    await expect(extra).toHaveValue("12");
  });

  // contagion_line.tsx:70 (enable runtime sync) and :74 (weight sync into global weights)
  test("enable toggle and weight inputs persist", async ({ page }) => {
    await open(page, "/contagion", "contagion-line-initial");
    const enable = page.getByLabel("Enable or disable this conatgion").first();
    const weight = page.getByLabel("Specify the weight/importance for this stat").first();
    const reset = page.getByAltText("reset, 2 arrows in a circle").first();
    await expect(reset).toBeHidden();
    await setChecked(enable, false);
    await snap(page, "contagion-disabled");
    await setChecked(enable, true);
    await snap(page, "contagion-enabled");
    for (const [value, name] of [["0", "zero"], ["2.5", "typical"], ["99", "max"], ["100", "over-max"], ["-1", "negative"]] as const) {
      await weight.fill(value);
      await snap(page, `contagion-weight-${name}`);
    }
    await expect(reset).toBeVisible();
    await setChecked(enable, false);
    await page.reload({ waitUntil: "networkidle" });
    await snap(page, "contagion-line-reload");
    await expect(weight).toHaveValue("99");
    await expect(enable).not.toBeChecked();
    await reset.click();
    await snap(page, "contagion-weight-reset");
    await expect(reset).toBeHidden();
  });

  test.describe("default save", () => {
    test.use({ saveMode: "default" });
    // contagion/page_content.tsx:36, contagion_line.tsx:74 — default save locked contagions get weight 0.
    test("default save contagion", async ({ page }) => {
      await open(page, "/contagion", "contagion-default");
    });
  });
});

test.describe("infinity corner", () => {
  // infinity_corner/page_content.tsx:44 (data), :51 (reserveRP), :58 (reserveRPNum)
  test("reserve RP toggle and count persist", async ({ page }) => {
    await open(page, "/infinity_corner", "ic-initial");
    const reserve = page.getByLabel("Enable or disable reserving rp for average outpost trade costs");
    await setChecked(reserve, true);
    await snap(page, "ic-reserve-on");
    const count = page.getByText("Reserves:", { exact: true }).locator("xpath=following-sibling::div[1]//input");
    for (const [value, name] of [["5", "typical"], ["99", "max"], ["100", "over-max"], ["0", "zero"]] as const) {
      await count.fill(value);
      await snap(page, `ic-reserve-${name}`);
    }
    await page.reload({ waitUntil: "networkidle" });
    await snap(page, "ic-reserve-reload");
    await expect(reserve).toBeChecked();
    await expect(count).toHaveValue("99");
    await setChecked(reserve, false);
    await snap(page, "ic-reserve-off");
  });

  // infinity_corner/Item.tsx:47 (item weight sync), page_content.tsx:85 (upgrade weights completion + runtime sync)
  test("upgrade weight inputs, reset and persistence", async ({ page }) => {
    await open(page, "/infinity_corner", "ic-weight-initial");
    expect(await storedFlatObject(page, "ic_upgrade_weights")).toMatchSnapshot(["misc-pages", "ic-weights-storage-initial.txt"]);
    const weight = page.getByLabel("Specify the weight/importance for this stat").first();
    for (const [value, name] of [["0", "zero"], ["3", "typical"], ["999999", "max"], ["1000000", "over-max"], ["-1", "negative"]] as const) {
      await weight.fill(value);
      await snap(page, `ic-weight-${name}`);
    }
    await weight.fill("4");
    await page.reload({ waitUntil: "networkidle" });
    await snap(page, "ic-weight-reload");
    await expect(weight).toHaveValue("4");
    expect(await storedFlatObject(page, "ic_upgrade_weights")).toMatchSnapshot(["misc-pages", "ic-weights-storage-custom.txt"]);
    await page.getByAltText("reset, 2 arrows in a circle").first().click();
    await snap(page, "ic-weight-reset");
  });

  // infinity_corner/page_content.tsx:85 — partial stored weights are completed with -1 entries.
  test("partial stored upgrade weights are completed", async ({ page }) => {
    await seedStorage(page, { ic_upgrade_weights: JSON.stringify({ potato: 2 }) });
    await open(page, "/infinity_corner", "ic-partial-weights");
    expect(await storedFlatObject(page, "ic_upgrade_weights")).toMatchSnapshot(["misc-pages", "ic-weights-storage-partial.txt"]);
  });

  test.describe("default save", () => {
    test.use({ saveMode: "default" });
    // infinity_corner/page_content.tsx:44 — default save (asc 9) hides the reserve RP controls; Item.tsx:47 locked items.
    test("default save infinity corner", async ({ page }) => {
      await open(page, "/infinity_corner", "ic-default");
      await expect(page.getByLabel("Enable or disable reserving rp for average outpost trade costs")).toHaveCount(0);
    });
  });
});

test.describe("outposts", () => {
  // outposts/page_content.tsx:52 (data), OutpostLine.tsx:242 (LeftToMine mutation re-run on each rerender)
  test("mining target select", async ({ page }) => {
    await open(page, "/outposts", "outposts-initial");
    const target = page.getByLabel("Select mining target").first();
    const values = await target.locator("option").evaluateAll((options) => options.map((o) => o.getAttribute("value") ?? ""));
    expect(values.join(",")).toMatchSnapshot(["misc-pages", "outposts-target-options.txt"]);
    for (const value of [...values.slice(1), values[0]]) {
      await target.selectOption(value);
      await snap(page, `outposts-target-${value}`);
    }
    await page.getByLabel("Select mining target").last().selectOption({ index: 0 });
    await snap(page, "outposts-last-target-0");
  });

  test.describe("default save", () => {
    test.use({ saveMode: "default" });
    // outposts/page_content.tsx:52, OutpostLine.tsx:242 — default save.
    test("default save outposts", async ({ page }) => {
      await open(page, "/outposts", "outposts-default");
    });
  });
});

test.describe("protein", () => {
  // protein/page_content.tsx:69 (data + assembly bonus map) — checkboxes persist (stored as 1/0).
  test("cumulative and minified toggles persist", async ({ page }) => {
    await open(page, "/protein", "protein-initial");
    const cumulative = page.getByLabel("Specify if the time to purchase should be individual or cumlative");
    const minified = page.getByLabel("Specify if each assembly line should be collapsed");
    await setChecked(cumulative, true);
    await snap(page, "protein-cumulative-on");
    await setChecked(minified, true);
    await snap(page, "protein-minified-on");
    await page.reload({ waitUntil: "networkidle" });
    await snap(page, "protein-toggles-reload");
    await expect(cumulative).toBeChecked();
    await expect(minified).toBeChecked();
    await setChecked(cumulative, false);
    await snap(page, "protein-cumulative-off");
    await setChecked(minified, false);
    await snap(page, "protein-minified-off");
  });

  // protein/page_content.tsx:69 — num purchases / reserve trade inputs and bonus weights recompute from loaded data.
  test("numeric inputs boundaries and persistence", async ({ page }) => {
    await open(page, "/protein", "protein-numbers-initial");
    // Labels are swapped in source: this one is "Num purchases".
    const numPurchases = page.getByLabel("Specify how many average protein trade costs to reserver");
    for (const [value, name] of [["1", "min"], ["10", "typical"], ["1000", "over-max"], ["0", "zero"]] as const) {
      await numPurchases.fill(value);
      await snap(page, `protein-num-${name}`);
    }
    const reserveTrades = page.getByLabel("Specify how many purchases to calculate into the future");
    for (const [value, name] of [["3", "typical"], ["99", "max"], ["100", "over-max"], ["0", "zero"]] as const) {
      await reserveTrades.fill(value);
      await snap(page, `protein-trades-${name}`);
    }
    await reserveTrades.fill("2");
    const bonusWeight = page.getByLabel("Specify custom weight for this bonus").first();
    for (const [value, name] of [["0", "zero"], ["2", "typical"], ["100000", "over-max"]] as const) {
      await bonusWeight.fill(value);
      await snap(page, `protein-bonus-${name}`);
    }
    await page.reload({ waitUntil: "networkidle" });
    await snap(page, "protein-numbers-reload");
    await expect(numPurchases).toHaveValue("10");
    await expect(reserveTrades).toHaveValue("2");
    await expect(bonusWeight).toHaveValue("2");
  });

  test.describe("default save", () => {
    test.use({ saveMode: "default" });
    // protein/page_content.tsx:69 — default save branch.
    test("default save protein", async ({ page }) => {
      await open(page, "/protein", "protein-default");
    });
  });
});

test.describe("residue", () => {
  // residue/page_content.tsx:52 (ResidueCard runtime weight from stored/default weight)
  test("weight inputs, reset and persistence", async ({ page }) => {
    await open(page, "/residue", "residue-initial");
    const weight = page.getByLabel("Specify how important this bonus is").first();
    for (const [value, name] of [["0", "zero"], ["5", "typical"], ["9999", "max"], ["10000", "over-max"], ["-1", "negative"]] as const) {
      await weight.fill(value);
      await snap(page, `residue-weight-${name}`);
    }
    await page.getByLabel("Specify how important this bonus is").nth(1).fill("0");
    await snap(page, "residue-weight-second-zero");
    await page.reload({ waitUntil: "networkidle" });
    await snap(page, "residue-weight-reload");
    await expect(weight).toHaveValue("9999");
    await page.getByAltText("reset, 2 arrows in a circle").first().click();
    await snap(page, "residue-weight-reset");
    await page.reload({ waitUntil: "networkidle" });
    await snap(page, "residue-weight-reset-reload");
  });

  test.describe("default save", () => {
    test.use({ saveMode: "default" });
    // residue/page_content.tsx:52 — default save (asc 9) default weights / locked cards.
    test("default save residue weight", async ({ page }) => {
      await open(page, "/residue", "residue-default");
      await page.getByLabel("Specify how important this bonus is").first().fill("3");
      await snap(page, "residue-default-weight");
    });
  });
});
