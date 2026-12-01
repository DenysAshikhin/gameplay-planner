import { test, expect, openSettled, PLATFORM, type SaveMode } from "./support";

// Locks every image box so `fill` positioning fixes cannot shift the visual layout.
const SAVE_MODES: SaveMode[] = ["default", "latest"];
const LAYOUT_ROUTES = ["/infinity_corner", "/pets"] as const;

for (const saveMode of SAVE_MODES) {
  test.describe(`${saveMode} save`, () => {
    test.use({ saveMode });
    for (const route of LAYOUT_ROUTES) {
      test(`keeps image layout on ${route}`, async ({ page }) => {
        await openSettled(page, route);
        const boxes = await page.locator("img").evaluateAll((imgs) =>
          imgs.map((img) => {
            const rect = img.getBoundingClientRect();
            return [img.getAttribute("alt") ?? "", Math.round(rect.x), Math.round(rect.y), Math.round(rect.width), Math.round(rect.height)];
          }),
        );
        expect(JSON.stringify(boxes, null, 1)).toMatchSnapshot([saveMode, PLATFORM, `${route.slice(1)}.json`]);
      });
    }
  });
}
