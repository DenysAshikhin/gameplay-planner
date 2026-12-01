import type { Page } from "@playwright/test";
import { test, expect, openSettled, domSnapshot } from "./support";

const ROUTE = "/farming";

// DOM snapshot plus recharts SVG text (axis ticks/labels), which domSnapshot skips; ticks expose expDiff/graph data.
// Repeated identical ticks (a flat axis) are kept once: how many recharts draws depends on font metrics.
async function snap(page: Page): Promise<string> {
  await page.mouse.move(0, 0);
  const dom = await domSnapshot(page);
  const graph = dedupeRuns(await page.locator("svg text").allTextContents());
  return `${dom}\n--- graph text ---\n${graph.join("\n")}`;
}

function dedupeRuns(lines: string[]): string[] {
  return lines.filter((line, i) => i === 0 || line !== lines[i - 1]);
}

async function open(page: Page): Promise<string> {
  await openSettled(page, ROUTE);
  return snap(page);
}

async function reload(page: Page): Promise<string> {
  await page.reload({ waitUntil: "networkidle" });
  return snap(page);
}

// Plant cards render first and highest plant first, so spinbutton 0 belongs to the top plant card.
const topPlantInput = (page: Page, nth = 0) => page.getByRole("spinbutton").nth(nth);
const hoursToCalc = (page: Page) => page.getByLabel("Specify how many hours to simulate/calculate for");
const unlockedAutos = (page: Page) => page.getByLabel("Specify how many auto plots to consider for best placements");
const threads = (page: Page) => page.getByLabel("Specify how many threads to use for calculations");
const lastRunDone = (page: Page) => page.getByText(/^Last run time: (?!N\/A)/);

const SETTINGS_CHECKBOXES = [
  // page_content.tsx:176 (showFries effect)
  { name: "show-fries", label: "Specify if fries should be displayed on the graph" },
  // page_content.tsx:182 (showHP effect)
  { name: "show-hp", label: "Specify if healthy potatoes should be displayed on the graph" },
  // page_content.tsx:203 (autoBuyPBC effect), :230 message reset dep
  { name: "auto-pbc", label: "Specify if page 1 upgrades should be auto bought" },
  // page_content.tsx:209 (lockCustomAuto effect), :230 message reset dep
  { name: "lock-autos", label: "Specify minimum number of autos per plant" },
  // page_content.tsx:215 (forceRankPotion effect), :400-418 plant rank timings via modifiers
  { name: "force-potion", label: "Specify if a farming potion should be considered for an entire run" },
] as const;

test.describe("farming", () => {
  for (const saveMode of ["latest", "default"] as const) {
    test.describe(`${saveMode} save`, () => {
      test.use({ saveMode });

      // Initial render. page_content.tsx:107,122,130,137,150,157,164,170,176,182,190,203,209,215,230 (mount effects),
      // :400-418 (finalPlants mutation), :563-571 + :614,617 (graph exp reduction / expDiff), :796-797 (prestige timings);
      // FarmPlant.tsx:38 (hydrated), :64 (modifiers.numAuto); Timer.tsx:20 (loop alarm sync).
      // FarmPlant.tsx:73-82 is unreachable (`!hydrated && false`); page_content.tsx:680-682 is unreachable
      // (bestRunningCombo is a constant empty memo, so runningProd is never set).
      test("initial render", async ({ page }) => {
        expect(await open(page)).toMatchSnapshot(["farming", saveMode, "initial.txt"]);
      });

      // Default save branches: some plants grow slower than the simulated window, so every locked-in AFK combo is
      // skipped by the worker. farmingWorker.js:6,242,250,256 (worker messaging), page_content.tsx:209 (lock),
      // findBest no-result branch (no-valid message). Page errors fail the test via the pageErrors fixture.
      if (saveMode === "default") {
        test("AFK with no valid runs shows the no-valid message", async ({ page }) => {
          test.setTimeout(300_000);
          await open(page);
          await page.getByLabel("Specify minimum number of autos per plant").click();
          expect(await snap(page)).toMatchSnapshot(["farming", saveMode, "afk-novalid-1-locked.txt"]);
          await page.getByRole("button", { name: "Calculate AFK" }).click();
          await expect(page.getByText(/^No valid AFK runs fit the selected hours\./)).toBeVisible({ timeout: 240_000 });
          // Close the button's hover popover, which hides the rest of the page from the accessibility tree.
          await page.mouse.move(0, 0);
          await expect(page.getByRole("button", { name: "Calculate AFK" })).toBeEnabled();
        });
      }
    });
  }

  // FarmPlant.tsx:64 (modifiers.numAuto per plant), page_content.tsx:130 (plantAutos effect), :230 (plantAutosKey dep),
  // :400-418 (timeToLevel per plant autos), :563-571,614,617 (graph data), :796-797 (prestige timings).
  test("plant num autos input boundaries, bulk buttons and persistence", async ({ page }) => {
    expect(await open(page)).toMatchSnapshot(["farming", "plant-autos", "01-initial.txt"]);
    await topPlantInput(page).fill("0");
    expect(await snap(page)).toMatchSnapshot(["farming", "plant-autos", "02-zero.txt"]);
    await topPlantInput(page).fill("12");
    expect(await snap(page)).toMatchSnapshot(["farming", "plant-autos", "03-max-12.txt"]);
    await topPlantInput(page).fill("13");
    expect(await snap(page)).toMatchSnapshot(["farming", "plant-autos", "04-over-max-rejected.txt"]);
    await topPlantInput(page).fill("-1");
    expect(await snap(page)).toMatchSnapshot(["farming", "plant-autos", "05-negative-rejected.txt"]);
    await topPlantInput(page).fill("5");
    expect(await snap(page)).toMatchSnapshot(["farming", "plant-autos", "06-typical-5.txt"]);
    expect(await reload(page)).toMatchSnapshot(["farming", "plant-autos", "07-reloaded.txt"]);
    await page.getByRole("button", { name: "Max Autos" }).click();
    expect(await snap(page)).toMatchSnapshot(["farming", "plant-autos", "08-max-autos.txt"]);
    await page.getByRole("button", { name: "Clear Autos" }).click();
    expect(await snap(page)).toMatchSnapshot(["farming", "plant-autos", "09-clear-autos.txt"]);
    expect(await reload(page)).toMatchSnapshot(["farming", "plant-autos", "10-clear-reloaded.txt"]);
    await page.getByRole("button", { name: "One Auto" }).click();
    expect(await snap(page)).toMatchSnapshot(["farming", "plant-autos", "11-one-auto.txt"]);
  });

  // page_content.tsx:230 (futureTime dep), :400-418 (modifiers recompute), :563-571,614,617 (exp reduction on new
  // data points), :796-797 (prestige timings for new horizon). futureTime is not persisted, so reload resets it.
  test("hours to calculate boundaries", async ({ page }) => {
    await open(page);
    await hoursToCalc(page).fill("0");
    expect(await snap(page)).toMatchSnapshot(["farming", "hours", "01-zero-rejected.txt"]);
    await hoursToCalc(page).fill("24");
    expect(await snap(page)).toMatchSnapshot(["farming", "hours", "02-typical-24.txt"]);
    await hoursToCalc(page).fill("99999999");
    expect(await snap(page)).toMatchSnapshot(["farming", "hours", "03-max.txt"]);
    await hoursToCalc(page).fill("100000000");
    expect(await snap(page)).toMatchSnapshot(["farming", "hours", "04-over-max-rejected.txt"]);
    await hoursToCalc(page).fill("0.01");
    expect(await snap(page)).toMatchSnapshot(["farming", "hours", "05-min.txt"]);
    await hoursToCalc(page).fill("1");
    expect(await snap(page)).toMatchSnapshot(["farming", "hours", "06-one-hour.txt"]);
    expect(await reload(page)).toMatchSnapshot(["farming", "hours", "07-reloaded.txt"]);
  });

  // page_content.tsx:190 (numSimulatedAutos effect), :230 (dep), too-many-autos graph warning.
  test("unlocked autos boundaries and persistence", async ({ page }) => {
    await open(page);
    await unlockedAutos(page).fill("0");
    expect(await snap(page)).toMatchSnapshot(["farming", "unlocked-autos", "01-zero.txt"]);
    await unlockedAutos(page).fill("12");
    expect(await snap(page)).toMatchSnapshot(["farming", "unlocked-autos", "02-max-12.txt"]);
    await unlockedAutos(page).fill("13");
    expect(await snap(page)).toMatchSnapshot(["farming", "unlocked-autos", "03-over-max-rejected.txt"]);
    await unlockedAutos(page).fill("-1");
    expect(await snap(page)).toMatchSnapshot(["farming", "unlocked-autos", "04-negative-rejected.txt"]);
    await unlockedAutos(page).fill("9");
    expect(await snap(page)).toMatchSnapshot(["farming", "unlocked-autos", "05-typical-9.txt"]);
    expect(await reload(page)).toMatchSnapshot(["farming", "unlocked-autos", "06-reloaded.txt"]);
  });

  for (const { name, label } of SETTINGS_CHECKBOXES) {
    // See per-entry comment in SETTINGS_CHECKBOXES for the covered lines.
    test(`settings checkbox ${name} toggles and persists`, async ({ page }) => {
      await open(page);
      await page.getByLabel(label).click();
      expect(await snap(page)).toMatchSnapshot(["farming", "settings", `${name}-1-toggled.txt`]);
      expect(await reload(page)).toMatchSnapshot(["farming", "settings", `${name}-2-reloaded.txt`]);
      await page.getByLabel(label).click();
      expect(await snap(page)).toMatchSnapshot(["farming", "settings", `${name}-3-toggled-back.txt`]);
      expect(await reload(page)).toMatchSnapshot(["farming", "settings", `${name}-4-reloaded.txt`]);
    });
  }

  // graph.tsx: fries axis/line must be direct LineChart children for recharts to render them; HP tooltip keeps working.
  test("show fries renders the fries line and legend, hover shows tooltip", async ({ page }) => {
    await open(page);
    const legend = page.locator(".recharts-legend-wrapper");
    const lines = page.locator(".recharts-line");
    const friesLegend = "Currently selected production Fries";
    await expect(legend).toContainText("Currently selected production HP");
    await expect(legend).toContainText(friesLegend);
    await expect(lines).toHaveCount(2);
    // The chart surface; legend icons are also .recharts-surface.
    await page.locator(".recharts-wrapper > .recharts-surface").hover();
    const tooltipLabel = page.locator(".recharts-tooltip-label");
    await expect(tooltipLabel).toBeVisible();
    await expect(tooltipLabel).toHaveText(/^\d.* \(.+\)$/);
    await page.getByLabel("Specify if fries should be displayed on the graph").click();
    await expect(legend).not.toContainText(friesLegend);
    await expect(lines).toHaveCount(1);
  });

  // page_content.tsx:164 (yScale effect): 'log' -> 'auto' -> 'Log', persisted.
  test("y-axis scale button cycles and persists", async ({ page }) => {
    await open(page);
    const scaleButton = page.getByRole("button", { name: /^(Linear|Log)$/ });
    await scaleButton.click();
    expect(await snap(page)).toMatchSnapshot(["farming", "y-scale", "01-first-click.txt"]);
    await scaleButton.click();
    expect(await snap(page)).toMatchSnapshot(["farming", "y-scale", "02-second-click.txt"]);
    expect(await reload(page)).toMatchSnapshot(["farming", "y-scale", "03-reloaded.txt"]);
    await scaleButton.click();
    expect(await snap(page)).toMatchSnapshot(["farming", "y-scale", "04-third-click.txt"]);
  });

  // page_content.tsx:150 (numThreads effect), persisted.
  test("num threads select persists", async ({ page }) => {
    await open(page);
    await threads(page).selectOption("1");
    expect(await snap(page)).toMatchSnapshot(["farming", "threads", "01-one.txt"]);
    await threads(page).selectOption("12");
    expect(await snap(page)).toMatchSnapshot(["farming", "threads", "02-twelve.txt"]);
    expect(await reload(page)).toMatchSnapshot(["farming", "threads", "03-reloaded.txt"]);
  });

  // page_content.tsx:170 (timeStepMode effect), :137 (plantTimes effect), :400-418 + :796-797 (step-mode timings);
  // FarmPlant.tsx:64 (modifiers.numAuto while plant cards re-render with hours/mins inputs).
  test("time step mode with plant hours/minutes boundaries and persistence", async ({ page }) => {
    await open(page);
    const timeStep = page.getByLabel("Specify if time step mode should be used instead of num auto");
    await timeStep.click();
    expect(await snap(page)).toMatchSnapshot(["farming", "time-step", "01-enabled.txt"]);
    // Top plant: spinbutton 0 = hours, 1 = minutes.
    await topPlantInput(page, 0).fill("2");
    expect(await snap(page)).toMatchSnapshot(["farming", "time-step", "02-hours-2.txt"]);
    await topPlantInput(page, 1).fill("30");
    expect(await snap(page)).toMatchSnapshot(["farming", "time-step", "03-minutes-30.txt"]);
    await topPlantInput(page, 1).fill("0");
    expect(await snap(page)).toMatchSnapshot(["farming", "time-step", "04-minutes-zero-rejected.txt"]);
    await topPlantInput(page, 0).fill("10000");
    expect(await snap(page)).toMatchSnapshot(["farming", "time-step", "05-hours-over-max-rejected.txt"]);
    await topPlantInput(page, 0).fill("0");
    expect(await snap(page)).toMatchSnapshot(["farming", "time-step", "06-hours-zero.txt"]);
    await topPlantInput(page, 1).fill("45");
    expect(await snap(page)).toMatchSnapshot(["farming", "time-step", "07-minutes-45.txt"]);
    expect(await reload(page)).toMatchSnapshot(["farming", "time-step", "08-reloaded.txt"]);
    await timeStep.click();
    expect(await snap(page)).toMatchSnapshot(["farming", "time-step", "09-disabled.txt"]);
    expect(await reload(page)).toMatchSnapshot(["farming", "time-step", "10-disabled-reloaded.txt"]);
  });

  // page_content.tsx finalPlants: plant copies start at elapsedTime 0, so time to rank is a real, positive duration.
  // With zero plant hours the step result has no plants, so the cards show finalPlants' timeToLevel directly.
  test("time step mode plant cards show real time to rank", async ({ page }) => {
    await open(page);
    await page.getByLabel("Specify if time step mode should be used instead of num auto").click();
    // Rank row: [ranks, arrow, time to rank]; the arrow image sits two levels below the row.
    const rankTimes = page.locator('div:has(> div:nth-child(2) > div > img[alt="arrow pointing up"]) > div:nth-child(3)');
    await expect(rankTimes).not.toHaveCount(0);
    for (const text of await rankTimes.allTextContents()) {
      expect(text).toMatch(/^\d/);
      // NaN/undefined durations are formatted as "0s".
      expect(text).not.toMatch(/NaN|Infinity|^0s$/);
    }
  });

  // page_content.tsx:157 (openedInstructions effect -> blink highlight), :786 (instructions border on show).
  test("instructions toggle, border and opened flag persistence", async ({ page }) => {
    await open(page);
    const toggle = page.getByRole("button", { name: /Instructions$/ });
    const panel = page.getByRole("heading", { name: "Farm Page Explanation / Guide" }).locator("..");
    await expect(toggle.locator("..")).toHaveClass(/blink-red/);
    await expect(panel).toHaveCSS("border-top-style", "none");
    await toggle.click();
    await expect(panel).toHaveCSS("border-top-style", "solid");
    await expect(toggle.locator("..")).not.toHaveClass(/blink-red/);
    expect(await snap(page)).toMatchSnapshot(["farming", "instructions", "01-shown.txt"]);
    await toggle.click();
    await expect(panel).toHaveCSS("border-top-style", "none");
    expect(await snap(page)).toMatchSnapshot(["farming", "instructions", "02-hidden.txt"]);
    expect(await reload(page)).toMatchSnapshot(["farming", "instructions", "03-reloaded.txt"]);
    await expect(toggle.locator("..")).not.toHaveClass(/blink-red/);
  });

  // Timer.tsx: the loop alarm checkbox reflects the stored loopAlarm setting after hydration.
  test("timer loop alarm checkbox toggles and persists", async ({ page }) => {
    await open(page);
    const loopAlarm = page.getByLabel("Specify if the alarm should loop");
    await expect(loopAlarm).not.toBeChecked();
    await loopAlarm.click();
    await expect(loopAlarm).toBeChecked();
    expect(await snap(page)).toMatchSnapshot(["farming", "timer", "01-loop-clicked.txt"]);
    expect(await reload(page)).toMatchSnapshot(["farming", "timer", "02-reloaded.txt"]);
    await expect(loopAlarm).toBeChecked();
    await loopAlarm.click();
    await expect(loopAlarm).not.toBeChecked();
    await reload(page);
    await expect(loopAlarm).not.toBeChecked();
  });

  // Single thread keeps worker result order (and tie-breaking) deterministic.
  // farmingWorker.js:6,242,250,256 (worker messaging), page_content.tsx:150 (threads), :581-583,591-593,600-602,607-609
  // (top10/bestPic/bestPicPerc exp reduction), :614,617 (expDiff), FarmPlant.tsx:64 (modifiers.numAuto sent to worker).
  test("calculate AFK renders best placements and graph", async ({ page }) => {
    test.setTimeout(300_000);
    await open(page);
    await threads(page).selectOption("1");
    await topPlantInput(page).fill("2");
    await page.getByRole("button", { name: "Calculate AFK" }).click();
    await expect(lastRunDone(page)).toBeVisible({ timeout: 240_000 });
    expect(await snap(page)).toMatchSnapshot(["farming", "afk", "01-result.txt"]);
    await hoursToCalc(page).fill("0.05");
    expect(await snap(page)).toMatchSnapshot(["farming", "afk", "02-hours-changed.txt"]);
    await page.getByLabel("Specify if fries should be displayed on the graph").click();
    expect(await snap(page)).toMatchSnapshot(["farming", "afk", "03-fries-hidden.txt"]);
  });

  // farmingWorker.js:6,242,250,256 (step mode messaging), page_content.tsx:581-583,591-593,600-602,607-609,614,617.
  test("calculate step renders step breakdown and fills timer", async ({ page }) => {
    test.setTimeout(1_200_000);
    await open(page);
    await threads(page).selectOption("1");
    await hoursToCalc(page).fill("1");
    await page.getByRole("button", { name: "Calculate Step" }).click();
    await expect(lastRunDone(page)).toBeVisible({ timeout: 1_140_000 });
    expect(await snap(page)).toMatchSnapshot(["farming", "step", "01-result.txt"]);
    await page.getByRole("button", { name: "Add to Timer" }).first().click();
    expect(await snap(page)).toMatchSnapshot(["farming", "step", "02-added-to-timer.txt"]);
  });

  test.describe("mobile user agent", () => {
    test.use({
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    });

    // page_content.tsx:107 (mobileMode effect rewrites the viewport meta on mobile).
    test("rewrites viewport meta", async ({ page }) => {
      expect(await open(page)).toMatchSnapshot(["farming", "mobile", "initial.txt"]);
      await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", "width=1200");
    });
  });
});
