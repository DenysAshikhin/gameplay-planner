import { test, expect, openSettled, type SaveMode } from "./support";
import { ROUTES } from "./routes";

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

      // Optimized images: the chosen srcset candidate must cover the rendered width (a too-small `sizes` blurs).
      test(`serves images at least at rendered size on ${route}`, async ({ page }) => {
        await openSettled(page, route);
        await page.locator("img").evaluateAll((imgs) => {
          for (const img of imgs) if (img instanceof HTMLImageElement) img.loading = "eager";
        });
        await page.waitForLoadState("networkidle");
        const undersized = await page.locator("img[srcset]").evaluateAll((imgs) =>
          imgs.flatMap((img) => {
            if (!(img instanceof HTMLImageElement) || !img.complete || img.naturalWidth === 0) return [];
            const rendered = img.getBoundingClientRect().width * window.devicePixelRatio;
            const widthOf = (src: string) => Number(new URL(src, location.origin).searchParams.get("w"));
            const candidates = img.srcset.split(",").map((c) => Number(c.trim().split(/\s+/)[1]?.replace("w", "")));
            const chosen = widthOf(img.currentSrc);
            // Fine if the chosen candidate covers the box, or it is the largest one on offer.
            return chosen >= rendered || chosen >= Math.max(...candidates) ? [] : [`${img.alt}: chose ${chosen}w for ${Math.round(rendered)}px`];
          }),
        );
        expect(undersized).toEqual([]);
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
