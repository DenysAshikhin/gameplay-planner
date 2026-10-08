import { test, expect, openSettled, type SaveMode } from "./support";

export const ROUTES = [
  "/",
  "/about",
  "/cards",
  "/contagion",
  "/docs",
  "/expeditions",
  "/faq",
  "/farming",
  "/glossary",
  "/gratitude",
  "/guides",
  "/guides/cards_explanation",
  "/guides/cards_guide",
  "/guides/expedition_pets_explanation",
  "/guides/expedition_pets_guide",
  "/guides/farming_explanation",
  "/guides/farming_guide",
  "/guides/pets_explanation",
  "/guides/pets_guide",
  "/infinity_corner",
  "/outposts",
  "/page_selection",
  "/pets",
  "/private_pets",
  "/protein",
  "/residue",
  "/zones",
] as const;

const SAVE_MODES: SaveMode[] = ["default", "latest"];

for (const saveMode of SAVE_MODES) {
  test.describe(`${saveMode} save`, () => {
    test.use({ saveMode });
    for (const route of ROUTES) {
      test(`renders ${route}`, async ({ page }) => {
        const text = await openSettled(page, route);
        const segments = route === "/" ? ["index"] : route.slice(1).split("/");
        const file = `${segments.pop()}.txt`;
        expect(text).toMatchSnapshot([saveMode, ...segments, file]);
      });

      // Every image (including lazy ones below the fold) must load and decode.
      test(`loads all images on ${route}`, async ({ page }) => {
        await openSettled(page, route);
        await page.locator("img").evaluateAll((imgs) => {
          for (const img of imgs) if (img instanceof HTMLImageElement) img.loading = "eager";
        });
        await expect
          .poll(() =>
            page.locator("img").evaluateAll((imgs) =>
              imgs
                .filter((img) => img instanceof HTMLImageElement && !(img.complete && img.naturalWidth > 0))
                .map((img) => (img instanceof HTMLImageElement ? img.src : "")),
            ),
          )
          .toEqual([]);
      });
    }
  });
}
