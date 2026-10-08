import { devices, type Locator, type Page } from "@playwright/test";
import { test, expect, openSettled, domSnapshot, type SaveMode } from "./support";

const SAVE_MODES: SaveMode[] = ["default", "latest"];
const DECOY_BILLY_ID = "89";
const presetSelect = (page: Page): Locator => page.getByRole("combobox", { name: "Select a default team preset" });
const loadPresetSelect = (page: Page): Locator => page.getByRole("combobox", { name: "Specify which custom preset to load in" });
const deletePresetSelect = (page: Page): Locator => page.getByRole("combobox", { name: "Specify which custom preset to delete" });
const maxPetsInput = (page: Page): Locator =>
  page.getByRole("spinbutton", { name: "Select how the bonus will be rewarded" }).filter({ visible: true }).first();

/** Checkbox in the "Miscellaneous Settings" row with the given label (all three share one aria-label). */
const settingCheckbox = (page: Page, label: string): Locator =>
  page.getByText(label, { exact: true }).locator("xpath=following-sibling::div[1]").getByRole("checkbox");

/** DOM snapshot plus every select's value, options, option colors and attention highlight (options are not in the DOM walk). */
async function snapshot(page: Page): Promise<string> {
  const dom = await domSnapshot(page);
  const selects = await page.locator("select").evaluateAll((els) =>
    els
      .map((el) => {
        if (!(el instanceof HTMLSelectElement)) return "";
        const options = Array.from(el.options).map((o) => `  option ${JSON.stringify(o.value)} "${o.text}" color=${o.style.color || "-"}`);
        return [`select ${JSON.stringify(el.getAttribute("aria-label"))} value=${JSON.stringify(el.value)} attention=${el.classList.contains("blink-red")}`, ...options].join("\n");
      })
      .join("\n"),
  );
  return `${dom}\n--- selects ---\n${selects}`;
}

async function reload(page: Page): Promise<void> {
  await page.reload({ waitUntil: "networkidle" });
}

/** Writes a use-local-storage key (JSON encoded) and reloads so the page's effect picks it up. */
type Json = boolean | number | string | null | Json[] | { [key: string]: Json };

async function seedLocalStorage(page: Page, key: string, value: Json): Promise<void> {
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(value)] as const);
  await reload(page);
}

for (const saveMode of SAVE_MODES) {
  test.describe(`${saveMode} save`, () => {
    test.use({ saveMode });

    // pets/page_content.tsx L295 (desktop: mobileMode false), L310 (save swap), L496 (recommendedSelected forced true:
    // "Blank" option instead of "Select Preset", Best Team rendered). Tooltip.tsx L69 indirectly via mount.
    test("pets page initial render", async ({ page }) => {
      await page.goto("/pets", { waitUntil: "networkidle" });
      expect(await snapshot(page)).toMatchSnapshot(["pets", `${saveMode}-initial.txt`]);
      await expect(page.getByText("Priority List", { exact: true }).locator("xpath=ancestor::div[3]")).not.toHaveCSS("min-width", "903px");
      await expect(page.locator('meta[name="viewport"]')).not.toHaveAttribute("content", "width=1200");
    });

    // pets/page_content.tsx L727, L728, L729, L730 (stat team lists + statModePets set from useMemo),
    // L736, L751 (post-set mutation of stat priority map counts; L751 branch only reachable at Asc > 39 = latest),
    // L327 (useExpedition toggle while in stat mode re-applies stat lists after 100ms).
    test("stat team preset", async ({ page }) => {
      await page.goto("/pets", { waitUntil: "networkidle" });
      await presetSelect(page).selectOption("Stat Team");
      expect(await snapshot(page)).toMatchSnapshot(["pets", `${saveMode}-stat-team.txt`]);
      await settingCheckbox(page, "Use pets from /expeditions page").check();
      expect(await snapshot(page)).toMatchSnapshot(["pets", `${saveMode}-stat-team-expedition-on.txt`]);
      await settingCheckbox(page, "Use pets from /expeditions page").uncheck();
      expect(await snapshot(page)).toMatchSnapshot(["pets", `${saveMode}-stat-team-expedition-off.txt`]);
      await presetSelect(page).selectOption("Gear Team");
      expect(await snapshot(page)).toMatchSnapshot(["pets", `${saveMode}-stat-team-then-gear.txt`]);
      await presetSelect(page).selectOption("Stat Team");
      expect(await snapshot(page)).toMatchSnapshot(["pets", `${saveMode}-stat-team-reselected.txt`]);
    });

    // private_pets/page_content.tsx L42 (runtime data swapped from embedded default to stored save).
    test("private pets render", async ({ page }) => {
      expect(await openSettled(page, "/private_pets")).toMatchSnapshot(["pets", `${saveMode}-private-pets.txt`]);
    });

    // pets/page_content.tsx L348 (ignorePetRanksPets) and L357 (clientEqualisePets): no UI control (checkboxes are
    // commented out), so reachable only through stored settings. Every preset is captured with the flag off, then on.
    for (const key of ["ignorePetRanksPets", "clientEqualisePets"] as const) {
      test(`stored ${key} setting`, async ({ page }) => {
        test.setTimeout(240_000);
        await page.goto("/pets", { waitUntil: "networkidle" });
        await seedLocalStorage(page, "specialPetTeamSeen", { renown: true, portalStarter: true, seed: true, subclassExp: true });
        for (const flag of [false, true]) {
          await seedLocalStorage(page, key, flag);
          expect(await snapshot(page)).toMatchSnapshot(["pets", `${saveMode}-${key}-${flag}-initial.txt`]);
          const presets = await presetSelect(page)
            .locator("option")
            .evaluateAll((options) => options.map((o) => (o instanceof HTMLOptionElement ? o.value : "")).filter((v) => v !== "" && v !== "None"));
          expect(presets.length).toBeGreaterThan(2);
          for (const preset of presets) {
            await presetSelect(page).selectOption(preset);
            expect(await snapshot(page)).toMatchSnapshot(["pets", `${saveMode}-${key}-${flag}-${preset}.txt`]);
          }
        }
      });
    }
  });
}

test.describe("latest save", () => {
  test.use({ saveMode: "latest" });

  // private_pets/page_content.tsx L42: both fixture saves list the same pets, so a distinguishable stored save
  // proves the stored userData replaces the embedded default.
  test("private pets render stored save", async ({ page }) => {
    await page.goto("/private_pets", { waitUntil: "networkidle" });
    await seedLocalStorage(page, "userData", {
      PetsCollection: [{ ID: 5, areaToCapture: 21, CaptureDungeon: 0, Type: 2, BonusList: [{ ID: 1 }, { ID: 1001 }] }],
    });
    await expect(page.getByText("area: 2-3 (Air)", { exact: true })).toBeVisible();
    expect(await domSnapshot(page)).toMatchSnapshot(["pets", "private-pets-stored-save.txt"]);
  });

  // pets/page_content.tsx L327 (useExpedition), L333 (usePromos), L339 (maxTopStat): toggle both ways and persist.
  test("miscellaneous settings toggle and persist", async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto("/pets", { waitUntil: "networkidle" });
    await presetSelect(page).selectOption("Gear Team");
    expect(await snapshot(page)).toMatchSnapshot(["pets", "settings-gear.txt"]);
    await settingCheckbox(page, "Use pets from /expeditions page").check();
    expect(await snapshot(page)).toMatchSnapshot(["pets", "settings-expedition-on.txt"]);
    await settingCheckbox(page, "Max Top Stat").uncheck();
    expect(await snapshot(page)).toMatchSnapshot(["pets", "settings-max-top-stat-off.txt"]);
    await settingCheckbox(page, "Ignore Promotions").check();
    expect(await snapshot(page)).toMatchSnapshot(["pets", "settings-ignore-promotions-on.txt"]);
    await reload(page);
    expect(await snapshot(page)).toMatchSnapshot(["pets", "settings-reloaded-changed.txt"]);
    await presetSelect(page).selectOption("Gear Team");
    expect(await snapshot(page)).toMatchSnapshot(["pets", "settings-reloaded-changed-gear.txt"]);
    await settingCheckbox(page, "Use pets from /expeditions page").uncheck();
    await settingCheckbox(page, "Max Top Stat").check();
    await settingCheckbox(page, "Ignore Promotions").uncheck();
    expect(await snapshot(page)).toMatchSnapshot(["pets", "settings-restored.txt"]);
    await reload(page);
    expect(await snapshot(page)).toMatchSnapshot(["pets", "settings-reloaded-restored.txt"]);
  });

  // pets/page_content.tsx L376 (manualEnabledPets loaded from storage), L327 (only applied with useExpedition on).
  test("manual enabled pets apply only with expedition pets", async ({ page }) => {
    await page.goto("/pets", { waitUntil: "networkidle" });
    await seedLocalStorage(page, "manualEnabledPets", { [DECOY_BILLY_ID]: 0 });
    expect(await snapshot(page)).toMatchSnapshot(["pets", "manual-pets-expedition-off.txt"]);
    await settingCheckbox(page, "Use pets from /expeditions page").check();
    expect(await snapshot(page)).toMatchSnapshot(["pets", "manual-pets-expedition-on.txt"]);
    await reload(page);
    expect(await snapshot(page)).toMatchSnapshot(["pets", "manual-pets-expedition-on-reloaded.txt"]);
  });

  // pets/page_content.tsx L366 (groupsCache from storage drives best-team warning icons).
  test("groups cache changes best team warnings", async ({ page }) => {
    await page.goto("/pets", { waitUntil: "networkidle" });
    await seedLocalStorage(page, "groupsCache", { [DECOY_BILLY_ID]: { ID: 89, name: "Decoy Billy" } });
    expect(await snapshot(page)).toMatchSnapshot(["pets", "groups-cache-seeded.txt"]);
  });

  // pets/page_content.tsx L402 (specialPetTeamSeen merged with defaults; drives option colors and blinking select).
  test("special team attention clears per team and persists", async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto("/pets", { waitUntil: "networkidle" });
    expect(await snapshot(page)).toMatchSnapshot(["pets", "special-initial.txt"]);
    await presetSelect(page).selectOption("Renown Team");
    expect(await snapshot(page)).toMatchSnapshot(["pets", "special-renown.txt"]);
    await reload(page);
    expect(await snapshot(page)).toMatchSnapshot(["pets", "special-renown-reloaded.txt"]);
    await presetSelect(page).selectOption("Portal Starter Team");
    expect(await snapshot(page)).toMatchSnapshot(["pets", "special-portal-starter.txt"]);
    await presetSelect(page).selectOption("Seed Team");
    expect(await snapshot(page)).toMatchSnapshot(["pets", "special-seed.txt"]);
    await presetSelect(page).selectOption("Subclass Exp Team");
    expect(await snapshot(page)).toMatchSnapshot(["pets", "special-subclass-exp.txt"]);
    await reload(page);
    expect(await snapshot(page)).toMatchSnapshot(["pets", "special-all-seen-reloaded.txt"]);
    // Partial stored object: missing keys fall back to defaults (unseen).
    await seedLocalStorage(page, "specialPetTeamSeen", { seed: true });
    expect(await snapshot(page)).toMatchSnapshot(["pets", "special-partial-stored.txt"]);
  });

  // pets/page_content.tsx L414 (customPresets from storage): save, load, delete, persist.
  test("custom presets save, load, delete and persist", async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto("/pets", { waitUntil: "networkidle" });
    const name = page.getByRole("textbox", { name: "Specify name of the current preset to save it under" });
    const save = page.getByRole("button", { name: "Save Current" });
    await expect(save).toBeDisabled();
    await name.fill("   ");
    await expect(save).toBeDisabled();
    await presetSelect(page).selectOption("Gear Team");
    await name.fill("alpha");
    await expect(save).toBeEnabled();
    await save.click();
    expect(await snapshot(page)).toMatchSnapshot(["pets", "custom-saved.txt"]);
    await presetSelect(page).selectOption("None");
    expect(await snapshot(page)).toMatchSnapshot(["pets", "custom-blank.txt"]);
    await loadPresetSelect(page).selectOption("alpha");
    expect(await snapshot(page)).toMatchSnapshot(["pets", "custom-loaded.txt"]);
    await reload(page);
    expect(await snapshot(page)).toMatchSnapshot(["pets", "custom-reloaded.txt"]);
    await loadPresetSelect(page).selectOption("alpha");
    expect(await snapshot(page)).toMatchSnapshot(["pets", "custom-reloaded-loaded.txt"]);
    await deletePresetSelect(page).selectOption("alpha");
    expect(await snapshot(page)).toMatchSnapshot(["pets", "custom-deleted.txt"]);
    await reload(page);
    expect(await snapshot(page)).toMatchSnapshot(["pets", "custom-deleted-reloaded.txt"]);
  });

  // Max Pets input bounds on a preset priority (feeds priorityMap consumed by the L422 team memo and L727-L751 flow).
  test("max pets input boundaries", async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto("/pets", { waitUntil: "networkidle" });
    await presetSelect(page).selectOption("Gear Team");
    expect(await snapshot(page)).toMatchSnapshot(["pets", "max-pets-gear.txt"]);
    for (const [value, label] of [["6", "max"], ["0", "zero"], ["-1", "unlimited"], ["7", "above-max"], ["-2", "below-min"], ["2.7", "fraction"]] as const) {
      await maxPetsInput(page).fill(value);
      expect(await snapshot(page)).toMatchSnapshot(["pets", `max-pets-${label}.txt`]);
    }
  });

  // util/Tooltip.tsx L69 (window size captured on mount decides popover above/below the anchor).
  test("tooltip placement follows anchor half of the screen", async ({ page }) => {
    await page.goto("/pets", { waitUntil: "networkidle" });
    await domSnapshot(page);
    // Boxes are captured up front: an open popover aria-hides the page, so role locators stop matching.
    const anchors = page.getByRole("button", { expanded: false }).locator('[aria-haspopup="true"]');
    const viewportHeight = page.viewportSize()?.height ?? 0;
    expect(viewportHeight).toBeGreaterThan(0);
    const boxes: { x: number; y: number; width: number; height: number }[] = [];
    for (const anchor of await anchors.all()) {
      const box = await anchor.boundingBox();
      if (box && box.height > 0 && box.y >= 0 && box.y + box.height < viewportHeight) boxes.push(box);
    }
    const upperBox = boxes.find((box) => box.y < viewportHeight / 2);
    const lowerBox = boxes.findLast((box) => box.y > viewportHeight / 2);
    expect(upperBox).toBeDefined();
    expect(lowerBox).toBeDefined();
    if (!upperBox || !lowerBox) return;
    const tooltip = page.getByText("Green: Combo available and used", { exact: false });

    await page.mouse.move(upperBox.x + upperBox.width / 2, upperBox.y + upperBox.height / 2);
    await expect(tooltip).toBeVisible();
    const upperTip = await tooltip.boundingBox();
    expect(upperTip && upperTip.y >= upperBox.y + upperBox.height - 1).toBe(true);
    expect(await snapshot(page)).toMatchSnapshot(["pets", "tooltip-upper.txt"]);
    await page.mouse.move(0, 0);
    await expect(tooltip).toBeHidden();

    await page.mouse.move(lowerBox.x + lowerBox.width / 2, lowerBox.y + lowerBox.height / 2);
    await expect(tooltip).toBeVisible();
    const lowerTip = await tooltip.boundingBox();
    expect(lowerTip && lowerTip.y + lowerTip.height <= lowerBox.y + 1).toBe(true);
    expect(await snapshot(page)).toMatchSnapshot(["pets", "tooltip-lower.txt"]);
  });
});

test.describe("mobile user agent", () => {
  test.use({ saveMode: "latest", userAgent: devices["iPhone 13"].userAgent });

  // pets/page_content.tsx L295 (mobileMode from isMobile: team builder min-width and viewport meta rewrite).
  test("pets page in mobile mode", async ({ page }) => {
    await page.goto("/pets", { waitUntil: "networkidle" });
    expect(await snapshot(page)).toMatchSnapshot(["pets", "mobile-initial.txt"]);
    await expect(page.getByText("Priority List", { exact: true }).locator("xpath=ancestor::div[3]")).toHaveCSS("min-width", "903px");
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", "width=1200");
  });
});
