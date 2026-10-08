import { test, expect, settledText, type SaveMode } from "./support";
import { ROUTES } from "./routes";

// Runs against `next dev` (playwright.dev.config.ts): the support fixture fails on any dev-only warning/error.
const SAVE_MODES: SaveMode[] = ["default", "latest"];

for (const saveMode of SAVE_MODES) {
  test.describe(`dev ${saveMode} save`, () => {
    test.use({ saveMode });
    for (const route of ROUTES) {
      test(`no dev warnings on ${route}`, async ({ page }) => {
        await page.goto(route, { waitUntil: "load" });
        await settledText(page);
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await settledText(page);
      });
    }
  });
}

// Server modules are shared across requests: rendering /expeditions must not rename the shared bonus labels.
test("server-rendered /private_pets keeps bonus labels after /expeditions", async ({ page }) => {
  await page.goto("/expeditions", { waitUntil: "load" });
  await settledText(page);
  const html = await (await page.request.get("/private_pets")).text();
  expect(html).toContain("Potato Gain");
  expect(html).not.toContain("Expedition Potato Gain");
});
