import { test, expect } from "./support";

// The header's `.dobra` text must render with the self-hosted Dobra Black face (weight 900, display block).
test("header renders with the Dobra Black font", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const header = page.locator(".dobra").first();
  await expect(header).toHaveText("Against");
  await expect(header).toHaveCSS("font-size", "24px");
  const face = await header.evaluate(async (el) => {
    await document.fonts.ready;
    const family = getComputedStyle(el).fontFamily;
    const faces: string[] = [];
    document.fonts.forEach((f) => {
      if (f.status === "loaded" && family.includes(f.family.replace(/["']/g, ""))) faces.push(`${f.weight} ${f.style} ${f.display}`);
    });
    return faces;
  });
  expect(face).toEqual(["900 normal block"]);
});
